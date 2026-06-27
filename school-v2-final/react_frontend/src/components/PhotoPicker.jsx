// components/PhotoPicker.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useRef } from 'react';

export function PhotoPicker({
  value,
  onChange,
  size = 80
}) {
  const ref = useRef();
  function pick(e) {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      alert("Photo must be under 2MB");
      return;
    }
    const r = new FileReader();
    r.onload = ev => onChange(ev.target.result);
    r.readAsDataURL(f);
  }
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 6
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: () => ref.current.click(),
    style: {
      width: size,
      height: size,
      borderRadius: "50%",
      border: "2px dashed #d1d5db",
      background: "#f9fafb",
      cursor: "pointer",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: size * 0.38
    }
  }, value ? /*#__PURE__*/React.createElement("img", {
    src: value,
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover"
    }
  }) : "📷"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => ref.current.click(),
    style: {
      fontSize: 11,
      padding: "3px 10px",
      border: "1px solid #d1d5db",
      borderRadius: 6,
      background: "#fff",
      cursor: "pointer"
    }
  }, value ? "Change Photo" : "Upload Photo"), value && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => onChange(""),
    style: {
      fontSize: 11,
      padding: "2px 8px",
      border: "1px solid #fca5a5",
      borderRadius: 6,
      background: "#fef2f2",
      color: "#dc2626",
      cursor: "pointer"
    }
  }, "Remove"), /*#__PURE__*/React.createElement("input", {
    ref: ref,
    type: "file",
    accept: "image/*",
    style: {
      display: "none"
    },
    onChange: pick
  }));
}
