// components/LockedModule.jsx
import React from 'react';
import { useApp } from '../context/AppContext.jsx';

var MODULE_LABELS = {
  students:'Students', teachers:'Teachers', attendance:'Attendance',
  fees:'Fee Collection', exams:'Exams', timetable:'Timetable',
  homework:'Homework', transport:'Transport', analytics:'Analytics',
  accounts:'Account Center', principal:'Principal Panel',
  idcard:'ID Cards', admitcard:'Admit Cards',
  notifications:'Notifications', parentcomm:'Parent Communication',
};

export function LockedModule({ id, reason }) {
  const { modules } = useApp();
  const m = modules[id] || { label: MODULE_LABELS[id] || id };
  const label = m.label || MODULE_LABELS[id] || id;

  const cfg = reason === 'license'
    ? { icon:'🔑', border:'#fca5a5', msg:'This module is not included in your current subscription. Contact your ERP provider to enable it.' }
    : reason === 'plan'
    ? { icon:'⭐', border:'#fbbf24', msg:'This is a Premium module. Upgrade your plan to unlock it.' }
    : { icon:'🔒', border:'#d1d5db', msg:'This module is disabled. Enable it in Dev Config → Module Access Control.' };

  return React.createElement('div', {
    style: { padding:60, textAlign:'center', background:'#fafafa', borderRadius:16, border:'2px dashed ' + cfg.border }
  },
    React.createElement('div', { style:{ fontSize:52, marginBottom:14 } }, cfg.icon),
    React.createElement('h3',  { style:{ fontSize:18, fontWeight:800, marginBottom:8 } }, label),
    React.createElement('p',   { style:{ fontSize:14, color:'#6b7280', maxWidth:360, margin:'0 auto' } }, cfg.msg)
  );
}
