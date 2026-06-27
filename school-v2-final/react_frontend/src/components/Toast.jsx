// components/Toast.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState, useCallback } from 'react';

import { useApp } from '../context/AppContext.jsx';

export function useToast() {
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((msg, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts(p => [...p, {
      id,
      msg,
      type
    }]);
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 3800);
  }, []);
  const remove = useCallback(id => setToasts(p => p.filter(t => t.id !== id)), []);
  return {
    toasts,
    toast,
    remove
  };
}

export function Toast({
  toasts,
  remove
}) {
  const colors = {
    success: "#16a34a",
    error: "#dc2626",
    warning: "#d97706",
    info: "#0891b2"
  };
  const icons = {
    success: "✅",
    error: "❌",
    warning: "⚠️",
    info: "ℹ️"
  };
  if (!toasts.length) return null;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: "fixed",
      bottom: 24,
      right: 24,
      zIndex: 9999,
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, toasts.map(t => /*#__PURE__*/React.createElement("div", {
    key: t.id,
    onClick: () => remove(t.id),
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "11px 16px",
      background: colors[t.type] || colors.success,
      color: "#fff",
      borderRadius: 10,
      fontSize: 13.5,
      fontWeight: 500,
      boxShadow: "0 4px 18px rgba(0,0,0,.18)",
      cursor: "pointer",
      maxWidth: 360
    }
  }, /*#__PURE__*/React.createElement("span", null, icons[t.type] || "✅"), /*#__PURE__*/React.createElement("span", {
    style: {
      flex: 1
    }
  }, t.msg))));
}
