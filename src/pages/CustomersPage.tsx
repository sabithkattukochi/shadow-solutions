import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Eye, MapPin, Phone, Plus, Search, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import type { CompanySettings, Customer } from '../types';
import { formatMoney, statusBadgeClass } from '../utils';

interface CustomersPageProps {
  settings: CompanySettings;
  onOpenInvoice: (id: number) => void;
}

const emptyCustomer = (): Partial<Customer> => ({
  name: '',
  designation: '',
  company_or_site: '',
  phone: '',
  alt_phone: '',
  email: '',
  address: '',
  site_location: '',
  notes: '',
});

export const CustomersPage: React.FC<CustomersPageProps> = ({ settings, onOpenInvoice }) => {
  const sym = settings.currency_symbol || '₹';
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Customer>>(emptyCustomer());
  const [detail, setDetail] = useState<any | null>(null);

  const load = () => api.getCustomers().then(setCustomers);

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.company_or_site || '').toLowerCase().includes(q) ||
        (c.site_location || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing.id) {
      await api.updateCustomer(editing.id, editing);
    } else {
      await api.createCustomer(editing);
    }
    setModalOpen(false);
    setEditing(emptyCustomer());
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this customer?')) return;
    try {
      await api.deleteCustomer(id);
      load();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const openDetail = async (id: number) => {
    const res = await api.getCustomerDetail(id);
    setDetail(res);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" /> Customers &amp; Site Accounts
          </h1>
          <p className="text-sm text-slate-400">
            View customer profiles connected to their Work Orders, Invoices, Payment History, Pending Balances, and Site Gallery.
          </p>
        </div>
        <button
          onClick={() => {
            setEditing(emptyCustomer());
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Customer
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search customer name, phone, company, or site location..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((c) => (
          <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white text-base">{c.name}</h3>
                  {c.designation && <p className="text-xs text-slate-300">{c.designation}</p>}
                  {c.company_or_site && <p className="text-xs text-cyan-400 font-medium">{c.company_or_site}</p>}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openDetail(c.id)}
                    title="View Connected History"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      setEditing(c);
                      setModalOpen(true);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(c.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-xs text-slate-400 space-y-1">
                <p className="flex items-center gap-1.5 text-slate-200">
                  <Phone className="w-3.5 h-3.5 text-cyan-400" /> {c.phone}
                  {c.alt_phone ? ` / ${c.alt_phone}` : ''}
                </p>
                {(c.site_location || c.address) && (
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    <span>{c.site_location || c.address}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800 text-xs">
              <div>
                <div className="text-slate-500 text-[10px]">Billed</div>
                <div className="font-bold text-white">{formatMoney(c.total_billed, sym)}</div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">Pending</div>
                <div className={`font-bold ${(c.pending_balance || 0) > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {formatMoney(c.pending_balance, sym)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-500 text-[10px]">Records</div>
                <div className="text-slate-300">
                  {c.works_count}W • {c.invoices_count}I • {c.media_count}M
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing.id ? 'Edit Customer' : 'Add Customer'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Customer Designation</label>
              <input
                type="text"
                value={editing.designation || ''}
                onChange={(e) => setEditing({ ...editing, designation: e.target.value })}
                placeholder="e.g., Owner, Manager, Director"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Customer Business / Site Name (Optional)</label>
              <input
                type="text"
                value={editing.company_or_site || ''}
                onChange={(e) => setEditing({ ...editing, company_or_site: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Phone *</label>
              <input
                type="text"
                required
                value={editing.phone || ''}
                onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Alternate Phone</label>
              <input
                type="text"
                value={editing.alt_phone || ''}
                onChange={(e) => setEditing({ ...editing, alt_phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={editing.email || ''}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Billing Address</label>
              <input
                type="text"
                value={editing.address || ''}
                onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Installation Site Location</label>
              <input
                type="text"
                value={editing.site_location || ''}
                onChange={(e) => setEditing({ ...editing, site_location: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Notes</label>
              <textarea
                rows={2}
                value={editing.notes || ''}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm">
              Save Customer
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer 360 Detail Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.customer?.name || 'Customer Details'}
        subtitle={`${detail?.customer?.company_or_site || ''} • ${detail?.customer?.phone || ''}`}
        maxWidth="max-w-4xl"
      >
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                <h4 className="font-bold text-white mb-2">Invoices ({detail.invoices.length})</h4>
                <div className="space-y-2">
                  {detail.invoices.map((inv: any) => (
                    <div
                      key={inv.id}
                      onClick={() => {
                        setDetail(null);
                        onOpenInvoice(inv.id);
                      }}
                      className="flex justify-between items-center p-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-cyan-500/40 cursor-pointer"
                    >
                      <div>
                        <span className="font-bold text-cyan-400">{inv.invoice_number}</span>
                        <span className="text-slate-400 ml-2">{inv.invoice_date}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{formatMoney(inv.grand_total, sym)}</span>
                        <span className={`px-2 py-0.5 rounded-full border ${statusBadgeClass(inv.payment_status)}`}>
                          {inv.payment_status}
                        </span>
                      </div>
                    </div>
                  ))}
                  {detail.invoices.length === 0 && <p className="text-slate-500">No invoices yet.</p>}
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                <h4 className="font-bold text-white mb-2">Work Orders ({detail.works.length})</h4>
                <div className="space-y-2">
                  {detail.works.map((w: any) => (
                    <div key={w.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                      <div className="flex justify-between">
                        <span className="font-bold text-sky-400">{w.work_number}</span>
                        <span className={`px-2 py-0.5 rounded-full border ${statusBadgeClass(w.status)}`}>{w.status}</span>
                      </div>
                      <div className="text-white font-medium mt-0.5">{w.title}</div>
                      <div className="text-slate-400">{w.site_location}</div>
                    </div>
                  ))}
                  {detail.works.length === 0 && <p className="text-slate-500">No work orders yet.</p>}
                </div>
              </div>
            </div>

            {detail.media.length > 0 && (
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                <h4 className="font-bold text-white mb-2">Site Photos &amp; Videos ({detail.media.length})</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {detail.media.map((m: any) => (
                    <a
                      key={m.id}
                      href={m.file_path}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg overflow-hidden border border-slate-800 bg-slate-900 block"
                    >
                      {m.media_type === 'video' ? (
                        <video src={m.file_path} className="w-full h-24 object-cover" />
                      ) : (
                        <img src={m.file_path} alt={m.title} className="w-full h-24 object-cover" />
                      )}
                      <div className="p-1.5 text-[11px] text-slate-300 truncate">{m.title}</div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
