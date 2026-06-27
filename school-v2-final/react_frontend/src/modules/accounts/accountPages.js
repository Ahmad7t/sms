// modules/accounts/accountPages.js
import {
  renderDayBook, renderCashBook, renderJournal, renderTrial,
  renderAccounts, renderFeeTypes, renderClassFee, renderRoutes, renderNotices
} from '../fees/feeReports.js';

export const DayBookPage    = { async load() { await renderDayBook();       } };
export const CashBookPage   = { async load() { await renderCashBook();      } };
export const JournalPage    = { _accounts:[], async load() { await renderJournal();   } };
export const TrialPage      = { async load() { await renderTrial();         } };
export const AccountsPage   = { _data:[], async load() { await renderAccounts();    } };
export const FeeTypesPage   = { async load() { await renderFeeTypes();      } };
export const ClassFeePage   = { feeTypes:[], async load() { await renderClassFee(this); } };
export const RoutesPage     = { async load() { await renderRoutes();        } };
export const NoticesPage    = { async load() { await renderNotices();       } };
