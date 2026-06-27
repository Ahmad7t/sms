// components/Sidebar.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
// FIX FE-03: add missing imports that were used but never imported
import { cx } from '../utils/helpers.js';
import { SchoolLogo } from './SchoolLogo.jsx';
import { useApp } from '../context/AppContext.jsx';

export const ROLE_MENUS = {
  admin: [{
    section: "Overview",
    items: [{
      id: "dashboard",
      label: "Dashboard",
      icon: "🏠"
    }]
  }, {
    section: "Management",
    items: [
      { id: "students",   label: "Students",    icon: "👨‍🎓" },
      { id: "teachers",   label: "Teachers",    icon: "👩‍🏫" },
      { id: "attendance", label: "Attendance",  icon: "📅" },
      { id: "accounts",   label: "Accounts",    icon: "👤" },
      { id: "transport",  label: "Transport",   icon: "🚌" }
    ]
  }, {
    section: "Finance",
    items: [{
      id: "fees",
      label: "Fee Management",
      icon: "💰"
    }, {
      id: "analytics",
      label: "Analytics",
      icon: "📊"
    }]
  }, {
    section: "Academics",
    items: [{
      id: "exams",
      label: "Exams & Results",
      icon: "📝"
    }, {
      id: "idcard",
      label: "ID Card",
      icon: "🪪"
    }, {
      id: "admitcard",
      label: "Admit Card",
      icon: "📋"
    }, {
      id: "timetable",
      label: "Timetable",
      icon: "🕐"
    }, {
      id: "homework",
      label: "Homework",
      icon: "📚"
    }, {
      id: "reportcard",
      label: "Report Card",
      icon: "📄"
    }]
  }, {
    section: "Config & Tools",
    items: [
      { id: "notifications",    label: "Notifications",  icon: "🔔" },
      { id: "notices",          label: "Notices",        icon: "📢" },
      { id: "examconfig",       label: "Exam Config",    icon: "📝" },
      { id: "classfeeconfig",   label: "Fee Config",     icon: "💰" },
      { id: "feediscounts",     label: "Fee Discounts",  icon: "🎫" },
      { id: "paymentcorrection",label: "Pay Correction", icon: "🔧" },
      { id: "accesscontrol",    label: "Access Control", icon: "🔐" },
      { id: "loadbalance",      label: "Load Balancer",  icon: "⚖️" },
      { id: "studentpromotion", label: "Promote Class",  icon: "🎓" },
      { id: "teacherleave",     label: "Leave Mgmt",     icon: "🏖️" }
    ]
  }],
  teacher: [{
    section: "My Desk",
    items: [
      { id: "dashboard",    label: "Dashboard",    icon: "🏠" },
      { id: "attendance",   label: "Attendance",   icon: "📅" },
      { id: "homework",     label: "Homework",     icon: "📚" },
      { id: "timetable",    label: "Timetable",    icon: "🕐" }
    ]
  }, {
    section: "Academics",
    items: [
      { id: "exams",        label: "Enter Marks",  icon: "📝" },
      { id: "notices",      label: "Notices",      icon: "📢" },
      { id: "notifications",label: "Notifications",icon: "🔔" },
      { id: "teacherleave", label: "My Leave",     icon: "🏖️" }
    ]
  }],
  principal: [{
    section: "Overview",
    items: [
      { id: "principal_dashboard",  label: "Dashboard",       icon: "🏛️" },
      { id: "principal_approvals",  label: "Approval Center", icon: "✅" }
    ]
  }, {
    section: "Students",
    items: [
      { id: "principal_students",   label: "Students",        icon: "👨‍🎓" },
      { id: "idcard",               label: "ID Cards",        icon: "🪪" },
      { id: "admitcard",            label: "Admit Cards",     icon: "📋" },
      { id: "studentdocs",          label: "Documents",       icon: "📁" }
    ]
  }, {
    section: "Academics",
    items: [
      { id: "attendance",           label: "Attendance",      icon: "📅" },
      { id: "exams",                label: "Exams & Results", icon: "📝" },
      { id: "timetable",            label: "Timetable",       icon: "🕐" },
      { id: "homework",             label: "Homework",        icon: "📚" },
      { id: "teachers",             label: "Teachers",        icon: "👩‍🏫" },
      { id: "accounts",             label: "Account Center",  icon: "👤" },{
        id: "examconfig",
        label: "Exam Config",
        icon: "⚙️"
      }, {
        id: "classfeeconfig",
        label: "Class Fee Config",
        icon: "💰"
      }
    ]
  }, {
    section: "Fee (View & Approve)",
    items: [
      { id: "principal_fee_overview",label: "Fee Overview",   icon: "💰" },
      { id: "principal_defaulters",  label: "Defaulters",     icon: "⚠️" },
      { id: "daily",                 label: "Daily Collection",icon: "📅" },
      { id: "monthly",               label: "Monthly Report", icon: "📆" },
      { id: "classwise",             label: "Class-wise",     icon: "🏫" },

    ]
  }, {
    section: "Approvals",
    items: [
      { id: "principal_refunds",     label: "Refunds",        icon: "↩️" },
      { id: "feediscounts",          label: "Fee Discounts",  icon: "🎫" },
      { id: "paymentcorrection",     label: "Corrections",    icon: "🔧" },
      { id: "principal_transport_report",label: "Transport",  icon: "🚌" }
    ]
  }, {
    section: "School",
    items: [
      { id: "transport",             label: "Transport",      icon: "🗺️" },
      { id: "notices",               label: "Notices",        icon: "📢" },
      { id: "notifications",         label: "Notifications",  icon: "🔔" },
      { id: "analytics",             label: "Analytics",      icon: "📊" },
      { id: "studentpromotion",      label: "Promote Class",  icon: "🎓" },
      { id: "teacherleave",          label: "Leave Mgmt",     icon: "🏖️" }
    ]
  }, {
    section: "Monitoring",
    items: [
      { id: "principal_performance", label: "Performance",    icon: "📈" },
      { id: "principal_audit",       label: "Audit Logs",     icon: "🔐" }
    ]
  }],
  accountant: [{
    section: "Fee Collection",
    items: [
      { id: "fees",             label: "Collect Fee",      icon: "💰" },
      { id: "pending",          label: "Pending Dues",     icon: "⏳" },
      { id: "ledger",           label: "Fee Ledger",       icon: "📖" },
      { id: "receipts",         label: "Receipts",         icon: "🧾" }
    ]
  }, {
    section: "Discounts & Corrections",
    items: [
      { id: "feediscounts",     label: "Fee Discounts",    icon: "🎫" },
      { id: "paymentcorrection",label: "Pay Correction",   icon: "🔧" }
    ]
  }, {
    section: "Reports",
    items: [
      { id: "daily",            label: "Daily Collection", icon: "📅" },
      { id: "monthly",          label: "Monthly Report",   icon: "📆" },
      { id: "classwise",        label: "Class-wise",       icon: "🏫" },
      { id: "defaulters",       label: "Defaulters",       icon: "⚠️" },
      { id: "analytics",        label: "Analytics",        icon: "📊" }
    ]
  }],
  parent: [{
    section: "My Child",
    items: [
      { id: "dashboard",    label: "Dashboard",    icon: "🏠" },
      { id: "attendance",   label: "Attendance",   icon: "📅" },
      { id: "fees",         label: "Fee Status",   icon: "💰" },
      { id: "exams",        label: "Results",      icon: "📝" },
      { id: "timetable",    label: "Timetable",    icon: "🕐" }
    ]
  }, {
    section: "Communication",
    items: [
      { id: "homework",     label: "Homework",     icon: "📚" },
      { id: "notifications",label: "Notices",      icon: "🔔" },
      { id: "transport",    label: "Transport",    icon: "🚌" }
    ]
  }, {
    section: "Reports",
    items: [
      { id: "reportcard",   label: "Report Card",  icon: "📄" },
      { id: "parentportal",  label: "My Portal",    icon: "🌐" }
    ]
  }],
  student: [{
    section: "My School",
    items: [
      { id: "dashboard",    label: "Dashboard",    icon: "🏠" },
      { id: "attendance",   label: "My Attendance",icon: "📅" },
      { id: "fees",         label: "Fee Status",   icon: "💰" },
      { id: "exams",        label: "My Results",   icon: "📝" },
      { id: "timetable",    label: "Timetable",    icon: "🕐" }
    ]
  }, {
    section: "Learning",
    items: [
      { id: "homework",     label: "Homework",     icon: "📚" },
      { id: "notifications",label: "Notices",      icon: "🔔" }
    ]
  }, {
    section: "Reports",
    items: [
      { id: "reportcard",   label: "Report Card",  icon: "📄" },
      { id: "parentportal",  label: "My Portal",    icon: "🌐" }
    ]
  }]
};

export const MODULE_LABELS = {
  "dashboard": "Dashboard",
  "students": "Student Management",
  "teachers": "Teacher Management",
  "attendance": "Attendance",
  "fees": "Fee Management",
  "exams": "Exams & Results",
  "reportcard": "Report Card",
  "idcard": "ID Card Generator",
  "admitcard": "Admit Card Generator",
  "timetable": "Timetable",
  "homework": "Homework",
  "transport": "Transport",
  "analytics": "Analytics",
  "notifications": "Notifications",
  "parentcomm": "Parent Communication",
  "devconfig": "Developer Config",
  "gasguide": "GAS Setup Guide",
  "collect": "Collect Fee",
  "pending": "Pending Fees",
  "ledger": "Fee Ledger",
  "receipts": "Receipts",
  "daily": "Daily Report",
  "monthly": "Monthly Report",
  "classwise": "Class-wise Report",
  "busreport": "Analytics",
  "acctreport": "Analytics",
  "daybook": "Analytics",
  "cashbook": "Analytics",
  "journal": "Analytics",
  "trial": "Analytics",
  "acctledger": "Analytics",
  "feetypes": "Fee Types",
  "classfee": "Class Fee Setup",
  "notices": "Notices & Circulars",
  "accounts": "Account Center",
  "studentpromotion": "Student Promotion",
  "exammarks": "Enter Marks",
  "teacherleave": "Leave Management",
  "studentdocs": "Student Documents",
  "auditlog": "Audit Log",
  "bulkreportcard": "Bulk Report Cards",
  "parentportal": "Parent Portal",
  "feediscounts": "Fee Discounts",
  "examconfig": "Exam Configuration",
  "classfeeconfig": "Class Fee Configuration",
  "accesscontrol": "Access Control",
  "paymentcorrection": "Payment Correction",
};

export function Sidebar({
  role,
  active,
  setActive,
  open,
  setOpen,
  onLogout
}) {
  const {
    branding,
    modules
  } = useApp();
  const menus = ROLE_MENUS[role] || ROLE_MENUS.student;
  const isLocked = id => {
    const m = modules[id];
    if (!m) return false;
    if (!m.enabled) return true;
    if (m.premium && branding.plan !== "Premium") return true;
    return false;
  };
  const isPro = id => modules[id]?.premium && branding.plan === "Premium";
  return /*#__PURE__*/React.createElement(React.Fragment, null, open && /*#__PURE__*/React.createElement("div", {
    className: "sidebar-overlay-bg" + (open ? " active" : ""),
    onClick: () => {
      setOpen(false);
      document.body.classList.remove("sidebar-open");
    },
    style: { display: "block" }
  }), /*#__PURE__*/React.createElement("nav", {
    className: cx("sidebar", open && "open")
  }, /*#__PURE__*/React.createElement("div", {
    className: "sidebar-brand"
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10
    }
  }, /*#__PURE__*/React.createElement(SchoolLogo, {
    branding: branding,
    size: 38
  }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      fontWeight: 800,
      fontSize: 15,
      color: "#fff",
      lineHeight: 1.2
    }
  }, branding.shortName, " ERP"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 10,
      color: "rgba(255,255,255,.5)",
      marginTop: 1
    }
  }, branding.name))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 5,
      marginTop: 10,
      flexWrap: "wrap"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      background: "rgba(245,158,11,.25)",
      color: "#fbbf24",
      padding: "2px 8px",
      borderRadius: 10,
      fontWeight: 700
    }
  }, branding.plan), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      background: "rgba(255,255,255,.1)",
      color: "rgba(255,255,255,.55)",
      padding: "2px 8px",
      borderRadius: 10
    }
  }, branding.academicYear))), /*#__PURE__*/React.createElement("div", {
    className: "sidebar-nav"
  }, menus.map(sec => /*#__PURE__*/React.createElement("div", {
    key: sec.section
  }, /*#__PURE__*/React.createElement("div", {
    className: "sidebar-section"
  }, sec.section), sec.items.filter(i => (!i.adminOnly || role === "admin") && (modules[i.id] === undefined || modules[i.id]?.enabled !== false)).map(item => {
    const locked = isLocked(item.id);
    const pro = isPro(item.id);
    return /*#__PURE__*/React.createElement("div", {
      key: item.id,
      className: cx("sidebar-item", active === item.id && "active", locked && "locked"),
      onClick: () => {
        setActive(item.id);
        setOpen(false);
        document.body.classList.remove("sidebar-open");
      },
      style: {
        opacity: locked ? .5 : 1,
        cursor: locked ? "not-allowed" : "pointer"
      },
      title: locked ? `${item.label} — ${modules[item.id]?.enabled === false ? "Disabled" : "Requires Premium"}` : ""
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 16,
        flexShrink: 0
      }
    }, item.icon), /*#__PURE__*/React.createElement("span", {
      style: {
        flex: 1
      }
    }, item.label), locked && /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 11
      }
    }, "\uD83D\uDD12"), !locked && pro && /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 9,
        background: "rgba(245,158,11,.3)",
        color: "#fbbf24",
        padding: "2px 6px",
        borderRadius: 8,
        fontWeight: 700
      }
    }, "PRO"));
  })))), /*#__PURE__*/React.createElement("div", {
    className: "sidebar-footer"
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: "rgba(255,255,255,.45)",
      padding: "0 12px",
      marginBottom: 8
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      textTransform: "capitalize",
      fontWeight: 700,
      color: "rgba(255,255,255,.75)"
    }
  }, role), "  ·  ", branding.academicYear), /*#__PURE__*/React.createElement("div", {
    className: "sidebar-item",
    onClick: onLogout
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 16
    }
  }, "\uD83D\uDEAA"), /*#__PURE__*/React.createElement("span", null, "Log Out")))));
}
