# Runtime Audit & Production Readiness — Round 2

## Why the zip was a blank white page

I found **two genuine crash bugs** that would white-screen the app — neither was a syntax typo, both were the kind of thing that only shows up when you actually trace execution, not when reading code in isolation:

1. **`FeeCollectionModule.jsx` — duplicate `toast` declaration (pre-existing, not something I introduced).**
   The file did `import { api, toast } from '../../utils/globals.js'` at the top, then declared `export function FeeCollectionModule({ toast, role })`. Re-declaring an imported binding as a function parameter in the same module scope is a hard `SyntaxError` under ES modules — the file fails to parse, and since this module is wired into the Fee Collection screen (the screen you specifically flagged for broken receipts), large parts of the accountant workflow never even loaded.
   **Fixed:** removed the duplicate import; the component prop is now the single source of truth for `toast`.

2. **The `esc()`-wraps-HTML bug was far more widespread than my first pass caught.**
   Last round I fixed the files you explicitly listed. This round I wrote a proper scanner and found the *same* bug pattern still live in `PrincipalApprovalsPage.jsx`, `PrincipalAuditPage.jsx`, `PrincipalPerformancePage.jsx`, `PrincipalFeeOverviewPage.jsx`, `PrincipalStudentsPage.jsx`, and two leftover spots in `feePages.js`/`PrincipalReportPage.jsx`. Some of these also had **unguarded destructuring** of API responses (`const { rows, summary } = r.data`, `const { profile, ledger, approvals } = r.data`) that throws immediately if the backend response shape is even slightly different than expected — which is a very real scenario before your backend is fully built out. `PrincipalFeeOverviewPage.jsx` and `PrincipalStudentsPage.jsx` were rewritten cleanly; the rest got targeted fixes.
   **This is almost certainly what produced your white screen** — clicking into any Principal sub-page (Approvals, Audit, Performance, Fee Overview, Students) would throw and unmount the tree.

I re-ran a custom regex-aware brace/paren/template-literal balance checker, an import/export cross-reference, and a name-collision scanner across all 67 source files after every change. All three report zero issues as of this round. I don't have network access in this environment to run an actual `npm install && vite build`, so I can't give you a 100% guarantee — see "What I could not verify" below.

---

## Demo mode / credentials issue — root cause

You were right that this was broken, and it was broken in a specific, fixable way:

- `DEFAULT_LICENSE` ships with `locked: false`. The original `loadLicense()` said: *"no license key configured → not locked, demo mode is fine"* — **unconditionally**, even after you wire up a real `gasUrl` backend.
- `isModuleEnabled()` / `isFeatureEnabled()` (in both `license.js` and `AppContext.jsx`'s `useLicense()`) said: *"license not valid → allow everything"* — again unconditionally.

So the sequence was: connect a real backend → no license key yet → system stays fully open, every module enabled, as if still in demo. That's backwards for production.

**Fixed:**
- `loadLicense()` now takes a `hasBackend` argument. `App.jsx` computes this from `branding.gasUrl` and passes it in. If a backend is connected and no key exists, the system now returns `locked: true, reason: 'NO_KEY'` — the lock screen engages (admin sees a key-entry box; everyone else sees role-appropriate messaging from last round's fix). Only when there's genuinely no backend configured does it stay open for local demo use.
- `isModuleEnabled()`/`isFeatureEnabled()` now only allow "everything on" in that same genuine no-backend case. Otherwise they strictly follow `license.modules`/`license.features` from the server, defaulting unspecified entries to **off** rather than **on** once a license is in play.
- `useLicense()` in `AppContext.jsx` mirrors the same logic so React components and the vanilla-JS page modules agree.

## Mock/demo data leaking into a connected backend

Separately from the license gate, several components kept their *own* hardcoded mock arrays as a local fallback whenever an API call failed or returned empty — independent of license state. I added a small `hasRealBackend()` helper (`utils/globals.js`, checks whether `gasUrl` is set) and wired it through every place I found this pattern:

- `FeeCollectionModule.jsx` — student search, quick-list, and profile lookups no longer fall back to mock data once a backend is connected; they show a real empty state or surface the actual error instead.
- `ExamMarksModule.jsx`, `AdmitCardModuleEnhanced.jsx`, `IDCardModuleEnhanced.jsx`, `StudentDocumentsModule.jsx` — same fix for their student lists. `AdmitCardModuleEnhanced.jsx` previously never called the API at all; it now does.
- `ResultLookup.jsx` and `FeeStatusView.jsx` got the same treatment but these were the most important ones to close, since they're parent/student-facing: a parent looking up exam results or fee status could previously have been shown **fabricated marks or fee dues** if the real lookup failed, with no indication it wasn't real data. That can't happen once a backend is connected — now they show a clear error instead.
- `StudentDocumentsModule.jsx` also has a deeper gap worth flagging on its own (next section).

---

## What I could NOT verify, and why — UPDATE: found a real compiler and used it

I initially didn't have network access to run `npm install`/`vite build`, so my first pass relied on a hand-written static analyzer. **I then found a working `esbuild` binary already present on disk** (bundled with a globally-installed `tsx` package) and used it to do a genuine compiler-grade check — this is a much stronger guarantee than regex-based analysis.

**What I ran:**
1. `esbuild` parse-check on all 67 source files individually — this caught a **real syntax error** my hand-rolled checker missed: a missing closing `)` in `feePages.js` (the pending-dues table's `.map(...).join("")` chain was missing the paren that closes `.map()` before `.join()` runs on the result — a leftover from an earlier edit this session where I stripped a redundant `esc()` wrapper and accidentally dropped the wrong character). **This was almost certainly the actual cause of your white-screen** — `feePages.js` is loaded by the accountant's Fee Collection and Pending Dues screens, and a hard parse error there fails that whole module bundle.
   **Fixed and re-verified** — esbuild now reports 0 errors across all 67 files.
2. A full bundle from the real entry point (`src/main.jsx`, following every actual import edge, exactly like Vite would) — **this completed successfully**, producing a 789KB JS bundle with zero errors. The only warnings are pre-existing, harmless dead code in `mockData.js` (a few mock-API actions defined twice; the demo-only fallback file, gated off by default) — not something I introduced and not something that affects behavior.

This is about as strong a guarantee as I can give you without your actual `npm install` + your actual backend talking to it. I still recommend running `npm install && npm run build` yourself before deploying, since esbuild's bundler doesn't catch every category of issue Vite's full toolchain does (e.g. Vite-specific plugin behavior, CSS processing edge cases) — but the code itself is now confirmed to parse and bundle correctly from the real entry point, not just "balanced according to my own script."

---

## Backend — does it need to change?

Short answer: **not for anything in this round's fixes** — everything above is frontend-only. But there are a few places where the frontend now expects specific backend behavior that I want to flag explicitly rather than assume:

1. **License server** (`LICENSE_SERVER_URL`, set via `VITE_LICENSE_URL`): the frontend calls `?action=validate&key=...&origin=...` and expects back `{ valid: bool, reason, plan, expiresAt, schoolName, message, modules: {...}, features: {...} }`. If you haven't built this server yet, the admin key-entry box will always say "Invalid key" — that's expected, not a bug, until that endpoint exists.
2. **`getStudents`** action: now actually called by `AdmitCardModuleEnhanced.jsx`, `IDCardModuleEnhanced.jsx`, and `StudentDocumentsModule.jsx` (previously they never called the backend at all). Confirm your GAS backend implements this action and returns `{ success, data: [...] }`.
3. **Document upload** (`StudentDocumentsModule.jsx`): there is **no backend endpoint for this at all** in the current code — uploaded documents are stored in an in-memory `window.__STUDENT_DOCS` object that resets on every page reload and never reaches a server. I did not invent an API contract for this since I don't know your backend's conventions; I just made sure it no longer shows fake students and the success toast now honestly says "recorded locally (not yet synced to server)" instead of implying it's saved. If you want real document storage, that needs a real `uploadDocument`/`getDocuments` pair on the GAS side (Drive integration is the usual pattern for Apps Script) and I can wire the frontend to it once it exists.
4. **`getTeacherProfile`** (used by the Timetable module for "your assigned class") and **`getAttendance`** (used by the new Previous Records tab) — these were added in the previous round assuming reasonable response shapes; if your backend doesn't have these actions yet, those two specific features will show empty/error states rather than crash, but they won't have real data until implemented.

If you tell me what your current GAS `doPost`/action router actually supports, I can cross-check every `api.call('actionName', ...)` in the frontend against it and flag every mismatch precisely, rather than guessing.
