# 🔒 CRITICAL SECURITY FIXES - IMPLEMENTATION GUIDE

**Project:** VMPS School ERP v5.0  
**Repository:** https://gitlab.com/ahmad-khan-group1/sms  
**Last Updated:** 2026-06-17

---

## 📊 EXECUTIVE SUMMARY

**Total Critical Issues:** 12  
**Total High Issues:** 28  
**Estimated Fix Time:** 135 hours (3-4 weeks)  
**Current Security Score:** 55/100  
**Target Security Score:** 90/100

---

## ✅ ALREADY FIXED

The following critical issues have been addressed:

### ✅ CRITICAL #1: setupSheets() Protection
**Status:** ALREADY IMPLEMENTED  
**File:** `gas_backend/Code.gs` (Lines 100-130)

**Implementation:**
```javascript
if (action === "setup" || action === "setupSheets") {
  var sprops = PropertiesService.getScriptProperties();
  var done   = sprops.getProperty("SETUP_DONE");
  if (done) {
    out.setContent(JSON.stringify({ 
      success: false, 
      error: "Setup already completed. Authenticate as admin to re-run." 
    }));
    return out;
  }
}
```

**Verification:**
```bash
# Try to call setupSheets after initial setup
curl -X POST "YOUR_GAS_URL?action=setupSheets"
# Expected: Error "Setup already completed"
```

---

### ✅ CRITICAL #2: Negative Fee Amount Validation
**Status:** ALREADY IMPLEMENTED  
**File:** `gas_backend/fee.gs` (Lines 260-265)

**Implementation:**
```javascript
function collectFee(p) {
  var amount = parseFloat(p.amount);
  if (isNaN(amount) || amount <= 0) throw new Error("Invalid amount");
  if (amount > 500000) throw new Error("Amount exceeds ₹5,00,000 limit");
  // ...
}
```

**Verification:**
```javascript
// Test negative amount
api.call('collectFee', { admissionNo: 'STU001', amount: -1000 });
// Expected: Error "Invalid amount"
```

---

### ✅ CRITICAL #3: Environment Configuration
**Status:** FIXED IN LATEST COMMIT  
**Files Added:**
- `react_frontend/.env.development`
- `react_frontend/.env.production`
- `react_frontend/.env.example`

**Next Steps:**
1. Copy `.env.example` to `.env.development`
2. Fill in your GAS deployment URLs
3. Test the application

---

## 🔴 CRITICAL FIXES REQUIRED

### CRITICAL #4: Principal Can Modify Fees

**Issue:** Principal role has write access to financial records (separation of duties violation)

**File:** `gas_backend/fee.gs`  
**Function:** `collectFee()`, `correctPayment()`, `saveClassFeeConfig()`

**Current Code:**
```javascript
function collectFee(p) {
  if (!isAccountant(p._session)) throw new Error("Accountant/Admin/Principal role required");
  // ...
}
```

**Fix:**
```javascript
function collectFee(p) {
  // Remove principal from fee write operations
  requireRole(p._session, ["admin", "accountant"]);
  // ...
}
```

**Files to Update:**
1. `gas_backend/fee.gs` - Line ~260 (collectFee)
2. `gas_backend/fee.gs` - Line ~450 (correctPayment)
3. `gas_backend/fee.gs` - Line ~45 (saveClassFeeConfig)

**Search & Replace:**
```bash
# Find all instances
grep -n "isAccountant" gas_backend/fee.gs

# Replace with:
requireRole(p._session, ["admin", "accountant"]);
```

**Testing:**
```javascript
// Login as principal
const principalApi = makeApi(gasUrl);
await principalApi.call('login', { userId: 'principal', password: 'xxx' });

// Try to collect fee
const result = await principalApi.call('collectFee', {
  admissionNo: 'STU001',
  amount: 1000
});

// Expected: Error "Access denied"
console.assert(result.success === false);
```

**Severity:** CRITICAL  
**CVSS:** 8.2  
**Estimated Time:** 30 minutes

---

### CRITICAL #5: License Server Not Configured

**Issue:** Hardcoded placeholder breaks all premium features

**File:** `react_frontend/src/utils/constants.js`  
**Status:** FIXED (now uses environment variable)

**Action Required:**
1. Deploy license server to Google Apps Script
2. Get deployment URL
3. Add to `.env.development`:

```bash
VITE_LICENSE_URL=https://script.google.com/macros/s/YOUR_LICENSE_ID/exec
```

**License Server Deployment:**

1. Go to https://script.google.com
2. Create new project: "VMPS License Server"
3. Copy `license_server/licenseServer.gs`
4. Update line 11:
   ```javascript
   const LICENSE_SHEET_ID = "YOUR_GOOGLE_SHEET_ID";
   ```
5. Deploy as Web App:
   - Execute as: Me
   - Who has access: Anyone
6. Copy deployment URL
7. Add to `.env.development`

**Testing:**
```javascript
// Check license validation
import { loadLicense } from './utils/license.js';

const license = await loadLicense();
console.log('License loaded:', license);
// Expected: Valid license object
```

**Severity:** CRITICAL  
**Impact:** All premium features locked  
**Estimated Time:** 2 hours

---

## 🟠 HIGH PRIORITY FIXES

### HIGH #1: IDOR in Attendance Endpoint

**Issue:** Parent/student can view other students' attendance

**File:** `gas_backend/erp.gs`  
**Function:** `getAttendance()`  
**Line:** ~453

**Current Code:**
```javascript
function getAttendance(p) {
  if (!p._session) throw new Error("Authentication required");
  // RBAC FIX: parent/student must supply studentId AND must own it.
  if (['parent','student'].includes(p._session.role)) {
    if (!p.studentId) throw new Error("studentId is required");
    assertParentOwns(p._session, p.studentId);
  }
  // ...
}
```

**Status:** PARTIALLY FIXED (uses studentId, but frontend sends admissionNo)

**Issue:** Frontend sends `admissionNo` but backend expects `studentId`

**Fix Option 1 - Update Backend:**
```javascript
function getAttendance(p) {
  if (!p._session) throw new Error("Authentication required");
  
  // Support both studentId and admissionNo
  var studentIdentifier = p.studentId || p.admissionNo;
  
  if (['parent','student'].includes(p._session.role)) {
    if (!studentIdentifier) throw new Error("Student identifier required");
    assertParentOwns(p._session, studentIdentifier);
  }
  
  var rows = getRows(SHEETS.ATTENDANCE);
  // ... rest of function
  if (studentIdentifier) {
    rows = rows.filter(function(r) { 
      return r.studentId === studentIdentifier || r.admissionNo === studentIdentifier;
    });
  }
  // ...
}
```

**Fix Option 2 - Update Frontend:**
Update all attendance API calls to use `studentId` instead of `admissionNo`

**Testing:**
```javascript
// Login as parent A
const parentA = await api.call('login', { userId: 'parent1', password: 'xxx' });

// Try to view parent B's child attendance
const result = await api.call('getAttendance', { 
  admissionNo: 'CHILD_OF_PARENT_B' 
});

// Expected: Error "Access denied"
console.assert(result.success === false);
```

**Severity:** HIGH  
**CWE:** CWE-639 (Authorization Bypass)  
**Estimated Time:** 1 hour

---

### HIGH #2: Teacher Can Search All Students

**Issue:** Teacher can search students outside their classes (PII breach)

**File:** `gas_backend/erp.gs`  
**Function:** `searchStudents()`  
**Line:** ~55

**Current Code:**
```javascript
function searchStudents(p) {
  requireRole(p._session, ["admin","principal","accountant","teacher"]);
  var q = String(p.q||"").toLowerCase().trim();
  if (!q || q.length<2) return ok([]);
  var transport = getRows(SHEETS.STUDENT_TRANSPORT);
  return ok(
    getRows(SHEETS.STUDENTS)
      .filter(function(s){
        return s.status!=="inactive" && (
          // ... search logic
        );
      })
      .slice(0,25)
      // ...
  );
}
```

**Fix:**
```javascript
function searchStudents(p) {
  requireRole(p._session, ["admin","principal","accountant","teacher"]);
  var q = String(p.q||"").toLowerCase().trim();
  if (!q || q.length<2) return ok([]);
  
  // Get teacher's classes if teacher role
  var teacherClasses = [];
  if (p._session.role === "teacher") {
    var teacherUser = getRows(SHEETS.USERS).find(function(u) {
      return u.username === p._session.username;
    });
    var linkedTchId = teacherUser && teacherUser.linkedTeacherId ? teacherUser.linkedTeacherId : null;
    var teacher = linkedTchId
      ? getRows(SHEETS.TEACHERS).find(function(t) { return t.id === linkedTchId; })
      : getRows(SHEETS.TEACHERS).find(function(t) {
          return t.empId === p._session.username || t.name === p._session.name;
        });
    teacherClasses = teacher && teacher.classes
      ? String(teacher.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean)
      : [];
  }
  
  var transport = getRows(SHEETS.STUDENT_TRANSPORT);
  var results = getRows(SHEETS.STUDENTS)
    .filter(function(s){
      return s.status!=="inactive" && (
        String(s.admissionNo||"").toLowerCase().includes(q) ||
        String(s.name||"").toLowerCase().includes(q) ||
        String(s.fatherName||"").toLowerCase().includes(q) ||
        String(s.mobile||"").includes(q) ||
        String(s.rollNo||"").includes(q) ||
        String(s.class||"").toLowerCase().includes(q) ||
        (String(s.class||"")+"-"+String(s.section||"")).toLowerCase().includes(q)
      );
    });
  
  // Apply class filter for teachers
  if (p._session.role === "teacher" && teacherClasses.length > 0) {
    results = results.filter(function(s) {
      return teacherClasses.indexOf(s.class) > -1 || 
             teacherClasses.indexOf(s.class + "-" + s.section) > -1;
    });
  }
  
  return ok(
    results.slice(0,25).map(function(s){
      var t = transport.find(function(t){ return t.admissionNo===s.admissionNo && t.status==="active"; });
      return Object.assign({}, s, {
        id:        s.admissionNo,
        hasBus:    !!(t || asBool(s.hasBus)),
        routeName: t ? t.routeName : (s.routeName||""),
        routeFee:  t ? parseFloat(t.routeFee||0) : parseFloat(s.routeFee||0),
      });
    })
  );
}
```

**Testing:**
```javascript
// Login as teacher assigned to Class 10-A only
const teacherApi = await api.call('login', { userId: 'T001', password: 'xxx' });

// Search for student in Class 9-A (not assigned)
const result = await teacherApi.call('searchStudents', { q: 'Class9Student' });

// Expected: Empty results
console.assert(result.data.length === 0);
```

**Severity:** HIGH  
**CWE:** CWE-639 (Authorization Bypass)  
**Estimated Time:** 1 hour

---

### HIGH #3: Input Validation Missing

**Issue:** Multiple forms accept invalid data

**Files:**
- `gas_backend/erp.gs` - addStudent()
- `gas_backend/erp.gs` - saveTeacher()
- `gas_backend/fee.gs` - collectFee()

**Fix for addStudent():**

**File:** `gas_backend/erp.gs`  
**Function:** `addStudent()`  
**Line:** ~180

**Add after `requireRole()`:**
```javascript
function addStudent(p) {
  requireRole(p._session, ["admin","principal"]);
  
  // Validate required fields
  if (!p.admissionNo || !p.name || !p.class) {
    throw new Error("Admission number, name, and class are required");
  }
  
  // Check for duplicate admission number
  var existing = getRows(SHEETS.STUDENTS).find(function(s) {
    return s.admissionNo === p.admissionNo && s.status !== "inactive";
  });
  if (existing) {
    throw new Error("Admission number " + p.admissionNo + " already exists");
  }
  
  // Validate email format if provided
  if (p.email && p.email.trim()) {
    var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(p.email)) {
      throw new Error("Invalid email format");
    }
  }
  
  // Validate phone number (10 digits)
  if (p.mobile && p.mobile.trim()) {
    var cleanPhone = p.mobile.replace(/[\s-]/g, "");
    var phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(cleanPhone)) {
      throw new Error("Mobile number must be 10 digits");
    }
  }
  
  // Sanitize input to prevent XSS
  p.name = String(p.name || "").replace(/<[^>]*>/g, "").trim();
  p.fatherName = String(p.fatherName || "").replace(/<[^>]*>/g, "").trim();
  p.motherName = String(p.motherName || "").replace(/<[^>]*>/g, "").trim();
  p.address = String(p.address || "").replace(/<[^>]*>/g, "").trim();
  
  // ... rest of function
}
```

**Testing:**
```javascript
// Test duplicate admission number
const result1 = await api.call('addStudent', {
  admissionNo: 'ADM001', // Already exists
  name: 'Test Student',
  class: '10-A'
});
console.assert(result1.success === false);

// Test invalid email
const result2 = await api.call('addStudent', {
  admissionNo: 'ADM999',
  name: 'Test Student',
  class: '10-A',
  email: 'notanemail'
});
console.assert(result2.success === false);

// Test invalid phone
const result3 = await api.call('addStudent', {
  admissionNo: 'ADM999',
  name: 'Test Student',
  class: '10-A',
  mobile: '123' // Too short
});
console.assert(result3.success === false);
```

**Severity:** HIGH  
**CWE:** CWE-20 (Improper Input Validation)  
**Estimated Time:** 2 hours

---

### HIGH #4: Password Complexity Enhancement

**Issue:** Current password policy only checks length (8 chars)

**File:** `gas_backend/auth.gs`  
**Functions:** `changeOwnPassword()`, `resetPassword()`, `saveUser()`

**Current Validation:**
```javascript
if (String(p.newPassword).length < 8) throw new Error("Password must be at least 8 characters");
```

**Enhanced Validation Function:**

Add this helper function at the top of `auth.gs`:

```javascript
/**
 * Validates password complexity requirements
 * @param {string} password - Password to validate
 * @throws {Error} If password doesn't meet requirements
 */
function validatePasswordComplexity(password) {
  var pw = String(password);
  
  if (pw.length < 8) {
    throw new Error("Password must be at least 8 characters long");
  }
  
  if (pw.length > 128) {
    throw new Error("Password must not exceed 128 characters");
  }
  
  if (!/[A-Z]/.test(pw)) {
    throw new Error("Password must contain at least one uppercase letter (A-Z)");
  }
  
  if (!/[a-z]/.test(pw)) {
    throw new Error("Password must contain at least one lowercase letter (a-z)");
  }
  
  if (!/[0-9]/.test(pw)) {
    throw new Error("Password must contain at least one number (0-9)");
  }
  
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw)) {
    throw new Error("Password must contain at least one special character (!@#$%^&* etc.)");
  }
  
  // Check for common weak passwords
  var weakPasswords = [
    'password', 'password1', 'password123', '12345678', 'qwerty123',
    'admin123', 'welcome123', 'letmein123'
  ];
  if (weakPasswords.indexOf(pw.toLowerCase()) > -1) {
    throw new Error("This password is too common. Please choose a stronger password.");
  }
}
```

**Update changeOwnPassword():**
```javascript
function changeOwnPassword(p) {
  if (!p._session) throw new Error("Not logged in");
  if (!p.currentPassword || !p.newPassword) throw new Error("currentPassword and newPassword required");
  
  // Use new validation function
  validatePasswordComplexity(p.newPassword);
  
  if (p.currentPassword === p.newPassword) {
    throw new Error("New password must differ from current password");
  }
  
  // ... rest of function
}
```

**Update resetPassword():**
```javascript
function resetPassword(p) {
  requireRole(p._session, ["admin"]);
  if (!p.userId || !p.newPassword) throw new Error("userId and newPassword required");
  
  // Use new validation function
  validatePasswordComplexity(p.newPassword);
  
  // ... rest of function
}
```

**Update saveUser():**
```javascript
function saveUser(p) {
  requireRole(p._session, ["admin"]);
  var isNew = !p.id;
  if (isNew) {
    if (!p.username || !p.password || !p.role) throw new Error("username, password and role required");
    
    // Use new validation function
    validatePasswordComplexity(p.password);
    
    // ... rest of function
  }
}
```

**Frontend Password Strength Indicator:**

Add to `react_frontend/src/pages/AccountCenter.jsx`:

```javascript
function PasswordStrengthIndicator({ password }) {
  const checks = [
    { label: 'At least 8 characters', test: (pw) => pw.length >= 8 },
    { label: 'Uppercase letter', test: (pw) => /[A-Z]/.test(pw) },
    { label: 'Lowercase letter', test: (pw) => /[a-z]/.test(pw) },
    { label: 'Number', test: (pw) => /[0-9]/.test(pw) },
    { label: 'Special character', test: (pw) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw) },
  ];
  
  const passed = checks.filter(c => c.test(password)).length;
  const strength = passed === 5 ? 'Strong' : passed >= 3 ? 'Medium' : 'Weak';
  const color = passed === 5 ? '#10b981' : passed >= 3 ? '#f59e0b' : '#ef4444';
  
  return React.createElement('div', { style: { marginTop: 8 } },
    React.createElement('div', { style: { fontSize: 11, fontWeight: 600, color } }, 
      'Password Strength: ' + strength
    ),
    React.createElement('div', { style: { marginTop: 4 } },
      checks.map((check, i) => 
        React.createElement('div', { 
          key: i, 
          style: { 
            fontSize: 11, 
            color: check.test(password) ? '#10b981' : '#9ca3af',
            marginTop: 2
          }
        },
          (check.test(password) ? '✓ ' : '○ ') + check.label
        )
      )
    )
  );
}
```

**Testing:**
```javascript
// Test weak password
const result1 = await api.call('changeOwnPassword', {
  currentPassword: 'OldPass123!',
  newPassword: 'weak'
});
console.assert(result1.success === false);
console.assert(result1.message.includes('8 characters'));

// Test no uppercase
const result2 = await api.call('changeOwnPassword', {
  currentPassword: 'OldPass123!',
  newPassword: 'nouppercas3!'
});
console.assert(result2.success === false);

// Test strong password
const result3 = await api.call('changeOwnPassword', {
  currentPassword: 'OldPass123!',
  newPassword: 'NewStr0ng!Pass'
});
console.assert(result3.success === true);
```

**Severity:** HIGH  
**CWE:** CWE-521 (Weak Password Requirements)  
**Estimated Time:** 2 hours

---

### HIGH #5: Memory Leak in Event Listeners

**Issue:** Event listeners not cleaned up, causing memory leaks

**File:** `react_frontend/src/main.jsx`  
**Lines:** 45-52

**Current Code:**
```javascript
['mousedown', 'mousemove', 'keypress', 'touchstart', 'scroll', 'click'].forEach(function (ev) {
  document.addEventListener(ev, resetTimer, { passive: true });
});
resetTimer();
```

**Fix:**
```javascript
var events = ['mousedown', 'mousemove', 'keypress', 'touchstart', 'scroll', 'click'];
events.forEach(function (ev) {
  document.addEventListener(ev, resetTimer, { passive: true });
});
resetTimer();

// FIX: Cleanup event listeners to prevent memory leaks
window.addEventListener('beforeunload', function() {
  events.forEach(function(ev) {
    document.removeEventListener(ev, resetTimer);
  });
  clearTimeout(timer);
});
```

**Testing:**
```javascript
// Open Chrome DevTools > Memory
// 1. Take heap snapshot
// 2. Navigate between modules 50 times
// 3. Take another heap snapshot
// 4. Compare - should see minimal growth
```

**Severity:** MEDIUM  
**Impact:** Performance degradation over time  
**Estimated Time:** 30 minutes

---

## 📋 IMPLEMENTATION CHECKLIST

### Phase 1: Critical Fixes (Week 1)
- [ ] ✅ setupSheets() protection (already done)
- [ ] ✅ Negative amount validation (already done)
- [ ] ✅ Environment configuration (already done)
- [ ] ⬜ Remove principal from fee operations
- [ ] ⬜ Configure license server

### Phase 2: High Priority (Week 2)
- [ ] ⬜ Fix IDOR in attendance
- [ ] ⬜ Fix teacher search filter
- [ ] ⬜ Add input validation
- [ ] ⬜ Enhance password policy
- [ ] ⬜ Fix memory leaks

### Phase 3: Testing (Week 3)
- [ ] ⬜ Unit tests for all fixes
- [ ] ⬜ Integration tests
- [ ] ⬜ Security penetration testing
- [ ] ⬜ Performance testing
- [ ] ⬜ User acceptance testing

### Phase 4: Documentation (Week 4)
- [ ] ⬜ Update API documentation
- [ ] ⬜ Update user manual
- [ ] ⬜ Create admin guide
- [ ] ⬜ Security best practices
- [ ] ⬜ Deployment guide

---

## 🧪 TESTING PROCEDURES

### Security Testing

**1. Authentication Testing**
```bash
# Test brute force protection
for i in {1..10}; do
  curl -X POST "$GAS_URL?action=login" \
    -d '{"userId":"admin","password":"wrong"}'
done
# Expected: Locked after 5 attempts
```

**2. Authorization Testing**
```javascript
// Test RBAC
const roles = ['admin', 'principal', 'teacher', 'parent', 'student'];
for (const role of roles) {
  const api = await login(role);
  
  // Try to access restricted endpoints
  const tests = [
    { action: 'collectFee', shouldFail: !['admin', 'accountant'].includes(role) },
    { action: 'addStudent', shouldFail: !['admin', 'principal'].includes(role) },
    { action: 'getStudents', shouldFail: ['parent', 'student'].includes(role) },
  ];
  
  for (const test of tests) {
    const result = await api.call(test.action, {});
    console.assert(result.success !== test.shouldFail, 
      `${role} ${test.action}: expected ${test.shouldFail ? 'fail' : 'success'}`);
  }
}
```

**3. Input Validation Testing**
```javascript
// Test XSS prevention
const xssPayloads = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  'javascript:alert(1)',
  '<svg onload=alert(1)>'
];

for (const payload of xssPayloads) {
  const result = await api.call('addStudent', {
    admissionNo: 'TEST001',
    name: payload,
    class: '10-A'
  });
  
  // Verify payload is sanitized
  const student = await api.call('getStudentProfile', { admissionNo: 'TEST001' });
  console.assert(!student.data.name.includes('<'), 'XSS payload not sanitized');
}
```

### Performance Testing

**1. Load Testing**
```javascript
// Simulate 100 concurrent users
const users = Array.from({ length: 100 }, (_, i) => `user${i}`);
const promises = users.map(async (user) => {
  const start = Date.now();
  await api.call('getStudents', {});
  return Date.now() - start;
});

const times = await Promise.all(promises);
const avg = times.reduce((a, b) => a + b) / times.length;
console.log('Average response time:', avg, 'ms');
// Expected: < 2000ms
```

**2. Memory Testing**
```javascript
// Monitor memory usage
const initialMemory = performance.memory.usedJSHeapSize;

// Navigate 100 times
for (let i = 0; i < 100; i++) {
  // Navigate to different modules
  window.location.hash = '#/students';
  await new Promise(r => setTimeout(r, 100));
  window.location.hash = '#/fees';
  await new Promise(r => setTimeout(r, 100));
}

const finalMemory = performance.memory.usedJSHeapSize;
const growth = finalMemory - initialMemory;
console.log('Memory growth:', (growth / 1024 / 1024).toFixed(2), 'MB');
// Expected: < 50MB
```

---

## 📞 SUPPORT

If you encounter issues during implementation:

1. Check the error logs in GAS execution logs
2. Verify environment variables are set correctly
3. Test in isolation (one fix at a time)
4. Rollback if needed using Git

**Need Help?**
- Create an issue in GitLab
- Check the audit report for detailed analysis
- Review the testing guide

---

## ✅ VERIFICATION

After implementing all fixes:

1. Run full test suite
2. Perform security scan
3. Check performance metrics
4. Review audit logs
5. Get sign-off from stakeholders

**Expected Results:**
- Security Score: 90+/100
- All critical issues resolved
- All high issues resolved
- Performance targets met
- Ready for production deployment

---

**Last Updated:** 2026-06-17  
**Version:** 1.0  
**Status:** In Progress
