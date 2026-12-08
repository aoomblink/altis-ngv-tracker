import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Flame, X } from 'lucide-react';
import { NGV_ACTIVE_LED_ORDER, NGV_STATUS_LABELS } from '../../constants';
import type {
  FuelMode,
  NgvActiveLedStatus,
  RefuelNgvEntry,
  VehicleSettings,
} from '../../types';
import { NgvLedBar } from '../dashboard/NgvLedBar';

export interface NgvRefuelModalProps {
  open: boolean;
  latestOdometerKm: number | null;
  currentFuelMode: FuelMode;
  settings: VehicleSettings;
  initialEntry?: RefuelNgvEntry | null;
  onClose: () => void;
  onSave: (entry: Omit<RefuelNgvEntry, 'id'> & { id?: string }) => void;
}

function parseNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatRounded2(value: number): string {
  return String(Number(value.toFixed(2)));
}

function formatRounded3(value: number): string {
  return String(Number(value.toFixed(3)));
}

export function NgvRefuelModal({
  open,
  latestOdometerKm,
  currentFuelMode,
  settings,
  initialEntry = null,
  onClose,
  onSave,
}: NgvRefuelModalProps) {
  const [odometerText, setOdometerText] = useState('');
  const [ngvKgText, setNgvKgText] = useState('');
  const [pricePerKgText, setPricePerKgText] = useState('');
  const [totalCostText, setTotalCostText] = useState('');
  const [isFullFill, setIsFullFill] = useState(true);
  const [ngvStatusAfter, setNgvStatusAfter] = useState<NgvActiveLedStatus>('4');
  const [gasolineKmBeforeText, setGasolineKmBeforeText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialEntry) {
      setOdometerText(String(initialEntry.odometerKm));
      setNgvKgText(String(initialEntry.ngvKg));
      setPricePerKgText(String(initialEntry.pricePerKg));
      setTotalCostText(String(initialEntry.totalCost));
      setIsFullFill(initialEntry.isFullFill);
      setNgvStatusAfter(initialEntry.ngvStatusAfter);
      setGasolineKmBeforeText(
        initialEntry.gasolineKmBeforeFill !== undefined
          ? String(initialEntry.gasolineKmBeforeFill)
          : ''
      );
      setNote(initialEntry.note ?? '');
    } else {
      setOdometerText('');
      setNgvKgText('');
      setPricePerKgText(String(settings.ngvPricePerKg));
      setTotalCostText('');
      setIsFullFill(true);
      setNgvStatusAfter('4');
      setGasolineKmBeforeText('');
      setNote('');
    }
    setError(null);
  }, [open, initialEntry, settings.ngvPricePerKg]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const parsedOdo = parseNumber(odometerText);
  const isLowerThanLatest =
    parsedOdo !== null &&
    parsedOdo >= 0 &&
    latestOdometerKm !== null &&
    parsedOdo < latestOdometerKm;

  const showGasolineKmField =
    currentFuelMode === 'ngv' ||
    (initialEntry !== null && initialEntry.gasolineKmBeforeFill !== undefined);

  const handleKgChange = (nextKgText: string) => {
    setNgvKgText(nextKgText);
    if (error) setError(null);
    const kg = parseNumber(nextKgText);
    const price = parseNumber(pricePerKgText);
    if (kg !== null && kg > 0 && price !== null && price > 0) {
      setTotalCostText(formatRounded2(kg * price));
    }
  };

  const handleTotalCostChange = (nextTotalText: string) => {
    setTotalCostText(nextTotalText);
    if (error) setError(null);
    const total = parseNumber(nextTotalText);
    const price = parseNumber(pricePerKgText);
    if (total !== null && total > 0 && price !== null && price > 0) {
      setNgvKgText(formatRounded3(total / price));
    }
  };

  const handlePriceChange = (nextPriceText: string) => {
    setPricePerKgText(nextPriceText);
    if (error) setError(null);
    const kg = parseNumber(ngvKgText);
    const total = parseNumber(totalCostText);
    const price = parseNumber(nextPriceText);
    if (price !== null && price > 0) {
      if (kg !== null && kg > 0) {
        setTotalCostText(formatRounded2(kg * price));
      } else if (total !== null && total > 0) {
        setNgvKgText(formatRounded3(total / price));
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const odo = parseNumber(odometerText);
    const kg = parseNumber(ngvKgText);
    const price = parseNumber(pricePerKgText);
    const total = parseNumber(totalCostText);

    if (odo === null || odo < 0) {
      setError('กรุณากรอกเลขไมล์ตอนเติมให้ถูกต้อง (0 ขึ้นไป)');
      return;
    }
    if (kg === null || kg <= 0) {
      setError('กรุณากรอกจำนวนแก๊สที่เติม (มากกว่า 0 กก.)');
      return;
    }
    if (price === null || price <= 0) {
      setError('กรุณากรอกราคาแก๊สต่อ กก. ให้ถูกต้อง');
      return;
    }
    if (total === null || total <= 0) {
      setError('กรุณากรอกราคารวมให้ถูกต้อง');
      return;
    }

    let gasolineKmBeforeFill: number | undefined;
    if (showGasolineKmField && gasolineKmBeforeText.trim() !== '') {
      const gasKm = parseNumber(gasolineKmBeforeText);
      if (gasKm === null || gasKm < 0) {
        setError('ระยะทางวิ่งน้ำมันก่อนเติมต้องเป็นตัวเลข 0 ขึ้นไป');
        return;
      }
      if (gasKm > 0) {
        gasolineKmBeforeFill = gasKm;
      }
    }

    const trimmedNote = note.trim();
    const payload: Omit<RefuelNgvEntry, 'id'> & { id?: string } = {
      ...(initialEntry ? { id: initialEntry.id } : {}),
      type: 'refuel_ngv',
      timestamp: initialEntry?.timestamp ?? new Date().toISOString(),
      odometerKm: odo,
      ngvKg: kg,
      pricePerKg: price,
      totalCost: total,
      isFullFill,
      ngvStatusAfter,
      ...(gasolineKmBeforeFill !== undefined ? { gasolineKmBeforeFill } : {}),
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
        aria-labelledby="ngv-modal-title"
        className="safe-bottom max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-amber-400" />
            <h2 id="ngv-modal-title" className="text-lg font-bold text-slate-100">
              {isEdit ? 'แก้ไขการเติมแก๊ส NGV' : 'เติมแก๊ส NGV'}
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
                htmlFor="ngv-odometer"
                className="block text-sm font-semibold text-slate-200"
              >
                เลขไมล์ตอนเติม (กม.)
              </label>
              {latestOdometerKm !== null && (
                <span className="tabular-nums text-xs text-slate-400">
                  ล่าสุด {latestOdometerKm.toLocaleString('th-TH')} กม.
                </span>
              )}
            </div>
            <input
              id="ngv-odometer"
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
                  ? `เช่น ${(latestOdometerKm + 100).toString()}`
                  : 'เช่น 185000'
              }
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 tabular-nums text-lg font-semibold text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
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

          {/* Kg + Price/Kg + Total Cost */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ngv-kg"
                className="block text-sm font-semibold text-slate-200"
              >
                จำนวนแก๊สที่เติม (กก.)
              </label>
              <input
                id="ngv-kg"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={ngvKgText}
                onChange={(e) => handleKgChange(e.target.value)}
                placeholder="เช่น 10.5"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 tabular-nums text-base font-semibold text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ngv-price"
                className="block text-sm font-semibold text-slate-200"
              >
                ราคาแก๊ส (บาท/กก.)
              </label>
              <input
                id="ngv-price"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={pricePerKgText}
                onChange={(e) => handlePriceChange(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 tabular-nums text-base font-semibold text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ngv-total"
              className="block text-sm font-semibold text-slate-200"
            >
              ราคารวม (บาท)
            </label>
            <input
              id="ngv-total"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={totalCostText}
              onChange={(e) => handleTotalCostChange(e.target.value)}
              placeholder="กรอกยอดเงินเพื่อคำนวณ กก. อัตโนมัติได้"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 tabular-nums text-base font-semibold text-amber-300 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {/* Full cutoff toggle */}
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <input
              type="checkbox"
              checked={isFullFill}
              onChange={(e) => setIsFullFill(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-slate-600 accent-amber-400"
            />
            <span className="text-sm">
              <span className="block font-semibold text-slate-100">
                เติมเต็มตัดหัวจ่าย
              </span>
              <span className="block text-xs text-slate-400">
                เปิดไว้ถ้าเติมจนหัวจ่ายตัด (แม้ได้ 9–11 กก.) • ปิดถ้าเติมแค่บางส่วน
              </span>
            </span>
          </label>

          {/* NGV Status After Fill */}
          <div>
            <span className="block text-sm font-semibold text-slate-200">
              ระดับไฟแก๊สหลังเติม
            </span>
            <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {NGV_ACTIVE_LED_ORDER.map((status) => {
                const selected = ngvStatusAfter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setNgvStatusAfter(status)}
                    className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-1.5 text-[11px] font-semibold transition ${
                      selected
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <NgvLedBar status={status} compact />
                    <span className="truncate">{NGV_STATUS_LABELS[status]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Gasoline Km Before Fill (only when previously in NGV mode or editing) */}
          {showGasolineKmField && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <label
                htmlFor="ngv-gasoline-km-before"
                className="block text-sm font-semibold text-slate-200"
              >
                วิ่งน้ำมันก่อนเติมกี่ กม. (ไม่บังคับ)
              </label>
              <p className="mt-0.5 text-xs text-slate-400">
                เผื่อกรณีแก๊สหมดกลางทางแล้วลืมเช็คอินก่อนถึงปั๊ม เพื่อให้คำนวณ กม./กก. แม่นยำ
              </p>
              <input
                id="ngv-gasoline-km-before"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={gasolineKmBeforeText}
                onChange={(e) => {
                  setGasolineKmBeforeText(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="เว้นว่างหากไม่ได้วิ่งน้ำมัน"
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 tabular-nums text-sm font-semibold text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}

          {/* Note */}
          <div>
            <label
              htmlFor="ngv-note"
              className="block text-sm font-semibold text-slate-200"
            >
              หมายเหตุ (ไม่บังคับ)
            </label>
            <input
              id="ngv-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น ปั๊ม ปตท. แรงดันดี"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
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
              className="min-h-[48px] flex-[2] rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md hover:bg-amber-300"
            >
              {isEdit ? 'บันทึกการแก้ไข' : 'บันทึกการเติมแก๊ส'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
