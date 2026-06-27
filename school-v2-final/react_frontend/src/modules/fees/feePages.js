// modules/fees/feePages.js
import { U, toast, api } from '../../utils/globals.js';
import {
  renderSearchLedger, renderReceiptsPage, renderDailyReport,
  renderMonthlyReport, renderClasswise, renderBusReport, renderAcctReport
} from './feeReports.js';
import { showReceiptModal, printReceiptModal } from '../../utils/printUtils.js';

/**
 * esc() — HTML-escape user-supplied data before inserting into innerHTML.
 * Prevents stored XSS when student names / father names contain HTML chars.
 */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const CollectPage = {
  student: null,
  _ledger: [],
  _transactions: [],
  async load() {
    document.getElementById("pageContent").innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;margin-bottom:20px" id="feeStats">
        ${U.spinner()}
      </div>
      <div class="card" style="margin-bottom:16px">
        <div class="card-hdr">🔍 Student Search</div>
        <div style="padding:16px">
          <div style="position:relative">
            <input class="fi" id="feeSearch" placeholder="Search name, admission no, mobile, father's name…"
              autocomplete="off" oninput="CollectPage.search(this.value)"
              style="padding-left:36px"/>
            <span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#9ca3af">🔍</span>
            <div id="feeSearchBox" style="position:absolute;top:100%;left:0;right:0;background:#fff;border:1.5px solid #e5e7eb;border-top:none;border-radius:0 0 10px 10px;max-height:260px;overflow-y:auto;z-index:100;display:none;box-shadow:0 4px 16px rgba(0,0,0,.1)"></div>
          </div>
        </div>
      </div>
      <div id="feeProfile"></div>
    `;
    document.addEventListener("click", e => {
      if (!U.el("feeSearch")?.contains(e.target)) {
        const b = U.el("feeSearchBox");
        if (b) b.style.display = "none";
      }
    });
    // Load today stats
    const today = new Date().toISOString().split("T")[0];
    const [dr, pr] = await Promise.all([api.call("getDailyCollection", {
      date: today
    }), api.call("getPendingFees", {})]);
    U.el("feeStats").innerHTML = [{
      l: "Today's Collection",
      v: U.fmt(dr?.data?.total || 0),
      c: "#16a34a",
      i: "💰"
    }, {
      l: "Today's Transactions",
      v: dr?.data?.transactions?.length || 0,
      c: "#1a56db",
      i: "📋"
    }, {
      l: "Students with Dues",
      v: pr?.data?.students?.length || 0,
      c: "#dc2626",
      i: "⏳"
    }, {
      l: "Grand Pending",
      v: U.fmt(pr?.data?.grandTotal || 0),
      c: "#d97706",
      i: "⚠️"
    }].map(s => `<div class="stat-card"><div style="font-size:22px;margin-bottom:6px">${esc(s.i)}</div><div style="font-size:22px;font-weight:800;color:${esc(s.c)}">${esc(s.v)}</div><div style="font-size:12px;color:#6b7280;margin-top:4px">${esc(s.l)}</div></div>`).join("");
  },
  async search(q) {
    const box = U.el("feeSearchBox");
    if (!q || q.length < 2) {
      box.style.display = "none";
      return;
    }
    box.style.display = "block";
    box.innerHTML = `<div style="padding:10px;color:#9ca3af;font-size:13px">Searching…</div>`;
    const r = await api.call("searchStudents", {
      q
    });
    if (!r?.data?.length) {
      box.innerHTML = `<div style="padding:10px;color:#9ca3af;font-size:13px">No students found</div>`;
      return;
    }
    box.innerHTML = r.data.map(s => `
      <div onclick="CollectPage.select('${esc(s.admissionNo)}')" style="padding:10px 14px;cursor:pointer;border-bottom:1px solid #f3f4f6;transition:background .1s" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background=''">
        <div style="font-weight:700;font-size:13px">${esc(s.name)} <span style="color:#9ca3af;font-weight:400">· ${esc(s.admissionNo)}</span></div>
        <div style="font-size:11px;color:#6b7280">Class ${esc(s.class)}-${esc(s.section)} · Roll ${esc(s.rollNo)} · Father: ${esc(s.fatherName)}</div>
        <div style="font-size:11px;color:#6b7280">📞 ${esc(s.mobile)} ${esc(s.hasBus ? '· 🚌 ' + s.routeName : '')}</div>
      </div>`).join("");
  },
  async select(admNo) {
    U.el("feeSearchBox").style.display = "none";
    U.el("feeProfile").innerHTML = U.spinner();
    const r = await api.call("getStudentProfile", {
      admissionNo: admNo
    });
    if (!r?.success) {
      U.el("feeProfile").innerHTML = `<div class="alert alert-error">${esc(r?.error || "Failed to load student")}</div>`;
      return;
    }
    this.student = r.data;
    this._ledger = r.data.ledger || [];
    this._transactions = r.data.transactions || [];
    this.renderProfile(r.data);
  },
  renderProfile({
    student: s,
    transport: t,
    ledger,
    transactions,
    summary
  }) {
    const pending = (ledger || []).filter(l => parseFloat(l.due || 0) > 0);
    const netDue = summary?.totalDue || 0;
    U.el("feeProfile").innerHTML = `
      <!-- Student Card -->
      <div class="card" style="margin-bottom:12px">
        <div class="card-hdr" style="display:flex;justify-content:space-between;align-items:center">
          <span>👨‍🎓 ${esc(s.name)}</span>
          <div style="display:flex;gap:6px">
            ${t ? `<span class="badge badge-blue">🚌 ${esc(t.routeName)} (${esc(U.fmt(t.routeFee))}/mo)</span>` : ""}
            <span class="badge badge-blue">Class ${esc(s.class)}-${esc(s.section)}</span>
          </div>
        </div>
        <div style="padding:16px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
          <div><div style="font-size:11px;color:#6b7280">Admission No</div><div style="font-weight:700">${esc(s.admissionNo)}</div></div>
          <div><div style="font-size:11px;color:#6b7280">Father's Name</div><div style="font-weight:700">${esc(s.fatherName)}</div></div>
          <div><div style="font-size:11px;color:#6b7280">Mobile</div><div style="font-weight:700">${esc(s.mobile)}</div></div>
          <div><div style="font-size:11px;color:#6b7280">Total Charged</div><div style="font-weight:700">${esc(U.fmt(summary?.totalCharged))}</div></div>
          <div><div style="font-size:11px;color:#6b7280">Total Paid</div><div style="font-weight:700;color:#16a34a">${esc(U.fmt(summary?.totalPaid))}</div></div>
          <div><div style="font-size:11px;color:#6b7280">Total Due</div><div style="font-weight:700;color:${netDue > 0 ? "#dc2626" : "#16a34a"}">${esc(U.fmt(netDue))}</div></div>
        </div>
      </div>

      <!-- Pending Alert -->
      ${netDue > 0 ? `
      <div class="card" style="margin-bottom:12px;border-left:4px solid #dc2626">
        <div class="card-hdr" style="color:#dc2626">⚠️ Pending: ${esc(U.fmt(netDue))}</div>
        <div style="padding:12px 16px;display:flex;flex-wrap:wrap;gap:8px">
          ${pending.map(l => `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px 12px;font-size:12px">
            <div style="font-weight:700">${esc(l.monthYear)}</div>
            <div style="color:#6b7280;font-size:11px">${esc(l.feeTypeName)}</div>
            <div style="color:#dc2626;font-weight:700">${esc(U.fmt(l.due))}</div>
          </div>`).join("")}
        </div>
      </div>` : `<div class="alert alert-success" style="margin-bottom:12px">✅ No pending dues${summary?.totalAdvance > 0 ? " · Advance: " + esc(U.fmt(summary.totalAdvance)) : ""}</div>`}

      <!-- Payment Form -->
      <div class="card" style="margin-bottom:12px">
        <div class="card-hdr">💳 Collect Payment</div>
        <div style="padding:16px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="fg"><label class="fl">Amount (₹) *</label>
              <input type="number" class="fi" id="payAmt" min="1" max="500000" value="${esc(netDue > 0 ? Math.round(netDue) : "")}"
                placeholder="Enter amount" style="font-size:18px;font-weight:700"/>
            </div>
            <div class="fg"><label class="fl">Payment Mode *</label>
              <select class="fi" id="payMode" onchange="CollectPage.toggleCheque()">
                <option value="Cash">Cash</option>
                <option value="Online/UPI">Online / UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>
          <div id="chequeFields" style="display:none;grid-template-columns:1fr 1fr;gap:12px">
            <div class="fg"><label class="fl">Cheque No</label><input class="fi" id="chequeNo" placeholder="Cheque number"/></div>
            <div class="fg"><label class="fl">Bank Name</label><input class="fi" id="bankName" placeholder="Bank name"/></div>
          </div>
          <div class="fg" style="margin-top:10px"><label class="fl">Note (optional)</label><input class="fi" id="payNote" placeholder="Any note…"/></div>
          <button id="collectBtn" onclick="CollectPage.collect()"
            style="width:100%;padding:13px;background:#16a34a;color:#fff;border:none;border-radius:10px;font-size:15px;font-weight:700;cursor:pointer;margin-top:12px;transition:opacity .15s">
            💰 Collect Fee
          </button>
        </div>
      </div>

      <!-- Tabs -->
      <div class="card">
        <div style="padding:0 16px;display:flex;border-bottom:2px solid #f3f4f6">
          <div id="tLedger" onclick="CollectPage.tab('ledger')" style="padding:10px 16px;font-weight:700;font-size:13px;cursor:pointer;color:#1a56db;border-bottom:2px solid #1a56db;margin-bottom:-2px">📋 Ledger</div>
          <div id="tHistory" onclick="CollectPage.tab('history')" style="padding:10px 16px;font-weight:600;font-size:13px;cursor:pointer;color:#6b7280">🕐 History</div>
        </div>
        <div id="tabBody" style="padding:14px 16px">${this.renderLedger(ledger)}</div>
      </div>
    `;
  },
  toggleCheque() {
    const f = U.el("chequeFields");
    if (f) f.style.display = U.el("payMode")?.value === "Cheque" ? "grid" : "none";
  },
  tab(t) {
    ["tLedger", "tHistory"].forEach(id => {
      const el = U.el(id);
      if (el) {
        el.style.color = "#6b7280";
        el.style.borderBottom = "none";
      }
    });
    const active = U.el(t === "ledger" ? "tLedger" : "tHistory");
    if (active) {
      active.style.color = "#1a56db";
      active.style.borderBottom = "2px solid #1a56db";
    }
    U.el("tabBody").innerHTML = t === "ledger" ? this.renderLedger(this._ledger) : this.renderHistory(this._transactions);
  },
  renderLedger(ledger) {
    if (!ledger?.length) return `<div style="color:#9ca3af;font-size:13px">No ledger records found.</div>`;
    return ledger.map(l => {
      const color = l.status === "paid" ? "#f0fdf4" : l.status === "partial" ? "#fffbeb" : l.status === "advance" ? "#eff6ff" : "#fef2f2";
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:8px;margin-bottom:5px;background:${color}">
        <div><div style="font-weight:700;font-size:13px">${esc(l.monthYear)}</div><div style="font-size:11px;color:#6b7280">${esc(l.feeTypeName)}</div></div>
        <div style="text-align:right;font-size:12px">
          <div>Charged: <b>${esc(U.fmt(l.charged))}</b></div>
          <div style="color:#16a34a">Paid: <b>${esc(U.fmt(l.paid))}</b></div>
          ${parseFloat(l.due || 0) > 0 ? `<div style="color:#dc2626">Due: <b>${esc(U.fmt(l.due))}</b></div>` : ""}
        </div>
        <span class="badge ${esc(l.status === "paid" ? "badge-green" : l.status === "partial" ? "badge-gold" : l.status === "advance" ? "badge-blue" : "badge-red")}">${esc(l.status)}</span>
      </div>`;
    }).join("");
  },
  renderHistory(txns) {
    if (!txns?.length) return `<div style="color:#9ca3af;font-size:13px">No transactions found.</div>`;
    return `<div style="overflow-x:auto"><table class="tbl">
      <thead><tr><th>Receipt No</th><th>Date</th><th>Amount</th><th>Mode</th><th>By</th><th>Print</th></tr></thead>
      <tbody>${txns.map(t => `<tr>
        <td style="font-family:monospace;font-weight:700">${esc(t.receiptNo)}</td>
        <td style="font-size:12px">${esc(U.dt(t.collectedAt))}</td>
        <td style="font-weight:700;color:#16a34a">${esc(U.fmt(t.amount))}</td>
        <td>${esc(t.paymentMode)}</td><td style="font-size:12px">${esc(t.collectedBy)}</td>
        <td><button class="btn btn-xs btn-outline" onclick="CollectPage.printReceipt('${esc(t.receiptNo)}')">🖨</button></td>
      </tr>`).join("")}
      </tbody></table></div>`;
  },
  async collect() {
    if (!this.student) {
      toast("No student selected", "error");
      return;
    }
    const s = this.student;
    const amount = parseFloat(U.el("payAmt")?.value);
    const mode = U.el("payMode")?.value;
    if (!amount || amount <= 0) {
      toast("Enter a valid amount", "error");
      return;
    }
    if (amount > 500000) {
      toast("Amount exceeds limit", "error");
      return;
    }
    if (!mode) {
      toast("Select payment mode", "error");
      return;
    }
    const btn = U.el("collectBtn");
    btn.disabled = true;
    btn.textContent = "⌛ Processing…";
    btn.style.opacity = "0.7";
    try {
      const r = await api.call("collectFee", {
        admissionNo: s.student.admissionNo,
        amount,
        paymentMode: mode,
        note: U.el("payNote")?.value || "",
        chequeNo: mode === "Cheque" ? U.el("chequeNo")?.value : "",
        bankName: mode === "Cheque" ? U.el("bankName")?.value : ""
      });
      if (!r?.success) throw new Error(r?.error || "Collection failed");
      toast(r.message || "Fee collected!", "success");

      // Build a real itemized fee-head breakdown by allocating this payment
      // across the currently-due ledger rows (oldest/listed-first), mirroring
      // how the backend should be applying the payment. previousDue is read
      // BEFORE any local mutation so the School Copy's balance section is accurate.
      const previousDueBeforePayment = s.summary?.totalDue || 0;
      let remaining = amount;
      const paidFeeHeads = [];
      const currentLedger = this._ledger || [];
      for (let i = 0; i < currentLedger.length && remaining > 0; i++) {
        const due = parseFloat(currentLedger[i].due || 0);
        if (due > 0) {
          const payThis = Math.min(remaining, due);
          paidFeeHeads.push({
            name: currentLedger[i].feeTypeName || currentLedger[i].feeType || "Fee",
            period: currentLedger[i].monthYear || currentLedger[i].month || "—",
            amount: payThis
          });
          remaining -= payThis;
        }
      }
      if (remaining > 0.01) paidFeeHeads.push({ name: "Advance Payment", period: "—", amount: remaining });

      showReceiptModal(r.data, s.student, mode, {
        feeHeads: paidFeeHeads,
        previousDue: previousDueBeforePayment,
        summary: s.summary
      });
      setTimeout(() => this.select(s.student.admissionNo), 1800);
    } catch (e) {
      toast(e.message, "error");
      btn.disabled = false;
      btn.textContent = "💰 Collect Fee";
      btn.style.opacity = "1";
    }
  },
  async printReceipt(receiptNo) {
    const r = await api.call("getReceipt", {
      receiptNo
    });
    if (!r?.success) {
      toast("Receipt not found", "error");
      return;
    }
    await api.call("reprintReceipt", {
      receiptNo
    });
    printReceiptModal({ ...r.data, isReprinted: true });
  }
};

export const PendingPage = {
  _data: [],
  async load() {
    document.getElementById("pageContent").innerHTML = `
      <div style="display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap;align-items:center">
        <select class="fi" id="pfClass" style="width:130px" onchange="PendingPage.filter()">
          <option value="">All Classes</option>
          ${["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"].map(c => `<option value="${c}">${c}</option>`).join("")}
        </select>
        <input class="fi" id="pfSearch" placeholder="Search student…" style="width:200px" oninput="PendingPage.filter()"/>
        <button class="btn btn-outline btn-sm" onclick="PendingPage.export()">⬇ Export CSV</button>
        <div style="margin-left:auto;font-size:13px;color:#6b7280">Grand Total: <span id="pfTotal" style="font-size:18px;font-weight:800;color:#dc2626">—</span></div>
      </div>
      <div id="pfTable">${U.spinner()}</div>`;
    const r = await api.call("getPendingFees", {});
    if (!r?.success) {
      U.el("pfTable").innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`;
      return;
    }
    this._data = r.data.students || [];
    U.el("pfTotal").textContent = U.fmt(r.data.grandTotal);
    this.render(this._data);
  },
  filter() {
    const cls = U.el("pfClass")?.value;
    const q = U.el("pfSearch")?.value.toLowerCase();
    const rows = this._data.filter(s => (!cls || s.class === cls) && (!q || s.name?.toLowerCase().includes(q) || s.admissionNo?.toLowerCase().includes(q)));
    this.render(rows);
    U.el("pfTotal").textContent = U.fmt(rows.reduce((s, r) => s + parseFloat(r.totalDue || 0), 0));
  },
  render(rows) {
    if (!rows.length) {
      U.el("pfTable").innerHTML = `<div class="alert alert-info">No pending fees found.</div>`;
      return;
    }
    U.el("pfTable").innerHTML = `<div class="card"><div class="card-hdr">Pending Fees — ${esc(rows.length)} Students</div>
      <div style="overflow-x:auto"><table class="tbl">
        <thead><tr><th>#</th><th>Admission No</th><th>Name</th><th>Class</th><th>Mobile</th><th>Pending Months</th><th>Total Due</th><th>Action</th></tr></thead>
        <tbody>${rows.map((s, i) => `<tr>
          <td>${i + 1}</td>
          <td style="font-family:monospace;font-size:12px">${esc(s.admissionNo)}</td>
          <td><div style="font-weight:700">${esc(s.name)}</div><div style="font-size:11px;color:#6b7280">${esc(s.fatherName || "")}</div></td>
          <td><span class="badge badge-blue">${esc(s.class)}${esc(s.section ? "-" + s.section : "")}</span></td>
          <td style="font-size:12px">${esc(s.mobile || "—")}</td>
          <td style="font-size:11px;max-width:180px">${esc((s.months || []).slice(0, 3).join(", "))}${esc(s.months?.length > 3 ? ` +${s.months.length - 3} more` : "")}</td>
          <td style="font-weight:800;color:#dc2626;font-size:15px">${esc(U.fmt(s.totalDue))}</td>
          <td><button class="btn btn-primary btn-xs" onclick="App.goto('collect');setTimeout(()=>CollectPage.select('${esc(s.admissionNo)}'),500)">💰 Collect</button></td>
        </tr>`).join("")}</tbody>
      </table></div></div>`;
  },
  export() {
    U.exportCSV(this._data.map(s => ({
      AdmissionNo: s.admissionNo,
      Name: s.name,
      FatherName: s.fatherName,
      Class: s.class,
      Mobile: s.mobile,
      TotalDue: s.totalDue,
      Months: (s.months || []).join("; ")
    })), "PendingFees");
  }
};

export const LedgerPage = {
  async load() {
    document.getElementById("pageContent").innerHTML = await renderSearchLedger();
  }
};

export const ReceiptsPage = {
  async load() {
    await renderReceiptsPage();
  }
};

export const DailyPage = {
  async load() {
    await renderDailyReport();
  }
};

export const MonthlyPage = {
  async load() {
    await renderMonthlyReport();
  }
};

export const ClasswisePage = {
  async load() {
    await renderClasswise();
  }
};

export const BusReportPage = {
  async load() {
    await renderBusReport();
  }
};

export const AcctReportPage = {
  async load() {
    await renderAcctReport();
  }
};
