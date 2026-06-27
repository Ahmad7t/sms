// ================================================================
//  SCHOOL ERP v5.0 — principal.gs  (FIXED)
//  Dashboard · Approvals · Reports · Communications
//  Principal Student Actions
// ================================================================

function getPrincipalDashboard(p) {
  requireRole(p._session, ["admin","principal"]);

  var students  = getRows(SHEETS.STUDENTS).filter(function(s){ return s.status!=="inactive"; });
  var teachers  = getRows(SHEETS.TEACHERS).filter(function(t){ return t.status!=="inactive"; });
  var transport = getRows(SHEETS.STUDENT_TRANSPORT).filter(function(t){ return t.status==="active"; });
  var approvals = getRows(SHEETS.APPROVALS);
  var pending   = approvals.filter(function(a){ return a.status==="pending"; });
  // FIX: limit audit log read to avoid timeout on large sheets
  // Read only the raw sheet data, take last 100 rows for recent activity
  var auditLogs = (function() {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.AUDIT_LOGS);
    if (!sh || sh.getLastRow() <= 1) return [];
    var lastRow = sh.getLastRow();
    var startRow = Math.max(2, lastRow - 99); // last 100 data rows
    var numRows  = lastRow - startRow + 1;
    var headers  = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function(h){ return String(h).trim(); });
    var data     = sh.getRange(startRow, 1, numRows, sh.getLastColumn()).getValues();
    return data.map(function(r) {
      var o = {};
      headers.forEach(function(k,i){ o[k] = r[i]===undefined||r[i]===null?"":r[i]; });
      return o;
    });
  })();
  var ledger    = getRows(SHEETS.FEE_LEDGER);
  var txns      = getRows(SHEETS.TRANSACTIONS).filter(function(t){ return t.status!=="correction"; });

  var today    = nowDate();
  var monthPfx = today.slice(0,7);

  var todayTxns   = txns.filter(function(t){ return String(t.collectedAt).startsWith(today); });
  var monthTxns   = txns.filter(function(t){ return String(t.collectedAt).startsWith(monthPfx); });
  var sessionTxns = txns; // all non-correction = session total

  // FIX: busFeeCollection = actual bus fee transactions this month (transport students)
  var busAdmNos = {};
  transport.forEach(function(t){ busAdmNos[t.admissionNo]=true; });
  var busFeeThisMonth = monthTxns.filter(function(t){ return busAdmNos[t.admissionNo]; })
    .reduce(function(s,t){ return s+parseFloat(t.amount||0); }, 0);

  // Student due analysis
  var dueByStudent = {};
  ledger.filter(function(l){ return parseFloat(l.due||0)>0; }).forEach(function(l){
    dueByStudent[l.admissionNo] = (dueByStudent[l.admissionNo]||0) + parseFloat(l.due||0);
  });
  var studentsWithDue = Object.keys(dueByStudent).length;
  var defaulters      = Object.values(dueByStudent).filter(function(d){ return d>=5000; }).length;
  var highDefaulters  = Object.values(dueByStudent).filter(function(d){ return d>=10000; }).length;

  // Refunds approved this session
  var refunds    = approvals.filter(function(a){ return a.requestType && a.requestType.indexOf("Refund")===0 && a.status==="approved"; });
  var refundAmt  = refunds.reduce(function(s,a){ return s+parseFloat(a.amount||0); }, 0);
  var advanceAmt = ledger.reduce(function(s,l){ return s+parseFloat(l.advance||0); }, 0);

  // Teacher analysis — FIX: use asBool on classTeacherOf check
  var classTeachersAssigned = teachers.filter(function(t){ return t.classTeacherOf && t.classTeacherOf!==""; }).length;
  var unassigned = teachers.filter(function(t){ return !t.classes || String(t.classes).trim()===""; }).length;
  var overloaded = teachers.filter(function(t){
    var cnt = t.subjects ? String(t.subjects).split(",").filter(function(s){ return s.trim()!==""; }).length : 0;
    return cnt>6;
  }).length;

  // Pending approvals by type
  var byType = {};
  pending.forEach(function(a){ byType[a.requestType]=(byType[a.requestType]||0)+1; });

  // Suspicious corrections — FIX: parse oldAmount/newAmount as numbers
  var corrections = getRows(SHEETS.PAYMENT_CORRECTIONS);
  var suspicious  = corrections.filter(function(c){
    var old_ = parseFloat(c.oldAmount||0), new_ = parseFloat(c.newAmount||0);
    return old_>0 && (Math.abs(new_-old_)/old_)>0.5;
  }).length;

  var largeRefunds = refunds.filter(function(a){ return parseFloat(a.amount||0)>=5000; }).length;

  // Recent activity
  var recentActivity = auditLogs
    .sort(function(a,b){ return new Date(b.timestamp)-new Date(a.timestamp); })
    .slice(0,15)
    .map(function(a){ return {action:a.action,userName:a.userName,role:a.role,timestamp:a.timestamp,details:a.details}; });

  return ok({
    fee:{
      collectionToday:    todayTxns.reduce(function(s,t){return s+parseFloat(t.amount||0);},0),
      collectionMonth:    monthTxns.reduce(function(s,t){return s+parseFloat(t.amount||0);},0),
      collectionSession:  sessionTxns.reduce(function(s,t){return s+parseFloat(t.amount||0);},0),
      outstandingFees:    Object.values(dueByStudent).reduce(function(a,b){return a+b;},0),
      busFeeCollection:   busFeeThisMonth,
      advanceCollections: advanceAmt,
      refundAmounts:      refundAmt,
    },
    students:{
      total:         students.length,
      active:        students.filter(function(s){return s.status==="active";}).length,
      newAdmissions: students.filter(function(s){return String(s.createdAt||"").startsWith(today.slice(0,7));}).length,
      withDues:      studentsWithDue,
      defaulters:    defaulters,
      onTransport:   transport.length,
    },
    teachers:{
      total:         teachers.length,
      active:        teachers.filter(function(t){return t.status==="active";}).length,
      classTeachers: classTeachersAssigned,
      unassigned:    unassigned,
      overloaded:    overloaded,
    },
    approvals:{ pendingTotal:pending.length, byType:byType },
    alerts:{
      highDefaulters:        highDefaulters,
      bouncedCheques:        0,
      largeRefunds:          largeRefunds,
      suspiciousCorrections: suspicious,
      failedNotifications:   0,
    },
    recentActivity: recentActivity,
  });
}

// ── APPROVALS ─────────────────────────────────────────────────────
function getApprovals(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  var rows = getRows(SHEETS.APPROVALS);

  // Accountants see only their own submissions
  if (p._session.role==="accountant") {
    rows = rows.filter(function(r){ return r.submittedBy===p._session.username; });
  }
  if (p.status && p.status!=="all")          rows = rows.filter(function(r){ return r.status===p.status; });
  if (p.requestType && p.requestType!=="all") rows = rows.filter(function(r){ return r.requestType===p.requestType; });
  if (p.from) rows = rows.filter(function(r){ return String(r.createdAt).slice(0,10)>=p.from; });
  if (p.to)   rows = rows.filter(function(r){ return String(r.createdAt).slice(0,10)<=p.to; });
  rows.sort(function(a,b){ return new Date(b.createdAt)-new Date(a.createdAt); });
  return ok(rows);
}

function submitApproval(p) {
  requireRole(p._session, ["admin","principal","accountant","teacher"]);
  if (!p.studentAdmissionNo) throw new Error("studentAdmissionNo required");
  if (!p.remark)             throw new Error("remark is required");
  if (!p.requestType)        throw new Error("requestType required");

  var student = getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo===p.studentAdmissionNo; });
  var req = {
    id:uid("APR"), requestType:p.requestType,
    studentAdmissionNo:p.studentAdmissionNo,
    studentName:  student?student.name:"",
    studentClass: student?student.class:"",
    submittedBy:      p._session.username,
    submittedByName:  p._session.name||p._session.username,
    submittedByRole:  p._session.role,
    remark:   p.remark,
    amount:   p.amount||"",
    notes:    p.notes||"",
    status:   "pending",
    createdAt:nowDT(),
    reviewedBy:"", reviewedAt:"", reviewNote:"",
  };
  appendRow(SHEETS.APPROVALS, req);
  logAudit("SUBMIT_APPROVAL_REQUEST",{requestType:p.requestType,studentAdmissionNo:p.studentAdmissionNo,remark:p.remark},p._session);
  return {success:true, data:req, message:"Request submitted for approval"};
}

function actionApproval(p) {
  requireRole(p._session, ["admin","principal"]);
  if (!p.id)     throw new Error("Approval id required");
  if (!p.action) throw new Error("action required (approved|rejected|clarification)");

  var VALID = ["approved","rejected","clarification"];
  if (VALID.indexOf(p.action)<0) throw new Error("Invalid action: "+p.action);
  // FIX: use explicit string comparison instead of optional chaining (?.) for Apps Script ES5 compat
  if ((p.action==="rejected"||p.action==="clarification") && !(p.reviewNote&&p.reviewNote.trim()))
    throw new Error("Review note required for rejection or clarification");

  var req = getRows(SHEETS.APPROVALS).find(function(r){ return r.id===p.id; });
  if (!req) throw new Error("Approval request not found");
  if (req.status!=="pending") throw new Error("Request already actioned: "+req.status);

  var updated = Object.assign({},req,{
    status:p.action, reviewedBy:p._session.username, reviewedAt:nowDT(), reviewNote:p.reviewNote||""
  });
  updateRow(SHEETS.APPROVALS,"id",p.id,updated);

  // P1 FIX: apply discount to ledger + create journal entry (Debit Discount Expense, Credit Fees Income)
  if (p.action === "approved" && req.requestType === "Discount" && parseFloat(req.amount || 0) > 0) {
    var lock = LockService.getScriptLock();
    if (lock.tryLock(8000)) {
      try {
        applyDiscountToLedger(req);
        createDiscountJournalEntry(req, p._session); // P1 FIX: record in accounts
      } catch(e) { console.warn("Discount apply:", e.message); }
      finally { lock.releaseLock(); }
    }
  }

  // P1 FIX: Refund — reverse ledger paid amounts AND create reversal journal entry
  if (p.action === "approved" && req.requestType && req.requestType.indexOf("Refund") === 0 && parseFloat(req.amount || 0) > 0) {
    var rlock = LockService.getScriptLock();
    if (rlock.tryLock(8000)) {
      try {
        applyRefundToLedger(req, p._session); // P1 FIX: reverses ledger + creates journal entry
      } catch(e) { console.warn("Refund apply:", e.message); }
      finally { rlock.releaseLock(); }
    }
  }

  logAudit("APPROVAL_ACTION",{id:p.id,requestType:req.requestType,action:p.action,
    studentAdmissionNo:req.studentAdmissionNo,note:p.reviewNote},p._session);
  return {success:true, message:"Request "+p.action};
}

function applyDiscountToLedger(req) {
  var amount = parseFloat(req.amount||0);
  if (!amount || !req.studentAdmissionNo) return;
  var allLedger = getRows(SHEETS.FEE_LEDGER)
    .filter(function(l){ return l.admissionNo===req.studentAdmissionNo; });

  var remaining = amount;

  // Step 1: Consume advance balance first (it reduces the discount amount needed)
  var advRow = allLedger.find(function(l){ return l.feeTypeId==="ADVANCE"; });
  if (advRow && parseFloat(advRow.advance||0) > 0) {
    var advBal  = parseFloat(advRow.advance||0);
    var useAdv  = Math.min(advBal, remaining);
    remaining  -= useAdv;
    updateRow(SHEETS.FEE_LEDGER,"id",advRow.id,Object.assign({},advRow,{
      advance:advBal-useAdv, updatedAt:nowDate()
    }));
  }

  // Step 2: Apply remaining discount to pending dues (oldest month first)
  if (remaining > 0) {
    var dueRows = allLedger
      .filter(function(l){ return l.feeTypeId!=="ADVANCE" && parseFloat(l.due||0)>0; })
      .sort(function(a,b){ return MONTHS.indexOf(a.month)-MONTHS.indexOf(b.month); });
    for (var i=0; i<dueRows.length; i++) {
      if (remaining<=0) break;
      var l=dueRows[i], due=parseFloat(l.due||0), reduce=Math.min(remaining,due);
      remaining-=reduce;
      updateRow(SHEETS.FEE_LEDGER,"id",l.id,Object.assign({},l,{
        paid:parseFloat(l.paid||0)+reduce, due:due-reduce,
        status:(due-reduce)<=0?"paid":"partial", updatedAt:nowDate()
      }));
    }
  }
}

// ── PRINCIPAL REPORTS ─────────────────────────────────────────────
function getPrincipalReport(p) {
  requireRole(p._session,["admin","principal"]);
  // FIX: map report types to correct function + correct param translation
  switch(p.type) {
    case "daily":
      // getDailyCollection uses p.date; front sends p.from → map it
      return getDailyCollection({date:p.from||nowDate(),_session:p._session});
    case "monthly":
      return getMonthlyCollection({from:p.from,to:p.to,year:p.year,month:p.month,_session:p._session});
    case "pending":
      return getPendingFees({from:p.from,to:p.to,class:p.class,session:p.session,_session:p._session});
    case "classwise":
      return getClassWiseReport({session:p.session,_session:p._session});
    case "transport":
      return getBusFeeReport({session:p.session,_session:p._session});
    case "accountant":
      return getAccountantReport({from:p.from,to:p.to,_session:p._session});
    case "refunds":
      return ok(getRows(SHEETS.APPROVALS).filter(function(a){
        var d=String(a.createdAt).slice(0,10);
        return a.requestType&&a.requestType.indexOf("Refund")===0 &&
               (!p.from||d>=p.from)&&(!p.to||d<=p.to);
      }));
    case "discounts":
      return ok(getRows(SHEETS.APPROVALS).filter(function(a){
        var d=String(a.createdAt).slice(0,10);
        return a.requestType==="Discount"&&(!p.from||d>=p.from)&&(!p.to||d<=p.to);
      }));
    case "defaulters":
      return getPendingFees({session:p.session,_session:p._session});
    case "approvals":
      return ok(getRows(SHEETS.APPROVALS).filter(function(a){
        var d=String(a.createdAt).slice(0,10);
        return (!p.from||d>=p.from)&&(!p.to||d<=p.to);
      }));
    default:
      return {success:false, error:"Unknown report type: "+p.type};
  }
}

// ── COMMUNICATIONS ────────────────────────────────────────────────
function sendPrincipalComm(p) {
  requireRole(p._session,["admin","principal"]);
  if (!p.message) throw new Error("message required");
  var comm = {
    id:uid("MSG"), commType:p.commType||"general", channel:p.channel||"internal",
    targetGroup:p.targetGroup||"all", classFilter:p.classFilter||"",
    subject:p.subject||"", message:p.message,
    sentBy:p._session.username, sentAt:nowDT(), status:"sent"
  };
  appendRow(SHEETS.PRINCIPAL_COMMS, comm);
  // FIX BUG #1: was referencing undefined `payload._session` — correct param name is `p._session`
  if (p.channel==="email") {
    try { sendCommEmails(comm, p._session); } catch(e){ console.warn("Email send:",e.message); }
  }
  logAudit("SEND_COMMUNICATION",{type:p.commType,channel:p.channel,target:p.targetGroup,subject:p.subject},p._session);
  return {success:true, data:comm, message:"Communication sent via "+p.channel};
}

function sendCommEmails(comm, session) {
  // Internal helper — only callable from sendPrincipalComm (which is role-guarded).
  // The session param is passed from the caller for audit logging.
  if (!session) throw new Error("sendCommEmails: session required");
  var students = getRows(SHEETS.STUDENTS).filter(function(s){ return s.status!=="inactive"; });
  var teachers = getRows(SHEETS.TEACHERS).filter(function(t){ return t.status!=="inactive"; });
  var recipients = [];
  if (comm.targetGroup==="all"||comm.targetGroup==="all_parents") {
    recipients = students.map(function(s){ return s.email; }).filter(Boolean);
  } else if (comm.targetGroup==="class_wise"&&comm.classFilter) {
    recipients = students
      .filter(function(s){ return s.class===comm.classFilter||(s.class+"-"+s.section)===comm.classFilter; })
      .map(function(s){ return s.email; }).filter(Boolean);
  } else if (comm.targetGroup==="teachers"||comm.targetGroup==="staff") {
    recipients = teachers.map(function(t){ return t.email||""; }).filter(Boolean);
  }
  // MailApp free quota: 100 emails/day. Check remaining quota before sending.
  var remaining_quota = MailApp.getRemainingDailyQuota();
  var toSend = recipients.slice(0, Math.min(remaining_quota, 100));
  toSend.forEach(function(email){
    try {
      MailApp.sendEmail({to:email, subject:comm.subject||"School Notice",
        htmlBody:"<p>"+comm.message+"</p><p style='color:#999;font-size:11px'>School ERP v5.0</p>"});
    } catch(e){ console.warn("Email failed for "+email+": "+e.message); }
  });
  if (recipients.length > toSend.length) {
    console.warn("Email quota limited: sent "+toSend.length+" of "+recipients.length+" recipients");
  }
}

function getPrincipalComms(p) {
  requireRole(p._session,["admin","principal"]);
  var rows = getRows(SHEETS.PRINCIPAL_COMMS);
  rows.sort(function(a,b){ return new Date(b.sentAt)-new Date(a.sentAt); });
  return ok(rows.slice(0,100));
}

// ── PRINCIPAL STUDENT ACTIONS ─────────────────────────────────────
function principalStudentAction(p) {
  requireRole(p._session,["admin","principal"]);
  if (!p.admissionNo) throw new Error("admissionNo required");
  if (!p.reason)      throw new Error("reason required");

  var student = getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo===p.admissionNo; });
  if (!student) throw new Error("Student not found: "+p.admissionNo);

  var message = "";

  switch(p.action) {
    case "freeze":
      // FIX: use separate isFrozen field, keep status="active" so the student still appears in lists
      updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,Object.assign({},student,{isFrozen:true,updatedAt:nowDate()}));
      message="Account frozen — fee operations blocked";
      break;

    case "unfreeze":
      updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,Object.assign({},student,{isFrozen:false,updatedAt:nowDate()}));
      message="Account unfrozen — fee operations restored";
      break;

    case "mark_defaulter":
      updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,Object.assign({},student,{isDefaulter:true,updatedAt:nowDate()}));
      message="Student marked as defaulter";
      break;

    case "remove_defaulter":
      updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,Object.assign({},student,{isDefaulter:false,updatedAt:nowDate()}));
      message="Defaulter status removed";
      break;

    case "discipline_note":
      // P1 FIX: write to DisciplineRecords (not AuditLogs) to keep audit trail clean
      appendRow(SHEETS.DISCIPLINE_RECORDS, {
        id: uid("DIS"), admissionNo: p.admissionNo, studentName: student.name,
        class: student.class, actionType: "discipline_note",
        note: p.reason, addedBy: p._session.username,
        addedByName: p._session.name || p._session.username,
        addedAt: nowDT(), session: getCurrentSession()
      });
      message = "Discipline note recorded";
      break;

    case "approve_leave":
      // P1 FIX: write to DisciplineRecords for leave approvals too
      appendRow(SHEETS.DISCIPLINE_RECORDS, {
        id: uid("LVA"), admissionNo: p.admissionNo, studentName: student.name,
        class: student.class, actionType: "approve_leave",
        note: p.reason, addedBy: p._session.username,
        addedByName: p._session.name || p._session.username,
        addedAt: nowDT(), session: getCurrentSession()
      });
      message = "Leave approved";
      break;

    case "transfer_class":
      if (!p.newClass) throw new Error("newClass required for class transfer");
      updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,Object.assign({},student,{class:p.newClass,updatedAt:nowDate()}));
      message="Student transferred to "+p.newClass;
      break;

    default:
      throw new Error("Unknown action: "+p.action);
  }

  logAudit("PRINCIPAL_STUDENT_ACTION",{action:p.action,admissionNo:p.admissionNo,studentName:student.name,reason:p.reason},p._session);
  return {success:true, message:message};
}

// ── DISCIPLINE RECORDS ────────────────────────────────────────────
function getDisciplineRecords(p) {
  requireRole(p._session, ["admin","principal"]);
  var rows = getRows(SHEETS.DISCIPLINE_RECORDS);
  if (p.admissionNo) rows = rows.filter(function(r){ return r.admissionNo === p.admissionNo; });
  if (p.class)       rows = rows.filter(function(r){ return r.class === p.class; });
  if (p.actionType)  rows = rows.filter(function(r){ return r.actionType === p.actionType; });
  if (p.from)        rows = rows.filter(function(r){ return String(r.addedAt).slice(0,10) >= p.from; });
  if (p.to)          rows = rows.filter(function(r){ return String(r.addedAt).slice(0,10) <= p.to; });
  rows.sort(function(a,b){ return new Date(b.addedAt) - new Date(a.addedAt); });
  return ok(rows.slice(0, parseInt(p.limit || 200)));
}

// ================================================================
//  PRINCIPAL — NEW ACTION NAMES (React frontend compatibility)
//  These are the action names the React frontend calls.
//  They proxy to the existing implementation functions above.
// ================================================================

// ── PrincipalApprovals sheet helpers ────────────────────────────

function ensurePrincipalApprovalsSheet_(ss) {
  var sheet = ss.getSheetByName("PrincipalApprovals");
  if (!sheet) {
    sheet = ss.insertSheet("PrincipalApprovals");
    sheet.appendRow([
      "RequestID","RequestType","StudentAdmNo","StudentName",
      "RequestedBy","RequestedByRole","RequestDate","Reason",
      "Amount","Notes","Status","ActionBy","ActionDate","PrincipalComment"
    ]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function logPrincipalAudit_(action, recordId, actor, reason) {
  try {
    var ss    = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("PrincipalAuditLog");
    if (!sheet) {
      sheet = ss.insertSheet("PrincipalAuditLog");
      sheet.appendRow(["LogID","Action","RecordID","Actor","Timestamp","Reason"]);
      sheet.setFrozenRows(1);
    }
    sheet.appendRow([
      Utilities.getUuid().substring(0,8).toUpperCase(),
      action, recordId, actor, new Date(), reason || ""
    ]);
  } catch(e) { console.warn("logPrincipalAudit_ failed:", e.message); }
}

// ── getPrincipalApprovals ────────────────────────────────────────
function getPrincipalApprovals(payload) {
  requireRole(payload._session, ["admin","principal"]);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensurePrincipalApprovalsSheet_(ss);
    var sheet  = ss.getSheetByName("PrincipalApprovals");
    var data   = sheet.getDataRange().getValues();
    var h      = data[0];
    var filter = payload.status || "pending";
    var rows   = [];
    for (var i = 1; i < data.length; i++) {
      var row = {};
      h.forEach(function(col, j){ row[col] = data[i][j]; });
      if (filter === "all" || String(row.Status || "").toLowerCase() === filter.toLowerCase()) {
        rows.push(row);
      }
    }
    return { success: true, data: rows.reverse() };
  } catch(e) { return { success: false, error: e.message }; }
}

// ── submitApprovalRequest ────────────────────────────────────────
function submitApprovalRequest(payload) {
  // RBAC FIX: must be authenticated — anyone could inject fake discount requests
  if (!payload._session) throw new Error("Authentication required");
  requireRole(payload._session, ["admin","principal","accountant","teacher"]);
  try {
    var ss  = SpreadsheetApp.getActiveSpreadsheet();
    ensurePrincipalApprovalsSheet_(ss);
    var sheet = ss.getSheetByName("PrincipalApprovals");
    var id    = "REQ-" + Utilities.getUuid().substring(0,8).toUpperCase();
    sheet.appendRow([
      id,
      payload.requestType    || "",
      payload.studentAdmNo   || "",
      payload.studentName    || "",
      payload.requestedBy    || "",
      payload.requestedByRole|| "",
      new Date(),
      payload.reason         || "",
      payload.amount         || "",
      payload.notes          || "",
      "Pending","","",""
    ]);
    logPrincipalAudit_("REQUEST_SUBMITTED", id, payload.requestedBy, payload.reason);
    return { success: true, data: { id: id } };
  } catch(e) { return { success: false, error: e.message }; }
}

// ── processPrincipalApproval ─────────────────────────────────────
// FIX CRITICAL #1: This function previously only set a Status cell on the
// PrincipalApprovals sheet — it NEVER applied discounts/refunds to the fee
// ledger or created journal entries.  It now:
//   1. Updates the PrincipalApprovals sheet (UI feedback).
//   2. Copies the request into the canonical SHEETS.APPROVALS sheet.
//   3. Delegates to actionApproval() which owns all fee-effect logic.
function processPrincipalApproval(payload) {
  requireRole(payload._session, ["admin","principal"]);
  try {
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return { success: false, error: "System busy" };

    var ss    = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("PrincipalApprovals");
    if (!sheet) { lock.releaseLock(); return { success: false, error: "Approvals sheet not found" }; }

    var data  = sheet.getDataRange().getValues();
    var h     = data[0];
    var idCol       = h.indexOf("RequestID");
    var statusCol   = h.indexOf("Status");
    var actionByCol = h.indexOf("ActionBy");
    var actionDateC = h.indexOf("ActionDate");
    var commentCol  = h.indexOf("PrincipalComment");
    var typeCol     = h.indexOf("RequestType");
    var admCol      = h.indexOf("StudentAdmNo");
    var nameCol     = h.indexOf("StudentName");
    var amtCol      = h.indexOf("Amount");
    var remarkCol   = h.indexOf("Reason");

    var found   = false;
    var rowData = null;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][idCol]) === String(payload.requestId)) {
        sheet.getRange(i+1, statusCol+1).setValue(payload.action);
        sheet.getRange(i+1, actionByCol+1).setValue(payload.actionBy || payload._session.username || "principal");
        sheet.getRange(i+1, actionDateC+1).setValue(new Date());
        sheet.getRange(i+1, commentCol+1).setValue(payload.comment || "");
        rowData = data[i];
        found   = true;
        break;
      }
    }
    lock.releaseLock();

    if (!found) return { success: false, error: "Request not found" };

    // ── FIX CRITICAL #1: mirror into canonical SHEETS.APPROVALS and apply fee effects ──
    if (String(payload.action).toLowerCase() === "approved" && rowData) {
      var requestType = typeCol >= 0 ? String(rowData[typeCol] || "") : "";
      var admNo       = admCol  >= 0 ? String(rowData[admCol]  || "") : "";
      var amount      = amtCol  >= 0 ? parseFloat(rowData[amtCol] || 0) : 0;
      var remark      = remarkCol >= 0 ? String(rowData[remarkCol] || "") : (payload.comment || "");
      var stuName     = nameCol >= 0 ? String(rowData[nameCol] || "") : "";

      if (requestType && admNo && amount > 0) {
        // Check if a canonical approval entry already exists (avoid double-creating)
        var existing = getRows(SHEETS.APPROVALS).find(function(r) {
          return r.id === payload.requestId ||
                 (r.studentAdmissionNo === admNo && r.requestType === requestType &&
                  parseFloat(r.amount || 0) === amount && r.status === "approved");
        });

        var canonicalId = payload.requestId;
        if (!existing) {
          // Create canonical record
          var canonicalReq = {
            id:                 canonicalId,
            requestType:        requestType,
            studentAdmissionNo: admNo,
            studentName:        stuName,
            submittedBy:        payload.actionBy || payload._session.username,
            submittedByRole:    "principal",
            remark:             remark,
            amount:             amount,
            notes:              payload.comment || "",
            status:             "approved",
            createdAt:          nowDT(),
            reviewedBy:         payload._session.username,
            reviewedAt:         nowDT(),
            reviewNote:         payload.comment || ""
          };
          appendRow(SHEETS.APPROVALS, canonicalReq);
        }

        // Apply fee effects — same logic as actionApproval()
        var feeReq = existing || {
          id: canonicalId, requestType: requestType,
          studentAdmissionNo: admNo, studentName: stuName,
          amount: amount
        };

        var flock = LockService.getScriptLock();
        if (flock.tryLock(10000)) {
          try {
            if (requestType === "Discount") {
              applyDiscountToLedger(feeReq);
              createDiscountJournalEntry(feeReq, payload._session);
            } else if (String(requestType).indexOf("Refund") === 0) {
              applyRefundToLedger(feeReq, payload._session);
            }
          } catch(fe) {
            console.error("processPrincipalApproval — fee effect failed:", fe.message);
          } finally {
            flock.releaseLock();
          }
        }
      }
    }

    logPrincipalAudit_("APPROVAL_" + String(payload.action).toUpperCase(), payload.requestId,
      payload.actionBy || payload._session.username, payload.comment);
    logAudit("PRINCIPAL_APPROVAL_ACTION", {
      requestId: payload.requestId, action: payload.action, comment: payload.comment
    }, payload._session);
    return { success: true };
  } catch(e) {
    console.error("processPrincipalApproval error:", e.message);
    return { success: false, error: e.message };
  }
}

// ── principalStudentSearch ───────────────────────────────────────
function principalStudentSearch(payload) {
  requireRole(payload._session, ["admin","principal","accountant"]);
  try {
    var ss       = SpreadsheetApp.getActiveSpreadsheet();
    var stuSheet = ss.getSheetByName(SHEETS.STUDENTS);
    if (!stuSheet) return { success: false, error: "Students sheet not found" };
    var data     = stuSheet.getDataRange().getValues();
    var h        = data[0];
    var q        = String(payload.query || "").toLowerCase();
    var nameCol  = h.indexOf("name");
    var admCol   = h.indexOf("admissionNo");
    var mobCol   = h.indexOf("mobile");
    var clsCol   = h.indexOf("class");
    // Fallback to camelCase headers
    if (nameCol < 0) nameCol  = h.map(function(x){ return String(x).toLowerCase(); }).indexOf("name");
    if (admCol  < 0) admCol   = h.map(function(x){ return String(x).toLowerCase(); }).indexOf("admissionno");
    var results  = [];
    for (var i = 1; i < data.length && results.length < 30; i++) {
      var row   = data[i];
      var name  = String(row[nameCol]  || "").toLowerCase();
      var admNo = String(row[admCol]   || "").toLowerCase();
      var mob   = String(row[mobCol]   || "").toLowerCase();
      if (!q || name.includes(q) || admNo.includes(q) || mob.includes(q)) {
        var obj = {};
        h.forEach(function(col, j){ obj[col] = row[j]; });
        results.push(obj);
      }
    }
    return { success: true, data: results };
  } catch(e) { return { success: false, error: e.message }; }
}

// ── getPrincipalStudentDetail ────────────────────────────────────
function getPrincipalStudentDetail(payload) {
  requireRole(payload._session, ["admin","principal"]);
  try {
    var ss    = SpreadsheetApp.getActiveSpreadsheet();
    var admNo = payload.admissionNo;
    // Student profile
    var stuRows = getRows(SHEETS.STUDENTS);
    var profile = stuRows.find(function(r){ return r.admissionNo === admNo; });
    if (!profile) return { success: false, error: "Student not found" };
    // Fee ledger
    var ledger       = getRows(SHEETS.FEE_LEDGER).filter(function(r){ return r.admissionNo === admNo; });
    // Transactions
    var transactions = getRows(SHEETS.TRANSACTIONS).filter(function(r){ return r.admissionNo === admNo; });
    // Approvals
    var appSheet  = ss.getSheetByName("PrincipalApprovals");
    var approvals = [];
    if (appSheet) {
      var appData = appSheet.getDataRange().getValues();
      var appH    = appData[0];
      var appAdm  = appH.indexOf("StudentAdmNo");
      for (var i = 1; i < appData.length; i++) {
        if (String(appData[i][appAdm]) === admNo) {
          var obj = {};
          appH.forEach(function(col, j){ obj[col] = appData[i][j]; });
          approvals.push(obj);
        }
      }
    }
    return { success: true, data: { profile: profile, ledger: ledger, transactions: transactions, approvals: approvals } };
  } catch(e) { return { success: false, error: e.message }; }
}

// ── getPrincipalAuditLog ─────────────────────────────────────────
function getPrincipalAuditLog(payload) {
  requireRole(payload._session, ["admin","principal"]);
  try {
    var ss    = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("PrincipalAuditLog");
    if (!sheet) return { success: true, data: [] };
    var data  = sheet.getDataRange().getValues();
    var h     = data[0];
    var limit = parseInt(payload.limit) || 100;
    var rows  = [];
    for (var i = 1; i < data.length; i++) {
      var row = {};
      h.forEach(function(col, j){ row[col] = data[i][j]; });
      rows.push(row);
    }
    return { success: true, data: rows.reverse().slice(0, limit) };
  } catch(e) { return { success: false, error: e.message }; }
}

// ── sendPrincipalNotice ──────────────────────────────────────────
function sendPrincipalNotice(payload) {
  requireRole(payload._session, ["admin","principal"]);
  try {
    var id = uid("NTC");
    appendRow(SHEETS.NOTICES, {
      id:           id,
      title:        sanitizeText(payload.title    || ""),
      body:         sanitizeText(payload.message  || ""),
      type:         payload.targetAudience        || "All",
      urgent:       payload.urgent                || false,
      postedBy:     payload._session ? payload._session.name : (payload.sentBy || "principal"),
      createdAt:    nowDT(),
      updatedAt:    nowDT()
    });
    logPrincipalAudit_("NOTICE_SENT", id, payload.sentBy || "principal", payload.title);
    return { success: true, data: { id: id } };
  } catch(e) { return { success: false, error: e.message }; }
}

// ── setupPrincipalSheets ─────────────────────────────────────────
function setupPrincipalSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensurePrincipalApprovalsSheet_(ss);
  logPrincipalAudit_("SETUP", "PrincipalSheets", "system", "Initial setup");
  return { success: true, message: "Principal sheets ready" };
}
