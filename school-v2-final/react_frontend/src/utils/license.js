// utils/license.js
// VMPS ERP — License management
// Handles validation, 24h cache, 7-day grace period

import { LICENSE_SERVER_URL } from './constants.js';
import { persist, retrieve, forget } from './storage.js';

const CACHE_KEY       = 'vmps_license_cache';
const KEY_STORE       = 'vmps_license_key';
const GRACE_DAYS      = 7;
const REFRESH_HOURS   = 24;

// ── DEFAULT (no license) ─────────────────────────────────────────
export const DEFAULT_LICENSE = {
  valid:        false,
  plan:         null,
  expiresAt:    null,
  schoolName:   null,
  modules:      {},
  features:     {},
  cachedAt:     null,
  gracePeriod:  false,
  graceDaysLeft:0,
  locked:       false,
  reason:       null,
  noKey:        false,
};

// ── KEY STORAGE — dual-layer (localStorage + cookie) ─────────────
export function getLicenseKey() {
  return retrieve(KEY_STORE) || '';
}
export function setLicenseKey(key) {
  persist(KEY_STORE, String(key).trim());
}
export function clearLicenseKey() {
  forget(KEY_STORE);
}

// ── CACHE — dual-layer ───────────────────────────────────────────
export function getCachedLicense() {
  try {
    var raw = retrieve(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch(e) { return null; }
}
export function setCachedLicense(config) {
  try {
    persist(CACHE_KEY, JSON.stringify(
      Object.assign({}, config, { cachedAt: new Date().toISOString() })
    ));
  } catch(e) {}
}
export function clearLicenseCache() {
  forget(CACHE_KEY);
}
export function clearAllLicense() {
  clearLicenseKey();
  clearLicenseCache();
}

// ── PING LICENSE SERVER ──────────────────────────────────────────
export async function checkLicense(key) {
  if (!key) return { valid: false, reason: 'NO_KEY' };
  if (!LICENSE_SERVER_URL) return { valid: false, reason: 'NO_SERVER', message: 'No license server URL configured.' };
  try {
    var sep = LICENSE_SERVER_URL.includes('?') ? '&' : '?';
    var url = LICENSE_SERVER_URL + sep + 'action=validate&key=' + encodeURIComponent(key)
            + '&origin=' + encodeURIComponent(window.location.origin);
    var res = await fetch(url, { method: 'GET', mode: 'cors' });
    if (!res.ok) {
      return { valid: false, reason: 'HTTP_' + res.status, message: 'License server returned HTTP ' + res.status + '.' };
    }
    // FIX (runtime-error clarity): same issue as api.js — a GAS-based
    // license server that throws an unhandled exception can return HTTP 200
    // with an HTML error page instead of JSON. Previously that would throw
    // inside res.json(), get caught below, and get mislabeled as
    // 'NETWORK_ERROR' — which loadLicense() treats as a transient outage
    // eligible for a 7-day grace period. A genuinely broken/misconfigured
    // license server response is a different, more serious problem and
    // should be reported as such immediately, not silently tolerated.
    var rawText = await res.text();
    try {
      return JSON.parse(rawText);
    } catch (parseErr) {
      return {
        valid: false,
        reason: 'INVALID_RESPONSE',
        message: 'License server did not return valid JSON (got: ' +
          rawText.slice(0, 120).replace(/\s+/g, ' ') + (rawText.length > 120 ? '…' : '') +
          '). Check that the license server script is deployed correctly.'
      };
    }
  } catch(e) {
    // Genuine network-level failure (DNS, offline, CORS rejection) — this
    // is the only case that should be eligible for grace-period tolerance.
    return { valid: false, reason: 'NETWORK_ERROR', message: e.message };
  }
}

// ── HELPERS ──────────────────────────────────────────────────────
// Check whether a license (fresh or cached) is genuinely expired right now.
// Returns true if we have a definite past expiry date.
// CRITICAL: if expiresAt is missing/null we treat the license as NOT expired
// (the server should always return it; if it doesn't, we can't auto-lock on expiry).
function isExpired(lic) {
  if (!lic || !lic.expiresAt) return false;
  var ts = parseExpiryDate(lic.expiresAt);
  return ts !== null && !isNaN(ts) && ts < Date.now();
}

function expiredResult(lic) {
  return Object.assign({}, DEFAULT_LICENSE, {
    locked: true,
    reason: 'EXPIRED',
    plan: lic && lic.plan || null,
    expiresAt: lic && lic.expiresAt || null,
    schoolName: lic && lic.schoolName || null,
    message: 'Your subscription expired on ' + (lic && lic.expiresAt) + '. Please renew to continue.',
  });
}

// ── AUTO-BOOTSTRAP ────────────────────────────────────────────────
// If no key is in browser storage, try to fetch it automatically from the
// GAS backend (getPublicConfig). This means: activate once → works forever
// on any device/browser, no manual re-entry needed.
// gasUrl is read from branding storage so this works without any extra config.
async function tryAutoBootstrap() {
  try {
    var brandingRaw = retrieve('vmps_branding');
    var gasUrl = '';
    if (brandingRaw) {
      try { gasUrl = JSON.parse(brandingRaw).gasUrl || ''; } catch(e) {}
    }
    if (!gasUrl) return null; // no GAS URL configured yet — nothing to fetch

    var sep = gasUrl.includes('?') ? '&' : '?';
    var res = await fetch(gasUrl + sep + 'action=getPublicConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) return null;
    var d = await res.json();
    if (d && d.success && d.data && d.data.licenseKey) {
      var key = String(d.data.licenseKey).trim();
      if (key) {
        setLicenseKey(key); // save to cookie + localStorage for next time
        return key;
      }
    }
    return null;
  } catch(e) {
    return null;
  }
}

// ── MAIN LOAD — call on app startup ─────────────────────────────
// Returns a license object that App.jsx stores in context.
//
// PRODUCTION POLICY: no demo mode. System is locked by default.
// Only unlocks with a valid, unexpired license confirmed by the server.
//
// "Activate once, works forever" flow:
//   1. Key stored in browser (localStorage + cookie, 1 year)
//   2. If not in browser, auto-fetched from GAS backend (no user action needed)
//   3. Once fetched, stored locally so subsequent loads are instant
//   4. Cache refreshed every 24h; grace period of 7 days if server unreachable
//   5. On expiry: locked immediately, no bypass
export async function loadLicense() {
  var key    = getLicenseKey();
  var cached = getCachedLicense();
  var now    = Date.now();

  // ── STEP 1: If no key in browser storage, auto-fetch from GAS ──
  if (!key) {
    key = await tryAutoBootstrap();
    if (!key) {
      // Still no key after bootstrap attempt — locked
      return Object.assign({}, DEFAULT_LICENSE, {
        noKey: true, locked: true, reason: 'NO_KEY',
        message: 'No license key found. Please activate a license in Dev Config.',
      });
    }
    // Successfully bootstrapped — continue with the fetched key
    cached = getCachedLicense(); // may have been restored from server too
  }

  // ── STEP 2: Fresh cache (< 24h) — use it, but always check expiry ──
  if (cached && cached.cachedAt) {
    var ageHours = (now - new Date(cached.cachedAt).getTime()) / 3600000;
    if (ageHours < REFRESH_HOURS) {
      // CRITICAL FIX: always check expiry even in fresh cache window.
      // A subscription can expire during the cache window. We also check
      // valid===false in the cache (e.g. revoked) so it locks immediately.
      if (isExpired(cached)) {
        clearLicenseCache();
        return expiredResult(cached);
      }
      if (cached.valid === false && cached.reason && cached.reason !== 'NETWORK_ERROR') {
        // Cached an explicit server rejection — keep locked
        return Object.assign({}, DEFAULT_LICENSE, {
          locked: true, reason: cached.reason,
          plan: cached.plan || null, expiresAt: cached.expiresAt || null,
          schoolName: cached.schoolName || null,
          message: cached.message || 'License invalid.',
        });
      }
      return Object.assign({}, cached, { gracePeriod: false, locked: false, valid: true });
    }
  }

  // ── STEP 3: Cache stale or missing — fetch fresh from server ──
  var fresh = await checkLicense(key);

  if (fresh.valid) {
    if (isExpired(fresh)) {
      clearLicenseCache();
      return expiredResult(fresh);
    }
    setCachedLicense(fresh);
    return Object.assign({}, fresh, { gracePeriod: false, locked: false });
  }

  // ── STEP 4: Server returned explicit invalid (EXPIRED / REVOKED / BAD KEY) ──
  if (fresh.reason !== 'NETWORK_ERROR') {
    clearLicenseCache();
    // If server says EXPIRED, also lock based on that
    if (fresh.reason === 'EXPIRED' || isExpired(fresh)) {
      return expiredResult(fresh);
    }
    return Object.assign({}, DEFAULT_LICENSE, {
      locked: true, reason: fresh.reason,
      plan: fresh.plan || null, expiresAt: fresh.expiresAt || null,
      schoolName: fresh.schoolName || null,
      message: fresh.message || 'License invalid.',
    });
  }

  // ── STEP 5: Network error — grace period (only if cached license isn't expired) ──
  if (cached && cached.cachedAt) {
    if (isExpired(cached)) {
      // Grace period NEVER applies to an expired license — lock immediately
      return expiredResult(cached);
    }
    var ageDays = (now - new Date(cached.cachedAt).getTime()) / 86400000;
    if (ageDays < GRACE_DAYS) {
      return Object.assign({}, cached, {
        gracePeriod: true,
        graceDaysLeft: Math.ceil(GRACE_DAYS - ageDays),
        locked: false,
      });
    }
    return Object.assign({}, DEFAULT_LICENSE, {
      locked: true, reason: 'GRACE_EXPIRED',
      message: 'Could not reach license server for ' + GRACE_DAYS + ' days. ERP locked.',
    });
  }

  // No cache, no network — locked
  return Object.assign({}, DEFAULT_LICENSE, {
    locked: true, reason: 'NO_CACHE',
    message: 'License server unreachable and no cached license found.',
  });
}

// ── HELPERS (used in components) ────────────────────────────────
// Parse expiresAt treating date-only strings (YYYY-MM-DD) as end-of-day
// in local time. Without this, "2026-03-31" is parsed as UTC midnight,
// which in IST (UTC+5:30) means expiry happens at 5:30 AM local time on
// the expiry day instead of end of day — causing spurious early lockout.
function parseExpiryDate(val) {
  if (!val) return null;
  var s = String(val).trim();
  // Date-only format: treat as local end-of-day (23:59:59)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    var parts = s.split('-');
    var d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]), 23, 59, 59, 999);
    return d.getTime();
  }
  return new Date(s).getTime();
}
// license data. An unspecified module/feature defaults to OFF whenever the
// license is not currently valid — there is no "allow everything" fallback.
export function isModuleEnabled(license, moduleName) {
  if (license && license.modules && Object.prototype.hasOwnProperty.call(license.modules, moduleName)) {
    return license.modules[moduleName] === true;
  }
  return !!(license && license.valid);
}

export function isFeatureEnabled(license, featureKey) {
  if (license && license.features && Object.prototype.hasOwnProperty.call(license.features, featureKey)) {
    return license.features[featureKey] === true;
  }
  return !!(license && license.valid);
}

// Days until expiry (negative = already expired)
export function daysUntilExpiry(license) {
  if (!license || !license.expiresAt) return null;
  var ms = parseExpiryDate(license.expiresAt) - Date.now();
  return Math.ceil(ms / 86400000);
}

export function expiryLabel(license) {
  if (!license || !license.expiresAt) return '';
  try {
    return new Date(license.expiresAt).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
  } catch(e) { return license.expiresAt; }
}
