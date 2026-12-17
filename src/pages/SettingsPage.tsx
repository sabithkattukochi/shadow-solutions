import React, { useState } from 'react';
import { Building2, Check, QrCode, Trash2, Upload } from 'lucide-react';
import { api } from '../api';
import type { CompanySettings } from '../types';

interface SettingsPageProps {
  settings: CompanySettings;
  onUpdated: (s: CompanySettings) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ settings, onUpdated }) => {
  const [form, setForm] = useState<CompanySettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const updated = await api.updateSettings(form);
      setForm(updated);
      onUpdated(updated);
      setSavedMsg('Company settings & branding saved successfully.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const updated = await api.uploadLogo(file);
      setForm(updated);
      onUpdated(updated);
      setSavedMsg('Company logo uploaded.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRemoveLogo = async () => {
    const updated = await api.deleteLogo();
    setForm(updated);
    onUpdated(updated);
  };

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const updated = await api.uploadQr(file);
      setForm(updated);
      onUpdated(updated);
      setSavedMsg('Payment QR code uploaded.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRemoveQr = async () => {
    const updated = await api.deleteQr();
    setForm(updated);
    onUpdated(updated);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Building2 className="w-5 h-5 text-cyan-400" /> Shadow Solutions — Branding, Logo &amp; QR Settings
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure your company logo, payment QR code (shown on invoices when needed), contact info, and default warranty/terms.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-sm">{error}</div>
      )}
      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-sm flex items-center gap-2">
          <Check className="w-4 h-4" /> {savedMsg}
        </div>
      )}

      {/* Logo & QR Code Upload Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-white">Company Logo</h2>
              <p className="text-xs text-slate-400">Appears in the app header &amp; printable invoices</p>
            </div>
            {form.logo_path && (
              <button
                type="button"
                onClick={handleRemoveLogo}
                className="text-xs text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
              {form.logo_path ? (
                <img src={form.logo_path} alt="Company Logo" className="w-full h-full object-contain p-1.5 bg-white" />
              ) : (
                <span className="text-xs text-slate-500 text-center px-2">No Logo Uploaded</span>
              )}
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium border border-slate-700 cursor-pointer transition">
              <Upload className="w-4 h-4 text-cyan-400" />
              <span>Upload Logo (PNG/JPG)</span>
              <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
            </label>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-white flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-cyan-400" /> Payment QR Code
              </h2>
              <p className="text-xs text-slate-400">UPI / GPay / Bank QR displayed on invoices if enabled</p>
            </div>
            {form.qr_code_path && (
              <button
                type="button"
                onClick={handleRemoveQr}
                className="text-xs text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
              {form.qr_code_path ? (
                <img src={form.qr_code_path} alt="Payment QR" className="w-full h-full object-contain p-1.5 bg-white" />
              ) : (
                <span className="text-xs text-slate-500 text-center px-2">No QR Uploaded</span>
              )}
            </div>
            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium border border-slate-700 cursor-pointer transition">
                <Upload className="w-4 h-4 text-cyan-400" />
                <span>Upload QR Image</span>
                <input type="file" accept="image/*" onChange={handleUploadQr} className="hidden" />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.show_qr_by_default)}
                  onChange={(e) => setForm({ ...form, show_qr_by_default: e.target.checked ? 1 : 0 })}
                  className="rounded border-slate-600 accent-cyan-500"
                />
                Include QR code on new invoices by default
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Company Info Form */}
      <form onSubmit={handleSave} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Company Name</label>
            <input
              type="text"
              required
              value={form.company_name}
              onChange={(e) => setForm({ ...form, company_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Tagline</label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Alternate Phone</label>
            <input
              type="text"
              value={form.alt_phone}
              onChange={(e) => setForm({ ...form, alt_phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">GST / Tax ID</label>
            <input
              type="text"
              value={form.tax_id}
              onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
              placeholder="Optional GSTIN / Registration No"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1">Office Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={form.invoice_prefix}
              onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Quotation Prefix</label>
            <input
              type="text"
              value={form.quotation_prefix || 'SS-QTN-'}
              onChange={(e) => setForm({ ...form, quotation_prefix: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Work Order Prefix</label>
            <input
              type="text"
              value={form.work_prefix}
              onChange={(e) => setForm({ ...form, work_prefix: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Currency Symbol</label>
            <input
              type="text"
              value={form.currency_symbol}
              onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">QR Caption Label</label>
            <input
              type="text"
              value={form.qr_label}
              onChange={(e) => setForm({ ...form, qr_label: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1">Bank / UPI Payment Details</label>
            <textarea
              rows={2}
              value={form.bank_details}
              onChange={(e) => setForm({ ...form, bank_details: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1">Default Warranty Note</label>
            <textarea
              rows={2}
              value={form.default_warranty_note}
              onChange={(e) => setForm({ ...form, default_warranty_note: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1">Default Invoice Terms &amp; Conditions</label>
            <textarea
              rows={3}
              value={form.default_terms}
              onChange={(e) => setForm({ ...form, default_terms: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
