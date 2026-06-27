// modules/principal/PrincipalDashboardPage.jsx
// FIX: Removed outer esc() calls wrapping entire HTML template strings —
//      these caused the dashboard to render raw HTML/CSS as text.

import React from 'react';
import { U, api } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalDashboardPage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = U.spinner();
    const r = await api.call('getPrincipalDashboard', {});
    if (!r?.success) {
      pc.innerHTML = `<div class="alert alert-error">Failed to load dashboard: ${esc(r?.error||'Unknown error')}</div>`;
      return;
    }
    const d = r.data;
    const fee = d.fee || {};
    const stu = d.students || {};
    const appr = d.approvals || {};
    const alerts = d.alerts || [];
    const totalPending = Object.values(appr).reduce((s,v)=>s+v,0);

    pc.innerHTML = `
      ${alerts.length ? `<div style="margin-bottom:16px">
        ${alerts.map(a=>`<div class="alert alert-${a.type==='danger'?'error':a.type==='warning'?'warning':'info'}" style="margin-bottom:6px">⚠️ ${esc(a.msg)}</div>`).join('')}
      </div>` : ''}

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:14px;margin-bottom:20px">
        ${[
          {l:"Today's Collection",v:U.fmt(fee.collToday),c:'#16a34a',i:'💰'},
          {l:'This Month',v:U.fmt(fee.collMonth),c:'#1d4ed8',i:'📅'},
          {l:'Session Total',v:U.fmt(fee.collSession),c:'#7c3aed',i:'📊'},
          {l:'Outstanding',v:U.fmt(fee.outstanding),c:'#dc2626',i:'⚠️'},
          {l:'Bus Collections',v:U.fmt(fee.busColl),c:'#ea580c',i:'🚌'},
          {l:'Advance Collected',v:U.fmt(fee.advColl),c:'#0891b2',i:'💳'},
        ].map(s=>`<div class="stat-card">
          <div style="font-size:22px;margin-bottom:6px">${s.i}</div>
          <div style="font-size:20px;font-weight:800;color:${s.c}">${esc(s.v)}</div>
          <div style="font-size:11px;color:#6b7280;margin-top:4px">${esc(s.l)}</div>
        </div>`).join('')}
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-bottom:20px">
        <div class="card">
          <div class="card-hdr">👨‍🎓 Student Summary</div>
          <div style="padding:16px">
            ${[
              {l:'Total Students',v:stu.totalStudents||0,c:'#1d4ed8'},
              {l:'Active Students',v:stu.activeStudents||0,c:'#16a34a'},
              {l:'New Admissions',v:stu.newAdmissions||0,c:'#7c3aed'},
              {l:'Students with Dues',v:stu.studentsWithDues||0,c:'#ea580c'},
              {l:'High Defaulters (>₹5k)',v:stu.defaulters||0,c:'#dc2626'},
            ].map(s=>`<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f3f4f6">
              <span style="font-size:13px;color:#374151">${esc(s.l)}</span>
              <strong style="color:${s.c}">${esc(String(s.v))}</strong>
            </div>`).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-hdr">✅ Pending Approvals <span class="badge badge-red" style="margin-left:8px">${totalPending}</span></div>
          <div style="padding:16px">
            ${Object.keys(appr).length === 0
              ? '<div style="color:#6b7280;font-size:13px;text-align:center;padding:20px">No pending approvals</div>'
              : Object.entries(appr).map(([type,count])=>`
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #f3f4f6">
                  <span style="font-size:13px;color:#374151">${esc(type)}</span>
                  <span class="badge badge-red">${esc(String(count))}</span>
                </div>`).join('')
            }
            ${totalPending > 0 ? `<button class="btn btn-primary" style="width:100%;margin-top:12px" onclick="window.switchPrincipalPage&&window.switchPrincipalPage('principal_approvals')">
              View Approval Queue →
            </button>` : ''}
          </div>
        </div>
      </div>
    `;
  }
};
