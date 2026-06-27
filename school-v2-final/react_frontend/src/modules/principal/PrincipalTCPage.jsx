// modules/principal/PrincipalTCPage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
import { U, api } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalTCPage = {
  _student: null,
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="card">
          <div class="card-hdr">🔍 Search Student</div>
          <div style="padding:16px">
            <div style="display:flex;gap:8px;margin-bottom:12px">
              <input class="fi" id="tc_q" placeholder="Name or Admission No…" style="flex:1"
                onkeydown="if(event.key==='Enter')PrincipalTCPage.search()"/>
              <button class="btn btn-primary btn-sm" onclick="PrincipalTCPage.search()">Search</button>
            </div>
            <div id="tc_results"></div>
          </div>
        </div>
        <div class="card">
          <div class="card-hdr">📄 Transfer Certificate (TC)</div>
          <div style="padding:16px">
            <div class="fg" id="tc_stu_info" style="background:#f0f9ff;border-radius:8px;padding:12px;display:none;margin-bottom:12px">
              <div id="tc_stu_name" style="font-weight:700;font-size:14px"></div>
              <div id="tc_stu_detail" style="font-size:12px;color:#6b7280;margin-top:2px"></div>
            </div>
            <div class="fg"><label class="fl">Date of Leaving</label>
              <input class="fi" id="tc_leaving_date" type="date" value="${esc(new Date().toISOString().split('T')[0])}"/></div>
            <div class="fg"><label class="fl">Reason for Leaving</label>
              <select class="fi" id="tc_reason">
                <option>Parent's Transfer</option><option>Admission in other school</option>
                <option>Family shifting</option><option>Medical reasons</option><option>Other</option>
              </select></div>
            <div class="fg"><label class="fl">Conduct</label>
              <select class="fi" id="tc_conduct">
                <option>Good</option><option>Very Good</option><option>Excellent</option><option>Satisfactory</option>
              </select></div>
            <div class="fg"><label class="fl">Fee Clearance</label>
              <select class="fi" id="tc_fee">
                <option value="clear">All fees paid — No dues</option>
                <option value="pending">Fees pending</option>
              </select></div>
            <div class="fg"><label class="fl">Remarks</label>
              <textarea class="fi" id="tc_remarks" rows="2" placeholder="Optional remarks"></textarea></div>
            <button class="btn btn-primary" style="width:100%;margin-top:4px" onclick="PrincipalTCPage.print()">🖨️ Print TC</button>
          </div>
        </div>
      </div>`;
  },
  async search() {
    const q = U.el('tc_q')?.value?.trim() || '';
    const box = U.el('tc_results');
    if (!box) return;
    box.innerHTML = U.spinner();
    const r = await api.call('principalStudentSearch', { query: q }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data || [];
    if (!rows.length) { box.innerHTML = '<div class="alert alert-info">No students found.</div>'; return; }
    box.innerHTML = rows.slice(0, 8).map(s => `
      <div onclick="PrincipalTCPage.select(${esc(JSON.stringify(JSON.stringify(s)))})"
        style="padding:10px;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:6px;cursor:pointer"
        onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='#fff'">
        <div style="font-weight:700;font-size:13px">${esc(s.Name || '')}</div>
        <div style="font-size:11px;color:#6b7280">${esc(s.AdmissionNo)} · Class ${esc(s.Class)}-${esc(s.Section)}</div>
      </div>`).join('');
  },
  select(jsonStr) {
    const s = JSON.parse(jsonStr);
    PrincipalTCPage._student = s;
    const info = U.el('tc_stu_info');
    if (info) {
      info.style.display = 'block';
      U.el('tc_stu_name').textContent = s.Name;
      U.el('tc_stu_detail').textContent = `${esc(s.AdmissionNo)} · Class ${esc(s.Class)}-${esc(s.Section)} · ${esc(s.FatherName || '')}`;
    }
    toast('Selected: ' + s.Name, 'success');
  },
  print() {
    const s = PrincipalTCPage._student;
    if (!s) { toast('Select a student first', 'error'); return; }
    const leavingDate = new Date(U.el('tc_leaving_date')?.value || Date.now()).toLocaleDateString('en-IN', { day:'2-digit', month:'long', year:'numeric' });
    const reason = U.el('tc_reason')?.value || '';
    const conduct = U.el('tc_conduct')?.value || 'Good';
    const feeClear = U.el('tc_fee')?.value === 'clear';
    const remarks = U.el('tc_remarks')?.value || '';
    const tcNo = 'TC-' + s.AdmissionNo + '-' + new Date().getFullYear();
    const w = window.open('', '_blank', 'width=800,height=1000');
    w.document.write(`<!DOCTYPE html><html><head><title>Transfer Certificate</title>
    <style>
      body { font-family:'Times New Roman',serif; margin:0; padding:40px; color:#111; font-size:14px; }
      .border { border:6px double #1a56db; padding:40px; }
      .school-name { text-align:center; font-size:20px; font-weight:bold; color:#1a56db; text-transform:uppercase; }
      .title { text-align:center; font-size:18px; font-weight:bold; margin:20px 0; text-decoration:underline; text-transform:uppercase; }
      table { width:100%; border-collapse:collapse; margin:16px 0; }
      td { padding:8px 12px; border:1px solid #ddd; }
      td:first-child { font-weight:bold; width:45%; background:#f9fafb; }
      .sig-row { display:flex; justify-content:space-between; margin-top:60px; }
      .sig { text-align:center; }
      .sig-line { border-top:1px solid #000; width:150px; margin:0 auto 4px; padding-top:4px; font-size:12px; }
      @media print { .no-print { display:none; } }
    </style></head><body>
    <div class="border">
      <div class="school-name">Vidya Mandir Public School</div>
      <div style="text-align:center;font-size:12px;color:#555;margin:4px 0">CBSE Affiliated | Recognised by Govt.</div>
      <hr style="border:2px solid #1a56db;margin:14px 0"/>
      <div class="title">Transfer Certificate</div>
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:8px">
        <span><b>TC No:</b> ${tcNo}</span>
        <span><b>Date:</b> ${esc(new Date().toLocaleDateString('en-IN'))}</span>
      </div>
      <table>
        <tr><td>Student Name</td><td>${esc(s.Name || '')}</td></tr>
        <tr><td>Admission No.</td><td>${esc(s.AdmissionNo || '')}</td></tr>
        <tr><td>Father's Name</td><td>${esc(s.FatherName || '')}</td></tr>
        <tr><td>Mother's Name</td><td>${esc(s.MotherName || '')}</td></tr>
        <tr><td>Date of Birth</td><td>${esc(s.DOB ? new Date(s.DOB).toLocaleDateString('en-IN') : '')}</td></tr>
        <tr><td>Class (Last Attended)</td><td>${esc(s.Class || '')} – ${esc(s.Section || '')}</td></tr>
        <tr><td>Academic Year</td><td>2024-25</td></tr>
        <tr><td>Date of Leaving</td><td>${leavingDate}</td></tr>
        <tr><td>Reason for Leaving</td><td>${reason}</td></tr>
        <tr><td>Conduct</td><td>${conduct}</td></tr>
        <tr><td>Fee Clearance</td><td>${feeClear ? '✓ All fees paid — No dues outstanding' : '⚠ Fees pending — Please clear dues'}</td></tr>
        <tr><td>Remarks</td><td>${esc(remarks || '—')}</td></tr>
      </table>
      <p style="font-size:12px;line-height:1.8">This is to certify that the above-named student was a bonafide student of this school. The particulars given above are correct as per school records.</p>
      <div class="sig-row">
        <div class="sig"><div class="sig-line">Class Teacher</div></div>
        <div class="sig"><div class="sig-line">Seal &amp; Date</div></div>
        <div class="sig"><div class="sig-line">Principal</div></div>
      </div>
    </div>
    <div class="no-print" style="text-align:center;margin-top:20px">
      <button onclick="window.print()" style="padding:10px 28px;background:#1a56db;color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer">🖨️ Print TC</button>
    </div></body></html>`);
    w.document.close();
  }
};
