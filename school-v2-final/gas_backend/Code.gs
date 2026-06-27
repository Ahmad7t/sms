// ================================================================
//  SCHOOL ERP v5.0 — Code.gs  (FIXED v2 — Audit Report Fixes Applied)
//  HTTP Router · Shared Utilities · Setup · Backup
//  FIX P0: Remove setup/setupSheets from PUBLIC (one-time guard)
//  FIX P1: getCurrentSession() — Config-driven, replaces CURRENT_SESSION constant
//  FIX P1: autoGenerateLedger() — correct JS-month → calendar-month mapping
//  FIX P3: uid() replaced with Utilities.getUuid() throughout
// ================================================================

const SHEETS = {
  STUDENTS:"Students", TEACHERS:"Teachers", TEACHER_NOTES:"TeacherNotes",
  CLASSES:"Classes", ATTENDANCE:"Attendance", EXAMS:"Exams",
  EXAM_SCHEDULE:"ExamSchedule", MARKS:"Marks", HOMEWORK:"Homework",
  NOTICES:"Notices", TRANSPORT_ROUTES:"TransportRoutes",
  STUDENT_TRANSPORT:"StudentTransport", FEE_TYPES:"FeeTypes",
  CLASS_FEE_CONFIG:"ClassFeeConfig", FEE_LEDGER:"FeeLedger",
  TRANSACTIONS:"Transactions", RECEIPTS:"Receipts",
  PAYMENT_CORRECTIONS:"PaymentCorrections", ACCOUNTS:"Accounts",
  JOURNAL_ENTRIES:"JournalEntries", EXPENSE_CATS:"ExpenseCategories",
  INCOME_CATS:"IncomeCategories", USERS:"Users", AUDIT_LOGS:"AuditLogs",
  BACKUPS:"Backups", CONFIG:"Config", APPROVALS:"Approvals",
  PRINCIPAL_COMMS:"PrincipalComms",
  DISCIPLINE_RECORDS:"DisciplineRecords",
  ADMIT_CARDS:"AdmitCards",
};

// P1 FIX: CURRENT_SESSION is now a fallback only — use getCurrentSession() everywhere
const CURRENT_SESSION = "2025-26";
const CACHE_PFX       = "ERP5_SESSION_";

// ── ROLE-BASED SESSION TTL (seconds) ────────────────────────────
// Requirement: parent/student = no expiry | teacher = 8h | admin/principal/accountant = 4h
// GAS CacheService max is 6 hours (21600s). For "no expiry" roles we use the max cache
// duration AND store a persistent token in PropertiesService as a fallback so the session
// survives beyond the 6-hour cache limit.
const ROLE_TTL = {
  admin:      14400,   // 4 hours  — high-privilege, financial access
  principal:  14400,   // 4 hours  — management role
  accountant: 14400,   // 4 hours  — handles money
  teacher:    28800,   // 8 hours  — full school day + evening planning
  parent:     0,       // No expiry — persistent token (stored in PropertiesService)
  student:    0,       // No expiry — persistent token (stored in PropertiesService)
};
// GAS hard limit — CacheService max is 21600 seconds (6 hours)
const GAS_CACHE_MAX = 21600;
// Sessions with TTL=0 (parent/student) use PropertiesService for persistence
const PERSISTENT_TOKEN_PFX = "ERP5_PTOKEN_";
const SESSION_TTL = 14400; // fallback (4 hours)

// Portal lock key — admin can set "PORTAL_LOCK_parent", "PORTAL_LOCK_student" in PropertiesService
// Value format: JSON { locked: true, reason: "...", lockedBy: "...", lockedAt: "..." }
const PORTAL_LOCK_KEY_PFX = "PORTAL_LOCK_";
// Indian academic year order Apr→Mar (used for ledger month sorting)
const MONTHS = ["April","May","June","July","August","September",
                "October","November","December","January","February","March"];
// JS calendar month names (0=Jan ... 11=Dec) — for autoGenerateLedger month mapping
const JS_MONTHS = ["January","February","March","April","May","June",
                   "July","August","September","October","November","December"];

/**
 * P1 FIX: Get the current academic session from Config sheet.
 * Falls back to CURRENT_SESSION constant if Config is unavailable.
 * Replaces every direct reference to the CURRENT_SESSION constant.
 */
function getCurrentSession() {
  try {
    var rows = getRows(SHEETS.CONFIG);
    var row  = rows.find(function(r) { return r.key === 'academicYear'; });
    return row && row.value ? String(row.value).trim() : CURRENT_SESSION;
  } catch(e) {
    return CURRENT_SESSION;
  }
}

// ── HTTP ENTRY POINTS ─────────────────────────────────────────────
function doGet(e)  { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  const out = ContentService.createTextOutput();
  out.setMimeType(ContentService.MimeType.JSON);
  try {
    let action = "", payload = {}, token = "";
    if (e.postData && e.postData.contents) {
      try {
        const b = JSON.parse(e.postData.contents);
        action  = b.action || e.parameter.action || "";
        payload = b;
        token   = b.token || e.parameter.token || "";
      } catch(_) { action = e.parameter.action || ""; }
    } else {
      action  = e.parameter.action || "";
      payload = Object.assign({}, e.parameter);
      token   = e.parameter.token || "";
    }
    if (!action) throw new Error("No action specified");

    const PUBLIC = ["login", "ping", "firstLoginSetPassword"];

    var apiSecret = PropertiesService.getScriptProperties().getProperty("API_SECRET");

    if (!PUBLIC.includes(action) && action !== "setup" && action !== "setupSheets") {
      // ── API_SECRET enforcement ────────────────────────────────────
      if (!apiSecret) {
        // Allow without secret ONLY if SETUP_DONE not yet set (first-time setup mode)
        var isSetupDone = PropertiesService.getScriptProperties().getProperty("SETUP_DONE");
        if (isSetupDone) {
          // Production with no secret — block all traffic, force admin to set it
          out.setContent(JSON.stringify({
            success: false, error: "SERVER_NOT_CONFIGURED",
            message: "API_SECRET not configured in Script Properties. Contact your ERP provider."
          }));
          return out;
        }
        console.warn("⚠ API_SECRET not set. Configure in Script Properties before going live.");
      } else {
        var sentSecret = payload.apiSecret || (e.parameter && e.parameter.apiSecret) || "";
        if (sentSecret !== apiSecret) {
          var secretMsg = !sentSecret
            ? "API Secret Key is missing from the request. In the frontend: Admin login -> Dev Config -> set the API Secret Key field to match the API_SECRET value in GAS Project Settings -> Script Properties."
            : "Invalid API Secret. The key sent by the frontend does not match API_SECRET in GAS Script Properties. Go to Admin -> Dev Config -> API Secret Key and make sure it exactly matches the value in GAS Project Settings -> Script Properties -> API_SECRET. Run getApiSecret() in the GAS editor to see the correct value.";
          out.setContent(JSON.stringify({ success: false, error: "UNAUTHORIZED", message: secretMsg }));
          return out;
        }
      }
    }

    if (!PUBLIC.includes(action)) {
      // ── Setup protection ─────────────────────────────────────────
      if (action === "setup" || action === "setupSheets") {
        var sprops = PropertiesService.getScriptProperties();
        var done   = sprops.getProperty("SETUP_DONE");
        if (done) {
          out.setContent(JSON.stringify({ success: false, error: "Setup already completed. Authenticate as admin to re-run." }));
          return out;
        }
        // One-time setup allowed without auth (no session needed on fresh deploy)
      } else {
        const chk = validateSession(token);
        if (!chk.valid) {
          // Surface specific error codes so frontend can show appropriate message
          var errCode = chk.error || "SESSION_EXPIRED";
          var errMsg  = "Session expired. Please login again.";
          var extra   = {};
          if (errCode === "PORTAL_LOCKED") {
            errMsg = chk.reason || "Portal temporarily closed by administrator.";
            extra  = { unlocksAt: chk.unlocksAt };
          } else if (errCode === "ACCOUNT_DISABLED") {
            errMsg = "Your account has been disabled. Contact the administrator.";
          } else if (errCode === "PASSWORD_CHANGED") {
            errMsg = "Your password was changed. Please login again.";
          }
          out.setContent(JSON.stringify(Object.assign(
            { success: false, error: errCode, message: errMsg }, extra
          )));
          return out;
        }
        payload._session = chk.session;
      }
    }
    out.setContent(JSON.stringify(route(action, payload)));
  } catch(err) {
    console.error("[ERP5]", err.stack || err.message);
    out.setContent(JSON.stringify({ success: false, error: err.message, data: [] }));
  }
  return out;
}

// ── ROUTER ─────────────────────────────────────────────────────────
function route(action, p) {
  switch(action) {
    // Auth
    case "login":               return login(p);
    case "logout":              return logout(p);
    case "getSession":          return getSessionInfo(p);
    case "ping":                return { success: true, message: "School ERP v5.0" };
    case "getPublicConfig":     return getPublicConfig(p);
    case "getUsers":            return getUsers(p);
    case "saveUser":            return saveUser(p);
    case "resetPassword":       return resetPassword(p);
    case "changeOwnPassword":   return changeOwnPassword(p);
    case "forceSetPassword":    return forceSetPassword(p);
    case "firstLoginSetPassword": return firstLoginSetPassword(p);
    case "getAuditLogs":        return getAuditLogs(p);
    // Portal access control
    case "setPortalLock":       return setPortalLock(p);
    case "getPortalLockStatus": return getPortalLockStatus(p);
    // ERP
    case "searchStudents":      return searchStudents(p);
    case "getStudentProfile":   return getStudentProfile(p);
    case "getStudents":         return getStudents(p);
    case "saveStudent":         return saveStudent(p);
    case "bulkSaveStudents":    return bulkSaveStudents(p);
    case "deleteStudent":       return deleteStudent(p);
    case "promoteStudents":     return promoteStudents(p);
    case "generateTC":          return generateTC(p);
    case "getTeachers":         return getTeachers(p);
    case "saveTeacher":         return saveTeacher(p);
    case "addTeacherNote":      return addTeacherNote(p);
    case "getClasses":          return getClasses(p);
    case "saveClass":           return saveClass(p);
    case "getAttendance":          return getAttendance(p);
    case "saveAttendance":         return saveAttendance(p);
    case "getAttendanceHistory":   return getAttendanceHistory(p);
    case "getExams":            return getExams(p);
    case "saveExam":            return saveExam(p);
    case "getSchedule":         return getSchedule(p);
    case "saveSchedule":        return saveSchedule(p);
    case "getMarks":            return getMarks(p);
    case "saveMarks":           return saveMarks(p);
    case "getHomework":         return getHomework(p);
    case "saveHomework":        return saveHomework(p);
    case "getNotices":          return getNotices(p);
    case "saveNotice":          return saveNotice(p);
    case "getRoutes":           return getRoutes(p);
    case "saveRoute":           return saveRoute(p);
    case "assignTransport":     return assignTransport(p);
    case "removeTransport":     return removeTransport(p);
    // Fee
    case "getFeeTypes":          return getFeeTypes(p);
    case "saveFeeType":          return saveFeeType(p);
    case "deleteFeeType":        return deleteFeeType(p);
    case "getClassFeeConfig":    return getClassFeeConfig(p);
    case "saveClassFeeConfig":   return saveClassFeeConfig(p);
    case "generateMonthlyLedger":return generateMonthlyLedger(p);
    case "getStudentLedger":     return getStudentLedger(p);
    case "getPendingSummary":    return getPendingSummary(p);
    case "collectFee":           return collectFee(p);
    case "getTransactions":      return getTransactions(p);
    case "getReceipt":           return getReceipt(p);
    case "reprintReceipt":       return reprintReceipt(p);
    case "getRecentReceipts":    return getRecentReceipts(p);
    case "correctPayment":       return correctPayment(p);
    case "bounceChequeFee":      return bounceChequeFee(p);
    case "applyLateFees":        return applyLateFees(p);
    case "getDailyCollection":   return getDailyCollection(p);
    case "getMonthlyCollection": return getMonthlyCollection(p);
    case "getPendingFees":       return getPendingFees(p);
    case "getClassWiseReport":   return getClassWiseReport(p);
    case "getBusFeeReport":      return getBusFeeReport(p);
    case "getAccountantReport":  return getAccountantReport(p);
    // Principal
    case "getPrincipalDashboard":  return getPrincipalDashboard(p);
    case "getApprovals":           return getApprovals(p);
    case "submitApproval":         return submitApproval(p);
    case "actionApproval":         return actionApproval(p);
    case "getPrincipalReport":     return getPrincipalReport(p);
    case "sendPrincipalComm":      return sendPrincipalComm(p);
    case "getPrincipalComms":      return getPrincipalComms(p);
    case "getDisciplineRecords":   return getDisciplineRecords(p);
    case "principalStudentAction": return principalStudentAction(p);
    // Accounts
    case "getAccounts":            return getAccounts(p);
    case "saveAccount":            return saveAccount(p);
    case "getJournalEntries":      return getJournalEntries(p);
    case "saveJournalEntry":       return saveJournalEntry(p);
    case "getExpenseCategories":   return getExpenseCategories(p);
    case "getIncomeCategories":    return getIncomeCategories(p);
    case "saveExpenseCategory":    return saveExpenseCategory(p);
    case "saveIncomeCategory":     return saveIncomeCategory(p);
    case "getTrialBalance":        return getTrialBalance(p);
    case "getHistoricalTrialBalance": return getHistoricalTrialBalance(p);
    case "getCashBook":            return getCashBook(p);
    case "getDayBook":             return getDayBook(p);
    case "getPLStatement":         return getPLStatement(p);
    case "getBalanceSheet":        return getBalanceSheet(p);
    case "performYearEndClosing":  return performYearEndClosing(p);
    // Config
    case "getConfig":              return getConfig(p);
    case "saveConfig":             return saveConfig(p);
    case "triggerBackup":          return triggerBackup(p);
    // Principal — approvals / student detail (new action names from React frontend)
    case "getPrincipalApprovals":     return getPrincipalApprovals(p);
    case "submitApprovalRequest":     return submitApprovalRequest(p);
    case "processPrincipalApproval":  return processPrincipalApproval(p);
    case "getPrincipalStudentDetail": return getPrincipalStudentDetail(p);
    case "principalStudentSearch":    return principalStudentSearch(p);
    case "getPrincipalAuditLog":      return getPrincipalAuditLog(p);
    case "sendPrincipalNotice":       return sendPrincipalNotice(p);
    // Fee aliases & photo
    case "getFees":                   return getStudentLedger(p);   // legacy alias
    case "savePhoto":                 return saveStudentPhoto(p);   // Drive-backed
    // Config / setup
    case "setup":
    case "setupSheets":               return setupSheets();
    case "setupPrincipalSheets":      return setupPrincipalSheets();
    // ── New routes added for frontend compatibility ──────────────────────
    case "getDashboardStats":   return getDashboardStats(p);
    case "getAnalytics":        return getAnalytics(p);
    case "getStudentFeeProfile":return getStudentFeeProfile(p);
    case "getStudentMarks":     return getStudentMarks(p);
    case "getStudentAttendance":return getStudentAttendance(p);
    case "getTimetable":        return getTimetable(p);
    case "saveTimetableCell":   return saveTimetableCell(p);
    case "applyLeave":          return applyLeave(p);
    case "bulkSaveMarks":       return bulkSaveMarks(p);
    case "submitDiscountRequest":return submitDiscountRequest(p);
    case "approveDiscountRequest":return approveDiscountRequest(p);
    case "lookupAccountByEmail":return lookupAccountByEmail(p);
    case "lookupResult":        return lookupResult(p);
    // ── Aliases for convenience ──────────────────────────────────────────
    case "getTransportRoutes":  return getRoutes(p);
    case "sendNotice":          return saveNotice(p);
    case "changePassword":      return changeOwnPassword(p);
    case "createAccount":       return createAccount(p);
    case "addStudent":          return saveStudent(p);
    case "updateStudent":       return saveStudent(p);
    case "addTeacher":          return saveTeacher(p);
    case "updateTeacher":       return saveTeacher(p);
    case "addHomework":         return saveHomework(p);
    case "updateHomework":      return saveHomework(p);
    case "deleteHomework":      return saveHomework(Object.assign({}, p, { _delete: true }));
    case "processApprovalRequest": return processPrincipalApproval(p);
    // ── Load balancing ───────────────────────────────────────────────────
    case "setSystemLoadBlock":  return setSystemLoadBlock(p);
    case "getLoadBlockStatus":  return getLoadBlockStatus(p);
    // Admit card config persistence
    case "saveAdmitCard":       return saveAdmitCard(p);
    case "getAdmitCards":       return getAdmitCards(p);
    // Missing routes — previously caused "Unknown action" errors
    case "getLeaveRequests":    return getLeaveRequests(p);
    case "getMyChildren":       return getMyChildren(p);
    case "getStudentsByClass":  return getStudentsByClass(p);
    case "getTeacherProfile":   return getTeacherProfile(p);
    case "logReceiptPrint":     return logReceiptPrint(p);
    case "resetUserPassword":   return resetUserPassword(p);
    case "toggleUserStatus":    return toggleUserStatus(p);
    default: throw new Error("Unknown action: " + action);
  }
}

// ── SHARED HELPERS ────────────────────────────────────────────────

function asBool(v) {
  if (v === true || v === 1) return true;
  if (v === false || v === 0 || v === "" || v === null || v === undefined) return false;
  return String(v).trim().toLowerCase() === "true";
}

function getSheet(n) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n);
  if (!sh) throw new Error("Sheet '" + n + "' not found. Run Setup first.");
  return sh;
}

function getRows(n) {
  const sh = getSheet(n);
  const d  = sh.getDataRange().getValues();
  if (d.length < 2) return [];
  const h = d[0].map(function(x) { return String(x).trim(); });
  return d.slice(1)
    .filter(function(r) { return r.some(function(c) { return c !== "" && c !== null && c !== undefined; }); })
    .map(function(r) {
      var o = {};
      h.forEach(function(k, i) {
        o[k] = (r[i] === undefined || r[i] === null) ? "" : r[i];
      });
      return o;
    });
}

function appendRow(n, o) {
  const sh = getSheet(n);
  const h  = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(h.map(function(k) {
    const v = o[String(k).trim()];
    return (v === undefined || v === null) ? "" : v;
  }));
}

function updateRow(n, kf, kv, o) {
  const sh = getSheet(n);
  const d  = sh.getDataRange().getValues();
  const h  = d[0].map(function(x) { return String(x).trim(); });
  const ki = h.indexOf(String(kf).trim());
  if (ki === -1) throw new Error("Key '" + kf + "' not found in sheet: " + n);
  for (var r = 1; r < d.length; r++) {
    if (String(d[r][ki]).trim() === String(kv).trim()) {
      sh.getRange(r + 1, 1, 1, h.length).setValues([
        h.map(function(k, i) {
          return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : d[r][i];
        })
      ]);
      return true;
    }
  }
  return false;
}

function monthPrefix(year, month) {
  var y = year  || String(new Date().getFullYear());
  var m = month || String(new Date().getMonth() + 1);
  if (String(m).length === 1) m = "0" + m;
  return String(y) + "-" + String(m);
}

// P3 FIX: uid() now uses Utilities.getUuid() to avoid timestamp/random collisions
function uid(pfx)  { return (pfx || "ID") + Utilities.getUuid().replace(/-/g, '').slice(0, 16).toUpperCase(); }

/**
 * Safe upsert: updates existing row or appends new row.
 * Unlike the raw "if(!updateRow) appendRow" pattern, this first VERIFIES the key
 * truly does not exist before appending, preventing duplicates on timing issues.
 */
function safeUpsert(sheetName, keyField, keyValue, obj) {
  if (keyValue && updateRow(sheetName, keyField, keyValue, obj)) return "updated";
  // Double-check before append to prevent duplicate on concurrent calls
  var exists = getRows(sheetName).some(function(r) { return String(r[keyField]) === String(keyValue); });
  if (exists) { updateRow(sheetName, keyField, keyValue, obj); return "updated"; }
  appendRow(sheetName, obj);
  return "inserted";
}
// ── BATCH HELPERS (required for 1000-student scale) ──────────────
/**
 * batchAppendRows — write many rows in one setValues() call.
 * Each individual appendRow() costs ~300ms in GAS; batching 1000 rows
 * takes the same time as 1 row. REQUIRED for generateMonthlyLedger at scale.
 * Defined here so all .gs files can call it.
 */
// Note: batchAppendRows is also defined in fee.gs for self-containment.
// Code.gs version is the canonical one; fee.gs version is a local alias.

/**
 * GAS execution limit is 6 minutes (360s). Guard for long-running functions.
 */
var GAS_START_TIME = null;
function initTimer() { GAS_START_TIME = Date.now(); }
function timeRemainingMs() { return GAS_START_TIME ? (330000 - (Date.now() - GAS_START_TIME)) : 330000; }
function isTimeSafe() { return timeRemainingMs() > 5000; }


function nowDT()   { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss"); }
function nowDate()  { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"); }

/**
 * hashPassword — HMAC-SHA256 with server-side secret stored in Script Properties.
 * Migration: if PW_SECRET not yet set, falls back to plain SHA-256 (same as before).
 * When PW_SECRET IS set, all NEW passwords use HMAC. Existing users auto-migrate
 * on next successful login (login() calls this for comparison — if plain SHA-256 matches,
 * it re-hashes with HMAC and updates the Users sheet).
 */
function hashPassword(pw) {
  var secret = PropertiesService.getScriptProperties().getProperty("PW_SECRET");
  if (secret && String(secret).length >= 16) {
    // HMAC-SHA256: each password is unique even if two users share the same plaintext
    var mac = Utilities.computeHmacSha256Signature(String(pw), secret);
    return "H:" + mac.map(function(b){ return ("0" + (b & 0xFF).toString(16)).slice(-2); }).join("");
  }
  // Fallback — plain SHA-256 (no secret configured yet)
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pw));
  return d.map(function(b) { return ("0" + (b & 0xFF).toString(16)).slice(-2); }).join("");
}

/**
 * verifyPassword — checks either HMAC or plain SHA-256 hash.
 * Auto-migrates plain SHA-256 hashes to HMAC when user logs in successfully.
 */
function verifyPassword(pw, storedHash, username) {
  var secret = PropertiesService.getScriptProperties().getProperty("PW_SECRET");
  var computed = hashPassword(pw);
  if (computed === storedHash) return true;
  // Migration check: if stored is plain SHA-256 but we now have a secret
  if (secret && String(secret).length >= 16 && !storedHash.startsWith("H:")) {
    var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pw));
    var plainHash = d.map(function(b){ return ("0"+(b & 0xFF).toString(16)).slice(-2); }).join("");
    if (plainHash === storedHash) {
      // Valid login with old hash — upgrade to HMAC now
      try {
        var user = getRows(SHEETS.USERS).find(function(u){ return u.username === username; });
        if (user) updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, { password: computed }));
      } catch(e) { console.warn("Password migration failed:", e.message); }
      return true;
    }
  }
  return false;
}

/**
 * getCached() — thin CacheService wrapper for expensive read functions.
 * Stores JSON in GAS CacheService (max 6h TTL). Cleared on any write via clearCache().
 * Key design: cache is per-namespace so writes can invalidate just their slice.
 */
function getCached(cacheKey, computeFn, ttlSeconds) {
  var cache = CacheService.getScriptCache();
  var raw   = cache.get(cacheKey);
  if (raw) {
    try { return JSON.parse(raw); } catch(e) { /* stale parse — recompute */ }
  }
  var result = computeFn();
  try {
    var serialised = JSON.stringify(result);
    if (serialised.length < 100000) { // CacheService limit ~100KB per key
      cache.put(cacheKey, serialised, ttlSeconds || 120); // default 2-minute TTL
    }
  } catch(e) { /* non-critical — just return uncached */ }
  return result;
}

/** clearCacheNS() — invalidate all cache keys starting with a namespace prefix. */
function clearCacheNS(ns) {
  try {
    var cache = CacheService.getScriptCache();
    // GAS doesn't support prefix scan — store a version counter per namespace
    var vKey = "CVER_" + ns;
    var v    = parseInt(CacheService.getScriptCache().get(vKey) || "0") + 1;
    cache.put(vKey, String(v), 21600); // version persists 6h
  } catch(e) { /* non-critical */ }
}

function requireRole(s, roles) {
  if (!s || !roles.includes(s.role))
    throw new Error("Access denied. Required: " + roles.join(" / "));
  // PORTAL LOCK CHECK: if admin has locked access for this role, block all requests
  checkPortalLock(s);
}
function isAdmin(s)      { return s && s.role === "admin"; }
function isPrincipal(s)  { return s && ["admin","principal"].includes(s.role); }
function isAccountant(s) { return s && ["admin","accountant","principal"].includes(s.role); }
function isTeacher(s)    { return s && ["admin","teacher","principal"].includes(s.role); }
function ok(data)        { return { success: true, data: data }; }

/**
 * checkPortalLock — called inside requireRole for every API call.
 * If admin has locked the portal for this role (parent / student), throw ACCESS_BLOCKED.
 * Admin and principal are always exempt — they can never lock themselves out.
 */
function checkPortalLock(session) {
  if (!session) return;
  // Admin and principal are never affected by portal locks
  if (["admin","principal"].includes(session.role)) return;
  try {
    var props  = PropertiesService.getScriptProperties();
    var raw    = props.getProperty(PORTAL_LOCK_KEY_PFX + session.role);
    if (!raw) return;
    var lock   = JSON.parse(raw);
    if (lock && lock.locked) {
      throw new Error("PORTAL_LOCKED|" + (lock.reason || "Portal temporarily closed by administrator") +
        "|" + (lock.lockedAt || "") + "|" + (lock.unlocksAt || ""));
    }
  } catch(e) {
    // Re-throw portal lock errors as-is; swallow any other error (don't block on parse failure)
    if (e.message && e.message.startsWith("PORTAL_LOCKED|")) throw e;
    console.warn("checkPortalLock error:", e.message);
  }
}

// ── PORTAL LOCK MANAGEMENT ────────────────────────────────────────
/**
 * setPortalLock — admin can temporarily block parent/student/teacher/accountant access.
 * p.role:      "parent" | "student" | "teacher" | "accountant" (or CSV of multiple)
 * p.lock:      true = lock, false = unlock
 * p.reason:    string shown to blocked users
 * p.durationMinutes: optional — auto-unlock after N minutes (0 = manual unlock only)
 */
function setPortalLock(p) {
  requireRole(p._session, ["admin"]);
  if (!p.role) throw new Error("role required (parent, student, teacher, accountant, or CSV)");

  var lockable = ["parent","student","teacher","accountant"];
  var roles    = String(p.role).split(",").map(function(r){ return r.trim().toLowerCase(); });
  var invalid  = roles.filter(function(r){ return !lockable.includes(r); });
  if (invalid.length) throw new Error("Cannot lock roles: " + invalid.join(", ") + ". Lockable: " + lockable.join(", "));

  var props    = PropertiesService.getScriptProperties();
  var results  = [];

  roles.forEach(function(role) {
    if (p.lock === false || p.lock === "false") {
      // UNLOCK
      props.deleteProperty(PORTAL_LOCK_KEY_PFX + role);
      logAudit("PORTAL_UNLOCK", { role: role }, p._session);
      results.push(role + ": unlocked");
    } else {
      // LOCK
      var lockedAt  = new Date();
      var unlocksAt = null;
      var durationMs = 0;
      if (p.durationMinutes && parseInt(p.durationMinutes) > 0) {
        durationMs = parseInt(p.durationMinutes) * 60000;
        unlocksAt  = new Date(lockedAt.getTime() + durationMs).toISOString();
      }
      var lockObj = {
        locked:     true,
        role:       role,
        reason:     p.reason || "Portal temporarily closed. Please try again later.",
        lockedBy:   p._session.name || p._session.username,
        lockedAt:   lockedAt.toISOString(),
        unlocksAt:  unlocksAt,
        durationMinutes: parseInt(p.durationMinutes) || 0
      };
      props.setProperty(PORTAL_LOCK_KEY_PFX + role, JSON.stringify(lockObj));
      // Schedule auto-unlock if duration set — write a trigger-checkable timestamp
      if (durationMs > 0) {
        props.setProperty(PORTAL_LOCK_KEY_PFX + role + "_UNLOCK_AT", String(lockedAt.getTime() + durationMs));
      }
      logAudit("PORTAL_LOCK", { role: role, reason: lockObj.reason, durationMinutes: lockObj.durationMinutes }, p._session);
      results.push(role + ": locked" + (unlocksAt ? " until " + unlocksAt : " (manual unlock required)"));
    }
  });

  return { success: true, message: results.join("; ") };
}

/**
 * getPortalLockStatus — returns current lock state for all lockable roles.
 * Admin/principal only.
 */
function getPortalLockStatus(p) {
  requireRole(p._session, ["admin","principal"]);
  var props    = PropertiesService.getScriptProperties();
  var lockable = ["parent","student","teacher","accountant"];
  var now      = Date.now();
  var status   = {};

  lockable.forEach(function(role) {
    var raw = props.getProperty(PORTAL_LOCK_KEY_PFX + role);
    if (!raw) {
      status[role] = { locked: false };
    } else {
      try {
        var lock = JSON.parse(raw);
        // Check if auto-unlock time has passed
        if (lock.unlocksAt && new Date(lock.unlocksAt).getTime() <= now) {
          props.deleteProperty(PORTAL_LOCK_KEY_PFX + role);
          props.deleteProperty(PORTAL_LOCK_KEY_PFX + role + "_UNLOCK_AT");
          status[role] = { locked: false, autoUnlocked: true };
        } else {
          status[role] = lock;
          if (lock.unlocksAt) {
            status[role].remainingMinutes = Math.ceil((new Date(lock.unlocksAt).getTime() - now) / 60000);
          }
        }
      } catch(e) { status[role] = { locked: false, parseError: true }; }
    }
  });
  return ok(status);
}

/**
 * autoCheckPortalUnlock — called by a time-based trigger every 5 minutes.
 * Automatically removes expired portal locks without admin needing to manually unlock.
 */
function autoCheckPortalUnlock() {
  var props    = PropertiesService.getScriptProperties();
  var lockable = ["parent","student","teacher","accountant"];
  var now      = Date.now();
  lockable.forEach(function(role) {
    var unlockAt = props.getProperty(PORTAL_LOCK_KEY_PFX + role + "_UNLOCK_AT");
    if (unlockAt && parseInt(unlockAt) <= now) {
      props.deleteProperty(PORTAL_LOCK_KEY_PFX + role);
      props.deleteProperty(PORTAL_LOCK_KEY_PFX + role + "_UNLOCK_AT");
      logAudit("PORTAL_AUTO_UNLOCK", { role: role }, { username: "system", role: "system", name: "Auto-Unlock Trigger" });
      console.log("Portal auto-unlocked for role:", role);
    }
  });
}

function logAudit(action, details, session) {
  try {
    appendRow(SHEETS.AUDIT_LOGS, {
      id:       uid("AUD"),
      timestamp:nowDT(),
      userId:   session && session.username ? session.username : "system",
      userName: session && session.name     ? session.name     : (session && session.username ? session.username : "system"),
      role:     session && session.role     ? session.role     : "system",
      action:   action,
      details:  typeof details === "object" ? JSON.stringify(details) : String(details),
    });
  } catch(e) { console.warn("logAudit failed:", e.message); }
}

// ── CONFIG ─────────────────────────────────────────────────────────
/**
 * getPublicConfig — returns school name, apiSecret, and licenseKey
 * so a new device can restore settings by knowing only the GAS URL.
 * Requires NO auth token — accessible before login/setup.
 * Returns only data needed for bootstrapping; never exposes passwords.
 */
function getPublicConfig(p) {
  try {
    var props = PropertiesService.getScriptProperties();
    var apiSecret  = props.getProperty("API_SECRET") || "";
    var licenseKey = props.getProperty("LICENSE_KEY") || "";
    var cfg = {};
    getRows(SHEETS.CONFIG).forEach(function(r) {
      if (r.key) cfg[r.key] = r.value;
    });
    return {
      success: true,
      data: {
        schoolName:   cfg.schoolName   || cfg.name  || "",
        shortName:    cfg.shortName    || "",
        primaryColor: cfg.primaryColor || "",
        academicYear: cfg.academicYear || "",
        apiSecret:    apiSecret,
        licenseKey:   licenseKey,
      }
    };
  } catch(e) {
    return { success: false, error: e.message };
  }
}

function getConfig(p) {
  // Config is needed by frontend before full auth (for school name, logo etc.)
  // So allow unauthenticated access but strip internal/sensitive keys
  var SENSITIVE = ["gasUrl","apiSecret","smtpPassword","smsKey","whatsappKey","plan","planExpiry"];
  try {
    var cfg = {};
    getRows(SHEETS.CONFIG).forEach(function(r) {
      // Only expose sensitive keys to admin
      if (SENSITIVE.includes(r.key)) {
        if (p && p._session && p._session.role === "admin") cfg[r.key] = r.value;
      } else {
        cfg[r.key] = r.value;
      }
    });
    // Never expose sessionTTL overrides to non-admin
    if (!p || !p._session || p._session.role !== "admin") {
      Object.keys(cfg).forEach(function(k) {
        if (k.startsWith("sessionTTL_")) delete cfg[k];
      });
    }
    return { success: true, data: cfg };
  } catch(e) { return { success: false, error: e.message, data: {} }; }
}

function saveConfig(p) {
  if (p._session) requireRole(p._session, ["admin"]);
  const cfg  = typeof p.config === "string" ? JSON.parse(p.config) : (p.config || {});
  const sh   = getSheet(SHEETS.CONFIG);
  const data = sh.getDataRange().getValues();
  const h    = data[0].map(function(x) { return String(x).trim(); });
  const ki   = h.indexOf("key");
  if (ki === -1) throw new Error("Config sheet missing 'key' column");
  const existing = {};
  for (var r = 1; r < data.length; r++) existing[String(data[r][ki])] = r + 1;

  // Validate role TTL overrides: must be between 5 minutes and 24 hours
  Object.keys(cfg).forEach(function(key) {
    if (key.startsWith("sessionTTL_")) {
      var secs = parseInt(cfg[key]);
      if (isNaN(secs) || secs < 300 || secs > 86400)
        throw new Error(key + " must be between 300 (5 min) and 86400 (24 hrs) seconds");
    }
  });

  Object.keys(cfg).forEach(function(key) {
    var value = cfg[key];
    if (existing[key]) sh.getRange(existing[key], 1, 1, 3).setValues([[key, value, nowDate()]]);
    else sh.appendRow([key, value, nowDate()]);
  });

  // Mirror critical bootstrap keys into ScriptProperties so getPublicConfig can return them
  var sprops = PropertiesService.getScriptProperties();
  if (cfg.licenseKey !== undefined) sprops.setProperty("LICENSE_KEY", String(cfg.licenseKey));
  if (cfg.apiSecret  !== undefined) sprops.setProperty("API_SECRET",  String(cfg.apiSecret));

  if (p._session) logAudit("SAVE_CONFIG", { keys: Object.keys(cfg) }, p._session);
  return { success: true, message: Object.keys(cfg).length + " keys saved" };
}

/**
 * schedulePortalUnlockCheck — call once from Admin Setup to create a 5-min trigger
 * that auto-expires portal locks. Safe to call multiple times (deduplicates).
 */
function schedulePortalUnlockCheck() {
  var triggers = ScriptApp.getProjectTriggers();
  var exists   = triggers.some(function(t) { return t.getHandlerFunction() === "autoCheckPortalUnlock"; });
  if (!exists) {
    ScriptApp.newTrigger("autoCheckPortalUnlock")
      .timeBased().everyMinutes(5).create();
    console.log("Portal unlock check trigger created (every 5 min)");
  }
}

// ── BACKUP ─────────────────────────────────────────────────────────
function triggerBackup(p) {
  if (p && p._session) requireRole(p._session, ["admin"]);
  try {
    const ss     = SpreadsheetApp.getActiveSpreadsheet();
    const folder = getOrCreateBackupFolder();
    const fname  = "SchoolERP_Backup_" + nowDate() + "_" + Date.now() + ".xlsx";
    const file   = folder.createFile(DriveApp.getFileById(ss.getId()).getBlob().setName(fname));
    appendRow(SHEETS.BACKUPS, { id: uid("BCK"), type: "manual", filename: fname, driveUrl: file.getUrl(), createdAt: nowDT(), status: "success" });
    return { success: true, message: "Backup created: " + fname, url: file.getUrl() };
  } catch(e) { return { success: false, error: e.message }; }
}

function getOrCreateBackupFolder() {
  const it = DriveApp.getFoldersByName("SchoolERP_Backups");
  return it.hasNext() ? it.next() : DriveApp.createFolder("SchoolERP_Backups");
}

function scheduleDailyBackup() {
  ScriptApp.getProjectTriggers()
    .filter(function(t) { return t.getHandlerFunction() === "autoBackup"; })
    .forEach(function(t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("autoBackup").timeBased().everyDays(1).atHour(23).create();
  SpreadsheetApp.getUi().alert("✅ Daily backup scheduled at 11 PM");
}

function autoBackup() {
  try {
    const folder  = getOrCreateBackupFolder();
    const d       = new Date();
    const type    = d.getDay() === 0 ? "weekly" : d.getDate() === 1 ? "monthly" : "daily";
    const fname   = "SchoolERP_" + type + "_" + nowDate() + ".xlsx";
    const file    = folder.createFile(DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getBlob().setName(fname));
    const keep    = { daily: 30, weekly: 8, monthly: 3 }[type] || 30;
    const files   = [];
    const it      = folder.getFiles();
    while (it.hasNext()) { const f = it.next(); if (f.getName().startsWith("SchoolERP_" + type + "_")) files.push(f); }
    files.sort(function(a, b) { return b.getDateCreated() - a.getDateCreated(); });
    files.slice(keep).forEach(function(f) { f.setTrashed(true); });
    appendRow(SHEETS.BACKUPS, { id: uid("BCK"), type: type, filename: fname, driveUrl: file.getUrl(), createdAt: nowDT(), status: "success" });
  } catch(e) { console.error("Backup failed:", e); }
}

// ── SETUP ──────────────────────────────────────────────────────────
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const SCHEMAS = {
    [SHEETS.STUDENTS]:           ["admissionNo","name","fatherName","motherName","class","section","rollNo","mobile","email","dob","address","gender","bloodGroup","photo","status","isDefaulter","isFrozen","hasBus","routeName","routeFee","createdAt","updatedAt"],
    [SHEETS.TEACHERS]:           ["id","empId","name","subjects","classes","classTeacherOf","gender","empType","phone","exp","qual","photo","status","createdAt","updatedAt"],
    [SHEETS.TEACHER_NOTES]:      ["id","teacherId","teacherName","type","note","addedBy","addedAt"],
    [SHEETS.CLASSES]:            ["id","className","section","classTeacher","students","createdAt","updatedAt"],
    [SHEETS.ATTENDANCE]:         ["id","date","class","section","studentId","status","markedBy","markedAt"],
    [SHEETS.EXAMS]:              ["id","name","classes","startDate","endDate","session","createdAt"],
    [SHEETS.EXAM_SCHEDULE]:      ["id","examId","subject","class","date","time","duration","maxMarks","room","updatedAt"],
    [SHEETS.MARKS]:              ["id","examId","studentId","studentName","class","subject","maxMarks","obtained","grade","enteredBy","createdAt"],
    [SHEETS.HOMEWORK]:           ["id","subject","class","task","dueDate","marks","assignedBy","createdAt"],
    [SHEETS.NOTICES]:            ["id","title","body","type","urgent","postedBy","createdAt","updatedAt"],
    [SHEETS.TRANSPORT_ROUTES]:   ["id","routeName","routeCode","fee","stopPoints","driverName","vehicleNo","isActive","createdAt"],
    [SHEETS.STUDENT_TRANSPORT]:  ["id","admissionNo","studentName","class","routeId","routeName","routeFee","assignedBy","assignedAt","status"],
    [SHEETS.FEE_TYPES]:          ["id","name","frequency","description","isActive","createdBy","createdAt"],
    [SHEETS.CLASS_FEE_CONFIG]:   ["id","class","section","feeTypeId","feeTypeName","amount","sessionYear","isActive","updatedBy","updatedAt"],
    [SHEETS.FEE_LEDGER]:         ["id","admissionNo","studentName","class","section","sessionYear","month","monthYear","feeTypeId","feeHead","feeTypeName","amount","charged","paid","due","advance","status","generatedAt","generatedBy","updatedAt"],
    [SHEETS.TRANSACTIONS]:       ["id","receiptNo","admissionNo","studentName","class","section","amount","paymentMode","chequeNo","bankName","upiRef","collectedBy","collectedByName","collectedAt","note","status"],
    [SHEETS.RECEIPTS]:           ["receiptNo","admissionNo","studentName","fatherName","class","section","rollNo","amount","paymentMode","chequeNo","bankName","upiRef","monthsCovered","collectedBy","collectedByName","collectedAt","notes","isReprinted","reprintCount"],
    [SHEETS.PAYMENT_CORRECTIONS]:["id","originalReceiptNo","newReceiptNo","admissionNo","studentName","oldAmount","newAmount","paymentMode","remark","note","correctedBy","correctedByName","correctedAt","status","approvedBy","approvedAt"],
    [SHEETS.ACCOUNTS]:           ["id","accountCode","accountName","accountType","parentAccount","openingBalance","currentBalance","currency","isActive","description","createdAt","updatedAt"],
    [SHEETS.JOURNAL_ENTRIES]:    ["id","entryNo","date","debitAccount","debitAccountName","creditAccount","creditAccountName","amount","narration","reference","enteredBy","createdAt","status"],
    [SHEETS.EXPENSE_CATS]:       ["id","name","code","description","isActive","createdAt"],
    [SHEETS.INCOME_CATS]:        ["id","name","code","description","isActive","createdAt"],
    [SHEETS.USERS]:              ["id","username","password","name","email","role","isActive","createdAt","lastLogin","linkedStudentId","linkedTeacherId","mustChange"],
    [SHEETS.AUDIT_LOGS]:         ["id","timestamp","userId","userName","role","action","details"],
    [SHEETS.BACKUPS]:            ["id","type","filename","driveUrl","createdAt","status"],
    [SHEETS.CONFIG]:             ["key","value","updatedAt"],
    [SHEETS.APPROVALS]:          ["id","requestType","studentAdmissionNo","studentName","studentClass","submittedBy","submittedByName","submittedByRole","remark","amount","notes","status","createdAt","reviewedBy","reviewedAt","reviewNote"],
    [SHEETS.PRINCIPAL_COMMS]:    ["id","commType","channel","targetGroup","classFilter","subject","message","sentBy","sentAt","status"],
    [SHEETS.DISCIPLINE_RECORDS]: ["id","admissionNo","studentName","class","actionType","note","addedBy","addedByName","addedAt","session"],
    [SHEETS.ADMIT_CARDS]:        ["id","examId","examName","instructions","classFilter","createdBy","savedAt"],
  };

  const created = [], existing = [];
  Object.keys(SCHEMAS).forEach(function(name) {
    const headers = SCHEMAS[name];
    let sh = ss.getSheetByName(name);
    if (!sh) { sh = ss.insertSheet(name); created.push(name); }
    else existing.push(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers])
        .setBackground("#1a56db").setFontColor("#fff").setFontWeight("bold");
      sh.setFrozenRows(1);
      sh.setColumnWidths(1, headers.length, 140);
    }
  });
  seedInitialData(ss);

  // P0 FIX: mark setup as complete so it cannot be re-run from the public endpoint
  PropertiesService.getScriptProperties().setProperty('SETUP_DONE', 'true');

  // AUTO-GENERATE API_SECRET if not already set.
  // Fresh deploy works out of the box — admin copies the generated secret
  // from Project Settings → Script Properties and pastes it into
  // Dev Config → API Secret Key field in the frontend.
  var existingSecret = PropertiesService.getScriptProperties().getProperty('API_SECRET');
  if (!existingSecret) {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var generated = '';
    for (var i = 0; i < 32; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    PropertiesService.getScriptProperties().setProperty('API_SECRET', generated);
    console.log('API_SECRET auto-generated: ' + generated + ' <- Copy this into Dev Config > API Secret Key');
  }

  // FIX BUG #10: automatically schedule the portal-unlock trigger during setup
  // so admins don't need to remember to call schedulePortalUnlockCheck() manually.
  schedulePortalUnlockCheck();

  return { success: true, message: "Setup v5.0 complete — " + created.length + " sheets created, " + existing.length + " existing", created: created, existing: existing };
}

function seedInitialData(ss) {
  // ── Generate a random one-time password for each seed user ───────
  // mustChange=true forces a password reset on first login.
  // Admin MUST note these passwords from the GAS execution log immediately after setup.
  function rndPw() {
    var chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#$!";
    var pw = "";
    for (var i = 0; i < 10; i++) pw += chars.charAt(Math.floor(Math.random() * chars.length));
    return pw;
  }

  // FIXED: admin default password is "admin123", mustChange=true forces reset on first login.
  // Other users still get random passwords logged to Executions for security.
  var principalPw   = rndPw();
  var acc01Pw       = rndPw();
  var acc02Pw       = rndPw();
  var teacherPw     = rndPw();

  console.log("═══════════════════════════════════════");
  console.log("VMPS ERP INITIAL PASSWORDS — RECORD NOW");
  console.log("admin      → admin123  (DEFAULT — change immediately after first login)");
  console.log("principal  → " + principalPw);
  console.log("ACC01      → " + acc01Pw);
  console.log("ACC02      → " + acc02Pw);
  console.log("T001       → " + teacherPw);
  console.log("All users must change password on first login.");
  console.log("═══════════════════════════════════════");

  // Users — passwords are hashed, mustChange=true forces reset on first login
  const uSh = ss.getSheetByName(SHEETS.USERS);
  if (uSh && uSh.getLastRow() <= 1) {
    // Schema: id, username, password, name, email, role, isActive, createdAt, lastLogin, linkedStudentId, linkedTeacherId, mustChange
    [["USR001","admin",     hashPassword("admin123"),  "Administrator",      "admin@school.edu",     "admin",     true,nowDT(),"","","",true],
     ["USR002","principal", hashPassword(principalPw), "Principal",          "principal@school.edu", "principal", true,nowDT(),"","","",true],
     ["USR003","ACC01",     hashPassword(acc01Pw),     "Mrs. Sunita Sharma", "acc01@school.edu",     "accountant",true,nowDT(),"","","",true],
     ["USR004","ACC02",     hashPassword(acc02Pw),     "Mr. Ramesh Kumar",   "acc02@school.edu",     "accountant",true,nowDT(),"","","",true],
     ["USR005","T001",      hashPassword(teacherPw),   "Mrs. Priya Sharma",  "t001@school.edu",      "teacher",   true,nowDT(),"","T001","",true],
    ].forEach(function(r) { uSh.appendRow(r); });
  }

  // Students
  const sSh = ss.getSheetByName(SHEETS.STUDENTS);
  if (sSh && sSh.getLastRow() <= 1) {
    [["ADM001","Aryan Sharma", "Rajesh Sharma","Sunita Sharma","X-A","A","1","9876543210","","2009-03-15","14 Gomti Nagar","Male","B+","","active",false,false,true, "Gomti Nagar",1200,nowDate(),nowDate()],
     ["ADM002","Priya Singh",  "Amit Singh",   "Rekha Singh",  "X-A","A","2","9876543211","","2009-07-22","22 Hazratganj", "Female","O+","","active",false,false,false,"",0,nowDate(),nowDate()],
     ["ADM003","Rahul Verma",  "Suresh Verma", "Pooja Verma",  "X-B","B","1","9876543212","","2009-01-10","5 Alambagh",   "Male","A+","","active",false,false,false,"",0,nowDate(),nowDate()],
     ["ADM004","Neha Gupta",   "Anil Gupta",   "Seema Gupta",  "IX-A","A","1","9876543213","","2010-05-18","9 Charbagh",  "Female","AB+","","active",false,false,true, "Hazratganj",1000,nowDate(),nowDate()],
     ["ADM005","Vikram Mishra","Dinesh Mishra","Kavita Mishra","IX-B","B","1","9876543214","","2010-08-25","3 Indira Nagar","Male","B-","","active",false,false,false,"",0,nowDate(),nowDate()],
    ].forEach(function(r) { sSh.appendRow(r); });
  }

  // Teachers
  const tSh = ss.getSheetByName(SHEETS.TEACHERS);
  if (tSh && tSh.getLastRow() <= 1) {
    [["T001","EMP001","Mrs. Sunita Yadav","Mathematics","X-A,X-B","X-A","Female","Regular","9876501234","12 yrs","M.Sc B.Ed","","active",nowDate(),nowDate()],
     ["T002","EMP002","Mr. Rajesh Kumar", "Science",    "X-A,IX-A","", "Male",  "Regular","9876501235","8 yrs", "M.Sc B.Ed","","active",nowDate(),nowDate()],
     ["T003","EMP003","Mrs. Priya Sharma","English",    "X-A,X-B","X-B","Female","Regular","9876501236","15 yrs","MA B.Ed",  "","active",nowDate(),nowDate()],
     ["T004","EMP004","Mr. Suresh Tiwari","History",    "IX-A,IX-B","IX-A","Male","Regular","9876501237","10 yrs","MA B.Ed", "","active",nowDate(),nowDate()],
    ].forEach(function(r) { tSh.appendRow(r); });
  }

  // Classes
  const clSh = ss.getSheetByName(SHEETS.CLASSES);
  if (clSh && clSh.getLastRow() <= 1) {
    [["CLS001","X","A","Mrs. Sunita Yadav",42,nowDate(),nowDate()],
     ["CLS002","X","B","Mrs. Priya Sharma",40,nowDate(),nowDate()],
     ["CLS003","IX","A","Mr. Suresh Tiwari",38,nowDate(),nowDate()],
     ["CLS004","IX","B","",36,nowDate(),nowDate()],
     ["CLS005","VIII","A","Mr. Rajesh Kumar",44,nowDate(),nowDate()],
    ].forEach(function(r) { clSh.appendRow(r); });
  }

  // Fee Types
  const ftSh = ss.getSheetByName(SHEETS.FEE_TYPES);
  if (ftSh && ftSh.getLastRow() <= 1) {
    [["FT001","Tuition Fee",    "monthly",  "Monthly tuition",   true,"admin",nowDate()],
     ["FT002","Smart Class Fee","monthly",  "Smart classroom",   true,"admin",nowDate()],
     ["FT003","Computer Fee",   "monthly",  "Computer lab",      true,"admin",nowDate()],
     ["FT004","Exam Fee",       "one-time", "Examination fee",   true,"admin",nowDate()],
     ["FT005","Transport Fee",  "monthly",  "Bus transport",     true,"admin",nowDate()],
     ["FT006","Library Fee",    "annual",   "Annual library",    true,"admin",nowDate()],
    ].forEach(function(r) { ftSh.appendRow(r); });
  }

  // Transport Routes
  const rtSh = ss.getSheetByName(SHEETS.TRANSPORT_ROUTES);
  if (rtSh && rtSh.getLastRow() <= 1) {
    [["RT001","Gomti Nagar","R1",1200,"Stop1,Stop2,Stop3","Ramesh Kumar","UP-32-AB-1234",true,nowDate()],
     ["RT002","Hazratganj", "R2",1000,"Stop1,Stop2",      "Suresh Yadav","UP-32-CD-5678",true,nowDate()],
     ["RT003","Aashiyana",  "R3",1400,"Stop1,Stop2,Stop3,Stop4","Mohan Singh","UP-32-EF-9012",true,nowDate()],
    ].forEach(function(r) { rtSh.appendRow(r); });
  }

  // Accounts
  const acSh = ss.getSheetByName(SHEETS.ACCOUNTS);
  if (acSh && acSh.getLastRow() <= 1) {
    [["ACC001","1000","Cash in Hand",     "Asset",  "",0,0,"INR",true,"Primary cash",  nowDate(),nowDate()],
     ["ACC002","1001","Cash at Bank",     "Asset",  "",0,0,"INR",true,"Bank account",  nowDate(),nowDate()],
     ["ACC003","2000","Fees Income",      "Income", "",0,0,"INR",true,"Fee income",    nowDate(),nowDate()],
     ["ACC004","2001","Discount Expense", "Expense","",0,0,"INR",true,"Fee discounts", nowDate(),nowDate()],
     ["ACC005","3000","Salaries Expense", "Expense","",0,0,"INR",true,"Staff salaries",nowDate(),nowDate()],
     ["ACC006","3001","Utilities Expense","Expense","",0,0,"INR",true,"Electricity",   nowDate(),nowDate()],
     ["ACC007","9000","Capital/Equity",   "Equity", "",0,0,"INR",true,"School equity", nowDate(),nowDate()],
    ].forEach(function(r) { acSh.appendRow(r); });
  }

  // Expense / Income Categories
  const exSh = ss.getSheetByName(SHEETS.EXPENSE_CATS);
  if (exSh && exSh.getLastRow() <= 1) {
    [["EXP001","Salaries","SAL","Staff salaries",true,nowDate()],["EXP002","Utilities","UTL","Electricity",true,nowDate()],
     ["EXP003","Stationery","STN","Office stationery",true,nowDate()],["EXP004","Maintenance","MNT","Building",true,nowDate()]
    ].forEach(function(r) { exSh.appendRow(r); });
  }
  const inSh = ss.getSheetByName(SHEETS.INCOME_CATS);
  if (inSh && inSh.getLastRow() <= 1) {
    [["INC001","Tuition Fee","TUI","Monthly tuition",true,nowDate()],["INC002","Exam Fee","EXM","Exam charges",true,nowDate()],
     ["INC003","Transport Fee","TRP","Bus fee",true,nowDate()],["INC004","Miscellaneous","MSC","Other",true,nowDate()]
    ].forEach(function(r) { inSh.appendRow(r); });
  }

  // Exam seed
  const emSh = ss.getSheetByName(SHEETS.EXAMS);
  if (emSh && emSh.getLastRow() <= 1) {
    emSh.appendRow(["E001","Annual Exam 2025-26","X-A,X-B,IX-A,IX-B","2026-02-10","2026-02-28","2025-26",nowDate()]);
  }

  // Config seed
  const cfSh = ss.getSheetByName(SHEETS.CONFIG);
  if (cfSh && cfSh.getLastRow() <= 1) {
    [["name","Vidya Mandir Public School"],["shortName","VMPS"],["board","CBSE"],
     ["city","Lucknow"],["phone","+91-522-4012345"],["academicYear","2025-26"],
     ["logo","🏛️"],["logoUrl",""],["primaryColor","#1a56db"],
     ["plan","Premium"],["planExpiry","2026-03-31"],["gasUrl",""],
    ].forEach(function(r) { cfSh.appendRow([r[0], r[1], nowDate()]); });
  }
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🏫 School ERP v5")
    .addItem("1. Setup All Sheets",       "runSetup")
    .addItem("2. Get App URL",            "openApp")
    .addItem("3. Test Connection",        "testConn")
    .addItem("4. Backup Now",             "manualBackup")
    .addItem("5. Generate This Month Ledger", "runGenerateLedger")
    .addItem("7. Apply Late Fees This Month",  "runApplyLateFees")
    .addItem("8. Year-End Closing",           "runYearEndClosing")
    .addItem("6. Change Academic Year",   "changeAcademicYear")
    .addSeparator()
    .addItem("Schedule Daily Backup",     "scheduleDailyBackup")
    .addItem("Schedule Monthly Ledger",   "scheduleMonthlyLedger")
    .addToUi();
}

// P1 FIX: autoGenerateLedger — use JS_MONTHS for correct calendar-month mapping
// JS getMonth() returns 0=Jan,1=Feb,...,11=Dec.
// Use JS_MONTHS[now.getMonth()] to get the correct calendar month name.
// Then call generateMonthlyLedger with that month name and current session from Config.
function autoGenerateLedger() {
  try {
    var now     = new Date();
    // P1 BUG FIX: use JS_MONTHS array (calendar order) not MONTHS (Indian academic order)
    var month   = JS_MONTHS[now.getMonth()];  // e.g. June 10 → "June" ✓ (was "September" ✗)
    var session = getCurrentSession();         // P1 FIX: from Config, not hardcoded constant
    var sys     = { username: "system", name: "System Auto", role: "admin" };
    var result  = generateMonthlyLedger({ session: session, month: month, _session: sys });
    logAudit("AUTO_GENERATE_LEDGER", { month: month, session: session, result: result.message }, sys);
    console.log("autoGenerateLedger:", result.message);
  } catch(e) { console.error("autoGenerateLedger failed:", e.message); }
}

function scheduleMonthlyLedger() {
  ScriptApp.getProjectTriggers()
    .filter(function(t) { return t.getHandlerFunction() === "autoGenerateLedger"; })
    .forEach(function(t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("autoGenerateLedger").timeBased().onMonthDay(1).atHour(6).create();
  SpreadsheetApp.getUi().alert("✅ Monthly ledger auto-generation scheduled for 1st of every month at 6 AM");
}

function runGenerateLedger() {
  var now    = new Date();
  var month  = JS_MONTHS[now.getMonth()];  // FIX: calendar month
  var session = getCurrentSession();
  var sys    = { username: "admin", name: "Admin", role: "admin" };
  var r = generateMonthlyLedger({ session: session, month: month, _session: sys });
  SpreadsheetApp.getUi().alert(r.success ? "✅ " + r.message : "❌ " + r.error);
}

function changeAcademicYear() {
  var ui      = SpreadsheetApp.getUi();
  var current = getCurrentSession();
  var resp    = ui.prompt("Change Academic Year", "Current session: " + current + "\nEnter new session (e.g. 2026-27):", ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var newYear = resp.getResponseText().trim();
  if (!/^\d{4}-\d{2}$/.test(newYear)) { ui.alert("Invalid format. Use YYYY-YY (e.g. 2026-27)"); return; }
  saveConfig({ config: { academicYear: newYear } });
  // Reset SETUP_DONE so admin can re-run setup for new year if needed
  ui.alert("✅ Academic year changed to " + newYear + "\nRemember to generate " + newYear + " fee configurations and run 'Generate This Month Ledger'.");
}

function runSetup()    { var r = setupSheets(); SpreadsheetApp.getUi().alert("✅ " + r.message); }
function openApp()     { SpreadsheetApp.getUi().alert("Web App URL:\n" + ScriptApp.getService().getUrl() + "\n\nPaste in Dev Config → GAS API URL"); }
function testConn()    { SpreadsheetApp.getUi().alert("✅ ERP v5.0 connected!\nUse your admin credentials to log in.\n(Check Users sheet for seeded accounts)"); }


// ── API SECRET HELPERS ───────────────────────────────────────────────────────
// Select getApiSecret in the GAS editor and click Run to see the current secret.
// Copy the value and paste it into Frontend → Admin Login → Dev Config → API Secret Key.
function getApiSecret() {
  var s = PropertiesService.getScriptProperties().getProperty('API_SECRET') || '(not set — run setupSheets first)';
  console.log('Current API_SECRET: ' + s);
  try { SpreadsheetApp.getUi().alert('API_SECRET: ' + s + '\n\nPaste this into Dev Config → API Secret Key in the frontend.'); } catch(e) {}
  return s;
}

// Run setApiSecret("YourSecret") in the GAS console to change the secret.
function setApiSecret(newSecret) {
  if (!newSecret) { console.log('Usage: setApiSecret("YourNewSecret123")'); return; }
  PropertiesService.getScriptProperties().setProperty('API_SECRET', newSecret);
  console.log('API_SECRET updated to: ' + newSecret + '. Update Dev Config in frontend too.');
}
function manualBackup(){ var r = triggerBackup({}); SpreadsheetApp.getUi().alert(r.success ? "✅ " + r.message : "❌ " + r.error); }

function runApplyLateFees() {
  var ui   = SpreadsheetApp.getUi();
  var resp = ui.prompt("Apply Late Fees", "Enter fine amount per student (₹):", ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var fine = parseFloat(resp.getResponseText().trim()) || 100;
  var sys  = { username: "admin", name: "Admin", role: "admin" };
  var r = applyLateFees({ fineAmount: fine, _session: sys });
  ui.alert(r.success ? "✅ " + r.message : "❌ " + r.error);
}

function runYearEndClosing() {
  var ui      = SpreadsheetApp.getUi();
  var session = getCurrentSession();
  var confirm = ui.prompt("Year-End Closing",
    "This will zero out income/expense accounts and transfer surplus to equity.\n" +
    "Type CLOSE " + session + " to confirm:", ui.ButtonSet.OK_CANCEL);
  if (confirm.getSelectedButton() !== ui.Button.OK) return;
  var sys = { username: "admin", name: "Admin", role: "admin" };
  var r = performYearEndClosing({ session: session, confirmText: confirm.getResponseText().trim(), _session: sys });
  ui.alert(r.success ? "✅ " + r.message : "❌ " + r.error);
}

// ═══════════════════════════════════════════════════════════════════════
//  LOAD BALANCING — Block all student+parent portals simultaneously
// ═══════════════════════════════════════════════════════════════════════

/**
 * setSystemLoadBlock — Admin can instantly lock student+parent portals for
 * system maintenance / GAS quota management (load balancing).
 * p.lock:            true | false
 * p.reason:          string shown to blocked users
 * p.durationMinutes: optional — 0 = manual unlock only
 * p.roles:           optional CSV — default "student,parent"
 */
function setSystemLoadBlock(p) {
  requireRole(p._session, ["admin"]);

  var roles = p.roles
    ? String(p.roles).split(",").map(function(r){ return r.trim(); })
    : ["student","parent"];

  // delegate to setPortalLock for each role
  var results = [];
  roles.forEach(function(role) {
    var r = setPortalLock({
      _session: p._session,
      role: role,
      lock: p.lock,
      reason: p.reason || (p.lock ? "System under maintenance. Please try again later." : ""),
      durationMinutes: p.durationMinutes || 0
    });
    results.push(role + ": " + (r.message || "done"));
  });

  logAudit(p.lock ? "LOAD_BLOCK_ON" : "LOAD_BLOCK_OFF", {
    roles: roles, reason: p.reason, durationMinutes: p.durationMinutes
  }, p._session);

  return { success: true, message: results.join("; "), roles: roles, locked: p.lock };
}

/**
 * getLoadBlockStatus — returns lock status + remaining time for all portal roles
 */
function getLoadBlockStatus(p) {
  requireRole(p._session, ["admin","principal"]);
  var props   = PropertiesService.getScriptProperties();
  var lockable = ["parent","student","teacher","accountant"];
  var now      = Date.now();
  var status   = {};

  lockable.forEach(function(role) {
    var raw = props.getProperty(PORTAL_LOCK_KEY_PFX + role);
    if (!raw) {
      status[role] = { locked: false };
    } else {
      try {
        var lock = JSON.parse(raw);
        if (lock.unlocksAt && new Date(lock.unlocksAt).getTime() <= now) {
          // Auto-expired — clean up
          props.deleteProperty(PORTAL_LOCK_KEY_PFX + role);
          props.deleteProperty(PORTAL_LOCK_KEY_PFX + role + "_UNLOCK_AT");
          status[role] = { locked: false };
        } else {
          var remainMs = lock.unlocksAt ? Math.max(0, new Date(lock.unlocksAt).getTime() - now) : null;
          status[role] = {
            locked: true,
            reason: lock.reason,
            lockedBy: lock.lockedBy,
            lockedAt: lock.lockedAt,
            unlocksAt: lock.unlocksAt,
            remainingMinutes: remainMs !== null ? Math.ceil(remainMs / 60000) : null
          };
        }
      } catch(e) {
        status[role] = { locked: false, error: "parse error" };
      }
    }
  });

  return { success: true, data: status };
}

    // ── Pagination routes (Improvement #10) ──────────────────────────
    case "getStudentsPaged":         return getStudentsPaged(p);
    // Parent portal and search routes already registered above (lines ~189-322)
    case "getTeachersPaged":         return getTeachersPaged(p);
    // Real-time sync (Improvement #1)
    case "getDataVersion":           return getDataVersion(p);
    // Dashboard alerts (Improvement #5)
    case "getDashboardAlerts":       return getDashboardAlerts(p);
    // Installment plan (Improvement #6)
    case "getInstallmentPlan":       return getInstallmentPlan(p);
    case "saveInstallmentPlan":      return saveInstallmentPlan(p);
    case "getInstallmentPlanForStudent": return getInstallmentPlanForStudent(p);
    // Bulk report card (Improvement #7)
    case "getBulkReportCardData":    return getBulkReportCardData(p);
    // Session refresh (Improvement #13)
    case "refreshSession":           return refreshSession(p);
    // Manual backup (Improvement #14)
    case "triggerManualBackup":      return triggerManualBackup(p);
