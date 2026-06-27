// modules/wrappers.js
import React, { useEffect } from 'react';

import { useApp } from '../context/AppContext.jsx';
import { _globalToast, setGlobalToast, _apiProxy } from '../utils/globals.js';
import { printReceipt, printCombinedReceipt } from '../utils/printUtils.js';

// Expose receipt printers globally so vanilla JS inline HTML handlers can call them
// e.g. onclick="printCombinedReceipt({...}, api)" inside CollectPage HTML strings
if (typeof window !== 'undefined') {
  window.printReceipt = printReceipt;
  window.printCombinedReceipt = printCombinedReceipt;
}

// ── Fee page objects ──────────────────────────────────────────────
import {
  CollectPage, PendingPage, LedgerPage, ReceiptsPage,
  DailyPage, MonthlyPage, ClasswisePage, BusReportPage, AcctReportPage,
} from './fees/feePages.js';

// ── Account + config page objects ────────────────────────────────
import {
  DayBookPage, CashBookPage, JournalPage, TrialPage,
  AccountsPage, FeeTypesPage, ClassFeePage, RoutesPage, NoticesPage,
} from './accounts/accountPages.js';

// ── Principal page objects ────────────────────────────────────────
import { PrincipalDashboardPage }   from './principal/PrincipalDashboardPage.jsx';
import { PrincipalApprovalsPage }   from './principal/PrincipalApprovalsPage.jsx';
import { PrincipalReportPage }      from './principal/PrincipalReportPage.jsx';
import { PrincipalPerformancePage } from './principal/PrincipalPerformancePage.jsx';
import { PrincipalAuditPage }       from './principal/PrincipalAuditPage.jsx';
import { PrincipalStudentsPage }    from './principal/PrincipalStudentsPage.jsx';
import { PrincipalAddStudentPage }  from './principal/PrincipalAddStudentPage.jsx';
import { PrincipalCertificatePage } from './principal/PrincipalCertificatePage.jsx';
import { PrincipalTCPage }          from './principal/PrincipalTCPage.jsx';
import { PrincipalFeeOverviewPage } from './principal/PrincipalFeeOverviewPage.jsx';

// ── Generic wrapper factory ───────────────────────────────────────
// Sets gasUrl + toast, exposes page object as window global (needed for
// inline HTML onclick/oninput handlers in vanilla JS pages), then calls Page.load()
function makePageWrapper(Page, key, globalName) {
  return function PageWrapper({ toast: t, reportType }) {
    const { branding } = useApp();
    _apiProxy.gasUrl    = branding?.gasUrl    || '';
    _apiProxy.apiSecret = branding?.apiSecret || '';
    if (t) setGlobalToast(t);
    useEffect(() => {
      // CRITICAL: expose as window global so inline HTML handlers work
      // e.g. oninput="CollectPage.search(this.value)" needs window.CollectPage
      if (globalName && Page) window[globalName] = Page;
      if (Page && typeof Page.load === 'function') {
        Page.load(reportType);
      }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, reportType, branding?.gasUrl, branding?.apiSecret]);
    return React.createElement('div', { id: 'pageContent', style: { minHeight: '100%', padding: '0' } });
  };
}

// ── Fee wrappers ──────────────────────────────────────────────────
export const CollectPage_Wrapper     = makePageWrapper(CollectPage,     'collect',    'CollectPage');
export const PendingPage_Wrapper     = makePageWrapper(PendingPage,     'pending',    'PendingPage');
export const LedgerPage_Wrapper      = makePageWrapper(LedgerPage,      'ledger',     'LedgerPage');
export const ReceiptsPage_Wrapper    = makePageWrapper(ReceiptsPage,    'receipts',   'ReceiptsPage');
export const DailyPage_Wrapper       = makePageWrapper(DailyPage,       'daily',      'DailyPage');
export const MonthlyPage_Wrapper     = makePageWrapper(MonthlyPage,     'monthly',    'MonthlyPage');
export const ClasswisePage_Wrapper   = makePageWrapper(ClasswisePage,   'classwise',  'ClasswisePage');
export const BusReportPage_Wrapper   = makePageWrapper(BusReportPage,   'busreport',  'BusReportPage');
export const AcctReportPage_Wrapper  = makePageWrapper(AcctReportPage,  'acctreport', 'AcctReportPage');

// ── Account / config wrappers ─────────────────────────────────────
export const DayBookPage_Wrapper     = makePageWrapper(DayBookPage,     'daybook',    'DayBookPage');
export const CashBookPage_Wrapper    = makePageWrapper(CashBookPage,    'cashbook',   'CashBookPage');
export const JournalPage_Wrapper     = makePageWrapper(JournalPage,     'journal',    'JournalPage');
export const TrialPage_Wrapper       = makePageWrapper(TrialPage,       'trial',      'TrialPage');
export const AccountsPage_Wrapper    = makePageWrapper(AccountsPage,    'accounts',   'AccountsPage');
export const FeeTypesPage_Wrapper    = makePageWrapper(FeeTypesPage,    'feetypes',   'FeeTypesPage');
export const ClassFeePage_Wrapper    = makePageWrapper(ClassFeePage,    'classfee',   'ClassFeePage');
export const RoutesPage_Wrapper      = makePageWrapper(RoutesPage,      'routes',     'RoutesPage');
export const NoticesPage_Wrapper     = makePageWrapper(NoticesPage,     'notices',    'NoticesPage');

// ── Principal wrappers ────────────────────────────────────────────
export const PrincipalDashboard_Wrapper    = makePageWrapper(PrincipalDashboardPage,   'p_dash',  'PrincipalDashboardPage');
export const PrincipalApprovals_Wrapper    = makePageWrapper(PrincipalApprovalsPage,   'p_appr',  'PrincipalApprovalsPage');
export const PrincipalReport_Wrapper       = makePageWrapper(PrincipalReportPage,      'p_rpt',   'PrincipalReportPage');
export const PrincipalPerformance_Wrapper  = makePageWrapper(PrincipalPerformancePage, 'p_perf',  'PrincipalPerformancePage');
export const PrincipalAudit_Wrapper        = makePageWrapper(PrincipalAuditPage,       'p_audit', 'PrincipalAuditPage');
export const PrincipalStudents_Wrapper     = makePageWrapper(PrincipalStudentsPage,    'p_stud',  'PrincipalStudentsPage');
export const PrincipalAddStudent_Wrapper   = makePageWrapper(PrincipalAddStudentPage,  'p_add',   'PrincipalAddStudentPage');
export const PrincipalCertificate_Wrapper  = makePageWrapper(PrincipalCertificatePage,'p_cert',  'PrincipalCertificatePage');
export const PrincipalTC_Wrapper           = makePageWrapper(PrincipalTCPage,          'p_tc',    'PrincipalTCPage');
export const PrincipalFeeOverview_Wrapper  = makePageWrapper(PrincipalFeeOverviewPage,'p_fee',   'PrincipalFeeOverviewPage');
