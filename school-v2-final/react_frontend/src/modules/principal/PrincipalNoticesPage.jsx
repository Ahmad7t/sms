// modules/principal/PrincipalNoticesPage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
import { Session, U, api, toast } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalNoticesPage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `
      <div class="card">
        <div class="card-hdr">📢 Send Notice / Communication</div>
        <div style="padding:20px">
          <div class="fg"><label class="fl">Notice Title</label>
            <input class="fi" id="ntcTitle" placeholder="e.g. Fee Reminder — March 2025"/></div>
          <div class="fg"><label class="fl">Message</label>
            <textarea class="fi" id="ntcMsg" rows="5" placeholder="Write your message here..."></textarea></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="fg"><label class="fl">Target Audience</label>
              <select class="fi" id="ntcAudience">
                <option value="All">All Parents & Students</option>
                <option value="Parents">Parents Only</option>
                <option value="Defaulters">Defaulters Only</option>
                <option value="Students">Students Only</option>
                <option value="Teachers">Teachers Only</option>
              </select></div>
            <div class="fg"><label class="fl">Channel</label>
              <select class="fi" id="ntcChannel">
                <option value="System">System Notification</option>
                <option value="Email">Email</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="SMS">SMS</option>
              </select></div>
          </div>
          <button class="btn btn-primary" style="min-width:160px" onclick="PrincipalNoticesPage.send()">
            📤 Send Notice
          </button>
        </div>
      </div>
      <div id="ntcStatus" style="margin-top:12px"></div>`;
  },
  async send() {
    const title = U.el('ntcTitle')?.value?.trim();
    const msg = U.el('ntcMsg')?.value?.trim();
    if (!title || !msg) { toast('Title and message are required', 'error'); return; }
    const r = await api.call('sendPrincipalNotice', {
      title, message: msg,
      targetAudience: U.el('ntcAudience').catch(function(e){ return {success:false,error:e?.message||'Network error'}; })?.value || 'All',
      channel: U.el('ntcChannel')?.value || 'System',
      sentBy: Session.userId || 'principal'
    });
    const box = U.el('ntcStatus');
    if (r?.success) {
      toast('Notice sent: ' + r.data.id, 'success');
      if (box) box.innerHTML = `<div class="alert alert-success">✅ Notice sent successfully! ID: ${esc(r.data.id)}</div>`;
      U.el('ntcTitle').value = '';
      U.el('ntcMsg').value = '';
    } else {
      toast(r?.error || 'Failed to send', 'error');
      if (box) box.innerHTML = `<div class="alert alert-error">❌ ${esc(r?.error||'Failed')}</div>`;
    }
  }
};
