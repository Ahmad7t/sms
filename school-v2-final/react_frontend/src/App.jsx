// App.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState, useEffect, useMemo, createContext } from 'react';
import { AppCtx } from './context/AppContext.jsx';
import { makeApi } from './utils/api.js';
import { _sessionStore } from './utils/session.js';
import { DEFAULT_BRANDING, DEFAULT_MODULES } from './utils/constants.js';
import { LoginPageWithResult } from './pages/LoginPage.jsx';
import { ERPSystem } from './modules/ERPSystem.jsx';
import { Toast, useToast } from './components/Toast.jsx';
// M-8 fixed: was bare 'utils/globals.js' (non-relative), now correctly relative
import { Session, _apiProxy, setGlobalToast } from './utils/globals.js';
import { AccountCenter, ForceChangePassword, ResetPasswordModal } from './pages/AccountCenter.jsx';
import { DevConfig, GASSetupGuide } from './pages/DevConfig.jsx';
import { ResultLookup } from './modules/exams/ResultLookup.jsx';
import { loadLicense, DEFAULT_LICENSE, checkLicense, setLicenseKey, getLicenseKey, setCachedLicense, clearLicenseCache } from './utils/license.js';
import { retrieveJSON, persistJSON } from './utils/storage.js';

// Simple ErrorBoundary used around the main ERP shell
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(e) { return { hasError: true, error: e }; }
  render() {
    if (this.state.hasError) {
      return React.createElement('div', { style:{ padding:40, textAlign:'center' } },
        React.createElement('div', { style:{ fontSize:48 } }, '⚠️'),
        React.createElement('h3', { style:{ fontWeight:800, marginTop:12 } }, 'Something went wrong'),
        React.createElement('p', { style:{ color:'#6b7280', marginTop:8, fontSize:13 } }, this.state.error?.message || 'An unexpected error occurred.'),
        React.createElement('button', { className:'btn btn-primary', style:{ marginTop:16 }, onClick:()=>this.setState({ hasError:false, error:null }) }, 'Try Again')
      );
    }
    return this.props.children;
  }
}

export function App() {
  // Restore session from localStorage on page reload
  const restoredSession = _sessionStore.session;
  const restoredAuth = restoredSession && restoredSession.role
    ? { role: restoredSession.role, userId: restoredSession.username || restoredSession.userId, session: restoredSession }
    : null;

  // M-7 fix: Sync global Session SYNCHRONOUSLY during state init so vanilla JS pages
  // (feePages.js, principal pages) never see role:'guest' on first render after refresh.
  if (restoredAuth) {
    Session.role     = restoredAuth.role;
    Session.userId   = restoredAuth.userId;
    Session.username = restoredAuth.userId;
  }

  const [auth, setAuth] = useState(restoredAuth);
  const [showResult, setShowResult] = useState(false);
  const [showDevConfig, setShowDevConfig] = useState(false);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState(false);

  React.useEffect(function() {
    function onDevConfig() {
      if (auth && auth.role === "admin") setShowDevConfig(true);
    }
    function onSessionExpired(e) {
      var reason = e && e.detail && e.detail.reason;
      var msg = reason === 'ACCOUNT_DISABLED'
        ? 'Your account has been disabled. Contact the administrator.'
        : reason === 'PASSWORD_CHANGED'
        ? 'Your password was changed elsewhere. Please login again.'
        : 'Your session has expired. Please login again.';
      setAuth(null);
      _sessionStore.clear();
      setSessionExpiredMsg(msg);
      setTimeout(function(){ setSessionExpiredMsg(false); }, 7000);
    }
    function onPortalLocked(e) {
      var detail = e && e.detail;
      var msg = (detail && detail.reason) || 'Portal temporarily closed by administrator.';
      var until = detail && detail.unlocksAt ? new Date(detail.unlocksAt).toLocaleTimeString() : null;
      setSessionExpiredMsg(msg + (until ? ' Reopens at ' + until + '.' : ''));
      setTimeout(function(){ setSessionExpiredMsg(false); }, 10000);
    }
    window.addEventListener("vmps-devconfig-open", onDevConfig);
    window.addEventListener("vmps-session-expired", onSessionExpired);
    window.addEventListener("vmps-portal-locked", onPortalLocked);
    return function() {
      window.removeEventListener("vmps-devconfig-open", onDevConfig);
      window.removeEventListener("vmps-session-expired", onSessionExpired);
      window.removeEventListener("vmps-portal-locked", onPortalLocked);
    };
  }, [auth]);
  const [showResetPW, setShowResetPW] = useState(false);
  const [forceChangePW, setForceChangePW] = useState(null); // userId
  const [branding, setBranding] = useState(() => {
    // Restore persisted branding (especially gasUrl) across page reloads.
    // Uses dual-layer storage: localStorage + cookie fallback so settings
    // survive even if the user clears browser localStorage.
    try {
      const parsed = retrieveJSON('vmps_branding');
      if (parsed) {
        const b = Object.assign({}, DEFAULT_BRANDING, parsed);
        // Never let an empty gasUrl from storage overwrite the hardcoded fallback
        if (!b.gasUrl && DEFAULT_BRANDING.gasUrl) b.gasUrl = DEFAULT_BRANDING.gasUrl;
        // Sync _apiProxy synchronously during init so the very first API call has gasUrl + apiSecret
        _apiProxy.gasUrl    = b.gasUrl    || '';
        _apiProxy.apiSecret = b.apiSecret || '';
        return b;
      }
    } catch(e) {}
    return { ...DEFAULT_BRANDING };
  });
  const [modules, setModules] = useState({
    ...DEFAULT_MODULES
  });
  // License state
  const [license, setLicense] = useState(DEFAULT_LICENSE);
  const [licenseLoading, setLicenseLoading] = useState(true);

  function refreshLicense() {
    setLicenseLoading(true);
    loadLicense().then(function(lic) {
      setLicense(lic);
      setLicenseLoading(false);
    });
  }

  // ── AUTO-RESTORE: if branding has no apiSecret (e.g. new browser/device),
  // fetch settings from GAS getPublicConfig using just the gasUrl.
  // The gasUrl itself is baked into DEFAULT_BRANDING so it's always known.
  // This makes "activate once on any device" work automatically.
  useEffect(() => {
    if (branding.apiSecret) return; // already have it — nothing to do
    var url = branding.gasUrl;
    if (!url) return;
    var sep = url.includes('?') ? '&' : '?';
    fetch(url + sep + 'action=getPublicConfig', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({})
    }).then(function(r) { return r.json(); }).then(function(d) {
      if (!d || !d.success || !d.data) return;
      var cfg = d.data;
      setBranding(function(prev) {
        if (prev.apiSecret) return prev; // already set by the time this resolved
        var patch = {};
        if (cfg.apiSecret)    patch.apiSecret    = cfg.apiSecret;
        if (cfg.schoolName)   patch.name          = cfg.schoolName;
        if (cfg.shortName)    patch.shortName     = cfg.shortName;
        if (cfg.primaryColor) patch.primaryColor  = cfg.primaryColor;
        if (cfg.academicYear) patch.academicYear  = cfg.academicYear;
        var b = Object.assign({}, prev, patch);
        try { persistJSON('vmps_branding', b); } catch(e) {}
        _apiProxy.gasUrl    = b.gasUrl    || '';
        _apiProxy.apiSecret = b.apiSecret || '';
        return b;
      });
      // Also restore license key if returned and we don't have it
      if (cfg.licenseKey && !getLicenseKey()) {
        setLicenseKey(cfg.licenseKey);
        refreshLicense(); // re-run license check with the newly restored key
      }
    }).catch(function() { /* silent — server may not be configured yet */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Check license on startup and keep checking while app is open.
  // TWO intervals:
  //   • Every 60 seconds: cheap local expiry check (no network). Catches the
  //     moment a subscription lapses mid-session within ~1 minute.
  //   • Every hour: full server re-validation (network call, refreshes cache).
  useEffect(() => {
    refreshLicense(); // full check on startup

    // Fast local expiry check — no network, just reads cached expiresAt
    var expiryCheckInterval = setInterval(function() {
      setLicense(function(prev) {
        if (!prev || prev.locked) return prev; // already locked, nothing to do
        if (!prev.expiresAt) return prev;      // no expiry date — can't check
        var ts = (function(val) {
          if (!val) return null;
          var s = String(val).trim();
          if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            var p = s.split('-');
            return new Date(parseInt(p[0]), parseInt(p[1])-1, parseInt(p[2]), 23, 59, 59, 999).getTime();
          }
          return new Date(s).getTime();
        })(prev.expiresAt);
        if (ts && !isNaN(ts) && ts < Date.now()) {
          // Expired — lock now without a network call
          clearLicenseCache && clearLicenseCache();
          return Object.assign({}, DEFAULT_LICENSE, {
            locked: true, reason: 'EXPIRED',
            plan: prev.plan || null,
            expiresAt: prev.expiresAt,
            schoolName: prev.schoolName || null,
            message: 'Your subscription expired on ' + prev.expiresAt + '. Please renew to continue.',
          });
        }
        return prev;
      });
    }, 60 * 1000); // every 60 seconds

    // Full server re-validation hourly
    var serverCheckInterval = setInterval(refreshLicense, 60 * 60 * 1000);

    return function() {
      clearInterval(expiryCheckInterval);
      clearInterval(serverCheckInterval);
    };
  }, []);

  // Expose license refresh globally so DevConfig can trigger it immediately
  // after the admin enters/changes a license key, without waiting for the
  // next hourly check.
  window._refreshLicense = refreshLicense;
  // Persist branding to localStorage + cookie whenever it changes
  useEffect(() => {
    try { persistJSON('vmps_branding', branding); } catch(e) {}
  }, [branding]);
  const api = useMemo(
    () => makeApi({ gasUrl: branding.gasUrl, apiSecret: branding.apiSecret }),
    [branding.gasUrl, branding.apiSecret]
  );
  useEffect(() => {
    document.documentElement.style.setProperty("--primary", branding.primaryColor || "#1a56db");
    document.title = (branding.shortName || "ERP") + " Portal";
    // Sync global api proxy so vanilla JS pages (feePages.js etc.) use current GAS URL
    _apiProxy.gasUrl    = branding.gasUrl    || '';
    _apiProxy.apiSecret = branding.apiSecret || '';
  }, [branding.primaryColor, branding.shortName, branding.gasUrl, branding.apiSecret]);
  const ctx = {
    branding,
    setBranding,
    modules,
    setModules,
    api,
    license,
    setLicense,
    licenseLoading,
  };
  window._showResultLookup = setShowResult;
  window._showResetPW = setShowResetPW;
  return /*#__PURE__*/React.createElement(AppCtx.Provider, {
    value: ctx
  }, React.createElement(React.Fragment, null,
    !auth
      ? React.createElement(React.Fragment, null,
          React.createElement(LoginPageWithResult, { onLogin: (role, userId, sessionData) => {
              setAuth({ role, userId, session: sessionData || {} });
              Session.role = role; Session.userId = userId; Session.username = userId;
              const mustChange = sessionData && sessionData.mustChange;
              if (mustChange) { setTimeout(() => setForceChangePW(userId), 100); }
              // ── POST-LOGIN: fetch school config from sheet → cache into branding ──
              // Syncs name, board, city, logo, colours from the Config sheet into
              // localStorage so the app shows real data after first login, not
              // DEFAULT_BRANDING placeholders.
              setTimeout(async () => {
                try {
                  const loginApi = makeApi({ gasUrl: branding.gasUrl, apiSecret: branding.apiSecret });
                  // ── PREFETCH: warm up cache for common data in background ──
                  // Fire-and-forget — errors are non-fatal
                  const prefetchActions = role === 'admin' || role === 'principal'
                    ? ['getStudents', 'getTeachers', 'getExams', 'getClasses']
                    : role === 'teacher'
                    ? ['getStudents', 'getExams', 'getClasses']
                    : ['getExams'];
                  prefetchActions.forEach(action => {
                    loginApi.call(action, {}).catch(() => {});
                  });
                  const r = await loginApi.call("getConfig", sessionData && sessionData.token ? { token: sessionData.token } : {});
                  if (r && r.success && r.data && Object.keys(r.data).length > 0) {
                    const SAFE_KEYS = ["name","shortName","tagline","board","estd","city",
                      "affNo","phone","email","website","logo","logoUrl","primaryColor","academicYear"];
                    const patch = {};
                    SAFE_KEYS.forEach(k => { if (r.data[k] !== undefined && r.data[k] !== "") patch[k] = r.data[k]; });
                    if (Object.keys(patch).length > 0) {
                      setBranding(prev => ({ ...prev, ...patch }));
                    }
                  }
                } catch(e) {
                  console.warn("[VMPS] getConfig post-login fetch failed:", e.message);
                }
              }, 300);
            }, branding: branding, onViewResult: () => setShowResult(true) }),
          sessionExpiredMsg && React.createElement("div", {
            style: { position:"fixed", top:20, left:"50%", transform:"translateX(-50%)", zIndex:9999, background:"#fef2f2", border:"1px solid #fca5a5", color:"#dc2626", padding:"12px 24px", borderRadius:10, fontWeight:700, fontSize:14, boxShadow:"0 4px 16px rgba(0,0,0,.15)", maxWidth:"90vw", textAlign:"center" }
          }, "⏱️ " + (typeof sessionExpiredMsg === 'string' ? sessionExpiredMsg : 'Your session expired. Please log in again.')),
          showResult && React.createElement(ResultLookup, { onClose: () => setShowResult(false) })
        )
      : React.createElement(React.Fragment, null,
          // ── License loading screen ──────────────────────────────
          // FIX (production-readiness): license starts as DEFAULT_LICENSE
          // (locked: false) until the real check resolves. Without this
          // guard, there was a brief window on every fresh page load where
          // the app shell could render unlocked simply because the check
          // hadn't completed yet — not because the license was actually
          // valid. Block on licenseLoading so the app never renders before
          // we genuinely know the license state.
          licenseLoading && React.createElement(PageLoader, { message: 'Starting VMPS School ERP…' }),
          // ── License locked screen ───────────────────────────────
          !licenseLoading && license.locked && React.createElement(React.Fragment, null,
            /* Parent / Student → Maintenance screen */
            (auth.role === 'parent' || auth.role === 'student')
              ? React.createElement('div', {
                  style: { position:'fixed', inset:0, zIndex:99999, background:'linear-gradient(135deg,#0f172a,#1e3a5f)', display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:14, padding:32 }
                },
                  React.createElement('div', { style:{ fontSize:64 } }, '🛠️'),
                  React.createElement('h2', { style:{ color:'#fff', fontWeight:800, fontSize:22, textAlign:'center', margin:0 } }, 'Portal Under Maintenance'),
                  React.createElement('p', { style:{ color:'#94a3b8', fontSize:14, textAlign:'center', maxWidth:340, margin:0, lineHeight:1.6 } },
                    'We are performing scheduled maintenance. Your access will be restored shortly.'
                  ),
                  React.createElement('div', { style:{ color:'#64748b', fontSize:12, textAlign:'center', marginTop:8 } }, 'Please contact your school for more information.')
                )
              /* Teacher / Principal / Admin → Contact Developer / key entry screen */
              : React.createElement('div', {
                  style: { position:'fixed', inset:0, zIndex:99999, background:'#0f172a', display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:14, padding:32 }
                },
                  React.createElement('div', { style:{ fontSize:56 } }, '🔒'),
                  React.createElement('h2', { style:{ color:'#fff', fontWeight:800, fontSize:22, textAlign:'center', margin:0 } },
                    license.reason === 'EXPIRED'       ? 'Subscription Expired'  :
                    license.reason === 'DEACTIVATED'   ? 'License Deactivated'   :
                    license.reason === 'GRACE_EXPIRED' ? 'Grace Period Ended'    :
                    license.reason === 'NO_KEY'        ? 'Activation Required'   :
                    'ERP Access Locked'
                  ),
                  React.createElement('p', { style:{ color:'#94a3b8', fontSize:14, textAlign:'center', maxWidth:380, margin:0 } },
                    license.message || 'Contact the ERP provider to restore access.'
                  ),
                  license.expiresAt && React.createElement('div', { style:{ color:'#f87171', fontSize:12, fontWeight:700 } }, 'Expired: ' + license.expiresAt),
                  /* Admin gets a key entry box; others get contact info */
                  auth.role === 'admin'
                    ? React.createElement('div', { style:{ marginTop:12, width:'100%', maxWidth:380, display:'flex', flexDirection:'column', gap:8 } },
                        React.createElement('div', { style:{ color:'#64748b', fontSize:12, textAlign:'center', marginBottom:4 } }, 'Enter license key to restore access:'),
                        React.createElement('div', { style:{ display:'flex', gap:8 } },
                          React.createElement('input', {
                            id: '__license_recovery_input',
                            type: 'text', placeholder: 'VMPS-XXXX-XXXX',
                            style: { flex:1, padding:'10px 14px', borderRadius:8, border:'1px solid #334155', background:'#1e293b', color:'#fff', fontSize:14, fontFamily:'monospace', letterSpacing:1 }
                          }),
                          React.createElement('button', {
                            style: { padding:'10px 18px', borderRadius:8, background:'#3b82f6', color:'#fff', fontWeight:700, fontSize:14, border:'none', cursor:'pointer' },
                            onClick: async function() {
                              var inp = document.getElementById('__license_recovery_input');
                              var key = inp ? inp.value.trim() : '';
                              if (!key) return;
                              var result = await checkLicense(key);
                              if (result.valid && result.expiresAt && (function(v){ var s=String(v).trim(); if(/^\d{4}-\d{2}-\d{2}$/.test(s)){ var p=s.split('-'); return new Date(parseInt(p[0]),parseInt(p[1])-1,parseInt(p[2]),23,59,59,999).getTime(); } return new Date(s).getTime(); })(result.expiresAt) < Date.now()) {
                                alert('This license expired on ' + result.expiresAt + '. Please renew to activate.');
                                return;
                              }
                              if (result.valid) {
                                setLicenseKey(key); setCachedLicense(result);
                                setLicense(Object.assign({}, result, { gracePeriod:false, locked:false }));
                              } else {
                                alert('Invalid key: ' + (result.message || result.reason || 'Unknown error'));
                              }
                            }
                          }, 'Activate')
                        )
                      )
                    : React.createElement('div', { style:{ background:'#1e293b', borderRadius:10, padding:'14px 20px', textAlign:'center', marginTop:8, maxWidth:340 } },
                        React.createElement('div', { style:{ color:'#94a3b8', fontSize:13, marginBottom:6 } }, '📞 Contact your administrator or ERP provider:'),
                        React.createElement('div', { style:{ color:'#38bdf8', fontWeight:700, fontSize:15 } }, 'VMPS ERP Support'),
                        React.createElement('div', { style:{ color:'#64748b', fontSize:12, marginTop:4 } }, 'Provider: Ahmad')
                      ),
                  React.createElement('div', { style:{ color:'#475569', fontSize:11, textAlign:'center', marginTop:8 } }, 'VMPS ERP — License System v2')
                )
          ),
          showDevConfig && auth && auth.role === "admin" && React.createElement("div", {
            style: { position:"fixed", inset:0, background:"rgba(0,0,0,.6)", zIndex:9990, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }
          },
            React.createElement("div", { style:{ background:"#fff", borderRadius:14, padding:24, maxWidth:520, width:"100%", maxHeight:"90vh", overflowY:"auto", boxShadow:"0 24px 64px rgba(0,0,0,.3)" } },
              React.createElement("div", { style:{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:20 } },
                React.createElement("div", null,
                  React.createElement("h3", { style:{ fontWeight:800, fontSize:17 } }, "⚙️ Dev Config"),
                  React.createElement("div", { style:{ fontSize:11, color:"#9ca3af", marginTop:2 } }, "Ctrl + Shift + D · Admin only · Desktop only")
                ),
                React.createElement("button", { onClick: function(){ setShowDevConfig(false); }, style:{ background:"none", border:"none", fontSize:22, cursor:"pointer", color:"#6b7280" } }, "×")
              ),
              React.createElement(DevConfig, {
                onClose: function(){ setShowDevConfig(false); },
                toast: function(m,t){ var ta=document.createElement('div'); ta.textContent=m; ta.style.cssText='position:fixed;top:20px;right:20px;z-index:99999;padding:12px 18px;border-radius:10px;background:'+(t==='error'?'#fef2f2':t==='success'?'#f0fdf4':'#eff6ff')+';border:1px solid '+(t==='error'?'#fca5a5':t==='success'?'#86efac':'#bfdbfe')+';font-weight:700;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.12)'; document.body.appendChild(ta); setTimeout(function(){ta.remove();},3500); }
              })
            )
          ),
          forceChangePW && React.createElement(ForceChangePassword, {
            userId: auth.userId,
            toast: (m,t) => { const ta=document.createElement('div'); ta.textContent=m; ta.style.cssText='position:fixed;top:20px;right:20px;z-index:9999;padding:12px 18px;border-radius:10px;background:'+(t==='success'?'#f0fdf4':'#fef2f2')+';border:1px solid '+(t==='success'?'#86efac':'#fca5a5')+';font-weight:700;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.12)'; document.body.appendChild(ta); setTimeout(()=>ta.remove(),3000); },
            onDone: () => setForceChangePW(null)
          }),
          // FIX (production-readiness, critical): ERPSystem — the entire app
          // shell, sidebar, every module, and all their data-fetching
          // useEffects — previously rendered unconditionally here regardless
          // of license.locked. The lock screen above only ever covered it
          // visually (it's a separate fixed-position overlay); the real app
          // kept mounted and running underneath, still making API calls,
          // with its DOM still present. Now explicitly gated on
          // !license.locked, so a locked/expired/no-key deployment actually
          // stops the app from operating, not just from being visible.
          !licenseLoading && !license.locked && !forceChangePW && React.createElement(ErrorBoundary, null,
              React.createElement(ERPSystem, { role: auth.role, userId: auth.userId, sessionData: auth.session, onLogout: () => {
                _sessionStore.clear();
                Session.role = 'guest'; Session.userId = ''; Session.username = '';
                setAuth(null);
              } })
            )
        ),
        showResetPW && React.createElement(ResetPasswordModal, {
          onClose: () => setShowResetPW(false),
          toast: (m,t) => { const ta=document.createElement('div'); ta.textContent=m; ta.style.cssText='position:fixed;top:20px;right:20px;z-index:9999;padding:12px 18px;border-radius:10px;background:'+(t==='success'?'#f0fdf4':'#fef2f2')+';border:1px solid '+(t==='success'?'#86efac':'#fca5a5')+';font-weight:700;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.12)'; document.body.appendChild(ta); setTimeout(()=>ta.remove(),3000); }
        })
  ));
}

export default App;
