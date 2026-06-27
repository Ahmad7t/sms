// components/PrintPreview.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useRef } from 'react';

export function PrintPreview({
  children,
  title,
  onClose
}) {
  const ref = useRef();
  function doPrint() {
    const w = window.open("", "_blank", "width=900,height=700");
    w.document.write(`<html><head><title>${title}</title><style>
      *{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif}
      .no-print{display:none!important}
      @page{margin:10mm}
      @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    </style></head><body>${ref.current.innerHTML}
    <scr"+"ipt>window.onload=()=>{window.print();window.onafterprint=()=>window.close();}<\/scr"+"ipt>

</body></html>`);
    w.document.close();
  }
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "no-print",
    style: {
      display: "flex",
      justifyContent: "flex-end",
      gap: 8,
      marginBottom: 16
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    style: {
      padding: "6px 14px",
      border: "1px solid #d1d5db",
      borderRadius: 8,
      background: "#fff",
      cursor: "pointer",
      fontSize: 13
    }
  }, "\u2715 Close Preview"), /*#__PURE__*/React.createElement("button", {
    onClick: doPrint,
    style: {
      padding: "6px 16px",
      background: "var(--primary)",
      color: "#fff",
      border: "none",
      borderRadius: 8,
      cursor: "pointer",
      fontSize: 13,
      fontWeight: 700
    }
  }, "\uD83D\uDDA8\uFE0F Print Now")), /*#__PURE__*/React.createElement("div", {
    ref: ref
  }, children));
}
