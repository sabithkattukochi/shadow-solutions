import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Plus, Receipt, Search, Trash2, TrendingUp } from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import {
  EXPENSE_CATEGORIES,
  type CompanySettings,
  type Expense,
  type Invoice,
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
  const [summaryByCat, setSummaryByCat] = useState<{ category: string; total: number; count: number }[]>([]);
  const [jobProfitability, setJobProfitability] = useState<any[]>([]);
  const [works, setWorks] = useState<WorkOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [catFilter, setCatFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Expense>>(emptyExpense());

  const load = async () => {
    const [expData, w, inv] = await Promise.all([api.getExpenses(), api.getWorks(), api.getInvoices()]);
    setExpenses(expData.expenses);
    setSummaryByCat(expData.summaryByCategory);
    setJobProfitability(expData.jobProfitability);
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

  const totalExpenses = useMemo(() => expenses.reduce((s, e) => s + (e.amount || 0), 0), [expenses]);

  const filtered = useMemo(() => {
    return expenses.filter((e) => {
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
  }, [expenses, catFilter, search]);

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
            <Receipt className="w-5 h-5 text-cyan-400" /> Expenses &amp; Job Costing
          </h1>
          <p className="text-sm text-slate-400">
            Track Used/Installed Items, Labour Charge, Travel, Food, and Other expenses with per-work profitability.
          </p>
        </div>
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

      {/* Category Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => setCatFilter('All')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            catFilter === 'All' ? 'bg-cyan-500/15 border-cyan-500/50' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] text-slate-400">All Expenses</div>
          <div className="text-lg font-bold text-white mt-1">{formatMoney(totalExpenses, sym)}</div>
        </div>
        {EXPENSE_CATEGORIES.map((cat) => {
          const found = summaryByCat.find((s) => s.category === cat);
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
              <div className="text-lg font-bold text-amber-300 mt-1">{formatMoney(found?.total || 0, sym)}</div>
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
        {/* Expenses Table */}
        <div className="xl:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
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
