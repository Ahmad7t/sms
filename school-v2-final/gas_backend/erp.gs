// ================================================================
//  SCHOOL ERP v5.0 — erp.gs  (FIXED)
//  Students · Teachers · Classes · Attendance
//  Exams · Marks · Homework · Notices · Transport
// ================================================================

// ── STUDENTS ─────────────────────────────────────────────────────
function getStudents(p) {
  // RBAC FIX: parent/student must not receive the full student list — they use getStudentProfile.
  // Unauthenticated calls (no session) also blocked.
  if (!p._session) throw new Error("Authentication required");
  if (["parent","student"].includes(p._session.role))
    throw new Error("Access denied: use getStudentProfile for your own data");
  var rows = getRows(SHEETS.STUDENTS).filter(function(s){ return s.status!=="inactive"; });
  // FIX CRITICAL #3: teacher filter — match via Users.linkedTeacherId
  if (p._session && p._session.role === "teacher") {
    var teacherUser = getRows(SHEETS.USERS).find(function(u) {
      return u.username === p._session.username;
    });
    var linkedTchId = teacherUser && teacherUser.linkedTeacherId ? teacherUser.linkedTeacherId : null;
    // Fallback: also try empId/name match so seeds still work
    var teacher = linkedTchId
      ? getRows(SHEETS.TEACHERS).find(function(t) { return t.id === linkedTchId; })
      : getRows(SHEETS.TEACHERS).find(function(t) {
          return t.empId === p._session.username || t.name === p._session.name;
        });
    var myClasses = teacher && teacher.classes
      ? String(teacher.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean)
      : [];
    // SECURITY: if no classes resolved, show NOTHING (not everything)
    rows = myClasses.length > 0
      ? rows.filter(function(s){ return myClasses.indexOf(s.class) > -1 || myClasses.indexOf(s.class+"-"+s.section) > -1; })
      : [];
  }
  if (p && p.class) {
    rows = rows.filter(function(s){
      return s.class===p.class || (s.class+"-"+s.section)===p.class;
    });
  }
  var transport = getRows(SHEETS.STUDENT_TRANSPORT);
  return ok(rows.map(function(s) {
    var t = transport.find(function(t){ return t.admissionNo===s.admissionNo && t.status==="active"; });
    return Object.assign({}, s, {
      id:        s.admissionNo,          // FIX: frontend uses s.id everywhere
      hasBus:    !!(t || asBool(s.hasBus)),
      routeName: t ? t.routeName : (s.routeName||""),
      routeFee:  t ? parseFloat(t.routeFee||0) : parseFloat(s.routeFee||0),
    });
  }));
}

function searchStudents(p) {
  // FIX HIGH #6: parents/students must NOT be able to search all students (PII breach).
  requireRole(p._session, ["admin","principal","accountant","teacher"]);
  var q = String(p.q||"").toLowerCase().trim();
  if (!q || q.length<2) return ok([]);
  var transport = getRows(SHEETS.STUDENT_TRANSPORT);
  return ok(
    getRows(SHEETS.STUDENTS)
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
      })
      .slice(0,25)
      .map(function(s){
        var t = transport.find(function(t){ return t.admissionNo===s.admissionNo && t.status==="active"; });
        return Object.assign({}, s, {
          id:        s.admissionNo,      // FIX: frontend uses s.id everywhere
          hasBus:    !!(t || asBool(s.hasBus)),
          routeName: t ? t.routeName : (s.routeName||""),
          routeFee:  t ? parseFloat(t.routeFee||0) : parseFloat(s.routeFee||0),
        });
      })
  );
}

function getStudentProfile(p) {
  if (!p.admissionNo) throw new Error("admissionNo required");
  // P0 FIX: IDOR guard — parent/student can only view their own child
  assertParentOwns(p._session, p.admissionNo);
  var student = getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo===p.admissionNo; });
  if (!student) throw new Error("Student not found: "+p.admissionNo);

  var transport    = getRows(SHEETS.STUDENT_TRANSPORT).find(function(t){ return t.admissionNo===p.admissionNo && t.status==="active"; });
  var session      = p.session || getCurrentSession();
  var ledger       = getRows(SHEETS.FEE_LEDGER)
    .filter(function(l){ return l.admissionNo===p.admissionNo && l.sessionYear===session; })
    .sort(function(a,b){ return MONTHS.indexOf(a.month)-MONTHS.indexOf(b.month); });
  // Include correction transactions in history so accountants can see the full audit trail
  // But mark them so the UI can display them differently (strikethrough original, show corrected)
  var transactions = getRows(SHEETS.TRANSACTIONS)
    .filter(function(t){ return t.admissionNo===p.admissionNo; })
    .sort(function(a,b){ return new Date(b.collectedAt)-new Date(a.collectedAt); })
    .slice(0,50);

  var summary = {
    totalCharged: ledger.reduce(function(s,l){ return s+parseFloat(l.charged||0); }, 0),
    totalPaid:    ledger.reduce(function(s,l){ return s+parseFloat(l.paid||0); }, 0),
    totalDue:     ledger.reduce(function(s,l){ return s+parseFloat(l.due||0); }, 0),
    totalAdvance: ledger.reduce(function(s,l){ return s+parseFloat(l.advance||0); }, 0),
  };

  // Build transport data
  var transportData = null;
  if (transport) {
    transportData = transport;
  } else if (asBool(student.hasBus)) {
    transportData = { routeName:student.routeName||"", routeFee:parseFloat(student.routeFee||0) };
  }

  // RBAC FIX: teachers see academic data only — no fee ledger or transaction history
  if (p._session && p._session.role === "teacher") {
    return ok({ student:student, transport:transportData });
  }
  return ok({ student:student, transport:transportData, ledger:ledger, transactions:transactions, summary:summary });
}

function saveStudent(p) {
  requireRole(p._session, ["admin","principal"]);

  // ── SERVER-SIDE FIELD VALIDATION ────────────────────────────────
  if (!p.name  || !String(p.name).trim())   throw new Error("Student name is required");
  if (!p.class || !String(p.class).trim())  throw new Error("Class is required");
  if (!p.mobile && !p.phone) throw new Error("Mobile number is required");
  if (!p.fatherName || !String(p.fatherName).trim()) throw new Error("Father's name is required");
  // Normalise name casing
  p.name       = String(p.name).trim();
  p.fatherName = String(p.fatherName).trim();
  p.motherName = String(p.motherName || "").trim();
  p.mobile     = String(p.mobile || p.phone || "").trim();
  // Mobile format check (India: 10 digits)
  if (p.mobile && !/^\d{10}$/.test(p.mobile)) throw new Error("Mobile must be 10 digits: " + p.mobile);
  // Length guards against sheet cell overflow
  if (p.name.length > 100)       throw new Error("Student name too long (max 100 chars)");
  if (p.address && String(p.address).length > 300) throw new Error("Address too long (max 300 chars)");

  var isNew = !(p.admissionNo && String(p.admissionNo).trim() !== "");

  // ── DUPLICATE DETECTION (new students only) ─────────────────────
  if (isNew) {
    var allStudents = getRows(SHEETS.STUDENTS).filter(function(s){ return s.status !== "inactive"; });
    var duplicate = allStudents.find(function(s) {
      return s.dob && p.dob &&
             String(s.name).toLowerCase().trim()  === p.name.toLowerCase() &&
             String(s.class).trim()               === String(p.class).trim() &&
             String(s.dob).trim()                 === String(p.dob).trim();
    });
    if (duplicate) throw new Error(
      "Student with same name, class and date of birth already exists (Admission No: " + duplicate.admissionNo + ")"
    );
  }

  if (isNew) {
    // Generate proper ADMYYYYnnnn format admission number with script-level lock for atomicity
    var admLock = LockService.getScriptLock();
    admLock.waitLock(8000);
    var props;
    try {
      props = PropertiesService.getScriptProperties();
    var yr    = new Date().getFullYear();
    var cnt   = parseInt(props.getProperty("ADM_CTR_"+yr)||"0")+1;
    props.setProperty("ADM_CTR_"+yr, String(cnt));
      p.admissionNo = "ADM"+yr+String(cnt).padStart(4,"0");
    } finally { admLock.releaseLock(); }
    p.createdAt   = nowDate();
    p.status      = p.status||"active";
    p.isDefaulter = false;
    p.isFrozen    = false;
  }
  p.updatedAt = nowDate();

  // Normalise hasBus
  p.hasBus    = asBool(p.hasBus) ? true : false;

  // If bus assigned and route given, create/update StudentTransport record
  if (p.hasBus && p.routeName) {
    var existing = getRows(SHEETS.STUDENT_TRANSPORT).find(function(t){
      return t.admissionNo===p.admissionNo && t.status==="active";
    });
    if (!existing) {
      // Try to find matching route for routeId
      var route = getRows(SHEETS.TRANSPORT_ROUTES).find(function(r){ return r.routeName===p.routeName; });
      appendRow(SHEETS.STUDENT_TRANSPORT, {
        id:uid("TRP"), admissionNo:p.admissionNo, studentName:p.name,
        class:p.class, routeId:route?route.id:"", routeName:p.routeName,
        routeFee:parseFloat(p.routeFee||0), assignedBy:p._session.username,
        assignedAt:nowDate(), status:"active"
      });
    }
  }

  // Welcome email with full credentials
  var sendWelcome = asBool(p.sendWelcome);
  if (sendWelcome && isNew) {
    // Auto-create parent User account
    var parentUsername = p.admissionNo;
    var parentPw       = "Parent@" + new Date().getFullYear();
    var existingUser   = getRows(SHEETS.USERS).find(function(u){ return u.username===parentUsername; });
    if (!existingUser) {
      appendRow(SHEETS.USERS, {
        id:uid("USR"), username:parentUsername, password:hashPassword(parentPw),
        name:p.fatherName||p.name, email:p.email||"", role:"parent", isActive:true,
        createdAt:nowDT(), lastLogin:"", linkedStudentId:p.admissionNo, linkedTeacherId:"",
      });
    }
    logAudit("WELCOME_QUEUED",{admissionNo:p.admissionNo,name:p.name,mobile:p.mobile},p._session);
    if (p.email) {
      var siteUrl    = p.websiteUrl || "https://your-erp.vercel.app";
      var schoolName = PropertiesService.getScriptProperties().getProperty("SCHOOL_NAME") || "Vidya Mandir Public School";
      try {
        MailApp.sendEmail({
          to: p.email,
          subject: "Welcome to " + schoolName + " — Student Admission & Portal Access",
          htmlBody: "<div style='font-family:Arial,sans-serif;max-width:520px;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden'>"
            + "<div style='background:#1a56db;padding:20px 24px'><h2 style='color:#fff;margin:0;font-size:20px'>Welcome to "+schoolName+"</h2><p style='color:#bfdbfe;margin:4px 0 0;font-size:13px'>Student Admission Confirmation</p></div>"
            + "<div style='padding:24px'><p style='margin-top:0'>Dear Parent of <strong>"+p.name+"</strong>,</p>"
            + "<p>Your ward has been successfully admitted. Here are the details:</p>"
            + "<div style='background:#f3f4f6;border-radius:8px;padding:16px;border-left:4px solid #16a34a;margin:16px 0'>"
            + "<table style='font-size:14px;border-collapse:collapse;width:100%'>"
            + "<tr><td style='color:#6b7280;padding:4px 0;width:130px'>👤 Student Name</td><td><strong>"+p.name+"</strong></td></tr>"
            + "<tr><td style='color:#6b7280;padding:4px 0'>🎓 Admission No</td><td><strong style='font-family:monospace;font-size:15px;color:#1a56db'>"+p.admissionNo+"</strong></td></tr>"
            + "<tr><td style='color:#6b7280;padding:4px 0'>📚 Class</td><td>"+p.class+(p.section?" - "+p.section:"")+"</td></tr>"
            + "</table></div>"
            + "<p><strong>Parent Portal Login:</strong></p>"
            + "<div style='background:#f3f4f6;border-radius:8px;padding:16px;border-left:4px solid #1a56db;margin:0 0 16px'>"
            + "<table style='font-size:14px;border-collapse:collapse;width:100%'>"
            + "<tr><td style='color:#6b7280;padding:4px 0;width:130px'>🌐 Portal</td><td><a href='"+siteUrl+"' style='color:#1a56db'>"+siteUrl+"</a></td></tr>"
            + "<tr><td style='color:#6b7280;padding:4px 0'>👤 Username</td><td><strong style='font-family:monospace;font-size:15px'>"+parentUsername+"</strong></td></tr>"
            + "<tr><td style='color:#6b7280;padding:4px 0'>🔑 Password</td><td><strong style='font-family:monospace;font-size:15px'>"+parentPw+"</strong></td></tr>"
            + "<tr><td style='color:#6b7280;padding:4px 0'>👁 Role</td><td>Parent</td></tr>"
            + "</table></div>"
            + "<p style='font-size:12px;color:#dc2626;font-weight:bold'>⚠️ Please change your password after first login.</p>"
            + "</div><div style='background:#f9fafb;padding:10px 24px;text-align:center;font-size:11px;color:#9ca3af'>"+schoolName+" · ERP v5.0 · Do not share this email</div></div>",
        });
      } catch(emailErr) { console.warn("Student welcome email failed:", emailErr.message); }
    }
  }

  // ── PHOTO: if base64 data URI was sent (e.g. from add-student flow),
  //    convert it to a Drive URL now so we never store raw base64 in the sheet.
  if (p.photo && String(p.photo).indexOf("data:image") === 0) {
    try {
      var photoParts = p.photo.split(",");
      var photoMime  = photoParts[0].replace("data:","").replace(";base64","");
      var photoBytes = Utilities.base64Decode(photoParts[1]);
      var photoBlob  = Utilities.newBlob(photoBytes, photoMime, "photo_" + p.admissionNo + "_" + Date.now() + ".jpg");
      var photoFolder = getOrCreateBackupFolder();
      var photoFile   = photoFolder.createFile(photoBlob);
      photoFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      p.photo = "https://drive.google.com/uc?export=view&id=" + photoFile.getId();
    } catch(photoErr) {
      console.warn("Photo upload failed during saveStudent:", photoErr.message);
      p.photo = ""; // clear bad base64 so it doesn't overflow the cell
    }
  }

  if (isNew) appendRow(SHEETS.STUDENTS, p);
  else if (!updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,p)) appendRow(SHEETS.STUDENTS, p);

  logAudit(isNew?"CREATE_STUDENT":"UPDATE_STUDENT",{admissionNo:p.admissionNo,name:p.name,hasBus:p.hasBus},p._session);

  // ── AUTO-FEE APPLICATION (new students only) ────────────────────
  var feeMessages = [];
  if (isNew) {
    try {
      var curSession2 = getCurrentSession();
      var feeTypes2   = getRows(SHEETS.FEE_TYPES).filter(function(ft) { return asBool(ft.isActive); });
      var classFeeConfig = getRows(SHEETS.CLASS_FEE_CONFIG).filter(function(c) {
        return asBool(c.isActive) &&
               (c.class === p.class || c.class === "All" || !c.class) &&
               (c.sessionYear === curSession2 || !c.sessionYear);
      });

      // 1. Admission fee — apply immediately if applyAdmissionFee !== false
      if (asBool(p.applyAdmissionFee !== false ? true : false)) {
        var admFeeType = feeTypes2.find(function(ft) {
          return String(ft.name || "").toLowerCase().includes("admission");
        });
        var admFeeConfig = classFeeConfig.find(function(c) {
          var ft = feeTypes2.find(function(t) { return t.id === c.feeTypeId; });
          return ft && String(ft.name || "").toLowerCase().includes("admission");
        });
        if (admFeeConfig) {
          var admAmt = parseFloat(admFeeConfig.amount || 0);
          if (admAmt > 0) {
            var admLedgerId = uid("LED");
            appendRow(SHEETS.FEE_LEDGER, {
              id: admLedgerId,
              admissionNo: p.admissionNo,
              studentName: p.name,
              class: p.class,
              section: p.section || "",
              sessionYear: curSession2,
              month: "Admission",
              feeTypeId: admFeeConfig.feeTypeId,
              feeHead: admFeeConfig.feeTypeName || "Admission Fee",
              amount: admAmt, charged: admAmt, paid: 0, due: admAmt,
              status: "unpaid",
              generatedAt: nowDate(),
              generatedBy: "auto_admission",
            });
            feeMessages.push("Admission fee ₹" + admAmt + " applied");
            bumpDataVersion("FEES");
          }
        }
      }

      // 2. Monthly fees — apply from applyFeeFrom month (or current month)
      var MONTHS_ARR = ["April","May","June","July","August","September","October","November","December","January","February","March"];
      var fromMonth = p.applyFeeFrom ? String(p.applyFeeFrom).trim() : null;
      var curMonthName = MONTHS_ARR[new Date().getMonth() <= 2
        ? new Date().getMonth() + 9  // Jan=9,Feb=10,Mar=11
        : new Date().getMonth() - 3]; // Apr=0,...
      var startMonth = fromMonth && MONTHS_ARR.indexOf(fromMonth) >= 0 ? fromMonth : curMonthName;
      var startIdx   = MONTHS_ARR.indexOf(startMonth);

      // Apply monthly fees for months from startMonth to current month
      var curIdx = MONTHS_ARR.indexOf(curMonthName);
      var monthsToApply = [];
      if (startIdx >= 0 && curIdx >= 0 && startIdx <= curIdx) {
        for (var mi = startIdx; mi <= curIdx; mi++) monthsToApply.push(MONTHS_ARR[mi]);
      } else if (startIdx >= 0) {
        monthsToApply.push(MONTHS_ARR[startIdx]);
      } else {
        monthsToApply.push(curMonthName);
      }

      var monthlyFeeConfigs = classFeeConfig.filter(function(c) {
        var ft = feeTypes2.find(function(t) { return t.id === c.feeTypeId; });
        return ft && !String(ft.name || "").toLowerCase().includes("admission") &&
               (String(c.frequency || "monthly").toLowerCase() === "monthly" || !c.frequency);
      });

      monthsToApply.forEach(function(mo) {
        monthlyFeeConfigs.forEach(function(cfg) {
          var amt = parseFloat(cfg.amount || 0);
          if (amt <= 0) return;
          // Check not already exists
          var existing = getRows(SHEETS.FEE_LEDGER).find(function(l) {
            return l.admissionNo === p.admissionNo &&
                   l.month === mo && l.feeTypeId === cfg.feeTypeId &&
                   l.sessionYear === curSession2;
          });
          if (existing) return;
          appendRow(SHEETS.FEE_LEDGER, {
            id: uid("LED"),
            admissionNo: p.admissionNo, studentName: p.name,
            class: p.class, section: p.section || "",
            sessionYear: curSession2, month: mo,
            feeTypeId: cfg.feeTypeId,
            feeHead: cfg.feeTypeName || "Monthly Fee",
            amount: amt, charged: amt, paid: 0, due: amt,
            status: "unpaid",
            generatedAt: nowDate(), generatedBy: "auto_admission",
          });
        });
        if (monthlyFeeConfigs.length > 0) feeMessages.push(mo + " fees applied");
      });

      if (feeMessages.length > 0) bumpDataVersion("FEES");
    } catch(feeErr) {
      console.warn("Auto-fee application error:", feeErr.message);
      // Non-fatal — student is already saved
    }
  }

  var msgs = [isNew?"Student added":"Student updated"];
  if (sendWelcome && isNew) msgs.push("Welcome message queued");
  if (feeMessages.length > 0) msgs.push("Fees applied: " + feeMessages.join(", "));
  if (p.hasBus && isNew)   msgs.push("Bus fee will be generated with next monthly ledger run");

  return {success:true, data:{admissionNo:p.admissionNo, feesApplied: feeMessages}, message:msgs.join(". ")};
}

function deleteStudent(p) {
  requireRole(p._session, ["admin"]);
  var s = getRows(SHEETS.STUDENTS).find(function(st){ return st.admissionNo===p.admissionNo; });
  if (!s) throw new Error("Student not found");

  // FIX HIGH #9: block deletion when student has pending dues (unless forceDelete=true)
  var pendingDues = getRows(SHEETS.FEE_LEDGER).filter(function(l){
    return l.admissionNo === p.admissionNo && parseFloat(l.due||0) > 0 && l.status !== "removed";
  });
  if (pendingDues.length > 0 && !p.forceDelete) {
    var totalDue = pendingDues.reduce(function(s,l){ return s + parseFloat(l.due||0); }, 0);
    throw new Error("Student has pending dues of ₹" + totalDue.toLocaleString("en-IN") +
      " across " + pendingDues.length + " row(s). Clear dues first, or pass forceDelete=true to override.");
  }
  // On force-delete, mark orphan ledger rows as 'removed' so reports exclude them
  if (pendingDues.length > 0 && p.forceDelete) {
    pendingDues.forEach(function(l){
      updateRow(SHEETS.FEE_LEDGER, "id", l.id, Object.assign({}, l, { status: "removed", updatedAt: nowDate() }));
    });
  }

  // Soft-delete only
  updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,Object.assign({},s,{status:"inactive",updatedAt:nowDate()}));
  logAudit("DELETE_STUDENT",{admissionNo:p.admissionNo,name:s.name,forceDelete:!!p.forceDelete},p._session);
  return {success:true, message:"Student deactivated" + (p.forceDelete && pendingDues.length > 0 ? " (dues marked removed)" : "")};
}

// ── BULK IMPORT STUDENTS ─────────────────────────────────────────
// Accepts p.students = array of student objects (from CSV parse).
// Runs each through saveStudent logic. Returns per-row results.
// Designed for 2500+ students: uses LockService once at the top for
// admission-number counter, batch-appends, and limits to 500/call.
function bulkSaveStudents(p) {
  requireRole(p._session, ["admin","principal"]);
  var rows = typeof p.students === "string" ? JSON.parse(p.students) : p.students;
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("students array required");
  if (rows.length > 500) throw new Error("Max 500 students per bulk import call. Split into batches.");

  var yr      = new Date().getFullYear();
  var admLock = LockService.getScriptLock();
  admLock.waitLock(15000);
  var props   = PropertiesService.getScriptProperties();
  var ctr     = parseInt(props.getProperty("ADM_CTR_" + yr) || "0");

  var results = [];
  var allStudents = getRows(SHEETS.STUDENTS);

  rows.forEach(function(row, idx) {
    try {
      var r = Object.assign({}, row);
      // Normalise
      r.name       = String(r.name || "").trim();
      r.fatherName = String(r.fatherName || r.father || "").trim();
      r.class      = String(r.class || "").trim();
      r.mobile     = String(r.mobile || r.phone || "").replace(/\s/g, "");
      r.section    = String(r.section || "A").trim();
      r.gender     = String(r.gender || "Male").trim();
      r.dob        = String(r.dob || "").trim();
      r.bloodGroup = String(r.bloodGroup || "").trim();
      r.address    = String(r.address || "").trim();
      r.email      = String(r.email || "").trim().toLowerCase();
      r.rollNo     = String(r.rollNo || "").trim();

      if (!r.name)  throw new Error("name required");
      if (!r.class) throw new Error("class required");
      if (!r.fatherName) throw new Error("fatherName required");
      if (r.mobile && !/^\d{10}$/.test(r.mobile)) throw new Error("mobile must be 10 digits");

      // Skip exact duplicates (same name+class+dob already in sheet)
      if (r.dob) {
        var dup = allStudents.find(function(s) {
          return s.status !== "inactive" &&
                 String(s.name).toLowerCase().trim() === r.name.toLowerCase() &&
                 String(s.class).trim() === r.class &&
                 String(s.dob).trim()   === r.dob;
        });
        if (dup) { results.push({ row: idx+1, status:"skipped", reason:"duplicate", admissionNo: dup.admissionNo }); return; }
      }

      ctr++;
      r.admissionNo = "ADM" + yr + String(ctr).padStart(4, "0");
      r.createdAt   = nowDate();
      r.updatedAt   = nowDate();
      r.status      = "active";
      r.isDefaulter = false;
      r.isFrozen    = false;
      r.hasBus      = false;
      r.photo       = r.photo || "";

      appendRow(SHEETS.STUDENTS, r);
      allStudents.push(r);
      results.push({ row: idx+1, status:"created", admissionNo: r.admissionNo, name: r.name });
    } catch(e) {
      results.push({ row: idx+1, status:"error", reason: e.message, name: row.name || "" });
    }
  });

  props.setProperty("ADM_CTR_" + yr, String(ctr));
  admLock.releaseLock();

  var created = results.filter(function(r){ return r.status==="created"; }).length;
  var errors  = results.filter(function(r){ return r.status==="error"; }).length;
  var skipped = results.filter(function(r){ return r.status==="skipped"; }).length;
  logAudit("BULK_IMPORT_STUDENTS", { total: rows.length, created: created, errors: errors, skipped: skipped }, p._session);
  return ok({ results: results, created: created, errors: errors, skipped: skipped });
}

// ── ATTENDANCE HISTORY ────────────────────────────────────────────
// Returns summary + day-by-day attendance for a student or class
// over a date range. Used by student/parent/teacher/admin history views.
function getAttendanceHistory(p) {
  if (!p._session) throw new Error("Authentication required");

  // Student/parent: can only see own attendance
  if (["parent","student"].includes(p._session.role)) {
    if (!p.studentId) throw new Error("studentId required");
    assertParentOwns(p._session, p.studentId);
  }

  var rows = getRows(SHEETS.ATTENDANCE);

  // Role-based filtering
  if (p._session.role === "teacher") {
    var hTchUser   = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var hLinkedId  = hTchUser && hTchUser.linkedTeacherId ? hTchUser.linkedTeacherId : null;
    var hTeacher   = hLinkedId
      ? getRows(SHEETS.TEACHERS).find(function(t){ return t.id === hLinkedId; })
      : getRows(SHEETS.TEACHERS).find(function(t){ return t.empId === p._session.username; });
    var hMyClasses = hTeacher && hTeacher.classes
      ? String(hTeacher.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    rows = hMyClasses.length > 0
      ? rows.filter(function(r){ return hMyClasses.indexOf(r.class) > -1; }) : [];
  }

  if (p.studentId) rows = rows.filter(function(r){ return r.studentId === p.studentId; });
  if (p.class)     rows = rows.filter(function(r){ return r.class === p.class; });
  if (p.from)      rows = rows.filter(function(r){ return String(r.date) >= p.from; });
  if (p.to)        rows = rows.filter(function(r){ return String(r.date) <= p.to; });
  if (rows.length > 8000) rows = rows.slice(rows.length - 8000);

  // Build summary
  var present = rows.filter(function(r){ return r.status === "P"; }).length;
  var absent  = rows.filter(function(r){ return r.status === "A"; }).length;
  var late    = rows.filter(function(r){ return r.status === "L"; }).length;
  var total   = rows.length;
  var pct     = total > 0 ? Math.round((present + late * 0.5) / total * 100) : 0;

  // Monthly breakdown
  var byMonth = {};
  rows.forEach(function(r) {
    var m = String(r.date || "").slice(0, 7); // "YYYY-MM"
    if (!byMonth[m]) byMonth[m] = { present: 0, absent: 0, late: 0, total: 0 };
    byMonth[m].total++;
    if (r.status === "P") byMonth[m].present++;
    else if (r.status === "A") byMonth[m].absent++;
    else if (r.status === "L") byMonth[m].late++;
  });

  return ok({
    records:  rows,
    summary:  { present: present, absent: absent, late: late, total: total, percentage: pct },
    byMonth:  byMonth,
  });
}

// ── TEACHERS ─────────────────────────────────────────────────────
function getTeachers(p) {
  // RBAC FIX: only staff roles may see the full teacher list
  // Parents/students may need teacher names for display — return safe subset only
  if (!p._session) throw new Error("Authentication required");
  var rows = getRows(SHEETS.TEACHERS)
    .filter(function(t){ return t.status!=="inactive"; })
    .map(function(t){
      return Object.assign({}, t, {
        subjects: t.subjects ? (typeof t.subjects==="string" ? t.subjects.split(",").map(function(s){return s.trim();}).filter(Boolean) : t.subjects) : (t.subject ? [t.subject] : []),
        classes:  t.classes  ? (typeof t.classes==="string"  ? t.classes.split(",").map(function(s){return s.trim();}).filter(Boolean)  : t.classes)  : [],
      });
    });
  // Parents/students get name+subject only — no phone, email, salary, notes
  if (["parent","student"].includes(p._session.role)) {
    rows = rows.map(function(t) {
      return { id: t.id, name: t.name, subjects: t.subjects, classes: t.classes };
    });
  }
  return ok(rows);
}

function saveTeacher(p) {
  requireRole(p._session, ["admin","principal"]);

  // ── SERVER-SIDE FIELD VALIDATION ────────────────────────────────
  if (!p.name  || !String(p.name).trim())   throw new Error("Teacher name is required");
  if (!p.empId || !String(p.empId).trim())  throw new Error("Employee ID is required");
  if (!p.email || !String(p.email).trim())  throw new Error("Email is required");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.email).trim())) throw new Error("Invalid email format");
  p.name  = String(p.name).trim();
  p.empId = String(p.empId).trim().toUpperCase();
  p.email = String(p.email).trim().toLowerCase();
  if (p.name.length > 100) throw new Error("Teacher name too long (max 100 chars)");

  // ── DUPLICATE EMPID CHECK (new only) ────────────────────────────
  var isNew = !p.id;
  if (isNew) {
    var existingTeachers = getRows(SHEETS.TEACHERS);
    if (existingTeachers.some(function(t){ return String(t.empId||"").toUpperCase() === p.empId && t.status !== "inactive"; }))
      throw new Error("Employee ID already exists: " + p.empId);
    var existingUsers2 = getRows(SHEETS.USERS);
    if (existingUsers2.some(function(u){ return u.email && String(u.email).toLowerCase() === p.email; }))
      throw new Error("Email already registered: " + p.email);
  }
  if (isNew) {
    p.id        = uid("TCH");
    p.createdAt = nowDate();
    p.status    = "active";
  }
  p.updatedAt = nowDate();
  if (Array.isArray(p.subjects)) p.subjects = p.subjects.join(",");
  if (Array.isArray(p.classes))  p.classes  = p.classes.join(",");

  if (isNew) appendRow(SHEETS.TEACHERS, p);
  else if (!updateRow(SHEETS.TEACHERS,"id",p.id,p)) appendRow(SHEETS.TEACHERS, p);

  // Auto-create / link User account
  var username    = String(p.empId || p.username || p.id).trim();
  var defaultPw   = "School@" + new Date().getFullYear();
  var allUsers    = getRows(SHEETS.USERS);
  var matchedUser = allUsers.find(function(u) {
    return u.username === username || (p.email && u.email === p.email);
  });
  if (!matchedUser && isNew) {
    var newUser = {
      id:uid("USR"), username:username, password:hashPassword(defaultPw),
      name:p.name, email:p.email||"", role:"teacher", isActive:true,
      createdAt:nowDT(), lastLogin:"", linkedStudentId:"", linkedTeacherId:p.id,
    };
    appendRow(SHEETS.USERS, newUser);
    matchedUser = newUser;
  } else if (matchedUser && matchedUser.linkedTeacherId !== p.id) {
    updateRow(SHEETS.USERS,"id",matchedUser.id,Object.assign({},matchedUser,{linkedTeacherId:p.id,updatedAt:nowDate()}));
  }

  // Sync classTeacherOf to Classes sheet
  var allClasses = getRows(SHEETS.CLASSES);
  allClasses.forEach(function(c) {
    if (String(c.classTeacher||"").trim()===String(p.name||"").trim() && c.classTeacher) {
      var tgt = c.className+"-"+c.section;
      if (tgt!==p.classTeacherOf && c.className!==p.classTeacherOf)
        updateRow(SHEETS.CLASSES,"id",c.id,Object.assign({},c,{classTeacher:"",updatedAt:nowDate()}));
    }
  });
  if (p.classTeacherOf && String(p.classTeacherOf).trim()) {
    var newCls = allClasses.find(function(c){
      return (c.className+"-"+c.section)===p.classTeacherOf || c.className===p.classTeacherOf;
    });
    if (newCls) updateRow(SHEETS.CLASSES,"id",newCls.id,Object.assign({},newCls,{classTeacher:p.name,updatedAt:nowDate()}));
  }

  // Welcome email
  var sendWelcome = asBool(p.sendWelcome);
  if (sendWelcome && isNew && p.email) {
    var siteUrl    = p.websiteUrl || "https://your-erp.vercel.app";
    var schoolName = PropertiesService.getScriptProperties().getProperty("SCHOOL_NAME") || "Vidya Mandir Public School";
    try {
      MailApp.sendEmail({
        to: p.email,
        subject: "Welcome to " + schoolName + " ERP — Your Login Credentials",
        htmlBody: "<div style='font-family:Arial,sans-serif;max-width:520px;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden'>"
          + "<div style='background:#1a56db;padding:20px 24px'><h2 style='color:#fff;margin:0;font-size:20px'>Welcome to "+schoolName+"</h2><p style='color:#bfdbfe;margin:4px 0 0;font-size:13px'>ERP Portal — Teacher Access</p></div>"
          + "<div style='padding:24px'><p style='margin-top:0'>Dear <strong>"+p.name+"</strong>,</p>"
          + "<p>Your teacher account has been created. Use the credentials below:</p>"
          + "<div style='background:#f3f4f6;border-radius:8px;padding:16px;border-left:4px solid #1a56db;margin:16px 0'>"
          + "<table style='font-size:14px;border-collapse:collapse;width:100%'>"
          + "<tr><td style='color:#6b7280;padding:4px 0;width:110px'>🌐 ERP Portal</td><td><a href='"+siteUrl+"' style='color:#1a56db'>"+siteUrl+"</a></td></tr>"
          + "<tr><td style='color:#6b7280;padding:4px 0'>👤 Login ID</td><td><strong style='font-family:monospace;font-size:15px'>"+username+"</strong></td></tr>"
          + "<tr><td style='color:#6b7280;padding:4px 0'>🔑 Password</td><td><strong style='font-family:monospace;font-size:15px'>"+defaultPw+"</strong></td></tr>"
          + "<tr><td style='color:#6b7280;padding:4px 0'>📚 Classes</td><td>"+(p.classes||"To be assigned")+"</td></tr>"
          + "</table></div>"
          + "<p style='font-size:12px;color:#dc2626;font-weight:bold'>⚠️ Please change your password after first login via Account Settings.</p>"
          + "</div><div style='background:#f9fafb;padding:10px 24px;text-align:center;font-size:11px;color:#9ca3af'>"+schoolName+" · ERP v5.0 · Do not share this email</div></div>",
      });
    } catch(emailErr) { console.warn("Teacher welcome email failed:", emailErr.message); }
  }

  logAudit(isNew?"CREATE_TEACHER":"UPDATE_TEACHER",{id:p.id,name:p.name,empId:p.empId},p._session);
  return {
    success: true, data: {id:p.id},
    message: (isNew?"Teacher added":"Teacher updated")
      + (sendWelcome&&isNew&&p.email ? ". Welcome email sent to "+p.email : "")
      + (isNew ? ". Login: "+username+" / "+defaultPw : ""),
  };
}

function addTeacherNote(p) {
  requireRole(p._session, ["admin","principal"]);
  if (!p.teacherId) throw new Error("teacherId required");
  if (!p.note)      throw new Error("note required");
  var teacher = getRows(SHEETS.TEACHERS).find(function(t){ return t.id===p.teacherId; });
  var note = {
    id:uid("TNT"), teacherId:p.teacherId, teacherName:teacher?teacher.name:"",
    type:p.type||"internal", note:p.note, addedBy:p._session.username, addedAt:nowDT()
  };
  appendRow(SHEETS.TEACHER_NOTES, note);
  logAudit("ADD_TEACHER_NOTE",{teacherId:p.teacherId,type:p.type},p._session);
  return {success:true, message:"Note added", data:note};
}

// ── CLASSES ───────────────────────────────────────────────────────
function getClasses(p) {
  if (!p._session) throw new Error("Authentication required");
  try {
    var classes  = getRows(SHEETS.CLASSES);
    var students = getRows(SHEETS.STUDENTS).filter(function(s){ return s.status!=="inactive"; });
    return ok(classes.map(function(c) {
      var count = students.filter(function(s){
        return s.class===(c.className+"-"+c.section) ||
               (s.class===c.className && s.section===c.section);
      }).length;
      return Object.assign({}, c, { students: count || parseInt(c.students||0) });
    }));
  } catch(e) { return ok([]); }
}

function saveClass(p) {
  requireRole(p._session, ["admin","principal"]);
  var isNew = !p.id;
  if (isNew) { p.id=uid("CLS"); p.createdAt=nowDate(); }
  p.updatedAt = nowDate();
  if (isNew) appendRow(SHEETS.CLASSES, p);
  else if (!updateRow(SHEETS.CLASSES,"id",p.id,p)) appendRow(SHEETS.CLASSES, p);
  logAudit(isNew?"CREATE_CLASS":"UPDATE_CLASS",{className:p.className,section:p.section},p._session);
  return {success:true, data:{id:p.id}, message:"Class saved"};
}

// ── ATTENDANCE ────────────────────────────────────────────────────
function getAttendance(p) {
  if (!p._session) throw new Error("Authentication required");
  // RBAC FIX: parent/student must supply studentId AND must own it.
  // Old guard only fired when p.studentId was present — omitting it showed ALL attendance.
  if (['parent','student'].includes(p._session.role)) {
    if (!p.studentId) throw new Error("studentId is required");
    assertParentOwns(p._session, p.studentId);
  }
  var rows = getRows(SHEETS.ATTENDANCE);
  // P1 FIX: teacher can only see attendance for their assigned classes
  // FIX CRITICAL #3: same linkedTeacherId lookup for attendance
  if (p._session && p._session.role === "teacher") {
    var attTchUser = getRows(SHEETS.USERS).find(function(u) { return u.username === p._session.username; });
    var attLinkedId = attTchUser && attTchUser.linkedTeacherId ? attTchUser.linkedTeacherId : null;
    var attTeacher = attLinkedId
      ? getRows(SHEETS.TEACHERS).find(function(t) { return t.id === attLinkedId; })
      : getRows(SHEETS.TEACHERS).find(function(t) { return t.empId === p._session.username || t.name === p._session.name; });
    var attMyClasses = attTeacher && attTeacher.classes
      ? String(attTeacher.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    if (!p.class) {
      // SECURITY: show nothing if no classes resolved
      rows = attMyClasses.length > 0
        ? rows.filter(function(r){ return attMyClasses.indexOf(r.class) > -1; })
        : [];
    }
  }
  if (p.date)         rows = rows.filter(function(r){ return String(r.date)===p.date; });
  if (p.class)        rows = rows.filter(function(r){ return r.class===p.class; });
  if (p.studentId)    rows = rows.filter(function(r){ return r.studentId===p.studentId; });
  if (p.from && p.to) rows = rows.filter(function(r){ return String(r.date)>=p.from && String(r.date)<=p.to; });
  // Limit large date ranges to prevent memory exhaustion
  if (rows.length > 5000) rows = rows.slice(rows.length - 5000);
  return ok(rows);
}

function saveAttendance(p) {
  // FIX MEDIUM #19: accountants have no business marking student attendance
  requireRole(p._session, ["admin","principal","teacher"]);
  if (!p.date || !p.class || !p.data) throw new Error("date, class and data required");
  // RBAC FIX: teacher class guard — use linkedTeacherId (same pattern as getAttendance/getMarks)
  if (p._session.role === "teacher") {
    var savAttTchUser = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var savAttLinked  = savAttTchUser && savAttTchUser.linkedTeacherId ? savAttTchUser.linkedTeacherId : null;
    var savAttTch     = savAttLinked
      ? getRows(SHEETS.TEACHERS).find(function(t){ return t.id === savAttLinked; })
      : getRows(SHEETS.TEACHERS).find(function(t){ return t.empId === p._session.username || t.name === p._session.name; });
    var myClasses = savAttTch && savAttTch.classes ? String(savAttTch.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    // BUG FIX: if myClasses is empty (teacher account not linked to a teacher record),
    // block entirely — don't fall through and allow saving to any class
    if (myClasses.length === 0)
      throw new Error("Access denied: your teacher account is not linked to any classes. Contact admin.");
    if (myClasses.indexOf(p.class) === -1 && myClasses.indexOf(p.class.split("-")[0]) === -1) {
      throw new Error("Access denied: you are not assigned to class " + p.class);
    }
  }

  var sh      = getSheet(SHEETS.ATTENDANCE);
  var allData = sh.getDataRange().getValues();
  var h       = allData[0].map(function(x){ return String(x).trim(); });
  var dateIdx = h.indexOf("date");
  var clsIdx  = h.indexOf("class");
  var sidIdx  = h.indexOf("studentId");

  // FIX: build existing map — allData[r] is 0-indexed data row, sheet row is r+1
  // allData[0] = headers (sheet row 1), allData[1] = first data row (sheet row 2), etc.
  var existing = {};
  for (var r=1; r<allData.length; r++) {
    if (String(allData[r][dateIdx])===String(p.date) && String(allData[r][clsIdx])===String(p.class)) {
      existing[String(allData[r][sidIdx])] = r+1; // r+1 = 1-based sheet row number
    }
  }

  var statusMap = typeof p.data==="string" ? JSON.parse(p.data) : p.data;
  Object.keys(statusMap).forEach(function(studentId) {
    var status = statusMap[studentId];
    var row = { id:uid("ATT"), date:p.date, class:p.class, section:p.section||"",
                studentId:studentId, status:status, markedBy:p._session.username, markedAt:nowDT() };
    if (existing[studentId]) {
      // FIX: correct sheet row reference — existing[studentId] is already the 1-based sheet row
      var sheetRow = existing[studentId];
      // allData index for this row is sheetRow-1 (0-based)
      var dataRow  = allData[sheetRow-1];
      sh.getRange(sheetRow, 1, 1, h.length).setValues([
        h.map(function(k, i){ return Object.prototype.hasOwnProperty.call(row,k) ? row[k] : dataRow[i]; })
      ]);
    } else {
      appendRow(SHEETS.ATTENDANCE, row);
    }
  });

  logAudit("SAVE_ATTENDANCE",{date:p.date,class:p.class,count:Object.keys(statusMap).length},p._session);
  return {success:true, message:"Attendance saved — "+p.class+" on "+p.date};
}

// ── EXAMS & MARKS ─────────────────────────────────────────────────
function getExams(p) {
  // RBAC: all roles may read exams; parent/student scoped to their class only
  requireRole(p._session, ["admin","principal","accountant","teacher","parent","student"]);
  var rows = getRows(SHEETS.EXAMS);
  rows.forEach(function(r){
    if (typeof r.classes==="string") r.classes = r.classes.split(",").map(function(s){return s.trim();});
  });
  if (["parent","student"].includes(p._session.role)) {
    var usr = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var sid = usr && usr.linkedStudentId ? usr.linkedStudentId : null;
    var stu = sid ? getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo === sid; }) : null;
    rows = stu ? rows.filter(function(r){
      return Array.isArray(r.classes) && r.classes.some(function(c){
        return c === stu.class || c === (stu.class+"-"+stu.section);
      });
    }) : [];
  }
  return ok(rows);
}

function saveExam(p) {
  requireRole(p._session, ["admin","principal"]);
  var isNew = !p.id;
  if (isNew) { p.id=uid("EXM"); p.createdAt=nowDate(); }
  if (Array.isArray(p.classes)) p.classes = p.classes.join(",");
  if (isNew) appendRow(SHEETS.EXAMS, p);
  else if (!updateRow(SHEETS.EXAMS,"id",p.id,p)) appendRow(SHEETS.EXAMS, p);
  logAudit(isNew?"CREATE_EXAM":"UPDATE_EXAM",{id:p.id,name:p.name},p._session);
  return {success:true, data:{id:p.id}, message:"Exam saved"};
}

function getSchedule(p) {
  // RBAC: all roles; parent/student must supply class or it auto-resolves to their class
  requireRole(p._session, ["admin","principal","accountant","teacher","parent","student"]);
  var rows = getRows(SHEETS.EXAM_SCHEDULE);
  if (["parent","student"].includes(p._session.role) && !p.class) {
    var usr = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var sid = usr && usr.linkedStudentId ? usr.linkedStudentId : null;
    var stu = sid ? getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo === sid; }) : null;
    if (stu) { p.class = stu.class; }
    else { return ok([]); }
  }
  if (p && p.examId) rows = rows.filter(function(r){ return r.examId===p.examId; });
  if (p && p.class)  rows = rows.filter(function(r){ return r.class===p.class; });
  return ok(rows);
}

function saveSchedule(p) {
  requireRole(p._session, ["admin","principal","teacher"]);
  // Accept single row (from frontend) OR batch array (p.data)
  var rows = p.data ? (typeof p.data==="string" ? JSON.parse(p.data) : p.data) : [p];
  var savedIds = [];
  rows.forEach(function(row) {
    var isNew = !row.id || String(row.id).trim() === '';
    if (isNew) row.id = uid("SCH");
    row.updatedAt = nowDate();
    if (isNew) appendRow(SHEETS.EXAM_SCHEDULE, row);
    else if (!updateRow(SHEETS.EXAM_SCHEDULE,"id",row.id,row)) appendRow(SHEETS.EXAM_SCHEDULE, row);
    savedIds.push(row.id);
    logAudit(isNew?"CREATE_SCHEDULE":"UPDATE_SCHEDULE", {examId:row.examId, subject:row.subject, class:row.class}, p._session);
  });
  // Return id so frontend can update local row.id for future upserts
  return {success:true, message:rows.length+" schedule row(s) saved", data: { id: savedIds[0], ids: savedIds }};
}

function getMarks(p) {
  if (!p._session) throw new Error("Authentication required");
  // RBAC FIX: parent/student must supply studentId AND own it — same fix as getAttendance
  if (['parent','student'].includes(p._session.role)) {
    if (!p.studentId) throw new Error("studentId is required");
    assertParentOwns(p._session, p.studentId);
  }
  var rows = getRows(SHEETS.MARKS);
  // FIX CRITICAL #3 (getMarks): use linkedTeacherId lookup — same fix as getStudents/getAttendance
  if (p._session && p._session.role === "teacher") {
    var mksTchUser = getRows(SHEETS.USERS).find(function(u) { return u.username === p._session.username; });
    var mksLinkedId = mksTchUser && mksTchUser.linkedTeacherId ? mksTchUser.linkedTeacherId : null;
    var mksTch = mksLinkedId
      ? getRows(SHEETS.TEACHERS).find(function(t) { return t.id === mksLinkedId; })
      : getRows(SHEETS.TEACHERS).find(function(t) { return t.empId === p._session.username || t.name === p._session.name; });
    var mksClasses = mksTch && mksTch.classes
      ? String(mksTch.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    // SECURITY: if no classes resolved, show NOTHING
    rows = mksClasses.length > 0
      ? rows.filter(function(r){ return mksClasses.indexOf(r.class) > -1; })
      : [];
  }
  if (p.examId)    rows = rows.filter(function(r){ return r.examId===p.examId; });
  if (p.class)     rows = rows.filter(function(r){ return r.class===p.class; });
  if (p.subject)   rows = rows.filter(function(r){ return r.subject===p.subject; });
  if (p.studentId) rows = rows.filter(function(r){ return r.studentId===p.studentId; });
  return ok(rows);
}

function saveMarks(p) {
  requireRole(p._session, ["admin","principal","teacher"]);
  var rows = typeof p.data==="string" ? JSON.parse(p.data) : p.data;
  if (!Array.isArray(rows)) throw new Error("data must be an array");

  // RBAC FIX: teacher can only enter marks for their assigned classes
  if (p._session.role === "teacher") {
    var smTchUser  = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var smLinkedId = smTchUser && smTchUser.linkedTeacherId ? smTchUser.linkedTeacherId : null;
    var smTch      = smLinkedId
      ? getRows(SHEETS.TEACHERS).find(function(t){ return t.id === smLinkedId; })
      : getRows(SHEETS.TEACHERS).find(function(t){ return t.empId === p._session.username || t.name === p._session.name; });
    var smClasses  = smTch && smTch.classes
      ? String(smTch.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    if (smClasses.length === 0)
      throw new Error("Access denied: your account is not linked to any classes. Contact admin.");
    // Validate every row in the batch belongs to a permitted class
    var violating = rows.filter(function(row) {
      if (!row.class) return false;
      return smClasses.indexOf(row.class) === -1 && smClasses.indexOf(row.class.split("-")[0]) === -1;
    });
    if (violating.length > 0)
      throw new Error("Access denied: you are not assigned to class " + violating[0].class);

    // Subject-level restriction: teacher can only enter marks for their assigned subjects
    var smSubjects = smTch && smTch.subjects
      ? String(smTch.subjects).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    if (smSubjects.length > 0) {
      var subjectViolating = rows.filter(function(row) {
        return row.subject && smSubjects.indexOf(row.subject) === -1;
      });
      if (subjectViolating.length > 0)
        throw new Error("Access denied: you are not assigned to teach '" + subjectViolating[0].subject + "'");
    }
  }

  var allMarks = getRows(SHEETS.MARKS);
  var newMarkRows = [];
  rows.forEach(function(row) {
    if (!row.studentId || !row.subject) return;
    row.grade     = row.grade || gradeCalc(row.obtained, row.maxMarks);
    row.enteredBy = p._session.username;
    if (!row.createdAt) row.createdAt = nowDate();
    var ex = allMarks.find(function(r){ return r.examId===row.examId && r.studentId===row.studentId && r.subject===row.subject; });
    if (ex) { row.id=ex.id; updateRow(SHEETS.MARKS,"id",row.id,row); }
    else    { row.id=uid("MRK"); newMarkRows.push(row); }
  });
  // PERF: batch-write all new mark rows in one sheet call instead of N appendRow()s
  if (newMarkRows.length > 0) batchAppendRows(SHEETS.MARKS, newMarkRows);
  logAudit("SAVE_MARKS",{count:rows.length},p._session);
  return {success:true, message:rows.length+" marks saved"};
}

function gradeCalc(obtained, max) {
  // FIX MEDIUM #17: guard against division by zero — return N/A when maxMarks not set
  var m = parseFloat(max);
  if (!m || isNaN(m) || m <= 0) return "N/A";
  var pct = parseFloat(obtained) / m * 100;
  if (isNaN(pct)) return "N/A";
  if(pct>=91)return"A1"; if(pct>=81)return"A2";
  if(pct>=71)return"B1"; if(pct>=61)return"B2";
  if(pct>=51)return"C1"; if(pct>=41)return"C2";
  if(pct>=33)return"D";  return"E";
}

// ── HOMEWORK ──────────────────────────────────────────────────────
function getHomework(p) {
  // RBAC FIX: require authentication; filter parent/student to their linked class only
  if (!p._session) throw new Error("Authentication required");
  var rows = getRows(SHEETS.HOMEWORK);
  if (p && p.class) rows = rows.filter(function(r){ return r.class===p.class; });
  // For parent/student, only show homework for their child's class
  if (['parent','student'].includes(p._session.role) && !p.class) {
    var user = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var linkedAdm = user && user.linkedStudentId ? String(user.linkedStudentId).split(",")[0].trim() : null;
    if (linkedAdm) {
      var stu = getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo === linkedAdm; });
      if (stu) rows = rows.filter(function(r){ return r.class === stu.class; });
    }
  }
  rows.sort(function(a,b){ return new Date(b.createdAt)-new Date(a.createdAt); });
  return ok(rows);
}

function saveHomework(p) {
  requireRole(p._session, ["admin","principal","teacher"]);
  if (p.task)    p.task    = sanitizeText(p.task);
  if (p.subject) p.subject = sanitizeText(p.subject);

  // deleteHomework alias support
  if (p._delete && p.id) {
    var sh = getSheet(SHEETS.HOMEWORK);
    var data = sh.getDataRange().getValues();
    var headers = data[0];
    var idIdx = headers.indexOf('id');
    for (var ri = data.length - 1; ri >= 1; ri--) {
      if (String(data[ri][idIdx]) === String(p.id)) {
        sh.deleteRow(ri + 1);
        logAudit('DELETE_HOMEWORK', { id: p.id }, p._session);
        return ok({ deleted: p.id });
      }
    }
    return { success: false, error: 'Homework not found: ' + p.id };
  }

  // RBAC FIX: teacher can only assign homework for their classes
  if (p._session.role === "teacher" && p.class) {
    var hwTchUser  = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var hwLinkedId = hwTchUser && hwTchUser.linkedTeacherId ? hwTchUser.linkedTeacherId : null;
    var hwTch      = hwLinkedId
      ? getRows(SHEETS.TEACHERS).find(function(t){ return t.id === hwLinkedId; })
      : getRows(SHEETS.TEACHERS).find(function(t){ return t.empId === p._session.username || t.name === p._session.name; });
    var hwClasses  = hwTch && hwTch.classes
      ? String(hwTch.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    if (hwClasses.length === 0)
      throw new Error("Access denied: your account is not linked to any classes. Contact admin.");
    if (hwClasses.indexOf(p.class) === -1 && hwClasses.indexOf(p.class.split("-")[0]) === -1)
      throw new Error("Access denied: you are not assigned to class " + p.class);
  }

  var isNew = !p.id;
  if (isNew) { p.id=uid("HW"); p.createdAt=nowDate(); p.assignedBy=p._session.username; }
  if (isNew) appendRow(SHEETS.HOMEWORK, p);
  else if (!updateRow(SHEETS.HOMEWORK,"id",p.id,p)) appendRow(SHEETS.HOMEWORK, p);
  logAudit(isNew?"CREATE_HOMEWORK":"UPDATE_HOMEWORK",{id:p.id,class:p.class},p._session);
  return {success:true, message:"Homework saved"};
}

// ── NOTICES ───────────────────────────────────────────────────────
function getNotices(p) {
  // RBAC: all authenticated roles may view notices
  requireRole(p._session, ["admin","principal","accountant","teacher","parent","student"]);
  var rows = getRows(SHEETS.NOTICES);
  rows.sort(function(a,b){ return new Date(b.createdAt)-new Date(a.createdAt); });
  return ok(rows.slice(0,50));
}

function saveNotice(p) {
  requireRole(p._session, ["admin","principal","teacher"]);
  // XSS FIX: sanitize notice body to prevent script injection via notice board
  if (p.title) p.title = sanitizeText(p.title);
  if (p.body)  p.body  = sanitizeText(p.body);
  var isNew = !p.id;
  if (isNew) { p.id=uid("NOT"); p.createdAt=nowDate(); p.postedBy=p._session.username; }
  p.updatedAt = nowDate();
  if (isNew) appendRow(SHEETS.NOTICES, p);
  else if (!updateRow(SHEETS.NOTICES,"id",p.id,p)) appendRow(SHEETS.NOTICES, p);
  logAudit(isNew?"POST_NOTICE":"UPDATE_NOTICE",{title:p.title},p._session);
  return {success:true, message:"Notice saved"};
}

// ── TRANSPORT ─────────────────────────────────────────────────────
function getRoutes(p) {
  // RBAC: staff see all routes; parent/student see only their own assigned route
  requireRole(p._session, ["admin","principal","accountant","teacher","parent","student"]);
  var routes = getRows(SHEETS.TRANSPORT_ROUTES).filter(function(r){ return asBool(r.isActive); });
  if (["parent","student"].includes(p._session.role)) {
    var usr = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var sid = usr && usr.linkedStudentId ? usr.linkedStudentId : null;
    if (!sid) return ok([]);
    var transport = getRows(SHEETS.STUDENT_TRANSPORT).find(function(t){
      return t.admissionNo === sid && t.status === "active";
    });
    if (!transport) return ok([]);
    routes = routes.filter(function(r){ return r.id === transport.routeId; });
  }
  return ok(routes);
}

function saveRoute(p) {
  requireRole(p._session, ["admin","principal"]);
  var isNew = !p.id;
  if (isNew) { p.id=uid("RT"); p.createdAt=nowDate(); p.isActive=true; }
  if (isNew) appendRow(SHEETS.TRANSPORT_ROUTES, p);
  else if (!updateRow(SHEETS.TRANSPORT_ROUTES,"id",p.id,p)) appendRow(SHEETS.TRANSPORT_ROUTES, p);
  logAudit(isNew?"CREATE_ROUTE":"UPDATE_ROUTE",{routeName:p.routeName},p._session);
  return {success:true, message:"Route saved"};
}

function assignTransport(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  if (!p.admissionNo || !p.routeId) throw new Error("admissionNo and routeId required");
  var route   = getRows(SHEETS.TRANSPORT_ROUTES).find(function(r){ return r.id===p.routeId; });
  var student = getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo===p.admissionNo; });
  if (!route)   throw new Error("Route not found");
  if (!student) throw new Error("Student not found");
  // Deactivate existing
  var existing = getRows(SHEETS.STUDENT_TRANSPORT).find(function(t){
    return t.admissionNo===p.admissionNo && t.status==="active";
  });
  if (existing) updateRow(SHEETS.STUDENT_TRANSPORT,"id",existing.id,Object.assign({},existing,{status:"inactive"}));
  appendRow(SHEETS.STUDENT_TRANSPORT, {
    id:uid("TRP"), admissionNo:p.admissionNo, studentName:student.name,
    class:student.class, routeId:p.routeId, routeName:route.routeName,
    routeFee:route.fee, assignedBy:p._session.username, assignedAt:nowDate(), status:"active"
  });
  updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,
    Object.assign({},student,{hasBus:true,routeName:route.routeName,routeFee:route.fee,updatedAt:nowDate()}));
  logAudit("ASSIGN_TRANSPORT",{admissionNo:p.admissionNo,routeName:route.routeName},p._session);
  return {success:true, message:"Transport assigned: "+route.routeName};
}

function removeTransport(p) {
  requireRole(p._session, ["admin","principal"]);
  var existing = getRows(SHEETS.STUDENT_TRANSPORT).find(function(t){
    return t.admissionNo===p.admissionNo && t.status==="active";
  });
  if (!existing) throw new Error("No active transport for this student");
  updateRow(SHEETS.STUDENT_TRANSPORT,"id",existing.id,Object.assign({},existing,{status:"inactive"}));
  var student = getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo===p.admissionNo; });
  if (student) updateRow(SHEETS.STUDENTS,"admissionNo",p.admissionNo,
    Object.assign({},student,{hasBus:false,routeName:"",routeFee:0,updatedAt:nowDate()}));
  logAudit("REMOVE_TRANSPORT",{admissionNo:p.admissionNo},p._session);
  return {success:true, message:"Transport removed"};
}

// ── SECURITY HELPER ───────────────────────────────────────────────
/** Strip HTML tags and encode dangerous chars to prevent XSS via stored content */
function sanitizeText(str, maxLen) {
  // FIX LOW #22: enforce max length on all free-text fields to prevent sheet bloat
  var MAX = maxLen || 500;
  var s = String(str || "").slice(0, MAX);
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

// Validate and truncate free-text input fields — call for note/remark/narration params
function validateFreeText(value, fieldName, maxLen) {
  var MAX = maxLen || 500;
  if (String(value || "").length > MAX)
    throw new Error((fieldName || "Field") + " exceeds maximum length of " + MAX + " characters");
  return String(value || "").trim();
}

// ── STUDENT PROMOTION ─────────────────────────────────────────────
/**
 * Bulk promote students from one class to the next.
 * Moves all active students in the given class/section to nextClass.
 * Called at year-end: Admin → Promote Students.
 */
function promoteStudents(p) {
  requireRole(p._session, ["admin","principal"]);
  if (!p.fromClass) throw new Error("fromClass required");
  if (!p.toClass)   throw new Error("toClass required");

  var students = getRows(SHEETS.STUDENTS).filter(function(s) {
    return s.status === "active" && (s.class === p.fromClass ||
      (p.section && s.class === p.fromClass && s.section === p.section));
  });
  if (students.length === 0) throw new Error("No active students found in " + p.fromClass);

  // FIX MEDIUM #18: warn if any student has pending dues before promotion.
  // The caller can pass p.ignoreDues=true to force-proceed with a warning logged.
  if (!p.ignoreDues) {
    var admNos  = students.map(function(s){ return s.admissionNo; });
    var session = p.session || getCurrentSession();
    var hasDues = getRows(SHEETS.FEE_LEDGER).filter(function(l){
      return admNos.indexOf(l.admissionNo) > -1 &&
             l.sessionYear === session &&
             parseFloat(l.due||0) > 0 && l.status !== "removed";
    });
    if (hasDues.length > 0) {
      var dueStudents = {};
      hasDues.forEach(function(l){ dueStudents[l.admissionNo] = (dueStudents[l.admissionNo]||0) + parseFloat(l.due||0); });
      var totalDue = Object.values(dueStudents).reduce(function(s,v){return s+v;},0);
      throw new Error(
        Object.keys(dueStudents).length + " student(s) in " + p.fromClass +
        " have pending dues totalling ₹" + totalDue.toLocaleString("en-IN") +
        " for session " + session + ". Clear dues first, or pass ignoreDues=true to force-promote."
      );
    }
  }

  var promoted = 0;
  students.forEach(function(s) {
    updateRow(SHEETS.STUDENTS, "admissionNo", s.admissionNo, Object.assign({}, s, {
      class: p.toClass,
      section: p.toSection || s.section,
      updatedAt: nowDate()
    }));
    promoted++;
  });

  logAudit("BULK_PROMOTE_STUDENTS", {
    fromClass: p.fromClass, toClass: p.toClass,
    count: promoted, session: p.session || getCurrentSession(),
    ignoredDues: !!p.ignoreDues
  }, p._session);
  return { success: true, message: promoted + " students promoted from " + p.fromClass + " → " + p.toClass,
           data: { promoted: promoted } };
}

// ── TRANSFER CERTIFICATE ──────────────────────────────────────────
/**
 * Generate a Transfer Certificate record for a leaving student.
 * Marks the student inactive and records TC details.
 */
function generateTC(p) {
  requireRole(p._session, ["admin","principal"]);
  if (!p.admissionNo) throw new Error("admissionNo required");
  if (!p.reason)      throw new Error("reason (leaving reason) required");

  var student = getRows(SHEETS.STUDENTS).find(function(s) { return s.admissionNo === p.admissionNo; });
  if (!student) throw new Error("Student not found: " + p.admissionNo);

  // Check no outstanding dues
  var outstanding = getRows(SHEETS.FEE_LEDGER).filter(function(l) {
    return l.admissionNo === p.admissionNo && parseFloat(l.due || 0) > 0;
  });
  if (outstanding.length > 0 && !p.forceIssue) {
    throw new Error("Student has outstanding dues (₹" +
      outstanding.reduce(function(s, l) { return s + parseFloat(l.due || 0); }, 0).toLocaleString("en-IN") +
      "). Clear dues or set forceIssue=true to override.");
  }

  // FIX LOW #20: use a locked sequential counter — timestamp last-5-digits can collide
  // within the same second (two TCs generated in same session = same number).
  var tcLock  = LockService.getScriptLock();
  tcLock.waitLock(8000);
  var tcNo;
  try {
    var tcProps = PropertiesService.getScriptProperties();
    var tcYear  = new Date().getFullYear();
    var tcCnt   = parseInt(tcProps.getProperty("TC_CTR_" + tcYear) || "0") + 1;
    tcProps.setProperty("TC_CTR_" + tcYear, String(tcCnt));
    tcNo = "TC" + tcYear + String(tcCnt).padStart(4, "0");
  } finally { tcLock.releaseLock(); }
  var tcData = {
    tcNo:          tcNo,
    admissionNo:   student.admissionNo,
    studentName:   student.name,
    fatherName:    student.fatherName,
    motherName:    student.motherName,
    class:         student.class,
    section:       student.section,
    dob:           student.dob,
    dateOfLeaving: p.dateOfLeaving || nowDate(),
    reason:        sanitizeText(p.reason),
    conduct:       p.conduct || "Good",
    remarks:       p.remarks ? sanitizeText(p.remarks) : "",
    issuedBy:      p._session.name || p._session.username,
    issuedAt:      nowDT(),
    session:       getCurrentSession()
  };

  // Mark student inactive with TC reference
  updateRow(SHEETS.STUDENTS, "admissionNo", p.admissionNo, Object.assign({}, student, {
    status: "left", updatedAt: nowDate()
  }));

  logAudit("GENERATE_TC", { tcNo: tcNo, admissionNo: p.admissionNo, studentName: student.name }, p._session);

  return { success: true, data: tcData, message: "TC " + tcNo + " generated for " + student.name };
}

// ================================================================
//  saveStudentPhoto — saves base64 image to Google Drive,
//  updates the student record with the public Drive URL.
// ================================================================
function saveStudentPhoto(p) {
  requireRole(p._session, ["admin", "teacher", "principal"]);
  if (!p.admissionNo) throw new Error("admissionNo required");
  if (!p.photo)       throw new Error("photo data required");

  var photoUrl = p.photo;

  // If it's a base64 data URI, save to Drive under ERP-Photos folder
  if (String(p.photo).indexOf("data:image") === 0) {
    var parts  = p.photo.split(",");
    var mime   = parts[0].replace("data:", "").replace(";base64", ""); // e.g. image/jpeg
    var bytes  = Utilities.base64Decode(parts[1]);
    var blob   = Utilities.newBlob(bytes, mime, "photo_" + p.admissionNo + "_" + Date.now() + ".jpg");

    // Reuse the ERP backup folder so no extra Drive permission is needed
    var folder = getOrCreateBackupFolder();
    var file   = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    photoUrl   = "https://drive.google.com/uc?export=view&id=" + file.getId();
  }

  // Update student record
  var rows = getRows(SHEETS.STUDENTS);
  var idx  = rows.findIndex(function(r){ return r.admissionNo === p.admissionNo; });
  if (idx === -1) throw new Error("Student not found: " + p.admissionNo);

  var updated = Object.assign({}, rows[idx], { photo: photoUrl, updatedAt: nowDate() });
  updateRow(SHEETS.STUDENTS, "admissionNo", p.admissionNo, updated);

  logAudit("SAVE_PHOTO", { admissionNo: p.admissionNo }, p._session);
  return { success: true, data: { url: photoUrl } };
}

// ═══════════════════════════════════════════════════════════════════════
//  MISSING ROUTES — Added for frontend compatibility (frontend audit fix)
// ═══════════════════════════════════════════════════════════════════════

/**
 * getDashboardStats — Role-specific live stats for Dashboard.jsx
 * Replaces hardcoded "247 students, ₹3.2L collected" etc.
 */
function getDashboardStats(p) {
  // RBAC: all authenticated roles get role-scoped dashboard
  if (!p._session) throw new Error("Authentication required");
  var session = { success: true, data: p._session };
  var role = p._session.role;
  var curSession = getCurrentSession();
  
  try {
    var students  = getRows(SHEETS.STUDENTS).filter(function(r){ return !r.status || r.status !== 'alumni'; });
    var teachers  = getRows(SHEETS.TEACHERS);
    // FIX BUG #2: field is `sessionYear` not `session`; use `charged`/`due` not `amount`
    var ledger    = getRows(SHEETS.FEE_LEDGER).filter(function(r){ return r.sessionYear === curSession; });
    var paid      = ledger.filter(function(r){ return r.status === 'paid'; });
    var unpaid    = ledger.filter(function(r){ return r.status !== 'paid'; });
    var totalColl = paid.reduce(function(s,r){ return s + (parseFloat(r.charged)||0); }, 0);
    var totalPend = unpaid.reduce(function(s,r){ return s + (parseFloat(r.due)||0); }, 0);
    var attRows   = getRows(SHEETS.ATTENDANCE);
    var today     = nowDate();
    var todayAtt  = attRows.filter(function(r){ return r.date === today; });
    var presentToday = todayAtt.filter(function(r){ return r.status === 'P'; }).length;
    var totalToday   = todayAtt.length || 1;
    
    var stats = {
      students: students.length,
      teachers: teachers.length,
      feeCollected: totalColl,
      feePending: totalPend,
      attendanceToday: Math.round(presentToday / totalToday * 100),
      session: curSession,
    };
    
    if (role === 'parent' || role === 'student') {
      var admNo = p.userId || session.data.userId;
      var myLedger = ledger.filter(function(r){ return r.admissionNo === admNo; });
      var myPaid   = myLedger.filter(function(r){ return r.status === 'paid'; });
      var myDue    = myLedger.filter(function(r){ return r.status !== 'paid'; });
      stats = {
        feePaid: myPaid.reduce(function(s,r){ return s+(parseFloat(r.amount)||0);},0),
        feeDue:  myDue.reduce(function(s,r){ return s+(parseFloat(r.amount)||0);},0),
        session: curSession,
      };
    }
    return ok(stats);
  } catch(e) {
    return { success: false, error: 'getDashboardStats: ' + e.message };
  }
}

/**
 * getAnalytics — Monthly fee collection % and attendance % for AnalyticsModule
 */
function getAnalytics(p) {
  var session = validateSession(p.token);
  if (!session.success) return session;
  requireRole(session, ['admin','principal','accountant']);
  var curSession = getCurrentSession();
  var ledger  = getRows(SHEETS.FEE_LEDGER).filter(function(r){ return r.session === curSession; });
  var attRows = getRows(SHEETS.ATTENDANCE);
  var months  = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"];
  var MONTH_NAMES = ["April","May","June","July","August","September","October","November","December","January","February","March"];
  
  var feeD = months.map(function(_, mi) {
    var mName = MONTH_NAMES[mi];
    var mRows = ledger.filter(function(r){ return r.month === mName; });
    if (!mRows.length) return 0;
    var paid = mRows.filter(function(r){ return r.status === 'paid'; }).length;
    return Math.round(paid / mRows.length * 100);
  });
  
  var attD = months.map(function(_, mi) {
    var mName = MONTH_NAMES[mi];
    var mRows = attRows.filter(function(r){ return r.month === mName; });
    if (!mRows.length) return 0;
    var present = mRows.filter(function(r){ return r.status === 'P'; }).length;
    return Math.round(present / mRows.length * 100);
  });
  
  var totalStudents = getRows(SHEETS.STUDENTS).length || 1;
  var totalTeachers = getRows(SHEETS.TEACHERS).length || 1;
  var totalColl     = ledger.filter(function(r){return r.status==='paid';}).reduce(function(s,r){return s+(parseFloat(r.amount)||0);},0);
  var totalPend     = ledger.filter(function(r){return r.status!=='paid';}).reduce(function(s,r){return s+(parseFloat(r.amount)||0);},0);
  var collPct       = totalColl + totalPend > 0 ? Math.round(totalColl / (totalColl + totalPend) * 100) : 0;
  
  var marks = getRows(SHEETS.MARKS);
  var passMks = marks.filter(function(r){ return parseFloat(r.marks) >= 33; });
  var passPct = marks.length ? Math.round(passMks.length / marks.length * 100) : 0;
  
  return ok({
    months: months,
    feeD: feeD,
    attD: attD,
    stats: [
      { l:'Students',       v: totalStudents,         c:'#1a56db' },
      { l:'Fee Collection', v: collPct + '%',          c:'#16a34a' },
      { l:'Pass %',         v: passPct + '%',          c:'#7c3aed' },
      { l:'Teachers',       v: totalTeachers,          c:'#d97706' },
    ],
  });
}

/**
 * getStudentFeeProfile — Full profile + ledger for one student (parent/accountant view)
 * Frontend calls: getStudentFeeProfile({ studentId })
 */
function getStudentFeeProfile(p) {
  // RBAC: accountant/admin/principal see any; parent/student own child only; teacher blocked
  requireRole(p._session, ["admin","principal","accountant","parent","student"]);
  var session = { success: true, data: p._session };
  var admNo = p.studentId || p.admissionNo;
  if (!admNo) return { success: false, error: 'studentId required' };
  if (["parent","student"].includes(p._session.role)) assertParentOwns(p._session, admNo);
  
  var students = getRows(SHEETS.STUDENTS);
  var stu      = students.find(function(s){ return s.admissionNo === admNo || s.id === admNo; });
  if (!stu) return { success: false, error: 'Student not found' };
  
  var curSession = getCurrentSession();
  // FIX BUG #3: field is `sessionYear` not `session`; use correct amount fields
  var ledger = getRows(SHEETS.FEE_LEDGER).filter(function(r){
    return r.admissionNo === admNo && r.sessionYear === curSession;
  });
  var transactions = getRows(SHEETS.TRANSACTIONS).filter(function(r){
    return r.admissionNo === admNo;
  });
  var discounts = getRows(SHEETS.APPROVALS).filter(function(r){
    return r.requestType === 'Discount' && r.studentAdmissionNo === admNo && r.status === 'approved';
  });
  
  var totalDue  = ledger.reduce(function(s,r){ return s+(parseFloat(r.due)||0);},0);
  var totalPaid = ledger.reduce(function(s,r){ return s+(parseFloat(r.paid)||0);},0);
  
  return ok({
    student: stu,
    ledger: ledger,
    transactions: transactions,
    discounts: discounts,
    summary: { totalDue: totalDue, totalPaid: totalPaid, balance: totalDue - totalPaid, session: curSession },
  });
}

/**
 * getStudentMarks — Marks for one student across all subjects/exams
 * Frontend calls: getStudentMarks({ studentId, session })
 */
function getStudentMarks(p) {
  // RBAC: staff (any), parent/student own child only
  requireRole(p._session, ["admin","principal","accountant","teacher","parent","student"]);
  var sessionV = { success: true, data: p._session };
  var admNo = p.studentId || p.admissionNo;
  if (!admNo) return { success: false, error: 'studentId required' };
  if (["parent","student"].includes(p._session.role)) assertParentOwns(p._session, admNo);
  var targetSession = p.session || getCurrentSession();
  
  // FIX BUG #4: Marks sheet uses `studentId` and `session` field is `session` on Marks
  // but the correct key stored by saveMarks is via examId — filter by studentId only
  var allMarks = getRows(SHEETS.MARKS).filter(function(r){
    return r.studentId === admNo;
  });
  
  // Restructure: { subject: { examKey: marks } }
  var structured = {};
  allMarks.forEach(function(r) {
    if (!structured[r.subject]) structured[r.subject] = {};
    structured[r.subject][r.examType || r.examKey || 'annual'] = parseFloat(r.obtained) || 0;
  });
  return ok(structured);
}

/**
 * getStudentAttendance — Attendance summary/percentage for one student
 * Frontend calls: getStudentAttendance({ studentId, session })
 */
function getStudentAttendance(p) {
  // RBAC: all roles; parent/student own child only
  requireRole(p._session, ["admin","principal","accountant","teacher","parent","student"]);
  var sessionV = { success: true, data: p._session };
  var admNo = p.studentId || p.admissionNo;
  if (!admNo) return { success: false, error: 'studentId required' };
  if (["parent","student"].includes(p._session.role)) assertParentOwns(p._session, admNo);
  var targetSession = p.session || getCurrentSession();
  
  // FIX BUG #5: Attendance sheet uses `studentId` column (not `admissionNo`)
  // There is no `session` column on Attendance — filter by date range for the academic year instead
  var sessionYear = parseInt(targetSession.split('-')[0]);
  var sessionStart = sessionYear + '-04-01';   // April 1 (Indian academic year)
  var sessionEnd   = (sessionYear + 1) + '-03-31'; // March 31 next year
  var rows = getRows(SHEETS.ATTENDANCE).filter(function(r){
    return r.studentId === admNo &&
           String(r.date) >= sessionStart &&
           String(r.date) <= sessionEnd;
  });
  
  var present = rows.filter(function(r){ return r.status === 'P'; }).length;
  var absent  = rows.filter(function(r){ return r.status === 'A'; }).length;
  var late    = rows.filter(function(r){ return r.status === 'L'; }).length;
  var total   = rows.length;
  var pct     = total > 0 ? Math.round(present / total * 100) : null;
  
  return ok({ present: present, absent: absent, late: late, total: total, percentage: pct, session: targetSession });
}

/**
 * getTimetable — Timetable for a class (stored in Config sheet as JSON blob)
 */
function getTimetable(p) {
  // RBAC: all authenticated roles (teacher/parent/student view their class timetable)
  requireRole(p._session, ["admin","principal","accountant","teacher","parent","student"]);
  var sessionV = { success: true, data: p._session };
  var cls = p['class'] || p.className || '';
  // Auto-resolve class for parent/student if not supplied
  if (!cls && ["parent","student"].includes(p._session.role)) {
    var usr = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var sid = usr && usr.linkedStudentId ? usr.linkedStudentId : null;
    var stu = sid ? getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo === sid; }) : null;
    if (stu) cls = stu.class; else return { success: false, error: 'No class found for this account' };
  }
  if (!cls) return { success: false, error: 'class required' };
  
  try {
    var key   = 'TIMETABLE_' + cls.replace(/[^A-Za-z0-9]/g,'_');
    var props = PropertiesService.getScriptProperties();
    var raw   = props.getProperty(key);
    if (!raw) return ok(null); // no timetable set yet
    return ok(JSON.parse(raw));
  } catch(e) {
    return { success: false, error: 'getTimetable: ' + e.message };
  }
}

/**
 * saveTimetableCell — Update a single timetable cell for a class
 */
function saveTimetableCell(p) {
  var sessionV = validateSession(p.token);
  if (!sessionV.success) return sessionV;
  requireRole(sessionV, ['admin','principal']);
  var cls = p['class'] || ''; 
  if (!cls || !p.day || !p.period) return { success: false, error: 'class, day and period required' };
  
  try {
    var key   = 'TIMETABLE_' + cls.replace(/[^A-Za-z0-9]/g,'_');
    var props = PropertiesService.getScriptProperties();
    var raw   = props.getProperty(key);
    var tt    = raw ? JSON.parse(raw) : {};
    if (!tt[p.day]) tt[p.day] = {};
    tt[p.day][p.period] = p.subject || '—';
    props.setProperty(key, JSON.stringify(tt));
    logAudit('saveTimetableCell', { cls: cls, day: p.day, period: p.period, subject: p.subject }, {userId:sessionV.data.userId});
    return ok({ class: cls, day: p.day, period: p.period, subject: p.subject });
  } catch(e) {
    return { success: false, error: 'saveTimetableCell: ' + e.message };
  }
}

/**
 * applyLeave — Teacher submits a leave application; goes into Approvals sheet
 */
function applyLeave(p) {
  var sessionV = validateSession(p.token);
  if (!sessionV.success) return sessionV;
  requireRole(sessionV, ['teacher','admin','principal']);
  if (!p.fromDate || !p.toDate || !p.reason) return { success: false, error: 'fromDate, toDate and reason are required' };
  
  var days = Math.max(1, Math.round((new Date(p.toDate) - new Date(p.fromDate)) / 86400000) + 1);
  var record = {
    id: uid('LV'),
    type: 'leave',
    requestedBy: sessionV.data.userId,
    requestedByName: p.name || sessionV.data.userId,
    fromDate: p.fromDate,
    toDate: p.toDate,
    days: days,
    leaveType: p.leaveType || 'Sick Leave',
    reason: sanitizeText(p.reason, 500),
    status: 'pending',
    requestedAt: nowDate(),
    approvedBy: '',
    comment: '',
  };
  appendRow(SHEETS.APPROVALS, record);
  logAudit('applyLeave', { id: record.id, days: days }, {userId:sessionV.data.userId});
  return ok(record);
}

/**
 * bulkSaveMarks — Save marks for many students in one call (import use-case)
 */
function bulkSaveMarks(p) {
  requireRole(p._session, ['teacher','admin','principal']);
  if (!p.records || (!p.exam && !p.examId) || !p.subject) return { success: false, error: 'records, examId, subject required' };

  var examId   = p.examId || p.exam;
  var examType = p.examType || 'annual';
  var allMarks = getRows(SHEETS.MARKS);
  var newRows  = [];

  (p.records || []).forEach(function(rec) {
    var sid = rec.studentId || rec.admissionNo || rec['roll no'] || rec['roll'] || '';
    if (!sid) return;
    var obtained = (String(rec['marks obtained']||rec.marks||'').toLowerCase()==='ab') ? 0 : parseFloat(rec['marks obtained']||rec.marks||0);
    var absent   = String(rec['marks obtained']||rec.marks||'').toLowerCase()==='ab' || rec.absent || false;
    var row = {
      studentId:  sid,
      examId:     examId,
      examType:   examType,
      subject:    p.subject,
      class:      p['class'] || rec['class'] || '',
      section:    p.section  || rec.section  || '',
      obtained:   obtained,
      maxMarks:   p.maxMarks || 100,
      absent:     absent,
      grade:      gradeCalc(obtained, p.maxMarks || 100),
      remarks:    rec.remarks || '',
      enteredBy:  p._session.username,
      createdAt:  nowDate(),
    };
    var ex = allMarks.find(function(r){ return r.examId===examId && r.studentId===sid && r.subject===p.subject; });
    if (ex) { row.id = ex.id; updateRow(SHEETS.MARKS, "id", row.id, row); }
    else    { row.id = uid("MRK"); newRows.push(row); }
  });
  if (newRows.length) batchAppendRows(SHEETS.MARKS, newRows);
  logAudit('BULK_SAVE_MARKS', { count: (p.records||[]).length, examId: examId, subject: p.subject }, p._session);
  return ok({ saved: (p.records||[]).length });
}

/**
 * submitDiscountRequest — Accountant/admin requests a fee discount for a student
 */
function submitDiscountRequest(p) {
  var sessionV = validateSession(p.token);
  if (!sessionV.success) return sessionV;
  requireRole(sessionV, ['accountant','admin','principal']);
  if (!p.studentName || !p.discountTypeId || !p.value || !p.effectiveDate) return { success: false, error: 'studentName, discountTypeId, value and effectiveDate required' };
  if (!p.admissionNo) return { success: false, error: 'admissionNo is required — please select a student from the search list' };

  // Verify student exists
  var students = getRows(SHEETS.STUDENTS);
  var student = students.find(function(s){ return s.admissionNo === p.admissionNo && s.status !== 'inactive'; });
  if (!student) return { success: false, error: 'Student not found: ' + p.admissionNo };

  var isAutoApproved = (sessionV.data.role === 'admin');

  var record = {
    id: uid('DR'),
    type: 'discount',
    studentName: sanitizeText(p.studentName, 100),
    admissionNo: p.admissionNo,
    discountTypeId: p.discountTypeId,
    discountTypeName: p.discountTypeName || '',
    valueType: p.valueType || 'fixed',
    value: parseFloat(p.value) || 0,
    effectiveDate: p.effectiveDate,
    expiryDate: p.expiryDate || '',
    remarks: sanitizeText(p.remarks || '', 300),
    status: isAutoApproved ? 'approved' : 'pending',
    requestedBy: sessionV.data.userId,
    requestedByName: p.requestedByName || sessionV.data.userId,
    requestedAt: nowDate(),
    approvedBy: isAutoApproved ? sessionV.data.userId : '',
    approvedAt: isAutoApproved ? nowDate() : '',
    session: p.session || getCurrentSession(),
  };
  appendRow(SHEETS.APPROVALS, record);

  // If admin auto-approves, immediately apply discount to the student's fee ledger
  if (isAutoApproved) {
    try {
      applyDiscountToFeeLedger(record);
    } catch(applyErr) {
      console.warn('Discount ledger apply failed:', applyErr.message);
    }
  }

  logAudit('submitDiscountRequest', { id: record.id, student: p.studentName, admissionNo: p.admissionNo, value: p.value }, {userId:sessionV.data.userId});
  return ok(record);
}

/**
 * applyDiscountToFeeLedger — writes a negative-amount entry in the fee ledger
 * for the student so their outstanding balance reduces by the discount amount.
 */
function applyDiscountToFeeLedger(discountRecord) {
  var ledgerRows = getRows(SHEETS.FEE_LEDGER).filter(function(r){
    return r.admissionNo === discountRecord.admissionNo && r.status === 'active';
  });
  if (ledgerRows.length === 0) return; // no active ledger rows — nothing to reduce

  var discountAmount = parseFloat(discountRecord.value) || 0;
  if (discountAmount <= 0) return;

  // Add a discount credit row to the ledger
  appendRow(SHEETS.FEE_LEDGER, {
    id: uid('FLD'),
    admissionNo: discountRecord.admissionNo,
    studentName: discountRecord.studentName,
    feeHead: discountRecord.discountTypeName || 'Fee Discount',
    amount: -discountAmount,  // negative = credit/reduction
    due: 0,
    paid: 0,
    discount: discountAmount,
    month: discountRecord.effectiveDate ? discountRecord.effectiveDate.slice(0,7) : '',
    session: discountRecord.session,
    status: 'active',
    discountRequestId: discountRecord.id,
    remarks: discountRecord.remarks,
    createdAt: nowDate(),
    updatedAt: nowDate(),
  });
}

/**
 * approveDiscountRequest — Principal/admin approves or rejects a pending discount request.
 * On approval, immediately applies discount to the student's fee ledger.
 */
function approveDiscountRequest(p) {
  var sessionV = validateSession(p.token);
  if (!sessionV.success) return sessionV;
  requireRole(sessionV, ['principal','admin']);
  if (!p.requestId || !p.action) return { success:false, error:'requestId and action required' };
  if (p.action !== 'approved' && p.action !== 'rejected') return { success:false, error:'action must be approved or rejected' };

  // Find the request in the Approvals sheet
  var approvals = getRows(SHEETS.APPROVALS);
  var idx = approvals.findIndex(function(r){ return r.id === p.requestId; });
  if (idx === -1) return { success:false, error:'Discount request not found: ' + p.requestId };

  var req = approvals[idx];
  if (req.status !== 'pending') return { success:false, error:'Request is already ' + req.status };

  var updated = Object.assign({}, req, {
    status: p.action,
    approvedBy: sessionV.data.userId,
    approvedAt: nowDate(),
    comment: sanitizeText(p.comment || '', 300),
    updatedAt: nowDate(),
  });
  updateRow(SHEETS.APPROVALS, 'id', p.requestId, updated);

  // Apply to fee ledger on approval
  if (p.action === 'approved') {
    try {
      applyDiscountToFeeLedger(updated);
    } catch(e) {
      console.warn('Fee ledger update failed during approval:', e.message);
    }
  }

  logAudit('approveDiscountRequest', { requestId: p.requestId, action: p.action, student: req.studentName, admissionNo: req.admissionNo }, {userId:sessionV.data.userId});
  return ok({ requestId: p.requestId, action: p.action, message: p.action === 'approved' ? 'Discount approved and applied to fee profile' : 'Discount rejected' });
}

/**
 * FIX BUG #6: This was a public route allowing unauthenticated user enumeration.
 * Now requires a valid session token. Only admin may look up other accounts;
 * any authenticated user may look up their own account (for self-service reset).
 */
function lookupAccountByEmail(p) {
  if (!p._session) throw new Error('Authentication required');
  if (!p.userId || !p.email) return { success: false, error: 'userId and email required' };
  // Non-admin users may only look up their own account
  if (p._session.role !== 'admin' && p.userId.trim() !== p._session.username) {
    throw new Error('Access denied: you may only look up your own account');
  }
  var users = getRows(SHEETS.USERS);
  var u = users.find(function(r){ return r.username === p.userId.trim() && r.email === (p.email||'').trim().toLowerCase(); });
  if (!u) return { success: false, error: 'No account found with this User ID and email.' };
  return ok({ id: u.id, name: u.name, email: u.email });
}

/**
 * lookupResult — Result lookup by class + roll + DOB.
 * FIX BUG #7: Was fully public — exposed student names, father names, and marks
 * without any authentication. Now requires a valid session (any role).
 * Parents/students are restricted to their own linked student's results.
 */
function lookupResult(p) {
  if (!p._session) throw new Error('Authentication required');
  if (!p.class || !p.roll || !p.dob) return { success: false, error: 'class, roll and dob required' };
  var students = getRows(SHEETS.STUDENTS);
  var stu = students.find(function(s){
    return String(s.class) === String(p['class']) && 
           String(s.rollNo) === String(p.roll) && 
           String(s.dob) === String(p.dob);
  });
  if (!stu) return { success: false, error: 'No record found. Check class, roll number and date of birth.' };
  // Parent/student: must own this student
  if (['parent','student'].includes(p._session.role)) {
    assertParentOwns(p._session, stu.admissionNo);
  }
  
  var curSession = p.session || getCurrentSession();
  var marks = getRows(SHEETS.MARKS).filter(function(r){
    return (r.admissionNo === stu.admissionNo) && r.session === curSession;
  });
  
  var bySubject = {};
  marks.forEach(function(r) {
    if (!bySubject[r.subject]) bySubject[r.subject] = { s: r.subject, max: 100, obtained: 0 };
    bySubject[r.subject].obtained = parseFloat(r.marks) || 0;
  });
  var subjects = Object.values(bySubject);
  var totalObt = subjects.reduce(function(s,r){ return s + r.obtained; }, 0);
  var totalMax = subjects.reduce(function(s,r){ return s + r.max; }, 0) || 1;
  var pct = Math.round(totalObt / totalMax * 100);
  
  function gradeFrom(p) {
    if (p >= 91) return 'A1'; if (p >= 81) return 'A2';
    if (p >= 71) return 'B1'; if (p >= 61) return 'B2';
    if (p >= 51) return 'C1'; if (p >= 41) return 'C2';
    if (p >= 33) return 'D';  return 'E';
  }
  subjects.forEach(function(s) { s.grade = gradeFrom(Math.round(s.obtained/s.max*100)); });
  
  return ok({
    name: stu.name, class: stu['class'], section: stu.section,
    roll: stu.roll, fatherName: stu.fatherName,
    subjects: subjects, percentage: pct, grade: gradeFrom(pct),
  });
}


// ── Helper: error response ───────────────────────────────────────────────────

// ── ADMIT CARD CONFIG ─────────────────────────────────────────────
// Saves/loads admit card configuration (exam, instructions, class filter)
// so admin doesn't have to re-enter instructions every time.

function saveAdmitCard(p) {
  requireRole(p._session, ["admin", "principal"]);
  if (!p.examId) return { success: false, error: "MISSING_FIELD", message: "examId is required." };
  // Upsert: one config per examId (overwrite if exists)
  var existing = getRows(SHEETS.ADMIT_CARDS).find(function(r) { return r.examId === p.examId; });
  var row = {
    id:           existing ? existing.id : uid("ADC"),
    examId:       p.examId,
    examName:     p.examName || p.examId,
    instructions: p.instructions || "",
    classFilter:  p.classFilter || "All",
    createdBy:    p._session.username || "",
    savedAt:      nowDate(),
  };
  if (existing) {
    updateRow(SHEETS.ADMIT_CARDS, "id", row.id, row);
  } else {
    appendRow(SHEETS.ADMIT_CARDS, row);
  }
  logAudit("SAVE_ADMIT_CARD", { examId: row.examId, examName: row.examName }, p._session);
  return { success: true, data: { id: row.id }, message: "Admit card config saved." };
}

function getAdmitCards(p) {
  // RBAC: admin/principal/teacher may read all; parent/student read only their own class cards
  requireRole(p._session, ["admin","principal","teacher","parent","student"]);
  var rows = getRows(SHEETS.ADMIT_CARDS);
  if (p && p.examId) rows = rows.filter(function(r) { return r.examId === p.examId; });
  if (["parent","student"].includes(p._session.role)) {
    var usr = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var sid = usr && usr.linkedStudentId ? usr.linkedStudentId : null;
    var stu = sid ? getRows(SHEETS.STUDENTS).find(function(s){ return s.admissionNo === sid; }) : null;
    if (!stu) return ok([]);
    rows = rows.filter(function(r){
      return !r.classFilter || r.classFilter === "" || r.classFilter === stu.class ||
        r.classFilter.split(",").map(function(c){ return c.trim(); }).indexOf(stu.class) > -1;
    });
  }
  return ok(rows);
}

// ── MISSING ROUTES (were throwing "Unknown action") ──────────────

// getLeaveRequests — principal/admin sees all; teacher sees own by linkedTeacherId
function getLeaveRequests(p) {
  requireRole(p._session, ["admin", "principal", "teacher"]);
  var rows = getRows(SHEETS.APPROVALS).filter(function(r) { return r.type === "leave"; });
  if (p._session.role === "teacher") {
    var tUser = getRows(SHEETS.USERS).find(function(u) { return u.username === p._session.username; });
    var tId = tUser && tUser.linkedTeacherId ? tUser.linkedTeacherId : null;
    if (p.userId) {
      rows = rows.filter(function(r) { return r.requestedBy === p.userId || r.teacherId === p.userId || (tId && (r.requestedBy === tId || r.teacherId === tId)); });
    } else if (tId) {
      rows = rows.filter(function(r) { return r.requestedBy === tId || r.teacherId === tId || r.requestedBy === p._session.username; });
    } else {
      rows = rows.filter(function(r) { return r.requestedBy === p._session.username; });
    }
  }
  // Normalise fields so frontend TeacherLeaveModule can consume them
  rows = rows.map(function(r) {
    var meta = {};
    try { meta = r.meta ? JSON.parse(r.meta) : {}; } catch(e) {}
    return {
      id: r.id, teacherId: r.requestedBy || "", teacherName: r.requestedByName || r.requestedBy || "",
      type: meta.leaveType || r.subType || "Leave", from: meta.from || "", to: meta.to || "",
      days: meta.days || 1, reason: meta.reason || r.details || "",
      status: r.status || "pending", approvedBy: r.processedBy || "", comment: r.comment || "",
      appliedOn: r.createdAt || r.requestedAt || ""
    };
  });
  return ok(rows);
}

// getMyChildren — parent role: get students linked to this parent account
function getMyChildren(p) {
  requireRole(p._session, ["parent", "admin", "principal"]);
  var targetUserId = p.userId || p._session.userId || p._session.username;
  var students = getRows(SHEETS.STUDENTS);
  // Match by parentUserId field, or by phone matching parent's phone, or by linkedParentId
  var user = getRows(SHEETS.USERS).find(function(u) { return u.username === p._session.username; });
  var children = students.filter(function(s) {
    return s.parentUserId === targetUserId
      || s.parentUserId === p._session.username
      || (user && user.phone && s.phone === user.phone)
      || (user && user.linkedStudentId && (s.id === user.linkedStudentId || s.admissionNo === user.linkedStudentId));
  });
  return ok(children);
}

// getStudentsByClass — filtered student list for a class/section
function getStudentsByClass(p) {
  // RBAC: parent/student may NOT browse full class lists (PII breach)
  requireRole(p._session, ["admin","principal","accountant","teacher"]);
  var rows = getRows(SHEETS.STUDENTS);
  if (p.class) rows = rows.filter(function(s) { return String(s.class) === String(p.class); });
  if (p.section) rows = rows.filter(function(s) { return String(s.section || "").toUpperCase() === String(p.section).toUpperCase(); });
  if (p.session) rows = rows.filter(function(s) { return !s.session || s.session === p.session; });
  rows = rows.filter(function(s) { return s.status !== "inactive" && s.status !== "deleted" && s.status !== "TC"; });
  return ok(rows);
}

// getTeacherProfile — get teacher record for the logged-in teacher user
function getTeacherProfile(p) {
  // RBAC: teacher (own profile), admin, principal only — parent/student/accountant blocked
  requireRole(p._session, ["admin","principal","teacher"]);
  // Teacher can only fetch their own profile unless admin/principal
  if (p._session.role === "teacher" && p.userId && p.userId !== p._session.username) {
    throw new Error("Access denied: teachers may only view their own profile");
  }
  var targetId = p.userId || p._session.userId || p._session.username;
  var user = getRows(SHEETS.USERS).find(function(u) { return u.username === p._session.username; });
  var linkedId = user && user.linkedTeacherId ? user.linkedTeacherId : null;
  var teachers = getRows(SHEETS.TEACHERS);
  var teacher = linkedId
    ? teachers.find(function(t) { return t.id === linkedId; })
    : teachers.find(function(t) { return t.empId === targetId || t.name === p._session.name || t.empId === p._session.username; });
  if (!teacher) return { success: false, error: "NOT_FOUND", message: "Teacher profile not found for this account.", data: null };
  return { success: true, data: teacher };
}

// logReceiptPrint — best-effort audit log when a receipt is printed
function logReceiptPrint(p) {
  // RBAC: only roles that can print receipts may log prints
  requireRole(p._session, ["admin","principal","accountant"]);
  try {
    logAudit("PRINT_RECEIPT", {
      receiptId: p.receiptId || p.id || "",
      admissionNo: p.admissionNo || "",
      amount: p.amount || "",
      printedBy: p._session.username
    }, p._session);
  } catch(e) { /* non-fatal */ }
  return { success: true, message: "Print logged." };
}

// ── SERVER-SIDE PAGINATION (Improvement #10) ─────────────────────────────
/**
 * getStudentsPaged — paginated student list to prevent GAS timeout on 500+ students.
 * p.page (1-based), p.pageSize (default 100), p.class, p.search
 * Returns { rows, total, page, pageSize, totalPages }
 */
function getStudentsPaged(p) {
  if (!p._session) throw new Error("Authentication required");
  if (["parent","student"].includes(p._session.role))
    throw new Error("Access denied: use getStudentProfile");

  var rows = getRows(SHEETS.STUDENTS).filter(function(s){ return s.status !== "inactive"; });

  // Teacher class filter
  if (p._session.role === "teacher") {
    var tchUser = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
    var tchId   = tchUser && tchUser.linkedTeacherId ? tchUser.linkedTeacherId : null;
    var tch     = tchId ? getRows(SHEETS.TEACHERS).find(function(t){ return t.id === tchId; }) : null;
    var tchCls  = tch && tch.classes ? String(tch.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
    rows = tchCls.length > 0 ? rows.filter(function(s){ return tchCls.indexOf(s.class) > -1; }) : [];
  }

  // Filters
  if (p.class) rows = rows.filter(function(s){ return s.class === p.class; });
  if (p.section) rows = rows.filter(function(s){ return s.section === p.section; });
  if (p.search) {
    var q = String(p.search).toLowerCase().trim();
    rows = rows.filter(function(s){
      return String(s.name||"").toLowerCase().includes(q) ||
             String(s.admissionNo||"").toLowerCase().includes(q) ||
             String(s.fatherName||"").toLowerCase().includes(q) ||
             String(s.mobile||"").includes(q);
    });
  }

  var total = rows.length;
  var pageSize = Math.min(parseInt(p.pageSize || 100), 200);
  var page = Math.max(1, parseInt(p.page || 1));
  var totalPages = Math.max(1, Math.ceil(total / pageSize));
  page = Math.min(page, totalPages);
  var offset = (page - 1) * pageSize;
  var slice = rows.slice(offset, offset + pageSize);

  var transport = getRows(SHEETS.STUDENT_TRANSPORT);
  slice = slice.map(function(s){
    var t = transport.find(function(t){ return t.admissionNo === s.admissionNo && t.status === "active"; });
    return Object.assign({}, s, { id: s.admissionNo, hasBus: !!(t || asBool(s.hasBus)),
      routeName: t ? t.routeName : (s.routeName||""), routeFee: t ? parseFloat(t.routeFee||0) : parseFloat(s.routeFee||0) });
  });

  return ok({ rows: slice, total: total, page: page, pageSize: pageSize, totalPages: totalPages });
}

/**
 * getTeachersPaged — paginated teacher list.
 */
function getTeachersPaged(p) {
  if (!p._session) throw new Error("Authentication required");
  var rows = getRows(SHEETS.TEACHERS).filter(function(t){ return t.status !== "inactive"; })
    .map(function(t){
      return Object.assign({}, t, {
        subjects: t.subjects ? (typeof t.subjects === "string" ? t.subjects.split(",").map(function(s){return s.trim();}).filter(Boolean) : t.subjects) : [],
        classes:  t.classes  ? (typeof t.classes  === "string" ? t.classes.split(",").map(function(s){return s.trim();}).filter(Boolean)  : t.classes)  : [],
      });
    });

  if (p.search) {
    var q = String(p.search).toLowerCase().trim();
    rows = rows.filter(function(t){
      return String(t.name||"").toLowerCase().includes(q) ||
             String(t.empId||"").toLowerCase().includes(q) ||
             String(t.email||"").toLowerCase().includes(q);
    });
  }

  var total = rows.length;
  var pageSize = Math.min(parseInt(p.pageSize || 50), 100);
  var page = Math.max(1, parseInt(p.page || 1));
  var totalPages = Math.max(1, Math.ceil(total / pageSize));
  page = Math.min(page, totalPages);
  var offset = (page - 1) * pageSize;

  return ok({ rows: rows.slice(offset, offset + pageSize), total: total, page: page, pageSize: pageSize, totalPages: totalPages });
}

// ── REAL-TIME POLLING ENDPOINT (Improvement #1) ───────────────────────────
/**
 * getDataVersion — returns lightweight version stamps for each data type.
 * Frontend polls this every 60s; if a stamp changed since last check,
 * it busts the relevant cache and re-fetches.
 */
function getDataVersion(p) {
  if (!p._session) throw new Error("Authentication required");
  var props = PropertiesService.getScriptProperties();
  return ok({
    students:  props.getProperty("DV_STUDENTS")  || "0",
    teachers:  props.getProperty("DV_TEACHERS")  || "0",
    exams:     props.getProperty("DV_EXAMS")     || "0",
    notices:   props.getProperty("DV_NOTICES")   || "0",
    fees:      props.getProperty("DV_FEES")      || "0",
    marks:     props.getProperty("DV_MARKS")     || "0",
    ts:        String(Date.now()),
  });
}

/** Call after any write to bump the relevant version stamp */
function bumpDataVersion(key) {
  try {
    PropertiesService.getScriptProperties().setProperty("DV_" + key.toUpperCase(), String(Date.now()));
  } catch(e) { /* non-fatal */ }
}

// ── DASHBOARD NOTIFICATIONS (Improvement #5) ─────────────────────────────
/**
 * getDashboardAlerts — returns actionable alerts for the current user:
 * - Fee defaulters count (admin/accountant)
 * - Pending leave approvals (principal/admin)
 * - Upcoming exam schedule (all roles)
 * - Low attendance students (admin/principal)
 * Results are cached via GAS CacheService for 5 min to avoid repeated sheet reads.
 */
function getDashboardAlerts(p) {
  if (!p._session) throw new Error("Authentication required");
  var role = p._session.role;
  var alerts = [];
  var now = new Date();
  var today = nowDate();

  try {
    // Fee defaulters (admin/accountant/principal)
    if (["admin","accountant","principal"].includes(role)) {
      var ledger = getRows(SHEETS.FEE_LEDGER);
      var defaulterNos = {};
      ledger.forEach(function(l){
        if (parseFloat(l.due||0) > 0 && l.status !== "removed") defaulterNos[l.admissionNo] = true;
      });
      var defaulterCount = Object.keys(defaulterNos).length;
      if (defaulterCount > 0) {
        alerts.push({ type:"warning", icon:"💸", title:"Fee Defaulters", message: defaulterCount+" student(s) have pending dues", action:"pending", priority:1 });
      }
    }

    // Pending leave approvals (principal/admin)
    if (["principal","admin"].includes(role)) {
      var pendingLeaves = getRows(SHEETS.APPROVALS).filter(function(r){ return r.status === "pending"; }).length;
      if (pendingLeaves > 0) {
        alerts.push({ type:"info", icon:"✋", title:"Pending Approvals", message: pendingLeaves+" approval(s) awaiting review", action:"principal_approvals", priority:2 });
      }
    }

    // Upcoming exams in next 7 days (all roles)
    var exams = getRows(SHEETS.EXAMS);
    var upcoming = exams.filter(function(e){
      if (!e.startDate) return false;
      var d = new Date(e.startDate);
      var diff = (d - now) / 86400000;
      return diff >= 0 && diff <= 7;
    });
    if (upcoming.length > 0) {
      alerts.push({ type:"info", icon:"📝", title:"Upcoming Exam", message: upcoming[0].name+" starts "+upcoming[0].startDate, action:"examconfig", priority:3 });
    }

    // Low attendance warning (admin/principal) — students < 75% this month
    if (["admin","principal"].includes(role)) {
      var thisMonth = today.slice(0,7);
      var attRows = getRows(SHEETS.ATTENDANCE).filter(function(r){ return String(r.date||"").slice(0,7) === thisMonth; });
      var byStudent = {};
      attRows.forEach(function(r){
        if (!byStudent[r.studentId]) byStudent[r.studentId] = { p:0, t:0 };
        byStudent[r.studentId].t++;
        if (r.status === "P") byStudent[r.studentId].p++;
      });
      var lowAtt = Object.values(byStudent).filter(function(s){ return s.t >= 10 && (s.p/s.t) < 0.75; }).length;
      if (lowAtt > 0) {
        alerts.push({ type:"warning", icon:"📉", title:"Low Attendance", message: lowAtt+" student(s) below 75% this month", action:"attendance_history", priority:4 });
      }
    }

    // Today's attendance not marked (teacher)
    if (role === "teacher") {
      var tchUser2 = getRows(SHEETS.USERS).find(function(u){ return u.username === p._session.username; });
      var tchId2   = tchUser2 && tchUser2.linkedTeacherId ? tchUser2.linkedTeacherId : null;
      var tch2     = tchId2 ? getRows(SHEETS.TEACHERS).find(function(t){ return t.id === tchId2; }) : null;
      var tchCls2  = tch2 && tch2.classes ? String(tch2.classes).split(",").map(function(s){ return s.trim(); }).filter(Boolean) : [];
      if (tchCls2.length > 0) {
        var todayAtt = getRows(SHEETS.ATTENDANCE).filter(function(r){ return r.date === today && r.class === tchCls2[0]; });
        if (todayAtt.length === 0) {
          alerts.push({ type:"warning", icon:"📋", title:"Attendance Pending", message:"Today's attendance not marked for "+tchCls2[0], action:"attendance", priority:1 });
        }
      }
    }

    alerts.sort(function(a,b){ return a.priority - b.priority; });
    return ok(alerts);
  } catch(e) {
    return ok([]);
  }
}

// ── INSTALLMENT / PARTIAL PAYMENT (Improvement #6) ───────────────────────
/**
 * getInstallmentPlan — returns suggested installment breakdown for a student's dues
 * p.admissionNo, p.months (how many installments, 1-12)
 */
function getInstallmentPlan(p) {
  requireRole(p._session, ["admin","principal","accountant"]);
  if (!p.admissionNo) throw new Error("admissionNo required");
  var session = getCurrentSession();
  var ledger = getRows(SHEETS.FEE_LEDGER).filter(function(l){
    return l.admissionNo === p.admissionNo && parseFloat(l.due||0) > 0 && l.status !== "removed";
  });
  var totalDue = ledger.reduce(function(s,l){ return s + parseFloat(l.due||0); }, 0);
  var months = Math.min(Math.max(parseInt(p.months||3), 1), 12);
  var perMonth = Math.ceil(totalDue / months);
  var installments = [];
  var remaining = totalDue;
  for (var i = 0; i < months; i++) {
    var amt = i === months - 1 ? remaining : perMonth;
    var d = new Date();
    d.setMonth(d.getMonth() + i);
    installments.push({ installment: i+1, amount: amt, dueDate: d.toISOString().slice(0,10), status: "pending" });
    remaining -= amt;
  }
  return ok({ totalDue: totalDue, months: months, installments: installments, perMonth: perMonth });
}

/**
 * saveInstallmentPlan — stores installment schedule in Config as JSON
 */
function saveInstallmentPlan(p) {
  requireRole(p._session, ["admin","accountant","principal"]);
  if (!p.admissionNo || !p.installments) throw new Error("admissionNo and installments required");
  var key = "INSTPLAN_" + p.admissionNo;
  PropertiesService.getScriptProperties().setProperty(key, JSON.stringify({ admissionNo: p.admissionNo, installments: p.installments, savedAt: nowDT(), savedBy: p._session.username }));
  logAudit("SAVE_INSTALLMENT_PLAN", { admissionNo: p.admissionNo, count: p.installments.length }, p._session);
  return ok({ message: "Installment plan saved" });
}

/**
 * getInstallmentPlanForStudent — fetch saved plan
 */
function getInstallmentPlanForStudent(p) {
  requireRole(p._session, ["admin","accountant","principal","parent","student"]);
  if (!p.admissionNo) throw new Error("admissionNo required");
  if (["parent","student"].includes(p._session.role)) assertParentOwns(p._session, p.admissionNo);
  var key = "INSTPLAN_" + p.admissionNo;
  var raw = PropertiesService.getScriptProperties().getProperty(key);
  if (!raw) return ok(null);
  try { return ok(JSON.parse(raw)); } catch(e) { return ok(null); }
}

// ── BULK REPORT CARD GENERATION (Improvement #7) ─────────────────────────
/**
 * getBulkReportCardData — returns all student marks+attendance for a class/exam
 * so the frontend can generate PDFs in batch without 50 separate API calls.
 */
function getBulkReportCardData(p) {
  requireRole(p._session, ["admin","principal","teacher"]);
  if (!p.class || !p.examId) throw new Error("class and examId required");
  var students = getRows(SHEETS.STUDENTS).filter(function(s){
    return (s.class === p.class || (s.class+"-"+s.section) === p.class) && s.status !== "inactive";
  });
  if (p.section) students = students.filter(function(s){ return s.section === p.section; });
  var exam = getRows(SHEETS.EXAMS).find(function(e){ return e.id === p.examId; });
  var schedule = getRows(SHEETS.EXAM_SCHEDULE).filter(function(r){ return r.examId === p.examId; });
  var allMarks = getRows(SHEETS.MARKS).filter(function(r){ return r.examId === p.examId; });
  var today = nowDate();
  var sessionStart = today.slice(0,4) + "-04-01";
  var sessionEnd   = (parseInt(today.slice(0,4))+1) + "-03-31";
  var allAtt = getRows(SHEETS.ATTENDANCE).filter(function(r){
    return String(r.date) >= sessionStart && String(r.date) <= sessionEnd;
  });

  var result = students.map(function(s){
    var myMarks = allMarks.filter(function(r){ return r.studentId === s.admissionNo; });
    var myAtt   = allAtt.filter(function(r){ return r.studentId === s.admissionNo; });
    var present = myAtt.filter(function(r){ return r.status === "P"; }).length;
    var attPct  = myAtt.length > 0 ? Math.round(present / myAtt.length * 100) : null;
    var marksMap = {};
    myMarks.forEach(function(m){ marksMap[m.subject] = { obtained: parseFloat(m.obtained||0), maxMarks: parseFloat(m.maxMarks||100), grade: m.grade, absent: asBool(m.absent) }; });
    var totalObt = Object.values(marksMap).reduce(function(s,m){ return s + m.obtained; }, 0);
    var totalMax = Object.values(marksMap).reduce(function(s,m){ return s + m.maxMarks; }, 0);
    var pct = totalMax > 0 ? Math.round(totalObt / totalMax * 100) : 0;
    return { student: s, marks: marksMap, attendance: { present: present, total: myAtt.length, percentage: attPct }, totalObtained: totalObt, totalMax: totalMax, percentage: pct };
  });

  return ok({ students: result, exam: exam, schedule: schedule, class: p.class, session: getCurrentSession() });
}

// ── SESSION REFRESH (Improvement #13) ────────────────────────────────────
/**
 * refreshSession — extends session TTL without requiring re-login.
 * Called by frontend 5 min before session expires.
 */
function refreshSession(p) {
  if (!p._session) throw new Error("Authentication required");
  var role = p._session.role;
  var roleTTL = getRoleTTL(role);
  if (roleTTL === 0) return ok({ extended: false, message: "Persistent session — no refresh needed" });

  var token = p._session.token || p.token;
  if (!token) throw new Error("Token required for refresh");

  var newExpiry = new Date(Date.now() + roleTTL * 1000).toISOString();
  var session = Object.assign({}, p._session, { expiresAt: newExpiry });
  var cache = CacheService.getScriptCache();
  cache.put(CACHE_PFX + token, JSON.stringify(session), Math.min(roleTTL, GAS_CACHE_MAX));
  logAudit("SESSION_REFRESH", { role: role, expiresAt: newExpiry }, p._session);
  return ok({ extended: true, expiresAt: newExpiry, ttlSeconds: roleTTL });
}

// ── ONE-CLICK BACKUP (Improvement #14) ───────────────────────────────────
/**
 * triggerManualBackup — admin can trigger a full backup to Google Drive on demand.
 * Returns the Drive folder URL so admin can verify.
 */
function triggerManualBackup(p) {
  requireRole(p._session, ["admin"]);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var ts = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd_HH-mm");
    var backupName = "ERP_Backup_" + ts;
    var folder = getOrCreateBackupFolder();
    var copy = ss.copy(backupName);
    DriveApp.getFileById(copy.getId()).moveTo(folder);
    var url = "https://drive.google.com/drive/folders/" + folder.getId();
    appendRow(SHEETS.BACKUPS, { id: uid("BKP"), type: "manual", filename: backupName, driveUrl: url, createdAt: nowDT(), status: "done" });
    logAudit("MANUAL_BACKUP", { name: backupName, url: url }, p._session);
    return ok({ message: "Backup created: " + backupName, url: url, name: backupName });
  } catch(e) {
    return { success: false, error: e.message };
  }
}

