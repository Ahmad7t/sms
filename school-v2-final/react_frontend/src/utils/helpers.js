// utils/helpers.js
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

export const Validate = {
  phone: function(v) { return !v || /^[6-9]\d{9}$/.test(String(v).replace(/\s/g,'')); },
  email: function(v) { return !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); },
  required: function(v) { return v !== null && v !== undefined && String(v).trim() !== ''; },
  amount: function(v) { const n = parseFloat(v); return !isNaN(n) && n > 0 && n <= 500000; },
  date: function(v) { if (!v) return true; const d = new Date(v); return !isNaN(d.getTime()); },
  dateRange: function(from, to) { if (!from || !to) return true; return new Date(from) <= new Date(to); },
  admission: function(v) { return !v || /^[A-Z0-9\-]+$/i.test(v); }
};

export function cx(...a) {
  return a.filter(Boolean).join(" ");
}
