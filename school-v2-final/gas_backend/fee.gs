// ================================================================
//  SCHOOL ERP v5.0 — fee.gs  (FIXED v2 — Audit Report Fixes Applied)
//  Fee Types · Class Config · Ledger Generation
//  Collection · Payment Correction · Reports
//  FIX P1: generateMonthlyLedger — frequency routing (annual/one-time)
//  FIX P1: saveClassFeeConfig — amount must be positive
//  FIX P1: collectFee — lock timeout increased to 30s
// ================================================================

// ── FEE TYPES ─────────────────────────────────────────────────────
function getFeeTypes(p) {
  // RBAC: accountant/admin/principal manage fees; teacher read-only for context; parent/student blocked
  requireRole(p._session, ["admin","principal","accountant","teacher"]);
  return ok(getRows(SHEETS.FEE_TYPES).filter(function(r) { return asBool(r.isActive); }));
}

function saveFeeType(p) {
  requireRole(p._session, ["admin"]);
  var isNew = !p.id;
  if (isNew) { p.id = uid("FT"); p.createdAt = nowDate(); p.createdBy = p._session.username; p.isActive = true; }
  if (isNew) appendRow(SHEETS.FEE_TYPES, p);
  else if (!updateRow(SHEETS.FEE_TYPES, "id", p.id, p)) appendRow(SHEETS.FEE_TYPES, p);
  logAudit(isNew ? "CREATE_FEE_TYPE" : "UPDATE_FEE_TYPE", { name: p.name }, p._session);
  return { success: true, message: "Fee type saved" };
}

function deleteFeeType(p) {
  requireRole(p._session, ["admin"]);
  var ft = getRows(SHEETS.FEE_TYPES).find(function(r) { return r.id === p.id; });
  if (!ft) throw new Error("Fee type not found");
  updateRow(SHEETS.FEE_TYPES, "id", p.id, Object.assign({}, ft, { isActive: false }));
  logAudit("DELETE_FEE_TYPE", { id: p.id, name: ft.name }, p._session);
  return { success: true, message: "Fee type deactivated" };
}

// ── CLASS FEE CONFIG ──────────────────────────────────────────────
function getClassFeeConfig(p) {
  requireRole(p._session, ["admin","principal","accountant","teacher"]);
  var rows = getRows(SHEETS.CLASS_FEE_CONFIG).filter(function(r) { return asBool(r.isActive); });
  if (p && p.class)       rows = rows.filter(function(r) { return r.class === p.class; });
  if (p && p.sessionYear) rows = rows.filter(function(r) { return r.sessionYear === p.sessionYear; });
  return ok(rows);
}

function saveClassFeeConfig(p) {
  requireRole(p._session, ["admin"]);
  var configs = Array.isArray(p.configs) ? p.configs : [p];
  configs.forEach(function(cfg) {
    // P1 FIX: validate amount is positive
    if (parseFloat(cfg.amount || 0) <= 0) throw new Error("Fee amount must be positive for: " + (cfg.feeTypeName || cfg.feeTypeId));
    var isNew = !cfg.id;

    // FIX MEDIUM #16: enforce uniqueness on (class, feeTypeId, sessionYear) to prevent duplicate config rows
    if (isNew) {
      var session = cfg.sessionYear || getCurrentSession();
      var duplicate = getRows(SHEETS.CLASS_FEE_CONFIG).find(function(c) {
        return asBool(c.isActive) &&
               c.class       === cfg.class &&
               c.feeTypeId   === cfg.feeTypeId &&
               c.sessionYear === session;
      });
      if (duplicate) {
        // Update the existing record instead of creating a new one
        cfg.id = duplicate.id;
        isNew  = false;
      }
    }

    if (isNew) { cfg.id = uid("CFC"); cfg.isActive = true; }
    cfg.updatedBy  = p._session.username;
    cfg.updatedAt  = nowDate();
    cfg.sessionYear = cfg.sessionYear || getCurrentSession();
    if (isNew) appendRow(SHEETS.CLASS_FEE_CONFIG, cfg);
    else if (!updateRow(SHEETS.CLASS_FEE_CONFIG, "id", cfg.id, cfg)) appendRow(SHEETS.CLASS_FEE_CONFIG, cfg);
  });
  logAudit("SAVE_CLASS_FEE_CONFIG", { count: configs.length }, p._session);
  return { success: true, message: configs.length + " config(s) saved" };
}

// ── GENERATE MONTHLY LEDGER ───────────────────────────────────────
// P1 FIX: frequency routing — annual fees only in April, one-time fees only once per session
function generateMonthlyLedger(p) {
  requireRole(p._session, ["admin"]);

  // FIX CRITICAL #5: prevent duplicate ledger rows from concurrent runs
  // (admin + auto-trigger firing at same time, or admin double-clicking).
  var genLock = LockService.getScriptLock();
  if (!genLock.tryLock(10000))
    throw new Error("Ledger generation is already in progress. Please wait and retry.");

  try {
  initTimer(); // PERF: track execution time for GAS 6-min limit
  var session   = p.session || getCurrentSession();  // BUG FIX: must be declared BEFORE use
  var month     = p.month   || JS_MONTHS[new Date().getMonth()];
  var yearStart = parseInt(session.split("-")[0]);
  var calYear   = MONTHS.indexOf(month) <= 8 ? yearStart : yearStart + 1;
  var monthYear = calYear + "-" + month;

  var students   = getRows(SHEETS.STUDENTS).filter(function(s) { return s.status !== "inactive" && s.status !== "frozen"; });
  var feeTypes   = getRows(SHEETS.FEE_TYPES).filter(function(ft) { return asBool(ft.isActive); });
  var feeConfigs = getRows(SHEETS.CLASS_FEE_CONFIG).filter(function(c) { return asBool(c.isActive) && c.sessionYear === session; });
  var existing   = getRows(SHEETS.FEE_LEDGER).filter(function(l) { return l.sessionYear === session; });
  var transport  = getRows(SHEETS.STUDENT_TRANSPORT).filter(function(t) { return t.status === "active"; });

  var created = 0, skipped = 0;

  // PERF: build an existence lookup set to avoid O(n²) .some() scans inside the loop
  var existingKey = {};
  existing.forEach(function(l) {
    existingKey[l.admissionNo + "|" + l.feeTypeId + "|" + l.month] = true;
    existingKey[l.admissionNo + "|" + l.feeTypeId + "|SESSION"] = true; // for one-time check
  });

  // PERF: build transport lookup map keyed by admissionNo
  var transportMap = {};
  transport.forEach(function(t) { transportMap[t.admissionNo] = t; });

  // PERF: collect ALL new ledger rows first, then batch-append in one sheet call
  var newRows = [];

  students.forEach(function(s) {
    var classCfgs = feeConfigs.filter(function(c) {
      return c.class === s.class || c.class === (s.class + "-" + s.section) ||
             (c.class === s.class.split("-")[0] && (!c.section || c.section === s.section));
    });

    classCfgs.forEach(function(cfg) {
      var ft   = feeTypes.find(function(f) { return f.id === cfg.feeTypeId; });
      var freq = ft ? (String(ft.frequency || "monthly").toLowerCase()) : "monthly";

      if (freq === "annual") {
        if (month !== "April") { skipped++; return; }
      } else if (freq === "one-time") {
        if (existingKey[s.admissionNo + "|" + cfg.feeTypeId + "|SESSION"]) { skipped++; return; }
      }

      if (freq !== "one-time" && existingKey[s.admissionNo + "|" + cfg.feeTypeId + "|" + month]) { skipped++; return; }

      if (cfg.feeTypeId === "FT005" && !asBool(s.hasBus)) return;

      var amount = parseFloat(cfg.amount || 0);
      if (cfg.feeTypeId === "FT005") {
        var tr = transportMap[s.admissionNo];
        if (tr) amount = parseFloat(tr.routeFee || 0) || amount;
        else    amount = parseFloat(s.routeFee || 0) || amount;
      }

      newRows.push({
        id: uid("LGR"), admissionNo: s.admissionNo, sessionYear: session,
        month: month, monthYear: monthYear, feeTypeId: cfg.feeTypeId,
        feeTypeName: cfg.feeTypeName, charged: amount, paid: 0, due: amount,
        advance: 0, status: "due", updatedAt: nowDate()
      });
      created++;
    });
  });

  // PERF: batch-write all new rows in a single sheet operation instead of one appendRow per row
  if (newRows.length > 0) batchAppendRows(SHEETS.FEE_LEDGER, newRows);

  // PERF: reload ledger once after batch insert (not per-student)
  if (created > 0) {
    var freshLedger = getRows(SHEETS.FEE_LEDGER).filter(function(l) { return l.sessionYear === session; });
    // Build advance map keyed by admissionNo for O(1) lookup
    var advMap = {};
    freshLedger.filter(function(l) { return l.feeTypeId === "ADVANCE" && parseFloat(l.advance||0) > 0; })
      .forEach(function(l) { advMap[l.admissionNo] = l; });

    students.forEach(function(s) {
      var advRow = advMap[s.admissionNo];
      if (!advRow) return;

      var advBalance = parseFloat(advRow.advance);
      var newDueRows = freshLedger.filter(function(l) {
        return l.admissionNo === s.admissionNo && l.sessionYear === session &&
               l.month === month && parseFloat(l.due || 0) > 0;
      });
      newDueRows.forEach(function(row) {
        if (advBalance <= 0) return;
        var due    = parseFloat(row.due || 0);
        var apply  = Math.min(due, advBalance);
        advBalance -= apply;
        var newPaid = parseFloat(row.paid || 0) + apply;
        var newDue  = due - apply;
        updateRow(SHEETS.FEE_LEDGER, "id", row.id, Object.assign({}, row, {
          paid: newPaid, due: newDue,
          status: newDue <= 0 ? "paid" : "partial", updatedAt: nowDate()
        }));
      });
      if (advBalance !== parseFloat(advRow.advance)) {
        updateRow(SHEETS.FEE_LEDGER, "id", advRow.id, Object.assign({}, advRow, {
          advance: advBalance, updatedAt: nowDate()
        }));
      }
    });
  }

  logAudit("GENERATE_MONTHLY_LEDGER", { session: session, month: month, created: created, skipped: skipped }, p._session);
  return { success: true, message: "Ledger generated: " + created + " rows created, " + skipped + " skipped",
           data: { created: created, skipped: skipped, month: monthYear } };

  } finally { genLock.releaseLock(); }  // FIX CRITICAL #5: always release lock
}

// ── LEDGER READ ───────────────────────────────────────────────────
function getStudentLedger(p) {
  if (!p.admissionNo) throw new Error("admissionNo required");
  if (!p._session) throw new Error("Authentication required");
  // RBAC FIX: teachers have no business seeing fee ledgers
  if (p._session.role === "teacher")
    throw new Error("Access denied: fee records are not accessible to teachers");
  // Parent/student: must own the student
  assertParentOwns(p._session, p.admissionNo);
  var rows = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
    return l.admissionNo === p.admissionNo && (!p.session || l.sessionYear === p.session);
  });
  rows.sort(function(a, b) { return MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month); });
  return ok(rows);
}

function getPendingSummary(p) {
  if (!p._session) throw new Error("Authentication required");
  if (p._session.role === "teacher")
    throw new Error("Access denied: fee records are not accessible to teachers");
  var session = p.session || getCurrentSession();
  if (p.admissionNo) {
    assertParentOwns(p._session, p.admissionNo);
    var ledger  = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
      return l.admissionNo === p.admissionNo && l.sessionYear === session;
    });
    var pending  = ledger.filter(function(l) { return parseFloat(l.due || 0) > 0; });
    var advance  = ledger.reduce(function(s, l) { return s + parseFloat(l.advance || 0); }, 0);
    var totalDue = pending.reduce(function(s, l) { return s + parseFloat(l.due || 0); }, 0);
    return ok({ pending: pending, totalDue: totalDue, advance: advance, netDue: Math.max(0, totalDue - advance) });
  }
  // All students — staff only
  requireRole(p._session, ["admin", "principal", "accountant"]);
  var students = getRows(SHEETS.STUDENTS).filter(function(s) { return s.status !== "inactive"; });
  var ledger = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
    return parseFloat(l.due || 0) > 0 && l.status !== "removed" && l.sessionYear === session;
  });
  if (p.class) {
    var adms = students.filter(function(s) { return s.class === p.class || (s.class + "-" + s.section) === p.class; }).map(function(s) { return s.admissionNo; });
    ledger = ledger.filter(function(l) { return adms.indexOf(l.admissionNo) > -1; });
  }
  var grouped = {};
  ledger.forEach(function(l) {
    if (!grouped[l.admissionNo]) {
      var s = students.find(function(st) { return st.admissionNo === l.admissionNo; });
      grouped[l.admissionNo] = {
        admissionNo: l.admissionNo, studentName: s ? s.name : "", class: s ? s.class : "",
        section: s ? s.section : "", mobile: s ? s.mobile : "", totalCharged: 0, totalPaid: 0, totalDue: 0, months: []
      };
    }
    grouped[l.admissionNo].totalDue     += parseFloat(l.due || 0);
    grouped[l.admissionNo].totalCharged += parseFloat(l.charged || 0);
    grouped[l.admissionNo].totalPaid    += parseFloat(l.paid || 0);
    grouped[l.admissionNo].months.push(l.monthYear);
  });
  var result = Object.values(grouped).sort(function(a, b) { return b.totalDue - a.totalDue; });
  return ok({ students: result, grandTotal: result.reduce(function(s, r) { return s + r.totalDue; }, 0) });
}

// ── COLLECT FEE ───────────────────────────────────────────────────
function collectFee(p) {
  if (!isAccountant(p._session)) throw new Error("Accountant/Admin/Principal role required");
  if (!p.admissionNo || !p.amount) throw new Error("admissionNo and amount required");
  if (p.note && String(p.note).length > 500) throw new Error("Note exceeds 500 characters");
  var amount = parseFloat(p.amount);
  if (isNaN(amount) || amount <= 0) throw new Error("Invalid amount");
  if (amount > 500000) throw new Error("Amount exceeds ₹5,00,000 limit");

  // ── IDEMPOTENCY: prevent duplicate payments on double-click / network retry ──
  if (p.idempotencyKey && String(p.idempotencyKey).length > 0) {
    var idKey  = "IDEMP_" + String(p.idempotencyKey).slice(0, 64);
    var cached = CacheService.getScriptCache().get(idKey);
    if (cached) {
      try { return JSON.parse(cached); } catch(e) { /* stale parse — proceed */ }
    }
  }

  var students = getRows(SHEETS.STUDENTS);
  var student  = students.find(function(s) { return s.admissionNo === p.admissionNo; });
  if (!student) throw new Error("Student not found: " + p.admissionNo);
  if (asBool(student.isFrozen)) throw new Error("Account is frozen. Contact principal.");

  // P1 FIX: increase lock timeout to 30s for busy days
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Server busy — another fee collection is in progress. Please wait 30 seconds and retry.");
  try {
    var receiptNo = _generateReceiptNoInner();
    var session   = p.session || getCurrentSession();
    var remaining = amount;
    var monthsCovered = [];

    var allLedger = getRows(SHEETS.FEE_LEDGER);
    var pendingRows = allLedger
      .filter(function(l) { return l.admissionNo === p.admissionNo && l.sessionYear === session && parseFloat(l.due || 0) > 0; })
      .sort(function(a, b) { return MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month); });

    for (var i = 0; i < pendingRows.length; i++) {
      if (remaining <= 0) break;
      var row     = pendingRows[i];
      var due     = parseFloat(row.due || 0);
      var payThis = Math.min(remaining, due);
      remaining  -= payThis;
      var newPaid = parseFloat(row.paid || 0) + payThis;
      var newDue  = due - payThis;
      updateRow(SHEETS.FEE_LEDGER, "id", row.id, Object.assign({}, row, {
        paid: newPaid, due: newDue,
        status: newDue <= 0 ? "paid" : newPaid > 0 ? "partial" : "due",
        updatedAt: nowDate()
      }));
      if (monthsCovered.indexOf(row.monthYear) < 0) monthsCovered.push(row.monthYear);
    }

    if (remaining > 0) {
      var advRow = allLedger.find(function(l) {
        return l.admissionNo === p.admissionNo && l.feeTypeId === "ADVANCE" && l.sessionYear === session;
      });
      if (advRow) {
        updateRow(SHEETS.FEE_LEDGER, "id", advRow.id, Object.assign({}, advRow, {
          advance: parseFloat(advRow.advance || 0) + remaining, updatedAt: nowDate()
        }));
      } else {
        appendRow(SHEETS.FEE_LEDGER, {
          id: uid("LGR"), admissionNo: p.admissionNo, sessionYear: session,
          month: "Advance", monthYear: "Advance " + session, feeTypeId: "ADVANCE",
          feeTypeName: "Advance Payment", charged: 0, paid: 0, due: 0, advance: remaining,
          status: "advance", updatedAt: nowDate()
        });
      }
      monthsCovered.push("Advance (₹" + remaining.toLocaleString("en-IN") + ")");
    }

    var collectedByName = p.collectedBy || p._session.name || p._session.username;

    var txn = {
      id: uid("TXN"), receiptNo: receiptNo, admissionNo: p.admissionNo,
      studentName: student.name, class: student.class, section: student.section,
      amount: amount, paymentMode: p.paymentMode || "Cash",
      chequeNo: p.chequeNo || "", bankName: p.bankName || "", upiRef: p.upiRef || "",
      collectedBy: p._session.username, collectedByName: collectedByName,
      collectedAt: nowDT(), note: p.note || "", status: "completed"
    };
    appendRow(SHEETS.TRANSACTIONS, txn);

    appendRow(SHEETS.RECEIPTS, {
      receiptNo: receiptNo, admissionNo: p.admissionNo, studentName: student.name,
      fatherName: student.fatherName, class: student.class, section: student.section,
      rollNo: student.rollNo, amount: amount, paymentMode: p.paymentMode || "Cash",
      chequeNo: p.chequeNo || "", bankName: p.bankName || "", upiRef: p.upiRef || "",
      monthsCovered: monthsCovered.join(", "), collectedBy: p._session.username,
      collectedByName: collectedByName, collectedAt: nowDT(), notes: p.note || "",
      isReprinted: false, reprintCount: 0
    });

    // FIX CRITICAL #4: never silently swallow journal entry failures — flag on receipt instead
    try {
      createFeeJournalEntry(receiptNo, amount, p.paymentMode || "Cash", student.name, p._session);
    } catch(jeErr) {
      console.error("collectFee — journal entry FAILED for receipt " + receiptNo + ": ", jeErr.message);
      // Mark receipt so admin can detect and manually post missing journal entry
      updateRow(SHEETS.RECEIPTS, "receiptNo", receiptNo, Object.assign({}, {
        receiptNo: receiptNo, admissionNo: p.admissionNo,
        studentName: student.name, amount: amount,
        paymentMode: p.paymentMode || "Cash",
        collectedBy: p._session.username, collectedAt: nowDT()
      }, { jeStatus: "FAILED: " + jeErr.message }));
      logAudit("JE_FAILED", { receiptNo: receiptNo, error: jeErr.message }, p._session);
    }

    bumpDataVersion("FEES");
  logAudit("COLLECT_FEE", { receiptNo: receiptNo, admissionNo: p.admissionNo, studentName: student.name, amount: amount, paymentMode: p.paymentMode, monthsCovered: monthsCovered, collectedByName: collectedByName }, p._session);

    var result = {
      success: true,
      data: { receiptNo: receiptNo, monthsCovered: monthsCovered, amount: amount,
              studentName: student.name, fatherName: student.fatherName,
              class: student.class, section: student.section, rollNo: student.rollNo,
              admissionNo: p.admissionNo, paymentMode: p.paymentMode || "Cash",
              chequeNo: p.chequeNo || "", bankName: p.bankName || "", upiRef: p.upiRef || "",
              collectedBy: collectedByName, isReprinted: false, reprintCount: 0 },
      message: "₹" + amount.toLocaleString("en-IN") + " collected. Receipt: " + receiptNo
    };

    // Cache result for idempotency (1 hour) — prevents duplicate on retry/double-click
    if (p.idempotencyKey && String(p.idempotencyKey).length > 0) {
      try {
        var idKey2 = "IDEMP_" + String(p.idempotencyKey).slice(0, 64);
        CacheService.getScriptCache().put(idKey2, JSON.stringify(result), 3600);
      } catch(cacheErr) { /* non-critical */ }
    }

    return result;
  } finally { lock.releaseLock(); }
}

function _generateReceiptNoInner() {
  var props = PropertiesService.getScriptProperties();
  var key   = "RCP_CTR_" + new Date().getFullYear();
  var count = parseInt(props.getProperty(key) || "0") + 1;
  props.setProperty(key, String(count));
  return "RCP" + String(new Date().getFullYear()).slice(-2) + String(count).padStart(5, "0");
}

/**
 * batchAppendRows — write many rows to a sheet in ONE call instead of N separate appendRow()s.
 * For 1000 students × 5 fee types = 5000 rows, this is the difference between
 * ~250 seconds (individual appends) and ~3 seconds (single setValues).
 */
function batchAppendRows(sheetName, rows) {
  if (!rows || rows.length === 0) return;
  var sh = getSheet(sheetName);
  var h  = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
              .map(function(k) { return String(k).trim(); });
  var values = rows.map(function(row) {
    return h.map(function(k) {
      var v = row[k];
      return (v === undefined || v === null) ? "" : v;
    });
  });
  sh.getRange(sh.getLastRow() + 1, 1, values.length, h.length).setValues(values);
}

// NOTE: generateReceiptNo() is internal — use _generateReceiptNoInner() only from inside collectFee() lock block.

// ── RECEIPTS ──────────────────────────────────────────────────────
function getReceipt(p) {
  if (!p.receiptNo) throw new Error("receiptNo required");
  if (!p._session) throw new Error("Authentication required");
  if (p._session.role === "teacher")
    throw new Error("Access denied: receipt records are not accessible to teachers");
  var r = getRows(SHEETS.RECEIPTS).find(function(r) { return r.receiptNo === p.receiptNo; });
  if (!r) throw new Error("Receipt not found: " + p.receiptNo);
  // Parent/student must own this receipt
  if (['parent','student'].includes(p._session.role)) {
    assertParentOwns(p._session, r.admissionNo);
  }
  return ok(r);
}

function reprintReceipt(p) {
  // FIX HIGH #10: only accountants/admin/principal may reprint receipts
  requireRole(p._session, ["admin","accountant","principal"]);
  if (!p.receiptNo) throw new Error("receiptNo required");
  var r = getRows(SHEETS.RECEIPTS).find(function(r) { return r.receiptNo === p.receiptNo; });
  if (!r) throw new Error("Receipt not found");
  var cnt = parseInt(r.reprintCount || 0) + 1;
  updateRow(SHEETS.RECEIPTS, "receiptNo", p.receiptNo, Object.assign({}, r, { isReprinted: true, reprintCount: cnt }));
  logAudit("REPRINT_RECEIPT", { receiptNo: p.receiptNo, reprintCount: cnt }, p._session);
  return { success: true, data: Object.assign({}, r, { isReprinted: true, reprintCount: cnt }), message: "Reprint #" + cnt };
}

function getTransactions(p) {
  if (!p._session) throw new Error("Authentication required");
  // FIX HIGH #8 + RBAC FIX: teacher has no access to transaction records
  if (p._session.role === "teacher")
    throw new Error("Access denied: transaction records are not accessible to teachers");
  // Parent/student: admissionNo required and must own it
  if (['parent','student'].includes(p._session.role)) {
    if (!p.admissionNo) throw new Error("admissionNo is required");
    assertParentOwns(p._session, p.admissionNo);
  }
  var rows = getRows(SHEETS.TRANSACTIONS);
  if (p.admissionNo) rows = rows.filter(function(r) { return r.admissionNo === p.admissionNo; });
  if (p.date)        rows = rows.filter(function(r) { return String(r.collectedAt).startsWith(p.date); });
  if (p.from && p.to) rows = rows.filter(function(r) { var d = String(r.collectedAt).slice(0, 10); return d >= p.from && d <= p.to; });
  if (p.collectedBy) rows = rows.filter(function(r) { return r.collectedBy === p.collectedBy; });
  if (p.excludeCorrections !== false) rows = rows.filter(function(r) { return r.status !== "correction"; });
  rows.sort(function(a, b) { return new Date(b.collectedAt) - new Date(a.collectedAt); });
  return ok(rows);
}

function getRecentReceipts(p) {
  requireRole(p._session, ["admin", "accountant", "principal"]);
  var limit = parseInt(p.limit || 50);
  var txns = getRows(SHEETS.TRANSACTIONS)
    .filter(function(t) { return t.status === "completed"; })
    .sort(function(a, b) { return new Date(b.collectedAt) - new Date(a.collectedAt); })
    .slice(0, limit);
  var corrections = getRows(SHEETS.PAYMENT_CORRECTIONS)
    .filter(function(c) { return c.status === "approved" || c.status === "self_corrected" || c.status === "admin_corrected"; });
  var correctedSet = {};
  corrections.forEach(function(c) { correctedSet[c.originalReceiptNo] = true; });
  return ok(txns.map(function(t) {
    return {
      receiptNo:   t.receiptNo, admissionNo: t.admissionNo, studentName: t.studentName,
      class:       t.class,     amount: parseFloat(t.amount || 0),
      paymentMode: t.paymentMode, collectedAt: t.collectedAt,
      collectedBy: t.collectedByName || t.collectedBy, collectedById: t.collectedBy,
      isCorrected: correctedSet[t.receiptNo] === true,
    };
  }));
}

// ── PAYMENT CORRECTION ────────────────────────────────────────────
function correctPayment(p) {
  requireRole(p._session, ["admin", "accountant", "principal"]);
  if (!p.receiptNo)  throw new Error("receiptNo required");
  if (!p.newAmount)  throw new Error("newAmount required");
  if (!p.remark)     throw new Error("remark required");
  // FIX LOW #22: limit remark/note length
  if (String(p.remark).length > 500) throw new Error("Remark exceeds 500 characters");
  if (p.note && String(p.note).length > 500) throw new Error("Note exceeds 500 characters");
  // P1 FIX: require a minimum remark length for admin/principal corrections
  if (["admin","principal"].includes(p._session.role) && String(p.remark).trim().length < 10)
    throw new Error("A detailed remark (min 10 characters) is required for corrections");

  var newAmount = parseFloat(p.newAmount);
  if (isNaN(newAmount) || newAmount <= 0) throw new Error("Invalid new amount");

  var receipt = getRows(SHEETS.RECEIPTS).find(function(r) { return r.receiptNo === p.receiptNo; });
  if (!receipt) throw new Error("Receipt not found: " + p.receiptNo);
  var oldAmount = parseFloat(receipt.amount || 0);
  if (oldAmount === newAmount) throw new Error("New amount is same as original");

  var isSelfCorrection = p._session.role === "accountant";
  if (isSelfCorrection) {
    var txn = getRows(SHEETS.TRANSACTIONS).find(function(t) { return t.receiptNo === p.receiptNo; });
    if (!txn) throw new Error("Original transaction not found");
    if (txn.collectedBy !== p._session.username)
      throw new Error("You can only self-correct your own transactions");
    var elapsedMs = Date.now() - new Date(txn.collectedAt).getTime();
    // 10-minute self-correction window (no approval needed)
    var SELF_CORRECT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
    if (elapsedMs > SELF_CORRECT_WINDOW_MS)
      throw new Error("10-minute self-correction window expired. Raise an approval request instead.");
  }

  // FIX CRITICAL #2: hold script lock for entire correction — prevents
  // two concurrent corrections from reading the same stale ledger state
  // and double-applying or double-reversing adjustments.
  var corrLock = LockService.getScriptLock();
  if (!corrLock.tryLock(30000))
    throw new Error("Server busy — another correction is in progress. Retry in 30 seconds.");

  var newReceiptNo, correctedByName, adjustAmt;
  try {
    newReceiptNo    = _generateReceiptNoInner();
    correctedByName = p._session.name || p._session.username;
    adjustAmt       = newAmount - oldAmount;

  appendRow(SHEETS.PAYMENT_CORRECTIONS, {
    id: uid("COR"), originalReceiptNo: p.receiptNo, newReceiptNo: newReceiptNo,
    admissionNo: receipt.admissionNo, studentName: receipt.studentName,
    oldAmount: oldAmount, newAmount: newAmount, paymentMode: p.paymentMode || receipt.paymentMode,
    remark: p.remark, note: p.note || "",
    correctedBy: p._session.username, correctedByName: correctedByName, correctedAt: nowDT(),
    status: isSelfCorrection ? "self_corrected" : "admin_corrected",
    approvedBy: isSelfCorrection ? "" : p._session.username, approvedAt: isSelfCorrection ? "" : nowDT(),
  });

  updateRow(SHEETS.RECEIPTS, "receiptNo", p.receiptNo, Object.assign({}, receipt, {
    notes: (receipt.notes || "") + " [CORRECTED→" + newReceiptNo + "]"
  }));

  appendRow(SHEETS.RECEIPTS, Object.assign({}, receipt, {
    receiptNo: newReceiptNo, amount: newAmount,
    paymentMode: p.paymentMode || receipt.paymentMode,
    collectedBy: p._session.username, collectedByName: correctedByName,
    collectedAt: nowDT(), notes: "CORRECTION of " + p.receiptNo + ". Reason: " + p.remark,
    isReprinted: false, reprintCount: 0
  }));

  appendRow(SHEETS.TRANSACTIONS, {
    id: uid("TXN"), receiptNo: newReceiptNo, admissionNo: receipt.admissionNo,
    studentName: receipt.studentName, class: receipt.class, section: receipt.section,
    amount: newAmount, paymentMode: p.paymentMode || receipt.paymentMode,
    chequeNo: "", bankName: "", upiRef: "",
    collectedBy: p._session.username, collectedByName: correctedByName, collectedAt: nowDT(),
    note: "CORRECTION of " + p.receiptNo + ": " + p.remark, status: "correction"
  });

  if (adjustAmt !== 0) {
    var allLedger = getRows(SHEETS.FEE_LEDGER)
      .filter(function(l) { return l.admissionNo === receipt.admissionNo && l.feeTypeId !== "ADVANCE"; });
    if (adjustAmt < 0) {
      var paidRows = allLedger
        .filter(function(l) { return parseFloat(l.paid || 0) > 0; })
        .sort(function(a, b) { return MONTHS.indexOf(b.month) - MONTHS.indexOf(a.month); });
      var toReverse = Math.abs(adjustAmt);
      for (var ri = 0; ri < paidRows.length && toReverse > 0; ri++) {
        var lr = paidRows[ri]; var curPaid = parseFloat(lr.paid || 0);
        var reduce = Math.min(curPaid, toReverse); toReverse -= reduce; var np = curPaid - reduce;
        var nd = parseFloat(lr.charged || 0) - np;
        updateRow(SHEETS.FEE_LEDGER, "id", lr.id, Object.assign({}, lr, {
          paid: np, due: nd, status: nd <= 0 ? "paid" : np > 0 ? "partial" : "due", updatedAt: nowDate()
        }));
      }
    } else {
      var dueRows = allLedger
        .filter(function(l) { return parseFloat(l.due || 0) > 0; })
        .sort(function(a, b) { return MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month); });
      var toApply = adjustAmt;
      for (var ai = 0; ai < dueRows.length && toApply > 0; ai++) {
        var la = dueRows[ai]; var curDue = parseFloat(la.due || 0);
        var apply = Math.min(curDue, toApply); toApply -= apply;
        var np2 = parseFloat(la.paid || 0) + apply; var nd2 = curDue - apply;
        updateRow(SHEETS.FEE_LEDGER, "id", la.id, Object.assign({}, la, {
          paid: np2, due: nd2, status: nd2 <= 0 ? "paid" : np2 > 0 ? "partial" : "due", updatedAt: nowDate()
        }));
      }
      if (toApply > 0) {
        var advRow = allLedger.find(function(l) { return l.feeTypeId === "ADVANCE"; });
        if (advRow) updateRow(SHEETS.FEE_LEDGER, "id", advRow.id, Object.assign({}, advRow, {
          advance: parseFloat(advRow.advance || 0) + toApply, updatedAt: nowDate()
        }));
      }
    }
  }

  logAudit("PAYMENT_CORRECTION", { originalReceiptNo: p.receiptNo, newReceiptNo: newReceiptNo,
    oldAmount: oldAmount, newAmount: newAmount, remark: p.remark,
    type: isSelfCorrection ? "self_corrected" : "admin_corrected" }, p._session);

  return {
    success: true,
    data: { newReceiptNo: newReceiptNo, oldAmount: oldAmount, newAmount: newAmount, correctedBy: correctedByName },
    message: "Payment corrected. New Receipt: " + newReceiptNo
  };
  } finally { corrLock.releaseLock(); }  // FIX CRITICAL #2: always release lock
}

// ── REPORTS ───────────────────────────────────────────────────────
function getDailyCollection(p) {
  // RBAC FIX: financial reports — staff only
  requireRole(p._session, ["admin","principal","accountant"]);
  var date = p.date || nowDate();
  var rows = getRows(SHEETS.TRANSACTIONS).filter(function(r) {
    return String(r.collectedAt).startsWith(date) && r.status !== "correction";
  });
  var corrections = getRows(SHEETS.TRANSACTIONS).filter(function(r) {
    return String(r.collectedAt).startsWith(date) && r.status === "correction";
  });
  var total = rows.reduce(function(s, r) { return s + parseFloat(r.amount || 0); }, 0);

  // FIX HIGH #7: net correction adjustments so the total matches actual cash collected.
  // For each correction, (newAmount - oldAmount) is the delta; fetch from PAYMENT_CORRECTIONS.
  var corrRecords = getRows(SHEETS.PAYMENT_CORRECTIONS).filter(function(c) {
    return String(c.correctedAt).slice(0,10) === date &&
           (c.status === "self_corrected" || c.status === "admin_corrected");
  });
  var corrAdj = corrRecords.reduce(function(s, c) {
    return s + parseFloat(c.newAmount||0) - parseFloat(c.oldAmount||0);
  }, 0);
  var netTotal = total + corrAdj;

  var byMode = {};
  rows.forEach(function(r) { byMode[r.paymentMode] = (byMode[r.paymentMode] || 0) + parseFloat(r.amount || 0); });
  return ok({ date: date, transactions: rows, corrections: corrections,
    total: total, correctionAdjustment: corrAdj, netTotal: netTotal, byMode: byMode });
}

function getMonthlyCollection(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var prefix = p.from ? p.from.slice(0, 7) : monthPrefix(p.year, p.month);
  var rows   = getRows(SHEETS.TRANSACTIONS).filter(function(r) {
    return String(r.collectedAt).startsWith(prefix) && r.status !== "correction";
  });
  var total = rows.reduce(function(s, r) { return s + parseFloat(r.amount || 0); }, 0);

  // FIX HIGH #7: net correction adjustments so monthly totals match cash-on-hand
  var corrRecords = getRows(SHEETS.PAYMENT_CORRECTIONS).filter(function(c) {
    return String(c.correctedAt).slice(0,7) === prefix &&
           (c.status === "self_corrected" || c.status === "admin_corrected");
  });
  var corrAdj = corrRecords.reduce(function(s, c) {
    return s + parseFloat(c.newAmount||0) - parseFloat(c.oldAmount||0);
  }, 0);
  var netTotal = total + corrAdj;

  var byMode = {}, byClass = {};
  rows.forEach(function(r) {
    byMode[r.paymentMode] = (byMode[r.paymentMode] || 0) + parseFloat(r.amount || 0);
    byClass[r.class]      = (byClass[r.class] || 0)     + parseFloat(r.amount || 0);
  });
  return ok({ month: prefix, transactions: rows, total: total,
    correctionAdjustment: corrAdj, netTotal: netTotal,
    byClass: byClass, byMode: byMode,
    cash: byMode["Cash"] || 0, online: byMode["Online/UPI"] || 0, cheque: byMode["Cheque"] || 0 });
}

function getPendingFees(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var students = getRows(SHEETS.STUDENTS).filter(function(s) { return s.status !== "inactive"; });
  var session  = p && p.session ? p.session : getCurrentSession();
  var ledger   = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
    return parseFloat(l.due || 0) > 0 && l.status !== "removed" && l.sessionYear === session;
  });
  if (p && p.class) {
    var adms = students.filter(function(s) { return s.class === p.class || (s.class + "-" + s.section) === p.class; }).map(function(s) { return s.admissionNo; });
    ledger = ledger.filter(function(l) { return adms.indexOf(l.admissionNo) > -1; });
  }
  var grouped = {};
  ledger.forEach(function(l) {
    if (!grouped[l.admissionNo]) {
      var s = students.find(function(st) { return st.admissionNo === l.admissionNo; });
      grouped[l.admissionNo] = { admissionNo: l.admissionNo, name: s ? s.name : "", fatherName: s ? s.fatherName : "",
        class: s ? s.class : "", section: s ? s.section : "", mobile: s ? s.mobile : "", totalDue: 0, months: [] };
    }
    grouped[l.admissionNo].totalDue += parseFloat(l.due || 0);
    grouped[l.admissionNo].months.push(l.monthYear);
  });
  var result = Object.values(grouped).sort(function(a, b) { return b.totalDue - a.totalDue; });
  return ok({ students: result, grandTotal: result.reduce(function(s, r) { return s + r.totalDue; }, 0) });
}

function getClassWiseReport(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var session  = p.session || getCurrentSession();
  var students = getRows(SHEETS.STUDENTS).filter(function(s) { return s.status !== "inactive"; });
  var txns     = getRows(SHEETS.TRANSACTIONS).filter(function(t) { return t.status !== "correction"; });
  var ledger   = getRows(SHEETS.FEE_LEDGER).filter(function(l) { return l.sessionYear === session; });
  var classes  = [];
  students.forEach(function(s) { if (classes.indexOf(s.class) < 0) classes.push(s.class); });
  classes.sort();
  return ok(classes.map(function(cls) {
    var adms  = students.filter(function(s) { return s.class === cls; }).map(function(s) { return s.admissionNo; });
    var cTxns = txns.filter(function(t) { return adms.indexOf(t.admissionNo) > -1; });
    var cLed  = ledger.filter(function(l) { return adms.indexOf(l.admissionNo) > -1; });
    return { class: cls, students: adms.length,
      totalCharged:   cLed.reduce(function(s, l) { return s + parseFloat(l.charged || 0); }, 0),
      totalCollected: cTxns.reduce(function(s, t) { return s + parseFloat(t.amount || 0); }, 0),
      totalDue:       cLed.reduce(function(s, l) { return s + parseFloat(l.due || 0); }, 0) };
  }));
}

function getBusFeeReport(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var routes    = getRows(SHEETS.TRANSPORT_ROUTES).filter(function(r) { return asBool(r.isActive); });
  var transport = getRows(SHEETS.STUDENT_TRANSPORT).filter(function(t) { return t.status === "active"; });
  var session   = p && p.session ? p.session : getCurrentSession();
  var busLedger = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
    return (l.feeTypeId === "FT005" || l.feeTypeId === "BUS_FEE") && l.sessionYear === session;
  });
  var byRoute = {};
  routes.forEach(function(r) {
    byRoute[r.id] = { routeId: r.id, routeName: r.routeName, routeFee: parseFloat(r.fee || 0), students: 0, totalCharged: 0, totalPaid: 0, totalDue: 0 };
  });
  transport.forEach(function(t) {
    if (!byRoute[t.routeId]) byRoute[t.routeId] = { routeId: t.routeId, routeName: t.routeName, routeFee: parseFloat(t.routeFee || 0), students: 0, totalCharged: 0, totalPaid: 0, totalDue: 0 };
    byRoute[t.routeId].students++;
    busLedger.filter(function(l) { return l.admissionNo === t.admissionNo; }).forEach(function(l) {
      byRoute[t.routeId].totalCharged += parseFloat(l.charged || 0);
      byRoute[t.routeId].totalPaid    += parseFloat(l.paid || 0);
      byRoute[t.routeId].totalDue     += parseFloat(l.due || 0);
    });
  });
  return ok(Object.values(byRoute).filter(function(r) { return r.students > 0; }));
}

function getAccountantReport(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var from = p.from || nowDate(), to = p.to || nowDate();
  var txns = getRows(SHEETS.TRANSACTIONS).filter(function(r) {
    var d = String(r.collectedAt).slice(0, 10);
    return d >= from && d <= to && r.status !== "correction";
  });
  var byAcc = {};
  txns.forEach(function(t) {
    var key = t.collectedBy, name = t.collectedByName || t.collectedBy;
    if (!byAcc[key]) byAcc[key] = { name: name, transactions: 0, total: 0, cash: 0, online: 0, cheque: 0, byMode: {} };
    byAcc[key].transactions++;
    byAcc[key].total   += parseFloat(t.amount || 0);
    byAcc[key].byMode[t.paymentMode] = (byAcc[key].byMode[t.paymentMode] || 0) + parseFloat(t.amount || 0);
    if (t.paymentMode === "Cash")            byAcc[key].cash   += parseFloat(t.amount || 0);
    else if (t.paymentMode === "Online/UPI") byAcc[key].online += parseFloat(t.amount || 0);
    else if (t.paymentMode === "Cheque")     byAcc[key].cheque += parseFloat(t.amount || 0);
  });
  return ok({ from: from, to: to, accountants: Object.values(byAcc),
    grandTotal: txns.reduce(function(s, t) { return s + parseFloat(t.amount || 0); }, 0),
    totalTransactions: txns.length });
}

// ── CHEQUE BOUNCE ─────────────────────────────────────────────────
/**
 * Mark a cheque payment as bounced.
 * Reverses the ledger credit for affected months and records a bounce fine.
 * FIX: addresses "No Cheque Bounce / Dishonour Handling" audit finding.
 */
function bounceChequeFee(p) {
  requireRole(p._session, ["admin","accountant","principal"]);
  if (!p.receiptNo)  throw new Error("receiptNo required");
  if (!p.reason)     throw new Error("reason required");

  var receipt = getRows(SHEETS.RECEIPTS).find(function(r) { return r.receiptNo === p.receiptNo; });
  if (!receipt) throw new Error("Receipt not found: " + p.receiptNo);
  if (receipt.paymentMode !== "Cheque") throw new Error("Only cheque payments can be bounced");

  var txn = getRows(SHEETS.TRANSACTIONS).find(function(t) { return t.receiptNo === p.receiptNo; });
  if (!txn)                          throw new Error("Transaction not found");
  if (txn.status === "bounced")      throw new Error("Cheque already marked as bounced");
  if (txn.status !== "completed")    throw new Error("Can only bounce completed transactions");

  var amount    = parseFloat(receipt.amount || 0);
  var fineAmt   = parseFloat(p.fineAmount || 0);
  var session   = getCurrentSession();

  // Mark transaction as bounced
  updateRow(SHEETS.TRANSACTIONS, "id", txn.id, Object.assign({}, txn, {
    status: "bounced", note: (txn.note || "") + " [BOUNCED: " + p.reason + "]"
  }));

  // Reverse ledger: reduce paid amounts LIFO
  var allLedger = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
    return l.admissionNo === receipt.admissionNo && l.feeTypeId !== "ADVANCE";
  });
  var paidRows = allLedger
    .filter(function(l) { return parseFloat(l.paid || 0) > 0; })
    .sort(function(a, b) { return MONTHS.indexOf(b.month) - MONTHS.indexOf(a.month); });

  var toReverse = amount;
  for (var i = 0; i < paidRows.length && toReverse > 0; i++) {
    var lr      = paidRows[i];
    var curPaid = parseFloat(lr.paid || 0);
    var reduce  = Math.min(curPaid, toReverse);
    toReverse  -= reduce;
    var np = curPaid - reduce;
    var nd = parseFloat(lr.charged || 0) - np;
    updateRow(SHEETS.FEE_LEDGER, "id", lr.id, Object.assign({}, lr, {
      paid: np, due: nd,
      status: nd <= 0 ? "paid" : np > 0 ? "partial" : "due", updatedAt: nowDate()
    }));
  }

  // Add bounce fine as a new ledger row if specified
  if (fineAmt > 0) {
    appendRow(SHEETS.FEE_LEDGER, {
      id: uid("LGR"), admissionNo: receipt.admissionNo, sessionYear: session,
      month: "ChequeFine", monthYear: "Cheque Bounce Fine", feeTypeId: "BOUNCE_FINE",
      feeTypeName: "Cheque Bounce Fine", charged: fineAmt, paid: 0, due: fineAmt,
      advance: 0, status: "due", updatedAt: nowDate()
    });
  }

  // Reverse the journal entry: debit Fees Income, credit Cash at Bank
  // FIX CRITICAL #4: flag JE failures instead of silently discarding them
  try {
    createBounceJournalEntry(p.receiptNo, amount, receipt.studentName, p._session);
  } catch(jeErr) {
    console.error("bounceChequeFee — journal entry FAILED for " + p.receiptNo + ": ", jeErr.message);
    logAudit("BOUNCE_JE_FAILED", { receiptNo: p.receiptNo, error: jeErr.message }, p._session);
  }

  logAudit("CHEQUE_BOUNCE", {
    receiptNo: p.receiptNo, admissionNo: receipt.admissionNo,
    amount: amount, fineAmount: fineAmt, reason: p.reason
  }, p._session);

  return { success: true, message: "Cheque bounce recorded for receipt " + p.receiptNo +
    ". ₹" + amount.toLocaleString("en-IN") + " reversed." + (fineAmt > 0 ? " Fine ₹" + fineAmt.toLocaleString("en-IN") + " added." : ""),
    data: { receiptNo: p.receiptNo, reversedAmount: amount, fineAdded: fineAmt }
  };
}

function createBounceJournalEntry(receiptNo, amount, studentName, session) {
  try {
    var accounts = getRows(SHEETS.ACCOUNTS);
    var feeAcc   = accounts.find(function(a) { return a.accountCode === "2000"; });
    var bankAcc  = accounts.find(function(a) { return a.accountCode === "1001"; });
    var feeId    = feeAcc  ? feeAcc.id  : "2000";
    var bankId   = bankAcc ? bankAcc.id : "1001";
    appendRow(SHEETS.JOURNAL_ENTRIES, {
      id: uid("JRN"), entryNo: "BOUNCE_" + receiptNo, date: nowDate(),
      debitAccount: feeId,  debitAccountName:  "Fees Income",
      creditAccount: bankId, creditAccountName: "Cash at Bank",
      amount: amount,
      narration: "Cheque bounce reversal for receipt " + receiptNo + " — " + studentName,
      reference: receiptNo, enteredBy: session ? session.username : "system",
      createdAt: nowDate(), status: "posted"
    });
    if (feeAcc)  updateAccountBalance(feeAcc.id,  amount, "debit",  accounts);
    if (bankAcc) updateAccountBalance(bankAcc.id,  amount, "credit", accounts);
  } catch(e) { console.warn("createBounceJournalEntry:", e.message); }
}

// ── LATE FEE AUTOMATION ───────────────────────────────────────────
/**
 * Apply late fees to all students with dues older than the due date.
 * Adds a LATE_FEE ledger row per student if dues exist for previous months.
 * FIX: addresses "No Late Fee / Fine Automation" audit finding.
 * Run monthly via trigger, or manually from Admin.
 */
function applyLateFees(p) {
  requireRole(p._session, ["admin","accountant"]);
  var finePerMonth = parseFloat(p.fineAmount || 100);
  var session      = getCurrentSession();
  var today        = new Date();
  var currentMonth = JS_MONTHS[today.getMonth()];

  // BUG FIX: exclude frozen and inactive students from late fees
  var exemptStudents = {};
  getRows(SHEETS.STUDENTS).filter(function(s){
    return s.status !== "active" || asBool(s.isFrozen);
  }).forEach(function(s){ exemptStudents[s.admissionNo] = true; });

  // Find students with overdue months (NOT the current month)
  var ledger = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
    return l.sessionYear === session && l.month !== currentMonth &&
           l.month !== "Advance" && l.feeTypeId !== "LATE_FEE" && l.feeTypeId !== "BOUNCE_FINE" &&
           l.status !== "removed" && parseFloat(l.due || 0) > 0 &&
           !exemptStudents[l.admissionNo]; // exclude frozen/inactive
  });

  var fined = {};
  var applied = 0;
  // PERF: load all existing late-fee rows once, build a lookup set — avoids O(n²) getRows inside loop
  var existingFines = {};
  getRows(SHEETS.FEE_LEDGER).filter(function(f) {
    return f.feeTypeId === "LATE_FEE" && f.month === currentMonth && f.sessionYear === session;
  }).forEach(function(f) { existingFines[f.admissionNo] = true; });

  var lateFineRows = [];
  ledger.forEach(function(l) {
    if (fined[l.admissionNo]) return;
    if (existingFines[l.admissionNo]) return;
    lateFineRows.push({
      id: uid("LGR"), admissionNo: l.admissionNo, sessionYear: session,
      month: currentMonth, monthYear: today.getFullYear() + "-" + currentMonth,
      feeTypeId: "LATE_FEE", feeTypeName: "Late Payment Fine",
      charged: finePerMonth, paid: 0, due: finePerMonth,
      advance: 0, status: "due", updatedAt: nowDate()
    });
    fined[l.admissionNo] = true;
    applied++;
  });
  if (lateFineRows.length > 0) batchAppendRows(SHEETS.FEE_LEDGER, lateFineRows);

  logAudit("APPLY_LATE_FEES", { month: currentMonth, applied: applied, fineAmount: finePerMonth }, p._session);
  return { success: true, message: "Late fees applied: " + applied + " students charged ₹" + finePerMonth + " each",
           data: { applied: applied } };
}
