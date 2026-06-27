// utils/session.js
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

// utils/session.js
// Session storage strategy:
//   - Admin/Principal/Accountant/Teacher: sessionStorage (dies on tab close, timed expiry)
//   - Parent/Student: localStorage (persistent — survives browser close, no server expiry)

var PERSISTENT_ROLES = ['parent','student'];

export const _sessionStore = {
  get token() {
    try {
      var s = sessionStorage.getItem('vmps_token');
      if (s) return s;
      return localStorage.getItem('vmps_token_p') || ''; // persistent fallback
    } catch(e) { return window.__vmps_token || ''; }
  },
  set token(v) {
    try { sessionStorage.setItem('vmps_token', v); } catch(e) { window.__vmps_token = v; }
  },
  setForRole(token, role) {
    try {
      if (PERSISTENT_ROLES.includes(role)) {
        localStorage.setItem('vmps_token_p', token);
        localStorage.setItem('vmps_token_role', role);
      } else {
        sessionStorage.setItem('vmps_token', token);
      }
    } catch(e) { window.__vmps_token = token; }
  },
  get session() {
    try {
      var s = sessionStorage.getItem('vmps_session');
      if (s) return JSON.parse(s);
      var ls = localStorage.getItem('vmps_session_p');
      return ls ? JSON.parse(ls) : null;
    } catch(e) { return null; }
  },
  set session(v) {
    try {
      if (v && PERSISTENT_ROLES.includes(v.role)) {
        localStorage.setItem('vmps_session_p', JSON.stringify(v));
        localStorage.setItem('vmps_token_p', v.token || '');
      } else {
        sessionStorage.setItem('vmps_session', JSON.stringify(v));
      }
    } catch(e) {}
  },
  clear() {
    try {
      sessionStorage.removeItem('vmps_token');
      sessionStorage.removeItem('vmps_session');
      localStorage.removeItem('vmps_token_p');
      localStorage.removeItem('vmps_session_p');
      localStorage.removeItem('vmps_token_role');
      window.__vmps_token = '';
    } catch(e) {}
  }
};
