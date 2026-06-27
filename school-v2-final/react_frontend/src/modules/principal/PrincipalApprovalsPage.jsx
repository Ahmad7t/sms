// modules/principal/PrincipalApprovalsPage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
import { Session, U, api, toast } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalApprovalsPage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `
      <div style="display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap;align-items:center">
        <select class="fi" id="aprFilter" onchange="PrincipalApprovalsPage.filter(this.value)" style="width:160px">
          <option value="pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="all">All Requests</option>
        </select>
        
        <span id="aprCount" style="margin-left:auto;font-size:13px;color:#6b7280"></span>
      </div>
      <div id="aprContent">${U.spinner()}</div>
    `;
    await PrincipalApprovalsPage.filter('pending');
  },
  async filter(status) {
    const box = U.el('aprContent');
    if (box) box.innerHTML = U.spinner();
    const r = await api.call('getPrincipalApprovals', { status }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    if (!r?.success) { if(box) box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data || [];
    const cntEl = U.el('aprCount');
    if (cntEl) cntEl.textContent = rows.length + ' request(s)';
    if (!rows.length) { if(box) box.innerHTML = '<div class="alert alert-info">No requests found for this filter.</div>'; return; }
    if (box) box.innerHTML = `
      <div class="card">
        <table class="tbl">
          <thead><tr>
            <th>ID</th><th>Type</th><th>Student</th><th>Requested By</th>
            <th>Date</th><th>Amount</th><th>Status</th><th>Actions</th>
          </tr></thead>
          <tbody>${rows.map(req => {
            const statusBadge = req.Status === 'Approved' ? 'green' : req.Status === 'Rejected' ? 'red' : 'gold';
            return `<tr>
              <td style="font-size:11px;font-family:monospace">${esc(req.RequestID||'')}</td>
              <td><strong>${esc(req.RequestType||'')}</strong></td>
              <td>${esc(req.StudentName||'')}<br><span style="font-size:11px;color:#9ca3af">${esc(req.StudentAdmNo||'')}</span></td>
              <td>${esc(req.RequestedBy||'')}</td>
              <td style="font-size:11px">${esc(U.date(req.RequestDate))}</td>
              <td>${esc(req.Amount ? U.fmt(req.Amount) : '-')}</td>
              <td>${U.badge(req.Status||'Pending', statusBadge)}</td>
              <td>
                ${req.Status === 'Pending' ? `
                  <button class="btn btn-xs" style="background:#16a34a;color:#fff;margin-right:4px" 
                    onclick="PrincipalApprovalsPage.act('${esc(req.RequestID)}','Approved')">✅ Approve</button>
                  <button class="btn btn-xs btn-danger"
                    onclick="PrincipalApprovalsPage.act('${esc(req.RequestID)}','Rejected')">❌ Reject</button>
                ` : `<span style="font-size:11px;color:#9ca3af">${esc(req.ActionBy||'')} on ${esc(U.date(req.ActionDate))}</span>`}
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>`;
  },
  async act(id, action) {
    // M-11 fixed: was native prompt() — blocking, unstyled, broken on Android WebViews.
    // Replaced with a styled inline modal overlay (same pattern used in openNewForm below).
    await new Promise(function(resolve) {
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:300;display:flex;align-items:center;justify-content:center';
      const icon = action === 'Approved' ? '✅' : '❌';
      const color = action === 'Approved' ? '#16a34a' : '#dc2626';
      overlay.innerHTML = `
        <div style="background:#fff;border-radius:14px;padding:28px;width:400px;max-width:95vw;box-shadow:0 20px 60px rgba(0,0,0,.25)">
          <h3 style="margin:0 0 6px;font-size:16px;font-weight:800">${icon} ${action} Request</h3>
          <p style="margin:0 0 16px;font-size:13px;color:#6b7280">Request ID: <strong>${id}</strong></p>
          <div class="fg">
            <label class="fl">Comment <span style="color:#9ca3af;font-weight:400">(optional)</span></label>
            <textarea class="fi" id="_actComment" rows="3" placeholder="Add a note for audit trail…" style="resize:vertical"></textarea>
          </div>
          <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
            <button class="btn" id="_actCancel">Cancel</button>
            <button class="btn btn-primary" id="_actConfirm" style="background:${color};border-color:${color}">${icon} Confirm ${action}</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      document.getElementById('_actCancel').onclick = function() { overlay.remove(); resolve(null); };
      document.getElementById('_actConfirm').onclick = function() {
        const c = (document.getElementById('_actComment')?.value || '').trim();
        overlay.remove();
        resolve(c);
      };
    }).then(async function(comment) {
      if (comment === null) return; // cancelled
      const r = await api.call('processPrincipalApproval', {
        requestId: id, action, comment,
        actionBy: Session.userId || 'principal'
      }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
      if (r?.success) {
        toast(`Request ${action}`, 'success');
        const sel = U.el('aprFilter');
        await PrincipalApprovalsPage.filter(sel ? sel.value : 'pending');
      } else {
        toast(r?.error || 'Failed', 'error');
      }
    });
  },
  openNewForm() {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:200;display:flex;align-items:center;justify-content:center';
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:28px;width:480px;max-width:95vw;max-height:90vh;overflow-y:auto">
        <h3 style="margin:0 0 20px;font-size:16px;font-weight:800">📋 New Approval Request</h3>
        <div class="fg"><label class="fl">Request Type</label>
          <select class="fi" id="nrType">
            <option>Merit Discount</option><option>Sports Discount</option><option>Financial Assistance</option>
            <option>Staff Benefit</option><option>Siblion-Sibling</option><option>Concession-Financial</option><option>Concession-StaffChild</option>
            <option>Discount-Early</option><option>Discount-Annual</option><option>Refund-Excess</option>
            <option>Refund-Duplicate</option><option>RouteChange</option><option>FineWaiver</option>
            <option>PaymentCorrection</option><option>ReceiptCancellation</option>
          </select></div>
        <div class="fg"><label class="fl">Student Admission No</label><input class="fi" id="nrAdmNo" placeholder="e.g. STU001"/></div>
        <div class="fg"><label class="fl">Student Name</label><input class="fi" id="nrName" placeholder="Full name"/></div>
        <div class="fg"><label class="fl">Amount (if applicable)</label><input class="fi" id="nrAmt" type="number" placeholder="0"/></div>
        <div class="fg"><label class="fl">Reason</label><textarea class="fi" id="nrReason" rows="3" placeholder="Explain the request..."></textarea></div>
        <div class="fg"><label class="fl">Supporting Notes</label><input class="fi" id="nrNotes" placeholder="Any additional notes"/></div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
          <button class="btn" onclick="this.closest('div[style*=fixed]').remove()">Cancel</button>
          <button class="btn btn-primary" onclick="PrincipalApprovalsPage.submitNew(this.closest('div[style*=fixed]'))">Submit</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
  },
  async submitNew(overlay) {
    const payload = {
      requestType: U.el('nrType')?.value,
      studentAdmNo: U.el('nrAdmNo')?.value,
      studentName: U.el('nrName')?.value,
      amount: U.el('nrAmt')?.value,
      reason: U.el('nrReason')?.value,
      notes: U.el('nrNotes')?.value,
      requestedBy: Session.userId || 'principal',
      requestedByRole: Session.role || 'principal'
    };
    const r = await api.call('submitApprovalRequest', payload).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    if (r?.success) {
      toast('Request submitted: ' + r.data.id, 'success');
      overlay.remove();
      await PrincipalApprovalsPage.filter('pending');
    } else {
      toast(r?.error || 'Failed', 'error');
    }
  }
};
