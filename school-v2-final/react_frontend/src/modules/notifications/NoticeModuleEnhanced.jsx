// modules/notifications/NoticeModuleEnhanced.jsx
// Fixed: notices now loaded from API on mount; sendNotice calls API

import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { CLASSES, SECTIONS } from '../../utils/constants.js';

export function NoticeModuleEnhanced({ toast, role }) {
  const { api } = useApp();
  const SEED_NOTICES = [
    { id:'N001', title:'Annual Day Celebration', body:'Annual Day will be celebrated on 15th March 2026. All students must be present.', target:'All', targetDetail:'', channel:'System', priority:'high', date:'2025-06-01', sentBy:'principal', reads:142 },
    { id:'N002', title:'Fee Reminder — Quarter 2', body:'Q2 fees are due by 15th June. Late fee of ₹100 will be charged after due date.', target:'Parents (Fee Defaulters)', targetDetail:'', channel:'SMS', priority:'urgent', date:'2025-06-03', sentBy:'accountant', reads:38 },
    { id:'N003', title:'Summer Holiday Notice', body:'School will remain closed from 20th May to 10th June for summer vacations.', target:'All', targetDetail:'', channel:'System', priority:'normal', date:'2025-05-15', sentBy:'principal', reads:580 },
    { id:'N004', title:'Staff Meeting — June 5', body:'Compulsory staff meeting on June 5th at 9 AM in the conference room.', target:'Teachers Only', targetDetail:'', channel:'System', priority:'normal', date:'2025-06-02', sentBy:'admin', reads:22 },
  ];
  const [notices, setNotices] = React.useState(SEED_NOTICES);
  const [loadingNotices, setLoadingNotices] = React.useState(true);
  const [modal, setModal] = React.useState(null);
  const [form, setForm] = React.useState({ title:'', body:'', target:'All', targetDetail:'', channel:'System', priority:'normal', classTarget:'', sectionTarget:'' });
  const [sending, setSending] = React.useState(false);

  // Load from API on mount
  React.useEffect(function() {
    api.call('getNotices', { role: role }).then(function(r) {
      setLoadingNotices(false);
      if (r && r.success && Array.isArray(r.data) && r.data.length > 0) {
        setNotices(r.data);
      }
    }).catch(function() { /* keep seed data */ });
  }, [role]);

  // Teachers can only send notices to their assigned class — not to all users
  const isTeacher = role === 'teacher';
  const TARGET_GROUPS = isTeacher ? [
    { value:'Class Specific', label:'🏫 My Assigned Class', desc:'Students & parents of your assigned class' },
    { value:'Class & Section', label:'📋 Specific Class + Section', desc:'Exact class-section group you teach' },
  ] : [
    { value:'All', label:'🌐 Everyone (All Users)', desc:'All students, parents, teachers, staff' },
    { value:'Students Only', label:'👨‍🎓 Students Only', desc:'All enrolled students' },
    { value:'Parents Only', label:'👪 Parents Only', desc:'All registered parents' },
    { value:'Students & Parents', label:'👨‍👩‍👧 Students & Parents', desc:'Both students and parents' },
    { value:'Teachers Only', label:'👩‍🏫 Teachers Only', desc:'All teaching staff' },
    { value:'Staff (Teachers + Accountants)', label:'👥 All Staff', desc:'Teachers, accountants, admin staff' },
    { value:'Parents (Fee Defaulters)', label:'⚠️ Fee Defaulters', desc:'Parents with pending fee dues' },
    { value:'Class Specific', label:'🏫 Specific Class', desc:'Select class and section below' },
    { value:'Class & Section', label:'📋 Class + Section', desc:'Exact class-section group' },
  ];

  const CHANNELS = [
    { value:'System', label:'🔔 System Notification', desc:'In-app only' },
    { value:'Email', label:'📧 Email', desc:'Sent to registered email' },
    { value:'SMS', label:'📱 SMS', desc:'To registered phone number' },
    { value:'WhatsApp', label:'💬 WhatsApp', desc:'Via WhatsApp Business' },
    { value:'All Channels', label:'📡 All Channels', desc:'System + Email + SMS' },
  ];

  async function sendNotice() {
    if (!form.title || !form.body) { toast('Title and message are required', 'error'); return; }
    if (form.target === 'Class Specific' && !form.classTarget) { toast('Select target class', 'error'); return; }
    setSending(true);
    const td = form.target === 'Class Specific' ? 'Class ' + form.classTarget :
               form.target === 'Class & Section' ? 'Class ' + form.classTarget + (form.sectionTarget ? '-' + form.sectionTarget : '') : '';
    const payload = { ...form, targetDetail: td, date: new Date().toISOString().slice(0, 10), sentBy: role };
    const r = await api.call('saveNotice', payload).catch(function() { return { success: false }; });
    const newId = (r && r.success && r.data && r.data.id) ? r.data.id : 'N' + Date.now();
    const n = { id: newId, ...payload, reads: 0 };
    setNotices(function(p) { return [n, ...p]; });
    setSending(false);
    setModal(null);
    toast('📢 Notice sent to: ' + form.target + (td ? ' (' + td + ')' : ''), 'success');
    setForm({ title:'', body:'', target:'All', targetDetail:'', channel:'System', priority:'normal', classTarget:'', sectionTarget:'' });
  }

  const [expandedNotice, setExpandedNotice] = React.useState(null);

  const PRIORITY_BADGE = { normal:'badge-blue', high:'badge-gold', urgent:'badge-red' };

  return React.createElement('div', null,
    React.createElement('div', { className:'page-hdr', style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '📢 Notices & Circulars'),
      React.createElement('button', { className:'btn btn-primary btn-sm', onClick:()=>setModal('send') }, '+ Send Notice')
    ),
    React.createElement('div', null,
      React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:12 } },
        notices.slice((noticePage-1)*NOTICE_PAGE_SIZE, noticePage*NOTICE_PAGE_SIZE).map(n => React.createElement('div', { key:n.id, className:'card', style:{ padding:'14px 18px', cursor:'pointer' },
        onClick:()=>setExpandedNotice(n)
      },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:10, flexWrap:'wrap' } },
          React.createElement('div', { style:{ flex:1 } },
            React.createElement('div', { style:{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:5 } },
              React.createElement('span', { style:{ fontWeight:800, fontSize:14 } }, n.title),
              React.createElement('span', { className:'badge ' + (PRIORITY_BADGE[n.priority]||'badge-blue') }, n.priority),
              React.createElement('span', { style:{ fontSize:11, color:'#9ca3af' } }, n.date)
            ),
            React.createElement('p', { style:{ fontSize:13, color:'#6b7280', margin:'4px 0 8px', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' } }, n.body),
            React.createElement('div', { style:{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' } },
              React.createElement('span', { className:'badge badge-green' }, '🎯 ' + n.target + (n.targetDetail?' — '+n.targetDetail:'')),
              React.createElement('span', { className:'badge badge-blue' }, n.channel),
              React.createElement('span', { style:{ fontSize:11, color:'#9ca3af' } }, '👁 ' + n.reads + ' reads'),
              React.createElement('span', { style:{ fontSize:11, color:'var(--primary)', marginLeft:'auto' } }, '↗ Read full')
            )
          ),
          React.createElement('button', { className:'btn btn-xs', style:{ background:'#fef2f2', color:'#dc2626', border:'1px solid #fca5a5', flexShrink:0 },
            onClick:e=>{ e.stopPropagation(); setNotices(p=>p.filter(x=>x.id!==n.id)); }
          }, '🗑')
        )
      ))
      ),
      React.createElement(Pagination, {
        page: noticePage,
        totalPages: Math.max(1, Math.ceil(notices.length / NOTICE_PAGE_SIZE)),
        total: notices.length,
        pageSize: NOTICE_PAGE_SIZE,
        onPageChange: setNoticePage,
        itemLabel: 'notices'
      })
    ),
    /* Notice full-view modal */
    expandedNotice && React.createElement('div', { className:'modal-bg', onClick:()=>setExpandedNotice(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:600 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16 } },
          React.createElement('div', null,
            React.createElement('h3', { style:{ fontWeight:800, fontSize:18, marginBottom:4 } }, expandedNotice.title),
            React.createElement('div', { style:{ display:'flex', gap:6, flexWrap:'wrap' } },
              React.createElement('span', { className:'badge ' + (PRIORITY_BADGE[expandedNotice.priority]||'badge-blue') }, expandedNotice.priority),
              React.createElement('span', { className:'badge badge-green' }, expandedNotice.target),
              React.createElement('span', { style:{ fontSize:12, color:'#9ca3af' } }, expandedNotice.date),
              React.createElement('span', { style:{ fontSize:12, color:'#9ca3af' } }, '· by ' + (expandedNotice.sentBy||'—'))
            )
          ),
          React.createElement('button', { onClick:()=>setExpandedNotice(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer', color:'#6b7280' } }, '×')
        ),
        React.createElement('div', { style:{ background:'#f9fafb', borderRadius:10, padding:'16px 18px', fontSize:14, lineHeight:1.7, color:'#374151', whiteSpace:'pre-wrap', marginBottom:16, minHeight:80 } }, expandedNotice.body),
        React.createElement('div', { style:{ display:'flex', gap:8, flexWrap:'wrap', fontSize:12, color:'#9ca3af' } },
          React.createElement('span', null, '📡 Channel: ' + (expandedNotice.channel||'System')),
          React.createElement('span', null, '· 👁 ' + (expandedNotice.reads||0) + ' reads')
        ),
        React.createElement('button', { className:'btn btn-outline w-full', style:{ marginTop:16 }, onClick:()=>setExpandedNotice(null) }, 'Close')
      )
    ),
    modal === 'send' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:580 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800, fontSize:17 } }, '📢 Send New Notice'),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Notice Title *'),
          React.createElement('input', { className:'form-input', placeholder:'e.g. Fee Reminder — June 2026', value:form.title, onChange:e=>setForm(p=>({...p,title:e.target.value})) })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Message *'),
          React.createElement('textarea', { className:'form-input form-textarea', rows:4, placeholder:'Write notice content…', value:form.body, onChange:e=>setForm(p=>({...p,body:e.target.value})) })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, '🎯 Target Audience'),
          React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 } },
            TARGET_GROUPS.map(tg => React.createElement('label', { key:tg.value, style:{ display:'flex', alignItems:'center', gap:8, padding:'8px 10px', borderRadius:8, border:'1.5px solid', borderColor:form.target===tg.value?'var(--primary)':'#e5e7eb', background:form.target===tg.value?'#eff6ff':'#fff', cursor:'pointer', transition:'all .1s' } },
              React.createElement('input', { type:'radio', name:'target', value:tg.value, checked:form.target===tg.value, onChange:()=>setForm(p=>({...p,target:tg.value})), style:{ display:'none' } }),
              React.createElement('div', null,
                React.createElement('div', { style:{ fontSize:12, fontWeight:700, color:form.target===tg.value?'var(--primary)':'#374151' } }, tg.label),
                React.createElement('div', { style:{ fontSize:10, color:'#9ca3af' } }, tg.desc)
              )
            ))
          )
        ),
        (form.target === 'Class Specific' || form.target === 'Class & Section') && React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:12 } },
          React.createElement('div', { className:'form-group', style:{ flex:1 } },
            React.createElement('label', { className:'form-label' }, 'Class'),
            React.createElement('select', { className:'form-select', value:form.classTarget, onChange:e=>setForm(p=>({...p,classTarget:e.target.value})) },
              React.createElement('option', { value:'' }, 'Select'),
              CLASSES.map(c => React.createElement('option', { key:c }, c))
            )
          ),
          form.target === 'Class & Section' && React.createElement('div', { className:'form-group', style:{ flex:1 } },
            React.createElement('label', { className:'form-label' }, 'Section'),
            React.createElement('select', { className:'form-select', value:form.sectionTarget, onChange:e=>setForm(p=>({...p,sectionTarget:e.target.value})) },
              React.createElement('option', { value:'' }, 'All Sections'),
              SECTIONS.map(s => React.createElement('option', { key:s }, s))
            )
          )
        ),
        React.createElement('div', { className:'form-grid-2', style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 } },
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, '📡 Channel'),
            React.createElement('select', { className:'form-select', value:form.channel, onChange:e=>setForm(p=>({...p,channel:e.target.value})) },
              CHANNELS.map(c => React.createElement('option', { key:c.value, value:c.value }, c.label + ' — ' + c.desc))
            )
          ),
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, 'Priority'),
            React.createElement('select', { className:'form-select', value:form.priority, onChange:e=>setForm(p=>({...p,priority:e.target.value})) },
              [['normal','🔵 Normal'],['high','🟡 High'],['urgent','🔴 Urgent']].map(([v,l]) => React.createElement('option', { key:v, value:v }, l))
            )
          )
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:sendNotice, disabled:sending }, sending?'Sending…':'📤 Send Notice'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setModal(null) }, 'Cancel')
        )
      )
    )
  );
}
