// utils/constants.js
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

export const DEFAULT_BRANDING = {
  name: "Vidya Mandir Public School",
  shortName: "VMPS",
  tagline: "Empowering Students Through Modern Education",
  board: "CBSE",
  estd: "1994",
  city: "Lucknow",
  affNo: "2130045",
  phone: "+91-522-4012345",
  email: "info@vidyamandir.edu.in",
  website: "www.vidyamandir.edu.in",
  logo: "🏛️",
  logoUrl: "",
  primaryColor: "#1a56db",
  academicYear: "2025-26",
  gasUrl: import.meta.env.VITE_GAS_URL || "https://script.google.com/macros/s/AKfycbx04wFUuYRDzwZWILAhClCuIGo7X29x7HqLzCdjqhy0OHsTJQr_5A2qycAvxTKMBI4/exec",
  apiSecret: "ERP2026secret",
  plan: "Premium",
  planExpiry: "2026-03-31"
};

export const DEFAULT_MODULES = {
  students: {
    label: "Students",
    icon: "👨‍🎓",
    enabled: true,
    premium: false
  },
  teachers: {
    label: "Teachers",
    icon: "👩‍🏫",
    enabled: true,
    premium: false
  },
  attendance: {
    label: "Attendance",
    icon: "📅",
    enabled: true,
    premium: false
  },
  fees: {
    label: "Fee Management",
    icon: "💰",
    enabled: true,
    premium: false
  },
  exams: {
    label: "Exams & Results",
    icon: "📝",
    enabled: true,
    premium: false
  },
  idcard: {
    label: "ID Card",
    icon: "🪪",
    enabled: true,
    premium: true
  },
  admitcard: {
    label: "Admit Card",
    icon: "📋",
    enabled: true,
    premium: true
  },
  timetable: {
    label: "Timetable",
    icon: "🕐",
    enabled: true,
    premium: false
  },
  homework: {
    label: "Homework",
    icon: "📚",
    enabled: true,
    premium: false
  },
  transport: {
    label: "Transport",
    icon: "🚌",
    enabled: true,
    premium: true
  },
  analytics: {
    label: "Analytics",
    icon: "📊",
    enabled: true,
    premium: true
  },
  notifications: {
    label: "Notifications",
    icon: "🔔",
    enabled: true,
    premium: false
  },
  parentcomm: {
    label: "Parent Comm",
    icon: "💬",
    enabled: true,
    premium: true
  }
};

export const CLASSES = ['LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12'];

export const SECTIONS = ['A','B','C'];

export const SUBJECTS = [
  'Mathematics','Science','English','Hindi','Social Science',
  'Sanskrit','Computer','Physics','Chemistry','Biology',
  'Accountancy','Business Studies','Economics','Physical Education'
];

export const EXAM_TYPES_GLOBAL = [
  { key:'ut1',   name:'Unit Test 1',  maxDefault:25  },
  { key:'half',  name:'Half Yearly',  maxDefault:100 },
  { key:'ut2',   name:'Unit Test 2',  maxDefault:25  },
  { key:'annual',name:'Annual Exam',  maxDefault:100 },
];

export const SESSION_YEARS = ['2024-25','2025-26','2026-27'];

// ── LICENSE SERVER ─────────────────────────────────────────────────
// This is the endpoint the app validates license keys against. The KEY
// itself can be entered two ways, both of which work:
//   1. Dev Config → Licensing → paste the license key and click Activate
//      (stored in localStorage at runtime, no rebuild needed)
//   2. Set it as an environment variable at build/deploy time if you prefer
//      to pre-provision a key (see license.js getLicenseKey/setLicenseKey)
// The SERVER URL below is resolved once at build time:
//   1. VITE_LICENSE_URL environment variable, if set (lets you point at a
//      different license server per deployment — e.g. staging vs prod —
//      without touching source)
//   2. Otherwise falls back to the production license server URL below,
//      so the app works correctly out of the box with zero configuration.
const PRODUCTION_LICENSE_SERVER_URL =
  "https://script.google.com/macros/s/AKfycby0f8WmasB9U9705Lqzcmn_hGNj4Vyi7buSVPX-gE1KI9egdyK1UrH-JDpVxALW0Q1EAA/exec";

export const LICENSE_SERVER_URL =
  import.meta.env.VITE_LICENSE_URL || PRODUCTION_LICENSE_SERVER_URL;

// ─────────────────────────────────────────────────────────────────────────────
// Shared school-wide constants — used across many modules
// Previously these were each defined locally (or not at all), causing crashes
