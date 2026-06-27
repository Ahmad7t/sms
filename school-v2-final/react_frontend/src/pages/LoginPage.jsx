// pages/LoginPage.jsx
// School ERP — VMPS ERP

import React, { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { SchoolLogo } from '../components/SchoolLogo.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Session } from '../utils/globals.js';
import { makeApi } from '../utils/api.js';
import { _sessionStore } from '../utils/session.js';

export function LoginPageWithResult({ onLogin, branding, onViewResult }) {
  const useAppCtx = useApp() || {};
  const [form, setForm] = useState({ userId: "", password: "", role: "admin" });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  // First-login forced password change state
  const [mustChange, setMustChange] = useState(null); // { userId, role, gasApi }
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwLoading, setPwLoading] = useState(false);

  async function submit(e) {
    e.preventDefault(); setErr("");
    if (!form.userId.trim() || !form.password.trim()) {
      setErr("Please enter your User ID and password.");
      return;
    }
    setLoading(true);
    try {
      const { branding: ctxBranding } = useAppCtx;
      const activeBranding = ctxBranding || branding || {};
      const gasUrl = (activeBranding.gasUrl || '').trim();
      if (!gasUrl) {
        setErr("Backend not configured. An administrator needs to set the GAS API URL in Dev Config.");
        setLoading(false);
        return;
      }
      const gasApi = makeApi(gasUrl);
      const r = await gasApi.call("login", { userId: form.userId.trim(), password: form.password, role: form.role });
      setLoading(false);
      if (!r.success) {
        if (r.error === 'MUST_CHANGE_PASSWORD') {
          // Store context and show change-password form
          setMustChange({ userId: form.userId.trim(), role: form.role, gasApi, currentPassword: form.password, tempSession: r.data });
          return;
        }
        setErr(r.message || "Invalid credentials.");
        return;
      }
      _sessionStore.setForRole(r.data.token, r.data.role);
      _sessionStore.session = r.data;
      Session.role = r.data.role;
      Session.userId = r.data.userId;
      Session.username = r.data.userId;
      onLogin(r.data.role, r.data.userId, r.data);
    } catch(ex) {
      setErr("Login failed: " + ex.message);
      setLoading(false);
    }
  }

  async function submitNewPassword(e) {
    e.preventDefault(); setPwErr("");
    if (newPw.length < 6) { setPwErr("Password must be at least 6 characters."); return; }
    if (newPw !== newPw2) { setPwErr("Passwords do not match."); return; }
    setPwLoading(true);
    try {
      // We need to first login to get a temp session token for forceSetPassword
      // The backend forceSetPassword requires _session — so we need a valid token
      // Strategy: login again to get token (backend returns success:false with MUST_CHANGE_PASSWORD
      // but still needs the session), OR use a special path
      // Actually: backend forceSetPassword does NOT use validateSession — it reads from p directly
      // We pass the userId directly via the payload
      const r = await mustChange.gasApi.call("firstLoginSetPassword", {
        userId: mustChange.userId,
        currentPassword: mustChange.currentPassword,
        newPassword: newPw,
      });
      setPwLoading(false);
      if (r && r.success) {
        // Now login properly with the new password
        setMustChange(null);
        setForm(prev => ({ ...prev, password: newPw }));
        setErr("✅ Password set! Logging you in…");
        // Auto-login
        const r2 = await mustChange.gasApi.call("login", {
          userId: mustChange.userId, password: newPw, role: mustChange.role
        });
        if (r2 && r2.success) {
          _sessionStore.setForRole(r2.data.token, r2.data.role);
          _sessionStore.session = r2.data;
          Session.role = r2.data.role;
          Session.userId = r2.data.userId;
          Session.username = r2.data.userId;
          onLogin(r2.data.role, r2.data.userId, r2.data);
        } else {
          setErr("Password set. Please log in with your new password.");
        }
      } else {
        setPwErr((r && r.message) || "Failed to set password. Try again.");
      }
    } catch(ex) {
      setPwErr("Error: " + ex.message);
      setPwLoading(false);
    }
  }

  // ── Force password change screen ────────────────────────────────
  if (mustChange) {
    return React.createElement("div", {
      style: { minHeight:"100vh", display:"flex", flexDirection:"column", background:`linear-gradient(135deg,#1e3a8a,${branding.primaryColor},#0891b2)` }
    },
      React.createElement("div", { style:{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", padding:24 } },
        React.createElement("div", { className:"login-card", style:{ background:"#fff", borderRadius:18, padding:"36px 32px", width:"100%", maxWidth:420, boxShadow:"0 24px 64px rgba(0,0,0,.22)" } },
          React.createElement("div", { style:{ textAlign:"center", marginBottom:24 } },
            React.createElement(SchoolLogo, { branding, size:48 }),
            React.createElement("h2", { style:{ fontWeight:800, fontSize:18, marginTop:10, color:"#111" } }, "Set Your Password"),
            React.createElement("p", { style:{ fontSize:13, color:"#6b7280", marginTop:4 } },
              "Welcome, ", React.createElement("b", null, mustChange.userId), "! You must set a new password before continuing."
            )
          ),
          React.createElement("form", { onSubmit: submitNewPassword },
            React.createElement("div", { className:"form-group" },
              React.createElement("label", { className:"form-label" }, "New Password"),
              React.createElement("input", { type:"password", className:"form-input", placeholder:"Min 6 characters", value:newPw, onChange:e=>setNewPw(e.target.value), required:true, autoFocus:true })
            ),
            React.createElement("div", { className:"form-group" },
              React.createElement("label", { className:"form-label" }, "Confirm Password"),
              React.createElement("input", { type:"password", className:"form-input", placeholder:"Repeat new password", value:newPw2, onChange:e=>setNewPw2(e.target.value), required:true })
            ),
            pwErr && React.createElement("div", { style:{ background:"#fef2f2", border:"1px solid #fca5a5", color:"#dc2626", padding:"8px 12px", borderRadius:8, fontSize:13, marginBottom:12 } }, pwErr),
            React.createElement("button", { type:"submit", className:"btn btn-primary w-full", disabled:pwLoading }, pwLoading?"Setting password…":"Set Password & Login →"),
            React.createElement("button", { type:"button", onClick:()=>setMustChange(null), style:{ marginTop:10, width:"100%", background:"none", border:"none", color:"#6b7280", fontSize:13, cursor:"pointer" } }, "← Back to login")
          )
        )
      )
    );
  }

  // ── Normal login screen ──────────────────────────────────────────
  return React.createElement("div", {
    style: { minHeight:"100vh", display:"flex", flexDirection:"column", background:`linear-gradient(135deg,#1e3a8a,${branding.primaryColor},#0891b2)` }
  },
    React.createElement("div", { style:{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", padding:24 } },
      React.createElement("div", { className:"login-card", style:{ background:"#fff", borderRadius:18, padding:"36px 32px", width:"100%", maxWidth:420, boxShadow:"0 24px 64px rgba(0,0,0,.22)" } },
        React.createElement("div", { style:{ textAlign:"center", marginBottom:28 } },
          React.createElement(SchoolLogo, { branding, size:56 }),
          React.createElement("h1", { style:{ fontWeight:800, fontSize:20, marginTop:10, color:"#111" } }, branding.name),
          React.createElement("p", { style:{ fontSize:12, color:"#6b7280", marginTop:2 } }, branding.board + " · " + branding.city + " · Est. " + branding.estd),
          React.createElement("span", { style:{ display:"inline-block", marginTop:8, background:"#eff6ff", color:"#1a56db", padding:"3px 14px", borderRadius:20, fontSize:12, fontWeight:700 } }, "ERP Portal")
        ),
        React.createElement("form", { onSubmit: submit },
          React.createElement("div", { className:"form-group" },
            React.createElement("label", { className:"form-label" }, "Role"),
            React.createElement("select", { className:"form-input", value:form.role, onChange:e=>setForm({...form,role:e.target.value}) },
              ["admin","principal","teacher","accountant","parent","student"].map(r=>React.createElement("option",{key:r,value:r},r.charAt(0).toUpperCase()+r.slice(1)))
            )
          ),
          React.createElement("div", { className:"form-group" },
            React.createElement("label", { className:"form-label" }, "User ID"),
            React.createElement("input", { className:"form-input", placeholder:"admin / principal / T001…", value:form.userId, onChange:e=>setForm({...form,userId:e.target.value}), required:true })
          ),
          React.createElement("div", { className:"form-group" },
            React.createElement("label", { className:"form-label" }, "Password"),
            React.createElement("input", { type:"password", className:"form-input", placeholder:"Enter password", value:form.password, onChange:e=>setForm({...form,password:e.target.value}), required:true })
          ),
          err && React.createElement("div", { style:{ background: err.startsWith("✅") ? "#f0fdf4" : "#fef2f2", border:"1px solid " + (err.startsWith("✅") ? "#86efac" : "#fca5a5"), color: err.startsWith("✅") ? "#16a34a" : "#dc2626", padding:"8px 12px", borderRadius:8, fontSize:13, marginBottom:12 } }, err),
          React.createElement("button", { type:"submit", className:"btn btn-primary w-full", disabled:loading }, loading?"Signing in…":"Sign In →"),
          React.createElement("div", { style:{ textAlign:"center", marginTop:8 } },
            React.createElement("button", { type:"button", onClick:()=>{ window._showResetPW && window._showResetPW(true); }, style:{ background:"none", border:"none", color:"#6b7280", fontSize:12, cursor:"pointer", textDecoration:"underline" } }, "Forgot Password?")
          )
        ),
        React.createElement("div", { style:{ marginTop:14, paddingTop:12, borderTop:"1px solid #f3f4f6" } },
          React.createElement("button", { onClick:onViewResult, style:{ width:"100%", padding:11, background:"linear-gradient(90deg,#16a34a,#0891b2)", color:"#fff", border:"none", borderRadius:10, cursor:"pointer", fontSize:14, fontWeight:700 } },
            "📊 View Student Result (Class / Roll / DOB)"
          )
        )
      )
    )
  );
}
