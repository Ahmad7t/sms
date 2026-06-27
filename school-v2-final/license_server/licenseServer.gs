// ================================================================
//  VMPS ERP — License Server v1.0
//  Developer: Ahmad (private — DO NOT share this file or URL)
//  Deploy as Web App: Execute as Me, Anyone can access
//  Attach to your private Google Sheet (see setupLicenseSheet())
// ================================================================

// ── YOUR PRIVATE SHEET ID ────────────────────────────────────────
// Paste your Google Sheet ID here (from the URL between /d/ and /edit)
const LICENSE_SHEET_ID = "PASTE_YOUR_SHEET_ID_HERE";
const SHEET_NAME       = "Licenses";

// ── ALL CONTROLLABLE MODULES ─────────────────────────────────────
const ALL_MODULES = [
  "students","teachers","attendance","fees","exams",
  "timetable","homework","transport","analytics","accounts",
  "principal","idcard","admitcard","notifications","parentcomm"
];

// ── ALL CONTROLLABLE FEATURES (module.feature) ───────────────────
const ALL_FEATURES = [
  // Students
  "students.add","students.delete","students.promote",
  "students.tc","students.photo","students.documents",
  // Teachers
  "teachers.add","teachers.notes","teachers.leave",
  // Attendance
  "attendance.mark",
  // Fees
  "fees.collection","fees.ledger","fees.correction",
  "fees.discount","fees.lateFees","fees.classConfig",
  "fees.feeTypes","fees.reports",
  // Exams
  "exams.config","exams.marks","exams.reportCard",
  "exams.admitCard","exams.resultLookup",
  // Timetable
  "timetable.edit",
  // Homework
  "homework.add",
  // Transport
  "transport.routes","transport.assign",
  // Analytics
  "analytics.view",
  // Accounts
  "accounts.journal","accounts.trialBalance","accounts.cashBook",
  "accounts.dayBook","accounts.pl","accounts.balanceSheet",
  "accounts.yearEnd",
  // Principal
  "principal.dashboard","principal.approvals","principal.communications",
  "principal.studentActions","principal.tc","principal.feeOverview",
  "principal.audit",
  // Notifications
  "notifications.send",
  // Parent Comm
  "parentcomm.send"
];

// ── HTTP ENTRY POINT ─────────────────────────────────────────────
function doGet(e) {
  const out = ContentService.createTextOutput();
  out.setMimeType(ContentService.MimeType.JSON);
  try {
    const action = (e.parameter && e.parameter.action) || "";
    const key    = (e.parameter && e.parameter.key)    || "";

    if (action === "ping") {
      out.setContent(JSON.stringify({ success: true, message: "VMPS License Server v1.0" }));
      return out;
    }
    if (action === "validate" && key) {
      out.setContent(JSON.stringify(validateLicense(key)));
      return out;
    }
    out.setContent(JSON.stringify({ success: false, error: "Invalid request" }));
  } catch(err) {
    out.setContent(JSON.stringify({ success: false, error: err.message }));
  }
  return out;
}

// ── VALIDATE LICENSE KEY ─────────────────────────────────────────
function validateLicense(key, origin) {
  try {
    var ss   = SpreadsheetApp.openById(LICENSE_SHEET_ID);
    var sh   = ss.getSheetByName(SHEET_NAME);
    if (!sh) return { valid: false, reason: "SERVER_ERROR", message: "License sheet not found. Run setupLicenseSheet() first." };

    var data    = sh.getDataRange().getValues();
    if (data.length < 2) return { valid: false, reason: "INVALID_KEY" };
    var headers = data[0].map(function(h) { return String(h).trim(); });

    for (var r = 1; r < data.length; r++) {
      var row = {};
      headers.forEach(function(h, i) { row[h] = data[r][i]; });

      var rowKey = String(row["key"] || "").trim();
      if (rowKey !== String(key).trim()) continue;

      // Domain binding: if allowedOrigin set in sheet, validate it
      var allowedOrigin = String(row["allowedOrigin"] || "").trim();
      if (allowedOrigin && origin && allowedOrigin !== "*") {
        var originHost = String(origin).replace(/^https?:\/\//, '').split('/')[0];
        if (originHost !== allowedOrigin && !originHost.endsWith('.' + allowedOrigin)) {
          return { valid: false, reason: "DOMAIN_MISMATCH",
            message: "License not valid for domain: " + originHost };
        }
      }

      // Found the key — check active flag
      var isActive = (row["active"] === true || String(row["active"]).toLowerCase() === "true");
      if (!isActive) {
        return { valid: false, reason: "DEACTIVATED", message: "License deactivated. Contact your ERP provider.", plan: row["plan"] };
      }

      // Check expiry
      var expiry = new Date(row["expiresAt"]);
      if (isNaN(expiry.getTime())) {
        return { valid: false, reason: "SERVER_ERROR", message: "Invalid expiry date in license record." };
      }
      if (expiry < new Date()) {
        return {
          valid: false, reason: "EXPIRED",
          message: "Subscription expired on " + Utilities.formatDate(expiry, Session.getScriptTimeZone(), "dd MMM yyyy") + ". Please renew.",
          plan: row["plan"], expiresAt: row["expiresAt"], schoolName: row["schoolName"]
        };
      }

      // Build modules map
      var modules = {};
      ALL_MODULES.forEach(function(mod) {
        var col = "mod_" + mod;
        var val = row[col];
        modules[mod] = (val === true || String(val).toLowerCase() === "true");
      });

      // Build features map
      var features = {};
      ALL_FEATURES.forEach(function(feat) {
        var col = "feat_" + feat.replace(".", "_");
        var val = row[col];
        features[feat] = (val === true || String(val).toLowerCase() === "true");
      });

      // Log access
      logAccess(key, row["schoolId"], row["schoolName"]);

      return {
        valid:      true,
        schoolId:   String(row["schoolId"] || ""),
        schoolName: String(row["schoolName"] || ""),
        plan:       String(row["plan"] || "Standard"),
        expiresAt:  String(row["expiresAt"] || ""),
        modules:    modules,
        features:   features,
        serverTime: new Date().toISOString()
      };
    }

    return { valid: false, reason: "INVALID_KEY", message: "License key not found." };

  } catch(e) {
    console.error("validateLicense error:", e.message);
    return { valid: false, reason: "SERVER_ERROR", message: "Server error: " + e.message };
  }
}

// ── ACCESS LOG (optional — logs every validation hit) ────────────
function logAccess(key, schoolId, schoolName) {
  try {
    var ss   = SpreadsheetApp.openById(LICENSE_SHEET_ID);
    var sh   = ss.getSheetByName("AccessLog");
    if (!sh) return;
    sh.appendRow([
      new Date(), schoolId, schoolName,
      key.slice(0,8) + "****",  // mask key in logs
      "validate"
    ]);
    // Keep only last 500 rows
    var rows = sh.getLastRow();
    if (rows > 501) sh.deleteRows(2, rows - 501);
  } catch(e) { /* non-critical */ }
}

// ── SETUP: Run once to create the sheet structure ────────────────
function setupLicenseSheet() {
  var ss = SpreadsheetApp.openById(LICENSE_SHEET_ID);

  // ── Licenses sheet ──
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    var headers = [
      // Core fields
      "schoolId","schoolName","key","plan","expiresAt","active","notes",
      // Module toggles
    ].concat(ALL_MODULES.map(function(m){ return "mod_" + m; }))
     .concat(ALL_FEATURES.map(function(f){ return "feat_" + f.replace(".","_"); }));

    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setBackground("#1a56db").setFontColor("#fff").setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.setColumnWidths(1, 7, 150);
    sh.setColumnWidths(8, headers.length - 7, 100);

    // Seed one sample row (VMPS school)
    var sampleRow = [
      "VMPS_001",                // schoolId
      "Vidya Mandir Public School", // schoolName
      "VMPS-K7X9-2025",          // key
      "Premium",                 // plan
      "2026-12-31",              // expiresAt
      true,                      // active
      "Main school license",     // notes
    ];
    // All modules ON by default
    ALL_MODULES.forEach(function(){ sampleRow.push(true); });
    // All features ON by default
    ALL_FEATURES.forEach(function(){ sampleRow.push(true); });

    sh.appendRow(sampleRow);
    sh.autoResizeColumns(1, 7);
  }

  // ── AccessLog sheet ──
  var logSh = ss.getSheetByName("AccessLog") || ss.insertSheet("AccessLog");
  if (logSh.getLastRow() === 0) {
    logSh.getRange(1, 1, 1, 5).setValues([["timestamp","schoolId","schoolName","keyMasked","action"]])
      .setBackground("#374151").setFontColor("#fff").setFontWeight("bold");
    logSh.setFrozenRows(1);
  }

  SpreadsheetApp.getUi().alert(
    "✅ License Server Setup Complete!\n\n" +
    "Sample license created:\n" +
    "  School: Vidya Mandir Public School\n" +
    "  Key:    VMPS-K7X9-2025\n" +
    "  Plan:   Premium\n" +
    "  Expiry: 2026-12-31\n\n" +
    "Deploy this GAS as Web App:\n" +
    "  Execute as: Me\n" +
    "  Who has access: Anyone\n\n" +
    "Copy the Web App URL → paste into ERP frontend constants.js"
  );
}

// ── GENERATE A NEW LICENSE KEY ───────────────────────────────────
// Run from GAS menu to generate a random key
function generateKey() {
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function seg(n) {
    var s = "";
    for (var i = 0; i < n; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }
  var key = "VMPS-" + seg(4) + "-" + seg(4);
  SpreadsheetApp.getUi().alert("Generated Key: " + key + "\n\nCopy this into your Licenses sheet.");
  return key;
}

// ── MENU ─────────────────────────────────────────────────────────
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🔑 License Server")
    .addItem("1. Setup Sheet Structure", "setupLicenseSheet")
    .addItem("2. Generate New Key",      "generateKey")
    .addSeparator()
    .addItem("Test: Ping Server",        "testPing")
    .addToUi();
}

function testPing() {
  SpreadsheetApp.getUi().alert("✅ License Server is running!\nURL: " + ScriptApp.getService().getUrl());
}
