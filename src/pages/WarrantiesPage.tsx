import React, { useEffect, useMemo, useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import type { WarrantyRecord } from '../types';
import { todayISO } from '../utils';

interface WarrantiesPageProps {
  onOpenInvoice: (id: number) => void;
}

export const WarrantiesPage: React.FC<WarrantiesPageProps> = ({ onOpenInvoice }) => {
  const [records, setRecords] = useState<WarrantyRecord[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');

  useEffect(() => {
    api.getWarranties().then(setRecords);
  }, []);

  const today = todayISO();

  const getStatus = (expiry: string) => {
    if (!expiry) return 'Not Set';
    if (expiry < today) return 'Expired';
    const diffDays = (new Date(expiry).getTime() - new Date(today).getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays <= 60) return 'Expiring Soon';
    return 'Active';
  };

  const filtered = useMemo(() => {
    return records.filter((r) => {
      const st = getStatus(r.warranty_expiry);
      const matchSt = filterStatus === 'All' || st === filterStatus;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        r.customer_name.toLowerCase().includes(q) ||
        r.item_name.toLowerCase().includes(q) ||
        (r.model || '').toLowerCase().includes(q) ||
        (r.serial_no || '').toLowerCase().includes(q) ||
        r.invoice_number.toLowerCase().includes(q) ||
        (r.site_location || '').toLowerCase().includes(q);
      return matchSt && matchQ;
    });
  }, [records, filterStatus, search]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-cyan-400" /> Work Completed, Warranties &amp; Guarantees
        </h1>
        <p className="text-sm text-slate-400">
          Every installed CCTV camera, DVR, NVR, hard disk, PoE switch &amp; cable from invoices with serial numbers and warranty/guarantee coverage.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search customer, item, model, serial number, invoice #, or site..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
        >
          <option value="All">All Warranties</option>
          <option value="Active">Active</option>
          <option value="Expiring Soon">Expiring Soon (60d)</option>
          <option value="Expired">Expired</option>
        </select>
      </div>

      {/* Mobile Warranty Cards */}
      <div className="md:hidden space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
            No matching warranty records found.
          </div>
        ) : (
          filtered.map((r) => {
            const st = getStatus(r.warranty_expiry);
            return (
              <div key={r.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-sm">
                      {r.quantity} {r.unit} × {r.item_name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {r.category}
                      {r.model ? ` • ${r.model}` : ''}
                      {r.serial_no ? ` • S/N: ${r.serial_no}` : ''}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] border ${
                      st === 'Active'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : st === 'Expiring Soon'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : st === 'Expired'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {st}
                  </span>
                </div>

                <div className="text-xs text-slate-300">
                  <span className="font-medium text-white">{r.customer_name}</span>
                  {(r.site_location || r.customer_phone) && (
                    <span className="text-slate-400"> • {r.site_location || r.customer_phone}</span>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs space-y-1">
                  <div className="text-slate-300">
                    <span className="text-slate-500">Warranty:</span> {r.warranty || r.overall_warranty || '—'}
                  </div>
                  {(r.guarantee || r.overall_guarantee) && (
                    <div className="text-slate-400">
                      <span className="text-slate-500">Guarantee:</span> {r.guarantee || r.overall_guarantee}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    onClick={() => onOpenInvoice(r.invoice_id!)}
                    className="min-h-[36px] px-3 rounded-xl bg-cyan-500/15 text-cyan-300 font-bold cursor-pointer"
                  >
                    {r.invoice_number}
                  </button>
                  <div className="text-right text-slate-400">
                    <div>Installed: {r.completion_date || r.invoice_date}</div>
                    <div>Valid till: <span className="text-slate-200 font-medium">{r.warranty_expiry || '—'}</span></div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Warranties Table */}
      <div className="hidden md:block bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
              <tr>
                <th className="py-3 px-4">Installed Item &amp; Serial</th>
                <th className="py-3 px-4">Customer &amp; Site</th>
                <th className="py-3 px-4">Invoice &amp; Completed Date</th>
                <th className="py-3 px-4">Warranty &amp; Guarantee</th>
                <th className="py-3 px-4 text-center">Valid Till</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((r) => {
                const st = getStatus(r.warranty_expiry);
                return (
                  <tr key={r.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">
                        {r.quantity} {r.unit} × {r.item_name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {r.category}
                        {r.model ? ` • ${r.model}` : ''}
                        {r.serial_no ? ` • S/N: ${r.serial_no}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{r.customer_name}</div>
                      <div className="text-xs text-slate-400">{r.site_location || r.customer_phone}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <button
                        onClick={() => onOpenInvoice(r.invoice_id!)}
                        className="font-bold text-cyan-400 hover:underline cursor-pointer"
                      >
                        {r.invoice_number}
                      </button>
                      <div className="text-slate-400">{r.completion_date || r.invoice_date}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">
                      <div>{r.warranty || r.overall_warranty || '—'}</div>
                      <div className="text-slate-500">{r.guarantee || r.overall_guarantee || ''}</div>
                    </td>
                    <td className="py-3 px-4 text-center text-xs">
                      <div className="text-slate-200 font-medium">{r.warranty_expiry || '—'}</div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] border ${
                          st === 'Active'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : st === 'Expiring Soon'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : st === 'Expired'
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {st}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
