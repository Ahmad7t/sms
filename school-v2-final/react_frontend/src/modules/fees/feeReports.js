// modules/fees/feeReports.js
// FIX: Removed outer esc() calls that were wrapping entire HTML blocks,
//      causing raw HTML/CSS to display as text instead of rendering.
// esc() should ONLY wrap user-supplied data values, never pre-built HTML strings.

import { U, api, toast } from '../../utils/globals.js';
import { CLASSES } from '../../utils/constants.js';

// HTML-escape user data — prevents stored XSS in innerHTML template literals
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const fmt = n => U.fmt ? U.fmt(n) : '₹' + (parseFloat(n) || 0).toLocaleString('en-IN');
const el  = id => document.getElementById(id);
const sp  = () => '<div style="display:flex;justify-content:center;padding:40px"><div class="spinner"></div></div>';
const now = () => new Date().toISOString().split('T')[0];

// ── LEDGER ────────────────────────────────────────────────────────
export async function renderSearchLedger() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-hdr">📋 Student Fee Ledger</div>
      <div style="padding:16px;display:flex;gap:10px;flex-wrap:wrap">
        <div style="position:relative;flex:1;min-width:220px">
          <input class="fi" id="ledgerSearch" placeholder="Search by name or admission no…" autocomplete="off" style="padding-left:36px"/>
          <span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#9ca3af">🔍</span>
          <div id="ledgerBox" style="position:absolute;top:100%;left:0;right:0;background:#fff;border:1.5px solid #e5e7eb;border-top:none;border-radius:0 0 10px 10px;max-height:220px;overflow-y:auto;z-index:100;display:none;box-shadow:0 4px 16px rgba(0,0,0,.1)"></div>
        </div>
      </div>
    </div>
    <div id="ledgerContent"></div>`;

  const searchEl = el('ledgerSearch');
  const box      = el('ledgerBox');
  let debounce;
  searchEl.oninput = function() {
    clearTimeout(debounce);
    const q = this.value.trim();
    if (q.length < 2) { box.style.display = 'none'; return; }
    debounce = setTimeout(async () => {
      box.style.display = 'block';
      box.innerHTML = '<div style="padding:10px;color:#9ca3af;font-size:13px">Searching…</div>';
      const r = await api.call('searchStudents', { q });
      if (!r?.data?.length) { box.innerHTML = '<div style="padding:10px;color:#9ca3af;font-size:13px">No students found</div>'; return; }
      box.innerHTML = r.data.map(s => `
        <div data-adm="${esc(s.admissionNo)}" style="padding:10px 14px;cursor:pointer;border-bottom:1px solid #f3f4f6" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background=''">
          <div style="font-weight:700;font-size:13px">${esc(s.name)} <span style="color:#9ca3af;font-weight:400">· ${esc(s.admissionNo)}</span></div>
          <div style="font-size:11px;color:#6b7280">Class ${esc(s.class)}-${esc(s.section)} · Father: ${esc(s.fatherName)}</div>
        </div>`).join('');
      box.querySelectorAll('[data-adm]').forEach(div => {
        div.onclick = () => { box.style.display = 'none'; searchEl.value = div.querySelector('[style*="font-weight:700"]').textContent.split('·')[0].trim(); loadLedger(div.dataset.adm); };
      });
    }, 300);
  };
  document.addEventListener('click', e => { if (!searchEl.contains(e.target)) box.style.display = 'none'; });
}

async function loadLedger(admissionNo) {
  const lc = el('ledgerContent');
  lc.innerHTML = sp();
  const [lr, sr] = await Promise.all([
    api.call('getStudentLedger', { admissionNo }),
    api.call('searchStudents', { q: admissionNo })
  ]);
  const s = sr?.data?.[0] || {};
  const rows = lr?.data || [];
  const totalCharged = rows.reduce((a, r) => a + parseFloat(r.charged || 0), 0);
  const totalPaid    = rows.reduce((a, r) => a + parseFloat(r.paid || 0), 0);
  const totalDue     = rows.reduce((a, r) => a + parseFloat(r.due || 0), 0);
  lc.innerHTML = `
    <div class="card">
      <div class="card-hdr" style="display:flex;justify-content:space-between;align-items:center">
        <span>📋 Fee Ledger — ${esc(s.name || admissionNo)} (${esc(admissionNo)})</span>
        <span style="font-size:12px;color:#6b7280">Class ${esc(s.class || '')}-${esc(s.section || '')}</span>
      </div>
      <div style="padding:16px">
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">
          ${[['Total Charged', fmt(totalCharged), '#1a56db'],['Total Paid', fmt(totalPaid), '#16a34a'],['Total Due', fmt(totalDue), totalDue > 0 ? '#dc2626' : '#16a34a']].map(([l,v,c]) => `
          <div class="stat-card"><div style="font-size:18px;font-weight:800;color:${c}">${esc(v)}</div><div style="font-size:11px;color:#6b7280;margin-top:3px">${esc(l)}</div></div>`).join('')}
        </div>
        ${rows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Month</th><th>Fee Type</th><th>Charged</th><th>Paid</th><th>Due</th><th>Status</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${esc(r.monthYear || r.month || '—')}</td><td>${esc(r.feeTypeName || '')}</td><td>${esc(fmt(r.charged))}</td><td>${esc(fmt(r.paid))}</td><td style="color:${parseFloat(r.due)>0?'#dc2626':'#16a34a'};font-weight:700">${esc(fmt(r.due))}</td><td><span class="badge ${r.status==='paid'?'badge-green':r.status==='partial'?'badge-gold':'badge-red'}">${esc(r.status||'—')}</span></td></tr>`).join('')}
        </tbody></table></div>` : '<div style="padding:20px;text-align:center;color:#9ca3af">No ledger entries found</div>'}
      </div>
    </div>`;
}
window._loadLedger = loadLedger;

// ── RECEIPTS ──────────────────────────────────────────────────────
export async function renderReceiptsPage() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card">
      <div class="card-hdr">🧾 Receipt Lookup & Reprint</div>
      <div style="padding:16px;display:flex;gap:10px">
        <input class="fi" id="receiptNo" placeholder="Enter receipt number…" style="flex:1"/>
        <button class="btn btn-primary" onclick="window._searchReceipt()">Search</button>
      </div>
    </div>
    <div id="receiptContent" style="margin-top:16px"></div>`;

  window._searchReceipt = async function() {
    const rno = (el('receiptNo')?.value || '').trim();
    if (!rno) { toast('Enter a receipt number', 'error'); return; }
    const rc = el('receiptContent');
    rc.innerHTML = sp();
    const r = await api.call('getReceipt', { receiptNo: rno });
    if (!r?.success || !r?.data) { rc.innerHTML = `<div class="alert alert-error">Receipt not found: ${esc(rno)}</div>`; return; }
    const d = r.data;
    rc.innerHTML = `
      <div class="card">
        <div class="card-hdr" style="display:flex;justify-content:space-between">
          <span>🧾 Receipt #${esc(d.receiptNo)}</span>
          <button class="btn btn-outline btn-sm" onclick="window._reprintReceipt('${esc(d.receiptNo)}')">🖨 Reprint</button>
        </div>
        <div style="padding:16px;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${[['Student',d.studentName],['Admission No',d.admissionNo],['Class',d.class+'-'+(d.section||'')],['Amount',fmt(d.amount)],['Payment Mode',d.paymentMode],['Date',d.collectedAt],['Collected By',d.collectedBy],['Status',d.isReprinted?'Reprinted':'Original']].map(([l,v])=>`<div><div style="font-size:11px;color:#6b7280">${esc(l)}</div><div style="font-weight:700;font-size:14px">${esc(v||'-')}</div></div>`).join('')}
        </div>
      </div>`;
  };
  window._reprintReceipt = async function(receiptNo) {
    const r = await api.call('reprintReceipt', { receiptNo });
    if (r?.success) { toast('✅ Reprint recorded for ' + receiptNo, 'success'); window._searchReceipt(); }
    else toast(r?.message || 'Reprint failed', 'error');
  };
}

// ── DAILY COLLECTION ──────────────────────────────────────────────
export async function renderDailyReport() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-hdr">📅 Daily Collection Report</div>
      <div style="padding:16px;display:flex;gap:10px">
        <input class="fi" type="date" id="dailyDate" value="${now()}" style="width:180px"/>
        <button class="btn btn-primary" onclick="window._loadDaily()">Load</button>
      </div>
    </div>
    <div id="dailyContent"></div>`;
  window._loadDaily = async function() {
    const date = el('dailyDate')?.value || now();
    const dc   = el('dailyContent');
    dc.innerHTML = sp();
    const r = await api.call('getDailyCollection', { date });
    if (!r?.success) { dc.innerHTML = `<div class="alert alert-error">${esc(r?.message || 'Failed to load report')}</div>`; return; }
    const d = r.data;
    const txns = d.transactions || [];
    const modes = d.byMode || {};
    dc.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:16px">
        ${[['Total Collected', fmt(d.netTotal ?? d.total), '#16a34a'],['Transactions', txns.length, '#1a56db'],['Cash', fmt(modes['Cash']||0), '#374151'],['Online/UPI', fmt(modes['Online/UPI']||0), '#7c3aed'],['Cheque', fmt(modes['Cheque']||0), '#d97706']].map(([l,v,c])=>`<div class="stat-card"><div style="font-size:20px;font-weight:800;color:${c}">${esc(v)}</div><div style="font-size:11px;color:#6b7280;margin-top:3px">${esc(l)}</div></div>`).join('')}
      </div>
      ${txns.length ? `<div class="card"><div class="card-hdr">Transactions — ${esc(date)}</div><div class="table-wrap"><table class="table"><thead><tr><th>Receipt</th><th>Student</th><th>Class</th><th>Amount</th><th>Mode</th><th>Time</th></tr></thead><tbody>
      ${txns.map(t=>`<tr><td style="font-family:monospace">${esc(t.receiptNo||'-')}</td><td>${esc(t.studentName||'-')}</td><td>${esc(t.class||'-')}</td><td style="font-weight:700">${esc(fmt(t.amount))}</td><td>${esc(t.paymentMode||'-')}</td><td style="font-size:11px;color:#6b7280">${esc(t.collectedAt||'-')}</td></tr>`).join('')}
      </tbody></table></div></div>` : `<div class="card"><div style="padding:24px;text-align:center;color:#9ca3af">No transactions on ${esc(date)}</div></div>`}`;
  };
  window._loadDaily();
}

// ── MONTHLY COLLECTION ────────────────────────────────────────────
export async function renderMonthlyReport() {
  const pc = el('pageContent');
  if (!pc) return;
  const today = now();
  const ym = today.slice(0, 7);
  pc.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-hdr">📆 Monthly Collection Report</div>
      <div style="padding:16px;display:flex;gap:10px">
        <input class="fi" type="month" id="monthPicker" value="${ym}" style="width:180px"/>
        <button class="btn btn-primary" onclick="window._loadMonthly()">Load</button>
      </div>
    </div>
    <div id="monthlyContent"></div>`;
  window._loadMonthly = async function() {
    const month = el('monthPicker')?.value || ym;
    const mc    = el('monthlyContent');
    mc.innerHTML = sp();
    const r = await api.call('getMonthlyCollection', { from: month + '-01' });
    if (!r?.success) { mc.innerHTML = `<div class="alert alert-error">${esc(r?.message || 'Failed to load report')}</div>`; return; }
    const d = r.data;
    const byClass = d.byClass || {};
    const byMode  = d.byMode  || {};
    mc.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:16px">
        ${[['Net Total', fmt(d.netTotal??d.total), '#16a34a'],['Transactions', (d.transactions||[]).length, '#1a56db'],['Cash', fmt(byMode['Cash']||0), '#374151'],['Online/UPI', fmt(byMode['Online/UPI']||0), '#7c3aed'],['Cheque', fmt(byMode['Cheque']||0), '#d97706']].map(([l,v,c])=>`<div class="stat-card"><div style="font-size:20px;font-weight:800;color:${c}">${esc(v)}</div><div style="font-size:11px;color:#6b7280;margin-top:3px">${esc(l)}</div></div>`).join('')}
      </div>
      <div class="card"><div class="card-hdr">Class-wise Breakdown</div><div class="table-wrap"><table class="table"><thead><tr><th>Class</th><th>Amount Collected</th></tr></thead><tbody>
      ${Object.entries(byClass).sort((a,b)=>b[1]-a[1]).map(([cls,amt])=>`<tr><td style="font-weight:700">${esc(cls)}</td><td style="font-weight:700;color:#16a34a">${esc(fmt(amt))}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:#9ca3af">No data for this month</td></tr>'}
      </tbody></table></div></div>`;
  };
  window._loadMonthly();
}

// ── CLASS-WISE REPORT ─────────────────────────────────────────────
export async function renderClasswise() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-hdr">🏫 Class-wise Fee Report</div>
      <div style="padding:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <select class="fi" id="cwClass" style="width:160px">
          <option value="">All Classes</option>
          ${CLASSES.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}
        </select>
        <button class="btn btn-primary" onclick="window._loadClasswise()">Load</button>
        <button class="btn btn-outline btn-sm" onclick="window._exportClasswise()">⬇ Export CSV</button>
      </div>
    </div>
    <div id="classwiseContent"></div>`;
  let _cwData = [];
  window._loadClasswise = async function() {
    const cls = el('cwClass')?.value;
    const cwc = el('classwiseContent');
    cwc.innerHTML = sp();
    const r = await api.call('getPendingFees', cls ? { class: cls } : {});
    if (!r?.success) { cwc.innerHTML = `<div class="alert alert-error">${esc(r?.message||'Failed to load')}</div>`; return; }
    const students = r.data?.students || [];
    _cwData = students;
    const grandTotal = r.data?.grandTotal || 0;
    cwc.innerHTML = `
      <div class="card"><div class="card-hdr" style="display:flex;justify-content:space-between;align-items:center"><span>Students with Dues${cls ? ' — Class ' + esc(cls) : ''}</span><span style="font-size:13px;font-weight:800;color:#dc2626">Grand Due: ${esc(fmt(grandTotal))}</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Admission No</th><th>Name</th><th>Class</th><th>Charged</th><th>Paid</th><th>Due</th></tr></thead><tbody>
      ${students.length ? students.map(s=>`<tr><td style="font-family:monospace;font-size:12px">${esc(s.admissionNo)}</td><td style="font-weight:700">${esc(s.studentName||s.name)}</td><td><span class="badge badge-blue">${esc(s.class)}${s.section?'-'+esc(s.section):''}</span></td><td>${esc(fmt(s.totalCharged))}</td><td style="color:#16a34a">${esc(fmt(s.totalPaid))}</td><td style="color:#dc2626;font-weight:800">${esc(fmt(s.totalDue))}</td></tr>`).join('') : '<tr><td colspan="6" style="text-align:center;color:#16a34a;font-weight:700;padding:20px">✅ No dues found!</td></tr>'}
      </tbody></table></div></div>`;
  };
  window._exportClasswise = function() {
    if (!_cwData.length) return;
    U.exportCSV ? U.exportCSV(_cwData, 'classwise-dues.csv') : undefined;
  };
  window._loadClasswise();
}

// ── DEFAULTERS ────────────────────────────────────────────────────
export async function renderDefaulters() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-hdr">⚠️ Fee Defaulters</div>
      <div style="padding:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <select class="fi" id="defClass" style="width:160px">
          <option value="">All Classes</option>
          ${CLASSES.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}
        </select>
        <input class="fi" id="defMin" type="number" placeholder="Min due (₹)" style="width:140px" value="1000"/>
        <button class="btn btn-primary" onclick="window._loadDefaulters()">Load</button>
        <button class="btn btn-outline btn-sm" onclick="window._exportDefaulters()">⬇ Export CSV</button>
      </div>
    </div>
    <div id="defContent"></div>`;
  let _defData = [];
  window._loadDefaulters = async function() {
    const cls = el('defClass')?.value;
    const minDue = parseFloat(el('defMin')?.value) || 0;
    const dc = el('defContent');
    dc.innerHTML = sp();
    const r = await api.call('getPendingFees', cls ? { class: cls } : {});
    if (!r?.success) { dc.innerHTML = `<div class="alert alert-error">${esc(r?.message||'Failed')}</div>`; return; }
    const students = (r.data?.students || []).filter(s => parseFloat(s.totalDue||0) >= minDue);
    _defData = students;
    dc.innerHTML = `
      <div class="card"><div class="card-hdr" style="display:flex;justify-content:space-between;align-items:center">
        <span>Defaulters: ${esc(String(students.length))} students</span>
        <span style="font-weight:800;color:#dc2626">Total: ${esc(fmt(students.reduce((s,x)=>s+parseFloat(x.totalDue||0),0)))}</span>
      </div>
      <div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Adm No</th><th>Name</th><th>Class</th><th>Mobile</th><th>Total Due</th><th>Action</th></tr></thead><tbody>
      ${students.length ? students.sort((a,b)=>parseFloat(b.totalDue||0)-parseFloat(a.totalDue||0)).map((s,i)=>`<tr>
        <td>${i+1}</td>
        <td style="font-family:monospace;font-size:11px">${esc(s.admissionNo)}</td>
        <td><div style="font-weight:700">${esc(s.name)}</div><div style="font-size:11px;color:#9ca3af">${esc(s.fatherName||'')}</div></td>
        <td><span class="badge badge-blue">${esc(s.class)}${s.section?'-'+esc(s.section):''}</span></td>
        <td style="font-size:12px">${esc(s.mobile||'—')}</td>
        <td style="font-weight:800;color:#dc2626;font-size:15px">${esc(fmt(s.totalDue))}</td>
        <td><button class="btn btn-primary btn-xs" onclick="App&&App.goto('collect');setTimeout(()=>CollectPage&&CollectPage.select('${esc(s.admissionNo)}'),500)">💰 Collect</button></td>
      </tr>`).join('') : '<tr><td colspan="7" style="text-align:center;color:#16a34a;font-weight:700;padding:20px">✅ No defaulters found!</td></tr>'}
      </tbody></table></div></div>`;
  };
  window._exportDefaulters = function() {
    U.exportCSV && _defData.length && U.exportCSV(_defData.map(s=>({AdmNo:s.admissionNo,Name:s.name,Class:s.class,Mobile:s.mobile,Due:s.totalDue})),'defaulters.csv');
  };
  window._loadDefaulters();
}

// ── FEE TYPES MANAGEMENT ──────────────────────────────────────────
export async function renderFeeTypes() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card">
      <div class="card-hdr" style="display:flex;justify-content:space-between;align-items:center">
        <span>💳 Fee Types</span>
        <button class="btn btn-primary btn-sm" onclick="window._showFeeTypeForm()">+ Add Fee Type</button>
      </div>
      <div id="ftForm" style="display:none;padding:16px;border-bottom:1px solid #f3f4f6">
        <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:end">
          <div><label class="form-label">Name</label><input class="fi" id="ftName" placeholder="e.g. Tuition Fee"/></div>
          <div><label class="form-label">Category</label><select class="fi" id="ftCategory"><option>Tuition</option><option>Transport</option><option>Exam</option><option>Library</option><option>Sports</option><option>Miscellaneous</option></select></div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-primary" onclick="window._saveFeeType()">Save</button>
            <button class="btn btn-outline" onclick="window._hideFeeTypeForm()">Cancel</button>
          </div>
        </div>
      </div>
      <div id="ftList">${sp()}</div>
    </div>`;
  let _ftEdit = null;
  window._showFeeTypeForm = function(ft) {
    _ftEdit = ft || null;
    if (ft) { el('ftName').value = ft.name; el('ftCategory').value = ft.category || 'Tuition'; }
    else    { el('ftName').value = ''; el('ftCategory').value = 'Tuition'; }
    el('ftForm').style.display = 'block';
    el('ftName').focus();
  };
  window._hideFeeTypeForm = function() { el('ftForm').style.display = 'none'; _ftEdit = null; };
  window._saveFeeType = async function() {
    const name = (el('ftName')?.value || '').trim();
    const category = el('ftCategory')?.value || 'Tuition';
    if (!name) { toast('Fee type name required', 'error'); return; }
    const payload = _ftEdit ? { id: _ftEdit.id, name, category } : { name, category };
    const r = await api.call('saveFeeType', payload);
    if (r?.success) { toast('✅ ' + r.message, 'success'); window._hideFeeTypeForm(); loadFeeTypes(); }
    else toast(r?.message || 'Failed', 'error');
  };
  window._deleteFeeType = async function(id) {
    if (!confirm('Deactivate this fee type?')) return;
    const r = await api.call('deleteFeeType', { id });
    if (r?.success) { toast('✅ Deactivated', 'success'); loadFeeTypes(); }
    else toast(r?.message || 'Failed', 'error');
  };
  async function loadFeeTypes() {
    const ftl = el('ftList');
    ftl.innerHTML = sp();
    const r = await api.call('getFeeTypes', {});
    const types = r?.data || [];
    ftl.innerHTML = types.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Category</th><th>ID</th><th>Actions</th></tr></thead><tbody>
    ${types.map(ft=>`<tr><td style="font-weight:700">${esc(ft.name)}</td><td>${esc(ft.category||'-')}</td><td style="font-family:monospace;font-size:11px;color:#9ca3af">${esc(ft.id)}</td><td><button class="btn btn-xs btn-outline" onclick="window._showFeeTypeForm(${esc(JSON.stringify(ft).replace(/"/g,'&quot;'))})">✏</button> <button class="btn btn-xs btn-outline" onclick="window._deleteFeeType('${esc(ft.id)}')" style="color:#dc2626">✕</button></td></tr>`).join('')}
    </tbody></table></div>` : '<div style="padding:24px;text-align:center;color:#9ca3af">No fee types yet. Add one above.</div>';
  }
  loadFeeTypes();
}

// ── CLASS FEE CONFIG ──────────────────────────────────────────────
export async function renderClassFee(page) {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card">
      <div class="card-hdr">📐 Class-wise Fee Configuration</div>
      <div style="padding:16px;display:flex;gap:10px;flex-wrap:wrap">
        <select class="fi" id="cfClass" style="width:140px">
          <option value="">Select Class</option>
          ${CLASSES.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}
        </select>
        <button class="btn btn-primary" onclick="window._loadClassFee()">Load</button>
      </div>
    </div>
    <div id="cfContent" style="margin-top:16px"></div>`;

  let _ftypes = [];
  const ftr = await api.call('getFeeTypes', {});
  _ftypes = ftr?.data || [];

  window._loadClassFee = async function() {
    const cls = el('cfClass')?.value;
    if (!cls) { toast('Please select a class', 'error'); return; }
    const cfc = el('cfContent');
    cfc.innerHTML = sp();
    const r = await api.call('getClassFeeConfig', { class: cls });
    const configs = r?.data || [];
    const existing = {};
    configs.forEach(c => { existing[c.feeTypeId] = c; });
    cfc.innerHTML = `
      <div class="card">
        <div class="card-hdr" style="display:flex;justify-content:space-between;align-items:center">
          <span>Fee Config — Class ${esc(cls)}</span>
          <button class="btn btn-primary btn-sm" onclick="window._saveClassFee('${esc(cls)}')">💾 Save All</button>
        </div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Fee Type</th><th>Amount (₹)</th><th>Frequency</th></tr></thead><tbody>
        ${_ftypes.map(ft => {
          const ex = existing[ft.id] || {};
          return `<tr>
            <td style="font-weight:700">${esc(ft.name)}</td>
            <td><input class="fi cf-amt" data-ftid="${esc(ft.id)}" data-ftname="${esc(ft.name)}" value="${esc(ex.amount||'')}" placeholder="0" style="width:120px" type="number" min="0"/></td>
            <td><select class="fi cf-freq" data-ftid="${esc(ft.id)}" style="width:130px">
              <option value="monthly" ${ex.frequency==='monthly'?'selected':''}>Monthly</option>
              <option value="annual" ${ex.frequency==='annual'?'selected':''}>Annual</option>
              <option value="one_time" ${ex.frequency==='one_time'?'selected':''}>One-time</option>
            </select></td>
          </tr>`;
        }).join('')}
        </tbody></table></div>
      </div>`;
  };

  window._saveClassFee = async function(cls) {
    const amtEls  = document.querySelectorAll('.cf-amt');
    const configs = [];
    amtEls.forEach(inp => {
      const amt = parseFloat(inp.value);
      if (!isNaN(amt) && amt > 0) {
        const ftid  = inp.dataset.ftid;
        const fname = inp.dataset.ftname;
        const freq  = document.querySelector(`.cf-freq[data-ftid="${ftid}"]`)?.value || 'monthly';
        configs.push({ class: cls, feeTypeId: ftid, feeTypeName: fname, amount: amt, frequency: freq });
      }
    });
    if (!configs.length) { toast('Enter at least one fee amount', 'error'); return; }
    const r = await api.call('saveClassFeeConfig', { configs });
    if (r?.success) { toast('✅ ' + r.message, 'success'); window._loadClassFee(); }
    else toast(r?.message || 'Save failed', 'error');
  };
}

// ── ROUTES MANAGEMENT ─────────────────────────────────────────────
export async function renderRoutes() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = `
    <div class="card">
      <div class="card-hdr" style="display:flex;justify-content:space-between;align-items:center">
        <span>🚌 Bus Routes</span>
        <button class="btn btn-primary btn-sm" onclick="window._showRouteForm()">+ Add Route</button>
      </div>
      <div id="routeForm" style="display:none;padding:16px;border-bottom:1px solid #f3f4f6">
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:10px;align-items:end">
          <div><label class="form-label">Route Name</label><input class="fi" id="rtName" placeholder="e.g. Lucknow North"/></div>
          <div><label class="form-label">Stops</label><input class="fi" id="rtStops" placeholder="Stop1, Stop2…"/></div>
          <div><label class="form-label">Fee (₹/month)</label><input class="fi" id="rtFee" type="number" placeholder="0" min="0"/></div>
          <div style="display:flex;gap:8px;align-items:flex-end">
            <button class="btn btn-primary" onclick="window._saveRoute()">Save</button>
            <button class="btn btn-outline" onclick="window._hideRouteForm()">Cancel</button>
          </div>
        </div>
      </div>
      <div id="routeList">${sp()}</div>
    </div>`;
  let _rtEdit = null;
  window._showRouteForm = function(rt) {
    _rtEdit = rt || null;
    el('rtName').value  = rt?.routeName || '';
    el('rtStops').value = rt?.stops     || '';
    el('rtFee').value   = rt?.fee       || '';
    el('routeForm').style.display = 'block';
    el('rtName').focus();
  };
  window._hideRouteForm = function() { el('routeForm').style.display = 'none'; _rtEdit = null; };
  window._saveRoute = async function() {
    const routeName = (el('rtName')?.value || '').trim();
    const stops     = (el('rtStops')?.value || '').trim();
    const fee       = parseFloat(el('rtFee')?.value || 0);
    if (!routeName) { toast('Route name required', 'error'); return; }
    const payload = _rtEdit ? { id: _rtEdit.id, routeName, stops, fee } : { routeName, stops, fee };
    const r = await api.call('saveRoute', payload);
    if (r?.success) { toast('✅ ' + r.message, 'success'); window._hideRouteForm(); loadRoutes(); }
    else toast(r?.message || 'Failed', 'error');
  };
  async function loadRoutes() {
    const rl = el('routeList');
    rl.innerHTML = sp();
    const r = await api.call('getRoutes', {});
    const routes = r?.data || [];
    rl.innerHTML = routes.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Route Name</th><th>Stops</th><th>Fee/Month</th><th>Actions</th></tr></thead><tbody>
    ${routes.map(rt=>`<tr><td style="font-weight:700">${esc(rt.routeName)}</td><td style="font-size:12px;color:#6b7280">${esc(rt.stops||'-')}</td><td style="font-weight:700">${esc(fmt(rt.fee))}</td><td><button class="btn btn-xs btn-outline" onclick="window._showRouteForm(${esc(JSON.stringify(rt).replace(/"/g,'&quot;'))})">✏ Edit</button></td></tr>`).join('')}
    </tbody></table></div>` : '<div style="padding:24px;text-align:center;color:#9ca3af">No routes configured yet.</div>';
  }
  loadRoutes();
}

// ── NOTICES ──────────────────────────────────────────────────────
export async function renderNotices() {
  const pc = el('pageContent');
  if (!pc) return;
  pc.innerHTML = sp();
  const r = await api.call('getNotices', {});
  const notices = r?.data || [];
  pc.innerHTML = `
    <div class="card">
      <div class="card-hdr">📢 Notices & Circulars</div>
      ${notices.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Title</th><th>Audience</th><th>Posted By</th></tr></thead><tbody>
      ${notices.map(n=>`<tr><td style="font-size:11px;color:#6b7280">${esc(n.date||n.createdAt||'')}</td><td style="font-weight:700">${esc(n.title||n.content||'')}</td><td>${esc(n.audience||'All')}</td><td>${esc(n.postedBy||'-')}</td></tr>`).join('')}
      </tbody></table></div>` : '<div style="padding:24px;text-align:center;color:#9ca3af">No notices found.</div>'}
    </div>`;
}

// ── BUS REPORT ────────────────────────────────────────────────────
export async function renderBusReport() {
  await renderClasswise();
}

// ── ACCOUNT BOOK PAGES (stubs) ────────────────────────────────────
export async function renderDayBook() {
  const pc = el('pageContent');
  if (pc) pc.innerHTML = '<div style="padding:32px;text-align:center;color:#6b7280">Day Book is available under <b>Analytics & Accounts</b> module.</div>';
}
export async function renderCashBook() {
  const pc = el('pageContent');
  if (pc) pc.innerHTML = '<div style="padding:32px;text-align:center;color:#6b7280">Cash Book is available under <b>Analytics & Accounts</b> module.</div>';
}
export async function renderJournal() {
  const pc = el('pageContent');
  if (pc) pc.innerHTML = '<div style="padding:32px;text-align:center;color:#6b7280">Journal is available under <b>Analytics & Accounts</b> module.</div>';
}
export async function renderTrial() {
  const pc = el('pageContent');
  if (pc) pc.innerHTML = '<div style="padding:32px;text-align:center;color:#6b7280">Trial Balance is available under <b>Analytics & Accounts</b> module.</div>';
}
export async function renderAccounts() {
  const pc = el('pageContent');
  if (pc) pc.innerHTML = '<div style="padding:32px;text-align:center;color:#6b7280">Accounts are available under <b>Analytics & Accounts</b> module.</div>';
}
export async function renderAcctReport() {
  const pc = el('pageContent');
  if (pc) pc.innerHTML = '<div style="padding:32px;text-align:center;color:#6b7280">Account Report is available under <b>Analytics & Accounts</b> module.</div>';
}
