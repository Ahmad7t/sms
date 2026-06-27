# VMPS ERP v3.3 — Production Deployment Guide

## Package Contents

```
VMPS_ERP_v3.3_Production/
├── gas_backend/          ← Google Apps Script backend (6 files)
│   ├── Code.gs           ← Main router + core helpers (119 routes)
│   ├── erp.gs            ← Students, Teachers, Homework, Timetable, etc.
│   ├── fee.gs            ← Fee collection, ledger, corrections
│   ├── auth.gs           ← Login, sessions, token validation
│   ├── account.gs        ← Accounting, journal, reports
│   └── principal.gs      ← Principal dashboard, approvals, comms
│
└── react_frontend/       ← React + Vite SPA (deploy dist/ folder)
    ├── src/              ← Source (71 modules, all fixed)
    ├── dist/             ← ✅ Pre-built production bundle (deploy this)
    ├── vite.config.js
    ├── vercel.json       ← SPA routing + security headers
    └── package.json
```

---

## Step 1 — Deploy GAS Backend

### 1a. Create a new Google Apps Script project
1. Go to https://script.google.com → **New Project**
2. Name it `VMPS ERP Backend`

### 1b. Upload all 6 `.gs` files
In the GAS editor, for each file:
- Click **+** → **Script file**
- Name it exactly: `Code`, `erp`, `fee`, `auth`, `account`, `principal`
- Paste the contents of the matching `.gs` file

### 1c. Create linked Google Sheet
1. Create a new Google Spreadsheet → name it `VMPS ERP Data`
2. In GAS: **Project Settings** → paste the Spreadsheet ID under **Script Properties**:
   - Key: `SPREADSHEET_ID`  Value: *(your sheet ID from the URL)*

### 1d. Run setup
1. In GAS editor, select function **`setupSheets`** → click **Run**
2. Grant all permissions when prompted
3. This creates all 29 data sheets with correct headers

### 1e. Deploy as Web App
1. **Deploy** → **New deployment** → Type: **Web App**
2. Settings:
   - Execute as: **Me**
   - Who has access: **Anyone** *(required for frontend fetch)*
3. Click **Deploy** → copy the **Web App URL**

### 1f. Create first Admin account
Run in GAS console (Tools → Apps Script console):
```js
setupSheets();
saveUser({
  _session: { role: 'admin', userId: 'system' },
  id: 'admin',
  username: 'admin',
  name: 'System Administrator',
  email: 'admin@school.edu.in',
  role: 'admin',
  tempPass: 'Admin@1234',
  mustChange: true
});
```

---

## Step 2 — Deploy React Frontend

### Option A: Vercel (Recommended — 1 click)
```bash
cd react_frontend
npm install
npx vercel --prod
```
The `vercel.json` already has SPA routing and security headers configured.

### Option B: Netlify
```bash
cd react_frontend
npm run build
# Drag-drop the dist/ folder to Netlify dashboard
# Or: netlify deploy --prod --dir dist
```

### Option C: Any static host
```bash
cd react_frontend
npm run build
# Upload contents of dist/ to your web server
# Configure server to rewrite all routes to index.html
```

---

## Step 3 — Connect Frontend to Backend

1. Open the deployed frontend URL
2. Login as admin (username: `admin`, password: `Admin@1234`)
3. Go to **⚙️ Dev Config** (bottom of admin sidebar)
4. Paste your GAS Web App URL into **Backend URL**
5. Click **Save & Test** → should show ✅ Connected
6. You'll be prompted to change password on first login

---

## Step 4 — Initial School Data Setup

In Admin panel:
1. **School Settings** → Enter school name, board, city, logo URL, academic year
2. **Fee Config** → Add fee types and class-wise fee structure
3. **Students** → Import students (CSV) or add individually
4. **Teachers** → Add teachers and assign classes
5. **Account Center** → Create logins for all staff and parents

---

## Compatibility Summary

| Frontend Route | Backend Handler | Status |
|---|---|---|
| 48 api.call() actions | 119 router cases | ✅ All matched |
| Offline/demo mode | mockData.js | ✅ All 48 routes mocked |
| DEMO_CREDS | DEV mode only | ✅ Not in production bundle |

## Security Notes

- All sessions validated server-side in GAS on every request
- Role-based access enforced in both frontend AND backend
- Passwords stored as SHA-256 hashes (never plaintext)
- Idempotency keys prevent duplicate fee transactions
- Audit log written for every create/update/delete operation
- `X-Frame-Options: DENY` and XSS headers set via vercel.json

## Known Limitations (Backend Tasks)

- Student pagination: `getStudents` returns all students; add `class` filter for 800+ student schools
- Transport module: routes load from GAS — add routes via Admin → Transport
- Analytics: live data requires at least one session of attendance/fee data

