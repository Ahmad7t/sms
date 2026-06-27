# VMPS ERP v4.0 — Complete Implementation Guide

---

## What's in this package

```
VMPS_ERP_v4_0_Final/
├── gas_backend/          ← Google Apps Script (GAS) files — your school data backend
│   ├── Code.gs           ← Router + utilities + setup + users
│   ├── erp.gs            ← Students, teachers, attendance, timetable, transport
│   ├── fee.gs            ← Fee collection, ledger, receipts, reports
│   ├── account.gs        ← Accounting, journal, P&L, balance sheet
│   ├── auth.gs           ← Login, sessions, password management
│   └── principal.gs      ← Principal dashboard, approvals, audit
├── react_frontend/       ← React app (Vite) — the browser interface
│   ├── src/              ← All source code
│   ├── package.json
│   └── vite.config.js
└── license_server/       ← OPTIONAL: your private developer license server
    └── licenseServer.gs
```

---

## STEP 1 — Set up Google Sheets (backend database)

### 1a. Create a new Google Sheet
1. Go to [sheets.google.com](https://sheets.google.com)
2. Create a new spreadsheet
3. Name it: **VMPS ERP Database**
4. Copy the URL — you'll need the Sheet ID (the long string between `/d/` and `/edit`)

### 1b. Create a new Google Apps Script project
1. Go to [script.google.com](https://script.google.com)
2. Click **New Project**
3. Name it: **VMPS ERP Backend**
4. Delete the default `Code.gs` content

### 1c. Add all GAS files
For each file in `gas_backend/`, copy its content into the GAS editor:

1. In GAS editor, click **+** next to Files
2. Create files named: `Code`, `erp`, `fee`, `account`, `auth`, `principal`
3. Paste the content of the matching `.gs` file into each

> **Note:** GAS file names don't need the `.gs` extension in the editor.

### 1d. Link to your Google Sheet
In `Code.gs`, find this line near the top:

```javascript
const SPREADSHEET_ID = "YOUR_SPREADSHEET_ID_HERE";
```

Replace with your actual Sheet ID from Step 1a.

### 1e. Run initial setup
1. In GAS editor, select function `setupSheets` from the dropdown
2. Click **Run**
3. Grant permissions when prompted (Google will ask)
4. This creates all required sheets with correct column headers
5. Also run `seedInitialData` to add sample data for testing

### 1f. Set Script Properties
Go to **Project Settings → Script Properties**, add:

| Property | Value |
|----------|-------|
| `SCHOOL_NAME` | Vidya Mandir Public School |
| `SCHOOL_WEBSITE` | your-erp.vercel.app |
| `API_SECRET` | (any random 32-char string for security) |

### 1g. Deploy as Web App
1. Click **Deploy → New deployment**
2. Select type: **Web App**
3. Description: VMPS ERP v4.0
4. Execute as: **Me**
5. Who has access: **Anyone** (needed for frontend to call it)
6. Click **Deploy**
7. **Copy the Web App URL** — looks like:
   `https://script.google.com/macros/s/AKfy.../exec`

---

## STEP 2 — Configure the Frontend

### 2a. Paste your GAS URL
Open `react_frontend/src/utils/constants.js`:

```javascript
// Find this line:
export const LICENSE_SERVER_URL = "PASTE_YOUR_LICENSE_SERVER_URL_HERE";
```

Also open `react_frontend/src/utils/api.js` and make sure the default GAS URL placeholder is there — the admin will paste it in Dev Config UI after deploy.

### 2b. Install dependencies
```bash
cd react_frontend
npm install
```

### 2c. Build the app
```bash
npm run build
```

This creates a `dist/` folder — these are the files you deploy.

---

## STEP 3 — Deploy Frontend

### Option A: Vercel (Recommended — free)
1. Install Vercel CLI: `npm install -g vercel`
2. From `react_frontend/` folder:
   ```bash
   vercel --prod
   ```
3. Follow prompts. Root directory: `.`, Build command: `npm run build`, Output: `dist`
4. Your app will be live at `https://your-project.vercel.app`

### Option B: Netlify
1. Go to [netlify.com](https://netlify.com)
2. Drag and drop the `react_frontend/dist/` folder
3. Done — gets a `*.netlify.app` URL

### Option C: GitHub Pages
```bash
cd react_frontend
npm run build
# Then push dist/ to gh-pages branch
```

---

## STEP 4 — Connect Frontend to Backend (First-time admin setup)

1. Open your deployed ERP URL
2. Log in with: **admin / admin123** (default seed credentials)
3. Press **Ctrl+Shift+D** to open Dev Config
4. Scroll to **GAS API Connection**
5. Paste your Web App URL from Step 1g
6. Click **Test & Connect**
7. You should see ✅ Connected

> After connecting, all data is read from and written to your Google Sheets.

---

## STEP 5 — Change Default Passwords

⚠️ **Critical security step — do this immediately**

1. Log in as admin
2. Go to **Account Center** (top right avatar)
3. Change password from `admin123` to something strong
4. Log in as `principal` and change from `principal123`
5. Log in as `accountant` and change from `accountant123`

Default seed accounts created by `seedInitialData`:

| Username | Password | Role |
|----------|----------|------|
| `admin` | `admin123` | Admin |
| `principal` | `principal123` | Principal |
| `ACC01` | `accountant123` | Accountant |
| `T001` | `teacher123` | Teacher |

---

## STEP 6 — OPTIONAL: License Server (Developer Control)

If you want to control feature access per school (subscription management):

### 6a. Create a separate GAS project
1. New GAS project → name it **VMPS License Server**
2. Create a new Google Sheet for licenses
3. Paste content of `license_server/licenseServer.gs`
4. Set `LICENSE_SHEET_ID` at top of file to your sheet ID
5. Run `setupLicenseSheet()` — creates sheet structure + sample license
6. Deploy as Web App (same settings as Step 1g)
7. Copy the License Server URL

### 6b. Embed license URL in frontend (before building)
In `react_frontend/src/utils/constants.js`:
```javascript
export const LICENSE_SERVER_URL = "https://script.google.com/macros/s/YOUR_LICENSE_SERVER.../exec";
```

### 6c. Activate from school's Dev Config
1. Admin opens Dev Config (Ctrl+Shift+D)
2. Scroll to **Subscription & License**
3. Enter license key (e.g. `VMPS-K7X9-2025`)
4. Click **Activate**

---

## Role Permissions Quick Reference

| Feature | Admin | Principal | Accountant | Teacher | Parent | Student |
|---------|-------|-----------|------------|---------|--------|---------|
| Add/edit students | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Add/edit teachers | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Collect fees | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ |
| View fee ledger | ✅ | ✅ | ✅ | ❌ | ✅ (own) | ✅ (own) |
| Mark attendance | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Enter marks | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Approve discounts | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Dev Config | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## Adding a New Student (with email)

1. Log in as **admin** or **principal**
2. Go to **Students** module
3. Click **+ Add Student**
4. Fill in all details — especially:
   - **Email** (parent's email — required for welcome email)
   - **Mobile** (required)
5. Check **Send welcome email** ✅
6. Click **Add Student**

What happens automatically:
- Admission number generated (e.g. `ADM2526001`)
- Parent user account created (login: admissionNo / `Parent@2025`)
- Welcome email sent with portal link + login credentials

---

## Adding a New Teacher (with email)

1. Log in as **admin** or **principal**
2. Go to **Teachers** module
3. Click **+ Add Teacher**
4. Fill in:
   - **Employee ID** (e.g. `T005`) — this becomes their login username
   - **Email** — required for welcome email and user account
   - **Class Assignments** — click **+ Add Class**, pick class/section/subject
   - Check **⭐ CT** (Class Teacher) for their primary class
5. Check **Send welcome email** ✅
6. Click **Add Teacher**

What happens automatically:
- Teacher user account created (login: empId / `School@2025`)
- Welcome email sent with portal URL + login + class assignments
- Class teacher link updated in Classes sheet

---

## Common Issues & Fixes

### "GAS Backend not connected" / Demo mode
→ Go to Dev Config (Ctrl+Shift+D), paste GAS Web App URL, click Connect

### "License not activated" pill in topbar
→ Go to Dev Config, enter license key (if using license server), click Activate
→ OR: leave blank — all modules work in demo mode without license

### Welcome emails not sending
→ GAS MailApp has daily quota (100 emails/day free)
→ Check Script Properties: `SCHOOL_NAME` must be set
→ Check recipient email is valid

### Teacher can't see their students
→ Check teacher's user account has `linkedTeacherId` set
→ Re-save the teacher from Teachers module to auto-link

### Fee collection: student not found in search
→ Student must be added first in Students module
→ Search requires at least 2 characters

### Attendance saved but data lost
→ Attendance is saved to GAS Sheets in real time — check GAS editor Logs for errors
→ Most common: session expired — re-login

### GAS "Script function not found" error
→ Re-deploy GAS: Deploy → Manage deployments → Edit → redeploy
→ This clears GAS cache

---

## GAS Script Properties Reference

| Property | Description | Example |
|----------|-------------|---------|
| `SCHOOL_NAME` | School name in emails | `Vidya Mandir Public School` |
| `SCHOOL_WEBSITE` | ERP URL for emails | `vmps-erp.vercel.app` |
| `API_SECRET` | Security token | `abc123xyz789...` (32 chars) |

---

## Monthly Maintenance

- **Backup**: Google Sheets auto-saves version history — no action needed
- **Fee charges**: Run `generateMonthlyLedger` from GAS menu each month to charge fees
- **Student promotion**: Use **Students → Student Promotion** module at year end
- **Year-end closing**: Use **Accounts → Year-End Closing** in Analytics module

---

## Support

Built by Ahmad — VMPS ERP v4.0
For issues, check: GAS editor → Executions (shows all errors with timestamps)
