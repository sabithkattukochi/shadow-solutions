import React from 'react';
import { Ruler } from 'lucide-react';
import { isCableMeterItem } from '../utils';

interface CableMeterInputsProps {
  item: {
    unit?: string;
    category?: string;
    quantity: number;
    cable_start?: number | null;
    cable_end?: number | null;
  };
  onChange: (patch: { cable_start?: number | null; cable_end?: number | null }) => void;
}

export const CableMeterInputs: React.FC<CableMeterInputsProps> = ({ item, onChange }) => {
  if (!isCableMeterItem(item)) return null;

  const hasBoth =
    item.cable_start !== null &&
    item.cable_start !== undefined &&
    item.cable_end !== null &&
    item.cable_end !== undefined;

  return (
    <div className="md:col-span-12 flex flex-wrap items-center gap-2 bg-cyan-500/5 border border-cyan-500/20 rounded-lg px-2.5 py-1.5 text-[11px]">
      <span className="inline-flex items-center gap-1 font-semibold text-cyan-300">
        <Ruler className="w-3.5 h-3.5" /> Cable Meter Reading:
      </span>
      <div className="flex items-center gap-1.5">
        <label className="text-slate-400">Start Point</label>
        <input
          type="number"
          step="0.01"
          placeholder="e.g. 120"
          value={item.cable_start ?? ''}
          onChange={(e) =>
            onChange({
              cable_start: e.target.value === '' ? null : Number(e.target.value),
            })
          }
          className="w-24 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white"
        />
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-slate-400">End Point</label>
        <input
          type="number"
          step="0.01"
          placeholder="e.g. 185"
          value={item.cable_end ?? ''}
          onChange={(e) =>
            onChange({
              cable_end: e.target.value === '' ? null : Number(e.target.value),
            })
          }
          className="w-24 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white"
        />
      </div>
      {hasBoth ? (
        <span className="text-emerald-400 font-semibold">
          = {item.quantity} {item.unit || 'mtr'} calculated
        </span>
      ) : (
        <span className="text-slate-500">Enter start &amp; end meter mark to auto-calculate Qty</span>
      )}
    </div>
  );
};
