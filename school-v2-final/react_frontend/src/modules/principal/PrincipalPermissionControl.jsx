// modules/principal/PrincipalPermissionControl.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState } from 'react';

export const SUBJECTS_BY_CLASS = {
  '1': ['Hindi','English','Mathematics','EVS','Drawing'],
  '2': ['Hindi','English','Mathematics','EVS','Drawing'],
  '3': ['Hindi','English','Mathematics','Science','Social Science'],
  '4': ['Hindi','English','Mathematics','Science','Social Science'],
  '5': ['Hindi','English','Mathematics','Science','Social Science'],
  '6': ['Hindi','English','Mathematics','Science','Social Science','Sanskrit'],
  '7': ['Hindi','English','Mathematics','Science','Social Science','Sanskrit'],
  '8': ['Hindi','English','Mathematics','Science','Social Science','Sanskrit'],
  '9': ['Hindi','English','Mathematics','Science','Social Science'],
  '10': ['Hindi','English','Mathematics','Science','Social Science'],
  '11': ['Physics','Chemistry','Mathematics','English','Biology'],
  '12': ['Physics','Chemistry','Mathematics','English','Biology'],
  'Nursery': ['Hindi','English','Drawing','Activity'],
  'KG': ['Hindi','English','Mathematics','Drawing','Activity']
};

export const PRINCIPAL_PERMISSIONS_DEFAULT = {
  students: true, teachers: true, attendance: true, exams: true,
  idcard: true, admitcard: true, timetable: true, homework: true,
  transport: true, notifications: true, analytics: true,
  addStudent: true, examConfig: true, resultPublish: true,
  feeOverview: true, defaulters: true, approvals: true
};

export function PrincipalPermissionControl({ toast }) {
  const [perms, setPerms] = useState({ ...PRINCIPAL_PERMISSIONS_DEFAULT });
  const [studentPerms, setStudentPerms] = useState({ viewFees:true, viewResults:true, viewAttendance:true, downloadReports:true });
  const [teacherPerms, setTeacherPerms] = useState({ markAttendance:true, enterMarks:true, viewTimetable:true, downloadMaterial:true });

  const permGroups = [
    { label:'Academics', items:[['exams','Exams & Results'],['timetable','Timetable'],['attendance','Attendance'],['homework','Homework'],['examConfig','Exam Config'],['resultPublish','Publish Results']] },
    { label:'Students', items:[['students','Students List'],['saveStudent','Add Student'],['idcard','ID Cards'],['admitcard','Admit Cards']] },
    { label:'Finance (View)', items:[['feeOverview','Fee Overview'],['defaulters','Defaulters'],['approvals','Approval Center']] },
    { label:'Other', items:[['teachers','Teachers'],['transport','Transport'],['notifications','Notifications'],['analytics','Analytics']] }
  ];

  return React.createElement('div', null,
    React.createElement('h2', { style:{ fontSize:20, fontWeight:800, marginBottom:8 } }, '🔐 Access Control'),
    React.createElement('p', { style:{ fontSize:13, color:'#6b7280', marginBottom:20 } }, 'Control which features Principal, Students, and Teachers can access.'),

    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 } },
      React.createElement('div', { className:'card', style:{ padding:20, gridColumn:'1/-1' } },
        React.createElement('h3', { style:{ fontWeight:800, marginBottom:4 } }, '🏛️ Principal Access Control'),
        React.createElement('p', { style:{ fontSize:12, color:'#9ca3af', marginBottom:16 } }, 'Toggle which modules and actions the principal can access.'),
        permGroups.map(grp => React.createElement('div', { key:grp.label, style:{ marginBottom:16 } },
          React.createElement('div', { style:{ fontSize:12, fontWeight:700, color:'#374151', marginBottom:8, textTransform:'uppercase', letterSpacing:'.05em' } }, grp.label),
          React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:8 } },
            grp.items.map(([key, label]) => {
              const on = perms[key] !== false;
              return React.createElement('div', { key, style:{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 12px', borderRadius:8, background:on?'#f0fdf4':'#fef2f2', border:'1px solid ' + (on?'#bbf7d0':'#fecaca') } },
                React.createElement('span', { style:{ fontSize:13, fontWeight:600 } }, label),
                React.createElement('button', { onClick:()=>{ setPerms(p=>({...p,[key]:!on})); toast(on?label+' disabled for Principal':label+' enabled', on?'warning':'success'); },
                  style:{ padding:'3px 12px', borderRadius:20, border:'none', cursor:'pointer', fontSize:11, fontWeight:700, background:on?'#16a34a':'#e5e7eb', color:on?'#fff':'#6b7280' }
                }, on?'ON':'OFF')
              );
            })
          )
        ))
      ),

      React.createElement('div', { className:'card', style:{ padding:20 } },
        React.createElement('h3', { style:{ fontWeight:800, marginBottom:4 } }, '👨‍🎓 Student Portal Access'),
        React.createElement('p', { style:{ fontSize:12, color:'#9ca3af', marginBottom:14 } }, 'Control what students can see and do.'),
        Object.entries(studentPerms).map(([key, val]) => {
          const labels = { viewFees:'View Fees', viewResults:'View Results', viewAttendance:'View Attendance', downloadReports:'Download Reports' };
          return React.createElement('div', { key, style:{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 12px', borderRadius:8, background:val?'#f0fdf4':'#fef2f2', border:'1px solid '+(val?'#bbf7d0':'#fecaca'), marginBottom:6 } },
            React.createElement('span', { style:{ fontSize:13, fontWeight:600 } }, labels[key]||key),
            React.createElement('button', { onClick:()=>setStudentPerms(p=>({...p,[key]:!val})), style:{ padding:'3px 12px', borderRadius:20, border:'none', cursor:'pointer', fontSize:11, fontWeight:700, background:val?'#16a34a':'#e5e7eb', color:val?'#fff':'#6b7280' } }, val?'ON':'OFF')
          );
        })
      ),

      React.createElement('div', { className:'card', style:{ padding:20 } },
        React.createElement('h3', { style:{ fontWeight:800, marginBottom:4 } }, '👩‍🏫 Teacher Portal Access'),
        React.createElement('p', { style:{ fontSize:12, color:'#9ca3af', marginBottom:14 } }, 'Control what teachers can see and do.'),
        Object.entries(teacherPerms).map(([key, val]) => {
          const labels = { markAttendance:'Mark Attendance', enterMarks:'Enter Marks', viewTimetable:'View Timetable', downloadMaterial:'Download Material' };
          return React.createElement('div', { key, style:{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 12px', borderRadius:8, background:val?'#f0fdf4':'#fef2f2', border:'1px solid '+(val?'#bbf7d0':'#fecaca'), marginBottom:6 } },
            React.createElement('span', { style:{ fontSize:13, fontWeight:600 } }, labels[key]||key),
            React.createElement('button', { onClick:()=>setTeacherPerms(p=>({...p,[key]:!val})), style:{ padding:'3px 12px', borderRadius:20, border:'none', cursor:'pointer', fontSize:11, fontWeight:700, background:val?'#16a34a':'#e5e7eb', color:val?'#fff':'#6b7280' } }, val?'ON':'OFF')
          );
        })
      )
    ),
    React.createElement('div', { style:{ display:'flex', gap:10, marginTop:16 } },
      React.createElement('button', { className:'btn btn-primary', onClick:()=>toast('✅ Access control saved!','success') }, '💾 Save All Settings'),
      React.createElement('button', { className:'btn btn-outline', onClick:()=>{ setPerms({...PRINCIPAL_PERMISSIONS_DEFAULT}); toast('Reset to defaults','info'); } }, '↺ Reset Defaults')
    )
  );
}
