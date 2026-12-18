export function formatMoney(amount: number | undefined | null, symbol = '₹'): string {
  const num = Number(amount) || 0;
  return `${symbol}${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addYearsISO(dateStr: string, years: number): string {
  const base = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setFullYear(base.getFullYear() + years);
  return base.toISOString().slice(0, 10);
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Paid':
    case 'Completed':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Partial':
    case 'In Progress':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'Site Survey':
    case 'New Order':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'Pending':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    case 'Cancelled':
      return 'bg-slate-500/20 text-slate-400 border-slate-600/40';
    default:
      return 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isCableMeterItem(item: { unit?: string; category?: string }): boolean {
  const unit = (item.unit || '').trim().toLowerCase();
  return (
    unit === 'mtr' ||
    unit === 'm' ||
    unit === 'meter' ||
    unit === 'meters' ||
    item.category === 'CCTV Cable' ||
    item.category === 'Network Cable'
  );
}

export function applyItemPatchWithCableMeter<
  T extends {
    quantity: number;
    unit_price: number;
    line_total: number;
    cable_start?: number | null;
    cable_end?: number | null;
  },
>(item: T, patch: Partial<T>): T {
  const next = { ...item, ...patch };
  const start = next.cable_start;
  const end = next.cable_end;
  if (
    ('cable_start' in patch || 'cable_end' in patch) &&
    start !== null &&
    start !== undefined &&
    end !== null &&
    end !== undefined &&
    Number.isFinite(Number(start)) &&
    Number.isFinite(Number(end))
  ) {
    next.quantity = Number(Math.abs(Number(end) - Number(start)).toFixed(2));
  }
  next.line_total = Number(((Number(next.quantity) || 0) * (Number(next.unit_price) || 0)).toFixed(2));
  return next;
}

export function printWithTitle(docTitle: string): void {
  const prevTitle = document.title;
  document.title = docTitle;
  const restore = () => {
    document.title = prevTitle;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
  // Fallback for browsers where afterprint doesn't fire
  setTimeout(restore, 1500);
}
