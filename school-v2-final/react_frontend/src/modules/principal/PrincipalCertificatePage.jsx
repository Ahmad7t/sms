// modules/principal/PrincipalCertificatePage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
import { U, api, toast } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalCertificatePage = {
  _student: null,
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">

        <!-- Search panel -->
        <div class="card">
          <div class="card-hdr">🔍 Search Student</div>
          <div style="padding:16px">
            <div style="display:flex;gap:8px;margin-bottom:16px">
              <input class="fi" id="cert_q" placeholder="Name or Admission No…" style="flex:1"
                onkeydown="if(event.key==='Enter')PrincipalCertificatePage.search()"/>
              <button class="btn btn-primary btn-sm" onclick="PrincipalCertificatePage.search()">Search</button>
            </div>
            <div id="cert_results"></div>
          </div>
        </div>

        <!-- Certificate builder -->
        <div class="card">
          <div class="card-hdr">🏅 Generate Certificate</div>
          <div style="padding:16px">
            <div class="fg"><label class="fl">Certificate Type</label>
              <select class="fi" id="cert_type" onchange="PrincipalCertificatePage.updatePreview()">
                <option value="bonafide">Bonafide Certificate</option>
                <option value="character">Character Certificate</option>
                <option value="conduct">Conduct Certificate</option>
                <option value="study">Study Certificate</option>
                <option value="sports">Sports Certificate</option>
                <option value="merit">Merit Certificate</option>
              </select></div>
            <div class="fg" id="cert_stu_info" style="background:#f0f9ff;border-radius:8px;padding:12px;display:none">
              <div id="cert_stu_name" style="font-weight:700;font-size:14px"></div>
              <div id="cert_stu_detail" style="font-size:12px;color:#6b7280;margin-top:2px"></div>
            </div>
            <div class="fg"><label class="fl">Purpose / Additional Note</label>
              <textarea class="fi" id="cert_purpose" rows="2" placeholder="e.g. For bank account opening"></textarea></div>
            <div class="fg"><label class="fl">Issue Date</label>
              <input class="fi" id="cert_date" type="date" value="${esc(new Date().toISOString().split('T')[0])}"/></div>
            <div style="display:flex;gap:8px;margin-top:4px">
              <button class="btn btn-primary" onclick="PrincipalCertificatePage.print()" style="flex:1">🖨️ Print Certificate</button>
            </div>
          </div>
        </div>
      </div>`;
  },
  async search() {
    const q = U.el('cert_q')?.value?.trim() || '';
    const box = U.el('cert_results');
    if (!box) return;
    box.innerHTML = U.spinner();
    const r = await api.call('principalStudentSearch', { query: q }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data || [];
    if (!rows.length) { box.innerHTML = '<div class="alert alert-info">No students found.</div>'; return; }
    box.innerHTML = rows.slice(0, 8).map(s => `
      <div onclick="PrincipalCertificatePage.select(${esc(JSON.stringify(JSON.stringify(s)))})"
        style="padding:10px;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:6px;cursor:pointer;transition:background .15s"
        onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='#fff'">
        <div style="font-weight:700;font-size:13px">${esc(s.Name || '')}</div>
        <div style="font-size:11px;color:#6b7280">${esc(s.AdmissionNo || '')} · Class ${esc(s.Class || '')}-${esc(s.Section || '')}</div>
      </div>`).join('');
  },
  select(jsonStr) {
    const s = JSON.parse(jsonStr);
    PrincipalCertificatePage._student = s;
    const info = U.el('cert_stu_info');
    if (info) {
      info.style.display = 'block';
      U.el('cert_stu_name').textContent = s.Name || '';
      U.el('cert_stu_detail').textContent = `${esc(s.AdmissionNo)} · Class ${esc(s.Class)}-${esc(s.Section)} · ${esc(s.FatherName || '')}`;
    }
    toast('Student selected: ' + s.Name, 'success');
  },
  print() {
    const s = PrincipalCertificatePage._student;
    if (!s) { toast('Please select a student first', 'error'); return; }
    const type = U.el('cert_type')?.value || 'bonafide';
    const purpose = U.el('cert_purpose')?.value || '';
    const date = U.el('cert_date')?.value || new Date().toISOString().split('T')[0];
    const titles = {
      bonafide: 'BONAFIDE CERTIFICATE', character: 'CHARACTER CERTIFICATE',
      conduct: 'CONDUCT CERTIFICATE', study: 'STUDY CERTIFICATE',
      sports: 'SPORTS CERTIFICATE', merit: 'MERIT CERTIFICATE'
    };
    const bodies = {
      bonafide: `This is to certify that <strong>${esc(s.Name)}</strong>, ${esc(s.Gender || 'S/O')} ${esc(s.FatherName || '___')}, is a bonafide student of this school studying in Class <strong>${esc(s.Class)}-${esc(s.Section)}</strong> for the academic year <strong>2024-25</strong>. His/Her Admission No. is <strong>${esc(s.AdmissionNo)}</strong>.${esc(purpose ? ' This certificate is issued for the purpose of <strong>' + purpose + '</strong>.' : '')}`,
      character: `This is to certify that <strong>${esc(s.Name)}</strong> (Adm. No. ${esc(s.AdmissionNo)}) has been a student of this institution. During his/her stay in this school, his/her character and conduct have been found to be <strong>Good</strong>. He/She bears a good moral character.${purpose ? ' ' + purpose : ''}`,
      conduct: `This is to certify that <strong>${esc(s.Name)}</strong> (Adm. No. ${esc(s.AdmissionNo)}), Class ${esc(s.Class)}-${esc(s.Section)}, has maintained <strong>Good Conduct</strong> throughout his/her stay in this institution. He/She is disciplined and well-behaved.${purpose ? ' ' + purpose : ''}`,
      study: `This is to certify that <strong>${esc(s.Name)}</strong>, son/daughter of <strong>${esc(s.FatherName || '___')}</strong>, is a student of this school and is studying in Class <strong>${esc(s.Class)}-${esc(s.Section)}</strong> (Admission No. ${esc(s.AdmissionNo)}).${esc(purpose ? ' This certificate is required for ' + purpose + '.' : '')}`,
      sports: `This is to certify that <strong>${esc(s.Name)}</strong> (Adm. No. ${esc(s.AdmissionNo)}), Class ${esc(s.Class)}-${esc(s.Section)}, has actively participated in sports activities of this school and has shown excellent sportsmanship.${purpose ? ' ' + purpose : ''}`,
      merit: `This is to certify that <strong>${esc(s.Name)}</strong> (Adm. No. ${esc(s.AdmissionNo)}), Class ${esc(s.Class)}-${esc(s.Section)}, has performed exceptionally well in academics and has been awarded this certificate in recognition of his/her outstanding merit and achievement.${purpose ? ' ' + purpose : ''}`
    };
    const issueDate = new Date(date).toLocaleDateString('en-IN', { day:'2-digit', month:'long', year:'numeric' });
    const w = window.open('', '_blank', 'width=800,height=900');
    w.document.write(`<!DOCTYPE html><html><head><title>${titles[type]}</title>
    <style>
      body { font-family: 'Times New Roman', serif; margin: 0; padding: 40px; color: #111; }
      .cert-border { border: 8px double #1a56db; padding: 40px; min-height: 600px; position: relative; }
      .school-name { text-align:center; font-size:22px; font-weight:bold; color:#1a56db; text-transform:uppercase; letter-spacing:2px; }
      .school-sub { text-align:center; font-size:13px; color:#555; margin-top:4px; }
      .cert-title { text-align:center; font-size:20px; font-weight:bold; margin:30px 0 20px; text-decoration:underline; text-transform:uppercase; letter-spacing:1px; }
      .cert-no { text-align:right; font-size:12px; color:#666; margin-bottom:10px; }
      .cert-body { font-size:15px; line-height:2; text-align:justify; margin:20px 0; }
      .signature-row { display:flex; justify-content:space-between; margin-top:60px; }
      .sig-block { text-align:center; }
      .sig-line { border-top:1px solid #000; width:160px; margin:0 auto 6px; padding-top:4px; font-size:12px; }
      .watermark { position:absolute; top:50%; left:50%; transform:translate(-50%,-50%) rotate(-30deg); font-size:80px; color:rgba(26,86,219,0.06); font-weight:900; pointer-events:none; white-space:nowrap; }
      @media print { .no-print { display:none; } }
    </style></head><body>
    <div class="cert-border">
      <div class="watermark">SCHOOL ERP</div>
      <div class="school-name">Vidya Mandir Public School</div>
      <div class="school-sub">Affiliated to CBSE · Recognised by Govt. | Tel: 0000-000000</div>
      <hr style="border:2px solid #1a56db;margin:16px 0"/>
      <div class="cert-title">${titles[type]}</div>
      <div class="cert-no">Cert. No: CERT-${esc(s.AdmissionNo)}-${esc(Date.now().toString().slice(-4))} &nbsp;|&nbsp; Date: ${issueDate}</div>
      <div class="cert-body">To Whom It May Concern,<br/><br/>${bodies[type]}<br/><br/>This certificate is issued on request of the student/parent for their lawful purpose.</div>
      <div class="signature-row">
        <div class="sig-block"><div class="sig-line">Class Teacher</div></div>
        <div class="sig-block"><div class="sig-line">Date: ${issueDate}</div></div>
        <div class="sig-block"><div class="sig-line">Principal</div></div>
      </div>
    </div>
    <div class="no-print" style="text-align:center;margin-top:20px">
      <button onclick="window.print()" style="padding:10px 28px;background:#1a56db;color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer">🖨️ Print</button>
    </div>
    </body></html>`);
    w.document.close();
  }
};
