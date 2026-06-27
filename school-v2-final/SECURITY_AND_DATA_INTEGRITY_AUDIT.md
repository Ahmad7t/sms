# Security & Data-Integrity Audit — Fake Data Sweep

This session started from four bug reports (Ctrl+Shift+D, form keystrokes jumping, demo mode, API errors) but turned up something much more serious while doing the "no demo mode" sweep: **multiple places where fabricated, randomized, or hardcoded data could be shown to real users — or silently substituted on failure — as if it were genuine.** This document covers that part specifically.

## What I found, roughly worst-first

### 1. `AccountCenter.jsx` — real security vulnerability, not just fake data
`ACCOUNT_DB_INITIAL` hardcoded a full fake user directory (real-looking names, login IDs, emails) directly in the shipped frontend bundle. The password-reset flow's `identify()` step fell back to checking this same list whenever the real `lookupAccountByEmail` API call failed, generated a temp password **client-side**, and displayed it on screen — meaning the verification could be bypassed using data visible in this very source file, producing a working temp password for what looks like a real account. Block/unblock and password-reset actions also only mutated local browser state; an admin "blocking" a user didn't actually block them on the backend.

**Fixed:** removed all local fallback data. Every account action now requires a real, successful backend response before the UI reflects it. A failed/unimplemented backend call shows a clear error — never proceeds on fabricated data. New backend actions your GAS API needs to implement for this to work: `getUsers`, `toggleUserStatus`, `resetUserPassword` (server generates the temp password, not the client).

### 2. `ReportCardModule.jsx` — fabricated marks on a document meant to be signed and handed to families
`getMockMarks()` algorithmically generated marks for any student whose real marks failed to load, feeding directly into the printed report card. The entire student roster (`DEMO_STUDENTS_RC`) was hardcoded — 5 fake students, never the real roster. The printed card also had a hardcoded `#4` class rank and an auto-picked "teacher's remark" sentence chosen by percentage threshold, never something a teacher actually wrote.

**Fixed:** complete rewrite. Real student roster loaded from `getStudents`. If real marks aren't available for a student, the report card **refuses to generate** with a clear message — it does not fall back to invented numbers. Rank and teacher remarks are only shown if the backend actually provides them; otherwise the section is omitted, not faked.

### 3. `ExamModule.jsx` — randomized marks pre-filled into a teacher's save form
A hardcoded `results` array was shown as "My Results" to every parent/student. Separately, the teacher-facing "Marks Entry" tab pre-filled `Math.floor(75 + Math.random()*25)` as the starting value in marks-entry input fields — meaning a teacher who didn't touch a field before saving could submit randomized grades for a real student without realizing the field wasn't blank. There was also a Rules-of-Hooks violation (a hook called inside a conditional).

**Fixed:** complete rewrite. Results load from the real `getStudentMarks` API per student. Marks entry now delegates to `ExamMarksModule.jsx` (the one working implementation, also used elsewhere) instead of maintaining a third parallel copy. Hooks now run unconditionally.

### 4. `Dashboard.jsx` — the parent home screen, fully fabricated
`getChildIds()` just echoed the parent's own `userId` back as a child ID (would never match a real student). `DEMO_CHILDREN` was a hardcoded 5-student array with invented attendance/grade/rank/fee numbers. "Recent Notices" was hardcoded. "Recent Activity" was hardcoded for every role with no API call at all, and no warning that it wasn't real.

**Fixed:** parent child resolution now uses the real `useChildIds` hook. Per-child stats load from the real API with honest loading/error/empty states. Notices use the already-established `getNotices` action. The fake "Recent Activity" panel was removed entirely rather than wired to a speculative endpoint that doesn't exist — empty-but-honest beats connected-to-something-made-up. The existing admin/teacher/accountant/student stats-grid fallback was **kept as-is**, since it's already honest (visible "showing demo data" banner) — that's a legitimate degraded state, not silent fabrication.

### 5. `AttendanceModule.jsx` — the root cause feeding 4 different files
`PARENT_MAP` hardcoded exactly 3 fake parent→child mappings. Any real parent account not matching one of those 3 IDs saw zero children; any real parent whose ID happened to collide with one of the 3 fake entries saw students that weren't theirs. A hardcoded month-by-month attendance trend fed the percentage shown to parents.

**Fixed:** built a new `useChildIds(role, userId)` hook backed by a real `getMyChildren` API call, and updated all 4 consumers (`AttendanceModule`, `ExamModule`, `ReportCardModule`, `Dashboard`) to use it. Attendance trend now loads from `getStudentAttendance`; if the backend doesn't yet return a monthly breakdown, the monthly table just doesn't render (rather than fabricating month-by-month numbers) — the real percentage/present/absent still show.

### 6. `ExamConfigModule.jsx` and `StudentPromotionModule.jsx` — randomized counts on real actions
The "Result Publish" tab showed `Math.floor(20 + Math.random()*20)` as the student count next to a real, working Publish button — a different fake number every render. Worse: the Student Promotion screen's confirmation preview — explicitly labeled "Irreversible Action" — showed `Math.floor(20 + Math.random()*30)` as "students affected" right before an admin types a confirmation phrase and executes a bulk, irreversible promotion (including marking Class 12 as "Pass Out" and removing them from active rolls). I also found that if the real `promoteStudents` API call failed outright, the code caught the error and **silently reported success anyway** — an admin could believe an irreversible operation completed when it never reached the backend at all.

**Fixed:** both now load real per-class student counts from `getStudentsByClass`, cached to avoid refetching on every render. The promotion confirm button is disabled until real counts have actually loaded. The silent-success-on-failure bug is fixed — a failed promotion now shows a clear failure message and `done` is never set to true unless the backend genuinely confirmed success.

## Also fixed along the way
- `FG`/`FI`/`FSel` helper-components-defined-inside-render-functions (the focus-loss-while-typing bug) — found and fixed in 6 files total this session (5 last session, 1 more — `StudentPromotionModule.jsx` — found during this sweep using a broader pattern that also catches `function(props){}` style, not just arrow functions).
- Removed `LoginPage.jsx`'s dead-code duplicate login component and its demo-credentials/one-click-role-switch bypass.
- Fixed `Ctrl+Shift+D` (case-sensitivity bug — could never fire while Shift was actually held).
- License system: locks unconditionally without a valid key, fixed an expiry-check gap, added hourly re-checks, fixed a critical bug where the full app kept running underneath the lock screen instead of actually being stopped by it.
- `api.js`/`checkLicense()`: distinguish "backend sent a broken HTML error page" from "genuine network failure" — previously conflated, which could cause grace-period tolerance for what was actually a broken deployment.

## What this means for your backend
None of this required backend changes to *fix* — every fix is frontend-only, replacing fabrication with a real API call plus an honest empty/error/loading state. But several of those calls assume backend actions that may not exist yet on your GAS side. If a given action isn't implemented, the affected screen will now show a clear "could not load" message instead of crashing or showing fake data — which is the correct, safe behavior, but you'll want to implement these for full functionality:

- `getMyChildren` — `{ userId }` → list of admission numbers linked to a parent account
- `getUsers` / `toggleUserStatus` / `resetUserPassword` — account management
- `getStudentMarks` already referenced elsewhere — confirm it returns enough for a flat per-subject results view too
- `getStudentAttendance` — confirm/extend to optionally return a `monthly` breakdown array for the trend chart
- `getNotices` already used elsewhere — the dashboard now also calls it

## Verification performed
Every file touched this session was checked with a real compiler (esbuild — found and used a binary already present on disk), not just my own static analysis: individual parse check on all 66 source files, a full bundle from the actual `main.jsx` entry point following every real import edge, an import/export cross-reference, and a naming-collision scan (which is what caught the `StudentPromotionModule.jsx` `FG` bug — the broader pattern I added specifically to catch the `function(props){}` variant, not just arrow functions). All clean, exit 0 throughout. I do not have network access in this environment to run your actual `npm install && npm run build`/`vite dev` — please run that yourself before deploying, and click through each role at least once. If anything throws, send me the exact error.
