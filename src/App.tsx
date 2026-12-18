import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LayoutGrid,
  Package,
  Receipt,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api } from './api';
import { BalancesPage } from './pages/BalancesPage';
import { CatalogPage } from './pages/CatalogPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { QuotationsPage } from './pages/QuotationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { WarrantiesPage } from './pages/WarrantiesPage';
import { WorksPage } from './pages/WorksPage';
import type { CompanySettings, NavTab, WorkOrder } from './types';

interface NavItem {
  id: NavTab;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
}

const NAV_GROUPS: { group: string; items: NavItem[] }[] = [
  {
    group: 'Overview',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        shortLabel: 'Home',
        description: 'Revenue, pending dues & activity',
        icon: LayoutDashboard,
        accent: 'text-cyan-400',
      },
    ],
  },
  {
    group: 'Billing & Field Works',
    items: [
      {
        id: 'quotations',
        label: 'Quotations / Estimates',
        shortLabel: 'Quotes',
        description: 'Estimates & 1-click convert',
        icon: ClipboardList,
        accent: 'text-indigo-400',
      },
      {
        id: 'invoices',
        label: 'Invoices & Billing',
        shortLabel: 'Invoices',
        description: 'Generate, print PDF & payments',
        icon: FileText,
        accent: 'text-cyan-400',
      },
      {
        id: 'works',
        label: 'New Works / Orders',
        shortLabel: 'Works',
        description: 'Sites, dates & technician jobs',
        icon: Briefcase,
        accent: 'text-sky-400',
      },
    ],
  },
  {
    group: 'Finance & Warranties',
    items: [
      {
        id: 'balances',
        label: 'Balance & Pendings',
        shortLabel: 'Balances',
        description: 'Customer dues & labour payouts',
        icon: Wallet,
        accent: 'text-rose-400',
      },
      {
        id: 'expenses',
        label: 'Monthly P&L & Expenses',
        shortLabel: 'Expenses',
        description: 'Monthly profit, items & travel',
        icon: Receipt,
        accent: 'text-amber-400',
      },
      {
        id: 'warranties',
        label: 'Warranties & Systems',
        shortLabel: 'Warranty',
        description: 'Serial numbers & coverage',
        icon: ShieldCheck,
        accent: 'text-emerald-400',
      },
    ],
  },
  {
    group: 'Directory & Setup',
    items: [
      {
        id: 'customers',
        label: 'Customers',
        shortLabel: 'Clients',
        description: 'Client profiles & site history',
        icon: Users,
        accent: 'text-sky-400',
      },
      {
        id: 'catalog',
        label: 'CCTV Catalog',
        shortLabel: 'Catalog',
        description: 'Cameras, cables, DVR & labour',
        icon: Package,
        accent: 'text-violet-400',
      },
      {
        id: 'settings',
        label: 'Logo, QR & Settings',
        shortLabel: 'Settings',
        description: 'Company branding & UPI QR',
        icon: Building2,
        accent: 'text-slate-300',
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const MOBILE_PRIMARY_TABS: NavTab[] = ['dashboard', 'quotations', 'invoices', 'works'];

export function App() {
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cross-module navigation triggers
  const [openInvoiceId, setOpenInvoiceId] = useState<number | null>(null);
  const [workForInvoice, setWorkForInvoice] = useState<WorkOrder | null>(null);
  const [startNewInvoice, setStartNewInvoice] = useState(false);
  const [startNewQuotation, setStartNewQuotation] = useState(false);
  const [startNewWork, setStartNewWork] = useState(false);
  const [expenseWorkId, setExpenseWorkId] = useState<number | null>(null);
  const [startNewExpense, setStartNewExpense] = useState(false);

  const loadInitialSettings = () => {
    setLoadError(null);
    api
      .getSettings()
      .then(setSettings)
      .catch((err: any) => setLoadError(err?.message || 'Failed to connect to server'));
  };

  useEffect(() => {
    loadInitialSettings();
  }, []);

  if (!settings) {
    return (
      <div className="min-h-dvh bg-slate-950 flex flex-col items-center justify-center gap-3 p-4 text-center">
        {loadError ? (
          <div className="max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-5 space-y-3">
            <div className="text-sm font-bold text-rose-400">Unable to load Shadow Solutions</div>
            <div className="text-xs text-slate-300">{loadError}</div>
            <button
              onClick={loadInitialSettings}
              className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-slate-400 text-sm">
            <ShieldCheck className="w-5 h-5 text-cyan-400 animate-pulse" />
            <span>Loading Shadow Solutions System...</span>
          </div>
        )}
      </div>
    );
  }

  const navigate = (nextTab: NavTab) => {
    setTab(nextTab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenInvoice = (id: number) => {
    setOpenInvoiceId(id);
    navigate('invoices');
  };

  const handleQuickAction = (
    action: 'new-invoice' | 'new-quotation' | 'new-work' | 'new-expense'
  ) => {
    if (action === 'new-invoice') {
      setStartNewInvoice(true);
      navigate('invoices');
    } else if (action === 'new-quotation') {
      setStartNewQuotation(true);
      navigate('quotations');
    } else if (action === 'new-work') {
      setStartNewWork(true);
      navigate('works');
    } else if (action === 'new-expense') {
      setStartNewExpense(true);
      navigate('expenses');
    }
  };

  const currentNavItem = ALL_NAV_ITEMS.find((i) => i.id === tab);

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900/95 border-r border-slate-800/90">
        <div className="p-4 border-b border-slate-800 flex items-center gap-3">
          {settings.logo_path ? (
            <img
              src={settings.logo_path}
              alt={settings.company_name}
              className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 shrink-0 border border-slate-700"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-extrabold text-white text-sm truncate">{settings.company_name}</div>
            <div className="text-[11px] text-slate-400 truncate">{settings.tagline}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.group} className="space-y-1">
              <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                      active
                        ? 'bg-cyan-500 text-slate-950 font-bold shadow-lg shadow-cyan-500/15'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-slate-950' : item.accent}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {(settings.phone || settings.email) && (
          <div className="p-3.5 border-t border-slate-800 text-[11px] text-slate-400 space-y-0.5 bg-slate-950/40">
            {settings.phone && <div className="truncate font-medium text-slate-300">{settings.phone}</div>}
            {settings.email && <div className="truncate text-slate-500">{settings.email}</div>}
          </div>
        )}
      </aside>

      {/* Mobile Sticky Top Bar */}
      <header className="no-print lg:hidden fixed top-0 inset-x-0 z-30 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 pt-[env(safe-area-inset-top)]">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {settings.logo_path ? (
              <img
                src={settings.logo_path}
                alt={settings.company_name}
                className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-white text-sm truncate leading-tight">
                {currentNavItem?.label || settings.company_name}
              </div>
              <div className="text-[10px] text-slate-400 truncate leading-tight">
                {settings.company_name}
              </div>
            </div>
          </div>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Open all modules"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-200 text-xs font-semibold border border-slate-700 shrink-0 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4 text-cyan-400" />}
            <span>{mobileMenuOpen ? 'Close' : 'Modules'}</span>
          </button>
        </div>
      </header>

      {/* Mobile Full Modules Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-40 bg-slate-950/90 backdrop-blur-md flex flex-col pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(4.5rem+env(safe-area-inset-bottom))] overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="p-4 space-y-5 max-w-lg mx-auto w-full">
            {NAV_GROUPS.map((grp) => (
              <div key={grp.group} className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  {grp.group}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigate(item.id)}
                        className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-lg'
                            : 'bg-slate-900/90 text-slate-200 border-slate-800 active:bg-slate-800'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            active ? 'bg-slate-950/15' : 'bg-slate-950 border border-slate-800'
                          }`}
                        >
                          <Icon className={`w-5 h-5 ${active ? 'text-slate-950' : item.accent}`} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{item.label}</div>
                          <div
                            className={`text-[11px] truncate ${
                              active ? 'text-slate-900/80' : 'text-slate-400'
                            }`}
                          >
                            {item.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-68 pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pt-0 lg:pb-0 print:pl-0 print:pt-0 print:pb-0 min-w-0">
        <div className="p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto print:p-0 print:max-w-none">
          {tab === 'dashboard' && (
            <DashboardPage
              settings={settings}
              onNavigate={navigate}
              onQuickAction={handleQuickAction}
              onOpenInvoice={handleOpenInvoice}
            />
          )}

          {tab === 'quotations' && (
            <QuotationsPage
              settings={settings}
              startNewQuotation={startNewQuotation}
              onConsumeTriggers={() => setStartNewQuotation(false)}
              onOpenInvoice={handleOpenInvoice}
              onNavigateWorks={() => navigate('works')}
            />
          )}

          {tab === 'invoices' && (
            <InvoicesPage
              settings={settings}
              initialOpenInvoiceId={openInvoiceId}
              initialWorkForInvoice={workForInvoice}
              startNewInvoice={startNewInvoice}
              onConsumeTriggers={() => {
                setOpenInvoiceId(null);
                setWorkForInvoice(null);
                setStartNewInvoice(false);
              }}
            />
          )}

          {tab === 'works' && (
            <WorksPage
              settings={settings}
              startNewWork={startNewWork}
              onConsumeTrigger={() => setStartNewWork(false)}
              onCreateInvoiceFromWork={(w) => {
                setWorkForInvoice(w);
                navigate('invoices');
              }}
              onOpenInvoice={handleOpenInvoice}
              onAddExpenseForWork={(w) => {
                setExpenseWorkId(w.id);
                navigate('expenses');
              }}
            />
          )}

          {tab === 'balances' && <BalancesPage settings={settings} onOpenInvoice={handleOpenInvoice} />}

          {tab === 'expenses' && (
            <ExpensesPage
              settings={settings}
              initialWorkId={expenseWorkId}
              startNewExpense={startNewExpense}
              onConsumeTriggers={() => {
                setExpenseWorkId(null);
                setStartNewExpense(false);
              }}
            />
          )}

          {tab === 'warranties' && <WarrantiesPage onOpenInvoice={handleOpenInvoice} />}

          {tab === 'customers' && <CustomersPage settings={settings} onOpenInvoice={handleOpenInvoice} />}

          {tab === 'catalog' && <CatalogPage settings={settings} />}

          {tab === 'settings' && <SettingsPage settings={settings} onUpdated={setSettings} />}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16">
          {MOBILE_PRIMARY_TABS.map((id) => {
            const item = ALL_NAV_ITEMS.find((x) => x.id === id)!;
            const Icon = item.icon;
            const active = tab === id && !mobileMenuOpen;
            return (
              <button
                key={id}
                onClick={() => navigate(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition cursor-pointer ${
                  active ? 'text-cyan-400 font-bold' : 'text-slate-400 active:text-white'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-cyan-400' : ''}`} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition cursor-pointer ${
              mobileMenuOpen || !MOBILE_PRIMARY_TABS.includes(tab)
                ? 'text-cyan-400 font-bold'
                : 'text-slate-400 active:text-white'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
