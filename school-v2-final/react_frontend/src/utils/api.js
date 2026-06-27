// utils/api.js — VMPS School ERP
// Enhancements: memory cache, localStorage persistence, in-flight deduplication, background refresh

import { _sessionStore } from './session.js';

// ── CACHE CONFIG ─────────────────────────────────────────────────────────────
// Actions that are safe to cache and their TTL in ms
const CACHE_CONFIG = {
  getStudents:       { ttl: 5 * 60 * 1000, persist: true  },  // 5 min, localStorage
  getTeachers:       { ttl: 5 * 60 * 1000, persist: true  },
  getExams:          { ttl: 3 * 60 * 1000, persist: true  },
  getExamSchedule:   { ttl: 3 * 60 * 1000, persist: true  },
  getSchedule:       { ttl: 3 * 60 * 1000, persist: false },
  getClasses:        { ttl: 10* 60 * 1000, persist: true  },
  getSubjects:       { ttl: 10* 60 * 1000, persist: true  },
  getStudentsByClass:{ ttl: 3 * 60 * 1000, persist: false },
  getAdmitCards:     { ttl: 5 * 60 * 1000, persist: false },
  getDashboard:      { ttl: 2 * 60 * 1000, persist: false },
  getNotices:        { ttl: 2 * 60 * 1000, persist: false },
  getFeeConfig:      { ttl: 5 * 60 * 1000, persist: true  },
  getTimetable:      { ttl: 5 * 60 * 1000, persist: true  },
  getHomework:       { ttl: 2 * 60 * 1000, persist: false },
  getDashboardAlerts:{ ttl: 2 * 60 * 1000, persist: false },
  getDataVersion:    { ttl: 30 * 1000,      persist: false }, // 30s — polling endpoint
  getMyChildren:     { ttl: 10* 60 * 1000, persist: true  },
  getStudentAttendance: { ttl: 5 * 60 * 1000, persist: false },
  getStudentFeeProfile: { ttl: 5 * 60 * 1000, persist: false },
  getStudentMarks:   { ttl: 5 * 60 * 1000, persist: false },
  getAuditLogs:      { ttl: 2 * 60 * 1000, persist: false },
  getBranding:       { ttl: 30* 60 * 1000, persist: true  },
};

// Actions that should BUST all caches on success (write operations)
const CACHE_BUST_ACTIONS = new Set([
  'addStudent','updateStudent','deleteStudent','saveStudent',
  'addTeacher','updateTeacher','deleteTeacher','saveTeacher',
  'saveExam','deleteExam',
  'saveSchedule','deleteSchedule',
  'saveAdmitCard',
  'saveFeeConfig','updateFeeConfig',
  'markAttendance','saveBulkAttendance',
  'saveMarks','saveBulkMarks',
  'saveNotice','deleteNotice',
  'saveHomework',
]);

const BUST_PATTERN_MAP = {
  addStudent:    ['getStudents','getStudentsByClass','getDashboard'],
  updateStudent: ['getStudents','getStudentsByClass','getDashboard'],
  deleteStudent: ['getStudents','getStudentsByClass','getDashboard'],
  saveStudent:   ['getStudents','getStudentsByClass','getDashboard'],
  addTeacher:    ['getTeachers','getDashboard'],
  updateTeacher: ['getTeachers','getDashboard'],
  deleteTeacher: ['getTeachers','getDashboard'],
  saveExam:      ['getExams'],
  saveSchedule:  ['getSchedule','getExamSchedule'],
  saveAdmitCard: ['getAdmitCards'],
  saveFeeConfig: ['getFeeConfig'],
  saveNotice:    ['getNotices'],
  saveHomework:  ['getHomework'],
  saveMarks:     ['getStudentMarks', 'getBulkReportCardData'],
  markAttendance:['getStudentAttendance'],
};

// ── CACHE STORE ───────────────────────────────────────────────────────────────
const _memCache = new Map();     // key → { data, expiresAt }
const _inFlight = new Map();     // key → Promise  (deduplication)
const LS_PREFIX = 'vmps_cache_';

function cacheKey(action, payload) {
  // Stable key — sort payload keys for consistency
  try {
    const cleanPayload = Object.assign({}, payload);
    delete cleanPayload.token;
    delete cleanPayload.apiSecret;
    const sorted = JSON.stringify(cleanPayload, Object.keys(cleanPayload).sort());
    return action + ':' + sorted;
  } catch(_) {
    return action;
  }
}

function readCache(key) {
  // 1. Memory first
  if (_memCache.has(key)) {
    const entry = _memCache.get(key);
    if (Date.now() < entry.expiresAt) return entry.data;
    _memCache.delete(key);
  }
  // 2. localStorage
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (raw) {
      const entry = JSON.parse(raw);
      if (entry && Date.now() < entry.expiresAt) {
        // Warm memory cache from LS
        _memCache.set(key, entry);
        return entry.data;
      }
      localStorage.removeItem(LS_PREFIX + key);
    }
  } catch(_) {}
  return null;
}

function writeCache(key, data, ttl, persist) {
  const entry = { data, expiresAt: Date.now() + ttl };
  _memCache.set(key, entry);
  if (persist) {
    try {
      localStorage.setItem(LS_PREFIX + key, JSON.stringify(entry));
    } catch(e) {
      // Storage quota — clear old entries and retry once
      try {
        clearOldCacheEntries();
        localStorage.setItem(LS_PREFIX + key, JSON.stringify(entry));
      } catch(_) {}
    }
  }
}

function bustCache(actions) {
  if (!actions) {
    // Bust everything
    _memCache.clear();
    try {
      Object.keys(localStorage).filter(k => k.startsWith(LS_PREFIX)).forEach(k => localStorage.removeItem(k));
    } catch(_) {}
    return;
  }
  actions.forEach(function(action) {
    // Remove all cache keys starting with this action
    for (const key of _memCache.keys()) {
      if (key.startsWith(action + ':') || key === action) _memCache.delete(key);
    }
    try {
      Object.keys(localStorage)
        .filter(k => k.startsWith(LS_PREFIX + action))
        .forEach(k => localStorage.removeItem(k));
    } catch(_) {}
  });
}

function clearOldCacheEntries() {
  const now = Date.now();
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith(LS_PREFIX))
      .forEach(k => {
        try {
          const e = JSON.parse(localStorage.getItem(k));
          if (!e || now > e.expiresAt) localStorage.removeItem(k);
        } catch(_) { localStorage.removeItem(k); }
      });
  } catch(_) {}
}

// ── MAIN API FACTORY ──────────────────────────────────────────────────────────
export function makeApi(gasUrlOrConfig) {
  const cfg = (typeof gasUrlOrConfig === 'object' && gasUrlOrConfig !== null)
    ? gasUrlOrConfig
    : { gasUrl: gasUrlOrConfig || '', apiSecret: '' };

  async function _rawCall(action, payload = {}) {
    const apiUrl = cfg.gasUrl || import.meta.env.VITE_GAS_URL;
    if (!apiUrl) {
      return {
        success: false,
        error: 'CONFIGURATION_ERROR',
        message: 'Backend URL not configured. Set the GAS API URL in Dev Config, or set VITE_GAS_URL at build time.'
      };
    }
    const publicActions = ['login', 'ping', 'setup', 'setupSheets'];
    const token = publicActions.includes(action) ? '' : _sessionStore.token;
    let secret = cfg.apiSecret || '';
    if (!secret) {
      try {
        const { _apiProxy } = await import('./globals.js');
        secret = _apiProxy.apiSecret || '';
      } catch(_) {}
    }
    if (!secret) secret = import.meta.env.VITE_API_SECRET || '';
    const body = Object.assign({}, payload,
      token  ? { token }     : {},
      { apiSecret: secret }
    );
    const _dbg = {
      action,
      url: apiUrl + (apiUrl.includes("?") ? "&" : "?") + "action=" + action,
      hasSecret: !!secret,
      secretPreview: secret ? secret.slice(0, 4) + '****' : '(empty)',
      hasToken: !!body.token,
    };
    console.groupCollapsed('%c[VMPS API] → ' + action, 'color:#1a56db;font-weight:bold');
    console.log('📡 URL       :', _dbg.url);
    console.log('🔑 Secret    :', _dbg.hasSecret ? `✅ set (${_dbg.secretPreview})` : '❌ ' + _dbg.secretPreview);
    console.log('🎫 Token     :', _dbg.hasToken  ? `✅ ${body.token.slice(0,8)}…` : '— (public)');
    console.groupEnd();
    try {
      const url = apiUrl + (apiUrl.includes("?") ? "&" : "?") + "action=" + action;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(body),
        mode: "cors"
      });
      if (!res.ok) {
        return {
          success: false,
          error: 'HTTP_' + res.status,
          message: 'Backend returned HTTP ' + res.status + ' for action "' + action + '".'
        };
      }
      const rawText = await res.text();
      // Fire event so service worker offline handler can track
      try { window.dispatchEvent(new CustomEvent('vmps-api-response', { detail: { action } })); } catch(_) {}
      let data;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        return {
          success: false,
          error: 'INVALID_RESPONSE',
          message: 'Backend for "' + action + '" did not return valid JSON: ' + rawText.slice(0, 120)
        };
      }
      if (data.success) {
        console.log('%c[VMPS API] ✓ ' + action, 'color:green;font-weight:bold');
      } else {
        console.warn('%c[VMPS API] ✗ ' + action, 'color:orange;font-weight:bold', data.error);
      }
      if (!data.success) {
        if (data.error === 'SESSION_EXPIRED' || data.error === 'PASSWORD_CHANGED') {
          _sessionStore.clear();
          window.dispatchEvent(new CustomEvent('vmps-session-expired', { detail: { reason: data.error } }));
          return { success: false, error: data.error, message: data.message || 'Session expired.' };
        }
        if (data.error === 'MUST_CHANGE_PASSWORD') {
          window.dispatchEvent(new CustomEvent('vmps-must-change-password', { detail: data.data }));
          return data;
        }
        if (data.error === 'PORTAL_LOCKED') {
          window.dispatchEvent(new CustomEvent('vmps-portal-locked', { detail: { reason: data.message } }));
          return data;
        }
        if (data.error === 'ACCOUNT_DISABLED') {
          _sessionStore.clear();
          window.dispatchEvent(new CustomEvent('vmps-session-expired', { detail: { reason: 'ACCOUNT_DISABLED' } }));
          return data;
        }
      }
      return data;
    } catch (err) {
      console.error('%c[VMPS API] 💥 ' + action, 'color:red;font-weight:bold', err.message);
      // Notify UI of offline state
      try { window.dispatchEvent(new CustomEvent('vmps-api-response', { detail: { action, _offline: true } })); } catch(_) {}
      return {
        success: false,
        error: err instanceof TypeError ? 'NETWORK_ERROR' : (err.name || 'UNKNOWN_ERROR'),
        message: err instanceof TypeError
          ? 'Could not reach backend for "' + action + '". Check internet and GAS URL.'
          : (err.message || 'Unknown error calling "' + action + '"'),
        data: []
      };
    }
  }

  async function call(action, payload = {}) {
    const cfg = CACHE_CONFIG[action];

    // ── WRITE PATH: bust relevant caches, skip cache lookup ──────
    if (CACHE_BUST_ACTIONS.has(action)) {
      const result = await _rawCall(action, payload);
      if (result && result.success) {
        const toBust = BUST_PATTERN_MAP[action] || null;
        bustCache(toBust);
      }
      return result;
    }

    // ── READ PATH: check cache ────────────────────────────────────
    if (cfg) {
      const key = cacheKey(action, payload);

      // Serve from cache if fresh
      const cached = readCache(key);
      if (cached) {
        // Background refresh if we're past 75% of TTL
        const entry = _memCache.get(key);
        if (entry) {
          const age = entry.expiresAt - Date.now();
          const threshold = cfg.ttl * 0.25; // 25% of TTL remaining
          if (age < threshold && !_inFlight.has(key)) {
            // Fire background refresh without awaiting
            _inFlight.set(key, _rawCall(action, payload).then(result => {
              if (result && result.success) writeCache(key, result, cfg.ttl, cfg.persist);
              _inFlight.delete(key);
              return result;
            }).catch(() => _inFlight.delete(key)));
          }
        }
        return cached;
      }

      // Deduplicate in-flight requests for the same key
      if (_inFlight.has(key)) {
        return _inFlight.get(key);
      }

      const promise = _rawCall(action, payload).then(result => {
        if (result && result.success) {
          writeCache(key, result, cfg.ttl, cfg.persist);
        }
        _inFlight.delete(key);
        return result;
      }).catch(err => {
        _inFlight.delete(key);
        throw err;
      });

      _inFlight.set(key, promise);
      return promise;
    }

    // ── NO CACHE CONFIG: pass through ────────────────────────────
    return _rawCall(action, payload);
  }

  // Expose cache management utilities
  call.bustCache = bustCache;
  call.clearAllCache = () => bustCache(null);

  return { call };
}
