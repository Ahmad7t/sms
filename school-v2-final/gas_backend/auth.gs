// ================================================================
//  SCHOOL ERP v5.0 — auth.gs  (FIXED v2 — Audit Report Fixes Applied)
//  Login · Session · Users · Password · Audit Log
//  FIX P0: Brute-force lockout on login
//  FIX P0: assertParentOwns() IDOR guard
//  FIX P1: Teacher class-filter helper
// ================================================================

// ── IDOR GUARD ────────────────────────────────────────────────────
/**
 * Call at the TOP of any function that returns student-specific data.
 * For parent/student roles: verifies the caller owns the requested student.
 * For staff roles (admin/principal/accountant/teacher): no restriction applied here
 * (teacher restriction is handled separately via class-filter in erp.gs).
 */
function assertParentOwns(session, admissionNo) {
  if (!session) throw new Error('Access denied: no session');
  // Staff roles — skip ownership check (teacher class-filter handled in erp.gs)
  if (!['parent', 'student'].includes(session.role)) return;

  var user = getRows(SHEETS.USERS).find(function(u) {
    return u.username === session.username;
  });
  if (!user) throw new Error('Access denied: user account not found');

  var linked = String(user.linkedStudentId || '')
    .split(',')
    .map(function(s) { return s.trim(); })
    .filter(Boolean);

  if (linked.length === 0) throw new Error('Access denied: no linked student on this account');
  if (!linked.includes(String(admissionNo).trim())) {
    throw new Error('Access denied: student not linked to your account');
  }
}

// ── LOGIN (with brute-force lockout) ─────────────────────────────
function login(p) {
  if (!p.userId || !p.password) throw new Error("userId and password required");

  var userId  = String(p.userId).trim().toLowerCase();
  var failKey = 'LOGIN_FAIL_' + userId;
  var tsKey   = 'LOGIN_FAIL_TS_' + userId;
  var props   = PropertiesService.getScriptProperties();

  // P0 FIX: brute-force lockout — 5 failures → 15-minute lock
  var fails   = parseInt(props.getProperty(failKey) || '0');
  var failTs  = parseInt(props.getProperty(tsKey)   || '0');
  var now     = Date.now();
  var WINDOW  = 15 * 60 * 1000; // 15 minutes

  if (fails >= 5) {
    if (now - failTs < WINDOW) {
      var waitMin = Math.ceil((WINDOW - (now - failTs)) / 60000);
      throw new Error('Account temporarily locked. Try again in ' + waitMin + ' minute(s).');
    } else {
      // Lock window expired — reset
      props.deleteProperty(failKey);
      props.deleteProperty(tsKey);
      fails = 0;
    }
  }

  var users = getRows(SHEETS.USERS);
  var user  = users.find(function(u) {
    return String(u.username || "").trim().toLowerCase() === userId
        && asBool(u.isActive);
  });

  var hash   = hashPassword(p.password);
  var credOk = user && verifyPassword(p.password, user.password, user.username);
  // FIX: normalize role from Sheets (could be "Principal" vs "principal")
  if (user) user.role = String(user.role || "").trim().toLowerCase();

  if (!credOk) {
    // FIX MEDIUM #13: only record the window-start timestamp on the FIRST failure.
    // Updating tsKey on every failure lets an attacker keep the window sliding
    // (4 failures, wait 14 min, fail again → window resets → never reaches lockout).
    var newFails = fails + 1;
    props.setProperty(failKey, String(newFails));
    if (fails === 0) {
      // First failure in this window — start the clock
      props.setProperty(tsKey, String(now));
    }
    // If window already expired but we somehow got here (edge case), reset the clock
    if (failTs && (now - failTs) >= WINDOW) {
      props.setProperty(tsKey, String(now));
    }
    throw new Error("Invalid credentials");
  }

  // FIX: if a role is supplied (from login form), validate it matches
  if (p.role && p.role.toLowerCase() !== (user.role || "").toLowerCase()) {
    var newFails2 = fails + 1;
    props.setProperty(failKey, String(newFails2));
    if (fails === 0) props.setProperty(tsKey, String(now));
    throw new Error("Invalid credentials");
  }

  // Success — clear fail counter
  props.deleteProperty(failKey);
  props.deleteProperty(tsKey);

  // ── mustChange: force password reset before any access ───────────
  if (asBool(user.mustChange)) {
    return {
      success: false,
      error:   "MUST_CHANGE_PASSWORD",
      message: "You must change your password before accessing the ERP.",
      data:    { userId: user.username, role: user.role }
    };
  }

  // ── PORTAL LOCK: block login entirely if role is locked (parent/student/teacher/accountant)
  if (!["admin","principal"].includes(user.role)) {
    var lockRaw2 = PropertiesService.getScriptProperties().getProperty(PORTAL_LOCK_KEY_PFX + user.role);
    if (lockRaw2) {
      try {
        var lockChk = JSON.parse(lockRaw2);
        if (lockChk && lockChk.locked) {
          if (lockChk.unlocksAt && new Date(lockChk.unlocksAt).getTime() <= Date.now()) {
            // Auto-unlock expired — clean up and allow login
            PropertiesService.getScriptProperties().deleteProperty(PORTAL_LOCK_KEY_PFX + user.role);
            PropertiesService.getScriptProperties().deleteProperty(PORTAL_LOCK_KEY_PFX + user.role + "_UNLOCK_AT");
          } else {
            throw new Error("PORTAL_LOCKED|" + (lockChk.reason || "Portal temporarily closed by administrator") +
              "|" + (lockChk.lockedAt || "") + "|" + (lockChk.unlocksAt || ""));
          }
        }
      } catch(le) {
        if (le.message && le.message.startsWith("PORTAL_LOCKED|")) throw le;
      }
    }
  }

  // ── ROLE-BASED SESSION TTL
  var roleTTL = getRoleTTL(user.role);
  var isPersistent = (roleTTL === 0); // parent/student = no expiry

  // FIX MEDIUM #15: include current pwVersion in session so validateSession can detect stale sessions
  var pwVer = PropertiesService.getScriptProperties().getProperty("PWV_" + user.username) || "0";

  var token   = Utilities.getUuid();
  var session = {
    token: token, userId: user.id, username: user.username,
    name: user.name, role: user.role, email: user.email || "",
    pwVersion: pwVer,
    loginAt:   nowDT(),
    expiresAt: isPersistent ? null : new Date(Date.now() + roleTTL * 1000).toISOString(),
    ttlSeconds: roleTTL,
    persistent: isPersistent
  };

  var sessionJson = JSON.stringify(session);
  var cacheSeconds = isPersistent ? GAS_CACHE_MAX : Math.min(roleTTL, GAS_CACHE_MAX);
  CacheService.getScriptCache().put(CACHE_PFX + token, sessionJson, cacheSeconds);

  // Persistent sessions (parent/student): also store in PropertiesService so they survive
  // cache eviction (GAS cache is volatile). validateSession checks here as fallback.
  if (isPersistent) {
    PropertiesService.getScriptProperties().setProperty(PERSISTENT_TOKEN_PFX + token, sessionJson);
  }

  updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, { lastLogin: nowDT() }));
  logAudit("LOGIN", { username: user.username, role: user.role, ttlSeconds: roleTTL, persistent: isPersistent }, session);

  return {
    success: true,
    data: {
      token: token, role: user.role,
      userId: user.username, displayName: user.name, name: user.name,
      expiresAt: session.expiresAt,
      ttlSeconds: roleTTL,
      persistent: isPersistent,
      sessionRemainingSeconds: isPersistent ? -1 : roleTTL // -1 = no expiry
    },
    message: "Welcome, " + user.name
  };
}

/**
 * getRoleTTL — returns session TTL in seconds for a given role.
 * Admin can override via Config sheet (key: "sessionTTL_<role>", value in seconds).
 */
function getRoleTTL(role) {
  try {
    var cfgRow = getRows(SHEETS.CONFIG).find(function(r){ return r.key === "sessionTTL_" + role; });
    if (cfgRow && parseInt(cfgRow.value) > 0) return parseInt(cfgRow.value);
  } catch(e) { console.warn("getRoleTTL: Config read failed, using default for role=" + role, e.message); }
  return ROLE_TTL[role] || SESSION_TTL;
}

function validateSession(token) {
  if (!token) return { valid: false, error: "NO_TOKEN" };

  var cache = CacheService.getScriptCache();
  var raw   = cache.get(CACHE_PFX + token);

  // ── Persistent session fallback (parent/student) ──────────────────────────
  // If cache miss, try PropertiesService (persists across GAS cache evictions)
  if (!raw) {
    try {
      raw = PropertiesService.getScriptProperties().getProperty(PERSISTENT_TOKEN_PFX + token);
      if (raw) {
        // Restore to cache for faster subsequent calls
        cache.put(CACHE_PFX + token, raw, GAS_CACHE_MAX);
      }
    } catch(pe) { raw = null; }
  }

  if (!raw) return { valid: false, error: "SESSION_EXPIRED" };
  try {
    var session = JSON.parse(raw);
    var props   = PropertiesService.getScriptProperties();

    // ── 1. Password version check (invalidates on reset/change)
    var curVer = props.getProperty("PWV_" + session.username) || "0";
    if (session.pwVersion && session.pwVersion !== curVer) {
      CacheService.getScriptCache().remove(CACHE_PFX + token);
      return { valid: false, error: "PASSWORD_CHANGED" };
    }

    // ── 2. Role-based TTL check
    // Skip for persistent sessions (parent/student — expiresAt is null)
    if (!session.persistent && session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) {
      CacheService.getScriptCache().remove(CACHE_PFX + token);
      return { valid: false, error: "SESSION_EXPIRED" };
    }

    // ── 3. Account still active check (catches admin disabling a user mid-session)
    var user = getRows(SHEETS.USERS).find(function(u){ return u.username === session.username; });
    if (!user || !asBool(user.isActive)) {
      CacheService.getScriptCache().remove(CACHE_PFX + token);
      return { valid: false, error: "ACCOUNT_DISABLED" };
    }

    // ── 4. Portal lock check at session validation level
    // This catches locked-out roles even before they hit requireRole()
    if (!["admin","principal"].includes(session.role)) {
      var lockRaw = props.getProperty(PORTAL_LOCK_KEY_PFX + session.role);
      if (lockRaw) {
        try {
          var lockObj = JSON.parse(lockRaw);
          if (lockObj && lockObj.locked) {
            // Check if auto-unlock time has passed
            if (lockObj.unlocksAt && new Date(lockObj.unlocksAt).getTime() <= Date.now()) {
              // Auto-unlock expired — clean up and allow
              props.deleteProperty(PORTAL_LOCK_KEY_PFX + session.role);
              props.deleteProperty(PORTAL_LOCK_KEY_PFX + session.role + "_UNLOCK_AT");
            } else {
              return {
                valid: false,
                error: "PORTAL_LOCKED",
                reason: lockObj.reason || "Portal temporarily closed by administrator",
                unlocksAt: lockObj.unlocksAt || null
              };
            }
          }
        } catch(le) { /* ignore parse errors — don't lock on corrupt data */ }
      }
    }

    // ── 5. Refresh cache TTL (sliding window for timed roles; max for persistent)
    var roleTTL     = session.persistent ? GAS_CACHE_MAX : getRoleTTL(session.role);
    var cacheSeconds = Math.min(roleTTL || GAS_CACHE_MAX, GAS_CACHE_MAX);
    CacheService.getScriptCache().put(CACHE_PFX + token, raw, cacheSeconds);
    return { valid: true, session: session };
  } catch(e) {
    console.error("validateSession error:", e.message);
    return { valid: false, error: "SESSION_ERROR" };
  }
}

function getSessionInfo(p) {
  var chk = validateSession(p.token);
  if (!chk.valid) return { success: false, error: chk.error || "SESSION_EXPIRED", reason: chk.reason, unlocksAt: chk.unlocksAt };
  var s = chk.session;
  var expiresAt   = s.expiresAt ? new Date(s.expiresAt) : null;
  var remainingSec = expiresAt ? Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)) : 0;
  return { success: true, data: {
    role: s.role, userId: s.username, displayName: s.name,
    name: s.name, email: s.email, loginAt: s.loginAt,
    expiresAt: s.expiresAt, ttlSeconds: s.ttlSeconds || getRoleTTL(s.role),
    sessionRemainingSeconds: remainingSec
  }};
}

// ── USERS ─────────────────────────────────────────────────────────
function getUsers(p) {
  requireRole(p._session, ["admin", "principal"]);
  return ok(getRows(SHEETS.USERS).map(function(u) { return Object.assign({}, u, { password: "***" }); }));
}

function saveUser(p) {
  requireRole(p._session, ["admin"]);
  var isNew = !p.id;
  if (isNew) {
    if (!p.username || !p.password || !p.role) throw new Error("username, password and role required");
    if (String(p.password).length < 8) throw new Error("Password must be at least 8 characters");
    var existingUsers = getRows(SHEETS.USERS);
    if (existingUsers.some(function(u) { return String(u.username || "").toLowerCase() === String(p.username || "").toLowerCase(); }))
      throw new Error("Username already exists: " + p.username);
    if (p.email && existingUsers.some(function(u) { return u.email && String(u.email).toLowerCase() === String(p.email).toLowerCase(); }))
      throw new Error("Email already registered: " + p.email);
    p.id        = Utilities.getUuid();
    p.password  = hashPassword(p.password);
    p.createdAt = nowDT();
    p.isActive  = true;
  } else {
    var existing = getRows(SHEETS.USERS).find(function(u) { return u.id === p.id; });
    if (!existing) throw new Error("User not found");
    if (p.password && p.password !== "***") {
      if (String(p.password).length < 8) throw new Error("Password must be at least 8 characters");
      p.password = hashPassword(p.password);
    } else {
      p.password = existing.password;
    }
  }
  if (isNew) appendRow(SHEETS.USERS, p);
  else if (!updateRow(SHEETS.USERS, "id", p.id, p)) appendRow(SHEETS.USERS, p);
  logAudit(isNew ? "CREATE_USER" : "UPDATE_USER", { username: p.username, role: p.role }, p._session);
  return { success: true, message: isNew ? "User created" : "User updated", data: { id: p.id } };
}

function resetPassword(p) {
  requireRole(p._session, ["admin"]);
  if (!p.userId || !p.newPassword) throw new Error("userId and newPassword required");
  if (String(p.newPassword).length < 8) throw new Error("Password must be at least 8 characters");

  var user = getRows(SHEETS.USERS).find(function(u) {
    return u.username === p.userId || u.id === p.userId;
  });
  if (!user) throw new Error("User not found: " + p.userId);
  updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, { password: hashPassword(p.newPassword) }));

  // FIX MEDIUM #15: bump pwVersion so all existing sessions for this user become invalid
  var pwProps = PropertiesService.getScriptProperties();
  var newVer  = String(Date.now());
  pwProps.setProperty("PWV_" + user.username, newVer);

  // P0 FIX: do NOT send plaintext password in email — only confirm reset
  if (user.email) {
    try {
      MailApp.sendEmail({
        to: user.email,
        subject: "School ERP — Password Reset Notification",
        htmlBody: "<p>Dear " + user.name + ",</p>" +
          "<p>Your password has been reset by an administrator. Please log in with your new password and change it immediately.</p>" +
          "<p>If you did not request this reset, contact the school administrator immediately.</p>" +
          "<p style='color:#999;font-size:11px'>School ERP v5.0 — Vidya Mandir Public School</p>"
      });
    } catch(e) { console.warn("Email failed:", e.message); }
  }

  logAudit("RESET_PASSWORD", { targetUser: p.userId, targetName: user.name }, p._session);
  return { success: true, message: "Password reset for " + user.name };
}

function changeOwnPassword(p) {
  if (!p._session) throw new Error("Not logged in");
  if (!p.currentPassword || !p.newPassword) throw new Error("currentPassword and newPassword required");
  if (String(p.newPassword).length < 8) throw new Error("Password must be at least 8 characters");
  if (p.currentPassword === p.newPassword) throw new Error("New password must differ from current password");

  var user = getRows(SHEETS.USERS).find(function(u) { return u.username === p._session.username; });
  if (!user) throw new Error("User account not found");
  // FIX BUG #8: use verifyPassword() (handles both HMAC and plain SHA-256 hashes)
  // instead of hashPassword() direct comparison which fails for HMAC-migrated users
  if (!verifyPassword(p.currentPassword, user.password, user.username)) throw new Error("Current password is incorrect");
  updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, { password: hashPassword(p.newPassword), mustChange: false }));
  var cpwProps = PropertiesService.getScriptProperties();
  cpwProps.setProperty("PWV_" + user.username, String(Date.now()));
  logAudit("CHANGE_OWN_PASSWORD", {}, p._session);
  return { success: true, message: "Password changed successfully" };
}

// ── FORCE SET PASSWORD ─────────────────────────────────────────────
// Used when the user is logging in with a temp password and must set
// a new one. Unlike changeOwnPassword, does NOT require currentPassword —
// the session token (already validated, mustChange=true) is proof enough.
function forceSetPassword(p) {
  if (!p._session) throw new Error("Not logged in");
  if (!p.newPassword) throw new Error("newPassword required");
  if (String(p.newPassword).length < 6) throw new Error("Password must be at least 6 characters");

  var user = getRows(SHEETS.USERS).find(function(u) {
    return u.username === p._session.username || u.id === p.userId;
  });
  if (!user) throw new Error("User account not found");

  // Only allow if account is in mustChange state OR the caller is admin acting on another account
  if (!user.mustChange && p._session.role !== "admin") {
    throw new Error("forceSetPassword can only be used on first-login forced change");
  }

  updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, {
    password: hashPassword(p.newPassword),
    mustChange: false,
    updatedAt: nowDT ? nowDT() : new Date().toISOString()
  }));

  var props = PropertiesService.getScriptProperties();
  props.setProperty("PWV_" + user.username, String(Date.now()));
  logAudit("FORCE_SET_PASSWORD", { username: user.username }, p._session);
  return { success: true, message: "Password set successfully" };
}

// ── FIRST-LOGIN SET PASSWORD (no session required) ──────────────────
// Called from the login page when user hits MUST_CHANGE_PASSWORD.
// Validates userId + old password matches, then sets new password.
// This is PUBLIC (no session token) by design — user cannot get a token until they set password.
function firstLoginSetPassword(p) {
  if (!p.userId || !p.currentPassword || !p.newPassword) {
    throw new Error("userId, currentPassword, and newPassword required");
  }
  if (String(p.newPassword).length < 6) throw new Error("New password must be at least 6 characters");

  var userId = String(p.userId).trim().toLowerCase();
  var users  = getRows(SHEETS.USERS);
  var user   = users.find(function(u) {
    return String(u.username || "").trim().toLowerCase() === userId && asBool(u.isActive);
  });

  if (!user) throw new Error("User not found");
  if (!asBool(user.mustChange)) throw new Error("Account is not in first-login state. Use Change Password instead.");

  // Verify current (temporary) password
  if (!verifyPassword(p.currentPassword, user.password, user.username)) {
    throw new Error("Current password is incorrect");
  }

  // Normalize role
  user.role = String(user.role || "").trim().toLowerCase();

  // Set new password and clear mustChange
  updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, {
    password: hashPassword(p.newPassword),
    mustChange: false,
    updatedAt: nowDT()
  }));

  // Bump password version to invalidate any old sessions
  PropertiesService.getScriptProperties().setProperty("PWV_" + user.username, String(Date.now()));

  // Log without session
  try {
    logAudit("FIRST_LOGIN_SET_PASSWORD", { username: user.username, role: user.role }, { username: user.username, role: user.role, userId: user.id });
  } catch(e) {}

  return { success: true, message: "Password set successfully. You can now log in with your new password." };
}

// ── AUDIT LOG ─────────────────────────────────────────────────────
function getAuditLogs(p) {
  requireRole(p._session, ["admin", "principal"]);
  var rows = getRows(SHEETS.AUDIT_LOGS);
  if (p.from)   rows = rows.filter(function(r) { return String(r.timestamp).slice(0, 10) >= p.from; });
  if (p.to)     rows = rows.filter(function(r) { return String(r.timestamp).slice(0, 10) <= p.to; });
  if (p.role && p.role !== "all") rows = rows.filter(function(r) { return r.role === p.role; });
  if (p.action) rows = rows.filter(function(r) { return String(r.action || "").toLowerCase().includes(p.action.toLowerCase()); });
  if (p.userId) rows = rows.filter(function(r) { return r.userId === p.userId || r.userName === p.userId; });
  rows.sort(function(a, b) { return new Date(b.timestamp) - new Date(a.timestamp); });
  return ok(rows.slice(0, parseInt(p.limit || 500)));
}

// ── logout — clears cache + persistent token ────────────────────────────────
function logout(p) {
  if (!p.token) return { success: true };
  try {
    var cache = CacheService.getScriptCache();
    var raw   = cache.get(CACHE_PFX + p.token);
    cache.remove(CACHE_PFX + p.token);
    // Also remove persistent token (parent/student)
    PropertiesService.getScriptProperties().deleteProperty(PERSISTENT_TOKEN_PFX + p.token);
    if (raw) {
      try {
        var s = JSON.parse(raw);
        logAudit("LOGOUT", { username: s.username, role: s.role }, s);
      } catch(e) {}
    }
  } catch(e) { console.warn("logout cleanup error:", e.message); }
  return { success: true, message: "Logged out" };
}

// ── MISSING AUTH ROUTES ───────────────────────────────────────────

// resetUserPassword — admin generates a temp password (shown to admin to hand to user)
function resetUserPassword(p) {
  requireRole(p._session, ["admin"]);
  if (!p.userId) throw new Error("userId is required");
  var user = getRows(SHEETS.USERS).find(function(u) { return u.id === p.userId || u.username === p.userId; });
  if (!user) throw new Error("User not found: " + p.userId);
  // Generate readable temp password
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var tempPassword = "";
  for (var i = 0; i < 8; i++) tempPassword += chars.charAt(Math.floor(Math.random() * chars.length));
  updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, {
    password: hashPassword(tempPassword),
    mustChange: true,
    updatedAt: nowDT()
  }));
  // Invalidate existing sessions
  var pwProps = PropertiesService.getScriptProperties();
  pwProps.setProperty("PWV_" + user.username, String(Date.now()));
  // Notify by email if available
  if (user.email) {
    try {
      MailApp.sendEmail({
        to: user.email,
        subject: "School ERP — Password Reset",
        htmlBody: "<p>Dear " + (user.name || user.username) + ",</p>" +
          "<p>Your password has been reset by an administrator.</p>" +
          "<p>Your temporary password is: <b style='font-size:16px;letter-spacing:2px'>" + tempPassword + "</b></p>" +
          "<p>Please log in and change your password immediately.</p>"
      });
    } catch(e) { console.warn("Email failed:", e.message); }
  }
  logAudit("RESET_USER_PASSWORD", { targetUser: p.userId, targetName: user.name }, p._session);
  return { success: true, message: "Password reset for " + (user.name || user.username), data: { tempPassword: tempPassword } };
}

// toggleUserStatus — admin activates / deactivates a user account
function toggleUserStatus(p) {
  requireRole(p._session, ["admin"]);
  if (!p.userId) throw new Error("userId is required");
  var user = getRows(SHEETS.USERS).find(function(u) { return u.id === p.userId || u.username === p.userId; });
  if (!user) throw new Error("User not found: " + p.userId);
  var newStatus = p.status || (user.status === "active" ? "inactive" : "active");
  var isActive  = newStatus === "active";
  updateRow(SHEETS.USERS, "id", user.id, Object.assign({}, user, {
    status: newStatus, isActive: isActive, updatedAt: nowDT()
  }));
  // If deactivating, invalidate all sessions
  if (!isActive) {
    try {
      var cache = CacheService.getScriptCache();
      // We can't enumerate cache keys, so we bump pwVersion to kill sessions
      var pwProps = PropertiesService.getScriptProperties();
      pwProps.setProperty("PWV_" + user.username, String(Date.now()));
    } catch(e) {}
  }
  logAudit("TOGGLE_USER_STATUS", { targetUser: p.userId, targetName: user.name, newStatus: newStatus }, p._session);
  return { success: true, message: user.name + " " + (isActive ? "activated" : "deactivated"), data: { status: newStatus } };
}

// ── createAccount ─────────────────────────────────────────────────────────────
// Frontend-facing handler that accepts the AccountCenter form fields
// { id (userId/username), name, role, email, phone, status }
// Generates a secure temp password automatically and returns it in data.tempPassword
// so the admin can share it with the new user.
// The user must change it on first login (mustChange flag is set).
function createAccount(p) {
  requireRole(p._session, ["admin"]);

  var userId   = String(p.id   || p.username || "").trim();
  var fullName = String(p.name || "").trim();
  var role     = String(p.role || "teacher").toLowerCase().trim();
  var email    = String(p.email  || "").trim();
  var phone    = String(p.phone  || "").trim();
  var status   = String(p.status || "active").toLowerCase().trim();

  if (!userId)   throw new Error("User ID is required.");
  if (!fullName) throw new Error("Full Name is required.");
  if (!email)    throw new Error("Email is required.");
  var validRoles = ["admin","principal","teacher","accountant","parent","student"];
  if (!validRoles.includes(role)) throw new Error("Invalid role: " + role);

  // Check uniqueness
  var existingUsers = getRows(SHEETS.USERS);
  if (existingUsers.some(function(u) {
    return String(u.username || u.userId || "").toLowerCase() === userId.toLowerCase();
  })) throw new Error("User ID already exists: " + userId);
  if (email && existingUsers.some(function(u) {
    return u.email && String(u.email).toLowerCase() === email.toLowerCase();
  })) throw new Error("Email already registered: " + email);

  // Generate a readable 10-char temp password
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#";
  var tempPassword = "";
  for (var i = 0; i < 10; i++) {
    tempPassword += chars.charAt(Math.floor(Math.random() * chars.length));
  }

  var row = {
    id:          Utilities.getUuid(),
    username:    userId,
    name:        fullName,
    role:        role,
    email:       email,
    phone:       phone,
    status:      status,
    password:    hashPassword(tempPassword),
    mustChange:  true,
    createdAt:   nowDT(),
    isActive:    status === "active"
  };

  appendRow(SHEETS.USERS, row);
  logAudit("CREATE_ACCOUNT", { username: userId, role: role }, p._session);

  // Optional: send welcome email if email provided and GAS mail available
  try {
    if (email) {
      var schoolName = PropertiesService.getScriptProperties().getProperty("SCHOOL_NAME") || "School ERP";
      GmailApp.sendEmail(email, "Your ERP Account — " + schoolName,
        "Your ERP account has been created.\n\nUser ID: " + userId + "\nTemporary Password: " + tempPassword + "\n\nPlease log in and change your password immediately.\n\n" + schoolName,
        {
          name: schoolName + " ERP",
          htmlBody: "<div style='font-family:sans-serif;max-width:500px'>"
            + "<div style='background:#1a56db;padding:20px 24px'><h2 style='color:#fff;margin:0'>Welcome to " + schoolName + "</h2></div>"
            + "<div style='padding:24px'>"
            + "<p>Your ERP portal account has been created by the administrator.</p>"
            + "<table style='background:#f8fafc;border-radius:8px;padding:16px;width:100%'>"
            + "<tr><td style='color:#6b7280;font-size:13px'>User ID</td><td style='font-weight:700'>" + userId + "</td></tr>"
            + "<tr><td style='color:#6b7280;font-size:13px;padding-top:8px'>Temp Password</td><td style='font-weight:700;font-size:16px;letter-spacing:2px;color:#1a56db'>" + tempPassword + "</td></tr>"
            + "<tr><td style='color:#6b7280;font-size:13px;padding-top:8px'>Role</td><td style='font-weight:700'>" + role + "</td></tr>"
            + "</table>"
            + "<p style='color:#dc2626;font-size:12px;font-weight:700;margin-top:16px'>⚠️ You must change your password after first login.</p>"
            + "</div></div>"
        }
      );
    }
  } catch(mailErr) {
    // Email failure is non-fatal — account still created
    console.warn("Welcome email failed:", mailErr.message);
  }

  return {
    success: true,
    message: "Account created for " + userId,
    data: { tempPassword: tempPassword, userId: userId }
  };
}
