// pages/DevConfig.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState } from 'react';

import { useApp } from '../context/AppContext.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { SchoolLogo } from '../components/SchoolLogo.jsx';
import {
  checkLicense, getLicenseKey, setLicenseKey,
  clearAllLicense, setCachedLicense, expiryLabel, daysUntilExpiry
} from '../utils/license.js';
import { persistJSON } from '../utils/storage.js';

export function DevConfig({
  toast
}) {
  const {
    branding,
    setBranding,
    modules,
    setModules,
    license,
    setLicense,
  } = useApp();
  const [draftB, setDraftB] = useState({
    ...branding
  });
  const [draftM, setDraftM] = useState(JSON.parse(JSON.stringify(modules)));

  // License panel state
  const [licKey, setLicKey]         = useState(getLicenseKey);
  const [licStatus, setLicStatus]   = useState(null);  // result from last activate
  const [licLoading, setLicLoading] = useState(false);
  const bC = Object.keys(draftB).filter(k => draftB[k] !== branding[k]).length;
  const mC = Object.keys(draftM).filter(k => draftM[k]?.enabled !== modules[k]?.enabled || draftM[k]?.premium !== modules[k]?.premium).length;
  const total = bC + mC;
  function apply() {
    if (!draftB.name?.trim()) {
      toast("School name cannot be empty", "error");
      return;
    }
    setBranding({
      ...draftB
    });
    setModules(JSON.parse(JSON.stringify(draftM)));
    // Also save immediately to cookie-backed storage so settings survive localStorage clears
    try { persistJSON('vmps_branding', draftB); } catch(e) {}
    toast(`✅ ${total} change${total !== 1 ? "s" : ""} applied!`, "success");
  }
  function reset() {
    setDraftB({
      ...branding
    });
    setDraftM(JSON.parse(JSON.stringify(modules)));
    toast("Draft reset", "info");
  }
  // LICENSE SECTION rendered as separate variable to avoid bracket counting issues
  var licenseSection = React.createElement("div", { style:{ marginTop:28 } },
    React.createElement("div", { style:{ fontWeight:800, fontSize:13, color:"#374151", marginBottom:12 } }, "\uD83D\uDD11 Subscription & License"),
    license && license.valid && React.createElement("div", { style:{ background:"#ecfdf5", border:"1px solid #6ee7b7", borderRadius:10, padding:"12px 16px", marginBottom:14 } },
      React.createElement("div", { style:{ fontWeight:700, color:"#065f46", fontSize:13 } }, "\u2705 " + (license.plan||"Active") + " \u00B7 " + (license.schoolName||"")),
      React.createElement("div", { style:{ fontSize:12, color:"#047857", marginTop:4 } }, "Valid till " + expiryLabel(license)),
      license.cachedAt && React.createElement("div", { style:{ fontSize:11, color:"#6b7280", marginTop:4 } }, "Last verified: " + new Date(license.cachedAt).toLocaleString("en-IN")),
      license.gracePeriod && React.createElement("div", { style:{ fontSize:11, color:"#d97706", fontWeight:700, marginTop:4 } }, "\u26A0\uFE0F Grace period \u2014 " + license.graceDaysLeft + " days left")
    ),
    license && !license.valid && !license.noKey && React.createElement("div", { style:{ background:"#fef2f2", border:"1px solid #fca5a5", borderRadius:10, padding:"12px 16px", marginBottom:14 } },
      React.createElement("div", { style:{ fontWeight:700, color:"#dc2626", fontSize:13 } }, "\u274C " + (license.reason==="EXPIRED"?"Subscription Expired":license.reason==="DEACTIVATED"?"License Deactivated":"License Invalid")),
      React.createElement("div", { style:{ fontSize:12, color:"#7f1d1d", marginTop:4 } }, license.message||"Contact your ERP provider.")
    ),
    license && license.valid && React.createElement("div", { style:{ marginBottom:14 } },
      React.createElement("div", { style:{ fontSize:11, fontWeight:700, color:"#6b7280", marginBottom:6 } }, "ACTIVE MODULES"),
      React.createElement("div", { style:{ display:"flex", flexWrap:"wrap", gap:5 } },
        Object.entries(license.modules||{}).map(function([mod,on]) {
          return React.createElement("span", { key:mod, style:{ padding:"2px 8px", borderRadius:12, fontSize:11, fontWeight:600, background:on?"#dbeafe":"#f3f4f6", color:on?"#1e40af":"#9ca3af", textDecoration:on?"none":"line-through" } }, mod);
        })
      )
    ),
    React.createElement("div", { style:{ display:"flex", gap:8, marginBottom:10 } },
      React.createElement("input", { className:"form-input", placeholder:"License key  e.g. VMPS-XXXX-2025", value:licKey, onChange:function(e){ setLicKey(e.target.value); }, style:{ fontFamily:"monospace", letterSpacing:1, flex:1 } }),
      React.createElement("button", {
        className:"btn btn-primary", disabled:licLoading||!licKey.trim(), style:{ whiteSpace:"nowrap", minWidth:90 },
        onClick: async function() {
          if (!licKey.trim()) return;
          setLicLoading(true); setLicStatus(null);
          var result = await checkLicense(licKey.trim());
          if (result.valid) {
            setLicenseKey(licKey.trim()); setCachedLicense(result);
            setLicense(Object.assign({}, result, { gracePeriod:false, locked:false }));
            setLicStatus({ ok:true, msg:"\u2705 Activated! " + result.plan + " \u00B7 " + result.schoolName });
            toast && toast("License activated!", "success");
            if (window._refreshLicense) window._refreshLicense();
            // Also save license key to GAS server so new devices can restore it via getPublicConfig
            try {
              api.call('saveConfig', { config: { licenseKey: licKey.trim() } }).catch(function(){});
            } catch(e) {}
          } else {
            setLicStatus({ ok:false, msg:"\u274C " + (result.message||"Invalid or expired key.") });
          }
          setLicLoading(false);
        }
      }, licLoading ? "..." : "Activate")
    ),
    licStatus && React.createElement("div", { style:{ fontSize:12, fontWeight:600, color:licStatus.ok?"#065f46":"#dc2626", marginBottom:8 } }, licStatus.msg),
    license && license.valid && React.createElement("div", { style:{ display:"flex", gap:8, marginTop:6 } },
      React.createElement("button", { className:"btn btn-outline btn-sm", disabled:licLoading,
        onClick: async function() {
          setLicLoading(true); setLicStatus(null);
          var key = getLicenseKey();
          if (!key) { setLicStatus({ ok:false, msg:"No key stored." }); setLicLoading(false); return; }
          var result = await checkLicense(key);
          if (result.valid) { setCachedLicense(result); setLicense(Object.assign({},result,{gracePeriod:false,locked:false})); setLicStatus({ ok:true, msg:"\u2705 License refreshed." }); }
          else { setLicStatus({ ok:false, msg:"\u274C " + (result.message||"Re-check failed.") }); }
          setLicLoading(false);
        }
      }, "\u21BB Re-check Now"),
      React.createElement("button", { className:"btn btn-outline btn-sm", style:{ color:"#dc2626", borderColor:"#fca5a5" },
        onClick: function() {
          if (window.confirm("Remove license key? This will lock the ERP.")) {
            clearAllLicense(); setLicKey("");
            setLicense({ valid:false, noKey:true, locked:false, modules:{}, features:{} });
            setLicStatus({ ok:false, msg:"License removed. Enter a new key to reactivate." });
          }
        }
      }, "\u2715 Remove License")
    )
  );
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      marginBottom: 24,
      flexWrap: "wrap",
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: {
      fontSize: 20,
      fontWeight: 800
    }
  }, "\u2699\uFE0F Developer Configuration"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 13,
      color: "#6b7280",
      marginTop: 2
    }
  }, "Admin only \xB7 Stage changes then click Apply")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      alignItems: "center"
    }
  }, total > 0 && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      background: "#eff6ff",
      color: "#1a56db",
      padding: "3px 10px",
      borderRadius: 12,
      fontWeight: 700
    }
  }, total, " unsaved"), /*#__PURE__*/React.createElement("button", {
    onClick: reset,
    disabled: total === 0,
    style: {
      padding: "6px 14px",
      border: "1px solid #d1d5db",
      borderRadius: 8,
      background: "#fff",
      cursor: total === 0 ? "not-allowed" : "pointer",
      opacity: total === 0 ? .4 : 1,
      fontSize: 13
    }
  }, "\u21BA Reset"), /*#__PURE__*/React.createElement("button", {
    onClick: apply,
    disabled: total === 0,
    style: {
      padding: "6px 18px",
      background: total === 0 ? "#9ca3af" : "var(--primary)",
      color: "#fff",
      border: "none",
      borderRadius: 8,
      cursor: total === 0 ? "not-allowed" : "pointer",
      fontSize: 13,
      fontWeight: 700
    }
  }, "\u2713 Apply", total > 0 ? ` (${total})` : ""))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      gap: 20
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      padding: 24
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontWeight: 800,
      marginBottom: 4
    }
  }, "School Branding"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 12,
      color: "#9ca3af",
      marginBottom: 16
    }
  }, "Applies everywhere: sidebar, topbar, login page, ID cards, admit cards.", /*#__PURE__*/React.createElement("button", { onClick: function(){ window.showBackendPanel && window.showBackendPanel(); }, style:{ marginTop:12, background:"#1e293b", color:"#fff", border:"none", borderRadius:8, padding:"9px 20px", cursor:"pointer", fontSize:13, fontWeight:700, display:"flex", alignItems:"center", gap:6 } }, "\u{1F4E6} View / Download Backend Code (GAS)")), /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 16
    }
  }, /*#__PURE__*/React.createElement("label", {
    className: "form-label",
    style: {
      display: "block",
      marginBottom: 8
    }
  }, "School Logo"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 14
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: 60,
      height: 60,
      border: "2px solid #e5e7eb",
      borderRadius: 10,
      overflow: "hidden",
      background: "#f9fafb",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 34
    }
  }, draftB.logoUrl ? /*#__PURE__*/React.createElement("img", {
    src: draftB.logoUrl,
    style: {
      width: "100%",
      height: "100%",
      objectFit: "contain"
    }
  }) : draftB.logo || "🏛️"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 7
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("input", {
    className: "form-input",
    placeholder: "Emoji e.g. \uD83C\uDFEB",
    value: draftB.logo || "",
    onChange: e => setDraftB({
      ...draftB,
      logo: e.target.value,
      logoUrl: ""
    }),
    style: {
      width: 90,
      fontSize: 20,
      textAlign: "center"
    }
  }), /*#__PURE__*/React.createElement("label", {
    style: {
      padding: "6px 12px",
      border: "1px solid #d1d5db",
      borderRadius: 8,
      cursor: "pointer",
      fontSize: 12,
      background: "#fff",
      display: "flex",
      alignItems: "center",
      gap: 5
    }
  }, "\uD83D\uDCF7 Upload", /*#__PURE__*/React.createElement("input", {
    type: "file",
    accept: "image/*",
    style: {
      display: "none"
    },
    onChange: ev => {
      const f = ev.target.files[0];
      if (!f) return;
      if (f.size > 1024 * 1024) {
        toast("Image must be under 1MB", "error");
        return;
      }
      const r = new FileReader();
      r.onload = e2 => setDraftB({
        ...draftB,
        logoUrl: e2.target.result,
        logo: ""
      });
      r.readAsDataURL(f);
    }
  })), draftB.logoUrl && /*#__PURE__*/React.createElement("button", {
    onClick: () => setDraftB({
      ...draftB,
      logoUrl: "",
      logo: "🏛️"
    }),
    style: {
      padding: "6px 10px",
      border: "1px solid #fca5a5",
      borderRadius: 8,
      background: "#fef2f2",
      color: "#dc2626",
      cursor: "pointer",
      fontSize: 12
    }
  }, "\u2715")), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 11,
      color: "#9ca3af"
    }
  }, "Use emoji OR upload PNG/JPG (max 1MB)")))), [{
    label: "School Full Name *",
    key: "name"
  }, {
    label: "Short Name",
    key: "shortName"
  }, {
    label: "Tagline",
    key: "tagline"
  }, {
    label: "Board",
    key: "board"
  }, {
    label: "City",
    key: "city"
  }, {
    label: "Phone",
    key: "phone"
  }, {
    label: "Email",
    key: "email"
  }, {
    label: "Affiliation No.",
    key: "affNo"
  }, {
    label: "Academic Year",
    key: "academicYear"
  }, {
    label: "GAS API URL",
    key: "gasUrl",
    note: "Google Apps Script deployment URL"
  }, {
    label: "API Secret Key",
    key: "apiSecret",
    note: "Must match API_SECRET in GAS Script Properties"
  }].map(f => {
    const changed = draftB[f.key] !== branding[f.key];
    return /*#__PURE__*/React.createElement("div", {
      className: "form-group",
      key: f.key,
      style: {
        marginBottom: 10
      }
    }, /*#__PURE__*/React.createElement("label", {
      className: "form-label",
      style: {
        display: "flex",
        gap: 6,
        alignItems: "center"
      }
    }, f.label, changed && /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 10,
        background: "var(--primary)",
        color: "#fff",
        padding: "1px 6px",
        borderRadius: 8
      }
    }, "edited")), /*#__PURE__*/React.createElement("input", {
      className: "form-input",
      value: draftB[f.key] || "",
      onChange: e => setDraftB({
        ...draftB,
        [f.key]: e.target.value
      }),
      style: {
        borderColor: changed ? "var(--primary)" : undefined
      }
    }), f.note && /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 11,
        color: "#9ca3af",
        marginTop: 3
      }
    }, f.note));
  }), /*#__PURE__*/React.createElement("div", {
    className: "form-group"
  }, /*#__PURE__*/React.createElement("label", {
    className: "form-label"
  }, "Primary Color"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 10,
      alignItems: "center"
    }
  }, /*#__PURE__*/React.createElement("input", {
    type: "color",
    value: draftB.primaryColor || "#1a56db",
    onChange: e => setDraftB({
      ...draftB,
      primaryColor: e.target.value
    }),
    style: {
      width: 44,
      height: 36,
      border: "1px solid #e5e7eb",
      borderRadius: 8,
      cursor: "pointer",
      padding: 2
    }
  }), /*#__PURE__*/React.createElement("input", {
    className: "form-input",
    value: draftB.primaryColor || "",
    onChange: e => setDraftB({
      ...draftB,
      primaryColor: e.target.value
    }),
    style: {
      flex: 1
    }
  }), draftB.primaryColor !== branding.primaryColor && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      background: "var(--primary)",
      color: "#fff",
      padding: "1px 6px",
      borderRadius: 8
    }
  }, "edited")), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 8,
      display: "flex",
      gap: 6
    }
  }, ["#1a56db", "#7c3aed", "#dc2626", "#16a34a", "#d97706", "#0891b2", "#374151"].map(c => /*#__PURE__*/React.createElement("div", {
    key: c,
    onClick: () => setDraftB({
      ...draftB,
      primaryColor: c
    }),
    style: {
      width: 24,
      height: 24,
      background: c,
      borderRadius: "50%",
      cursor: "pointer",
      border: draftB.primaryColor === c ? "3px solid #111" : "2px solid transparent"
    }
  }))))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      padding: 24
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontWeight: 800,
      marginBottom: 4
    }
  }, "Module Access Control"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 12,
      color: "#9ca3af",
      marginBottom: 14
    }
  }, /*#__PURE__*/React.createElement("b", null, "ON/OFF"), " enables/disables entirely. ", /*#__PURE__*/React.createElement("b", null, "Free/PRO"), " controls premium gating."), Object.entries(draftM).map(([key, mod]) => {
    const live = modules[key] || {};
    const changed = mod.enabled !== live.enabled || mod.premium !== live.premium;
    return /*#__PURE__*/React.createElement("div", {
      key: key,
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "9px 10px",
        borderRadius: 8,
        marginBottom: 4,
        background: changed ? "#eff6ff" : "transparent",
        border: changed ? "1px solid #bfdbfe" : "1px solid transparent",
        transition: "all .15s"
      }
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 13,
        fontWeight: 600,
        display: "flex",
        alignItems: "center",
        gap: 5
      }
    }, mod.icon, " ", mod.label, changed && /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 9,
        background: "var(--primary)",
        color: "#fff",
        padding: "1px 5px",
        borderRadius: 8
      }
    }, "edited")), /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 11,
        marginTop: 1.5,
        color: !mod.enabled ? "#dc2626" : mod.premium ? "#d97706" : "#16a34a"
      }
    }, !mod.enabled ? "🔒 Disabled" : mod.premium ? "⭐ Active · Premium" : "✅ Active · Free")), /*#__PURE__*/React.createElement("div", {
      style: {
        display: "flex",
        gap: 6
      }
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setDraftM(p => ({
        ...p,
        [key]: {
          ...p[key],
          enabled: !p[key].enabled
        }
      })),
      style: {
        padding: "4px 13px",
        borderRadius: 20,
        border: "none",
        cursor: "pointer",
        fontSize: 12,
        fontWeight: 700,
        background: mod.enabled ? "#16a34a" : "#e5e7eb",
        color: mod.enabled ? "#fff" : "#6b7280",
        transition: "all .15s"
      }
    }, mod.enabled ? "ON" : "OFF"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setDraftM(p => ({
        ...p,
        [key]: {
          ...p[key],
          premium: !p[key].premium
        }
      })),
      style: {
        padding: "4px 13px",
        borderRadius: 20,
        border: "none",
        cursor: "pointer",
        fontSize: 12,
        fontWeight: 700,
        background: mod.premium ? "#d97706" : "#e5e7eb",
        color: mod.premium ? "#fff" : "#6b7280",
        transition: "all .15s"
      }
    }, mod.premium ? "⭐ PRO" : "Free")));
  })), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      padding: 20
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontWeight: 700,
      marginBottom: 12,
      fontSize: 13
    }
  }, "Subscription Info"),
  React.createElement("div", { style:{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"6px 0", borderBottom:"1px solid #f3f4f6", fontSize:13 } },
    React.createElement("span", { style:{ color:"#6b7280" } }, "Plan"),
    React.createElement("span", { style:{ fontWeight:700, color:"#d97706" } }, branding.plan)
  ),
  React.createElement("div", { style:{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"6px 0", borderBottom:"1px solid #f3f4f6", fontSize:13 } },
    React.createElement("span", { style:{ color:"#6b7280" } }, "Status"),
    React.createElement("span", { style:{ fontWeight:700, color:"#16a34a" } }, "Active")
  ),
  React.createElement("div", { style:{ padding:"8px 0" } },
    React.createElement("div", { style:{ fontSize:12, color:"#6b7280", marginBottom:5, fontWeight:600 } }, "Subscription Expiry Date"),
    React.createElement("div", { style:{ fontSize:10, color:"#9ca3af", marginBottom:6 } }, "Note: Expiry date is controlled by the licence server. This field is read-only unless overridden locally for testing."),
    React.createElement("div", { style:{ display:"flex", gap:8, alignItems:"center" } },
      React.createElement("input", {
        type: "date",
        className: "form-input",
        value: branding.planExpiry || "",
        style: { flex:1, fontSize:13, opacity: 0.7, cursor:"not-allowed" },
        readOnly: true,
        title: "Controlled by licence server"
      }),
      React.createElement("span", { style:{ fontSize:11, color:"#9ca3af", whiteSpace:"nowrap" } }, "🔒 Server controlled")
    ),
    branding.planExpiry && React.createElement("div", { style:{ fontSize:11, color: new Date(branding.planExpiry) < new Date() ? "#dc2626" : "#16a34a", marginTop:4, fontWeight:700 } },
      new Date(branding.planExpiry) < new Date() ? "⚠️ Expired" : "✅ Active until " + branding.planExpiry
    )
  )), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: reset,
    disabled: total === 0,
    className: "btn btn-outline w-full",
    style: {
      opacity: total === 0 ? .4 : 1
    }
  }, "\u21BA Reset All"), /*#__PURE__*/React.createElement("button", {
    onClick: apply,
    disabled: total === 0,
    className: "btn btn-primary w-full",
    style: {
      opacity: total === 0 ? .5 : 1,
      fontWeight: 700
    }
  }, "\u2713 Apply", total > 0 ? ` (${total})` : "")))),
  licenseSection
  );
}

export function GASSetupGuide({
  toast
}) {
  const {
    branding,
    api
  } = useApp();
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [gasUrl, setGasUrl] = useState(branding.gasUrl || "");
  const [copied, setCopied] = useState(false);
  async function testConnection() {
    if (!gasUrl.trim()) {
      toast("Paste your GAS URL first", "error");
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const url = gasUrl.trim() + (gasUrl.includes("?") ? "&" : "?") + "action=ping";
      const r = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({}),
        mode: "cors"
      });
      const data = await r.json();
      setTestResult(data.success ? "✅ Connected! Backend is live." : "❌ Connected but got error: " + data.error);
    } catch (e) {
      setTestResult("❌ Could not reach URL: " + e.message);
    }
    setTesting(false);
  }
  const steps = [{
    n: 1,
    title: "Create Google Spreadsheet",
    body: /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
      style: {
        marginBottom: 8
      }
    }, "Go to ", /*#__PURE__*/React.createElement("b", null, "sheets.google.com"), " \u2192 click ", /*#__PURE__*/React.createElement("b", null, "+ Blank"), " \u2192 rename it ", /*#__PURE__*/React.createElement("b", null, "\"School ERP Database\"")), /*#__PURE__*/React.createElement("a", {
      href: "https://sheets.google.com",
      target: "_blank",
      style: {
        color: "var(--primary)",
        fontWeight: 600,
        fontSize: 13
      }
    }, "\u2192 Open Google Sheets"))
  }, {
    n: 2,
    title: "Open Apps Script Editor",
    body: /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", null, "In your spreadsheet: ", /*#__PURE__*/React.createElement("b", null, "Extensions \u2192 Apps Script")), /*#__PURE__*/React.createElement("p", {
      style: {
        marginTop: 6,
        color: "var(--gray-500)",
        fontSize: 13
      }
    }, "A new tab opens with the script editor. Delete all default code."))
  }, {
    n: 3,
    title: "Paste the Backend Code (Code.gs)",
    body: /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
      style: {
        marginBottom: 8
      }
    }, "Open the ", /*#__PURE__*/React.createElement("b", null, "Code.gs"), " file from the package you downloaded and paste it into the Apps Script editor."), /*#__PURE__*/React.createElement("div", {
      className: "alert-box alert-info"
    }, "\uD83D\uDCA1 The Code.gs file was provided alongside this ERP HTML file."), /*#__PURE__*/React.createElement("p", {
      style: {
        marginTop: 8,
        color: "var(--gray-500)",
        fontSize: 13
      }
    }, "Click ", /*#__PURE__*/React.createElement("b", null, "Save"), " (Ctrl+S). Name the project ", /*#__PURE__*/React.createElement("b", null, "\"School ERP Backend\"")))
  }, {
    n: 4,
    title: "Run the Setup Function",
    body: /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
      style: {
        marginBottom: 8
      }
    }, "In the Apps Script editor:"), /*#__PURE__*/React.createElement("ol", {
      style: {
        paddingLeft: 20,
        lineHeight: 2,
        fontSize: 13
      }
    }, /*#__PURE__*/React.createElement("li", null, "Click the function dropdown \u2192 select ", /*#__PURE__*/React.createElement("b", null, "setupSheets")), /*#__PURE__*/React.createElement("li", null, "Click the ", /*#__PURE__*/React.createElement("b", null, "\u25B6 Run"), " button"), /*#__PURE__*/React.createElement("li", null, "Accept the permission prompts (click Advanced \u2192 Allow)")), /*#__PURE__*/React.createElement("div", {
      className: "alert-box alert-success",
      style: {
        marginTop: 8
      }
    }, "\u2705 This creates 10 sheets with sample data automatically."))
  }, {
    n: 5,
    title: "Deploy as Web App",
    body: /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
      style: {
        marginBottom: 10
      }
    }, "In the Apps Script editor:"), /*#__PURE__*/React.createElement("ol", {
      style: {
        paddingLeft: 20,
        lineHeight: 2,
        fontSize: 13
      }
    }, /*#__PURE__*/React.createElement("li", null, "Click ", /*#__PURE__*/React.createElement("b", null, "Deploy \u2192 New deployment")), /*#__PURE__*/React.createElement("li", null, "Click \u2699 icon \u2192 select ", /*#__PURE__*/React.createElement("b", null, "Web app")), /*#__PURE__*/React.createElement("li", null, "Execute as: ", /*#__PURE__*/React.createElement("b", null, "Me")), /*#__PURE__*/React.createElement("li", null, "Who has access: ", /*#__PURE__*/React.createElement("b", null, "Anyone")), /*#__PURE__*/React.createElement("li", null, "Click ", /*#__PURE__*/React.createElement("b", null, "Deploy"), " \u2192 copy the URL")), /*#__PURE__*/React.createElement("div", {
      className: "alert-box alert-warning",
      style: {
        marginTop: 8
      }
    }, "\u26A0\uFE0F The URL looks like: ", /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: "monospace",
        fontSize: 12
      }
    }, "https://script.google.com/macros/s/AKfycb.../exec")))
  }, {
    n: 6,
    title: "Paste Your Web App URL Here & Test",
    body: /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "form-group",
      style: {
        marginTop: 8
      }
    }, /*#__PURE__*/React.createElement("label", {
      className: "form-label"
    }, "Your GAS Web App URL"), /*#__PURE__*/React.createElement("div", {
      style: {
        display: "flex",
        gap: 8
      }
    }, /*#__PURE__*/React.createElement("input", {
      className: "form-input",
      placeholder: "https://script.google.com/macros/s/.../exec",
      value: gasUrl,
      onChange: e => setGasUrl(e.target.value),
      style: {
        flex: 1,
        fontFamily: "monospace",
        fontSize: 12
      }
    }), /*#__PURE__*/React.createElement("button", {
      className: "btn btn-outline btn-sm",
      onClick: testConnection,
      disabled: testing,
      style: {
        whiteSpace: "nowrap"
      }
    }, testing ? "Testing…" : "🔌 Test"))), testResult && /*#__PURE__*/React.createElement("div", {
      className: cx("alert-box", testResult.startsWith("✅") ? "alert-success" : "alert-warning")
    }, testResult),

    testResult && testResult.startsWith("✅") && /*#__PURE__*/React.createElement("div", {
      style: {
        marginTop: 12
      }
    }, /*#__PURE__*/React.createElement("p", {
      style: {
        fontSize: 13,
        color: "var(--gray-700)",
        marginBottom: 8
      }
    }, "Now go to ", /*#__PURE__*/React.createElement("b", null, "Dev Config \u2192 GAS API URL"), " and paste this URL, then click ", /*#__PURE__*/React.createElement("b", null, "Apply"), " to connect the full ERP.")))
  }];
  const endpointRef = [{
    action: "getStudents",
    payload: "—",
    returns: "All students array"
  }, {
    action: "saveStudent",
    payload: "{id?,name,class,roll,...}",
    returns: "{id}"
  }, {
    action: "deleteStudent",
    payload: "{id}",
    returns: "success"
  }, {
    action: "getTeachers",
    payload: "—",
    returns: "All teachers"
  }, {
    action: "saveTeacher",
    payload: "{id?,name,subject,...}",
    returns: "{id}"
  }, {
    action: "getAttendance",
    payload: "{date?,class?}",
    returns: "Filtered rows"
  }, {
    action: "saveAttendance",
    payload: "{date,class,data:{id:'P/A/L'}}",
    returns: "success"
  }, {
    action: "getFees",
    payload: "{studentId?,class?}",
    returns: "Fee rows"
  }, {
    action: "collectFee",
    payload: "{id?,studentId,amount,payMode}",
    returns: "{receipt}"
  }, {
    action: "getExams",
    payload: "—",
    returns: "All exams"
  }, {
    action: "saveExam",
    payload: "{id?,name,classes[],startDate,endDate}",
    returns: "{id}"
  }, {
    action: "getSchedule",
    payload: "{examId?}",
    returns: "Schedule rows"
  }, {
    action: "saveSchedule",
    payload: "{data:[...rows]}",
    returns: "success"
  }, {
    action: "getMarks",
    payload: "{examId?,class?,subject?}",
    returns: "Marks rows"
  }, {
    action: "saveMarks",
    payload: "{data:[{studentId,subject,obtained,...}]}",
    returns: "success"
  }, {
    action: "savePhoto",
    payload: "{studentId,photo:base64}",
    returns: "success"
  }, {
    action: "getConfig",
    payload: "—",
    returns: "Config key-value map"
  }, {
    action: "saveConfig",
    payload: "{config:{key:value,...}}",
    returns: "success"
  }, {
    action: "ping",
    payload: "—",
    returns: "{success:true,message:'live'}"
  }];
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 24
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      fontSize: 20,
      fontWeight: 800
    }
  }, "\uD83D\uDD0C Google Apps Script Setup Guide"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 13,
      color: "var(--gray-500)",
      marginTop: 4
    }
  }, "Connect your ERP to a live Google Sheets database in 6 steps \xB7 ~15 minutes")), /*#__PURE__*/React.createElement("div", {
    className: cx("alert-box", branding.gasUrl && branding.apiSecret ? "alert-success" : "alert-warning"),
    style: {
      marginBottom: 20
    }
  }, branding.gasUrl && branding.apiSecret
        ? `✅ GAS API connected: ${branding.gasUrl.slice(0, 50)}…`
        : branding.gasUrl && !branding.apiSecret
        ? "⚠️ GAS URL set but API Secret Key is missing — all API calls will be rejected. Enter the API Secret Key above and click Apply."
        : "⚠️ Not connected — set GAS API URL and API Secret Key above, then click Apply."), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      padding: "4px 24px 16px",
      marginBottom: 20
    }
  }, steps.map((s, i) => /*#__PURE__*/React.createElement("div", {
    key: s.n,
    className: "guide-step"
  }, /*#__PURE__*/React.createElement("div", {
    className: cx("step-num", s.n < 6 && branding.gasUrl && branding.apiSecret ? "step-done" : "")
  }, s.n < 6 && branding.gasUrl && branding.apiSecret ? "✓" : s.n), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontWeight: 700,
      fontSize: 14,
      marginBottom: 6
    }
  }, "Step ", s.n, ": ", s.title), s.body)))), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginBottom: 20
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "card-header"
  }, "API Endpoints Reference"), /*#__PURE__*/React.createElement("div", {
    style: {
      overflowX: "auto"
    }
  }, /*#__PURE__*/React.createElement("table", {
    className: "table"
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "Action"), /*#__PURE__*/React.createElement("th", null, "Payload"), /*#__PURE__*/React.createElement("th", null, "Returns"))), /*#__PURE__*/React.createElement("tbody", null, endpointRef.map(e => /*#__PURE__*/React.createElement("tr", {
    key: e.action
  }, /*#__PURE__*/React.createElement("td", null, /*#__PURE__*/React.createElement("code", {
    style: {
      fontFamily: "monospace",
      fontSize: 12,
      background: "var(--gray-50)",
      padding: "2px 6px",
      borderRadius: 4
    }
  }, e.action)), /*#__PURE__*/React.createElement("td", {
    style: {
      fontFamily: "monospace",
      fontSize: 12,
      color: "var(--gray-500)"
    }
  }, e.payload), /*#__PURE__*/React.createElement("td", {
    style: {
      fontSize: 12
    }
  }, e.returns))))))), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      padding: 24
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontWeight: 800,
      marginBottom: 16
    }
  }, "\uD83D\uDD27 Troubleshooting"), [{
    q: "CORS error in browser",
    a: "Redeploy the GAS app. Make sure 'Who has access' is set to 'Anyone'. The URL must end in /exec, not /dev."
  }, {
    q: "'Script function not found'",
    a: "Make sure you pasted the full Code.gs content and saved it before running setupSheets."
  }, {
    q: "Students don't load after connecting",
    a: "Check the Students sheet has the header row. Re-run setupSheets from the Apps Script editor."
  }, {
    q: "Photos not saving",
    a: "Photos are stored as base64 in the Photos sheet. Keep images under 1MB. Resize before uploading."
  }, {
    q: "How to redeploy after code changes",
    a: "Deploy → Manage deployments → click pencil → change version to 'New version' → Deploy. Same URL is kept."
  }, {
    q: "How to add students in bulk",
    a: "Paste rows directly into the Students sheet. Each needs a unique id (STU001, STU002…). Columns must match the header row."
  }].map((item, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: {
      marginBottom: 14,
      paddingBottom: 14,
      borderBottom: i < 5 ? "1px solid var(--gray-100)" : "none"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontWeight: 700,
      fontSize: 13,
      marginBottom: 4
    }
  }, "\u2753 ", item.q), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--gray-500)",
      lineHeight: 1.6
    }
  }, "\u2192 ", item.a)))));
}

// ── One-click backup (Improvement #14) ──────────────────────────────────────
// Added to DevConfig panel
