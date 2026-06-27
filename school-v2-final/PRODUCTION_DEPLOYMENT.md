# 🚀 PRODUCTION DEPLOYMENT GUIDE - VMPS School ERP v5.0

**Date:** 2026-06-17  
**Status:** ✅ READY FOR DEPLOYMENT  
**Branch to Deploy:** `security-fixes`  
**License Server:** ✅ CONFIGURED

---

## 🎯 QUICK START (15 Minutes)

### **Step 1: Get the Code**
```bash
git clone https://gitlab.com/ahmad-khan-group1/sms.git
cd sms
git checkout security-fixes
```

### **Step 2: Deploy Backend (5 min)**
1. Open https://script.google.com
2. Open your GAS project
3. Copy these 4 files from `gas_backend/` folder:
   - Code.gs
   - auth.gs
   - fee.gs
   - erp.gs
4. Deploy as Web App
5. Copy deployment URL

### **Step 3: Deploy Frontend (10 min)**
```bash
cd react_frontend

# Create .env.production
cat > .env.production << 'EOF'
VITE_GAS_URL=YOUR_GAS_DEPLOYMENT_URL_HERE
VITE_LICENSE_URL=https://script.google.com/macros/s/AKfycby0f8WmasB9U9705Lqzcmn_hGNj4Vyi7buSVPX-gE1KI9egdyK1UrH-JDpVxALW0Q1EAA/exec
VITE_ENABLE_MOCK_DATA=false
VITE_ENABLE_DEBUG=false
EOF

# Edit and add your GAS URL
nano .env.production

# Build and deploy
npm install
npm run build
vercel --prod
```

**Done! Your system is deployed. ✅**

---

## 📁 FILES TO DEPLOY

### **Backend Files (Google Apps Script)**

**Branch:** `security-fixes`  
**Location:** `gas_backend/`

| File | Purpose | Changes |
|------|---------|----------|
| **Code.gs** | Main routing, RBAC | ✅ isAccountant() fix, audit logging |
| **auth.gs** | Authentication, passwords | ✅ Password complexity validation |
| **fee.gs** | Fee operations | ✅ Separation of duties (principal) |
| **erp.gs** | Student/teacher/marks | ✅ IDOR protection, input validation |

**Total:** 4 files (~1,500 lines)

---

### **Frontend Files (React + Vite)**

**Branch:** `security-fixes`  
**Location:** `react_frontend/`

| File | Purpose | Changes |
|------|---------|----------|
| **src/main.jsx** | App entry point | ✅ Memory leak fix |
| **src/utils/constants.js** | Configuration | ✅ Uses env variables |
| **src/utils/api.js** | API client | ✅ Uses env variables |
| **.env.production** | Environment config | ✅ CREATE NEW (see below) |

**Total:** 3 files + 1 config file

---

## ⚙️ ENVIRONMENT CONFIGURATION

### **File:** `react_frontend/.env.production`

**Create this file with the following content:**

```bash
# ============================================
# VMPS School ERP - Production Configuration
# ============================================
# Created: 2026-06-17
# Environment: Production
# Security Fixes: Applied

# Backend API URL
# Replace with your Google Apps Script deployment URL
VITE_GAS_URL=https://script.google.com/macros/s/YOUR_GAS_DEPLOYMENT_ID/exec

# License Server URL (CONFIGURED ✅)
VITE_LICENSE_URL=https://script.google.com/macros/s/AKfycby0f8WmasB9U9705Lqzcmn_hGNj4Vyi7buSVPX-gE1KI9egdyK1UrH-JDpVxALW0Q1EAA/exec

# Disable mock data in production
VITE_ENABLE_MOCK_DATA=false

# Disable debug mode in production
VITE_ENABLE_DEBUG=false

# Optional: School branding
# VITE_SCHOOL_NAME=Vidya Mandir Public School
# VITE_SCHOOL_LOGO_URL=https://your-cdn.com/logo.png
```

**⚠️ IMPORTANT:** Replace `YOUR_GAS_DEPLOYMENT_ID` with your actual deployment ID from Step 2.

---

## 🛠️ DETAILED DEPLOYMENT STEPS

### **PHASE 1: BACKUP (30 minutes)**

#### 1.1 Backup Google Sheets

```javascript
// Run this in your CURRENT GAS project (before updating)
function backupAllSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  var backupFolder = DriveApp.createFolder('VMPS_Backup_' + timestamp);
  
  var sheets = ss.getSheets();
  sheets.forEach(function(sheet) {
    var sheetName = sheet.getName();
    var data = sheet.getDataRange().getValues();
    var csv = data.map(function(row) {
      return row.map(function(cell) {
        return '"' + String(cell).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\n');
    
    backupFolder.createFile(
      sheetName + '_backup_' + timestamp + '.csv',
      csv,
      MimeType.PLAIN_TEXT
    );
  });
  
  Logger.log('Backup completed: ' + backupFolder.getUrl());
  return backupFolder.getUrl();
}
```

**Run this function and save the backup URL!**

#### 1.2 Backup Script Properties

```javascript
function backupScriptProperties() {
  var props = PropertiesService.getScriptProperties().getProperties();
  var json = JSON.stringify(props, null, 2);
  
  var timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  var fileName = 'script_properties_backup_' + timestamp + '.json';
  
  DriveApp.createFile(fileName, json, MimeType.PLAIN_TEXT);
  Logger.log('Script properties backed up: ' + fileName);
}
```

#### 1.3 Document Current State

```bash
# Create deployment log
cat > deployment_log.txt << EOF
Deployment Log - VMPS School ERP v5.0
======================================
Date: $(date)
Deployed By: $(whoami)
Backup URL: [PASTE_BACKUP_URL_HERE]
Current GAS URL: [PASTE_CURRENT_URL_HERE]
Current Frontend URL: [PASTE_CURRENT_URL_HERE]
EOF
```

---

### **PHASE 2: DEPLOY BACKEND (45 minutes)**

#### 2.1 Get the Updated Files

```bash
# Clone repository
git clone https://gitlab.com/ahmad-khan-group1/sms.git
cd sms

# Checkout security-fixes branch
git checkout security-fixes

# Verify you're on the right branch
git branch
# Should show: * security-fixes

# Navigate to backend folder
cd gas_backend
ls -la
# Should see: Code.gs, auth.gs, fee.gs, erp.gs, etc.
```

#### 2.2 Deploy to Google Apps Script

**Manual Deployment (Recommended):**

1. **Open Google Apps Script:**
   - Go to https://script.google.com
   - Open your existing VMPS ERP project

2. **Update Code.gs:**
   - Open `gas_backend/Code.gs` in your text editor
   - Copy entire content
   - Paste into GAS Code.gs
   - **DO NOT SAVE YET**

3. **Update auth.gs:**
   - Open `gas_backend/auth.gs` in your text editor
   - Copy entire content
   - Paste into GAS auth.gs
   - **DO NOT SAVE YET**

4. **Update fee.gs:**
   - Open `gas_backend/fee.gs` in your text editor
   - Copy entire content
   - Paste into GAS fee.gs
   - **DO NOT SAVE YET**

5. **Update erp.gs:**
   - Open `gas_backend/erp.gs` in your text editor
   - Copy entire content
   - Paste into GAS erp.gs
   - **DO NOT SAVE YET**

6. **Verify Syntax:**
   - Click **Run** > **Run function** > **doGet**
   - Check for syntax errors in console
   - Fix any errors before proceeding

7. **Save All Files:**
   - Press **Ctrl+S** (or **Cmd+S** on Mac)
   - Verify "All changes saved" message

8. **Deploy New Version:**
   - Click **Deploy** > **New deployment**
   - Select type: **Web app**
   - Configuration:
     - **Description:** "v5.0 Security Fixes - 2026-06-17"
     - **Execute as:** Me
     - **Who has access:** Anyone (or your domain)
   - Click **Deploy**
   - **⚠️ IMPORTANT:** Copy the deployment URL
   - **⚠️ IMPORTANT:** Keep old deployment active (for rollback)

#### 2.3 Test Backend Deployment

```bash
# Test ping endpoint
curl "YOUR_NEW_GAS_URL?action=ping"
# Expected: {"success":true,"message":"pong"}

# Test login (use your admin credentials)
curl -X POST "YOUR_NEW_GAS_URL" \
  -H "Content-Type: application/json" \
  -d '{"action":"login","userId":"admin","password":"YOUR_ADMIN_PASSWORD"}'
# Expected: {"success":true,"data":{"token":"..."}}

# Test license server
curl "https://script.google.com/macros/s/AKfycby0f8WmasB9U9705Lqzcmn_hGNj4Vyi7buSVPX-gE1KI9egdyK1UrH-JDpVxALW0Q1EAA/exec?action=ping"
# Expected: License server response
```

**⚠️ If any test fails, STOP and rollback immediately!**

---

### **PHASE 3: DEPLOY FRONTEND (30 minutes)**

#### 3.1 Configure Environment

```bash
# Navigate to frontend directory
cd react_frontend

# Create production environment file
cat > .env.production << 'EOF'
VITE_GAS_URL=YOUR_GAS_DEPLOYMENT_URL_HERE
VITE_LICENSE_URL=https://script.google.com/macros/s/AKfycby0f8WmasB9U9705Lqzcmn_hGNj4Vyi7buSVPX-gE1KI9egdyK1UrH-JDpVxALW0Q1EAA/exec
VITE_ENABLE_MOCK_DATA=false
VITE_ENABLE_DEBUG=false
EOF

# Edit the file and replace YOUR_GAS_DEPLOYMENT_URL_HERE
nano .env.production
# Or use your preferred editor

# Verify the file
cat .env.production
```

#### 3.2 Build Production Bundle

```bash
# Install dependencies
npm install

# Run production build
npm run build

# Verify build output
ls -lh dist/
# Should see: index.html, assets/ folder

# Check bundle size
du -sh dist/
# Should be < 5MB
```

#### 3.3 Test Build Locally

```bash
# Serve production build locally
npm run preview

# Open http://localhost:4173 in browser
# Test:
# - Login works
# - Dashboard loads
# - No console errors
# - License validation works

# Press Ctrl+C to stop preview
```

#### 3.4 Deploy to Hosting

**Option A: Vercel (Recommended)**

```bash
# Install Vercel CLI (if not installed)
npm install -g vercel

# Login to Vercel
vercel login

# Deploy to production
vercel --prod

# Follow prompts:
# - Set up and deploy? Yes
# - Which scope? Your account
# - Link to existing project? No (or Yes if updating)
# - Project name? vmps-school-erp
# - Directory? ./
# - Override settings? No

# Copy deployment URL
# Example: https://vmps-school-erp.vercel.app
```

**Option B: Netlify**

```bash
# Install Netlify CLI (if not installed)
npm install -g netlify-cli

# Login to Netlify
netlify login

# Deploy to production
netlify deploy --prod --dir=dist

# Follow prompts:
# - Create new site? Yes (or select existing)
# - Site name? vmps-school-erp
# - Deploy path? dist

# Copy deployment URL
# Example: https://vmps-school-erp.netlify.app
```

**Option C: Manual Upload (cPanel/FTP)**

```bash
# Zip the dist folder
cd dist
zip -r ../vmps-erp-production.zip .
cd ..

# Upload vmps-erp-production.zip to your web hosting
# Extract files to public_html or www directory
# Ensure index.html is in the root
```

#### 3.5 Test Production Frontend

```bash
# Open production URL in browser
# Example: https://vmps-school-erp.vercel.app

# Test critical flows:
# 1. Login as admin
# 2. View dashboard
# 3. Search students
# 4. View fee reports
# 5. Logout

# Check browser console for errors
# Check Network tab for API calls
# Verify license validation works
```

---

### **PHASE 4: VERIFICATION (30 minutes)**

#### 4.1 Security Tests

**Test 1: Principal Fee Restriction**
```bash
# Login as principal
# Try to collect fee
# Expected: Error "Access denied. Required: admin / accountant"
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 2: Password Complexity**
```bash
# Try to change password to "password123"
# Expected: Error about password requirements
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 3: IDOR Protection**
```bash
# Login as parent
# Try to view another student's attendance
# Expected: Error "Access denied"
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 4: Teacher Class Filter**
```bash
# Login as teacher
# Search for student in other class
# Expected: Empty results
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 5: XSS Prevention**
```bash
# Try to add student with name "<script>alert(1)</script>"
# Expected: HTML tags stripped
# Status: ⬜ PASS / ⬜ FAIL
```

#### 4.2 Functional Tests

**Test 6: Admin Login**
```bash
# Login as admin with correct password
# Expected: Success, dashboard loads
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 7: Fee Collection**
```bash
# Login as accountant
# Collect fee for a student
# Expected: Success, receipt generated
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 8: Student Search**
```bash
# Login as admin
# Search for a student
# Expected: Results displayed
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 9: License Validation**
```bash
# Check browser console
# Look for license validation messages
# Expected: License loaded successfully
# Status: ⬜ PASS / ⬜ FAIL
```

**Test 10: Performance**
```bash
# Navigate between modules 10 times
# Check response times
# Expected: < 2 seconds per page load
# Status: ⬜ PASS / ⬜ FAIL
```

#### 4.3 Monitor Logs

**Google Apps Script Logs:**
```bash
# 1. Open GAS project
# 2. Click "Executions" in left sidebar
# 3. Monitor for errors
# 4. Check execution times
# 5. Verify no quota exceeded errors
```

**Browser Console:**
```bash
# 1. Open browser DevTools (F12)
# 2. Go to Console tab
# 3. Look for errors (red text)
# 4. Look for warnings (yellow text)
# 5. Verify API calls succeed
```

---

### **PHASE 5: USER COMMUNICATION (15 minutes)**

#### 5.1 Send Notification Email

**Subject:** VMPS ERP System Update - Important Security Improvements

**Body:**
```
Dear VMPS Community,

We have successfully deployed important security updates to the VMPS School ERP system.

🔒 WHAT'S NEW:
- Enhanced password security requirements
- Improved data protection and privacy
- Better performance and reliability
- Updated user access controls

⚠️ ACTION REQUIRED:
All users must update their passwords on next login.

NEW PASSWORD REQUIREMENTS:
- At least 8 characters
- Must include uppercase letters (A-Z)
- Must include lowercase letters (a-z)
- Must include numbers (0-9)
- Must include special characters (!@#$%^&*)

EXAMPLES OF STRONG PASSWORDS:
- MySchool@2026!
- Teacher#2026Pass
- Student$2026Secure

📝 IMPORTANT CHANGES:

1. PRINCIPAL USERS:
   - Can VIEW all fee reports
   - Cannot COLLECT or MODIFY fees
   - Contact accountant for fee operations

2. TEACHER USERS:
   - Can only access assigned class students
   - Cannot view other class data
   - Verify your class assignments

3. PARENT/STUDENT USERS:
   - Enhanced privacy protection
   - Can only view own data
   - Improved security

📞 SUPPORT:
If you experience any issues:
- Email: support@vmps.edu
- Phone: [YOUR_SUPPORT_NUMBER]
- Help Desk: [YOUR_HELP_DESK_URL]

Thank you for your cooperation.

VMPS IT Team
```

#### 5.2 Update Documentation

```bash
# Update user manual
# Update admin guide
# Update training materials
# Publish to school intranet/website
```

---

## ✅ POST-DEPLOYMENT CHECKLIST

### Immediate (Within 1 hour)
- [ ] All smoke tests passed
- [ ] No errors in GAS logs
- [ ] Frontend accessible
- [ ] Admin can login
- [ ] Users notified
- [ ] Deployment log updated

### Short-term (Within 24 hours)
- [ ] Monitor error rates
- [ ] Check user feedback
- [ ] Verify all roles working
- [ ] Review audit logs
- [ ] Performance metrics normal
- [ ] No rollback needed

### Medium-term (Within 1 week)
- [ ] All users updated passwords
- [ ] No security incidents
- [ ] Performance stable
- [ ] User satisfaction survey
- [ ] Document lessons learned
- [ ] Plan next improvements

---

## 🚨 ROLLBACK PROCEDURE

**If critical issues occur:**

### Quick Rollback (5 minutes)

**Backend:**
```bash
# 1. Open Google Apps Script
# 2. Click Deploy > Manage deployments
# 3. Find previous deployment (before today)
# 4. Click ⋮ (three dots) > Activate
# 5. Confirm activation
```

**Frontend:**
```bash
# Vercel:
vercel rollback

# Netlify:
# 1. Open Netlify dashboard
# 2. Go to Deploys tab
# 3. Find previous deployment
# 4. Click "Publish deploy"
```

**Notify Users:**
```
Subject: VMPS ERP - Temporary Rollback

Dear Users,

We have temporarily rolled back the system to the previous version due to technical issues.

The system is now operational. We apologize for any inconvenience.

VMPS IT Team
```

---

## 📊 DEPLOYMENT METRICS

**Track these metrics:**

| Metric | Target | Actual |
|--------|--------|--------|
| Deployment Duration | < 2 hours | ___ |
| Downtime | 0 minutes | ___ |
| Failed Logins | < 5% | ___ |
| Error Rate | < 1% | ___ |
| User Complaints | < 10 | ___ |
| Rollback Required | No | ___ |
| Security Tests Passed | 100% | ___ |
| Performance Tests Passed | 100% | ___ |

---

## 📝 DEPLOYMENT LOG TEMPLATE

```markdown
# Deployment Log - VMPS School ERP v5.0

**Date:** YYYY-MM-DD  
**Deployed By:** [Your Name]  
**Version:** v5.0 Security Fixes

## Pre-Deployment
- **Backup URL:** [PASTE_URL]
- **Current GAS URL:** [PASTE_URL]
- **Current Frontend URL:** [PASTE_URL]

## Deployment Timeline
- **Start Time:** HH:MM
- **Backup Completed:** HH:MM
- **Backend Deployed:** HH:MM
- **Frontend Deployed:** HH:MM
- **Testing Completed:** HH:MM
- **Users Notified:** HH:MM
- **End Time:** HH:MM

## New URLs
- **New GAS URL:** [PASTE_URL]
- **New Frontend URL:** [PASTE_URL]

## Test Results
- Security Tests: PASS / FAIL
- Functional Tests: PASS / FAIL
- Performance Tests: PASS / FAIL

## Issues Encountered
[None / List issues]

## Rollback Required
☐ YES  ☐ NO

## Sign-off
**Deployed By:** ___________________  
**Verified By:** ___________________  
**Approved By:** ___________________
```

---

## 📞 SUPPORT CONTACTS

**During Deployment:**
- **Technical Lead:** [Name] - [Phone]
- **School IT:** [Name] - [Phone]
- **Emergency:** [Phone]

**Post-Deployment:**
- **Help Desk:** [Email]
- **IT Support:** [Phone]
- **GitLab Issues:** https://gitlab.com/ahmad-khan-group1/sms/-/issues

---

## ✅ FINAL CHECKLIST

Before marking deployment as complete:

- [ ] All files deployed from `security-fixes` branch
- [ ] Backend deployed to Google Apps Script
- [ ] Frontend deployed to hosting
- [ ] Environment variables configured
- [ ] License server URL configured
- [ ] All tests passed
- [ ] No errors in logs
- [ ] Users notified
- [ ] Documentation updated
- [ ] Deployment log completed
- [ ] Team debriefed

---

**Deployment Status:** ⬜ IN PROGRESS / ⬜ COMPLETE / ⬜ ROLLED BACK

**Deployed By:** ___________________  
**Date:** ___________________  
**Time:** ___________________

---

**Version:** 1.0  
**Last Updated:** 2026-06-17  
**Branch:** security-fixes  
**License Server:** ✅ CONFIGURED
