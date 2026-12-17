import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  ClipboardList,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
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
import { GalleryPage } from './pages/GalleryPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { QuotationsPage } from './pages/QuotationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { WarrantiesPage } from './pages/WarrantiesPage';
import { WorksPage } from './pages/WorksPage';
import type { CompanySettings, Invoice, NavTab, WorkOrder } from './types';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'quotations', label: 'Quotations / Estimates', icon: ClipboardList },
  { id: 'invoices', label: 'Invoices & Billing', icon: FileText },
  { id: 'works', label: 'New Works / Orders', icon: Briefcase },
  { id: 'balances', label: 'Balance & Pendings', icon: Wallet },
  { id: 'expenses', label: 'Expenses & P&L', icon: Receipt },
  { id: 'warranties', label: 'Warranties & Systems', icon: ShieldCheck },
  { id: 'gallery', label: 'Site Gallery', icon: ImageIcon },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'catalog', label: 'CCTV Catalog', icon: Package },
  { id: 'settings', label: 'Logo, QR & Settings', icon: Building2 },
];

export function App() {
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settings, setSettings] = useState<CompanySettings | null>(null);

  // Cross-module navigation triggers
  const [openInvoiceId, setOpenInvoiceId] = useState<number | null>(null);
  const [workForInvoice, setWorkForInvoice] = useState<WorkOrder | null>(null);
  const [startNewInvoice, setStartNewInvoice] = useState(false);
  const [startNewWork, setStartNewWork] = useState(false);
  const [expenseWorkId, setExpenseWorkId] = useState<number | null>(null);
  const [startNewExpense, setStartNewExpense] = useState(false);
  const [galleryPrefill, setGalleryPrefill] = useState<{
    customer_id?: number;
    work_id?: number;
    invoice_id?: number;
  } | null>(null);
  const [startGalleryUpload, setStartGalleryUpload] = useState(false);

  useEffect(() => {
    api.getSettings().then(setSettings);
  }, []);

  if (!settings) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Loading Shadow Solutions System...
      </div>
    );
  }

  const navigate = (nextTab: NavTab) => {
    setTab(nextTab);
    setMobileMenuOpen(false);
  };

  const handleOpenInvoice = (id: number) => {
    setOpenInvoiceId(id);
    navigate('invoices');
  };

  const handleQuickAction = (action: 'new-invoice' | 'new-work' | 'new-expense' | 'upload-media') => {
    if (action === 'new-invoice') {
      setStartNewInvoice(true);
      navigate('invoices');
    } else if (action === 'new-work') {
      setStartNewWork(true);
      navigate('works');
    } else if (action === 'new-expense') {
      setStartNewExpense(true);
      navigate('expenses');
    } else if (action === 'upload-media') {
      setStartGalleryUpload(true);
      navigate('gallery');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 border-r border-slate-800">
        <div className="p-4 border-b border-slate-800 flex items-center gap-3">
          {settings.logo_path ? (
            <img
              src={settings.logo_path}
              alt={settings.company_name}
              className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 shrink-0"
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

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-bold shadow-lg shadow-cyan-500/10'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 text-[11px] text-slate-500">
          <div>{settings.phone}</div>
          <div className="truncate">{settings.email}</div>
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="no-print lg:hidden fixed top-0 inset-x-0 z-30 bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {settings.logo_path ? (
            <img src={settings.logo_path} alt={settings.company_name} className="w-8 h-8 rounded-lg object-contain bg-white p-0.5" />
          ) : (
            <ShieldCheck className="w-6 h-6 text-cyan-400" />
          )}
          <span className="font-bold text-white text-sm">{settings.company_name}</span>
        </div>
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-20 bg-slate-950/90 pt-16 p-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium ${
                  active ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-200 bg-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pt-16 lg:pt-0 print:pl-0 print:pt-0 min-w-0">
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto print:p-0 print:max-w-none">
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
              onUploadMediaForInvoice={(inv: Invoice) => {
                setGalleryPrefill({
                  customer_id: inv.customer_id,
                  work_id: inv.work_id || undefined,
                  invoice_id: inv.id,
                });
                navigate('gallery');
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
              onUploadMediaForWork={(w) => {
                setGalleryPrefill({ customer_id: w.customer_id, work_id: w.id });
                navigate('gallery');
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

          {tab === 'gallery' && (
            <GalleryPage
              initialPrefill={galleryPrefill}
              startUpload={startGalleryUpload}
              onConsumeTriggers={() => {
                setGalleryPrefill(null);
                setStartGalleryUpload(false);
              }}
            />
          )}

          {tab === 'customers' && <CustomersPage settings={settings} onOpenInvoice={handleOpenInvoice} />}

          {tab === 'catalog' && <CatalogPage settings={settings} />}

          {tab === 'settings' && <SettingsPage settings={settings} onUpdated={setSettings} />}
        </div>
      </main>
    </div>
  );
}

export default App;
