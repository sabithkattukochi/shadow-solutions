import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit2,
  Eye,
  FileText,
  Plus,
  Printer,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../api';
import { CableMeterInputs } from '../components/CableMeterInputs';
import { Modal } from '../components/Modal';
import { QuotationPrintView } from '../components/QuotationPrintView';
import {
  CATALOG_CATEGORIES,
  type CatalogItem,
  type CompanySettings,
  type Customer,
  type Quotation,
  type QuotationItem,
} from '../types';
import { applyItemPatchWithCableMeter, formatMoney, printWithTitle, statusBadgeClass, todayISO } from '../utils';

interface QuotationsPageProps {
  settings: CompanySettings;
  onOpenInvoice: (invoiceId: number) => void;
  onNavigateWorks: () => void;
  startNewQuotation?: boolean;
  onConsumeTriggers?: () => void;
}

const emptyQuotationItem = (): QuotationItem => ({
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
});

function addDaysISO(dateStr: string, days: number): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function quotationStatusClass(status: string): string {
  switch (status) {
    case 'Approved':
    case 'Converted':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Sent':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'Rejected':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    default:
      return 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  }
}

export const QuotationsPage: React.FC<QuotationsPageProps> = ({
  settings,
  onOpenInvoice,
  onNavigateWorks,
  startNewQuotation,
  onConsumeTriggers,
}) => {
  const sym = settings.currency_symbol || '₹';
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [viewing, setViewing] = useState<Quotation | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [catPickerFilter, setCatPickerFilter] = useState('All');
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({
    name: '',
    designation: '',
    phone: '',
    company_or_site: '',
    site_location: '',
  });

  const [form, setForm] = useState({
    customer_id: '',
    quotation_date: todayISO(),
    valid_until: addDaysISO(todayISO(), 15),
    site_location: '',
    status: 'Draft' as Quotation['status'],
    scope_notes: '',
    systems_summary: '',
    overall_warranty: '2 Years Manufacturer Warranty on Cameras & DVR/NVR',
    overall_guarantee: '1 Year Replacement Guarantee on Hardware & 6 Months Service Guarantee',
    discount_amount: 0,
    tax_percent: 0,
    show_logo: true,
    show_qr: false,
    show_warranty: true,
    terms_notes: settings.default_terms || '',
  });
  const [items, setItems] = useState<QuotationItem[]>([]);

  const loadAll = async () => {
    const [qs, custs, cats] = await Promise.all([
      api.getQuotations(),
      api.getCustomers(),
      api.getCatalog(),
    ]);
    setQuotations(qs);
    setCustomers(custs);
    setCatalog(cats);
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (startNewQuotation) {
      openNewBuilder();
      onConsumeTriggers?.();
    }
  }, [startNewQuotation]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const openNewBuilder = async () => {
    const [custs, cats] = await Promise.all([api.getCustomers(), api.getCatalog()]);
    setCustomers(custs);
    setCatalog(cats);
    setEditingId(null);
    const today = todayISO();
    setForm({
      customer_id: custs[0]?.id ? String(custs[0].id) : '',
      quotation_date: today,
      valid_until: addDaysISO(today, 15),
      site_location: custs[0]?.site_location || custs[0]?.address || '',
      status: 'Draft',
      scope_notes: '',
      systems_summary: '',
      overall_warranty: '2 Years Manufacturer Warranty on Cameras & DVR/NVR',
      overall_guarantee: '1 Year Replacement Guarantee on Hardware & 6 Months Service Guarantee',
      discount_amount: 0,
      tax_percent: 0,
      show_logo: true,
      show_qr: false,
      show_warranty: true,
      terms_notes: settings.default_terms || '',
    });
    setItems([]);
    setBuilderOpen(true);
  };

  const openEditBuilder = async (id: number, duplicate = false) => {
    const [full, custs, cats] = await Promise.all([
      api.getQuotation(id),
      api.getCustomers(),
      api.getCatalog(),
    ]);
    setCustomers(custs);
    setCatalog(cats);
    setEditingId(duplicate ? null : full.id);
    const today = todayISO();
    setForm({
      customer_id: String(full.customer_id),
      quotation_date: duplicate ? today : full.quotation_date,
      valid_until: duplicate ? addDaysISO(today, 15) : full.valid_until || '',
      site_location: full.site_location || '',
      status: duplicate ? 'Draft' : full.status,
      scope_notes: full.scope_notes || '',
      systems_summary: full.systems_summary || '',
      overall_warranty: full.overall_warranty || '',
      overall_guarantee: full.overall_guarantee || '',
      discount_amount: full.discount_amount || 0,
      tax_percent: full.tax_percent || 0,
      show_logo: Boolean(full.show_logo),
      show_qr: Boolean(full.show_qr),
      show_warranty: full.show_warranty !== 0,
      terms_notes: full.terms_notes || '',
    });
    setItems((full.items || []).map((it) => ({ ...it })));
    setBuilderOpen(true);
  };

  const filteredCatalog = useMemo(
    () => catalog.filter((c) => catPickerFilter === 'All' || c.category === catPickerFilter),
    [catalog, catPickerFilter]
  );

  const addCatalogItem = (catalogIdStr: string) => {
    const found = catalog.find((c) => c.id === Number(catalogIdStr));
    if (!found) return;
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
      },
    ]);
    setSelectedCatalogId('');
  };

  const updateItem = (idx: number, patch: Partial<QuotationItem>) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? applyItemPatchWithCableMeter(it, patch) : it))
    );
  };

  const subtotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0),
    [items]
  );
  const taxable = Math.max(0, subtotal - (Number(form.discount_amount) || 0));
  const taxAmount = Number(((taxable * (Number(form.tax_percent) || 0)) / 100).toFixed(2));
  const grandTotal = Number((taxable + taxAmount).toFixed(2));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customer_id) return alert('Please select or add a customer.');
    const cleanItems = items.filter((i) => i.item_name.trim() !== '');
    if (cleanItems.length === 0) return alert('Please add at least one item or labour line.');
    setSaving(true);
    try {
      const payload = {
        ...form,
        customer_id: Number(form.customer_id),
        items: cleanItems,
      };
      const saved = editingId
        ? await api.updateQuotation(editingId, payload)
        : await api.createQuotation(payload);
      setBuilderOpen(false);
      await loadAll();
      setViewing(saved);
      flash(`Quotation ${saved.quotation_number} saved!`);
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
      setQuickCust({ name: '', designation: '', phone: '', company_or_site: '', site_location: '' });
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleConvertToInvoice = async (q: Quotation) => {
    if (q.converted_invoice_id) {
      setViewing(null);
      onOpenInvoice(q.converted_invoice_id);
      return;
    }
    const inv = await api.convertQuotationToInvoice(q.id);
    setViewing(null);
    await loadAll();
    onOpenInvoice(inv.id);
  };

  const handleConvertToWork = async (q: Quotation) => {
    if (q.converted_work_id) {
      setViewing(null);
      onNavigateWorks();
      return;
    }
    const w = await api.convertQuotationToWork(q.id);
    const refreshed = await api.getQuotation(q.id);
    setViewing(refreshed);
    loadAll();
    flash(`Created Work Order ${w.work_number} from ${q.quotation_number}!`);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this quotation?')) return;
    await api.deleteQuotation(id);
    if (viewing?.id === id) setViewing(null);
    loadAll();
  };

  const filtered = useMemo(() => {
    return quotations.filter((q) => {
      const matchSt = statusFilter === 'All' || q.status === statusFilter;
      const s = search.trim().toLowerCase();
      const matchS =
        !s ||
        q.quotation_number.toLowerCase().includes(s) ||
        (q.customer_name || '').toLowerCase().includes(s) ||
        (q.site_location || '').toLowerCase().includes(s);
      return matchSt && matchS;
    });
  }, [quotations, statusFilter, search]);

  return (
    <div className="space-y-5">
      <div className="no-print space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-cyan-400" /> Quotations &amp; Estimates
            </h1>
            <p className="text-sm text-slate-400">
              Create CCTV estimates for customers before work starts (does not affect revenue or balances until converted to an Invoice).
            </p>
          </div>
          <button
            onClick={openNewBuilder}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" /> Create Quotation
          </button>
        </div>

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {toast}
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search quotation #, customer name, or site location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl">
            {['All', 'Draft', 'Sent', 'Approved', 'Converted', 'Rejected'].map((st) => (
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

        {/* Mobile Quotation Cards */}
        <div className="md:hidden space-y-3">
          {filtered.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
              No quotations yet. Tap "Create Quotation" to prepare an estimate.
            </div>
          ) : (
            filtered.map((q) => (
              <div key={q.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      onClick={() => api.getQuotation(q.id).then(setViewing)}
                      className="text-base font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer text-left"
                    >
                      {q.quotation_number}
                    </button>
                    {q.converted_invoice_number && (
                      <div className="text-[11px] text-emerald-400">Inv: {q.converted_invoice_number}</div>
                    )}
                  </div>
                  <span className={`text-[11px] px-2.5 py-0.5 rounded-full border shrink-0 ${quotationStatusClass(q.status)}`}>
                    {q.status}
                  </span>
                </div>

                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-sm truncate">{q.customer_name}</div>
                    {q.site_location && (
                      <div className="text-xs text-slate-400 line-clamp-1">{q.site_location}</div>
                    )}
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {q.quotation_date}
                      {q.valid_until ? ` • Valid till: ${q.valid_until}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-500">Estimate</div>
                    <div className="text-base font-bold text-white">{formatMoney(q.grand_total, sym)}</div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-1">
                  <button
                    onClick={() => api.getQuotation(q.id).then(setViewing)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 text-xs font-semibold cursor-pointer"
                  >
                    <Eye className="w-4 h-4" /> View
                  </button>
                  <button
                    onClick={() => openEditBuilder(q.id, false)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" /> Edit
                  </button>
                  <button
                    onClick={() => openEditBuilder(q.id, true)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-semibold cursor-pointer"
                  >
                    <Copy className="w-4 h-4" /> Copy
                  </button>
                  <button
                    onClick={() => handleDelete(q.id)}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-slate-800 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" /> Del
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="py-3 px-4">Quotation #</th>
                  <th className="py-3 px-4">Customer &amp; Site</th>
                  <th className="py-3 px-4">Date / Valid Until</th>
                  <th className="py-3 px-4 text-right">Estimate</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No quotations yet. Click "Create Quotation" to prepare an estimate.
                    </td>
                  </tr>
                ) : (
                  filtered.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <button
                          onClick={() => api.getQuotation(q.id).then(setViewing)}
                          className="font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                        >
                          {q.quotation_number}
                        </button>
                        {q.converted_invoice_number && (
                          <div className="text-[11px] text-emerald-400">Inv: {q.converted_invoice_number}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-white">{q.customer_name}</div>
                        <div className="text-xs text-slate-400 line-clamp-1">{q.site_location}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-300">
                        <div>{q.quotation_date}</div>
                        {q.valid_until && <div className="text-slate-500">Valid till: {q.valid_until}</div>}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-white">{formatMoney(q.grand_total, sym)}</td>
                      <td className="py-3 px-4 text-center">
                        <span className={`text-[11px] px-2.5 py-0.5 rounded-full border ${quotationStatusClass(q.status)}`}>
                          {q.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            title="View & Print Quotation"
                            onClick={() => api.getQuotation(q.id).then(setViewing)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            title="Edit Quotation"
                            onClick={() => openEditBuilder(q.id, false)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            title="Duplicate Quotation"
                            onClick={() => openEditBuilder(q.id, true)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            title="Delete Quotation"
                            onClick={() => handleDelete(q.id)}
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

      {/* Print / Preview Overlay */}
      {viewing && (
        <div className="fixed inset-0 z-40 bg-slate-950/90 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] print:static print:p-0 print:bg-white">
          <div className="no-print max-w-4xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white px-2">{viewing.quotation_number}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${quotationStatusClass(viewing.status)}`}>
                {viewing.status}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => printWithTitle(viewing.quotation_number)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
              <button
                onClick={() => handleConvertToWork(viewing)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                <Briefcase className="w-4 h-4" />{' '}
                {viewing.converted_work_id ? `Work ${viewing.converted_work_number}` : 'Convert to Work Order'}
              </button>
              <button
                onClick={() => handleConvertToInvoice(viewing)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {viewing.converted_invoice_id ? (
                  <>
                    <FileText className="w-4 h-4" /> Open {viewing.converted_invoice_number}
                  </>
                ) : (
                  <>
                    <ArrowRightCircle className="w-4 h-4" /> Convert to Invoice
                  </>
                )}
              </button>
              <button
                onClick={() => openEditBuilder(viewing.id, false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                <Edit2 className="w-4 h-4" /> Edit
              </button>
              <button
                onClick={() => setViewing(null)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <QuotationPrintView quotation={viewing} settings={settings} />
        </div>
      )}

      {/* Quotation Builder Modal */}
      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={editingId ? 'Edit CCTV Quotation' : 'Create CCTV Quotation / Estimate'}
        subtitle="Prepare a customer proposal without affecting billed revenue or pending balances"
        maxWidth="max-w-6xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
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

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Quotation Date *</label>
                <input
                  type="date"
                  required
                  value={form.quotation_date}
                  onChange={(e) => setForm({ ...form, quotation_date: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Valid Until</label>
                <input
                  type="date"
                  value={form.valid_until}
                  onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Quotation['status'] })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
              >
                <option value="Draft">Draft</option>
                <option value="Sent">Sent</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Converted">Converted</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs text-slate-400 mb-1">Proposed Installation Site Location</label>
              <input
                type="text"
                value={form.site_location}
                onChange={(e) => setForm({ ...form, site_location: e.target.value })}
                placeholder="Shop / Villa / Warehouse site location"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm"
              />
            </div>

            <div className="md:col-span-3 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 border-t border-slate-800/80">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Include on Quotation:</span>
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
                  checked={form.show_warranty}
                  onChange={(e) => setForm({ ...form, show_warranty: e.target.checked })}
                  className="accent-cyan-500"
                />
                Warranty &amp; Guarantee Details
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
            </div>
          </div>

          {/* Catalog Quick Add */}
          <div className="bg-slate-950/80 border border-cyan-500/30 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                Quick Add from CCTV Catalog
              </span>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, emptyQuotationItem()])}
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
                  if (e.target.value) addCatalogItem(e.target.value);
                }}
                className="md:col-span-9 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              >
                <option value="">-- Choose a CCTV product / cable / DVR / NVR / HDD / PoE / labour item --</option>
                {filteredCatalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.category}] {c.name} {c.model ? `(${c.model})` : ''} — {formatMoney(c.unit_price, sym)} / {c.unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Line Items */}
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
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-0.5">Model</label>
                  <input
                    type="text"
                    value={it.model}
                    onChange={(e) => updateItem(idx, { model: e.target.value })}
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
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-rose-400 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <CableMeterInputs item={it} onChange={(patch) => updateItem(idx, patch)} />
                <div className="md:col-span-6">
                  <input
                    type="text"
                    value={it.warranty}
                    onChange={(e) => updateItem(idx, { warranty: e.target.value })}
                    placeholder="Warranty"
                    className="w-full px-2.5 py-1 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] text-slate-300"
                  />
                </div>
                <div className="md:col-span-6">
                  <input
                    type="text"
                    value={it.guarantee}
                    onChange={(e) => updateItem(idx, { guarantee: e.target.value })}
                    placeholder="Guarantee"
                    className="w-full px-2.5 py-1 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] text-slate-300"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Proposed Work / Scope Notes</label>
                <textarea
                  rows={2}
                  value={form.scope_notes}
                  onChange={(e) => setForm({ ...form, scope_notes: e.target.value })}
                  placeholder="Describe proposed camera points, cabling, DVR/NVR setup..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">Proposed Systems Summary</label>
                  <button
                    type="button"
                    onClick={() => {
                      const txt = items
                        .filter((i) => i.item_name.trim())
                        .map((i) => `${i.quantity}${i.unit !== 'pcs' ? ` ${i.unit}` : 'x'} ${i.item_name}${i.model ? ` (${i.model})` : ''}`)
                        .join(', ');
                      setForm((f) => ({ ...f, systems_summary: txt }));
                    }}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Auto-fill
                  </button>
                </div>
                <input
                  type="text"
                  value={form.systems_summary}
                  onChange={(e) => setForm({ ...form, systems_summary: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={form.overall_warranty}
                  onChange={(e) => setForm({ ...form, overall_warranty: e.target.value })}
                  placeholder="Overall Warranty"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
                <input
                  type="text"
                  value={form.overall_guarantee}
                  onChange={(e) => setForm({ ...form, overall_guarantee: e.target.value })}
                  placeholder="Overall Guarantee"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Estimated Pricing</h3>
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
                  <span>Estimated Total</span>
                  <span className="text-cyan-400">{formatMoney(grandTotal, sym)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBuilderOpen(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId ? 'Update Quotation' : 'Save Quotation'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={quickCustOpen} onClose={() => setQuickCustOpen(false)} title="Quick Add Customer" maxWidth="max-w-md">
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
    </div>
  );
};
