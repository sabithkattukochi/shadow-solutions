import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  HardHat,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import type {
  CompanySettings,
  Invoice,
  LabourPayment,
  LabourTransaction,
  WorkOrder,
} from '../types';
import { formatMoney, statusBadgeClass, todayISO } from '../utils';

interface BalancesPageProps {
  settings: CompanySettings;
  onOpenInvoice: (id: number) => void;
}

export const BalancesPage: React.FC<BalancesPageProps> = ({ settings, onOpenInvoice }) => {
  const sym = settings.currency_symbol || '₹';
  const [tab, setTab] = useState<'customer' | 'labour'>('customer');
  const [showOnlyPending, setShowOnlyPending] = useState(true);
  const [customerInvoices, setCustomerInvoices] = useState<Invoice[]>([]);
  const [recentCustomerPayments, setRecentCustomerPayments] = useState<any[]>([]);
  const [labourPayments, setLabourPayments] = useState<LabourPayment[]>([]);
  const [labourTransactions, setLabourTransactions] = useState<LabourTransaction[]>([]);
  const [works, setWorks] = useState<WorkOrder[]>([]);
  const [toast, setToast] = useState('');

  // Collect Customer Payment Modal
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [custPayForm, setCustPayForm] = useState({
    amount: 0,
    payment_date: todayISO(),
    payment_method: 'UPI',
    reference_no: '',
    notes: '',
  });

  // Pay Labour Modal
  const [payingLabour, setPayingLabour] = useState<LabourPayment | null>(null);
  const [labPayForm, setLabPayForm] = useState({
    amount: 0,
    payment_date: todayISO(),
    payment_method: 'UPI',
    notes: '',
    log_to_expenses: true,
  });

  // New Labour Payable Modal
  const [newLabourOpen, setNewLabourOpen] = useState(false);
  const [newLabour, setNewLabour] = useState({
    work_id: '',
    technician_name: '',
    technician_phone: '',
    description: '',
    total_amount: 0,
    paid_amount: 0,
    due_date: todayISO(),
    payment_method: 'Cash',
    notes: '',
    log_to_expenses: true,
  });

  const load = async () => {
    const [bal, w] = await Promise.all([api.getBalances(), api.getWorks()]);
    setCustomerInvoices(bal.customerPendingInvoices);
    setRecentCustomerPayments(bal.recentCustomerPayments);
    setLabourPayments(bal.labourPayments);
    setLabourTransactions(bal.labourTransactions);
    setWorks(w);
  };

  useEffect(() => {
    load();
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const totals = useMemo(() => {
    const custPending = customerInvoices.reduce((s, i) => s + (i.balance_due || 0), 0);
    const custPaid = customerInvoices.reduce((s, i) => s + (i.paid_amount || 0), 0);
    const labPending = labourPayments.reduce((s, l) => s + (l.pending_amount || 0), 0);
    const labPaid = labourPayments.reduce((s, l) => s + (l.paid_amount || 0), 0);
    return { custPending, custPaid, labPending, labPaid };
  }, [customerInvoices, labourPayments]);

  const visibleInvoices = useMemo(
    () => (showOnlyPending ? customerInvoices.filter((i) => i.balance_due > 0) : customerInvoices),
    [customerInvoices, showOnlyPending]
  );

  const visibleLabour = useMemo(
    () => (showOnlyPending ? labourPayments.filter((l) => l.pending_amount > 0) : labourPayments),
    [labourPayments, showOnlyPending]
  );

  const handleCollectCustomerPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    await api.recordInvoicePayment(payingInvoice.id, custPayForm);
    setPayingInvoice(null);
    load();
    flash(`Recorded ${formatMoney(custPayForm.amount, sym)} from ${payingInvoice.customer_name}`);
  };

  const handlePayLabour = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingLabour) return;
    await api.payLabourBalance(payingLabour.id, labPayForm);
    setPayingLabour(null);
    load();
    flash(`Paid ${formatMoney(labPayForm.amount, sym)} to ${payingLabour.technician_name}`);
  };

  const handleCreateLabour = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createLabourPayment({
      ...newLabour,
      work_id: newLabour.work_id ? Number(newLabour.work_id) : null,
    });
    setNewLabourOpen(false);
    setNewLabour({
      work_id: '',
      technician_name: '',
      technician_phone: '',
      description: '',
      total_amount: 0,
      paid_amount: 0,
      due_date: todayISO(),
      payment_method: 'Cash',
      notes: '',
      log_to_expenses: true,
    });
    load();
    flash('Labour payable added.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Wallet className="w-5 h-5 text-cyan-400" /> Balance &amp; Payment Pendings
          </h1>
          <p className="text-sm text-slate-400">
            Track pending customer invoice balances AND technician labour payments in one connected ledger.
          </p>
        </div>
        <button
          onClick={() => setNewLabourOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Labour Payable
        </button>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Customer Pending Receivable</div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{formatMoney(totals.custPending, sym)}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Customer Total Collected</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{formatMoney(totals.custPaid, sym)}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Labour Pending Payable</div>
          <div className="text-2xl font-bold text-amber-300 mt-1">{formatMoney(totals.labPending, sym)}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Labour Total Paid</div>
          <div className="text-2xl font-bold text-cyan-400 mt-1">{formatMoney(totals.labPaid, sym)}</div>
        </div>
      </div>

      {/* Tabs + Pending Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl">
          <button
            onClick={() => setTab('customer')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              tab === 'customer' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <CreditCard className="w-4 h-4" /> Customer Pendings ({customerInvoices.filter((i) => i.balance_due > 0).length})
          </button>
          <button
            onClick={() => setTab('labour')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              tab === 'labour' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <HardHat className="w-4 h-4" /> Labour Pendings ({labourPayments.filter((l) => l.pending_amount > 0).length})
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={showOnlyPending}
            onChange={(e) => setShowOnlyPending(e.target.checked)}
            className="accent-cyan-500"
          />
          Show pending balances only
        </label>
      </div>

      {tab === 'customer' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Mobile Customer Pendings Cards */}
          <div className="md:hidden space-y-3">
            {visibleInvoices.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
                No pending customer balances!
              </div>
            ) : (
              visibleInvoices.map((inv) => (
                <div key={inv.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        onClick={() => onOpenInvoice(inv.id)}
                        className="font-bold text-cyan-400 hover:underline cursor-pointer text-base"
                      >
                        {inv.invoice_number}
                      </button>
                      <div className="text-[11px] text-slate-500">
                        {inv.due_date ? `Due: ${inv.due_date}` : inv.invoice_date}
                      </div>
                    </div>
                    {inv.balance_due <= 0 && (
                      <span className={`text-[11px] px-2.5 py-0.5 rounded-full border ${statusBadgeClass('Paid')}`}>
                        Settled
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-semibold text-white text-sm">{inv.customer_name}</div>
                    {inv.customer_phone && <div className="text-xs text-slate-400">{inv.customer_phone}</div>}
                  </div>
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">Total</div>
                      <div className="font-semibold text-slate-200">{formatMoney(inv.grand_total, sym)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Paid</div>
                      <div className="font-semibold text-emerald-400">{formatMoney(inv.paid_amount, sym)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Pending</div>
                      <div className="font-bold text-rose-400">{formatMoney(inv.balance_due, sym)}</div>
                    </div>
                  </div>
                  {inv.balance_due > 0 && (
                    <button
                      onClick={() => {
                        setPayingInvoice(inv);
                        setCustPayForm({
                          amount: inv.balance_due,
                          payment_date: todayISO(),
                          payment_method: 'UPI',
                          reference_no: '',
                          notes: '',
                        });
                      }}
                      className="w-full min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
                    >
                      Receive Payment
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Desktop Customer Pendings Table */}
          <div className="hidden md:block xl:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
                  <tr>
                    <th className="py-3 px-4">Invoice / Work</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Pending</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {visibleInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No pending customer balances!
                      </td>
                    </tr>
                  ) : (
                    visibleInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <button
                            onClick={() => onOpenInvoice(inv.id)}
                            className="font-bold text-cyan-400 hover:underline cursor-pointer"
                          >
                            {inv.invoice_number}
                          </button>
                          <div className="text-[11px] text-slate-500">
                            {inv.due_date ? `Due: ${inv.due_date}` : inv.invoice_date}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-white">{inv.customer_name}</div>
                          <div className="text-xs text-slate-400">{inv.customer_phone}</div>
                        </td>
                        <td className="py-3 px-4 text-right text-slate-200">{formatMoney(inv.grand_total, sym)}</td>
                        <td className="py-3 px-4 text-right text-emerald-400">{formatMoney(inv.paid_amount, sym)}</td>
                        <td className="py-3 px-4 text-right font-bold text-rose-400">
                          {formatMoney(inv.balance_due, sym)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {inv.balance_due > 0 ? (
                            <button
                              onClick={() => {
                                setPayingInvoice(inv);
                                setCustPayForm({
                                  amount: inv.balance_due,
                                  payment_date: todayISO(),
                                  payment_method: 'UPI',
                                  reference_no: '',
                                  notes: '',
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                            >
                              Receive
                            </button>
                          ) : (
                            <span className={`text-[11px] px-2 py-0.5 rounded-full border ${statusBadgeClass('Paid')}`}>
                              Settled
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <h3 className="text-sm font-bold text-white mb-3">Recent Customer Collections</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {recentCustomerPayments.map((p) => (
                <div key={p.id} className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs flex justify-between">
                  <div>
                    <div className="font-semibold text-white">{p.customer_name}</div>
                    <div className="text-slate-400">{p.invoice_number} • {p.payment_method}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-400">{formatMoney(p.amount, sym)}</div>
                    <div className="text-slate-500">{p.payment_date}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Mobile Labour Pendings Cards */}
          <div className="md:hidden space-y-3">
            {visibleLabour.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
                No pending labour payments.
              </div>
            ) : (
              visibleLabour.map((lp) => (
                <div key={lp.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white text-base">{lp.technician_name}</div>
                      <div className="text-xs text-slate-400 line-clamp-2">
                        {lp.work_number ? `${lp.work_number} • ` : ''}
                        {lp.description}
                      </div>
                      {lp.due_date && <div className="text-[11px] text-slate-500 mt-0.5">Due: {lp.due_date}</div>}
                    </div>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full border shrink-0 ${statusBadgeClass(lp.status)}`}>
                      {lp.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">Total</div>
                      <div className="font-semibold text-slate-200">{formatMoney(lp.total_amount, sym)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Paid</div>
                      <div className="font-semibold text-cyan-400">{formatMoney(lp.paid_amount, sym)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Pending</div>
                      <div className="font-bold text-amber-300">{formatMoney(lp.pending_amount, sym)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {lp.pending_amount > 0 && (
                      <button
                        onClick={() => {
                          setPayingLabour(lp);
                          setLabPayForm({
                            amount: lp.pending_amount,
                            payment_date: todayISO(),
                            payment_method: 'UPI',
                            notes: '',
                            log_to_expenses: true,
                          });
                        }}
                        className="flex-1 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
                      >
                        Pay Labour
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        if (confirm('Remove this labour payable entry?')) {
                          await api.deleteLabourPayment(lp.id);
                          load();
                        }
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-rose-400 inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" /> Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Labour Pendings Table */}
          <div className="hidden md:block xl:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
                  <tr>
                    <th className="py-3 px-4">Technician &amp; Work</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Pending</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {visibleLabour.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No pending labour payments.
                      </td>
                    </tr>
                  ) : (
                    visibleLabour.map((lp) => (
                      <tr key={lp.id} className="hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{lp.technician_name}</div>
                          <div className="text-xs text-slate-400">
                            {lp.work_number ? `${lp.work_number} • ` : ''}
                            {lp.description}
                          </div>
                          {lp.due_date && <div className="text-[11px] text-slate-500">Due: {lp.due_date}</div>}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-200">{formatMoney(lp.total_amount, sym)}</td>
                        <td className="py-3 px-4 text-right text-cyan-400">{formatMoney(lp.paid_amount, sym)}</td>
                        <td className="py-3 px-4 text-right font-bold text-amber-300">
                          {formatMoney(lp.pending_amount, sym)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`text-[11px] px-2 py-0.5 rounded-full border ${statusBadgeClass(lp.status)}`}>
                            {lp.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {lp.pending_amount > 0 && (
                              <button
                                onClick={() => {
                                  setPayingLabour(lp);
                                  setLabPayForm({
                                    amount: lp.pending_amount,
                                    payment_date: todayISO(),
                                    payment_method: 'UPI',
                                    notes: '',
                                    log_to_expenses: true,
                                  });
                                }}
                                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                              >
                                Pay Labour
                              </button>
                            )}
                            <button
                              onClick={async () => {
                                if (confirm('Remove this labour payable entry?')) {
                                  await api.deleteLabourPayment(lp.id);
                                  load();
                                }
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <h3 className="text-sm font-bold text-white mb-3">Recent Labour Payouts</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {labourTransactions.map((t) => (
                <div key={t.id} className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs flex justify-between">
                  <div>
                    <div className="font-semibold text-white">{t.technician_name}</div>
                    <div className="text-slate-400 line-clamp-1">{t.payment_method} • {t.notes || t.description}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-amber-300">{formatMoney(t.amount, sym)}</div>
                    <div className="text-slate-500">{t.payment_date}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Collect Customer Payment Modal */}
      <Modal
        open={Boolean(payingInvoice)}
        onClose={() => setPayingInvoice(null)}
        title={`Collect Payment — ${payingInvoice?.invoice_number || ''}`}
        subtitle={`Customer: ${payingInvoice?.customer_name || ''} | Balance Due: ${formatMoney(payingInvoice?.balance_due, sym)}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCollectCustomerPayment} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Amount ({sym})</label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={custPayForm.amount}
              onChange={(e) => setCustPayForm({ ...custPayForm, amount: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              required
              value={custPayForm.payment_date}
              onChange={(e) => setCustPayForm({ ...custPayForm, payment_date: e.target.value })}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
            />
            <select
              value={custPayForm.payment_method}
              onChange={(e) => setCustPayForm({ ...custPayForm, payment_method: e.target.value })}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
            >
              <option>UPI</option>
              <option>Cash</option>
              <option>Bank Transfer</option>
              <option>Card</option>
              <option>Cheque</option>
            </select>
          </div>
          <input
            type="text"
            placeholder="Reference / UTR No."
            value={custPayForm.reference_no}
            onChange={(e) => setCustPayForm({ ...custPayForm, reference_no: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
          />
          <input
            type="text"
            placeholder="Notes"
            value={custPayForm.notes}
            onChange={(e) => setCustPayForm({ ...custPayForm, notes: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayingInvoice(null)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm">
              Record Collection
            </button>
          </div>
        </form>
      </Modal>

      {/* Pay Labour Modal */}
      <Modal
        open={Boolean(payingLabour)}
        onClose={() => setPayingLabour(null)}
        title={`Pay Labour — ${payingLabour?.technician_name || ''}`}
        subtitle={`Pending: ${formatMoney(payingLabour?.pending_amount, sym)}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePayLabour} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Payout Amount ({sym})</label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={labPayForm.amount}
              onChange={(e) => setLabPayForm({ ...labPayForm, amount: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              required
              value={labPayForm.payment_date}
              onChange={(e) => setLabPayForm({ ...labPayForm, payment_date: e.target.value })}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
            />
            <select
              value={labPayForm.payment_method}
              onChange={(e) => setLabPayForm({ ...labPayForm, payment_method: e.target.value })}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
            >
              <option>UPI</option>
              <option>Cash</option>
              <option>Bank Transfer</option>
            </select>
          </div>
          <input
            type="text"
            placeholder="Notes"
            value={labPayForm.notes}
            onChange={(e) => setLabPayForm({ ...labPayForm, notes: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
          />
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={labPayForm.log_to_expenses}
              onChange={(e) => setLabPayForm({ ...labPayForm, log_to_expenses: e.target.checked })}
              className="accent-amber-500"
            />
            Automatically record this payout under Expenses (Labour Charge)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayingLabour(null)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm">
              Confirm Payout
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Labour Payable Modal */}
      <Modal open={newLabourOpen} onClose={() => setNewLabourOpen(false)} title="Add Labour Payable" maxWidth="max-w-lg">
        <form onSubmit={handleCreateLabour} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Technician Name *</label>
              <input
                type="text"
                required
                value={newLabour.technician_name}
                onChange={(e) => setNewLabour({ ...newLabour, technician_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Phone</label>
              <input
                type="text"
                value={newLabour.technician_phone}
                onChange={(e) => setNewLabour({ ...newLabour, technician_phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Link Work Order (Optional)</label>
              <select
                value={newLabour.work_id}
                onChange={(e) => setNewLabour({ ...newLabour, work_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                <option value="">-- General / No Work Order --</option>
                {works.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.work_number} — {w.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Work / Job Description</label>
              <input
                type="text"
                required
                value={newLabour.description}
                onChange={(e) => setNewLabour({ ...newLabour, description: e.target.value })}
                placeholder="e.g., 4-Camera cabling & mounting"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Total Agreed Wage ({sym}) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={newLabour.total_amount}
                onChange={(e) => setNewLabour({ ...newLabour, total_amount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Advance Paid Now ({sym})</label>
              <input
                type="number"
                step="0.01"
                value={newLabour.paid_amount}
                onChange={(e) => setNewLabour({ ...newLabour, paid_amount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={newLabour.log_to_expenses}
              onChange={(e) => setNewLabour({ ...newLabour, log_to_expenses: e.target.checked })}
              className="accent-amber-500"
            />
            Log advance paid into Expenses (Labour Charge)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNewLabourOpen(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm">
              Save Labour Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
