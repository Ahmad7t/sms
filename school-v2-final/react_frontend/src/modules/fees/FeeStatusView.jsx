// modules/fees/FeeStatusView.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';

export function FeeStatusView({ role, userId }) {
  const { api } = useApp();
  const [profile, setProfile] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');

  React.useEffect(function() {
    // Resolve the correct student ID: parent → first linked child, student → self
    var studentId = userId || 'STU001';
    setLoading(true);
    setLoadError('');
    api.call('getStudentFeeProfile', { studentId: studentId }).then(function(r) {
      if (r && r.success && r.data) {
        setProfile(r.data);
      } else {
        // Never show fabricated fee data to a real parent/student — that
        // would display fake dues/payments as if they belonged to their
        // actual child. Surface a clear error instead.
        setProfile(null);
        setLoadError((r && r.message) || 'Could not load fee status. Please try again later or contact the school office.');
      }
      setLoading(false);
    }).catch(function() {
      setProfile(null);
      setLoadError('Network error — could not load fee status.');
      setLoading(false);
    });
  }, [userId]);

  if (loading) return React.createElement("div", { style:{ padding:40, textAlign:"center" } }, React.createElement(Spinner, null));
  if (loadError) return React.createElement("div", { style:{ padding:40, textAlign:"center", color:"#dc2626" } }, "⚠️ " + loadError);
  if (!profile) return React.createElement("div", { style:{ padding:40, textAlign:"center", color:"#9ca3af" } }, "No fee data found.");

  var stu = profile.student;
  var summary = profile.summary || {};
  var ledger = profile.ledger || [];
  var hasDue = (summary.totalDue || 0) > 0;

  return React.createElement("div", null,
    React.createElement("h2", { style:{ fontSize:20, fontWeight:800, marginBottom:16 } }, "💰 Fee Status"),
    // Summary
    React.createElement("div", { className:"card", style:{ padding:"16px 18px", marginBottom:16, background:hasDue?"linear-gradient(135deg,#fef2f2,#fff8f8)":"linear-gradient(135deg,#f0fdf4,#fff)" } },
      React.createElement("div", { style:{ display:"flex", gap:16, flexWrap:"wrap", alignItems:"center" } },
        React.createElement("div", { style:{ flex:1 } },
          React.createElement("div", { style:{ fontWeight:800, fontSize:16 } }, stu.name),
          React.createElement("div", { style:{ fontSize:12, color:"#6b7280", marginTop:3 } }, "Class " + stu.class + (stu.section?"-"+stu.section:"") + " · Roll " + stu.roll + " · " + (stu.admissionNo||""))
        ),
        React.createElement("div", { style:{ display:"flex", gap:14, flexWrap:"wrap" } },
          [
            { l:"Total Charged", v:"₹"+(summary.totalCharged||0).toLocaleString("en-IN"), c:"#374151" },
            { l:"Paid",          v:"₹"+(summary.totalPaid||0).toLocaleString("en-IN"),    c:"#16a34a" },
            { l:"Due",           v:"₹"+(summary.totalDue||0).toLocaleString("en-IN"),     c: hasDue?"#dc2626":"#16a34a" },
          ].map(function(st) {
            return React.createElement("div", { key:st.l, style:{ textAlign:"center" } },
              React.createElement("div", { style:{ fontSize:18, fontWeight:800, color:st.c } }, st.v),
              React.createElement("div", { style:{ fontSize:10, color:"#9ca3af", marginTop:2 } }, st.l)
            );
          })
        )
      )
    ),
    hasDue && React.createElement("div", { style:{ background:"#fef2f2", border:"1px solid #fca5a5", borderRadius:8, padding:"10px 14px", marginBottom:14, fontSize:13, color:"#dc2626" } },
      "⚠️ You have ₹" + (summary.totalDue||0).toLocaleString("en-IN") + " in pending fees. Please visit school or contact the accountant to make payment."
    ),
    // Ledger
    React.createElement("div", { className:"card" },
      React.createElement("div", { className:"card-hdr" }, "📊 Fee Ledger"),
      React.createElement("div", { className:"table-wrap" },
        React.createElement("table", { className:"table" },
          React.createElement("thead", null, React.createElement("tr", null,
            ["Month","Fee Type","Charged","Paid","Due","Status"].map(function(hd){ return React.createElement("th",{key:hd},hd); })
          )),
          React.createElement("tbody", null,
            ledger.map(function(row) {
              var due = parseFloat(row.due||0);
              var st = row.status === "paid" ? { cls:"badge-green", l:"✅ Paid" } : row.status === "partial" ? { cls:"badge-gold", l:"⚡ Partial" } : { cls:"badge-red", l:"❌ Unpaid" };
              return React.createElement("tr", { key:row.id, style:{ background: due>0?"#fff8f8":"" } },
                React.createElement("td", null, row.monthYear||row.month),
                React.createElement("td", { style:{ fontWeight:600 } }, row.feeTypeName),
                React.createElement("td", null, "₹"+(parseFloat(row.charged||0)).toLocaleString("en-IN")),
                React.createElement("td", { style:{ color:"#16a34a", fontWeight:600 } }, "₹"+(parseFloat(row.paid||0)).toLocaleString("en-IN")),
                React.createElement("td", { style:{ color:due>0?"#dc2626":"#9ca3af", fontWeight:due>0?700:400 } }, due>0?"₹"+due.toLocaleString("en-IN"):"—"),
                React.createElement("td", null, React.createElement("span", { className:"badge "+st.cls }, st.l))
              );
            })
          )
        )
      )
    )
  );
}
