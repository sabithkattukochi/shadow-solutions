import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Briefcase,
  Camera,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Database,
  FileText,
  HardHat,
  Plus,
  Receipt,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from '../api';
import type { CompanySettings, DashboardData, NavTab } from '../types';
import { formatMoney, statusBadgeClass } from '../utils';

interface DashboardPageProps {
  settings: CompanySettings;
  onNavigate: (tab: NavTab) => void;
  onQuickAction: (action: 'new-invoice' | 'new-quotation' | 'new-work' | 'new-expense') => void;
  onOpenInvoice: (id: number) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  settings,
  onNavigate,
  onQuickAction,
  onOpenInvoice,
}) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const sym = settings.currency_symbol || '₹';

  useEffect(() => {
    api
      .getDashboard()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-slate-900 border border-slate-800" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Quick Actions Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/40 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-white flex items-center gap-2.5">
              <Camera className="w-6 h-6 text-cyan-400 shrink-0" />
              <span>{settings.company_name} Operations Hub</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Connected CCTV invoicing, quotations, work orders, warranties, pending balances, and monthly P&amp;L.
            </p>
          </div>
          {data.storageInfo && (
            <div className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-full border bg-slate-950/70 border-slate-700 text-slate-300 self-start sm:self-center shrink-0">
              <Database className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                {data.storageInfo.database === 'cloud-postgres'
                  ? 'Cloud Postgres'
                  : data.storageInfo.persistent
                  ? 'Local SQLite'
                  : 'Temporary /tmp'}
              </span>
              {data.storageInfo.media === 'vercel-blob' && (
                <span className="text-emerald-400">• Blob</span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            onClick={() => onQuickAction('new-invoice')}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm transition cursor-pointer shadow-lg shadow-cyan-500/10"
          >
            <span className="w-8 h-8 rounded-lg bg-slate-950/15 flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4" />
            </span>
            <span className="text-left leading-tight">New Invoice</span>
          </button>
          <button
            onClick={() => onQuickAction('new-quotation')}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-[0.99] text-white font-semibold text-xs sm:text-sm border border-slate-700 transition cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </span>
            <span className="text-left leading-tight">New Quotation</span>
          </button>
          <button
            onClick={() => onQuickAction('new-work')}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-[0.99] text-white font-semibold text-xs sm:text-sm border border-slate-700 transition cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </span>
            <span className="text-left leading-tight">New Work Order</span>
          </button>
          <button
            onClick={() => onQuickAction('new-expense')}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-[0.99] text-white font-semibold text-xs sm:text-sm border border-slate-700 transition cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </span>
            <span className="text-left leading-tight">Add Expense</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate('invoices')}
          className="bg-slate-900 border border-slate-800 hover:border-cyan-500/40 rounded-2xl p-5 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Total Billed ({data.invoiceStats.total_invoices} Invoices)</span>
            <FileText className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">
            {formatMoney(data.invoiceStats.total_revenue, sym)}
          </div>
          <div className="text-xs text-emerald-400 mt-1">
            Collected: {formatMoney(data.invoiceStats.total_collected, sym)}
          </div>
        </div>

        <div
          onClick={() => onNavigate('balances')}
          className="bg-slate-900 border border-slate-800 hover:border-rose-500/40 rounded-2xl p-5 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Customer Pending Balance</span>
            <CreditCard className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-2">
            {formatMoney(data.invoiceStats.customer_pending, sym)}
          </div>
          <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
            Labour Pending: {formatMoney(data.labourStats.labour_pending, sym)}
          </div>
        </div>

        <div
          onClick={() => onNavigate('expenses')}
          className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Expenses vs Net Profit</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-2">
            {formatMoney(data.netProfit, sym)}
          </div>
          <div className="text-xs text-amber-300 mt-1">
            Total Expenses: {formatMoney(data.expenseStats.total_expenses, sym)}
          </div>
        </div>

        <div
          onClick={() => onNavigate('works')}
          className="bg-slate-900 border border-slate-800 hover:border-sky-500/40 rounded-2xl p-5 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Works &amp; Installations</span>
            <Briefcase className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">
            {data.workStats.active_works || 0} Active
          </div>
          <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
            <span className="text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> {data.workStats.completed_works || 0} Completed
            </span>
            <span>• {data.customerCount} Clients</span>
          </div>
        </div>
      </div>

      {/* Main 2-column Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Invoices */}
        <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" /> Recent Invoices
            </h2>
            <button
              onClick={() => onNavigate('invoices')}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-2.5">
            {data.recentInvoices.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No invoices generated yet.</p>
            ) : (
              data.recentInvoices.map((inv) => (
                <div
                  key={inv.id}
                  onClick={() => onOpenInvoice(inv.id)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-cyan-500/40 transition cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-sm">{inv.invoice_number}</span>
                      <span className={`text-[11px] px-2 py-0.5 rounded-full border ${statusBadgeClass(inv.payment_status)}`}>
                        {inv.payment_status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {inv.customer_name} {inv.site_location ? `• ${inv.site_location}` : ''}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="font-bold text-white text-sm">{formatMoney(inv.grand_total, sym)}</div>
                    {inv.balance_due > 0 ? (
                      <div className="text-xs text-rose-400">Due: {formatMoney(inv.balance_due, sym)}</div>
                    ) : (
                      <div className="text-xs text-emerald-400">{inv.invoice_date}</div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Expense Breakdown & Labour Summary */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-amber-400" /> Expense Breakdown
              </h2>
              <button
                onClick={() => onNavigate('expenses')}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
              >
                Manage <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-3">
              {data.expensesByCategory.length === 0 ? (
                <p className="text-sm text-slate-500">No expenses logged yet.</p>
              ) : (
                data.expensesByCategory.map((cat) => {
                  const pct =
                    data.expenseStats.total_expenses > 0
                      ? Math.round((cat.total / data.expenseStats.total_expenses) * 100)
                      : 0;
                  return (
                    <div key={cat.category}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300 font-medium">{cat.category}</span>
                        <span className="text-white font-semibold">
                          {formatMoney(cat.total, sym)} <span className="text-slate-500">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-cyan-500 rounded-full"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-white flex items-center gap-2">
                <HardHat className="w-4 h-4 text-sky-400" /> Quick System Links
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <button
                onClick={() => onNavigate('balances')}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-amber-500/40 text-left transition cursor-pointer"
              >
                <div className="text-slate-400">Labour Pending</div>
                <div className="text-base font-bold text-amber-300 mt-0.5">
                  {formatMoney(data.labourStats.labour_pending, sym)}
                </div>
              </button>
              <button
                onClick={() => onNavigate('quotations')}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-emerald-500/40 text-left transition cursor-pointer"
              >
                <div className="text-slate-400">Quotations</div>
                <div className="text-sm font-semibold text-emerald-300 mt-0.5">
                  Create Estimate
                </div>
              </button>
              <button
                onClick={() => onNavigate('warranties')}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/40 text-left transition cursor-pointer"
              >
                <div className="text-slate-400">Warranties</div>
                <div className="text-sm font-semibold text-white mt-0.5">Installed Systems</div>
              </button>
              <button
                onClick={() => onNavigate('customers')}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-sky-500/40 text-left transition cursor-pointer"
              >
                <div className="text-slate-400 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> Customers
                </div>
                <div className="text-base font-bold text-white mt-0.5">{data.customerCount}</div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Profit & Expense Snapshot */}
      {data.monthlySummary && data.monthlySummary.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" /> Monthly Profit &amp; Expense Summary
            </h2>
            <button
              onClick={() => onNavigate('expenses')}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              Full Monthly Tracker <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.monthlySummary.slice(0, 4).map((m) => (
              <div
                key={m.month}
                onClick={() => onNavigate('expenses')}
                className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/40 cursor-pointer transition"
              >
                <div className="text-xs font-bold text-white">{m.month}</div>
                <div className="flex justify-between text-xs mt-2">
                  <span className="text-slate-400">Revenue</span>
                  <span className="text-cyan-400 font-semibold">{formatMoney(m.invoiced_total, sym)}</span>
                </div>
                <div className="flex justify-between text-xs mt-0.5">
                  <span className="text-slate-400">Expenses</span>
                  <span className="text-amber-300 font-semibold">{formatMoney(m.expense_total, sym)}</span>
                </div>
                <div className="flex justify-between text-xs mt-1.5 pt-1.5 border-t border-slate-800 font-bold">
                  <span className="text-slate-300">Net Profit</span>
                  <span className={m.net_profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {m.net_profit >= 0 ? '+' : ''}
                    {formatMoney(m.net_profit, sym)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active & Recent Works */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-white flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-sky-400" /> Active &amp; Recent Work Orders
          </h2>
          <button
            onClick={() => onNavigate('works')}
            className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
          >
            All Works <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.activeWorks.map((w) => (
            <div
              key={w.id}
              onClick={() => onNavigate('works')}
              className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-sky-500/40 transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-400">{w.work_number}</span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full border ${statusBadgeClass(w.status)}`}>
                  {w.status}
                </span>
              </div>
              <h3 className="font-semibold text-white text-sm mt-1.5 line-clamp-1">{w.title}</h3>
              <p className="text-xs text-slate-400 mt-1 line-clamp-1">{w.customer_name} • {w.site_location}</p>
              <div className="flex justify-between items-center text-[11px] text-slate-500 mt-3 pt-2 border-t border-slate-800">
                <span>Order: {w.order_date}</span>
                <span>Est: {formatMoney(w.estimated_amount, sym)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
