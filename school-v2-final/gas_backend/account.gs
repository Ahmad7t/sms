// ================================================================
//  SCHOOL ERP v5.0 — account.gs  (FIXED v2 — Audit Report Fixes Applied)
//  Chart of Accounts · Journal Entries · Financial Reports
//  FIX P1: Journal entries immutable once posted (no silent edits)
//  FIX P1: Validate journal entry amounts > 0
// ================================================================

// ── CHART OF ACCOUNTS ─────────────────────────────────────────────
function getAccounts(p) {
  requireRole(p._session, ["admin", "principal", "accountant"]);
  return ok(getRows(SHEETS.ACCOUNTS).filter(function(a) { return asBool(a.isActive); }));
}

function saveAccount(p) {
  requireRole(p._session, ["admin"]);
  var isNew = !p.id;
  if (isNew) {
    if (!p.accountName || !p.accountType) throw new Error("accountName and accountType required");
    // P1 FIX: validate amount
    if (p.openingBalance && parseFloat(p.openingBalance) < 0) throw new Error("Opening balance cannot be negative");
    if (p.accountCode && getRows(SHEETS.ACCOUNTS).some(function(a) { return a.accountCode === p.accountCode; }))
      throw new Error("Account code already exists: " + p.accountCode);
    p.id             = uid("ACC");
    p.createdAt      = nowDate();
    p.isActive       = true;
    p.currentBalance = parseFloat(p.openingBalance || 0);
  }
  p.updatedAt = nowDate();
  if (isNew) appendRow(SHEETS.ACCOUNTS, p);
  else if (!updateRow(SHEETS.ACCOUNTS, "id", p.id, p)) appendRow(SHEETS.ACCOUNTS, p);
  logAudit(isNew ? "CREATE_ACCOUNT" : "UPDATE_ACCOUNT", { accountName: p.accountName }, p._session);
  return { success: true, message: "Account saved", data: { id: p.id } };
}

// ── JOURNAL ENTRIES ───────────────────────────────────────────────
function getJournalEntries(p) {
  requireRole(p._session, ["admin", "principal", "accountant"]);
  var rows = getRows(SHEETS.JOURNAL_ENTRIES);
  if (p.from)      rows = rows.filter(function(r) { return String(r.date) >= p.from; });
  if (p.to)        rows = rows.filter(function(r) { return String(r.date) <= p.to; });
  if (p.reference) rows = rows.filter(function(r) { return r.reference === p.reference; });
  rows.sort(function(a, b) { return new Date(b.date) - new Date(a.date); });
  return ok(rows);
}

function saveJournalEntry(p) {
  requireRole(p._session, ["admin", "accountant"]);
  if (!p.debitAccount || !p.creditAccount || !p.amount)
    throw new Error("debitAccount, creditAccount and amount required");
  var amount = parseFloat(p.amount);
  // P1 FIX: validate amount
  if (isNaN(amount) || amount <= 0) throw new Error("Journal entry amount must be a positive number");

  var isNew = !p.id;
  if (isNew) {
    p.id        = uid("JRN");
    p.entryNo   = "JNL" + Date.now();
    p.enteredBy = p._session.username;
    p.createdAt = nowDate();
    p.status    = "posted";
    if (!p.date) p.date = nowDate();
  } else {
    // P1 FIX: posted journal entries are IMMUTABLE — reject edits
    var existingEntry = getRows(SHEETS.JOURNAL_ENTRIES).find(function(e) { return e.id === p.id; });
    if (existingEntry && String(existingEntry.status) === "posted") {
      throw new Error("Posted journal entries cannot be edited. To correct, create a reversal entry (debit/credit reversed with same amounts).");
    }
    if (existingEntry && !p.entryNo) p.entryNo = existingEntry.entryNo;
  }

  if (isNew) appendRow(SHEETS.JOURNAL_ENTRIES, p);
  else if (!updateRow(SHEETS.JOURNAL_ENTRIES, "id", p.id, p)) appendRow(SHEETS.JOURNAL_ENTRIES, p);

  try {
    var cachedAccs = getRows(SHEETS.ACCOUNTS);
    updateAccountBalance(p.debitAccount,  amount, "debit",  cachedAccs);
    updateAccountBalance(p.creditAccount, amount, "credit", cachedAccs);
  } catch(e) { console.warn("Balance update failed:", e.message); }

  logAudit("SAVE_JOURNAL_ENTRY", { entryNo: p.entryNo, amount: amount, narration: p.narration }, p._session);
  return { success: true, message: "Journal entry saved", data: { id: p.id, entryNo: p.entryNo } };
}

function updateAccountBalance(accountIdOrCode, amount, side, cachedAccounts) {
  var accounts = cachedAccounts || getRows(SHEETS.ACCOUNTS);
  var acc = accounts.find(function(a) { return a.id === accountIdOrCode || a.accountCode === accountIdOrCode; });
  if (!acc) { console.warn("updateAccountBalance: account not found: " + accountIdOrCode); return; }
  var current = parseFloat(acc.currentBalance || 0);
  var type    = acc.accountType;
  var newBal  = (side === "debit")
    ? ((type === "Asset" || type === "Expense") ? current + amount : current - amount)
    : ((type === "Asset" || type === "Expense") ? current - amount : current + amount);
  acc.currentBalance = newBal;
  updateRow(SHEETS.ACCOUNTS, "id", acc.id, Object.assign({}, acc, { currentBalance: newBal, updatedAt: nowDate() }));
}

function createFeeJournalEntry(receiptNo, amount, paymentMode, studentName, session) {
  try {
    var accounts = getRows(SHEETS.ACCOUNTS);
    var cashAcc  = accounts.find(function(a) { return a.accountCode === "1000"; });
    var bankAcc  = accounts.find(function(a) { return a.accountCode === "1001"; });
    var feeAcc   = accounts.find(function(a) { return a.accountCode === "2000"; });

    var isCash    = paymentMode === "Cash";
    var debitAcc  = isCash ? cashAcc  : bankAcc;
    var debitId   = debitAcc ? debitAcc.id : (isCash ? "1000" : "1001");
    var debitName = isCash ? "Cash in Hand" : "Cash at Bank";
    var creditId  = feeAcc ? feeAcc.id : "2000";

    appendRow(SHEETS.JOURNAL_ENTRIES, {
      id: uid("JRN"), entryNo: "FEE_" + receiptNo, date: nowDate(),
      debitAccount: debitId, debitAccountName: debitName,
      creditAccount: creditId, creditAccountName: "Fees Income",
      amount: amount, narration: "Fee receipt " + receiptNo + " — " + studentName,
      reference: receiptNo, enteredBy: session ? session.username : "system",
      createdAt: nowDate(), status: "posted"
    });

    if (debitAcc) updateAccountBalance(debitAcc.id, amount, "debit",  accounts);
    if (feeAcc)   updateAccountBalance(feeAcc.id,   amount, "credit", accounts);
  } catch(e) { console.warn("createFeeJournalEntry:", e.message); }
}

/**
 * FIX HIGH #11: Discount journal entry accounting correction.
 * OLD (wrong): Dr Discount Expense / Cr Fees Income — even when fee not yet collected.
 *   This inflates Fees Income on the P&L for money never received.
 * NEW (correct):
 *   - If student had already PAID (post-collection discount): Dr Discount Expense / Cr Fees Income
 *     (income was recognised; now reversing a portion via discount expense)
 *   - If fee was still DUE (pre-collection discount): Dr Discount Expense / Cr Fees Receivable
 *     (reducing the receivable; no phantom income created)
 * Since this ERP uses a simplified ledger without a dedicated Fees Receivable account,
 * pre-collection discounts credit account 2002 (Discount Reserve / Concession Account).
 */
function createDiscountJournalEntry(req, session) {
  try {
    var amount   = parseFloat(req.amount || 0);
    if (!amount || amount <= 0) return;
    var accounts = getRows(SHEETS.ACCOUNTS);
    var discAcc  = accounts.find(function(a) { return a.accountCode === "2001"; }); // Discount Expense
    var feeAcc   = accounts.find(function(a) { return a.accountCode === "2000"; }); // Fees Income
    var resAcc   = accounts.find(function(a) { return a.accountCode === "2002"; }); // Discount Reserve
    var discId   = discAcc ? discAcc.id : "2001";
    var feeId    = feeAcc  ? feeAcc.id  : "2000";
    var resId    = resAcc  ? resAcc.id  : "2002";

    // Determine whether the student had already paid (post-collection) or fee was still due (pre-collection)
    var admNo        = req.studentAdmissionNo;
    var totalPaid    = 0;
    var totalDue     = 0;
    if (admNo) {
      getRows(SHEETS.FEE_LEDGER).filter(function(l){ return l.admissionNo === admNo && l.feeTypeId !== "ADVANCE"; }).forEach(function(l){
        totalPaid += parseFloat(l.paid || 0);
        totalDue  += parseFloat(l.due  || 0);
      });
    }
    // If the student has any paid amount, treat as post-collection; else pre-collection.
    var isPostCollection = totalPaid > 0;

    var creditId   = isPostCollection ? feeId  : resId;
    var creditName = isPostCollection ? "Fees Income" : "Discount Reserve";

    appendRow(SHEETS.JOURNAL_ENTRIES, {
      id: uid("JRN"), entryNo: "DISC_" + req.id, date: nowDate(),
      debitAccount: discId,  debitAccountName:  "Discount Expense",
      creditAccount: creditId, creditAccountName: creditName,
      amount: amount,
      narration: "Fee discount approved for " + (req.studentName || admNo) +
        " (" + (isPostCollection ? "post-collection" : "pre-collection") + "). Approval: " + req.id,
      reference: req.id, enteredBy: session ? session.username : "system",
      createdAt: nowDate(), status: "posted"
    });

    if (discAcc)           updateAccountBalance(discAcc.id, amount, "debit",  accounts);
    if (isPostCollection && feeAcc) updateAccountBalance(feeAcc.id, amount, "credit", accounts);
    if (!isPostCollection && resAcc) updateAccountBalance(resAcc.id, amount, "credit", accounts);
  } catch(e) { console.warn("createDiscountJournalEntry:", e.message); }
}

/**
 * Reverse a refund from the fee ledger and create the corresponding journal entry.
 * Debit: Fees Income (credit account reversal), Credit: Cash/Bank (debit account reversal)
 * P1 FIX: called from actionApproval() when a Refund is approved.
 */
function applyRefundToLedger(req, session) {
  try {
    var amount = parseFloat(req.amount || 0);
    if (!amount || amount <= 0 || !req.studentAdmissionNo) return;

    // 1. Reverse ledger: reduce paid amount for most-recently-paid month(s) first (LIFO)
    var allLedger = getRows(SHEETS.FEE_LEDGER)
      .filter(function(l) { return l.admissionNo === req.studentAdmissionNo && l.feeTypeId !== "ADVANCE"; });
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
        status: nd <= 0 ? "paid" : np > 0 ? "partial" : "due",
        updatedAt: nowDate()
      }));
    }

    // 2. Create a negative journal entry: debit Fees Income, credit Cash in Hand
    var accounts = getRows(SHEETS.ACCOUNTS);
    var feeAcc   = accounts.find(function(a) { return a.accountCode === "2000"; });
    var cashAcc  = accounts.find(function(a) { return a.accountCode === "1000"; });
    var feeId    = feeAcc  ? feeAcc.id  : "2000";
    var cashId   = cashAcc ? cashAcc.id : "1000";

    appendRow(SHEETS.JOURNAL_ENTRIES, {
      id: uid("JRN"), entryNo: "REFUND_" + req.id, date: nowDate(),
      debitAccount: feeId,  debitAccountName:  "Fees Income",
      creditAccount: cashId, creditAccountName: "Cash in Hand",
      amount: amount,
      narration: "Fee refund approved for " + (req.studentName || req.studentAdmissionNo) + ". Approval: " + req.id,
      reference: req.id, enteredBy: session ? session.username : "system",
      createdAt: nowDate(), status: "posted"
    });

    if (feeAcc)  updateAccountBalance(feeAcc.id,  amount, "debit",  accounts);
    if (cashAcc) updateAccountBalance(cashAcc.id,  amount, "credit", accounts);
  } catch(e) { console.warn("applyRefundToLedger:", e.message); }
}

// ── CATEGORIES ────────────────────────────────────────────────────
function getExpenseCategories(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  return ok(getRows(SHEETS.EXPENSE_CATS).filter(function(r) { return asBool(r.isActive); }));
}
function getIncomeCategories(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  return ok(getRows(SHEETS.INCOME_CATS).filter(function(r) { return asBool(r.isActive); }));
}
function saveExpenseCategory(p) {
  requireRole(p._session, ["admin"]);
  var isNew = !p.id;
  if (isNew) { p.id = uid("EXP"); p.createdAt = nowDate(); p.isActive = true; }
  if (isNew) appendRow(SHEETS.EXPENSE_CATS, p);
  else if (!updateRow(SHEETS.EXPENSE_CATS, "id", p.id, p)) appendRow(SHEETS.EXPENSE_CATS, p);
  return { success: true, message: "Expense category saved" };
}
function saveIncomeCategory(p) {
  requireRole(p._session, ["admin"]);
  var isNew = !p.id;
  if (isNew) { p.id = uid("INC"); p.createdAt = nowDate(); p.isActive = true; }
  if (isNew) appendRow(SHEETS.INCOME_CATS, p);
  else if (!updateRow(SHEETS.INCOME_CATS, "id", p.id, p)) appendRow(SHEETS.INCOME_CATS, p);
  return { success: true, message: "Income category saved" };
}

// ── FINANCIAL REPORTS ─────────────────────────────────────────────
function getTrialBalance(p) {
  requireRole(p._session, ["admin", "principal", "accountant"]);
  // Note: shows CURRENT balances (not historical). For historical trial balance,
  // journal entries would need date-range filtering and replay — not implemented.
  var accounts = getRows(SHEETS.ACCOUNTS).filter(function(a) { return asBool(a.isActive); });
  var rows = accounts.map(function(a) {
    var bal  = parseFloat(a.currentBalance || 0);
    var type = a.accountType;
    var isNaturalDebit = (type === "Asset" || type === "Expense");
    var debit = 0, credit = 0;
    if (isNaturalDebit) { if (bal >= 0) debit = bal; else credit = Math.abs(bal); }
    else                { if (bal >= 0) credit = bal; else debit = Math.abs(bal); }
    return { accountCode: a.accountCode, accountName: a.accountName, accountType: type, debit: debit, credit: credit };
  });
  var totalDebit  = rows.reduce(function(s, r) { return s + r.debit;  }, 0);
  var totalCredit = rows.reduce(function(s, r) { return s + r.credit; }, 0);
  return ok({ rows: rows, totalDebit: totalDebit, totalCredit: totalCredit, asOf: p.asOf || nowDate() });
}

function getCashBook(p) {
  requireRole(p._session, ["admin", "principal", "accountant"]);
  var from = p.from || new Date(new Date().setDate(1)).toISOString().slice(0, 10);
  var to   = p.to   || nowDate();

  // FIX: show ALL fee collections (Cash, Cheque, UPI) as inflows — true "Collection Book"
  // Pure Cash Book would filter paymentMode==="Cash" only; this shows everything for completeness
  var txns = getRows(SHEETS.TRANSACTIONS).filter(function(r) {
    var d = String(r.collectedAt).slice(0, 10);
    return d >= from && d <= to && r.status === "completed";
  });

  var cashAccs = getRows(SHEETS.ACCOUNTS).filter(function(a) { return a.accountCode === "1000" || a.accountCode === "1001"; });
  var cashIds  = cashAccs.map(function(a) { return a.id; });
  var journals = getRows(SHEETS.JOURNAL_ENTRIES).filter(function(j) {
    return String(j.date) >= from && String(j.date) <= to && cashIds.indexOf(j.creditAccount) > -1 && j.status === "posted";
  });

  var entries = [];
  txns.forEach(function(t) {
    entries.push({ date: String(t.collectedAt).slice(0, 10),
      particulars: "Fee — " + t.studentName + " (" + t.receiptNo + ")",
      receipt: t.receiptNo, debit: parseFloat(t.amount || 0), credit: 0, collectedBy: t.collectedByName || t.collectedBy });
  });
  journals.forEach(function(j) {
    entries.push({ date: String(j.date),
      particulars: j.narration || "Expense — " + j.debitAccountName,
      receipt: j.entryNo, debit: 0, credit: parseFloat(j.amount || 0), collectedBy: j.enteredBy });
  });

  entries.sort(function(a, b) { return new Date(a.date) - new Date(b.date); });
  var running = 0;
  entries.forEach(function(e) { running += e.debit - e.credit; e.balance = running; });

  return ok({ from: from, to: to, entries: entries, closingBalance: running });
}

function getDayBook(p) {
  requireRole(p._session, ["admin", "principal", "accountant"]);
  var date     = p.date || nowDate();
  var txns     = getRows(SHEETS.TRANSACTIONS).filter(function(r) { return String(r.collectedAt).startsWith(date) && r.status !== "correction"; });
  var journals = getRows(SHEETS.JOURNAL_ENTRIES).filter(function(r) { return String(r.date) === date; });
  var total    = txns.reduce(function(s, t) { return s + parseFloat(t.amount || 0); }, 0);
  var byMode   = {};
  txns.forEach(function(t) { byMode[t.paymentMode] = (byMode[t.paymentMode] || 0) + parseFloat(t.amount || 0); });
  return ok({ date: date, transactions: txns, journals: journals, total: total, byMode: byMode,
    cash: byMode["Cash"] || 0, online: byMode["Online/UPI"] || 0, cheque: byMode["Cheque"] || 0 });
}

// ── P&L AND INCOME/EXPENSE REPORT ────────────────────────────────
/**
 * Income & Expense Summary — groups journal entries by account type.
 * Returns income total, expense total, and surplus/deficit.
 * FIX: addresses "No P&L Statement" audit finding.
 */
function getPLStatement(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var from = p.from || new Date(new Date().getFullYear(), 3, 1).toISOString().slice(0, 10); // April 1
  var to   = p.to   || nowDate();

  var journals = getRows(SHEETS.JOURNAL_ENTRIES).filter(function(j) {
    return j.status === "posted" && String(j.date) >= from && String(j.date) <= to;
  });
  var accounts = getRows(SHEETS.ACCOUNTS);

  // Aggregate by account
  var accMap = {};
  accounts.forEach(function(a) { accMap[a.id] = a; accMap[a.accountCode] = a; });

  var income   = {}, expenses = {};
  journals.forEach(function(j) {
    var amt = parseFloat(j.amount || 0);
    // Credit side → income accounts gain
    var creditAcc = accMap[j.creditAccount];
    if (creditAcc && creditAcc.accountType === "Income") {
      income[creditAcc.accountName] = (income[creditAcc.accountName] || 0) + amt;
    }
    // Debit side → expense accounts gain
    var debitAcc = accMap[j.debitAccount];
    if (debitAcc && debitAcc.accountType === "Expense") {
      expenses[debitAcc.accountName] = (expenses[debitAcc.accountName] || 0) + amt;
    }
  });

  var totalIncome   = Object.values(income).reduce(function(s, v) { return s + v; }, 0);
  var totalExpenses = Object.values(expenses).reduce(function(s, v) { return s + v; }, 0);
  var surplus       = totalIncome - totalExpenses;

  return ok({
    from: from, to: to,
    income:        Object.keys(income).map(function(k)  { return { name: k, amount: income[k] }; }),
    expenses:      Object.keys(expenses).map(function(k){ return { name: k, amount: expenses[k] }; }),
    totalIncome:   totalIncome,
    totalExpenses: totalExpenses,
    surplus:       surplus,
    label:         surplus >= 0 ? "Surplus" : "Deficit"
  });
}

/**
 * Balance Sheet — Assets vs Liabilities + Equity.
 * Based on current account balances (point-in-time snapshot).
 */
function getBalanceSheet(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var accounts = getRows(SHEETS.ACCOUNTS).filter(function(a) { return asBool(a.isActive); });

  var assets = [], liabilities = [], equity = [], income = [], expenses = [];
  accounts.forEach(function(a) {
    var bal = parseFloat(a.currentBalance || 0);
    var entry = { accountCode: a.accountCode, accountName: a.accountName, balance: bal };
    if      (a.accountType === "Asset")     assets.push(entry);
    else if (a.accountType === "Liability") liabilities.push(entry);
    else if (a.accountType === "Equity")    equity.push(entry);
    else if (a.accountType === "Income")    income.push(entry);
    else if (a.accountType === "Expense")   expenses.push(entry);
  });

  var totalAssets = assets.reduce(function(s, a) { return s + a.balance; }, 0);
  var totalLiabEquity = liabilities.concat(equity).reduce(function(s, a) { return s + a.balance; }, 0);
  var retainedSurplus = income.reduce(function(s, a) { return s + a.balance; }, 0)
                      - expenses.reduce(function(s, a) { return s + a.balance; }, 0);

  return ok({
    asOf: p.asOf || nowDate(),
    assets: assets, liabilities: liabilities, equity: equity,
    retainedSurplus: retainedSurplus,
    totalAssets: totalAssets,
    totalLiabEquityPlusSurplus: totalLiabEquity + retainedSurplus,
    isBalanced: Math.abs(totalAssets - (totalLiabEquity + retainedSurplus)) < 0.01
  });
}

// ── YEAR-END CLOSING ──────────────────────────────────────────────
/**
 * Year-end closing: zeros out income/expense account balances and
 * transfers the net surplus to Capital/Equity.
 * Creates a closing journal entry for the audit trail.
 * FIX: addresses "No Year-End Closing Process" audit finding.
 */
function performYearEndClosing(p) {
  requireRole(p._session, ["admin"]);
  if (!p.session) throw new Error("session (e.g. '2025-26') required");
  if (!p.confirmText || p.confirmText !== "CLOSE " + p.session)
    throw new Error("Confirm by setting confirmText = 'CLOSE " + p.session + "'");

  // FIX HIGH #12: idempotency guard — prevent running closing twice for the same session.
  var alreadyClosed = getRows(SHEETS.JOURNAL_ENTRIES).some(function(j) {
    return j.reference === "YEAR_END_" + p.session && j.status === "posted";
  });
  if (alreadyClosed)
    throw new Error("Year-end closing for session '" + p.session + "' has already been performed. " +
      "To re-close, first reverse the closing entry (CLOSE_" + p.session + ") via a manual journal entry reversal.");

  var accounts = getRows(SHEETS.ACCOUNTS);
  var equityAcc = accounts.find(function(a) { return a.accountCode === "9000"; }); // Capital/Equity
  if (!equityAcc) throw new Error("Equity account (code 9000) not found");

  var totalIncome   = 0, totalExpenses = 0;
  var closingEntries = [];

  // Zero out all income and expense accounts, accumulate net surplus
  accounts.forEach(function(a) {
    var bal = parseFloat(a.currentBalance || 0);
    if (a.accountType === "Income" && bal !== 0) {
      totalIncome += bal;
      closingEntries.push({ acc: a, bal: bal });
    } else if (a.accountType === "Expense" && bal !== 0) {
      totalExpenses += bal;
      closingEntries.push({ acc: a, bal: bal });
    }
  });

  var surplus = totalIncome - totalExpenses;

  // Create a single closing journal entry
  var jEntry = {
    id: uid("JRN"), entryNo: "CLOSE_" + p.session + "_" + nowDate(),
    date: nowDate(),
    debitAccount:  surplus >= 0 ? "2000" : "9000",  // Debit income if surplus, debit equity if deficit
    creditAccount: surplus >= 0 ? "9000" : "2000",
    debitAccountName:  surplus >= 0 ? "Fees Income" : "Capital/Equity",
    creditAccountName: surplus >= 0 ? "Capital/Equity" : "Fees Income",
    amount: Math.abs(surplus),
    narration: "Year-end closing entry for session " + p.session + ". Net " +
               (surplus >= 0 ? "surplus" : "deficit") + " transferred to equity.",
    reference: "YEAR_END_" + p.session,
    enteredBy: p._session.username, createdAt: nowDT(), status: "posted"
  };
  appendRow(SHEETS.JOURNAL_ENTRIES, jEntry);

  // Reset income/expense balances to zero; add surplus to equity
  closingEntries.forEach(function(entry) {
    updateRow(SHEETS.ACCOUNTS, "id", entry.acc.id, Object.assign({}, entry.acc, {
      currentBalance: 0, updatedAt: nowDate()
    }));
  });
  updateRow(SHEETS.ACCOUNTS, "id", equityAcc.id, Object.assign({}, equityAcc, {
    currentBalance: parseFloat(equityAcc.currentBalance || 0) + surplus,
    openingBalance: parseFloat(equityAcc.currentBalance || 0) + surplus,
    updatedAt: nowDate()
  }));

  logAudit("YEAR_END_CLOSING", { session: p.session, surplus: surplus, closedAccounts: closingEntries.length }, p._session);
  return { success: true, message: "Year-end closing complete for " + p.session + ". Net " +
    (surplus >= 0 ? "surplus" : "deficit") + " ₹" + Math.abs(surplus).toLocaleString("en-IN") + " transferred to equity.",
    data: { surplus: surplus, closedAccounts: closingEntries.length }
  };
}

// ── HISTORICAL TRIAL BALANCE (date-range replay) ──────────────────
/**
 * Compute account balances AS OF a specific date by replaying journal entries.
 * FIX: addresses "Trial Balance Is NOT Historical" audit finding.
 */
function getHistoricalTrialBalance(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  if (!p.asOf) throw new Error("asOf date required (YYYY-MM-DD)");

  var journals = getRows(SHEETS.JOURNAL_ENTRIES).filter(function(j) {
    return j.status === "posted" && String(j.date) <= p.asOf;
  });
  var accounts = getRows(SHEETS.ACCOUNTS).filter(function(a) { return asBool(a.isActive); });

  // Start from opening balances, replay journal entries
  var balances = {};
  accounts.forEach(function(a) {
    balances[a.id] = { acc: a, balance: parseFloat(a.openingBalance || 0) };
  });

  // Build lookup by id AND accountCode
  var byCode = {};
  accounts.forEach(function(a) { byCode[a.id] = a; byCode[a.accountCode] = a; });

  journals.forEach(function(j) {
    var amt = parseFloat(j.amount || 0);
    var dAcc = byCode[j.debitAccount];
    var cAcc = byCode[j.creditAccount];

    if (dAcc && balances[dAcc.id]) {
      var dt = dAcc.accountType;
      balances[dAcc.id].balance += (dt === "Asset" || dt === "Expense") ? amt : -amt;
    }
    if (cAcc && balances[cAcc.id]) {
      var ct = cAcc.accountType;
      balances[cAcc.id].balance += (ct === "Asset" || ct === "Expense") ? -amt : amt;
    }
  });

  var rows = Object.values(balances).map(function(b) {
    var bal  = b.balance;
    var type = b.acc.accountType;
    var isDebitNormal = (type === "Asset" || type === "Expense");
    return {
      accountCode: b.acc.accountCode, accountName: b.acc.accountName, accountType: type,
      debit: isDebitNormal ? Math.max(0, bal) : Math.max(0, -bal),
      credit: isDebitNormal ? Math.max(0, -bal) : Math.max(0, bal)
    };
  });

  var totalDebit  = rows.reduce(function(s, r) { return s + r.debit;  }, 0);
  var totalCredit = rows.reduce(function(s, r) { return s + r.credit; }, 0);
  return ok({ rows: rows, totalDebit: totalDebit, totalCredit: totalCredit, asOf: p.asOf, isHistorical: true });
}
