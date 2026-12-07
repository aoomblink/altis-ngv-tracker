import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Gauge, X } from 'lucide-react';
import { GASOLINE_LEVEL_STEPS, NGV_STATUS_LABELS } from '../../constants';
import type { CheckinEntry, FuelMode, NgvStatus } from '../../types';
import { NgvLedBar } from '../dashboard/NgvLedBar';

export interface CheckinModalProps {
  open: boolean;
  latestOdometerKm: number | null;
  initialEntry?: CheckinEntry | null;
  onClose: () => void;
  onSave: (entry: Omit<CheckinEntry, 'id'> & { id?: string }) => void;
}

const ALL_NGV_STATUSES: readonly NgvStatus[] = ['4', '3', '2', '1', 'red', 'empty'];

function parseNonNegativeNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function CheckinModal({
  open,
  latestOdometerKm,
  initialEntry = null,
  onClose,
  onSave,
}: CheckinModalProps) {
  const [odometerText, setOdometerText] = useState('');
  const [ngvStatus, setNgvStatus] = useState<NgvStatus>('4');
  const [fuelMode, setFuelMode] = useState<FuelMode>('ngv');
  const [gasolineLevel, setGasolineLevel] = useState<number | undefined>(undefined);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialEntry) {
      setOdometerText(String(initialEntry.odometerKm));
      setNgvStatus(initialEntry.ngvStatus);
      setFuelMode(initialEntry.fuelMode);
      setGasolineLevel(initialEntry.gasolineLevel);
      setNote(initialEntry.note ?? '');
    } else {
      setOdometerText('');
      setNgvStatus('4');
      setFuelMode('ngv');
      setGasolineLevel(undefined);
      setNote('');
    }
    setError(null);
  }, [open, initialEntry]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const parsedOdo = parseNonNegativeNumber(odometerText);
  const isLowerThanLatest =
    parsedOdo !== null && latestOdometerKm !== null && parsedOdo < latestOdometerKm;

  const handleSelectNgvStatus = (status: NgvStatus) => {
    setNgvStatus(status);
    if (status === 'empty') {
      setFuelMode('gasoline');
    } else {
      setFuelMode('ngv');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const odo = parseNonNegativeNumber(odometerText);
    if (odo === null) {
      setError('กรุณากรอกเลขไมล์ปัจจุบันให้ถูกต้อง (0 ขึ้นไป)');
      return;
    }

    const trimmedNote = note.trim();
    const payload: Omit<CheckinEntry, 'id'> & { id?: string } = {
      ...(initialEntry ? { id: initialEntry.id } : {}),
      type: 'checkin',
      timestamp: initialEntry?.timestamp ?? new Date().toISOString(),
      odometerKm: odo,
      ngvStatus,
      fuelMode: ngvStatus === 'empty' ? 'gasoline' : fuelMode,
      ...(gasolineLevel !== undefined ? { gasolineLevel } : {}),
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };

    onSave(payload);
  };

  const isEdit = Boolean(initialEntry);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkin-modal-title"
        className="safe-bottom max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gauge className="h-5 w-5 text-emerald-400" />
            <h2 id="checkin-modal-title" className="text-lg font-bold text-slate-100">
              {isEdit ? 'แก้ไขเช็คอิน' : 'อัพเดตไมล์ / ไฟแก๊ส'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Odometer */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="checkin-odometer"
                className="block text-sm font-semibold text-slate-200"
              >
                เลขไมล์ปัจจุบัน (กม.)
              </label>
              {latestOdometerKm !== null && (
                <span className="tabular-nums text-xs text-slate-400">
                  ล่าสุด {latestOdometerKm.toLocaleString('th-TH')} กม.
                </span>
              )}
            </div>
            <input
              id="checkin-odometer"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={odometerText}
              onChange={(e) => {
                setOdometerText(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                latestOdometerKm !== null
                  ? `เช่น ${(latestOdometerKm + 20).toString()}`
                  : 'เช่น 185000'
              }
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 tabular-nums text-lg font-semibold text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            {isLowerThanLatest && (
              <div
                role="alert"
                className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  เลขไมล์น้อยกว่าครั้งล่าสุด ({latestOdometerKm.toLocaleString('th-TH')} กม.)
                  — สามารถบันทึกย้อนหลังได้
                </span>
              </div>
            )}
          </div>

          {/* 6-state NGV LED Selector */}
          <div>
            <span className="block text-sm font-semibold text-slate-200">
              สถานะไฟแก๊ส NGV ตอนนี้
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ALL_NGV_STATUSES.map((status) => {
                const selected = ngvStatus === status;
                const isEmptyOption = status === 'empty';
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectNgvStatus(status)}
                    className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                      selected
                        ? isEmptyOption
                          ? 'border-red-400 bg-red-500/20 text-red-100 ring-2 ring-red-400/40'
                          : 'border-emerald-400 bg-emerald-500/20 text-emerald-100 ring-2 ring-emerald-400/40'
                        : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <NgvLedBar status={status} compact />
                    <span>{NGV_STATUS_LABELS[status]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Fuel Mode Toggle */}
          <div>
            <span className="block text-sm font-semibold text-slate-200">
              เชื้อเพลิงที่กำลังใช้วิ่ง
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={fuelMode === 'ngv'}
                disabled={ngvStatus === 'empty'}
                onClick={() => setFuelMode('ngv')}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                  fuelMode === 'ngv'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-950/70 text-slate-400'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                วิ่งแก๊ส NGV
              </button>
              <button
                type="button"
                aria-pressed={fuelMode === 'gasoline'}
                onClick={() => setFuelMode('gasoline')}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                  fuelMode === 'gasoline'
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-950/70 text-slate-400'
                }`}
              >
                วิ่งน้ำมัน
              </button>
            </div>
            {ngvStatus !== 'empty' && fuelMode === 'gasoline' && (
              <p className="mt-1.5 text-xs text-amber-300">
                โหมดสลับวิ่งน้ำมันชั่วคราว — ระบบจะพักยอดแก๊สคงเหลือไว้และหักระยะจากน้ำมันแทน
              </p>
            )}
          </div>

          {/* 9-step Gasoline Needle Chips */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-200">
                ระดับเข็มน้ำมัน (ไม่บังคับ)
              </span>
              {gasolineLevel !== undefined && (
                <button
                  type="button"
                  onClick={() => setGasolineLevel(undefined)}
                  className="text-xs text-slate-400 underline hover:text-slate-200"
                >
                  ล้างค่า
                </button>
              )}
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-9">
              {GASOLINE_LEVEL_STEPS.map((step) => {
                const selected = gasolineLevel === step.value;
                return (
                  <button
                    key={step.label}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setGasolineLevel(selected ? undefined : step.value)
                    }
                    className={`min-h-[40px] rounded-lg border px-1.5 py-1.5 tabular-nums text-xs font-semibold transition ${
                      selected
                        ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                        : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {step.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note */}
          <div>
            <label
              htmlFor="checkin-note"
              className="block text-sm font-semibold text-slate-200"
            >
              หมายเหตุ (ไม่บังคับ)
            </label>
            <input
              id="checkin-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น รถติดหนัก, สลับวิ่งน้ำมันขึ้นเขา"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-400">
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-[2] rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md hover:bg-emerald-400"
            >
              {isEdit ? 'บันทึกการแก้ไข' : 'บันทึกเช็คอิน'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
