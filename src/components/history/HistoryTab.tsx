import { useMemo, useState } from 'react';
import {
  Clock,
  Droplets,
  Flame,
  Fuel,
  Gauge,
  Pencil,
  Trash2,
} from 'lucide-react';
import { GASOLINE_LEVEL_STEPS, NGV_STATUS_LABELS } from '../../constants';
import type { DashboardMetrics, LogEntry } from '../../types';
import { NgvLedBar } from '../dashboard/NgvLedBar';

export interface HistoryTabProps {
  entries: readonly LogEntry[];
  metrics: DashboardMetrics;
  onEditEntry: (entry: LogEntry) => void;
  onDeleteEntry: (id: string) => void;
}

type PeriodScope = 'month' | 'all';
type EntryFilter = 'all' | 'checkin' | 'refuel_ngv' | 'refuel_gasoline';

const FILTER_OPTIONS: readonly { id: EntryFilter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'checkin', label: 'เช็คอิน' },
  { id: 'refuel_ngv', label: 'เติมแก๊ส' },
  { id: 'refuel_gasoline', label: 'เติมน้ำมัน' },
];

function formatDateTimeTh(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function formatMoney(value: number): string {
  return value.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatGasolineNeedle(level: number): string {
  const match = GASOLINE_LEVEL_STEPS.find(
    (s) => Math.abs(s.value - level) < 0.001
  );
  if (match) return match.label;
  return `${Math.round(level * 100)}%`;
}

function sortNewestFirst(entries: readonly LogEntry[]): LogEntry[] {
  return [...entries].sort((a, b) => {
    if (b.odometerKm !== a.odometerKm) return b.odometerKm - a.odometerKm;
    const tsCmp = b.timestamp.localeCompare(a.timestamp);
    if (tsCmp !== 0) return tsCmp;
    return b.id.localeCompare(a.id);
  });
}

export function HistoryTab({
  entries,
  metrics,
  onEditEntry,
  onDeleteEntry,
}: HistoryTabProps) {
  const [period, setPeriod] = useState<PeriodScope>('month');
  const [filter, setFilter] = useState<EntryFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary =
    period === 'month' ? metrics.thisMonthSummary : metrics.allTimeSummary;

  const sortedEntries = useMemo(() => sortNewestFirst(entries), [entries]);

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return sortedEntries;
    return sortedEntries.filter((entry) => entry.type === filter);
  }, [sortedEntries, filter]);

  const counts = useMemo(() => {
    let checkin = 0;
    let ngv = 0;
    let gasoline = 0;
    for (const e of entries) {
      if (e.type === 'checkin') checkin += 1;
      else if (e.type === 'refuel_ngv') ngv += 1;
      else if (e.type === 'refuel_gasoline') gasoline += 1;
    }
    return {
      all: entries.length,
      checkin,
      refuel_ngv: ngv,
      refuel_gasoline: gasoline,
    };
  }, [entries]);

  return (
    <div className="space-y-4 pb-6">
      {/* Period Summary Card */}
      <section
        aria-label="สรุปค่าใช้จ่ายและระยะทาง"
        className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-100">สรุปค่าใช้จ่าย</h2>
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1">
            <button
              type="button"
              aria-pressed={period === 'month'}
              onClick={() => setPeriod('month')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                period === 'month'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              เดือนนี้
            </button>
            <button
              type="button"
              aria-pressed={period === 'all'}
              onClick={() => setPeriod('all')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                period === 'all'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              ทั้งหมด
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 divide-x divide-slate-800 rounded-xl border border-slate-800/80 bg-slate-950/70 py-3">
          <div className="px-2 text-center">
            <div className="text-[11px] text-slate-400">จ่ายรวม</div>
            <div className="mt-0.5 tabular-nums text-base font-bold text-emerald-300">
              {formatMoney(summary.totalSpent)} บ.
            </div>
          </div>
          <div className="px-2 text-center">
            <div className="text-[11px] text-slate-400">ระยะทางรวม</div>
            <div className="mt-0.5 tabular-nums text-base font-bold text-slate-100">
              {Math.round(summary.totalKmTracked).toLocaleString('th-TH')} กม.
            </div>
          </div>
          <div className="px-2 text-center">
            <div className="text-[11px] text-slate-400">เฉลี่ยต่อ กม.</div>
            <div className="mt-0.5 tabular-nums text-base font-bold text-amber-300">
              {summary.avgCostPerKm !== null
                ? `${summary.avgCostPerKm.toFixed(2)} บาท/กม.`
                : '—'}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="tabular-nums">
            NGV: {formatMoney(summary.totalNgvSpent)} บ. ({summary.totalNgvKg.toFixed(1)} กก.)
          </span>
          <span className="tabular-nums">
            น้ำมัน: {formatMoney(summary.totalGasolineSpent)} บ. (
            {summary.totalGasolineLiters.toFixed(1)} ลิตร)
          </span>
        </div>
      </section>

      {/* Filter Chips */}
      <section aria-label="ตัวกรองประเภทประวัติ" className="flex flex-wrap gap-2">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(opt.id)}
              className={`min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              {opt.label}{' '}
              <span className="tabular-nums opacity-75">({counts[opt.id]})</span>
            </button>
          );
        })}
      </section>

      {/* Timeline List */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-slate-300">
            {entries.length === 0
              ? 'ยังไม่มีประวัติการบันทึก'
              : 'ไม่พบรายการในหมวดหมู่นี้'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {entries.length === 0
              ? 'เริ่มบันทึกเช็คอินไมล์หรือเติมแก๊สได้จากหน้าหลัก'
              : 'ลองเปลี่ยนตัวกรองเพื่อดูรายการทั้งหมด'}
          </p>
        </div>
      ) : (
        <div className="space-y-3" aria-label="รายการประวัติ">
          {filteredEntries.map((entry) => {
            const deltaKm = metrics.entryDeltaKmById[entry.id] ?? 0;
            const isConfirmingDelete = confirmDeleteId === entry.id;

            return (
              <article
                key={entry.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-sm"
              >
                {/* Header row: Type badge + Date/Time */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {entry.type === 'checkin' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                        <Gauge className="h-3.5 w-3.5" />
                        <span>เช็คอิน</span>
                      </span>
                    )}
                    {entry.type === 'refuel_ngv' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                        <Flame className="h-3.5 w-3.5" />
                        <span>เติมแก๊ส NGV</span>
                      </span>
                    )}
                    {entry.type === 'refuel_gasoline' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                        <Fuel className="h-3.5 w-3.5" />
                        <span>เติมน้ำมัน</span>
                      </span>
                    )}

                    {/* Fuel mode badge for checkin */}
                    {entry.type === 'checkin' && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          entry.fuelMode === 'gasoline'
                            ? 'bg-orange-500/15 text-orange-200'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {entry.fuelMode === 'gasoline' ? 'วิ่งน้ำมัน' : 'วิ่งแก๊ส'}
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <Clock className="h-3 w-3" />
                    <span>{formatDateTimeTh(entry.timestamp)}</span>
                  </span>
                </div>

                {/* Odometer & Delta */}
                <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="tabular-nums text-lg font-bold text-slate-100">
                    {entry.odometerKm.toLocaleString('th-TH')} กม.
                  </div>
                  {deltaKm > 0 && (
                    <span className="rounded-lg bg-slate-800/90 px-2 py-0.5 tabular-nums text-xs font-semibold text-emerald-300">
                      +{Math.round(deltaKm).toLocaleString('th-TH')} กม.
                    </span>
                  )}
                </div>

                {/* Entry Body */}
                <div className="mt-2.5 space-y-1.5 text-sm text-slate-300">
                  {entry.type === 'checkin' && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <NgvLedBar status={entry.ngvStatus} compact />
                      <span className="text-xs font-medium text-slate-200">
                        {NGV_STATUS_LABELS[entry.ngvStatus]}
                      </span>
                      {entry.gasolineLevel !== undefined && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/10 px-2 py-0.5 text-xs text-sky-300">
                          <Droplets className="h-3 w-3" />
                          <span>เข็มน้ำมัน {formatGasolineNeedle(entry.gasolineLevel)}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {entry.type === 'refuel_ngv' && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                        <span className="font-bold text-amber-300">
                          {entry.ngvKg.toFixed(2)} กก.
                        </span>
                        <span className="font-semibold text-slate-100">
                          {formatMoney(entry.totalCost)} บาท
                        </span>
                        <span className="text-xs text-slate-400">
                          ({entry.pricePerKg.toFixed(2)} บ./กก.)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <NgvLedBar status={entry.ngvStatusAfter} compact />
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                          {entry.isFullFill ? 'เติมเต็มตัดหัวจ่าย' : 'เติมบางส่วน'}
                        </span>
                        {entry.gasolineKmBeforeFill !== undefined &&
                          entry.gasolineKmBeforeFill > 0 && (
                            <span className="rounded bg-orange-500/15 px-2 py-0.5 text-[11px] text-orange-200">
                              วิ่งน้ำมันก่อนเติม {entry.gasolineKmBeforeFill} กม.
                            </span>
                          )}
                      </div>
                    </div>
                  )}

                  {entry.type === 'refuel_gasoline' && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                        <span className="font-bold text-sky-300">
                          {entry.liters.toFixed(2)} ลิตร
                        </span>
                        <span className="font-semibold text-slate-100">
                          {formatMoney(entry.totalCost)} บาท
                        </span>
                        <span className="text-xs text-slate-400">
                          ({entry.pricePerLiter.toFixed(2)} บ./ลิตร)
                        </span>
                      </div>
                      {entry.gasolineLevelAfter !== undefined && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/10 px-2 py-0.5 text-xs text-sky-300">
                          <Droplets className="h-3 w-3" />
                          <span>
                            เข็มน้ำมันหลังเติม{' '}
                            {formatGasolineNeedle(entry.gasolineLevelAfter)}
                          </span>
                        </span>
                      )}
                    </div>
                  )}

                  {entry.note && (
                    <p className="rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-400">
                      หมายเหตุ: {entry.note}
                    </p>
                  )}
                </div>

                {/* Action row: Edit & Confirmable Delete */}
                <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-800/80 pt-3">
                  {isConfirmingDelete ? (
                    <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2">
                      <span className="text-xs font-medium text-red-200">
                        ยืนยันลบรายการนี้หรือไม่?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteEntry(entry.id);
                          }}
                          className="min-h-[34px] rounded-lg bg-red-500 px-3 py-1 text-xs font-bold text-white hover:bg-red-400"
                        >
                          ยืนยันลบ
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>แก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>ลบ</span>
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
