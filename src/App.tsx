import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Building2,
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  ScrollText,
  CreditCard,
  Landmark,
  ShieldCheck,
  Code2,
  LogOut,
  Menu,
  X,
  RefreshCw,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import type { AppSection, DashboardPayload } from './types/banking.ts';
import { SignInView } from './components/SignInView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { AccountsView } from './components/AccountsView.tsx';
import { TransfersView } from './components/TransfersView.tsx';
import { LedgerView } from './components/LedgerView.tsx';
import { CardsView } from './components/CardsView.tsx';
import { LoansView } from './components/LoansView.tsx';
import { AuditView } from './components/AuditView.tsx';
import { JavaSqlSpecsView } from './components/JavaSqlSpecsView.tsx';

interface NavItem {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts', icon: Wallet },
  { id: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
  { id: 'ledger', label: 'Ledger', icon: ScrollText },
  { id: 'cards', label: 'Corporate Cards', icon: CreditCard },
  { id: 'loans', label: 'Credit Facilities', icon: Landmark },
  { id: 'audit', label: 'Audit Trail', icon: ShieldCheck },
  { id: 'specs', label: 'Java & SQL Specs', icon: Code2 },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [section, setSection] = useState<AppSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3600);
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const res = await authFetch('/api/dashboard');
      const body = await res.json();
      if (!res.ok) {
        setLoadError(body.error || 'Unable to load banking workspace.');
        return;
      }
      setDashboard(body as DashboardPayload);
    } catch {
      setLoadError('Connection issue while retrieving account data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void fetchDashboard();
      } else {
        setDashboard(null);
        setLoadError(null);
      }
    });
    return () => unsub();
  }, [fetchDashboard]);

  const handleNavigate = (next: AppSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  const handleSignOut = async () => {
    await logOut();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-500">Loading Meridian Commercial Banking...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <SignInView />;
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === section)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-200">
          <Building2 className="h-5 w-5 text-[#0F2942] shrink-0" strokeWidth={1.75} />
          <span className="text-sm font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            Meridian Commercial
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="px-2">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {dashboard?.user.displayName || firebaseUser.displayName || 'Treasury Officer'}
            </p>
            <p className="text-xs text-slate-500 truncate mt-0.5">{firebaseUser.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 shadow-xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#0F2942]" />
                <span className="text-sm font-semibold text-slate-900">Meridian</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      active ? 'bg-[#0F2942] text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-2 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, concise primary action on right */}
        <header className="h-16 sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Treasury</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('transfers')}
              className="rounded-lg bg-[#0F2942] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163959] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Transfer
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {toast && (
            <div
              role="status"
              className={`mb-5 rounded-lg border px-4 py-3 text-sm font-medium ${
                toast.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {toast.message}
            </div>
          )}

          {loadError && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-4"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void fetchDashboard()}
                className="text-xs font-semibold underline whitespace-nowrap cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {!dashboard && loadingData ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-28 bg-white border border-slate-200 rounded-xl" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 h-72 bg-white border border-slate-200 rounded-xl" />
                <div className="lg:col-span-5 h-72 bg-white border border-slate-200 rounded-xl" />
              </div>
            </div>
          ) : dashboard ? (
            <>
              {section === 'overview' && (
                <OverviewView data={dashboard} onNavigate={handleNavigate} />
              )}
              {section === 'accounts' && (
                <AccountsView
                  accounts={dashboard.accounts}
                  onRefresh={fetchDashboard}
                  onNotify={notify}
                />
              )}
              {section === 'transfers' && (
                <TransfersView
                  accounts={dashboard.accounts}
                  beneficiaries={dashboard.beneficiaries}
                  onRefresh={fetchDashboard}
                  onNotify={notify}
                />
              )}
              {section === 'ledger' && (
                <LedgerView
                  accounts={dashboard.accounts}
                  transactions={dashboard.transactions}
                  onNotify={notify}
                />
              )}
              {section === 'cards' && (
                <CardsView
                  accounts={dashboard.accounts}
                  cards={dashboard.cards}
                  onRefresh={fetchDashboard}
                  onNotify={notify}
                />
              )}
              {section === 'loans' && (
                <LoansView
                  accounts={dashboard.accounts}
                  loans={dashboard.loans}
                  onRefresh={fetchDashboard}
                  onNotify={notify}
                />
              )}
              {section === 'audit' && <AuditView logs={dashboard.auditLogs} />}
              {section === 'specs' && <JavaSqlSpecsView />}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
