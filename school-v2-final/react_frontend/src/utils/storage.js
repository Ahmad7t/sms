// utils/storage.js
// Persistent key-value storage with dual-layer: localStorage + cookie backup.
// If localStorage is cleared (private mode, browser data wipe), cookies still
// hold critical settings (GAS URL, API secret, license key) for up to 1 year.
// Cookie size limit ~4KB per key so we only store small config strings here.

const COOKIE_DAYS = 365;
const COOKIE_PREFIX = 'vmps_c_';

// ── COOKIE HELPERS ────────────────────────────────────────────────
function setCookie(name, value, days) {
  try {
    var expires = '';
    if (days) {
      var d = new Date();
      d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
      expires = '; expires=' + d.toUTCString();
    }
    document.cookie = COOKIE_PREFIX + name + '=' + encodeURIComponent(String(value)) + expires + '; path=/; SameSite=Lax';
  } catch(e) { /* cookie write failed (e.g. cookie disabled) */ }
}

function getCookie(name) {
  try {
    var nameEQ = COOKIE_PREFIX + name + '=';
    var ca = document.cookie.split(';');
    for (var i = 0; i < ca.length; i++) {
      var c = ca[i].trim();
      if (c.indexOf(nameEQ) === 0) {
        return decodeURIComponent(c.substring(nameEQ.length));
      }
    }
    return null;
  } catch(e) { return null; }
}

function deleteCookie(name) {
  setCookie(name, '', -1);
}

// ── PUBLIC API ────────────────────────────────────────────────────

/**
 * persist(key, value) — save to localStorage AND cookie.
 * Value must be a string. For objects, JSON.stringify before calling.
 */
export function persist(key, value) {
  var v = String(value || '');
  try { localStorage.setItem(key, v); } catch(e) {}
  setCookie(key, v, COOKIE_DAYS);
}

/**
 * retrieve(key) — read from localStorage first; fall back to cookie if missing.
 * If found in cookie but not localStorage, restores to localStorage automatically.
 */
export function retrieve(key) {
  try {
    var ls = localStorage.getItem(key);
    if (ls !== null) return ls;
  } catch(e) {}
  // localStorage missing or cleared — try cookie
  var cookie = getCookie(key);
  if (cookie) {
    // Restore into localStorage for this session
    try { localStorage.setItem(key, cookie); } catch(e) {}
    return cookie;
  }
  return null;
}

/**
 * forget(key) — remove from both stores.
 */
export function forget(key) {
  try { localStorage.removeItem(key); } catch(e) {}
  deleteCookie(key);
}

/**
 * persistJSON(key, obj) — JSON.stringify then persist.
 */
export function persistJSON(key, obj) {
  try { persist(key, JSON.stringify(obj)); } catch(e) {}
}

/**
 * retrieveJSON(key) — retrieve then JSON.parse. Returns null on failure.
 */
export function retrieveJSON(key) {
  var raw = retrieve(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch(e) { return null; }
}
