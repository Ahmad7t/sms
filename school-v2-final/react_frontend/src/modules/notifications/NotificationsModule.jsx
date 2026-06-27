// M-1 DEPRECATED: This file is superseded by the Enhanced version.
// It is kept as a stub to prevent import-not-found errors during migration.
// Safe to delete once all import references are confirmed removed.
// modules/notifications/NotificationsModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';

export function NotificationsModule() {
  const notices = [{
    t: "Annual Sports Day — 20 January 2026",
    d: "2026-01-05",
    type: "Event",
    urgent: true
  }, {
    t: "Fee Deadline — 31 January 2026",
    d: "2026-01-02",
    type: "Finance",
    urgent: true
  }, {
    t: "Parent-Teacher Meeting — 15 January",
    d: "2025-12-28",
    type: "Meeting",
    urgent: false
  }, {
    t: "Republic Day — 26 January (Holiday)",
    d: "2025-12-26",
    type: "Holiday",
    urgent: false
  }, {
    t: "Half-day — 12 January",
    d: "2025-12-24",
    type: "Holiday",
    urgent: false
  }];
  const icons = {
    Event: "🎉",
    Finance: "💰",
    Meeting: "🤝",
    Holiday: "🏖️"
  };
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: {
      fontSize: 20,
      fontWeight: 800,
      marginBottom: 20
    }
  }, "\uD83D\uDD14 Notifications & Notices"), notices.map((n, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    className: "card",
    style: {
      padding: 16,
      marginBottom: 10,
      display: "flex",
      gap: 14,
      alignItems: "flex-start",
      borderLeft: `4px solid ${n.urgent ? "#dc2626" : "var(--primary)"}`
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 22
    }
  }, icons[n.type] || "📢"), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontWeight: 700,
      fontSize: 14
    }
  }, n.t), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: "#6b7280",
      marginTop: 3
    }
  }, "Posted: ", n.d, " \xB7 ", n.type)), n.urgent && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 11,
      background: "#fef2f2",
      color: "#dc2626",
      padding: "2px 8px",
      borderRadius: 10,
      fontWeight: 700
    }
  }, "URGENT"))));
}
