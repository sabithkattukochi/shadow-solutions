import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Edit2,
  FileText,
  Image as ImageIcon,
  MapPin,
  Plus,
  Receipt,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import { WORK_STATUSES, type CompanySettings, type Customer, type WorkOrder } from '../types';
import { formatMoney, statusBadgeClass, todayISO } from '../utils';

interface WorksPageProps {
  settings: CompanySettings;
  startNewWork?: boolean;
  onConsumeTrigger?: () => void;
  onCreateInvoiceFromWork: (work: WorkOrder) => void;
  onOpenInvoice: (invoiceId: number) => void;
  onAddExpenseForWork: (work: WorkOrder) => void;
  onUploadMediaForWork: (work: WorkOrder) => void;
}

const emptyWork = (): Partial<WorkOrder> => ({
  customer_id: undefined,
  title: '',
  site_location: '',
  order_details: '',
  systems_planned: '',
  order_date: todayISO(),
  scheduled_date: todayISO(),
  completion_date: '',
  status: 'New Order',
  technician_name: '',
  technician_phone: '',
  labour_charge: 0,
  estimated_amount: 0,
  work_completed_notes: '',
  notes: '',
});

export const WorksPage: React.FC<WorksPageProps> = ({
  settings,
  startNewWork,
  onConsumeTrigger,
  onCreateInvoiceFromWork,
  onOpenInvoice,
  onAddExpenseForWork,
  onUploadMediaForWork,
}) => {
  const sym = settings.currency_symbol || '₹';
  const [works, setWorks] = useState<WorkOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<WorkOrder>>(emptyWork());
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', designation: '', phone: '', company_or_site: '', site_location: '' });

  const load = async () => {
    const [w, c] = await Promise.all([api.getWorks(), api.getCustomers()]);
    setWorks(w);
    setCustomers(c);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (startNewWork) {
      setEditing({ ...emptyWork(), customer_id: customers[0]?.id });
      setModalOpen(true);
      onConsumeTrigger?.();
    }
  }, [startNewWork]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.customer_id) return alert('Please select a customer');
    if (editing.id) {
      await api.updateWork(editing.id, editing);
    } else {
      await api.createWork(editing);
    }
    setModalOpen(false);
    setEditing(emptyWork());
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this work order?')) return;
    await api.deleteWork(id);
    load();
  };

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await api.createCustomer(quickCust);
    setCustomers((prev) => [created, ...prev]);
    setEditing((ed) => ({
      ...ed,
      customer_id: created.id,
      site_location: created.site_location || ed.site_location || '',
    }));
    setQuickCustOpen(false);
    setQuickCust({ name: '', designation: '', phone: '', company_or_site: '', site_location: '' });
  };

  const filtered = useMemo(() => {
    return works.filter((w) => {
      const matchSt = statusFilter === 'All' || w.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        w.work_number.toLowerCase().includes(q) ||
        w.title.toLowerCase().includes(q) ||
        w.site_location.toLowerCase().includes(q) ||
        (w.customer_name || '').toLowerCase().includes(q) ||
        (w.order_details || '').toLowerCase().includes(q);
      return matchSt && matchQ;
    });
  }, [works, statusFilter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-cyan-400" /> New Works &amp; Installation Orders
          </h1>
          <p className="text-sm text-slate-400">
            Track new works with location, customer, order details &amp; dates — directly connected to Invoices, Labour, Expenses &amp; Gallery.
          </p>
        </div>
        <button
          onClick={() => {
            setEditing({
              ...emptyWork(),
              customer_id: customers[0]?.id,
              site_location: customers[0]?.site_location || customers[0]?.address || '',
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> Add New Work
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search work #, customer, location, order details..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
        >
          <option value="All">All Statuses</option>
          {WORK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Works Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((w) => (
          <div
            key={w.id}
            className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-cyan-400">{w.work_number}</span>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full border ${statusBadgeClass(w.status)}`}>
                      {w.status}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white mt-1">{w.title}</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setEditing(w);
                      setModalOpen(true);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(w.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-xs text-slate-300 space-y-1">
                <p className="font-semibold text-white">
                  Customer: {w.customer_name} <span className="text-slate-400 font-normal">({w.customer_phone})</span>
                </p>
                <p className="flex items-start gap-1.5 text-slate-400">
                  <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>{w.site_location}</span>
                </p>
                {w.order_details && <p className="text-slate-400 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">{w.order_details}</p>}
                {w.systems_planned && (
                  <p className="text-cyan-300/90 text-[11px]">
                    <span className="font-semibold">Systems:</span> {w.systems_planned}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-slate-400">
                <div className="bg-slate-950/50 rounded-lg p-2 border border-slate-800/70">
                  <div className="flex items-center gap-1 text-slate-500">
                    <Calendar className="w-3 h-3" /> Order Date
                  </div>
                  <div className="font-semibold text-slate-200 mt-0.5">{w.order_date}</div>
                </div>
                <div className="bg-slate-950/50 rounded-lg p-2 border border-slate-800/70">
                  <div className="text-slate-500">Scheduled / Done</div>
                  <div className="font-semibold text-slate-200 mt-0.5">
                    {w.completion_date || w.scheduled_date || '—'}
                  </div>
                </div>
                <div className="bg-slate-950/50 rounded-lg p-2 border border-slate-800/70">
                  <div className="text-slate-500">Est. / Labour</div>
                  <div className="font-semibold text-white mt-0.5">
                    {formatMoney(w.estimated_amount, sym)}
                    {w.labour_charge > 0 && (
                      <span className="text-amber-300 block text-[10px]">Lab: {formatMoney(w.labour_charge, sym)}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Connected Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <div className="text-[11px] text-slate-400">
                {w.technician_name && <span>Tech: <strong className="text-slate-200">{w.technician_name}</strong> • </span>}
                <span>Exp: {formatMoney(w.total_expenses || 0, sym)}</span>
                {(w.labour_pending || 0) > 0 && (
                  <span className="text-amber-300"> • Lab Due: {formatMoney(w.labour_pending, sym)}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {w.invoice_id ? (
                  <button
                    onClick={() => onOpenInvoice(w.invoice_id!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> {w.invoice_number}
                  </button>
                ) : (
                  <button
                    onClick={() => onCreateInvoiceFromWork(w)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> Create Invoice
                  </button>
                )}
                <button
                  onClick={() => onAddExpenseForWork(w)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-medium cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" /> Expense
                </button>
                <button
                  onClick={() => onUploadMediaForWork(w)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-medium cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Media ({w.media_count || 0})
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Work Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing.id ? `Edit Work Order ${editing.work_number}` : 'New CCTV Work Order'}
        subtitle="Customer, installation location, order details, dates, and technician labour"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between mb-1">
                <label className="text-xs text-slate-400">Customer *</label>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen(true)}
                  className="text-[11px] text-cyan-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" /> Quick Add
                </button>
              </div>
              <select
                required
                value={editing.customer_id || ''}
                onChange={(e) => {
                  const cid = Number(e.target.value);
                  const c = customers.find((x) => x.id === cid);
                  setEditing({
                    ...editing,
                    customer_id: cid,
                    site_location: c?.site_location || c?.address || editing.site_location || '',
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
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
              <label className="block text-xs text-slate-400 mb-1">Work Status</label>
              <select
                value={editing.status || 'New Order'}
                onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                {WORK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Work Title / Summary *</label>
              <input
                type="text"
                required
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="e.g., 8-Camera IP PoE Warehouse Installation"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Site / Installation Location *</label>
              <input
                type="text"
                required
                value={editing.site_location || ''}
                onChange={(e) => setEditing({ ...editing, site_location: e.target.value })}
                placeholder="Full address, landmark, floors..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Order Details</label>
              <textarea
                rows={2}
                value={editing.order_details || ''}
                onChange={(e) => setEditing({ ...editing, order_details: e.target.value })}
                placeholder="Requirements, cable routing, camera angles, viewing monitor details..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Systems Planned / Items List</label>
              <input
                type="text"
                value={editing.systems_planned || ''}
                onChange={(e) => setEditing({ ...editing, systems_planned: e.target.value })}
                placeholder="e.g., 4x 5MP ColorVu, 1x 4CH DVR, 1TB HDD, 90m 3+1 Cable"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Order Date *</label>
              <input
                type="date"
                required
                value={editing.order_date || todayISO()}
                onChange={(e) => setEditing({ ...editing, order_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Scheduled Installation Date</label>
              <input
                type="date"
                value={editing.scheduled_date || ''}
                onChange={(e) => setEditing({ ...editing, scheduled_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Completion Date</label>
              <input
                type="date"
                value={editing.completion_date || ''}
                onChange={(e) => setEditing({ ...editing, completion_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Estimated Order Value ({sym})</label>
              <input
                type="number"
                step="0.01"
                value={editing.estimated_amount ?? 0}
                onChange={(e) => setEditing({ ...editing, estimated_amount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Assigned Technician</label>
              <input
                type="text"
                value={editing.technician_name || ''}
                onChange={(e) => setEditing({ ...editing, technician_name: e.target.value })}
                placeholder="Technician / team name"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Agreed Labour Charge ({sym}) <span className="text-amber-400">(links to Labour Pendings)</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={editing.labour_charge ?? 0}
                onChange={(e) => setEditing({ ...editing, labour_charge: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Work Completed Notes</label>
              <textarea
                rows={2}
                value={editing.work_completed_notes || ''}
                onChange={(e) => setEditing({ ...editing, work_completed_notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Save Work Order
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
            placeholder="Phone *"
            value={quickCust.phone}
            onChange={(e) => setQuickCust({ ...quickCust, phone: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Customer Business / Site Name (Optional)"
            value={quickCust.company_or_site}
            onChange={(e) => setQuickCust({ ...quickCust, company_or_site: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Site Location"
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
