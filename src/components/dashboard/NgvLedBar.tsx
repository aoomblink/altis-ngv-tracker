import { AlertTriangle } from 'lucide-react';
import { NGV_STATUS_LABELS } from '../../constants';
import type { NgvStatus } from '../../types';

export interface NgvLedBarProps {
  status: NgvStatus;
  compact?: boolean;
}

const YELLOW_INDEXES = [1, 2, 3, 4] as const;

export function NgvLedBar({ status, compact = false }: NgvLedBarProps) {
  if (status === 'empty') {
    return (
      <span
        role="status"
        aria-label={`ไฟแก๊ส NGV: ${NGV_STATUS_LABELS.empty}`}
        className={`inline-flex items-center gap-1.5 rounded-full border border-red-500/60 bg-red-500/20 font-semibold text-red-200 shadow-[0_0_12px_rgba(239,68,68,0.28)] ${
          compact ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm'
        }`}
      >
        <AlertTriangle className={compact ? 'h-3.5 w-3.5 text-red-400' : 'h-4 w-4 text-red-400'} />
        <span>แก๊สหมด</span>
      </span>
    );
  }

  const litYellowCount = status === 'red' ? 0 : Number(status);
  const isRedLit = status === 'red';
  const dotSize = compact ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5';

  return (
    <div
      role="img"
      aria-label={`ไฟแก๊ส NGV: ${NGV_STATUS_LABELS[status]}`}
      className={`inline-flex items-center rounded-full border border-slate-700/80 bg-slate-950/90 shadow-inner ${
        compact ? 'gap-1.5 px-2.5 py-1' : 'gap-2 px-3.5 py-2'
      }`}
    >
      {/* Reserve red LED (left side, glows when near empty) */}
      <span
        data-led="red"
        data-lit={isRedLit ? 'true' : 'false'}
        className={`rounded-full transition-all ${dotSize} ${
          isRedLit
            ? 'bg-red-500 ring-2 ring-red-400/50 shadow-[0_0_10px_rgba(239,68,68,0.95)]'
            : 'border border-red-950/70 bg-slate-800/90'
        }`}
      />

      {/* 4 amber/yellow level LEDs */}
      {YELLOW_INDEXES.map((index) => {
        const isLit = index <= litYellowCount;
        return (
          <span
            key={index}
            data-led={`yellow-${index}`}
            data-lit={isLit ? 'true' : 'false'}
            className={`rounded-full transition-all ${dotSize} ${
              isLit
                ? 'bg-amber-400 ring-2 ring-amber-300/45 shadow-[0_0_10px_rgba(251,191,36,0.95)]'
                : 'border border-slate-700/80 bg-slate-800/90'
            }`}
          />
        );
      })}
    </div>
  );
}
