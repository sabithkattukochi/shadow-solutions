import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Package, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import { CATALOG_CATEGORIES, type CatalogItem, type CompanySettings } from '../types';
import { formatMoney } from '../utils';

interface CatalogPageProps {
  settings: CompanySettings;
}

const emptyItem = (): Partial<CatalogItem> => ({
  name: '',
  model: '',
  category: 'CCTV Camera',
  unit: 'pcs',
  unit_price: 0,
  cost_price: 0,
  default_warranty: '2 Years Manufacturer Warranty',
  default_guarantee: '1 Year Replacement Guarantee',
  description: '',
  is_active: 1,
});

export const CatalogPage: React.FC<CatalogPageProps> = ({ settings }) => {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<CatalogItem>>(emptyItem());
  const sym = settings.currency_symbol || '₹';

  const load = () => api.getCatalog().then(setItems);

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      const matchCat = catFilter === 'All' || it.category === catFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        it.name.toLowerCase().includes(q) ||
        it.model.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [items, catFilter, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing.id) {
      await api.updateCatalogItem(editing.id, editing);
    } else {
      await api.createCatalogItem(editing);
    }
    setModalOpen(false);
    setEditing(emptyItem());
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this item from catalog?')) return;
    await api.deleteCatalogItem(id);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-cyan-400" /> CCTV Products, Cables &amp; Labour Catalog
          </h1>
          <p className="text-sm text-slate-400">
            Cameras, CCTV/Network cables, DVRs, NVRs, Hard Disks, PoE Switches, Camera Boxes, and Labour charges ready for invoices.
          </p>
        </div>
        <button
          onClick={() => {
            setEditing(emptyItem());
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Product / Labour
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by item name, model number, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
        >
          <option value="All">All Categories ({items.length})</option>
          {CATALOG_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Mobile Catalog Cards */}
      <div className="md:hidden space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
            No matching catalog items found.
          </div>
        ) : (
          filtered.map((it) => (
            <div key={it.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-white text-sm">{it.name}</div>
                  {it.model && <div className="text-xs text-cyan-400">Model: {it.model}</div>}
                  {it.description && <div className="text-xs text-slate-500 line-clamp-2 mt-0.5">{it.description}</div>}
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] font-medium shrink-0">
                  {it.category}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs">
                <div>
                  <div className="text-[10px] text-slate-500">Sell Rate</div>
                  <div className="font-bold text-white">{formatMoney(it.unit_price, sym)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Cost Price</div>
                  <div className="font-medium text-slate-400">{formatMoney(it.cost_price, sym)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Unit</div>
                  <div className="font-medium text-slate-300">{it.unit}</div>
                </div>
              </div>

              {(it.default_warranty || it.default_guarantee) && (
                <div className="text-xs text-slate-400">
                  {it.default_warranty && <span>Warranty: {it.default_warranty}</span>}
                  {it.default_warranty && it.default_guarantee && <span> • </span>}
                  {it.default_guarantee && <span>Guarantee: {it.default_guarantee}</span>}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setEditing(it);
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" /> Edit Item
                </button>
                <button
                  onClick={() => handleDelete(it.id)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl bg-slate-800 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Delete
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
                <th className="py-3 px-4">Item &amp; Model</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Unit</th>
                <th className="py-3 px-4 text-right">Sell Rate</th>
                <th className="py-3 px-4 text-right">Cost Price</th>
                <th className="py-3 px-4">Default Warranty / Guarantee</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((it) => (
                <tr key={it.id} className="hover:bg-slate-800/30">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{it.name}</div>
                    {it.model && <div className="text-xs text-cyan-400">Model: {it.model}</div>}
                    {it.description && <div className="text-xs text-slate-500 line-clamp-1">{it.description}</div>}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-xs font-medium">
                      {it.category}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-300">{it.unit}</td>
                  <td className="py-3 px-4 text-right font-bold text-white">{formatMoney(it.unit_price, sym)}</td>
                  <td className="py-3 px-4 text-right text-slate-400">{formatMoney(it.cost_price, sym)}</td>
                  <td className="py-3 px-4 text-xs text-slate-300">
                    <div>{it.default_warranty || '—'}</div>
                    <div className="text-slate-500">{it.default_guarantee || ''}</div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditing(it);
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(it.id)}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing.id ? 'Edit Catalog Item' : 'Add Catalog Item'}
        subtitle="Hardware, cables, storage, accessories, or labour rate"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Item Name *</label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g., 5MP ColorVu Bullet Camera"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Model / SKU</label>
              <input
                type="text"
                value={editing.model || ''}
                onChange={(e) => setEditing({ ...editing, model: e.target.value })}
                placeholder="e.g., DS-2CE10KF0T-FS"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Category *</label>
              <select
                value={editing.category || 'CCTV Camera'}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              >
                {CATALOG_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Unit</label>
              <input
                type="text"
                value={editing.unit || 'pcs'}
                onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                placeholder="pcs / mtr / box / coil / point / job"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Selling Price ({sym}) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={editing.unit_price ?? 0}
                onChange={(e) => setEditing({ ...editing, unit_price: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Purchase / Cost Price ({sym})</label>
              <input
                type="number"
                step="0.01"
                value={editing.cost_price ?? 0}
                onChange={(e) => setEditing({ ...editing, cost_price: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Default Warranty</label>
              <input
                type="text"
                value={editing.default_warranty || ''}
                onChange={(e) => setEditing({ ...editing, default_warranty: e.target.value })}
                placeholder="e.g., 2 Years Manufacturer Warranty"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Default Guarantee</label>
              <input
                type="text"
                value={editing.default_guarantee || ''}
                onChange={(e) => setEditing({ ...editing, default_guarantee: e.target.value })}
                placeholder="e.g., 1 Year Replacement Guarantee"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Description / Spec Notes</label>
              <textarea
                rows={2}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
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
              Save Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
