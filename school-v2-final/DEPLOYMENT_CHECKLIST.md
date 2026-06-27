# VMPS ERP v4.0 — Production Deployment Checklist

Complete every item in order. Do NOT skip any step.

---

## BEFORE DEPLOY — GAS Backend

### Script Properties (GAS → Project Settings → Script Properties)
- [ ] `SPREADSHEET_ID` — your Google Sheet ID
- [ ] `SCHOOL_NAME` — e.g. `Vidya Mandir Public School`
- [ ] `SCHOOL_WEBSITE` — e.g. `vmps-erp.vercel.app`
- [ ] `API_SECRET` — random 32+ char string (generate: open browser console → `crypto.randomUUID()`)
- [ ] `PW_SECRET` — random 32+ char string (different from API_SECRET, used for HMAC password hashing)

### GAS Setup
- [ ] All 6 `.gs` files pasted (Code, erp, fee, account, auth, principal)
- [ ] `setupSheets()` run → check Executions log for errors
- [ ] `seedInitialData()` run → **immediately** copy all 5 passwords from Execution log
- [ ] Deploy as Web App: Execute as Me, Anyone has access → copy URL

---

## BEFORE DEPLOY — Frontend

### constants.js
- [ ] `LICENSE_SERVER_URL` updated (if using license server), or left as placeholder (all modules enabled without it)

### api.js
- [ ] Verify `_apiProxy.gasUrl` starts empty (admin sets it via DevConfig after deploy)

### Build
```bash
cd react_frontend
npm install
npm run build
```
- [ ] Build completes without errors
- [ ] `dist/` folder created
- [ ] `dist/index.html` exists
- [ ] `dist/assets/` contains chunked JS files

### vercel.json verification
- [ ] `Content-Security-Policy` header present
- [ ] `X-Frame-Options: DENY` present
- [ ] SPA rewrite `"source": "/(.*)"` → `"/index.html"` present

---

## DEPLOY

### Vercel
```bash
cd react_frontend
vercel --prod
```
- [ ] Deployment URL noted
- [ ] Site loads (shows Login page)
- [ ] No console errors on load

---

## POST-DEPLOY — First-time Setup

### Connect to GAS
- [ ] Login with `admin` using password from seed execution log
- [ ] Press `Ctrl+Shift+D` → Dev Config
- [ ] Paste GAS Web App URL → click Test & Connect
- [ ] Green ✅ appears

### Change ALL Default Passwords (CRITICAL)
Log in as each role and change password immediately:
- [ ] `admin` → new strong password (≥ 12 chars, mix of upper/lower/number/symbol)
- [ ] `principal` → new strong password
- [ ] `ACC01` → new strong password
- [ ] `ACC02` → new strong password
- [ ] `T001` → new strong password

### License (if using)
- [ ] License server GAS deployed
- [ ] `setupLicenseSheet()` run in license server GAS
- [ ] School entry created in License Sheet
- [ ] Key activated in ERP Dev Config → green ✅

---

## SECURITY VERIFICATION

- [ ] Login with wrong password 5 times → account locked (test then unlock from admin panel)
- [ ] Try accessing `/students` route directly without login → redirected to login
- [ ] Check Network tab: GAS URL not exposed in any HTML response
- [ ] `DEMO_CREDS` in browser console → `{}` (empty, production build correct)
- [ ] CSP header visible in Network → Response Headers for any page request

---

## FEE MODULE VERIFICATION

- [ ] Add test student via Students module
- [ ] Collect ₹100 fee → receipt generated with receipt number
- [ ] Click Collect again immediately (double-click test) → only ONE receipt created (idempotency working)
- [ ] Check Google Sheet "Transactions" tab → exactly 1 row for the test collection

---

## EXAM MODULE VERIFICATION

- [ ] Add exam via Exam Config
- [ ] Enter marks as teacher → saved
- [ ] Check sheet "Marks" tab → rows present
- [ ] Attempt to enter marks for different subject → blocked with error

---

## ROLLBACK PLAN

If anything breaks after deploy:
1. GAS: Manage Deployments → edit → select previous version
2. Vercel: `vercel rollback` or dashboard → Deployments → promote previous
3. Data: Google Sheets has full version history (File → Version History)
