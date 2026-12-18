import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, Edit2, Plus, Receipt, Search, Trash2, TrendingUp } from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import {
  EXPENSE_CATEGORIES,
  type CompanySettings,
  type Expense,
  type Invoice,
  type MonthlySummaryRow,
  type WorkOrder,
} from '../types';
import { formatMoney, todayISO } from '../utils';

interface ExpensesPageProps {
  settings: CompanySettings;
  initialWorkId?: number | null;
  startNewExpense?: boolean;
  onConsumeTriggers?: () => void;
}

const emptyExpense = (): Partial<Expense> => ({
  work_id: null,
  invoice_id: null,
  category: 'Used / Installed Items',
  title: '',
  amount: 0,
  expense_date: todayISO(),
  paid_to: '',
  payment_method: 'Cash',
  notes: '',
});

export const ExpensesPage: React.FC<ExpensesPageProps> = ({
  settings,
  initialWorkId,
  startNewExpense,
  onConsumeTriggers,
}) => {
  const sym = settings.currency_symbol || '₹';
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [jobProfitability, setJobProfitability] = useState<any[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummaryRow[]>([]);
  const [works, setWorks] = useState<WorkOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [monthFilter, setMonthFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Expense>>(emptyExpense());

  const load = async () => {
    const [expData, w, inv] = await Promise.all([api.getExpenses(), api.getWorks(), api.getInvoices()]);
    setExpenses(expData.expenses);
    setJobProfitability(expData.jobProfitability);
    setMonthlySummary(expData.monthlySummary || []);
    setWorks(w);
    setInvoices(inv);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (initialWorkId) {
      setEditing({ ...emptyExpense(), work_id: initialWorkId });
      setModalOpen(true);
      onConsumeTriggers?.();
    } else if (startNewExpense) {
      setEditing(emptyExpense());
      setModalOpen(true);
      onConsumeTriggers?.();
    }
  }, [initialWorkId, startNewExpense]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>(monthlySummary.map((m) => m.month));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [monthlySummary]);

  const monthFilteredExpenses = useMemo(() => {
    if (monthFilter === 'All') return expenses;
    return expenses.filter((e) => (e.expense_date || '').startsWith(monthFilter));
  }, [expenses, monthFilter]);

  const totalExpenses = useMemo(
    () => monthFilteredExpenses.reduce((s, e) => s + (e.amount || 0), 0),
    [monthFilteredExpenses]
  );

  const selectedMonthStats = useMemo(() => {
    if (monthFilter === 'All') {
      return monthlySummary.reduce(
        (acc, m) => ({
          invoiced_total: acc.invoiced_total + m.invoiced_total,
          collected_total: acc.collected_total + m.collected_total,
          expense_total: acc.expense_total + m.expense_total,
          net_profit: acc.net_profit + m.net_profit,
        }),
        { invoiced_total: 0, collected_total: 0, expense_total: 0, net_profit: 0 }
      );
    }
    return (
      monthlySummary.find((m) => m.month === monthFilter) || {
        invoiced_total: 0,
        collected_total: 0,
        expense_total: 0,
        net_profit: 0,
      }
    );
  }, [monthlySummary, monthFilter]);

  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ex of monthFilteredExpenses) {
      map[ex.category] = (map[ex.category] || 0) + (ex.amount || 0);
    }
    return map;
  }, [monthFilteredExpenses]);

  const filtered = useMemo(() => {
    return monthFilteredExpenses.filter((e) => {
      const matchCat = catFilter === 'All' || e.category === catFilter;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        e.title.toLowerCase().includes(q) ||
        (e.paid_to || '').toLowerCase().includes(q) ||
        (e.work_number || '').toLowerCase().includes(q) ||
        (e.invoice_number || '').toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [monthFilteredExpenses, catFilter, search]);

  const formatMonthLabel = (ym: string) => {
    const [y, m] = ym.split('-');
    const dt = new Date(Number(y), Number(m) - 1, 1);
    return Number.isNaN(dt.getTime())
      ? ym
      : dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  const handleExportMonthlyCsv = () => {
    const headers = [
      'Month',
      'Invoices',
      'Invoiced Revenue',
      'Collected',
      'Used/Installed Items',
      'Labour Charge',
      'Travel',
      'Food',
      'Other',
      'Total Expenses',
      'Net Profit',
    ];
    const rows = monthlySummary.map((m) => [
      m.month,
      m.invoice_count,
      m.invoiced_total,
      m.collected_total,
      m.items_cost,
      m.labour_cost,
      m.travel_cost,
      m.food_cost,
      m.other_cost,
      m.expense_total,
      m.net_profit,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shadow-solutions-monthly-profit-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing.id) {
      await api.updateExpense(editing.id, editing);
    } else {
      await api.createExpense(editing);
    }
    setModalOpen(false);
    setEditing(emptyExpense());
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this expense record?')) return;
    await api.deleteExpense(id);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Receipt className="w-5 h-5 text-cyan-400" /> Monthly Profit &amp; Expense Tracker
          </h1>
          <p className="text-sm text-slate-400">
            Track monthly revenue vs expenses (Used/Installed Items, Labour, Travel, Food, Other), net profit &amp; per-work P&amp;L.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-cyan-400" />
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
            >
              <option value="All" className="bg-slate-900">All Months</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym} className="bg-slate-900">
                  {formatMonthLabel(ym)}
                </option>
              ))}
            </select>
          </div>
          {monthlySummary.length > 0 && (
            <button
              onClick={handleExportMonthlyCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs border border-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Export CSV
            </button>
          )}
          <button
            onClick={() => {
              setEditing(emptyExpense());
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">
            Invoiced Revenue ({monthFilter === 'All' ? 'All Time' : formatMonthLabel(monthFilter)})
          </div>
          <div className="text-xl font-bold text-cyan-400 mt-1">
            {formatMoney(selectedMonthStats.invoiced_total, sym)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Collected: {formatMoney(selectedMonthStats.collected_total, sym)}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Total Expenses</div>
          <div className="text-xl font-bold text-amber-300 mt-1">
            {formatMoney(selectedMonthStats.expense_total, sym)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {monthFilteredExpenses.length} expense entries
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Net Profit</div>
          <div
            className={`text-xl font-bold mt-1 ${
              selectedMonthStats.net_profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {selectedMonthStats.net_profit >= 0 ? '+' : ''}
            {formatMoney(selectedMonthStats.net_profit, sym)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Margin:{' '}
            {selectedMonthStats.invoiced_total > 0
              ? `${Math.round((selectedMonthStats.net_profit / selectedMonthStats.invoiced_total) * 100)}%`
              : '—'}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Cashflow (Collected - Expenses)</div>
          <div
            className={`text-xl font-bold mt-1 ${
              selectedMonthStats.collected_total - selectedMonthStats.expense_total >= 0
                ? 'text-white'
                : 'text-rose-400'
            }`}
          >
            {formatMoney(selectedMonthStats.collected_total - selectedMonthStats.expense_total, sym)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Actual cash in hand vs spend</div>
        </div>
      </div>

      {/* Monthly Profit & Expense Table + Bars */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" /> Month-by-Month Profit &amp; Expense Breakdown
          </h2>
          {monthFilter !== 'All' && (
            <button
              onClick={() => setMonthFilter('All')}
              className="text-xs text-cyan-400 hover:underline cursor-pointer"
            >
              Show All Months
            </button>
          )}
        </div>
        {monthlySummary.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Create invoices or log expenses to see your monthly profit &amp; expense breakdown.
          </p>
        ) : (
          <>
            {/* Mobile Monthly Cards */}
            <div className="md:hidden space-y-2.5">
              {monthlySummary.map((m) => {
                const otherCosts = m.travel_cost + m.food_cost + m.other_cost;
                const active = monthFilter === m.month;
                return (
                  <button
                    key={m.month}
                    onClick={() => setMonthFilter(active ? 'All' : m.month)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                      active
                        ? 'bg-cyan-500/10 border-cyan-500/40'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div>
                        <div className="font-bold text-white text-sm">{formatMonthLabel(m.month)}</div>
                        <div className="text-[11px] text-slate-500">
                          {m.invoice_count} inv • {m.expense_count} exp
                        </div>
                      </div>
                      <div
                        className={`text-sm font-bold ${
                          m.net_profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {m.net_profit >= 0 ? '+' : ''}
                        {formatMoney(m.net_profit, sym)}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="text-slate-400">
                        Revenue: <span className="font-semibold text-cyan-400">{formatMoney(m.invoiced_total, sym)}</span>
                      </div>
                      <div className="text-slate-400 text-right">
                        Expense: <span className="font-semibold text-amber-300">{formatMoney(m.expense_total, sym)}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Items {formatMoney(m.items_cost, sym)} • Lab {formatMoney(m.labour_cost, sym)}
                      </div>
                      <div className="text-[11px] text-slate-500 text-right">
                        Other {formatMoney(otherCosts, sym)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Monthly Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 text-slate-400 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Month</th>
                    <th className="py-2.5 px-3 text-right">Revenue</th>
                    <th className="py-2.5 px-3 text-right">Items</th>
                    <th className="py-2.5 px-3 text-right">Labour</th>
                    <th className="py-2.5 px-3 text-right">Travel/Food/Other</th>
                    <th className="py-2.5 px-3 text-right">Total Expense</th>
                    <th className="py-2.5 px-3 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {monthlySummary.map((m) => {
                    const otherCosts = m.travel_cost + m.food_cost + m.other_cost;
                    const active = monthFilter === m.month;
                    return (
                      <tr
                        key={m.month}
                        onClick={() => setMonthFilter(active ? 'All' : m.month)}
                        className={`cursor-pointer transition ${
                          active ? 'bg-cyan-500/10' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-bold text-white">
                          {formatMonthLabel(m.month)}
                          <span className="text-[10px] font-normal text-slate-500 ml-1.5">
                            ({m.invoice_count} inv / {m.expense_count} exp)
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-cyan-400">
                          {formatMoney(m.invoiced_total, sym)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300">{formatMoney(m.items_cost, sym)}</td>
                        <td className="py-2.5 px-3 text-right text-slate-300">{formatMoney(m.labour_cost, sym)}</td>
                        <td className="py-2.5 px-3 text-right text-slate-400">{formatMoney(otherCosts, sym)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-amber-300">
                          {formatMoney(m.expense_total, sym)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            m.net_profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {m.net_profit >= 0 ? '+' : ''}
                          {formatMoney(m.net_profit, sym)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Category Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => setCatFilter('All')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            catFilter === 'All' ? 'bg-cyan-500/15 border-cyan-500/50' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] text-slate-400">All Categories</div>
          <div className="text-lg font-bold text-white mt-1">{formatMoney(totalExpenses, sym)}</div>
        </div>
        {EXPENSE_CATEGORIES.map((cat) => {
          const catAmt = categoryTotals[cat] || 0;
          return (
            <div
              key={cat}
              onClick={() => setCatFilter(cat)}
              className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                catFilter === cat
                  ? 'bg-amber-500/15 border-amber-500/50'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="text-[11px] text-slate-400 line-clamp-1">{cat}</div>
              <div className="text-lg font-bold text-amber-300 mt-1">{formatMoney(catAmt, sym)}</div>
            </div>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search expense title, paid to, work #, or invoice #..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Mobile Expenses Cards */}
        <div className="md:hidden space-y-3">
          {filtered.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
              No matching expenses found.
            </div>
          ) : (
            filtered.map((ex) => (
              <div key={ex.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-sm">{ex.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {ex.paid_to ? `To: ${ex.paid_to} • ` : ''}
                      {ex.work_number ? `Work: ${ex.work_number}` : ex.invoice_number ? `Inv: ${ex.invoice_number}` : 'General'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-white text-base">{formatMoney(ex.amount, sym)}</div>
                    <div className="text-[11px] text-slate-500">{ex.expense_date}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-amber-300 text-xs font-medium">
                    {ex.category}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditing(ex);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete(ex.id)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Del
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Expenses Table (Desktop) */}
        <div className="hidden md:block xl:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="py-3 px-4">Expense &amp; Work</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{ex.title}</div>
                      <div className="text-xs text-slate-400">
                        {ex.paid_to ? `To: ${ex.paid_to} • ` : ''}
                        {ex.work_number ? `Work: ${ex.work_number}` : ex.invoice_number ? `Inv: ${ex.invoice_number}` : 'General'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-1 rounded-lg bg-slate-800 text-amber-300 text-xs font-medium">
                        {ex.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">{ex.expense_date}</td>
                    <td className="py-3 px-4 text-right font-bold text-white">{formatMoney(ex.amount, sym)}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditing(ex);
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(ex.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Job Profitability */}
        <div className="xl:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5 mb-3">
            <TrendingUp className="w-4 h-4 text-emerald-400" /> Work Order Profit &amp; Loss
          </h3>
          <div className="space-y-2.5 max-h-[28rem] overflow-y-auto">
            {jobProfitability.map((j) => {
              const profit = (j.invoiced_total || 0) - (j.expense_total || 0);
              return (
                <div key={j.work_id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                  <div className="flex justify-between font-bold text-white">
                    <span className="text-cyan-400">{j.work_number}</span>
                    <span className={profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {profit >= 0 ? '+' : ''}
                      {formatMoney(profit, sym)}
                    </span>
                  </div>
                  <div className="text-slate-300 mt-0.5 line-clamp-1">{j.title}</div>
                  <div className="flex justify-between text-slate-500 mt-1.5">
                    <span>Invoiced: {formatMoney(j.invoiced_total, sym)}</span>
                    <span>Expense: {formatMoney(j.expense_total, sym)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add / Edit Expense Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing.id ? 'Edit Expense' : 'Record Expense'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Category *</label>
              <select
                value={editing.category || 'Used / Installed Items'}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Amount ({sym}) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={editing.amount ?? 0}
                onChange={(e) => setEditing({ ...editing, amount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Title / Description *</label>
              <input
                type="text"
                required
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="e.g., 4x Bullet Cameras + 1TB HDD / Site Travel Fuel / Team Lunch"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Link Work Order (Optional)</label>
              <select
                value={editing.work_id || ''}
                onChange={(e) => setEditing({ ...editing, work_id: e.target.value ? Number(e.target.value) : null })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                <option value="">-- General / Overhead --</option>
                {works.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.work_number} — {w.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Link Invoice (Optional)</label>
              <select
                value={editing.invoice_id || ''}
                onChange={(e) => setEditing({ ...editing, invoice_id: e.target.value ? Number(e.target.value) : null })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                <option value="">-- None --</option>
                {invoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoice_number} — {i.customer_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Expense Date *</label>
              <input
                type="date"
                required
                value={editing.expense_date || todayISO()}
                onChange={(e) => setEditing({ ...editing, expense_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Paid To / Vendor</label>
              <input
                type="text"
                value={editing.paid_to || ''}
                onChange={(e) => setEditing({ ...editing, paid_to: e.target.value })}
                placeholder="Distributor / Technician / Petrol Bunk"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Payment Method</label>
              <select
                value={editing.payment_method || 'Cash'}
                onChange={(e) => setEditing({ ...editing, payment_method: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                <option>Cash</option>
                <option>UPI</option>
                <option>Bank Transfer</option>
                <option>Card</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Notes</label>
              <input
                type="text"
                value={editing.notes || ''}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm">
              Save Expense
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
