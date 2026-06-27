// modules/ERPSystem.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState, useEffect } from 'react';

import { useApp, useLicense } from '../context/AppContext.jsx';
import { Sidebar } from '../components/Sidebar.jsx';
import { Topbar } from '../components/Topbar.jsx';
import { LockedModule } from '../components/LockedModule.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Toast, useToast } from '../components/Toast.jsx';

// ── All module imports (were missing — caused undefined-reference crashes) ──
import { Dashboard } from '../pages/Dashboard.jsx';
import { AccountCenter } from '../pages/AccountCenter.jsx';
import { DevConfig, GASSetupGuide } from '../pages/DevConfig.jsx';
import { StudentsModuleEnhanced } from './students/StudentsModuleEnhanced.jsx';
import { StudentPromotionModule } from './students/StudentPromotionModule.jsx';
import { StudentDocumentsModule } from './students/StudentDocumentsModule.jsx';
import { TeacherModuleEnhanced } from './teachers/TeacherModuleEnhanced.jsx';
import { TeacherLeaveModule } from './teachers/TeacherLeaveModule.jsx';
import { AttendanceModule } from './attendance/AttendanceModule.jsx';
import { AttendanceHistoryModule } from './attendance/AttendanceHistoryModule.jsx';
import { FeeCollectionModule } from './fees/FeeCollectionModule.jsx';
import { FeeStatusView } from './fees/FeeStatusView.jsx';
import { FeeDiscountModule } from './fees/FeeDiscountModule.jsx';
import { ClassFeeConfigModule } from './fees/ClassFeeConfigModule.jsx';
import { PaymentCorrectionModuleFull } from './fees/PaymentCorrectionModule.jsx';
import { IDCardModuleEnhanced } from './idCards/IDCardModuleEnhanced.jsx';
import { AdmitCardModuleEnhanced } from './admitCards/AdmitCardModuleEnhanced.jsx';
import { TimetableModule } from './timetable/TimetableModule.jsx';
import { HomeworkModule } from './homework/HomeworkModule.jsx';
import { TransportModule } from './transport/TransportModule.jsx';
import { AnalyticsModule } from './analytics/AnalyticsModule.jsx';
import { NoticeModuleEnhanced } from './notifications/NoticeModuleEnhanced.jsx';
import { NotificationsModule } from './notifications/NotificationsModule.jsx';
import { ParentCommModule } from './parentComm/ParentCommModule.jsx';
import { ExamModule } from './exams/ExamModule.jsx';
import { ExamMarksModule } from './exams/ExamMarksModule.jsx';
import { ExamConfigModule } from './exams/ExamConfigModule.jsx';
import { ReportCardModule } from './exams/ReportCardModule.jsx';
import { ResultLookup } from './exams/ResultLookup.jsx';
import { PrincipalPermissionControl } from './principal/PrincipalPermissionControl.jsx';
import { LoadBalancePanel } from '../pages/LoadBalancePanel.jsx';
import {
  CollectPage_Wrapper, PendingPage_Wrapper, LedgerPage_Wrapper,
  ReceiptsPage_Wrapper, DailyPage_Wrapper, MonthlyPage_Wrapper,
  ClasswisePage_Wrapper, FeeTypesPage_Wrapper, ClassFeePage_Wrapper,
  RoutesPage_Wrapper, PrincipalDashboard_Wrapper, PrincipalApprovals_Wrapper,
  PrincipalReport_Wrapper, PrincipalPerformance_Wrapper, PrincipalAudit_Wrapper,
  PrincipalStudents_Wrapper, PrincipalAddStudent_Wrapper, PrincipalCertificate_Wrapper,
  PrincipalTC_Wrapper, PrincipalFeeOverview_Wrapper,
} from './wrappers.js';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { PageLoader } from '../components/PageLoader.jsx';
import { DataStaleBanner } from '../components/DataStaleBanner.jsx';
import { DashboardAlerts } from '../components/DashboardAlerts.jsx';
import { BulkReportCardModule } from './exams/BulkReportCardModule.jsx';
import { ParentPortalModule } from './parentPortal/ParentPortalModule.jsx';
import { AuditLogModule } from './students/AuditLogModule.jsx';
import { InstallmentPlanModal } from './fees/InstallmentPlanModal.jsx';
import { useDataPolling, VERSION_TO_CACHE } from '../utils/usePolling.js';
import { useSessionRefresh } from '../utils/useSessionRefresh.js';

export function ERPSystem({
  role,
  userId,
  onLogout,
  sessionData,
}) {
  const [active, setActive]       = useState("dashboard");
  const [switching, setSwitching] = React.useState(false);
  const prevActive                = React.useRef("dashboard");
  // Expose App.goto() globally for vanilla JS page inline handlers
  // e.g. onclick="App.goto('collect')" in PendingPage HTML strings
  React.useEffect(function() {
    window.App = window.App || {};
    window.App.goto = function(page) {
      setSwitching(true);
      setTimeout(() => { setActive(page); setSwitching(false); }, 120);
    };
    return function() { if (window.App) window.App.goto = null; };
  }, []);
  const [open, setOpen] = useState(false);
  const {
    toasts,
    toast,
    remove
  } = useToast();
  const {
    modules,
    branding
  } = useApp();
  const { isModuleEnabled, isFeatureEnabled } = useLicense();
  const [staleKeys, setStaleKeys] = React.useState([]);
  const { api } = useApp();

  // Improvement #1: Real-time polling
  useDataPolling(api, React.useCallback((changed) => {
    // Bust relevant cache keys when server data changes
    changed.forEach(key => {
      const actions = VERSION_TO_CACHE[key] || [];
      if (api && api.bustCache) api.bustCache(actions);
    });
    setStaleKeys(changed);
  }, [api]));

  // Improvement #13: Session refresh before expiry
  useSessionRefresh(api, sessionData);
  // Listen for programmatic navigation (e.g. from report card button)
  useEffect(() => {
    const handler = (e) => { if (e.detail) setActive(e.detail); };
    window.addEventListener('nav', handler);
    return () => window.removeEventListener('nav', handler);
  }, []);
  function renderModule() {
    const m = modules[active];
    if (m) {
      if (!m.enabled) return /*#__PURE__*/React.createElement(LockedModule, { id: active, reason: 'disabled' });
      if (m.premium && branding.plan !== "Premium") return /*#__PURE__*/React.createElement(LockedModule, { id: active, reason: 'plan' });
    }
    // License-level module gate (from Ahmad's activation panel)
    if (!isModuleEnabled(active)) {
      return /*#__PURE__*/React.createElement(LockedModule, { id: active, reason: 'license' });
    }
    switch (active) {

      case "studentpromotion":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700, marginTop:12 } }, "Admin / Principal Only")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Student Promotion' }, React.createElement(StudentPromotionModule, { toast: toast }));
      case "exammarks":
      case "exams":
        if (role === "accountant") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700, marginTop:12 } }, "Access Restricted")
          );
        }
        if (role === "teacher" || role === "admin" || role === "principal") {
          return React.createElement(ErrorBoundary, { moduleName: 'Exam Marks' }, React.createElement(ExamMarksModule, { toast: toast, role: role }));
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Exams & Results' }, React.createElement(ExamModule, { role: role, userId: userId, toast: toast }));
      case "reportcard":
        return React.createElement(ErrorBoundary, { moduleName: 'Report Card' }, React.createElement(ReportCardModule, { role: role, userId: userId, toast: toast }));
      case "teacherleave":
        return React.createElement(ErrorBoundary, { moduleName: 'Leave Management' }, React.createElement(TeacherLeaveModule, { toast: toast, role: role, userId: userId }));
      case "studentdocs":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700, marginTop:12 } }, "Admin / Principal Only")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Student Documents' }, React.createElement(StudentDocumentsModule, { toast: toast, role: role }));

      case "dashboard":
        return /*#__PURE__*/React.createElement(Dashboard, {
          role: role,
          userId: userId
        });
      case "students":
        if (role === "accountant" || role === "teacher") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:48, marginBottom:12 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8 } }, "Student management is only available to Admin and Principal.")
          );
        }
        return /*#__PURE__*/React.createElement(ErrorBoundary, { moduleName: 'Students' }, React.createElement(StudentsModuleEnhanced, {
          toast: toast,
          role: role
        }));
      case "teachers":
        // M-3 fixed: teacher was NOT blocked — could see colleagues' salaries & personal details
        if (role === "accountant" || role === "parent" || role === "student" || role === "teacher") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:48, marginBottom:12 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Teacher management is only available to Admin and Principal.")
          );
        }
        return /*#__PURE__*/React.createElement(ErrorBoundary, { moduleName: 'Teachers' }, React.createElement(TeacherModuleEnhanced, { toast: toast }));
      case "attendance":
        return React.createElement(ErrorBoundary, { moduleName: 'Attendance' }, React.createElement(AttendanceModule, {
          role: role,
          userId: userId,
          toast: toast
        }));
      case "attendance_history":
        return React.createElement(ErrorBoundary, { moduleName: 'Attendance History' }, React.createElement(AttendanceHistoryModule, {
          role: role,
          userId: userId,
          toast: toast
        }));
      case "fees":
        if (role === "accountant" || role === "admin") {
          return /*#__PURE__*/React.createElement(ErrorBoundary, { moduleName: 'Fee Collection' }, React.createElement(FeeCollectionModule, { toast: toast, role: role }));
        }
        // Parent/Student: read-only fee status view
        return React.createElement(ErrorBoundary, { moduleName: 'Fee Status' }, React.createElement(FeeStatusView, { toast: toast, role: role, userId: userId }));

      case "idcard":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:48, marginBottom:12 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Admin / Principal Only")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'ID Cards' }, React.createElement(IDCardModuleEnhanced, { toast: toast, role: role }));
      case "admitcard":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:48, marginBottom:12 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Admin / Principal Only")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Admit Cards' }, React.createElement(AdmitCardModuleEnhanced, { toast: toast }));
      case "timetable":
        if (role === "accountant") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Timetable is not part of the Accountant role.")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Timetable' }, React.createElement(TimetableModule, null));
      case "homework":
        if (role === "accountant") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Homework is not part of the Accountant role.")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Homework' }, React.createElement(HomeworkModule, {
          role: role
        }));
      case "transport":
        if (role === "accountant" || role === "teacher" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Transport management is only available to Admin and Principal.")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Transport' }, React.createElement(TransportModule, null));
      case "analytics":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Analytics is available to Admin, Principal, and Accountant only.")
          );
        }
        return /*#__PURE__*/React.createElement(ErrorBoundary, { moduleName: 'Analytics' }, React.createElement(AnalyticsModule, null));
      case "defaulters":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Pending Fees' }, React.createElement(PendingPage_Wrapper, { toast: toast }));
      case "notifications":
        return React.createElement(ErrorBoundary, { moduleName: 'Notifications' }, React.createElement(NotificationsModule, null));
      case "parentcomm":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Admin / Principal Only")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Parent Communication' }, React.createElement(ParentCommModule, {
          toast: toast
        }));
      case "devconfig":
        return role === "admin"
          ? /*#__PURE__*/React.createElement("div", { style:{ padding:"24px", maxWidth:600 } },
              React.createElement(DevConfig, { toast: toast, onClose: function(){} })
            )
          : /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } }, "Access Denied");
      case "gasguide":
        return role === "admin" ? /*#__PURE__*/React.createElement(GASSetupGuide, {
          toast: toast
        }) : /*#__PURE__*/React.createElement("div", {
          style: {
            padding: 40,
            textAlign: "center"
          }
        }, "Access Denied");

      case "accounts":
        return React.createElement(ErrorBoundary, { moduleName: 'Accounts' }, React.createElement(AccountCenter, { toast: toast, role: role }));
      case "feediscounts":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Fee Discounts is available to Accountant, Principal, and Admin only.")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Fee Discounts' }, React.createElement(FeeDiscountModule, { toast: toast, role: role }));
      case "examconfig":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Admin / Principal Only")
          );
        }
        return /*#__PURE__*/React.createElement(ErrorBoundary, { moduleName: 'Exam Config' }, React.createElement(ExamConfigModule, { toast: toast, role: role }));
      case "classfeeconfig":
        if (role !== "admin" && role !== "principal" && role !== "accountant") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Fee Config' }, React.createElement(ClassFeeConfigModule, { toast: toast }));
      case "accesscontrol":
        return role === "admin" ? /*#__PURE__*/React.createElement(PrincipalPermissionControl, { toast: toast }) : /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } }, "Admin only");

      case "loadbalance":
        if (role !== "admin") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Admin Only"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Portal load balancing is restricted to administrators.")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Load Balance' }, React.createElement(LoadBalancePanel, { toast: toast }));
      case "paymentcorrection":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Access Restricted"),
            React.createElement("p", { style:{ color:"#6b7280", marginTop:8, fontSize:13 } }, "Payment correction is for Accountant, Principal, and Admin only.")
          );
        }
        return /*#__PURE__*/React.createElement(PaymentCorrectionModuleFull, { toast: toast, role: role });

      // ── FEE MANAGEMENT CASES ──
      case "collect":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Accountant / Admin Only")
          );
        }
        // H-9 fixed: was CollectPage_Wrapper (vanilla JS — CollectPage undefined in module scope → crash)
        // Consolidated to the proper React FeeCollectionModule
        return /*#__PURE__*/React.createElement(FeeCollectionModule, { toast: toast, role: role });
      case "pending":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only.")
          );
        }
        return /*#__PURE__*/React.createElement(PendingPage_Wrapper, {
          toast: toast
        });
      case "ledger":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(LedgerPage_Wrapper, null);
      case "receipts":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(ReceiptsPage_Wrapper, null);
      case "daily":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(DailyPage_Wrapper, null);
      case "monthly":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(MonthlyPage_Wrapper, null);
      case "classwise":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(ClasswisePage_Wrapper, null);
      // H-7 fixed: these 7 routes were dead-ends ("Use Analytics" placeholder).
      // Now auto-redirect to the live Analytics module so the user sees real content.
      case "busreport":
      case "acctreport":
      case "daybook":
      case "cashbook":
      case "journal":
      case "trial":
      case "acctledger":
        return /*#__PURE__*/React.createElement(AnalyticsModule, { role: role });
      case "feetypes":
        if (role === "teacher" || role === "parent" || role === "student" || role === "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Admin and Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(FeeTypesPage_Wrapper, null);
      case "classfee":
        if (role === "teacher" || role === "parent" || role === "student") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Finance module — Admin, Principal, Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(ClassFeePage_Wrapper, null);
      case "routes":
        if (role === "teacher" || role === "parent" || role === "student" || role === "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Admin and Accountant only")
          );
        }
        return /*#__PURE__*/React.createElement(RoutesPage_Wrapper, null);
      case "notices":
        return /*#__PURE__*/React.createElement(NoticeModuleEnhanced, { toast: toast, role: role });
      case "principal_dashboard":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalDashboard_Wrapper, { toast: toast });
      case "principal_approvals":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalApprovals_Wrapper, { toast: toast });
      case "principal_defaulters":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalReport_Wrapper, { toast: toast, reportType: "defaulter" });
      // scholarship removed - merged into discount/waiver
      // concession removed - merged into discount/waiver
      case "principal_refunds":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalReport_Wrapper, { toast: toast, reportType: "refund" });
      case "principal_transport_report":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalReport_Wrapper, { toast: toast, reportType: "transport" });
      case "principal_performance":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalPerformance_Wrapper, { toast: toast });
      case "principal_audit":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalAudit_Wrapper, null);
      // H-6 fixed: principal_notices was a duplicate of "notices" — same component, same output.
      // Now redirects so there's only one Notices page.
      case "principal_notices":
        return /*#__PURE__*/React.createElement(NoticeModuleEnhanced, { toast: toast, role: role });
      case "bulkreportcard":
        return React.createElement(ErrorBoundary, { moduleName: "Bulk Report Cards" },
          React.createElement(BulkReportCardModule, { toast: toast }));
      case "parentportal":
        return React.createElement(ErrorBoundary, { moduleName: "Parent Portal" },
          React.createElement(ParentPortalModule, { toast: toast }));
      case "backup":
        return React.createElement('div', { style:{ padding:32 } },
          React.createElement('h2', { style:{ fontWeight:800, fontSize:20, marginBottom:16 } }, '☁️ Backup Management'),
          React.createElement('div', { className:'card', style:{ padding:24, maxWidth:500 } },
            React.createElement('p', { style:{ fontSize:14, color:'#374151', marginBottom:20 } }, 'Create a full backup of all school data to Google Drive. The backup is a copy of the Google Spreadsheet stored in your ERP backup folder.'),
            React.createElement('button', {
              className:'btn btn-primary',
              onClick: async function() {
                const r = await api.call('triggerManualBackup', {}).catch(()=>null);
                if (r?.success) {
                  toast && toast('✅ Backup created: ' + r.data.name, 'success');
                  if (r.data.url) window.open(r.data.url, '_blank');
                } else {
                  toast && toast((r && r.message) || 'Backup failed', 'error');
                }
              }
            }, '☁️ Create Backup Now'),
            React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginTop:12 } }, '⚠️ Backups are stored in your Google Drive — make sure you have sufficient storage.')
          )
        );
      case "auditlog":
        return React.createElement(ErrorBoundary, { moduleName: "Audit Log" },
          React.createElement(AuditLogModule, { toast: toast }));
      case "principal_students":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return React.createElement(ErrorBoundary, { moduleName: 'Principal Students' }, React.createElement(PrincipalStudents_Wrapper, { toast: toast }));
      case "principal_add_student":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalAddStudent_Wrapper, { toast: toast });
      case "principal_certificate":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalCertificate_Wrapper, { toast: toast });
      case "principal_tc":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalTC_Wrapper, { toast: toast });
      case "principal_fee_overview":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(PrincipalFeeOverview_Wrapper, { toast: toast });
      case "principal_finewaiver":
        if (role !== "admin" && role !== "principal") {
          return /*#__PURE__*/React.createElement("div", { style:{ padding:40, textAlign:"center" } },
            React.createElement("div", { style:{ fontSize:40, marginBottom:10 } }, "🚫"),
            React.createElement("h3", { style:{ fontWeight:700 } }, "Principal / Admin Only")
          );
        }
        return /*#__PURE__*/React.createElement(FeeDiscountModule, { toast: toast, role: role });
      default:
        return /*#__PURE__*/React.createElement(Dashboard, {
          role: role,
          userId: userId
        });
    }
  }
  return /*#__PURE__*/React.createElement("div", {
    className: "erp-layout"
  }, /*#__PURE__*/React.createElement(Sidebar, {
    role: role,
    active: active,
    setActive: setActive,
    open: open,
    setOpen: setOpen,
    onLogout: onLogout
  }), /*#__PURE__*/React.createElement("div", {
    className: "erp-main"
  }, /*#__PURE__*/React.createElement(Topbar, {
    role: role,
    userId: userId,
    active: active,
    sessionData: sessionData,
    onExpire: onLogout,
    onMenuClick: () => {
      setOpen(o => {
        const next = !o;
        if (window.innerWidth <= 768) {
          document.body.classList.toggle("sidebar-open", next);
        }
        return next;
      });
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "erp-content"
  }, renderModule())), /*#__PURE__*/React.createElement(Toast, {
    toasts: toasts,
    remove: remove
  }), /*#__PURE__*/React.createElement("div", { className: "mobile-bottom-nav" },
          (function() {
            const navByRole = {
              admin:      [["dashboard","🏠","Home"],["students","👨‍🎓","Students"],["fees","💰","Fees"],["notices","📢","Notices"],["analytics","📊","Reports"]],
              principal:  [["principal_dashboard","🏠","Home"],["principal_students","👨‍🎓","Students"],["attendance","📅","Mark"],["attendance_history","📊","Att.Hist"],["principal_approvals","✅","Approve"],["analytics","📊","Reports"]],
              accountant: [["dashboard","🏠","Home"],["fees","💰","Collect"],["pending","⏳","Dues"],["daily","📅","Daily"],["analytics","📊","Reports"]],
              teacher:    [["dashboard","🏠","Home"],["attendance","📅","Mark"],["attendance_history","📊","Att.Hist"],["exams","📝","Marks"],["homework","📚","HW"],["notices","📢","Notices"]],
              parent:     [["dashboard","🏠","Home"],["attendance_history","📊","Att.Hist"],["fees","💰","Fees"],["exams","📝","Results"],["notifications","🔔","Notices"]],
              student:    [["dashboard","🏠","Home"],["attendance_history","📊","Att.Hist"],["fees","💰","Fees"],["exams","📝","Results"],["homework","📚","HW"]],
            };
            const items = navByRole[role] || navByRole.student;
            return items.map(function(item) {
              return React.createElement("button", {
                key: item[0],
                className: "mobile-nav-btn" + (active === item[0] ? " active" : ""),
                onClick: function() {
                setSwitching(true);
                setTimeout(function() { setActive(item[0]); setSwitching(false); }, 120);
              }
              },
                React.createElement("span", { className: "mnb-icon" }, item[1]),
                React.createElement("span", null, item[2])
              );
            });
          })()
        ));
}
