import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Edit2,
  Eye,
  FileText,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../api';
import { CableMeterInputs } from '../components/CableMeterInputs';
import { InvoicePrintView } from '../components/InvoicePrintView';
import { Modal } from '../components/Modal';
import {
  CATALOG_CATEGORIES,
  type CatalogItem,
  type CompanySettings,
  type Customer,
  type Invoice,
  type InvoiceItem,
  type WorkOrder,
} from '../types';
import { addYearsISO, applyItemPatchWithCableMeter, formatMoney, printWithTitle, statusBadgeClass, todayISO } from '../utils';

interface InvoicesPageProps {
  settings: CompanySettings;
  initialOpenInvoiceId?: number | null;
  initialWorkForInvoice?: WorkOrder | null;
  startNewInvoice?: boolean;
  onConsumeTriggers?: () => void;
}

const emptyLineItem = (): InvoiceItem => ({
  catalog_item_id: null,
  item_name: '',
  model: '',
  category: 'CCTV Camera',
  quantity: 1,
  unit: 'pcs',
  unit_price: 0,
  line_total: 0,
  warranty: '2 Years Manufacturer Warranty',
  guarantee: '1 Year Replacement Guarantee',
  serial_no: '',
  warranty_expiry: addYearsISO(todayISO(), 2),
});

export const InvoicesPage: React.FC<InvoicesPageProps> = ({
  settings,
  initialOpenInvoiceId,
  initialWorkForInvoice,
  startNewInvoice,
  onConsumeTriggers,
}) => {
  const sym = settings.currency_symbol || '₹';
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [works, setWorks] = useState<WorkOrder[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // View / Print Modal
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState(0);
  const [payDate, setPayDate] = useState(todayISO());
  const [payMethod, setPayMethod] = useState('UPI');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Builder Modal
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [catPickerFilter, setCatPickerFilter] = useState('All');
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  // Quick add customer inside builder
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', designation: '', phone: '', company_or_site: '', site_location: '', address: '' });

  // Form State
  const [form, setForm] = useState({
    customer_id: '',
    work_id: '',
    invoice_date: todayISO(),
    due_date: '',
    site_location: '',
    work_completed: '',
    completion_date: todayISO(),
    technician_name: '',
    systems_installed_summary: '',
    overall_warranty: '2 Years Manufacturer Warranty on Cameras & DVR/NVR',
    overall_guarantee: '1 Year Replacement Guarantee on Hardware & 6 Months Service Guarantee',
    discount_amount: 0,
    tax_percent: 0,
    paid_amount: 0,
    payment_method: 'Cash',
    payment_reference: '',
    payment_notes: '',
    show_logo: true,
    show_qr: Boolean(settings.show_qr_by_default),
    show_warranty: true,
    show_work_completed: true,
    work_completed_status: 'Completed',
    terms_notes: settings.default_terms || '',
    mark_work_completed: true,
  });
  const [items, setItems] = useState<InvoiceItem[]>([emptyLineItem()]);

  const loadAll = async () => {
    const [invs, custs, wrks, cats] = await Promise.all([
      api.getInvoices(),
      api.getCustomers(),
      api.getWorks(),
      api.getCatalog(),
    ]);
    setInvoices(invs);
    setCustomers(custs);
    setWorks(wrks);
    setCatalog(cats);
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (initialOpenInvoiceId) {
      api.getInvoice(initialOpenInvoiceId).then((full) => {
        setViewingInvoice(full);
        onConsumeTriggers?.();
      });
    } else if (initialWorkForInvoice) {
      openBuilderFromWork(initialWorkForInvoice);
      onConsumeTriggers?.();
    } else if (startNewInvoice) {
      openNewBuilder();
      onConsumeTriggers?.();
    }
  }, [initialOpenInvoiceId, initialWorkForInvoice, startNewInvoice]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const openNewBuilder = async () => {
    const [custs, wrks, cats] = await Promise.all([
      api.getCustomers(),
      api.getWorks(),
      api.getCatalog(),
    ]);
    setCustomers(custs);
    setWorks(wrks);
    setCatalog(cats);
    setEditingId(null);
    setForm({
      customer_id: custs[0]?.id ? String(custs[0].id) : '',
      work_id: '',
      invoice_date: todayISO(),
      due_date: '',
      site_location: custs[0]?.site_location || custs[0]?.address || '',
      work_completed: '',
      completion_date: todayISO(),
      technician_name: '',
      systems_installed_summary: '',
      overall_warranty: '2 Years Manufacturer Warranty on Cameras & DVR/NVR',
      overall_guarantee: '1 Year Replacement Guarantee on Hardware & 6 Months Service Guarantee',
      discount_amount: 0,
      tax_percent: 0,
      paid_amount: 0,
      payment_method: 'Cash',
      payment_reference: '',
      payment_notes: '',
      show_logo: true,
      show_qr: Boolean(settings.show_qr_by_default),
      show_warranty: true,
      show_work_completed: true,
      work_completed_status: 'Completed',
      terms_notes: settings.default_terms || '',
      mark_work_completed: true,
    });
    setItems([]);
    setBuilderOpen(true);
  };

  const openBuilderFromWork = (w: WorkOrder) => {
    setEditingId(null);
    setForm({
      customer_id: String(w.customer_id),
      work_id: String(w.id),
      invoice_date: todayISO(),
      due_date: '',
      site_location: w.site_location,
      work_completed: w.work_completed_notes || w.order_details || '',
      completion_date: w.completion_date || todayISO(),
      technician_name: w.technician_name || '',
      systems_installed_summary: w.systems_planned || '',
      overall_warranty: '2 Years Manufacturer Warranty on Cameras & DVR/NVR',
      overall_guarantee: '1 Year Replacement Guarantee on Hardware & 6 Months Service Guarantee',
      discount_amount: 0,
      tax_percent: 0,
      paid_amount: 0,
      payment_method: 'Cash',
      payment_reference: '',
      payment_notes: '',
      show_logo: true,
      show_qr: Boolean(settings.show_qr_by_default),
      show_warranty: true,
      show_work_completed: true,
      work_completed_status: w.status || 'Completed',
      terms_notes: settings.default_terms || '',
      mark_work_completed: true,
    });
    // Pre-add labour charge row if work had labour_charge > 0
    if (w.labour_charge > 0) {
      setItems([
        {
          catalog_item_id: null,
          item_name: `Installation & Commissioning Labour (${w.work_number})`,
          model: 'LAB-INSTALL',
          category: 'Labour',
          quantity: 1,
          unit: 'job',
          unit_price: w.labour_charge,
          line_total: w.labour_charge,
          warranty: '6 Months Workmanship Warranty',
          guarantee: '6 Months Service Guarantee',
          serial_no: '',
          warranty_expiry: addYearsISO(todayISO(), 1),
        },
      ]);
    } else {
      setItems([]);
    }
    setBuilderOpen(true);
  };

  const openEditBuilder = async (id: number, duplicate = false) => {
    const full = await api.getInvoice(id);
    setEditingId(duplicate ? null : full.id);
    setForm({
      customer_id: String(full.customer_id),
      work_id: full.work_id ? String(full.work_id) : '',
      invoice_date: duplicate ? todayISO() : full.invoice_date,
      due_date: duplicate ? '' : full.due_date || '',
      site_location: full.site_location || '',
      work_completed: full.work_completed || '',
      completion_date: duplicate ? todayISO() : full.completion_date || '',
      technician_name: full.technician_name || '',
      systems_installed_summary: full.systems_installed_summary || '',
      overall_warranty: full.overall_warranty || '',
      overall_guarantee: full.overall_guarantee || '',
      discount_amount: full.discount_amount || 0,
      tax_percent: full.tax_percent || 0,
      paid_amount: duplicate ? 0 : full.paid_amount || 0,
      payment_method: full.payment_method || 'Cash',
      payment_reference: duplicate ? '' : full.payment_reference || '',
      payment_notes: duplicate ? '' : full.payment_notes || '',
      show_logo: Boolean(full.show_logo),
      show_qr: Boolean(full.show_qr),
      show_warranty: full.show_warranty !== 0,
      show_work_completed: full.show_work_completed !== 0,
      work_completed_status: full.work_completed_status || 'Completed',
      terms_notes: full.terms_notes || '',
      mark_work_completed: true,
    });
    setItems((full.items || []).map((it) => ({ ...it })));
    setBuilderOpen(true);
  };

  const filteredCatalog = useMemo(() => {
    return catalog.filter((c) => catPickerFilter === 'All' || c.category === catPickerFilter);
  }, [catalog, catPickerFilter]);

  const addCatalogItemToInvoice = (catalogIdStr?: string) => {
    const idNum = Number(catalogIdStr || selectedCatalogId);
    const found = catalog.find((c) => c.id === idNum);
    if (!found) return;
    const expiryYears = found.default_warranty.includes('3')
      ? 3
      : found.default_warranty.includes('2')
      ? 2
      : 1;
    setItems((prev) => [
      ...prev,
      {
        catalog_item_id: found.id,
        item_name: found.name,
        model: found.model,
        category: found.category,
        quantity: 1,
        unit: found.unit,
        unit_price: found.unit_price,
        line_total: found.unit_price,
        warranty: found.default_warranty,
        guarantee: found.default_guarantee,
        serial_no: '',
        warranty_expiry: addYearsISO(form.invoice_date || todayISO(), expiryYears),
      },
    ]);
    setSelectedCatalogId('');
  };

  const updateItem = (idx: number, patch: Partial<InvoiceItem>) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? applyItemPatchWithCableMeter(it, patch) : it))
    );
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const subtotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0),
    [items]
  );
  const taxable = Math.max(0, subtotal - (Number(form.discount_amount) || 0));
  const taxAmount = Number(((taxable * (Number(form.tax_percent) || 0)) / 100).toFixed(2));
  const grandTotal = Number((taxable + taxAmount).toFixed(2));
  const balanceDue = Math.max(0, Number((grandTotal - (Number(form.paid_amount) || 0)).toFixed(2)));

  const handleAutoSummary = () => {
    const txt = items
      .filter((i) => i.item_name.trim())
      .map((i) => `${i.quantity}${i.unit !== 'pcs' ? ` ${i.unit}` : 'x'} ${i.item_name}${i.model ? ` (${i.model})` : ''}`)
      .join(', ');
    setForm((f) => ({ ...f, systems_installed_summary: txt }));
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customer_id) return alert('Please select a customer');
    const cleanItems = items.filter((i) => i.item_name.trim() !== '');
    if (cleanItems.length === 0) return alert('Please add at least one item or labour line.');

    setSaving(true);
    try {
      const payload = {
        ...form,
        customer_id: Number(form.customer_id),
        work_id: form.work_id ? Number(form.work_id) : null,
        items: cleanItems,
      };
      const saved = editingId
        ? await api.updateInvoice(editingId, payload)
        : await api.createInvoice(payload);
      setBuilderOpen(false);
      await loadAll();
      setViewingInvoice(saved);
      showToast(`Invoice ${saved.invoice_number} saved!`);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createCustomer(quickCust);
      setCustomers((prev) => [created, ...prev]);
      setForm((f) => ({
        ...f,
        customer_id: String(created.id),
        site_location: created.site_location || created.address || f.site_location,
      }));
      setQuickCustOpen(false);
      setQuickCust({ name: '', designation: '', phone: '', company_or_site: '', site_location: '', address: '' });
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingInvoice) return;
    const updated = await api.recordInvoicePayment(viewingInvoice.id, {
      amount: payAmount,
      payment_date: payDate,
      payment_method: payMethod,
      reference_no: payRef,
      notes: payNotes,
    });
    setViewingInvoice(updated);
    setPaymentModalOpen(false);
    loadAll();
    showToast('Payment recorded and balance updated.');
  };

  const handleSyncMaterialExpense = async () => {
    if (!viewingInvoice) return;
    const exp = await api.syncInvoiceMaterialExpense(viewingInvoice.id);
    const refreshed = await api.getInvoice(viewingInvoice.id);
    setViewingInvoice(refreshed);
    showToast(`Logged material cost (${formatMoney(exp.amount, sym)}) to Expenses!`);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this invoice permanently?')) return;
    await api.deleteInvoice(id);
    if (viewingInvoice?.id === id) setViewingInvoice(null);
    loadAll();
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const matchStatus = statusFilter === 'All' || inv.payment_status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        inv.invoice_number.toLowerCase().includes(q) ||
        (inv.customer_name || '').toLowerCase().includes(q) ||
        (inv.site_location || '').toLowerCase().includes(q) ||
        (inv.work_number || '').toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [invoices, statusFilter, search]);

  return (
    <div className="space-y-5">
      {/* Header & Controls (hidden during print) */}
      <div className="no-print space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-cyan-400" /> Invoices &amp; Billing
            </h1>
            <p className="text-sm text-slate-400">
              Generate CCTV invoices with cameras, cables, DVR/NVR, HDD, PoE, boxes, labour, warranties, QR code &amp; logo.
            </p>
          </div>
          <button
            onClick={openNewBuilder}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" /> Create Invoice
          </button>
        </div>

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {toast}
          </div>
        )}

        {/* Filter bar */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by invoice #, customer name, work #, or site location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl">
            {['All', 'Paid', 'Partial', 'Pending'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  statusFilter === st ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Invoice Cards */}
        <div className="md:hidden space-y-3">
          {filteredInvoices.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
              No invoices found. Tap "Create Invoice" to generate one.
            </div>
          ) : (
            filteredInvoices.map((inv) => (
              <div key={inv.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      onClick={() => api.getInvoice(inv.id).then(setViewingInvoice)}
                      className="text-base font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer text-left"
                    >
                      {inv.invoice_number}
                    </button>
                    {inv.work_number && <div className="text-[11px] text-slate-500">Work: {inv.work_number}</div>}
                  </div>
                  <span className={`text-[11px] px-2.5 py-0.5 rounded-full border shrink-0 ${statusBadgeClass(inv.payment_status)}`}>
                    {inv.payment_status}
                  </span>
                </div>

                <div>
                  <div className="font-semibold text-white text-sm">{inv.customer_name}</div>
                  {(inv.site_location || inv.customer_company) && (
                    <div className="text-xs text-slate-400 line-clamp-1">{inv.site_location || inv.customer_company}</div>
                  )}
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {inv.invoice_date}
                    {inv.due_date ? ` • Due: ${inv.due_date}` : ''}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500">Total</div>
                    <div className="font-bold text-white">{formatMoney(inv.grand_total, sym)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Paid</div>
                    <div className="font-semibold text-emerald-400">{formatMoney(inv.paid_amount, sym)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Balance</div>
                    <div className="font-bold text-rose-400">
                      {inv.balance_due > 0 ? formatMoney(inv.balance_due, sym) : '—'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-1">
                  <button
                    onClick={() => api.getInvoice(inv.id).then(setViewingInvoice)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 text-xs font-semibold cursor-pointer"
                  >
                    <Eye className="w-4 h-4" /> View
                  </button>
                  <button
                    onClick={() => openEditBuilder(inv.id, false)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" /> Edit
                  </button>
                  <button
                    onClick={() => openEditBuilder(inv.id, true)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-semibold cursor-pointer"
                  >
                    <Copy className="w-4 h-4" /> Copy
                  </button>
                  <button
                    onClick={() => handleDelete(inv.id)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-slate-800 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" /> Del
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Invoices Table (Desktop) */}
        <div className="hidden md:block bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Customer &amp; Site</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      No invoices found. Click "Create Invoice" to generate one.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <button
                          onClick={() => api.getInvoice(inv.id).then(setViewingInvoice)}
                          className="font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                        >
                          {inv.invoice_number}
                        </button>
                        {inv.work_number && <div className="text-[11px] text-slate-500">Work: {inv.work_number}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-white">{inv.customer_name}</div>
                        <div className="text-xs text-slate-400 line-clamp-1">{inv.site_location || inv.customer_company}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-300">
                        <div>{inv.invoice_date}</div>
                        {inv.due_date && <div className="text-slate-500">Due: {inv.due_date}</div>}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-white">{formatMoney(inv.grand_total, sym)}</td>
                      <td className="py-3 px-4 text-right text-emerald-400">{formatMoney(inv.paid_amount, sym)}</td>
                      <td className="py-3 px-4 text-right font-semibold text-rose-400">
                        {inv.balance_due > 0 ? formatMoney(inv.balance_due, sym) : '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`text-[11px] px-2.5 py-0.5 rounded-full border ${statusBadgeClass(inv.payment_status)}`}>
                          {inv.payment_status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            title="View & Print Invoice"
                            onClick={() => api.getInvoice(inv.id).then(setViewingInvoice)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            title="Edit Invoice"
                            onClick={() => openEditBuilder(inv.id, false)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            title="Duplicate Invoice"
                            onClick={() => openEditBuilder(inv.id, true)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            title="Delete Invoice"
                            onClick={() => handleDelete(inv.id)}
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
      </div>

      {/* Invoice Print & Detail Preview Overlay */}
      {viewingInvoice && (
        <div className="fixed inset-0 z-40 bg-slate-950/90 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] print:static print:p-0 print:bg-white">
          <div className="no-print max-w-4xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white px-2">{viewingInvoice.invoice_number}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${statusBadgeClass(viewingInvoice.payment_status)}`}>
                {viewingInvoice.payment_status}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => printWithTitle(viewingInvoice.invoice_number)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
              {viewingInvoice.balance_due > 0 && (
                <button
                  onClick={() => {
                    setPayAmount(viewingInvoice.balance_due);
                    setPayDate(todayISO());
                    setPayMethod('UPI');
                    setPayRef('');
                    setPayNotes('');
                    setPaymentModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" /> Record Payment ({formatMoney(viewingInvoice.balance_due, sym)})
                </button>
              )}
              <button
                onClick={handleSyncMaterialExpense}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                <Receipt className="w-4 h-4" /> Log Material Cost
              </button>
              <button
                onClick={() => openEditBuilder(viewingInvoice.id, false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                <Edit2 className="w-4 h-4" /> Edit
              </button>
              <button
                onClick={() => setViewingInvoice(null)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <InvoicePrintView invoice={viewingInvoice} settings={settings} />

          {/* Connected Payment History & Expenses (non-print) */}
          <div className="no-print max-w-4xl mx-auto mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <h3 className="text-sm font-bold text-white mb-2">Customer Payment History</h3>
              {(viewingInvoice.payments || []).length === 0 ? (
                <p className="text-xs text-slate-500">No payments recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {(viewingInvoice.payments || []).map((p) => (
                    <div key={p.id} className="flex justify-between text-xs p-2 rounded-lg bg-slate-950 border border-slate-800">
                      <div>
                        <span className="font-semibold text-emerald-400">{formatMoney(p.amount, sym)}</span> via {p.payment_method}
                        {p.reference_no && <span className="text-slate-500"> • {p.reference_no}</span>}
                        {p.notes && <div className="text-slate-500">{p.notes}</div>}
                      </div>
                      <span className="text-slate-400">{p.payment_date}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <h3 className="text-sm font-bold text-white mb-2">
                Connected Expenses ({(viewingInvoice.expenses || []).length})
              </h3>
              {(viewingInvoice.expenses || []).length === 0 ? (
                <p className="text-xs text-slate-500">No expenses linked yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {(viewingInvoice.expenses || []).map((ex) => (
                    <div key={ex.id} className="flex justify-between p-2 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-slate-300">{ex.category}: {ex.title}</span>
                      <span className="text-amber-300 font-semibold">{formatMoney(ex.amount, sym)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Invoice Builder Modal */}
      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={editingId ? 'Edit CCTV Invoice' : 'Generate New CCTV Invoice'}
        subtitle="Select items from catalog or add custom rows, set warranty/guarantee, work completed, and QR/Logo options"
        maxWidth="max-w-6xl"
      >
        <form onSubmit={handleSaveInvoice} className="space-y-5">
          {/* Customer, Work Order, Dates */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-400">Customer *</label>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen(true)}
                  className="text-[11px] text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" /> Quick Add
                </button>
              </div>
              <select
                required
                value={form.customer_id}
                onChange={(e) => {
                  const cid = e.target.value;
                  const c = customers.find((x) => String(x.id) === cid);
                  setForm({
                    ...form,
                    customer_id: cid,
                    site_location: c?.site_location || c?.address || form.site_location,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
              >
                <option value="">-- Select Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Link Work Order (Optional)</label>
              <select
                value={form.work_id}
                onChange={(e) => {
                  const wid = e.target.value;
                  const w = works.find((x) => String(x.id) === wid);
                  setForm({
                    ...form,
                    work_id: wid,
                    customer_id: w ? String(w.customer_id) : form.customer_id,
                    site_location: w?.site_location || form.site_location,
                    technician_name: w?.technician_name || form.technician_name,
                    work_completed: w?.work_completed_notes || w?.order_details || form.work_completed,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
              >
                <option value="">-- Standalone Invoice --</option>
                {works.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.work_number} — {w.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Invoice Date *</label>
                <input
                  type="date"
                  required
                  value={form.invoice_date}
                  onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Due Date</label>
                <input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Installation Site Location</label>
              <input
                type="text"
                value={form.site_location}
                onChange={(e) => setForm({ ...form, site_location: e.target.value })}
                placeholder="Shop / Villa / Warehouse installation location"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
              />
            </div>

            <div className="md:col-span-3 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 border-t border-slate-800/80">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Include on Invoice:</span>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.show_logo}
                  onChange={(e) => setForm({ ...form, show_logo: e.target.checked })}
                  className="accent-cyan-500"
                />
                Company Logo
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.show_qr}
                  onChange={(e) => setForm({ ...form, show_qr: e.target.checked })}
                  className="accent-cyan-500"
                />
                <QrCode className="w-3.5 h-3.5 text-cyan-400" /> Payment QR Code
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.show_warranty}
                  onChange={(e) => setForm({ ...form, show_warranty: e.target.checked })}
                  className="accent-cyan-500"
                />
                Warranty &amp; Guarantee Details
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.show_work_completed}
                  onChange={(e) => setForm({ ...form, show_work_completed: e.target.checked })}
                  className="accent-cyan-500"
                />
                Work Completed &amp; Status
              </label>
            </div>
          </div>

          {/* Catalog Quick Add */}
          <div className="bg-slate-950/80 border border-cyan-500/30 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                Quick Add from CCTV Catalog (Cameras, Cables, DVR/NVR, HDD, PoE, Boxes, Labour)
              </span>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, emptyLineItem()])}
                className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 cursor-pointer"
              >
                + Add Custom Row
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
              <select
                value={catPickerFilter}
                onChange={(e) => setCatPickerFilter(e.target.value)}
                className="md:col-span-3 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              >
                <option value="All">All Categories</option>
                {CATALOG_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={selectedCatalogId}
                onChange={(e) => {
                  setSelectedCatalogId(e.target.value);
                  if (e.target.value) addCatalogItemToInvoice(e.target.value);
                }}
                className="md:col-span-9 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              >
                <option value="">-- Choose a product / cable / DVR / NVR / HDD / PoE / labour item to add --</option>
                {filteredCatalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.category}] {c.name} {c.model ? `(${c.model})` : ''} — {formatMoney(c.unit_price, sym)} / {c.unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-2">
            {items.map((it, idx) => (
              <div
                key={idx}
                className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-end"
              >
                <div className="md:col-span-3">
                  <label className="block text-[10px] text-slate-500 mb-0.5">Item Name *</label>
                  <input
                    type="text"
                    required
                    value={it.item_name}
                    onChange={(e) => updateItem(idx, { item_name: e.target.value })}
                    placeholder="Camera / Cable / DVR / Labour"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-0.5">Model / S/N</label>
                  <input
                    type="text"
                    value={it.model}
                    onChange={(e) => updateItem(idx, { model: e.target.value })}
                    placeholder="Model"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-0.5">Category</label>
                  <select
                    value={it.category}
                    onChange={(e) => updateItem(idx, { category: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    {CATALOG_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] text-slate-500 mb-0.5">Qty</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={it.quantity}
                    onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] text-slate-500 mb-0.5">Unit</label>
                  <input
                    type="text"
                    value={it.unit}
                    onChange={(e) => updateItem(idx, { unit: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-0.5">Rate ({sym})</label>
                  <input
                    type="number"
                    step="0.01"
                    value={it.unit_price}
                    onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div className="md:col-span-1 flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-cyan-400">{formatMoney(it.line_total, sym)}</span>
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="p-1.5 text-rose-400 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Cable Meter Start / End Row */}
                <CableMeterInputs item={it} onChange={(patch) => updateItem(idx, patch)} />

                {/* Warranty / Guarantee / Serial Row */}
                <div className="md:col-span-4">
                  <input
                    type="text"
                    value={it.warranty}
                    onChange={(e) => updateItem(idx, { warranty: e.target.value })}
                    placeholder="Warranty (e.g. 2 Years Manufacturer)"
                    className="w-full px-2.5 py-1 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] text-slate-300"
                  />
                </div>
                <div className="md:col-span-4">
                  <input
                    type="text"
                    value={it.guarantee}
                    onChange={(e) => updateItem(idx, { guarantee: e.target.value })}
                    placeholder="Guarantee (e.g. 1 Year Replacement)"
                    className="w-full px-2.5 py-1 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] text-slate-300"
                  />
                </div>
                <div className="md:col-span-2">
                  <input
                    type="text"
                    value={it.serial_no}
                    onChange={(e) => updateItem(idx, { serial_no: e.target.value })}
                    placeholder="Serial No."
                    className="w-full px-2.5 py-1 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] text-slate-300"
                  />
                </div>
                <div className="md:col-span-2">
                  <input
                    type="date"
                    title="Warranty Expiry Date"
                    value={it.warranty_expiry}
                    onChange={(e) => updateItem(idx, { warranty_expiry: e.target.value })}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] text-slate-300"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Work Completed + Totals & Payment */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Work Completed, Installed Systems &amp; Warranties
                </h3>
                {form.work_id && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.mark_work_completed}
                      onChange={(e) => setForm({ ...form, mark_work_completed: e.target.checked })}
                      className="accent-emerald-500"
                    />
                    Mark Work Order Completed
                  </label>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Work Completed Status</label>
                  <select
                    value={form.work_completed_status}
                    onChange={(e) => setForm({ ...form, work_completed_status: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    <option value="Completed">Completed</option>
                    <option value="Partially Completed">Partially Completed</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Testing & Handover">Testing &amp; Handover</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Completion Date</label>
                  <input
                    type="date"
                    value={form.completion_date}
                    onChange={(e) => setForm({ ...form, completion_date: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Technician / Installer</label>
                  <input
                    type="text"
                    value={form.technician_name}
                    onChange={(e) => setForm({ ...form, technician_name: e.target.value })}
                    placeholder="Technician name"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Work Completed Notes</label>
                <textarea
                  rows={2}
                  value={form.work_completed}
                  onChange={(e) => setForm({ ...form, work_completed: e.target.value })}
                  placeholder="Describe work completed, cabling, mobile view configuration..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">Systems Installed Summary</label>
                  <button
                    type="button"
                    onClick={handleAutoSummary}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Auto-fill from items
                  </button>
                </div>
                <input
                  type="text"
                  value={form.systems_installed_summary}
                  onChange={(e) => setForm({ ...form, systems_installed_summary: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Overall Warranty</label>
                  <input
                    type="text"
                    value={form.overall_warranty}
                    onChange={(e) => setForm({ ...form, overall_warranty: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Overall Guarantee</label>
                  <input
                    type="text"
                    value={form.overall_guarantee}
                    onChange={(e) => setForm({ ...form, overall_guarantee: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Payment &amp; Totals</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Discount ({sym})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.discount_amount}
                    onChange={(e) => setForm({ ...form, discount_amount: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Tax / GST (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.tax_percent}
                    onChange={(e) => setForm({ ...form, tax_percent: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal, sym)}</span>
                </div>
                {taxAmount > 0 && (
                  <div className="flex justify-between text-slate-400">
                    <span>Tax ({form.tax_percent}%)</span>
                    <span>{formatMoney(taxAmount, sym)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-white border-t border-slate-800 pt-1.5">
                  <span>Grand Total</span>
                  <span className="text-cyan-400">{formatMoney(grandTotal, sym)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Paid Now ({sym})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.paid_amount}
                    onChange={(e) => setForm({ ...form, paid_amount: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-emerald-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Payment Method</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                  >
                    <option>Cash</option>
                    <option>UPI</option>
                    <option>Bank Transfer</option>
                    <option>Card</option>
                    <option>Cheque</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-between items-center text-xs font-bold px-2">
                <span className="text-slate-400">Balance Pending:</span>
                <span className={balanceDue > 0 ? 'text-rose-400 text-sm' : 'text-emerald-400 text-sm'}>
                  {formatMoney(balanceDue, sym)}
                </span>
              </div>

              <input
                type="text"
                placeholder="Payment Reference / Transaction ID"
                value={form.payment_reference}
                onChange={(e) => setForm({ ...form, payment_reference: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
              />
              <input
                type="text"
                placeholder="Payment Notes"
                value={form.payment_notes}
                onChange={(e) => setForm({ ...form, payment_notes: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId ? 'Update Invoice' : 'Generate Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Add Customer Modal */}
      <Modal
        open={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        title="Quick Add Customer"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleQuickCreateCustomer} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Customer Name *"
            value={quickCust.name}
            onChange={(e) => setQuickCust({ ...quickCust, name: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Customer Designation (e.g. Owner, Manager)"
            value={quickCust.designation}
            onChange={(e) => setQuickCust({ ...quickCust, designation: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <input
            type="text"
            required
            placeholder="Phone Number *"
            value={quickCust.phone}
            onChange={(e) => setQuickCust({ ...quickCust, phone: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Customer Business / Firm (Optional)"
            value={quickCust.company_or_site}
            onChange={(e) => setQuickCust({ ...quickCust, company_or_site: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Installation Site Location"
            value={quickCust.site_location}
            onChange={(e) => setQuickCust({ ...quickCust, site_location: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setQuickCustOpen(false)} className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm">
              Add Customer
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title={`Record Payment — ${viewingInvoice?.invoice_number || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Amount Received ({sym})</label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Payment Date</label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                <option>UPI</option>
                <option>Cash</option>
                <option>Bank Transfer</option>
                <option>Card</option>
                <option>Cheque</option>
              </select>
            </div>
          </div>
          <input
            type="text"
            placeholder="Reference / UTR / Cheque No."
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
          />
          <input
            type="text"
            placeholder="Notes"
            value={payNotes}
            onChange={(e) => setPayNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPaymentModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm">
              Save Payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
