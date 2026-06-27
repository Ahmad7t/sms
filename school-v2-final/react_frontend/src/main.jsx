// main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// ── REACT CDN CHECK (no-op in Vite, kept for parity) ──
// In Vite, React is bundled — this guard is not needed, but kept for completeness.

// ── ROLE-BASED SESSION IDLE TIMEOUT ──
// Parent/Student: no idle timeout (persistent sessions)
// Teacher: 8h session — idle kicks after 8h of inactivity
// Admin/Principal/Accountant: 4h session — idle kicks after 4h of inactivity
import { _sessionStore } from './utils/session.js';
(function () {
  var ROLE_IDLE_MS = {
    admin:      4  * 60 * 60 * 1000,  // 4 hours
    principal:  4  * 60 * 60 * 1000,  // 4 hours
    accountant: 4  * 60 * 60 * 1000,  // 4 hours
    teacher:    8  * 60 * 60 * 1000,  // 8 hours
    parent:     0,                     // no idle timeout
    student:    0,                     // no idle timeout
  };
  var timer = null;

  function getIdleMs() {
    var sess = _sessionStore.session;
    var role = sess && sess.role;
    if (!role) return 30 * 60 * 1000; // fallback 30 min
    return ROLE_IDLE_MS[role] || (30 * 60 * 1000);
  }

  function resetTimer() {
    clearTimeout(timer);
    var sess = _sessionStore.session;
    if (!_sessionStore.token || !sess) return;
    // Persistent roles (parent/student) — no idle timeout at all
    if (sess.persistent || ROLE_IDLE_MS[sess.role] === 0) return;
    var idleMs = getIdleMs();
    timer = setTimeout(function () {
      _sessionStore.clear();
      window.dispatchEvent(new CustomEvent('vmps-session-expired', {
        detail: { reason: 'IDLE_TIMEOUT', message: 'You were idle for too long. Please login again.' }
      }));
    }, idleMs);
  }

  ['mousedown', 'mousemove', 'keypress', 'touchstart', 'scroll', 'click'].forEach(function (ev) {
    document.addEventListener(ev, resetTimer, { passive: true });
  });
  resetTimer();
})();

// ── EXTRA CSS UTILITIES (injected at runtime for vanilla pages) ──
(function () {
  const s = document.createElement('style');
  s.textContent = [
    '.card-hdr{display:flex;justify-content:space-between;align-items:center;padding:13px 18px;border-bottom:1px solid #f3f4f6;font-weight:700;font-size:14px}',
    '.fi{width:100%;padding:8px 11px;border:1.5px solid #e5e7eb;border-radius:8px;font-size:13px;color:#374151;background:#fff;outline:none;font-family:inherit;transition:border .15s}',
    '.fi:focus{border-color:#1a56db;box-shadow:0 0 0 3px rgba(26,86,219,.08)}',
    '.fg{margin-bottom:12px}',
    '.fl{display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:5px}',
    '.tbl{width:100%;border-collapse:collapse}',
    '.tbl th{padding:9px 12px;text-align:left;font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.05em;background:#f9fafb;border-bottom:2px solid #e5e7eb;white-space:nowrap}',
    '.tbl td{padding:10px 12px;border-bottom:1px solid #f3f4f6;font-size:13px;vertical-align:middle}',
    '.tbl tr:last-child td{border-bottom:none}',
    '.tbl tr:hover td{background:#f9fafb}',
    '.btn-danger{background:#dc2626;color:#fff;padding:3px 8px;border:none;border-radius:6px;cursor:pointer;font-size:11px;font-weight:700}',
    '.btn-xs{padding:3px 8px;font-size:11px}',
    '.alert{padding:10px 14px;border-radius:8px;font-size:13px;margin-bottom:14px}',
    '.alert-success{background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d}',
    '.alert-error{background:#fef2f2;border:1px solid #fecaca;color:#dc2626}',
    '.alert-info{background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8}',
    '.alert-warning{background:#fffbeb;border:1px solid #fde68a;color:#92400e}',
    '.stat-card{background:#fff;border-radius:10px;border:1px solid #e5e7eb;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.06)}',
    '.badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:700;white-space:nowrap}',
    '.badge-green{background:#dcfce7;color:#15803d}.badge-red{background:#fee2e2;color:#dc2626}',
    '.badge-blue{background:#dbeafe;color:#1d4ed8}.badge-gold{background:#fef3c7;color:#92400e}',
    '.badge-gray{background:#f3f4f6;color:#6b7280}.badge-purple{background:#f3e8ff;color:#7e22ce}',
    '.spinner{width:32px;height:32px;border:3px solid #e5e7eb;border-top-color:#1a56db;border-radius:50%;animation:spin .7s linear infinite}',
    '@keyframes spin{to{transform:rotate(360deg)}}',
  ].join('');
  document.head.appendChild(s);
})();

// ── DEV CONFIG KEYBOARD SHORTCUT (Ctrl+Shift+D — desktop only) ──
// FIX: previously tracked individual keydown/keyup events in a manual
// `keys{}` map and checked `keys['d']` (lowercase). When Shift is actually
// held, browsers report e.key as 'D' (uppercase) for the D key — so
// `keys['d']` was never true while Shift was down, meaning the shortcut
// could never fire as documented. The manual key-tracking approach was
// also fragile on its own: a missed keyup (e.g. focus lost mid-press) could
// leave a key "stuck" true indefinitely. Reading e.ctrlKey/e.shiftKey
// directly off the single keydown event that fired is the standard,
// reliable way to detect a modifier combo — no state tracking needed.
// Also explicitly ignores the shortcut while focus is inside a text input,
// textarea, select, or contentEditable element, so it can never interfere
// with someone typing (e.g. typing a capital D while holding Shift in a
// form field will not accidentally trigger this).
(function () {
  if (typeof window === 'undefined') return;
  document.addEventListener('keydown', function (e) {
    var key = (e.key || '').toLowerCase();
    if (!(e.ctrlKey && e.shiftKey && key === 'd')) return;
    if (window.innerWidth <= 768) return; // desktop only

    var active = document.activeElement;
    var tag = active && active.tagName;
    var isEditableField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (active && active.isContentEditable);
    if (isEditableField) return; // never hijack a keystroke while the user is typing

    e.preventDefault();
    window.dispatchEvent(new CustomEvent('vmps-devconfig-open'));
  });
})();


// ── SERVICE WORKER (Improvement #2 — Offline Support) ──────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(reg => {
      console.log('[VMPS] Service Worker registered:', reg.scope);
    }).catch(err => {
      console.warn('[VMPS] Service Worker registration failed:', err);
    });
  });
}

// Handle offline API responses — show banner
window.addEventListener('vmps-api-response', e => {
  if (e.detail && e.detail._offline) {
    const existing = document.getElementById('vmps-offline-banner');
    if (!existing) {
      const banner = document.createElement('div');
      banner.id = 'vmps-offline-banner';
      banner.style.cssText = 'position:fixed;top:0;left:0;right:0;background:#d97706;color:#fff;text-align:center;padding:8px;font-size:13px;font-weight:700;z-index:99999';
      banner.textContent = '📵 Offline — showing cached data. Changes cannot be saved until connection is restored.';
      document.body.prepend(banner);
    }
  }
});

ReactDOM.createRoot(document.getElementById('root')).render(
  React.createElement(App)
);
