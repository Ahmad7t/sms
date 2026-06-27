// components/SchoolLogo.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';

export function SchoolLogo({
  branding,
  size = 32
}) {
  if (branding.logoUrl) return /*#__PURE__*/React.createElement("img", {
    src: branding.logoUrl,
    style: {
      width: size,
      height: size,
      objectFit: "contain",
      borderRadius: 4
    },
    alt: "logo"
  });
  return /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: size * 0.82,
      lineHeight: 1
    }
  }, branding.logo || "🏛️");
}
