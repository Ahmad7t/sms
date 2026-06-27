// utils/printUtils.js
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html
//
// ─────────────────────────────────────────────────────────────────
// COMBINED A4 FEE RECEIPT (Student Copy + School Copy on one page)
// ─────────────────────────────────────────────────────────────────
// This is the production receipt format. It renders both the parent-facing
// "Student Copy" (top half) and the office-facing "School Copy" (bottom
// half) from a single payment transaction, on one A4 portrait page, with
// a dotted cut line between them. Both halves always carry the same
// receipt number since they originate from the same transaction object.
//
// DATA CONTRACT — buildCombinedReceiptData() normalizes whatever the
// caller has on hand into the full shape the layout expects. Every field
// has a safe fallback so a thinner payload (e.g. a quick reprint where the
// backend only returns receiptNo/amount/studentName) still renders a
// complete, correctly-laid-out receipt — just with "—" in place of fields
// the caller didn't have, rather than crashing or showing "undefined".
//
// Fields the real backend SHOULD eventually populate for full fidelity
// (collectFee / getReceipt / reprintReceipt response):
//   feeHeads: [{ name, period, amount }]   — itemized fee-head breakdown
//   discount: { label, amount }            — discount applied this txn, if any
//   previousDue, advanceBalance            — running balance context (school copy only)
//   feeClearedTill, nextCycleLabel, nextDueDate — forward-looking dates (student copy)
//   internalRemarks                        — accountant-only note (school copy only)
//   verifiedBy / paymentRef                — bank/UPI reference, verification info
// Until the backend sends these, this file derives what it safely can from
// the ledger/profile data already loaded client-side (see buildCombinedReceiptData)
// and leaves the rest blank rather than guessing.

import { api as defaultApi } from './globals.js';

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtMoney(n) {
  var v = parseFloat(n);
  if (isNaN(v)) v = 0;
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}
function fmtDate(d) {
  if (!d) return '—';
  try {
    var dt = (d instanceof Date) ? d : new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (e) { return String(d); }
}
function fmtDateTime(d) {
  if (!d) return '—';
  try {
    var dt = (d instanceof Date) ? d : new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return String(d); }
}

/**
 * Normalize a payment/receipt payload (from collectFee response, a ledger
 * row set, and the student/profile object already loaded in the UI) into
 * the full data shape the combined receipt template expects.
 *
 * @param {object} opts
 * @param {object} opts.receipt   - the transaction/receipt object (receiptNo, amount, paymentMode, collectedAt, collectedBy, chequeNo, bankName, notes/note, isReprinted, reprintCount, monthsCovered)
 * @param {object} opts.student   - student profile (name, admissionNo, roll/rollNo, class, section, fatherName)
 * @param {object} [opts.summary] - ledger summary BEFORE this payment was applied (totalDue, totalPaid, totalAdvance) — used to compute previous due / running balance for the School Copy
 * @param {Array}  [opts.feeHeads] - itemized rows for this payment, e.g. ledger lines that were paid: [{ feeTypeName|name, monthYear|period, amount }]
 * @param {object} [opts.discount] - { label, amount } if a discount applied to this transaction
 * @param {object} [opts.branding] - school branding (name, board, city, logo, affNo, academicYear, phone, email)
 * @param {string} [opts.generatedBy] - username/role of whoever generated the receipt (defaults to Session info if available)
 */
export function buildCombinedReceiptData(opts) {
  var receipt = opts.receipt || {};
  var student = opts.student || {};
  var summary = opts.summary || {};
  var branding = opts.branding || {};
  var feeHeads = Array.isArray(opts.feeHeads) ? opts.feeHeads : [];
  var discount = opts.discount || null;

  var amountPaid = parseFloat(receipt.amount || 0) || 0;
  var previousDue = parseFloat(summary.totalDue != null ? summary.totalDue : 0) || 0;
  var advanceBalance = parseFloat(summary.totalAdvance || 0) || 0;
  var discountAmt = discount ? (parseFloat(discount.amount || 0) || 0) : 0;
  var totalPayable = previousDue; // what was owed before this payment
  var remainingDue = Math.max(0, previousDue - amountPaid - discountAmt);

  // Build fee-head rows: prefer explicit feeHeads passed in; otherwise derive
  // a single summary row from monthsCovered/note so the receipt is never empty.
  var rows = feeHeads.length ? feeHeads.map(function(f) {
    return {
      name: f.feeTypeName || f.name || f.feeType || 'Fee',
      period: f.monthYear || f.period || f.month || '—',
      amount: parseFloat(f.amount != null ? f.amount : (f.paid != null ? f.paid : 0)) || 0
    };
  }) : [{
    name: 'Tuition / School Fee',
    period: receipt.monthsCovered || receipt.note || receipt.notes || '—',
    amount: amountPaid
  }];

  var generatedBy = opts.generatedBy || receipt.collectedBy || 'Accounts Dept.';

  return {
    receiptNo: receipt.receiptNo || receipt.receipt || ('RCP' + Date.now()),
    receiptDate: receipt.collectedAt || new Date().toISOString(),
    session: branding.academicYear || opts.session || '2025-26',

    studentName: student.name || receipt.studentName || '—',
    admissionNo: student.admissionNo || student.id || receipt.admissionNo || '—',
    rollNo: student.roll != null ? student.roll : (student.rollNo != null ? student.rollNo : '—'),
    studentClass: student.class || receipt.class || '—',
    section: student.section || receipt.section || '',
    parentName: student.fatherName || student.parentName || receipt.fatherName || '—',

    paymentMode: receipt.paymentMode || '—',
    paymentRef: receipt.chequeNo || receipt.transactionRef || receipt.utr || (receipt.bankName ? receipt.bankName : '') || '—',

    feeHeads: rows,
    discount: discountAmt > 0 ? { label: discount.label || 'Discount', amount: discountAmt } : null,
    amountPaid: amountPaid,

    feePeriodCovered: receipt.monthsCovered || rows.map(function(r){ return r.period; }).filter(function(p){ return p && p !== '—'; }).join(', ') || '—',
    feeClearedTill: opts.feeClearedTill || receipt.feeClearedTill || '—',
    nextCycleLabel: opts.nextCycleLabel || receipt.nextCycleLabel || '—',
    nextDueDate: opts.nextDueDate || receipt.nextDueDate || null,

    // School-copy-only context (never rendered on the Student Copy)
    previousDue: previousDue,
    advanceBalance: advanceBalance,
    totalPayable: totalPayable,
    remainingDue: remainingDue,
    internalRemarks: receipt.internalRemarks || receipt.note || receipt.notes || '',

    generatedBy: generatedBy,
    generatedAt: new Date().toISOString(),
    isReprinted: !!receipt.isReprinted,
    reprintCount: receipt.reprintCount || 0,

    branding: {
      name: branding.name || 'School',
      shortName: branding.shortName || '',
      board: branding.board || '',
      city: branding.city || '',
      logo: branding.logo || '🏫',
      affNo: branding.affNo || '',
      phone: branding.phone || '',
      email: branding.email || '',
      primaryColor: branding.primaryColor || '#1a56db'
    }
  };
}

/**
 * Render the Student Copy block (top half of the A4 page).
 * Excludes: previous due, outstanding due, running balance, advance
 * balance, internal remarks — per the production receipt spec, the parent
 * copy never shows account-level balance information, only what this
 * specific payment covers.
 */
function renderStudentCopy(d) {
  var b = d.branding;
  var feeRowsHtml = d.feeHeads.map(function(f) {
    return '<tr><td>' + escHtml(f.name) + '</td><td>' + escHtml(f.period) + '</td><td style="text-align:right">' + escHtml(fmtMoney(f.amount)) + '</td></tr>';
  }).join('');

  return '' +
  '<div class="copy">' +
    '<div class="copy-label">STUDENT COPY</div>' +
    '<div class="rcpt-header">' +
      '<div class="rcpt-logo">' + escHtml(b.logo) + '</div>' +
      '<div class="rcpt-school">' +
        '<div class="rcpt-school-name">' + escHtml(b.name) + '</div>' +
        '<div class="rcpt-school-sub">' + escHtml([b.board, b.city].filter(Boolean).join(' · ')) + (b.affNo ? ' · Affl. No: ' + escHtml(b.affNo) : '') + '</div>' +
      '</div>' +
      '<div class="rcpt-meta">' +
        '<div><span class="lbl">Receipt No</span><b>' + escHtml(d.receiptNo) + '</b></div>' +
        '<div><span class="lbl">Date</span><b>' + escHtml(fmtDate(d.receiptDate)) + '</b></div>' +
        '<div><span class="lbl">Session</span><b>' + escHtml(d.session) + '</b></div>' +
      '</div>' +
    '</div>' +
    (d.isReprinted ? '<div class="reprint-tag">REPRINT' + (d.reprintCount ? ' #' + escHtml(d.reprintCount) : '') + '</div>' : '') +
    '<table class="info-grid">' +
      '<tr><td class="lbl">Student Name</td><td><b>' + escHtml(d.studentName) + '</b></td>' +
          '<td class="lbl">Admission No</td><td><b>' + escHtml(d.admissionNo) + '</b></td></tr>' +
      '<tr><td class="lbl">Roll No</td><td><b>' + escHtml(d.rollNo) + '</b></td>' +
          '<td class="lbl">Class &amp; Section</td><td><b>' + escHtml(d.studentClass) + (d.section ? '-' + escHtml(d.section) : '') + '</b></td></tr>' +
      '<tr><td class="lbl">Parent Name</td><td><b>' + escHtml(d.parentName) + '</b></td>' +
          '<td class="lbl">Payment Mode</td><td><b>' + escHtml(d.paymentMode) + '</b></td></tr>' +
      '<tr><td class="lbl">Txn Ref No.</td><td colspan="3"><b>' + escHtml(d.paymentRef) + '</b></td></tr>' +
    '</table>' +
    '<table class="fee-table">' +
      '<thead><tr><th>Fee Head</th><th>Period</th><th style="text-align:right">Amount</th></tr></thead>' +
      '<tbody>' + feeRowsHtml +
        (d.discount ? '<tr class="discount-row"><td colspan="2">' + escHtml(d.discount.label) + '</td><td style="text-align:right">−' + escHtml(fmtMoney(d.discount.amount)) + '</td></tr>' : '') +
      '</tbody>' +
      '<tfoot><tr><td colspan="2">AMOUNT PAID</td><td style="text-align:right">' + escHtml(fmtMoney(d.amountPaid)) + '</td></tr></tfoot>' +
    '</table>' +
    '<table class="info-grid">' +
      '<tr><td class="lbl">Fee Period Covered</td><td colspan="3"><b>' + escHtml(d.feePeriodCovered) + '</b></td></tr>' +
      '<tr><td class="lbl">Fee Cleared Till</td><td><b>' + escHtml(d.feeClearedTill) + '</b></td>' +
          '<td class="lbl">Next Fee Cycle</td><td><b>' + escHtml(d.nextCycleLabel) + '</b></td></tr>' +
      '<tr><td class="lbl">Next Due Date</td><td colspan="3"><b>' + escHtml(fmtDate(d.nextDueDate)) + '</b></td></tr>' +
    '</table>' +
    '<div class="rcpt-notice">' +
      '<p>Fee received against the period mentioned in this receipt only.</p>' +
      '<p>Future fee liabilities generated after the receipt date are not covered by this receipt.</p>' +
      '<p class="strong">THIS RECEIPT IS VALID ONLY WHEN SIGNED BY THE ACCOUNTS DEPARTMENT AND BEARS THE OFFICIAL SCHOOL STAMP.</p>' +
    '</div>' +
    '<div class="sign-row">' +
      '<div class="sign-box"><div class="sign-line"></div>Accounts Signature</div>' +
      '<div class="sign-box stamp-box"><div class="sign-line"></div>School Stamp</div>' +
    '</div>' +
  '</div>';
}

/**
 * Render the School Copy block (bottom half of the A4 page).
 * Includes full account-level context: previous due, discount, advance
 * adjustment, total payable, remaining due, internal remarks, and who
 * generated the receipt and when — for office records and audit.
 */
function renderSchoolCopy(d) {
  var b = d.branding;
  var feeRowsHtml = d.feeHeads.map(function(f) {
    return '<tr><td>' + escHtml(f.name) + '</td><td>' + escHtml(f.period) + '</td><td style="text-align:right">' + escHtml(fmtMoney(f.amount)) + '</td></tr>';
  }).join('');

  return '' +
  '<div class="copy">' +
    '<div class="copy-label">SCHOOL COPY</div>' +
    '<div class="rcpt-header">' +
      '<div class="rcpt-logo">' + escHtml(b.logo) + '</div>' +
      '<div class="rcpt-school">' +
        '<div class="rcpt-school-name">' + escHtml(b.name) + '</div>' +
        '<div class="rcpt-school-sub">' + escHtml([b.board, b.city].filter(Boolean).join(' · ')) + (b.affNo ? ' · Affl. No: ' + escHtml(b.affNo) : '') + '</div>' +
      '</div>' +
      '<div class="rcpt-meta">' +
        '<div><span class="lbl">Receipt No</span><b>' + escHtml(d.receiptNo) + '</b></div>' +
        '<div><span class="lbl">Date</span><b>' + escHtml(fmtDate(d.receiptDate)) + '</b></div>' +
        '<div><span class="lbl">Session</span><b>' + escHtml(d.session) + '</b></div>' +
      '</div>' +
    '</div>' +
    (d.isReprinted ? '<div class="reprint-tag">REPRINT' + (d.reprintCount ? ' #' + escHtml(d.reprintCount) : '') + '</div>' : '') +
    '<table class="info-grid">' +
      '<tr><td class="lbl">Student Name</td><td><b>' + escHtml(d.studentName) + '</b></td>' +
          '<td class="lbl">Admission No</td><td><b>' + escHtml(d.admissionNo) + '</b></td></tr>' +
      '<tr><td class="lbl">Roll No</td><td><b>' + escHtml(d.rollNo) + '</b></td>' +
          '<td class="lbl">Class &amp; Section</td><td><b>' + escHtml(d.studentClass) + (d.section ? '-' + escHtml(d.section) : '') + '</b></td></tr>' +
      '<tr><td class="lbl">Parent Name</td><td><b>' + escHtml(d.parentName) + '</b></td>' +
          '<td class="lbl">Payment Mode</td><td><b>' + escHtml(d.paymentMode) + '</b></td></tr>' +
      '<tr><td class="lbl">Txn Ref No.</td><td><b>' + escHtml(d.paymentRef) + '</b></td>' +
          '<td class="lbl">Verified By</td><td><b>' + escHtml(d.generatedBy) + '</b></td></tr>' +
    '</table>' +
    '<table class="fee-table">' +
      '<thead><tr><th>Fee Head</th><th>Period</th><th style="text-align:right">Amount</th></tr></thead>' +
      '<tbody>' + feeRowsHtml + '</tbody>' +
    '</table>' +
    '<table class="ledger-table">' +
      '<tr><td class="lbl">Previous Due</td><td style="text-align:right">' + escHtml(fmtMoney(d.previousDue)) + '</td>' +
          '<td class="lbl">Discount</td><td style="text-align:right">' + (d.discount ? '−' + escHtml(fmtMoney(d.discount.amount)) : escHtml(fmtMoney(0))) + '</td></tr>' +
      '<tr><td class="lbl">Advance Adjustment</td><td style="text-align:right">' + escHtml(fmtMoney(d.advanceBalance)) + '</td>' +
          '<td class="lbl">Total Payable</td><td style="text-align:right">' + escHtml(fmtMoney(d.totalPayable)) + '</td></tr>' +
      '<tr class="hl"><td class="lbl">Amount Paid</td><td style="text-align:right"><b>' + escHtml(fmtMoney(d.amountPaid)) + '</b></td>' +
          '<td class="lbl">Remaining Due</td><td style="text-align:right"><b>' + escHtml(fmtMoney(d.remainingDue)) + '</b></td></tr>' +
    '</table>' +
    '<table class="info-grid">' +
      '<tr><td class="lbl">Fee Period Covered</td><td><b>' + escHtml(d.feePeriodCovered) + '</b></td>' +
          '<td class="lbl">Fee Cleared Till</td><td><b>' + escHtml(d.feeClearedTill) + '</b></td></tr>' +
      '<tr><td class="lbl">Internal Remarks</td><td colspan="3">' + escHtml(d.internalRemarks || '—') + '</td></tr>' +
      '<tr><td class="lbl">Generated By</td><td><b>' + escHtml(d.generatedBy) + '</b></td>' +
          '<td class="lbl">Generated On</td><td><b>' + escHtml(fmtDateTime(d.generatedAt)) + '</b></td></tr>' +
    '</table>' +
    '<div class="sign-row three">' +
      '<div class="sign-box"><div class="sign-line"></div>Accounts Signature</div>' +
      '<div class="sign-box"><div class="sign-line"></div>Principal / Authorized Sign.</div>' +
      '<div class="sign-box stamp-box"><div class="sign-line"></div>School Stamp</div>' +
    '</div>' +
  '</div>';
}

var COMBINED_RECEIPT_CSS = '' +
  '*{box-sizing:border-box;margin:0;padding:0}' +
  '@page{size:A4;margin:8mm}' +
  'body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#f3f4f6}' +
  '.page{width:100%;max-width:194mm;margin:0 auto;background:#fff;padding:6mm}' +
  '.copy{padding:4mm 0}' +
  '.copy-label{font-size:9px;font-weight:800;letter-spacing:.12em;color:#fff;background:#1a1a2e;display:inline-block;padding:2px 10px;border-radius:3px;margin-bottom:4mm}' +
  '.rcpt-header{display:flex;align-items:flex-start;gap:8px;border-bottom:2px solid #1a1a2e;padding-bottom:3mm;margin-bottom:3mm}' +
  '.rcpt-logo{font-size:26px;line-height:1}' +
  '.rcpt-school{flex:1}' +
  '.rcpt-school-name{font-size:15px;font-weight:800;text-transform:uppercase;letter-spacing:.02em}' +
  '.rcpt-school-sub{font-size:9px;color:#555;margin-top:1px}' +
  '.rcpt-meta{font-size:9.5px;text-align:right;line-height:1.5}' +
  '.rcpt-meta .lbl{color:#666;margin-right:4px}' +
  '.reprint-tag{display:inline-block;background:#fef3c7;color:#92400e;font-size:9px;font-weight:800;padding:2px 8px;border-radius:3px;margin-bottom:2mm}' +
  'table{width:100%;border-collapse:collapse;font-size:10px}' +
  '.info-grid{margin-bottom:2.5mm}' +
  '.info-grid td{padding:1.6px 4px;vertical-align:top}' +
  '.info-grid .lbl{color:#666;width:24%;white-space:nowrap}' +
  '.fee-table{margin-bottom:2.5mm;border:1px solid #d1d5db}' +
  '.fee-table th{background:#f3f4f6;text-align:left;padding:3px 6px;font-size:9.5px;border-bottom:1px solid #d1d5db}' +
  '.fee-table td{padding:3px 6px;border-bottom:1px solid #eee}' +
  '.fee-table tfoot td{font-weight:800;border-top:2px solid #1a1a2e;padding:4px 6px;font-size:11px}' +
  '.discount-row td{color:#b45309;font-style:italic}' +
  '.ledger-table{margin-bottom:2.5mm;border:1px solid #d1d5db}' +
  '.ledger-table td{padding:3px 6px;border-bottom:1px solid #eee}' +
  '.ledger-table .lbl{color:#666;width:26%}' +
  '.ledger-table tr.hl{background:#f0fdf4}' +
  '.rcpt-notice{font-size:8px;color:#444;margin:2mm 0;line-height:1.5}' +
  '.rcpt-notice .strong{font-weight:800;color:#111;margin-top:1.5px}' +
  '.sign-row{display:flex;justify-content:space-between;margin-top:4mm}' +
  '.sign-row.three .sign-box{flex:1}' +
  '.sign-box{font-size:8.5px;text-align:center;color:#444;flex:0 0 auto;min-width:30%}' +
  '.sign-line{border-top:1px solid #333;width:90%;margin:7mm auto 2px}' +
  '.stamp-box .sign-line{border-style:dashed}' +
  '.cut-line{border-top:1.5px dashed #999;position:relative;margin:0;text-align:center}' +
  '.cut-line span{position:relative;top:-7px;background:#fff;padding:0 8px;font-size:8px;color:#999;letter-spacing:.1em}' +
  '@media print{body{background:#fff}.page{box-shadow:none;max-width:100%}.no-print{display:none}}';

/**
 * Build the full standalone HTML document containing both copies on one
 * A4 page, ready to write into a popup window or an iframe for printing.
 */
export function buildCombinedReceiptHtml(d) {
  return '<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Receipt ' + escHtml(d.receiptNo) + '</title>' +
    '<style>' + COMBINED_RECEIPT_CSS + '</style></head><body>' +
    '<div class="page">' +
      renderStudentCopy(d) +
      '<div class="cut-line"><span>✂ CUT HERE ✂</span></div>' +
      renderSchoolCopy(d) +
    '</div>' +
  '</body></html>';
}

/**
 * Production entry point: collect everything needed, build the combined
 * receipt, open the browser print dialog automatically, and (best-effort)
 * fire a permanent audit log call so every print/reprint is recorded.
 *
 * @param {object} opts - see buildCombinedReceiptData() for the full shape.
 *                         Minimally needs opts.receipt and opts.student.
 *                         If opts.__prebuilt is set (already-normalized data
 *                         from a prior buildCombinedReceiptData() call), it
 *                         is used as-is instead of re-deriving from opts.
 * @param {object} [api] - the app's api.call client; if provided, this logs
 *                          a 'logReceiptPrint' audit event (best-effort,
 *                          never blocks or fails the print itself).
 */
export function printCombinedReceipt(opts, api) {
  var data = (opts && opts.__prebuilt) ? opts.__prebuilt : buildCombinedReceiptData(opts || {});
  var html = buildCombinedReceiptHtml(data);

  if (api && typeof api.call === 'function') {
    // Best-effort permanent audit log — printing must never be blocked by this.
    api.call('logReceiptPrint', {
      receiptNo: data.receiptNo,
      admissionNo: data.admissionNo,
      amount: data.amountPaid,
      isReprinted: data.isReprinted,
      generatedBy: data.generatedBy,
      generatedAt: data.generatedAt
    }).catch(function() {});
  }

  var w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return data;
  w.document.write(html);
  w.document.close();
  // Auto-open the browser print dialog once the page has laid out; the user's
  // browser print dialog itself offers "Save as PDF" for PDF export support.
  w.onload = function() {
    setTimeout(function() { w.focus(); w.print(); }, 200);
  };
  return data;
}

// ─────────────────────────────────────────────────────────────────
// LEGACY single-copy receipt (kept for any code path that still calls it
// directly; new collection flows should use printCombinedReceipt above)
// ─────────────────────────────────────────────────────────────────
export function printReceipt(receipt, branding) {
  var pc = branding && branding.primaryColor ? branding.primaryColor : '#1a56db';
  var html = '<html><head><title>Receipt ' + receipt.receiptNo + '</title>'
    + '<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;background:#f3f4f6;display:flex;justify-content:center;padding:20px}'
    + '.card{background:#fff;border-radius:12px;overflow:hidden;width:380px;box-shadow:0 4px 24px rgba(0,0,0,.12)}'
    + '.hdr{background:' + pc + ';padding:16px 20px;color:#fff}'
    + '.row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f3f4f6;font-size:13px}'
    + '.lbl{color:#6b7280}.val{font-weight:700}'
    + '.total{background:#f0fdf4;padding:14px 20px;display:flex;justify-content:space-between;align-items:center}'
    + '@media print{body{background:#fff;padding:0}.card{box-shadow:none;border-radius:0;width:100%}}'
    + '</style></head><body>'
    + '<div class="card">'
    + '<div class="hdr">'
    + '<div style="font-size:18px;font-weight:800">' + (branding ? branding.name : 'School ERP') + '</div>'
    + '<div style="font-size:11px;opacity:.75;margin-top:2px">' + (branding ? branding.board + ' · ' + branding.city : '') + '</div>'
    + '<div style="font-size:11px;margin-top:8px;opacity:.9">🧾 Fee Receipt — ' + receipt.receiptNo + '</div>'
    + '</div>'
    + '<div style="padding:14px 20px">'
    + [['Student', receipt.studentName], ['Admission No', receipt.admissionNo], ['Class', receipt.class + (receipt.section ? '-' + receipt.section : '')],
       ['Father Name', receipt.fatherName || '—'], ['Payment Mode', receipt.paymentMode], ['Date & Time', receipt.collectedAt],
       ['Collected By', receipt.collectedBy], ['Months', receipt.monthsCovered || '—'], ['Note', receipt.notes || '—']]
      .map(function(r){ return '<div class="row"><span class="lbl">' + r[0] + '</span><span class="val">' + r[1] + '</span></div>'; }).join('')
    + '</div>'
    + '<div class="total"><span style="font-weight:800;font-size:15px">Amount Paid</span><span style="font-size:22px;font-weight:800;color:#16a34a">₹' + parseFloat(receipt.amount).toLocaleString('en-IN') + '</span></div>'
    + '<div style="padding:12px 20px;font-size:10px;color:#9ca3af;text-align:center">This is a computer-generated receipt. No signature required.</div>'
    + '</div>'
    + '<scr"+"ipt>window.onload=function(){window.print();window.onafterprint=function(){window.close();}}<\/scr'+'ipt>'
    + '</body></html>';
  var w = window.open('', '_blank', 'width=460,height=640');
  if (w) { w.document.write(html); w.document.close(); }
}

/**
 * Confirmation modal shown immediately after a successful fee collection
 * (vanilla-JS CollectPage flow). Shows a compact preview, then the Print
 * button opens the real combined A4 receipt (Student Copy + School Copy)
 * in a new window and auto-triggers the browser print dialog.
 *
 * @param {object} data    - collectFee API response data (receiptNo, amount, monthsCovered, ...)
 * @param {object} student - the student record (name, fatherName, class, section, rollNo, admissionNo)
 * @param {string} mode    - payment mode used
 * @param {object} [extra] - { feeHeads, previousDue, summary } built by the caller from the live ledger
 */
export function showReceiptModal(data, student, mode, extra) {
  extra = extra || {};
  var receiptData = buildCombinedReceiptData({
    receipt: {
      receiptNo: data.receiptNo,
      amount: data.amount,
      paymentMode: mode,
      collectedAt: new Date().toLocaleString('en-IN'),
      monthsCovered: Array.isArray(data.monthsCovered) ? data.monthsCovered.join(', ') : (data.monthsCovered || ''),
      previousDue: extra.previousDue
    },
    student: student,
    summary: extra.summary || { totalDue: extra.previousDue },
    feeHeads: extra.feeHeads || []
  });
  // store on window so the Print button (inline onclick, vanilla-JS context) can retrieve it
  window.__pendingReceiptData = receiptData;

  const previewHtml = buildReceiptHtml({
    receiptNo: receiptData.receiptNo,
    studentName: receiptData.studentName,
    fatherName: receiptData.parentName,
    class: receiptData.studentClass,
    section: receiptData.section,
    rollNo: receiptData.rollNo,
    admissionNo: receiptData.admissionNo,
    amount: receiptData.amountPaid,
    paymentMode: receiptData.paymentMode,
    monthsCovered: receiptData.feePeriodCovered
  });
  const bg = document.createElement("div");
  bg.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:300;display:flex;align-items:center;justify-content:center;padding:16px";
  bg.innerHTML = `<div style="background:#fff;border-radius:14px;padding:24px;max-width:500px;width:100%;max-height:90vh;overflow-y:auto">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3 style="font-weight:800;font-size:16px">✅ Payment Successful</h3>
      <button onclick="this.closest('[style*=fixed]').remove()" style="background:none;border:none;font-size:20px;cursor:pointer;color:#6b7280">✕</button>
    </div>
    <div style="font-size:11px;color:#9ca3af;text-align:center;margin-bottom:6px">Preview — printed receipt includes Student Copy + School Copy on one A4 page</div>
    <div id="rcptPrint">${previewHtml}</div>
    <div style="display:flex;gap:10px;margin-top:16px">
      <button id="rcptPrintBtn" style="flex:1;padding:10px;background:#1a56db;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer">🖨️ Print Receipt</button>
      <button onclick="this.closest('[style*=fixed]').remove()" style="padding:10px 16px;border:1.5px solid #e5e7eb;border-radius:8px;cursor:pointer">Close</button>
    </div>
  </div>`;
  document.body.appendChild(bg);
  var printBtn = bg.querySelector('#rcptPrintBtn');
  if (printBtn) {
    printBtn.onclick = function() {
      printCombinedReceipt({ __prebuilt: receiptData }, defaultApi);
    };
  }
}

/**
 * Reprint confirmation modal (vanilla-JS CollectPage.printReceipt flow).
 * Same preview pattern as showReceiptModal, but for an existing receipt
 * being looked up and reprinted — always tags isReprinted on the output.
 */
export function printReceiptModal(d) {
  const previewHtml = buildReceiptHtml(d);
  const bg = document.createElement("div");
  bg.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:300;display:flex;align-items:center;justify-content:center;padding:16px";
  bg.innerHTML = `<div style="background:#fff;border-radius:14px;padding:24px;max-width:500px;width:100%;max-height:90vh;overflow-y:auto">
    <div style="display:flex;justify-content:space-between;margin-bottom:16px"><h3 style="font-weight:800">Receipt: ${d.receiptNo}</h3><button onclick="this.closest('[style*=fixed]').remove()" style="background:none;border:none;font-size:20px;cursor:pointer">✕</button></div>
    ${d.isReprinted ? `<div style="background:#fffbeb;border:1px solid #fde68a;color:#d97706;padding:8px 12px;border-radius:8px;margin-bottom:12px;font-size:13px">⚠️ Reprint${d.reprintCount ? ' #' + d.reprintCount : ''}</div>` : ""}
    <div style="font-size:11px;color:#9ca3af;text-align:center;margin-bottom:6px">Preview — printed receipt includes Student Copy + School Copy on one A4 page</div>
    <div id="rcptPrint2">${previewHtml}</div>
    <div style="display:flex;gap:10px;margin-top:16px">
      <button id="rcptReprintBtn" style="flex:1;padding:10px;background:#1a56db;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer">🖨️ Print</button>
      <button onclick="this.closest('[style*=fixed]').remove()" style="padding:10px 16px;border:1.5px solid #e5e7eb;border-radius:8px;cursor:pointer">Close</button>
    </div>
  </div>`;
  document.body.appendChild(bg);
  var btn = bg.querySelector('#rcptReprintBtn');
  if (btn) {
    btn.onclick = function() {
      printCombinedReceipt({
        receipt: { ...d, isReprinted: true },
        student: { name: d.studentName, fatherName: d.fatherName, class: d.class, section: d.section, roll: d.rollNo, admissionNo: d.admissionNo },
        feeHeads: d.feeHeads || [],
        branding: d.branding
      }, defaultApi);
    };
  }
}

// FIX FE-11: buildReceiptHtml is a plain utility function — it cannot call useApp()
// (React hooks can only be called inside React function components).
// Accept branding as a parameter instead; callers pass it from their context.
export function buildReceiptHtml(d, branding) {
  const branding_ = branding || {
    name: "School",
    shortName: "ERP",
    logo: "🏫",
    board: "CBSE",
    city: ""
  };
  // alias so the template below still works
  const _b = branding_;
  return `<div style="border:2px solid #1a1a2e;padding:16px;font-family:Arial,sans-serif;font-size:12px;background:#fff">
    <div style="text-align:center;border-bottom:2px solid #1a1a2e;padding-bottom:10px;margin-bottom:10px">
      <div style="font-size:26px">${_b.logo || "🏫"}</div>
      <div style="font-size:15px;font-weight:800;text-transform:uppercase">${_b.name || "School"}</div>
      <div style="font-size:10px;color:#666">${_b.board || ""} · ${_b.city || ""}</div>
      <div style="font-size:13px;font-weight:700;margin-top:6px;letter-spacing:.1em">FEE RECEIPT</div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>Receipt No:</span><b>${d.receiptNo}</b></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:8px"><span>Date:</span><b>${new Date().toLocaleDateString("en-IN")}</b></div>
    <div style="border-top:1px dashed #999;margin:8px 0"></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:3px"><span>Student:</span><b>${d.studentName}</b></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:3px"><span>Father:</span><b>${d.fatherName || "—"}</b></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:3px"><span>Class:</span><b>${d.class}-${d.section} · Roll ${d.rollNo}</b></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:8px"><span>Adm No:</span><b>${d.admissionNo}</b></div>
    <div style="border-top:1px dashed #999;margin:8px 0"></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:3px"><span>Mode:</span><b>${d.paymentMode}</b></div>
    <div style="display:flex;justify-content:space-between;margin-bottom:8px"><span>Months:</span><b>${d.monthsCovered || "—"}</b></div>
    <div style="font-size:16px;font-weight:800;text-align:center;padding:8px;border-top:2px solid #1a1a2e;border-bottom:2px solid #1a1a2e;margin:8px 0">
      Amount Paid: ₹${parseFloat(d.amount || 0).toLocaleString("en-IN")}
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:20px;padding-top:8px;font-size:10px">
      <div style="text-align:center"><div style="border-top:1px solid #333;width:90px;margin:24px auto 4px">Accountant</div></div>
      <div style="text-align:center"><div style="border-top:1px solid #333;width:90px;margin:24px auto 4px">Principal</div></div>
    </div>
  </div>`;
}

export function printEl(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const w = window.open("", "_blank", "width=700,height=600");
  w.document.write(`<html><head><title>Receipt</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif}@page{margin:8mm}</style></head><body>${el.innerHTML}<scr"+"ipt>window.onload=()=>{window.print();window.onafterprint=()=>window.close();}<\/scr"+"ipt></body></html>`);
  w.document.close();
}
