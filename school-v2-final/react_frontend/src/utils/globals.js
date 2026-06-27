// utils/globals.js
// School ERP — Shared global state and utilities
// These mirror the original inline <script> globals for compatibility.

import { makeApi } from './api.js';

// ── GLOBAL TOAST (for vanilla JS fee pages) ──
export let _globalToast = null;
export function setGlobalToast(fn) { _globalToast = fn; }
export function toast(msg, type) { if (_globalToast) _globalToast(msg, type || 'success'); }

// ── UTILITY OBJECT ──
export const U = {
  el: id => document.getElementById(id),
  fmt: n => { const v = parseFloat(n) || 0; return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2 }); },
  spinner: () => '<div style="display:flex;justify-content:center;padding:40px"><div class="spinner"></div></div>',
  date: d => { if (!d) return ''; try { return new Date(d).toLocaleDateString('en-IN'); } catch (e) { return String(d); } },
  badge: (text, cls) => `<span class="badge badge-${cls || 'gray'}">${text}</span>`,
  exportCSV: (rows, filename) => {
    if (!rows.length) return;
    const keys = Object.keys(rows[0]);
    const csv = [keys.join(','), ...rows.map(r => keys.map(k => JSON.stringify(r[k] || '')).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = filename || 'export.csv';
    a.click();
  }
};

// ── SESSION (mutable global, synced by App.jsx) ──
export const Session = { role: 'guest', userId: '', can: (roles) => roles.includes(Session.role) };

// ── API PROXY (gasUrl + apiSecret set by App.jsx from branding) ──
export const _apiProxy = { gasUrl: '', apiSecret: '' };
export const api = {
  call: (action, payload = {}) =>
    makeApi({ gasUrl: _apiProxy.gasUrl, apiSecret: _apiProxy.apiSecret }).call(action, payload)
};

