import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Fuel, X } from 'lucide-react';
import { GASOLINE_LEVEL_STEPS } from '../../constants';
import type { RefuelGasolineEntry, VehicleSettings } from '../../types';

export interface GasolineRefuelModalProps {
  open: boolean;
  latestOdometerKm: number | null;
  settings: VehicleSettings;
  initialEntry?: RefuelGasolineEntry | null;
  onClose: () => void;
  onSave: (entry: Omit<RefuelGasolineEntry, 'id'> & { id?: string }) => void;
}

type TriField = 'totalCost' | 'pricePerLiter' | 'liters';

function parseNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatRounded2(value: number): string {
  return String(Number(value.toFixed(2)));
}

export function GasolineRefuelModal({
  open,
  latestOdometerKm,
  settings,
  initialEntry = null,
  onClose,
  onSave,
}: GasolineRefuelModalProps) {
  const [odometerText, setOdometerText] = useState('');
  const [totalCostText, setTotalCostText] = useState('');
  const [pricePerLiterText, setPricePerLiterText] = useState('');
  const [litersText, setLitersText] = useState('');
  const [manualOrder, setManualOrder] = useState<TriField[]>(['pricePerLiter']);
  const [gasolineLevelAfter, setGasolineLevelAfter] = useState<number | undefined>(
    undefined
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialEntry) {
      setOdometerText(String(initialEntry.odometerKm));
      setTotalCostText(String(initialEntry.totalCost));
      setPricePerLiterText(String(initialEntry.pricePerLiter));
      setLitersText(String(initialEntry.liters));
      setManualOrder(['totalCost', 'pricePerLiter']);
      setGasolineLevelAfter(initialEntry.gasolineLevelAfter);
      setNote(initialEntry.note ?? '');
    } else {
      setOdometerText('');
      setTotalCostText('');
      setPricePerLiterText(String(settings.gasolinePricePerLiter));
      setLitersText('');
      setManualOrder(['pricePerLiter']);
      setGasolineLevelAfter(undefined);
      setNote('');
    }
    setError(null);
  }, [open, initialEntry, settings.gasolinePricePerLiter]);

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

  const handleTriFieldChange = (field: TriField, nextRaw: string) => {
    if (error) setError(null);

    const nextValues: Record<TriField, string> = {
      totalCost: field === 'totalCost' ? nextRaw : totalCostText,
      pricePerLiter: field === 'pricePerLiter' ? nextRaw : pricePerLiterText,
      liters: field === 'liters' ? nextRaw : litersText,
    };

    const parsedCurrent = parseNumber(nextRaw);
    const nextOrder: TriField[] =
      parsedCurrent !== null && parsedCurrent > 0
        ? [field, ...manualOrder.filter((f) => f !== field)]
        : manualOrder.filter((f) => f !== field);

    setManualOrder(nextOrder);

    if (parsedCurrent !== null && parsedCurrent > 0) {
      // Find the most recently manually edited partner field with a positive value
      const partner = nextOrder.find((f) => {
        if (f === field) return false;
        const val = parseNumber(nextValues[f]);
        return val !== null && val > 0;
      });

      if (partner) {
        const pair = new Set<TriField>([field, partner]);
        const target = (['totalCost', 'pricePerLiter', 'liters'] as const).find(
          (f) => !pair.has(f)
        );

        const total = parseNumber(nextValues.totalCost);
        const price = parseNumber(nextValues.pricePerLiter);
        const liters = parseNumber(nextValues.liters);

        if (target === 'liters' && total !== null && price !== null && price > 0) {
          nextValues.liters = formatRounded2(total / price);
        } else if (
          target === 'pricePerLiter' &&
          total !== null &&
          liters !== null &&
          liters > 0
        ) {
          nextValues.pricePerLiter = formatRounded2(total / liters);
        } else if (
          target === 'totalCost' &&
          liters !== null &&
          price !== null
        ) {
          nextValues.totalCost = formatRounded2(liters * price);
        }
      }
    }

    setTotalCostText(nextValues.totalCost);
    setPricePerLiterText(nextValues.pricePerLiter);
    setLitersText(nextValues.liters);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const odo = parseNumber(odometerText);
    const total = parseNumber(totalCostText);
    const price = parseNumber(pricePerLiterText);
    const liters = parseNumber(litersText);

    if (odo === null || odo < 0) {
      setError('กรุณากรอกเลขไมล์ตอนเติมให้ถูกต้อง (0 ขึ้นไป)');
      return;
    }
    if (total === null || total <= 0) {
      setError('กรุณากรอกราคารวม (บาท) ให้ถูกต้อง');
      return;
    }
    if (price === null || price <= 0) {
      setError('กรุณากรอกราคาน้ำมันต่อลิตรให้ถูกต้อง');
      return;
    }
    if (liters === null || liters <= 0) {
      setError('กรุณากรอกจำนวนลิตรให้ถูกต้อง');
      return;
    }

    const trimmedNote = note.trim();
    const payload: Omit<RefuelGasolineEntry, 'id'> & { id?: string } = {
      ...(initialEntry ? { id: initialEntry.id } : {}),
      type: 'refuel_gasoline',
      timestamp: initialEntry?.timestamp ?? new Date().toISOString(),
      odometerKm: odo,
      liters,
      pricePerLiter: price,
      totalCost: total,
      ...(gasolineLevelAfter !== undefined ? { gasolineLevelAfter } : {}),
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
        aria-labelledby="gasoline-modal-title"
        className="safe-bottom max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Fuel className="h-5 w-5 text-sky-400" />
            <h2 id="gasoline-modal-title" className="text-lg font-bold text-slate-100">
              {isEdit ? 'แก้ไขการเติมน้ำมัน' : 'เติมน้ำมัน'}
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
                htmlFor="gas-odometer"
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
              id="gas-odometer"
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
                  ? `เช่น ${(latestOdometerKm + 50).toString()}`
                  : 'เช่น 185000'
              }
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 tabular-nums text-lg font-semibold text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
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

          {/* 2-of-3 Auto-calc fields */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
            <p className="text-xs text-slate-400">
              กรอก 2 ช่องใดก็ได้ ระบบจะคำนวณช่องที่ 3 ให้อัตโนมัติ
            </p>

            <div className="mt-2.5 space-y-3">
              <div>
                <label
                  htmlFor="gas-total"
                  className="block text-sm font-semibold text-slate-200"
                >
                  ราคารวม (บาท)
                </label>
                <input
                  id="gas-total"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={totalCostText}
                  onChange={(e) => handleTriFieldChange('totalCost', e.target.value)}
                  placeholder="เช่น 500"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 tabular-nums text-base font-semibold text-sky-300 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="gas-price"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    ราคาน้ำมัน (บาท/ลิตร)
                  </label>
                  <input
                    id="gas-price"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={pricePerLiterText}
                    onChange={(e) =>
                      handleTriFieldChange('pricePerLiter', e.target.value)
                    }
                    placeholder="เช่น 36.00"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 tabular-nums text-base font-semibold text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="gas-liters"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    จำนวนลิตร
                  </label>
                  <input
                    id="gas-liters"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={litersText}
                    onChange={(e) => handleTriFieldChange('liters', e.target.value)}
                    placeholder="คำนวณอัตโนมัติ"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 tabular-nums text-base font-semibold text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Optional 9-step Needle After Fill */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-200">
                ระดับเข็มน้ำมันหลังเติม (ไม่บังคับ)
              </span>
              {gasolineLevelAfter !== undefined && (
                <button
                  type="button"
                  onClick={() => setGasolineLevelAfter(undefined)}
                  className="text-xs text-slate-400 underline hover:text-slate-200"
                >
                  ล้างค่า
                </button>
              )}
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-9">
              {GASOLINE_LEVEL_STEPS.map((step) => {
                const selected = gasolineLevelAfter === step.value;
                return (
                  <button
                    key={step.label}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setGasolineLevelAfter(selected ? undefined : step.value)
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
              htmlFor="gas-note"
              className="block text-sm font-semibold text-slate-200"
            >
              หมายเหตุ (ไม่บังคับ)
            </label>
            <input
              id="gas-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น แก๊สโซฮอล์ 95"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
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
              className="min-h-[48px] flex-[2] rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md hover:bg-sky-300"
            >
              {isEdit ? 'บันทึกการแก้ไข' : 'บันทึกการเติมน้ำมัน'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
