// modules/parentComm/ParentCommModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState } from 'react';
// FIX HIGH-3: removed toast import from globals — toast is received as a prop

export function ParentCommModule({
  toast
}) {
  const [msg, setMsg] = useState("");
  const [to, setTo] = useState("All Parents");
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: {
      fontSize: 20,
      fontWeight: 800,
      marginBottom: 20
    }
  }, "\uD83D\uDCAC Parent Communication"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "min(280px,100%) 1fr",
      gap: 20
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      padding: 0,
      overflow: "hidden"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      padding: "12px 16px",
      borderBottom: "1px solid #f3f4f6",
      fontWeight: 700,
      fontSize: 13
    }
  }, "Conversations"), [{
    p: "Mr. Sharma (Aryan's Father)",
    l: "Thank you!",
    t: "10:45 AM",
    u: 0
  }, {
    p: "Mrs. Singh (Priya's Mother)",
    l: "When is PTM?",
    t: "Yesterday",
    u: 2
  }, {
    p: "Mr. Verma (Rahul's Father)",
    l: "Fee receipt received.",
    t: "Mon",
    u: 0
  }].map((c, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: {
      padding: "11px 16px",
      borderBottom: "1px solid #f3f4f6",
      cursor: "pointer"
    },
    onClick: () => toast("Opening chat with " + c.p, "info")
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      marginBottom: 2
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontWeight: 600,
      fontSize: 13
    }
  }, c.p), c.u > 0 && /*#__PURE__*/React.createElement("span", {
    className: "badge badge-blue",
    style: {
      fontSize: 10
    }
  }, c.u)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: "#6b7280"
    }
  }, c.l), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 11,
      color: "#9ca3af",
      marginTop: 1
    }
  }, c.t)))), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      padding: 24
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontWeight: 700,
      marginBottom: 16
    }
  }, "Broadcast Message"), /*#__PURE__*/React.createElement("div", {
    className: "form-group"
  }, /*#__PURE__*/React.createElement("label", {
    className: "form-label"
  }, "Send To"), /*#__PURE__*/React.createElement("select", {
    className: "form-input",
    value: to,
    onChange: e => setTo(e.target.value)
  }, ["All Parents", "Class 10 Parents", "Class 9 Parents", "Class 8 Parents", "Class 7 Parents", "Class 6 Parents", "Class 5 Parents", "Class 4 Parents", "Class 3 Parents", "Class 2 Parents", "Class 1 Parents", "UKG Parents", "LKG Parents"].map(o => /*#__PURE__*/React.createElement("option", {
    key: o
  }, o)))), /*#__PURE__*/React.createElement("div", {
    className: "form-group"
  }, /*#__PURE__*/React.createElement("label", {
    className: "form-label"
  }, "Message"), /*#__PURE__*/React.createElement("textarea", {
    className: "form-input",
    rows: 5,
    value: msg,
    onChange: e => setMsg(e.target.value),
    placeholder: "Type message\u2026",
    style: {
      resize: "vertical"
    }
  })), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary",
    onClick: () => {
      if (!msg.trim()) {
        toast("Empty message", "error");
        return;
      }
      toast("Sent to " + to, "success");
      setMsg("");
    }
  }, "Send Message"))));
}
