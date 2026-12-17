import React, { useEffect, useMemo, useState } from 'react';
import { Film, Image as ImageIcon, Maximize2, Plus, Search, Trash2, Upload } from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import {
  GALLERY_STAGES,
  type Customer,
  type GalleryMedia,
  type Invoice,
  type WorkOrder,
} from '../types';
import { formatFileSize } from '../utils';

interface GalleryPageProps {
  initialPrefill?: { customer_id?: number; work_id?: number; invoice_id?: number } | null;
  startUpload?: boolean;
  onConsumeTriggers?: () => void;
}

export const GalleryPage: React.FC<GalleryPageProps> = ({
  initialPrefill,
  startUpload,
  onConsumeTriggers,
}) => {
  const [media, setMedia] = useState<GalleryMedia[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [works, setWorks] = useState<WorkOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [stageFilter, setStageFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<FileList | null>(null);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    customer_id: '',
    work_id: '',
    invoice_id: '',
    stage: 'Completed Setup',
    notes: '',
  });

  const [previewItem, setPreviewItem] = useState<GalleryMedia | null>(null);

  const load = async () => {
    const [m, c, w, inv] = await Promise.all([
      api.getGallery(),
      api.getCustomers(),
      api.getWorks(),
      api.getInvoices(),
    ]);
    setMedia(m);
    setCustomers(c);
    setWorks(w);
    setInvoices(inv);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (initialPrefill || startUpload) {
      setUploadForm({
        title: '',
        customer_id: initialPrefill?.customer_id ? String(initialPrefill.customer_id) : '',
        work_id: initialPrefill?.work_id ? String(initialPrefill.work_id) : '',
        invoice_id: initialPrefill?.invoice_id ? String(initialPrefill.invoice_id) : '',
        stage: 'Completed Setup',
        notes: '',
      });
      setFiles(null);
      setUploadOpen(true);
      onConsumeTriggers?.();
    }
  }, [initialPrefill, startUpload]);

  const filtered = useMemo(() => {
    return media.filter((m) => {
      const matchType = typeFilter === 'all' || m.media_type === typeFilter;
      const matchStage = stageFilter === 'All' || m.stage === stageFilter;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        m.title.toLowerCase().includes(q) ||
        (m.customer_name || '').toLowerCase().includes(q) ||
        (m.work_number || '').toLowerCase().includes(q) ||
        (m.invoice_number || '').toLowerCase().includes(q);
      return matchType && matchStage && matchQ;
    });
  }, [media, typeFilter, stageFilter, search]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!files || files.length === 0) return alert('Please select at least one photo or video.');
    setUploading(true);
    try {
      const fd = new FormData();
      for (let i = 0; i < files.length; i++) {
        fd.append('files', files[i]);
      }
      fd.append('title', uploadForm.title);
      fd.append('customer_id', uploadForm.customer_id);
      fd.append('work_id', uploadForm.work_id);
      fd.append('invoice_id', uploadForm.invoice_id);
      fd.append('stage', uploadForm.stage);
      fd.append('notes', uploadForm.notes);

      await api.uploadGallery(fd);
      setUploadOpen(false);
      setFiles(null);
      load();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this media file?')) return;
    await api.deleteGalleryItem(id);
    if (previewItem?.id === id) setPreviewItem(null);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-cyan-400" /> Installation Gallery (Photos &amp; Videos)
          </h1>
          <p className="text-sm text-slate-400">
            Upload site photos, camera angle screenshots, cabling progress &amp; DVR/NVR demo videos linked to Customers, Works &amp; Invoices.
          </p>
        </div>
        <button
          onClick={() => {
            setUploadForm({ title: '', customer_id: '', work_id: '', invoice_id: '', stage: 'Completed Setup', notes: '' });
            setFiles(null);
            setUploadOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> Upload Photos / Videos
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by title, customer, work #, or invoice #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:border-cyan-500 focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl">
          {(['all', 'image', 'video'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                typeFilter === t ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t === 'all' ? 'All Media' : `${t}s`}
            </button>
          ))}
        </div>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
        >
          <option value="All">All Stages</option>
          {GALLERY_STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Media Grid */}
      {filtered.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Upload className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-slate-400 text-sm">No photos or videos uploaded yet.</p>
          <button
            onClick={() => setUploadOpen(true)}
            className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Upload First Site Media
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((m) => (
            <div
              key={m.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col group"
            >
              <div
                onClick={() => setPreviewItem(m)}
                className="relative h-48 bg-slate-950 cursor-pointer overflow-hidden"
              >
                {m.media_type === 'video' ? (
                  <video src={m.file_path} className="w-full h-full object-cover" muted />
                ) : (
                  <img src={m.file_path} alt={m.title} className="w-full h-full object-cover group-hover:scale-105 transition" />
                )}
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/80 text-[10px] font-bold text-white flex items-center gap-1">
                  {m.media_type === 'video' ? <Film className="w-3 h-3 text-amber-400" /> : <ImageIcon className="w-3 h-3 text-cyan-400" />}
                  {m.stage}
                </div>
                <div className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-950/80 text-white opacity-0 group-hover:opacity-100 transition">
                  <Maximize2 className="w-3.5 h-3.5" />
                </div>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-white text-sm line-clamp-1">{m.title}</h3>
                  <div className="text-xs text-slate-400 mt-0.5 space-y-0.5">
                    {m.customer_name && <div>Customer: {m.customer_name}</div>}
                    {(m.work_number || m.invoice_number) && (
                      <div className="text-cyan-400">
                        {m.work_number ? `Work ${m.work_number}` : ''}
                        {m.work_number && m.invoice_number ? ' • ' : ''}
                        {m.invoice_number ? `Inv ${m.invoice_number}` : ''}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-[11px] text-slate-500">
                  <span>{formatFileSize(m.file_size)}</span>
                  <button
                    onClick={() => handleDelete(m.id)}
                    className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Site Images / Videos"
        subtitle="Attach installation photos or CCTV test videos to a customer, work order, or invoice"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="border-2 border-dashed border-slate-700 rounded-2xl p-6 text-center bg-slate-950/60">
            <Upload className="w-8 h-8 text-cyan-400 mx-auto mb-2" />
            <label className="cursor-pointer">
              <span className="text-sm font-semibold text-cyan-400 hover:underline">
                Choose Image or Video Files
              </span>
              <input
                type="file"
                multiple
                accept="image/*,video/*"
                onChange={(e) => setFiles(e.target.files)}
                className="hidden"
              />
            </label>
            <p className="text-xs text-slate-500 mt-1">Supports JPG, PNG, WebP, MP4, MOV, WebM (up to 150MB)</p>
            {files && files.length > 0 && (
              <div className="mt-3 text-xs text-emerald-400 font-semibold">
                {files.length} file(s) selected:{' '}
                {Array.from(files)
                  .map((f) => f.name)
                  .join(', ')}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Title / Caption</label>
              <input
                type="text"
                value={uploadForm.title}
                onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                placeholder="e.g., Main Gate Camera Night View"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Installation Stage</label>
              <select
                value={uploadForm.stage}
                onChange={(e) => setUploadForm({ ...uploadForm, stage: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                {GALLERY_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Customer (Optional)</label>
              <select
                value={uploadForm.customer_id}
                onChange={(e) => setUploadForm({ ...uploadForm, customer_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                <option value="">-- None --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Work Order (Optional)</label>
              <select
                value={uploadForm.work_id}
                onChange={(e) => {
                  const w = works.find((x) => String(x.id) === e.target.value);
                  setUploadForm({
                    ...uploadForm,
                    work_id: e.target.value,
                    customer_id: w ? String(w.customer_id) : uploadForm.customer_id,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              >
                <option value="">-- None --</option>
                {works.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.work_number} — {w.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Invoice (Optional)</label>
              <select
                value={uploadForm.invoice_id}
                onChange={(e) => {
                  const inv = invoices.find((x) => String(x.id) === e.target.value);
                  setUploadForm({
                    ...uploadForm,
                    invoice_id: e.target.value,
                    customer_id: inv ? String(inv.customer_id) : uploadForm.customer_id,
                    work_id: inv?.work_id ? String(inv.work_id) : uploadForm.work_id,
                  });
                }}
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
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Notes</label>
              <input
                type="text"
                value={uploadForm.notes}
                onChange={(e) => setUploadForm({ ...uploadForm, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUploadOpen(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm">
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : 'Upload Media'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Lightbox Preview Modal */}
      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title || 'Media Preview'}
        subtitle={`${previewItem?.stage || ''} ${previewItem?.customer_name ? `• ${previewItem.customer_name}` : ''}`}
        maxWidth="max-w-4xl"
      >
        {previewItem && (
          <div className="space-y-3">
            <div className="rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-[65vh]">
              {previewItem.media_type === 'video' ? (
                <video src={previewItem.file_path} controls autoPlay className="max-h-[65vh] w-full" />
              ) : (
                <img src={previewItem.file_path} alt={previewItem.title} className="max-h-[65vh] object-contain" />
              )}
            </div>
            {previewItem.notes && <p className="text-xs text-slate-300">{previewItem.notes}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
};
