import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Flame,
  Fuel,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { calculateRefuelEstimate, calculateTripPlan } from '../../engine';
import type { DashboardMetrics, FuelMode, VehicleSettings } from '../../types';

export interface CalculatorTabProps {
  metrics: DashboardMetrics;
  settings: VehicleSettings;
}

type CalcMode = 'refuel' | 'trip';
type InputBasis = 'amount' | 'cost';

interface RefuelPreset {
  label: string;
  basis: InputBasis;
  value: string;
}

const NGV_PRESETS: readonly RefuelPreset[] = [
  { label: '9 กก.', basis: 'amount', value: '9' },
  { label: '10 กก.', basis: 'amount', value: '10' },
  { label: '11 กก.', basis: 'amount', value: '11' },
  { label: '200 บาท', basis: 'cost', value: '200' },
  { label: '250 บาท', basis: 'cost', value: '250' },
];

const GASOLINE_PRESETS: readonly RefuelPreset[] = [
  { label: '300 บาท', basis: 'cost', value: '300' },
  { label: '500 บาท', basis: 'cost', value: '500' },
  { label: '1,000 บาท', basis: 'cost', value: '1000' },
  { label: '10 ลิตร', basis: 'amount', value: '10' },
  { label: '20 ลิตร', basis: 'amount', value: '20' },
];

const TRIP_DISTANCE_PRESETS = ['50', '100', '200', '300'] as const;

function parsePositiveNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function CalculatorTab({ metrics, settings }: CalculatorTabProps) {
  const [mode, setMode] = useState<CalcMode>('refuel');
  const [fuel, setFuel] = useState<FuelMode>('ngv');
  const [basis, setBasis] = useState<InputBasis>('amount');
  const [inputValue, setInputValue] = useState<string>('10');
  const [tripDistance, setTripDistance] = useState<string>('100');

  const parsedValue = parsePositiveNumber(inputValue);
  const parsedDistance = parsePositiveNumber(tripDistance);

  const refuelResult = useMemo(
    () =>
      calculateRefuelEstimate(
        basis === 'amount'
          ? { fuel, amount: parsedValue }
          : { fuel, costThb: parsedValue },
        metrics,
        settings,
      ),
    [fuel, basis, parsedValue, metrics, settings],
  );

  const tripResult = useMemo(
    () => calculateTripPlan(parsedDistance, metrics, settings),
    [parsedDistance, metrics, settings],
  );

  const presets = fuel === 'ngv' ? NGV_PRESETS : GASOLINE_PRESETS;
  const unitLabel = fuel === 'ngv' ? 'กก.' : 'ลิตร';
  const ngvSourceLabel =
    metrics.effectiveNgvKmPerKg.source === 'real'
      ? `จากข้อมูลจริง ${metrics.effectiveNgvKmPerKg.sampleCount} รอบ`
      : 'ค่าตั้งต้น';

  function handleFuelSwitch(nextFuel: FuelMode) {
    setFuel(nextFuel);
    if (nextFuel === 'ngv') {
      setBasis('amount');
      setInputValue('10');
    } else {
      setBasis('cost');
      setInputValue('500');
    }
  }

  function handlePresetClick(preset: RefuelPreset) {
    setBasis(preset.basis);
    setInputValue(preset.value);
  }

  const ngvDiffKm = metrics.remainingNgvKm - parsedDistance;
  const combinedDiffKm =
    metrics.combinedRemainingKm !== null
      ? metrics.combinedRemainingKm - parsedDistance
      : null;

  return (
    <div className="space-y-4">
      {/* Header & Mode Switcher */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
        <div className="mb-2.5 flex items-center gap-2 px-1">
          <Calculator className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-200">
            คำนวณระยะทางและค่าใช้จ่าย
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setMode('refuel')}
            className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold transition ${
              mode === 'refuel'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-slate-800/80'
            }`}
          >
            เติมเท่านี้วิ่งได้กี่โล?
          </button>
          <button
            type="button"
            onClick={() => setMode('trip')}
            className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold transition ${
              mode === 'trip'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-slate-800/80'
            }`}
          >
            วางแผนระยะทาง
          </button>
        </div>

        {/* Live Rate Transparency Strip */}
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/70 px-3 py-2">
            <div className="flex items-center justify-between text-slate-400">
              <span>NGV ล่าสุด</span>
              <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                {ngvSourceLabel}
              </span>
            </div>
            <div className="mt-1 font-semibold text-slate-100 tabular-nums">
              {metrics.effectiveNgvKmPerKg.value.toFixed(1)} กม./กก.
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              {settings.ngvPricePerKg.toFixed(2)} บ./กก. •{' '}
              {metrics.ngvCostPerKm.toFixed(2)} บ./กม.
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-slate-950/70 px-3 py-2">
            <div className="flex items-center justify-between text-slate-400">
              <span>น้ำมันเบนซิน</span>
              <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                ตั้งค่าไว้
              </span>
            </div>
            <div className="mt-1 font-semibold text-slate-100 tabular-nums">
              {settings.gasolineKmPerL.toFixed(1)} กม./ลิตร
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              {settings.gasolinePricePerLiter.toFixed(2)} บ./ล. •{' '}
              {metrics.gasolineCostPerKm.toFixed(2)} บ./กม.
            </div>
          </div>
        </div>
      </div>

      {mode === 'refuel' ? (
        <div className="space-y-4">
          {/* Fuel & Basis Controls */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleFuelSwitch('ngv')}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition ${
                  fuel === 'ngv'
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Flame className="h-4 w-4" />
                แก๊ส NGV
              </button>
              <button
                type="button"
                onClick={() => handleFuelSwitch('gasoline')}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition ${
                  fuel === 'gasoline'
                    ? 'border-sky-400/70 bg-sky-500/15 text-sky-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Fuel className="h-4 w-4" />
                น้ำมันเบนซิน
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBasis('amount')}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                  basis === 'amount'
                    ? 'bg-slate-800 text-white ring-1 ring-slate-600'
                    : 'bg-slate-950 text-slate-400'
                }`}
              >
                ใส่จำนวน ({unitLabel})
              </button>
              <button
                type="button"
                onClick={() => setBasis('cost')}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                  basis === 'cost'
                    ? 'bg-slate-800 text-white ring-1 ring-slate-600'
                    : 'bg-slate-950 text-slate-400'
                }`}
              >
                ใส่จำนวนเงิน (บาท)
              </button>
            </div>

            <div>
              <label
                htmlFor="refuel-calc-input"
                className="block text-xs font-medium text-slate-400"
              >
                {basis === 'amount'
                  ? `ปริมาณที่เติม (${unitLabel})`
                  : 'ยอดเงินที่เติม (บาท)'}
              </label>
              <div className="relative mt-1.5">
                <input
                  id="refuel-calc-input"
                  type="text"
                  inputMode="decimal"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={basis === 'amount' ? '10' : '200'}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 pr-16 text-2xl font-bold text-white tabular-nums focus:border-emerald-400 focus:outline-none"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                  {basis === 'amount' ? unitLabel : 'บาท'}
                </span>
              </div>
            </div>

            {/* Quick Presets */}
            <div>
              <div className="mb-1.5 text-xs text-slate-400">กดเลือกด่วน</div>
              <div className="flex flex-wrap gap-2">
                {presets.map((preset) => {
                  const isActive =
                    basis === preset.basis && inputValue === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handlePresetClick(preset)}
                      className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-sm font-medium tabular-nums transition ${
                        isActive
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Instant Result Card */}
          <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 p-5 shadow-lg">
            <div className="text-xs font-medium text-emerald-300">
              ระยะทางที่คาดว่าจะวิ่งได้ ({fuel === 'ngv' ? 'แก๊ส NGV' : 'น้ำมันเบนซิน'})
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                data-testid="refuel-estimated-km"
                className="text-4xl font-extrabold tracking-tight text-white tabular-nums"
              >
                ~{Math.round(refuelResult.estimatedKm).toLocaleString('th-TH')}
              </span>
              <span className="text-lg font-semibold text-emerald-300">กม.</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 text-sm">
              <div>
                <div className="text-xs text-slate-400">ปริมาณเชื้อเพลิง</div>
                <div
                  data-testid="refuel-fuel-units"
                  className="mt-0.5 font-semibold text-slate-100 tabular-nums"
                >
                  {refuelResult.fuelUnits.toFixed(2)} {unitLabel}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">ค่าน้ำมัน/แก๊สรวม</div>
                <div
                  data-testid="refuel-cost-thb"
                  className="mt-0.5 font-semibold text-slate-100 tabular-nums"
                >
                  {refuelResult.costThb.toFixed(2)} บาท
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Distance Input */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <label
              htmlFor="trip-distance-input"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <MapPin className="h-4 w-4 text-emerald-400" />
              ระยะทางที่ต้องการเดินทาง (กม.)
            </label>
            <div className="relative">
              <input
                id="trip-distance-input"
                type="text"
                inputMode="decimal"
                value={tripDistance}
                onChange={(e) => setTripDistance(e.target.value)}
                placeholder="100"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 pr-14 text-2xl font-bold text-white tabular-nums focus:border-emerald-400 focus:outline-none"
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                กม.
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {TRIP_DISTANCE_PRESETS.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setTripDistance(km)}
                  className={`min-h-[36px] rounded-xl border px-3 py-1 text-sm font-medium tabular-nums transition ${
                    tripDistance === km
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {km} กม.
                </button>
              ))}
            </div>
          </div>

          {/* Cost Comparison */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <Flame className="h-4 w-4" />
                วิ่งแก๊ส NGV
              </div>
              <div
                data-testid="trip-ngv-cost"
                className="mt-2 text-2xl font-extrabold text-white tabular-nums"
              >
                {Math.round(tripResult.ngvCostThb).toLocaleString('th-TH')} บาท
              </div>
              <div className="mt-1 text-xs text-slate-400 tabular-nums">
                ใช้ ~{tripResult.ngvKgNeeded.toFixed(2)} กก.
              </div>
            </div>

            <div className="rounded-2xl border border-sky-500/30 bg-slate-900/90 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <Fuel className="h-4 w-4" />
                วิ่งน้ำมันเบนซิน
              </div>
              <div
                data-testid="trip-gasoline-cost"
                className="mt-2 text-2xl font-extrabold text-white tabular-nums"
              >
                {Math.round(tripResult.gasolineCostThb).toLocaleString('th-TH')}{' '}
                บาท
              </div>
              <div className="mt-1 text-xs text-slate-400 tabular-nums">
                ใช้ ~{tripResult.gasolineLitersNeeded.toFixed(2)} ลิตร
              </div>
            </div>
          </div>

          {/* Savings Banner */}
          <div
            data-testid="trip-savings"
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold ${
              tripResult.savingsThb >= 0
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              {tripResult.savingsThb >= 0
                ? 'วิ่งแก๊ส NGV ประหยัดกว่า'
                : 'วิ่งน้ำมันประหยัดกว่า'}
            </span>
            <span className="text-base font-bold tabular-nums">
              {Math.round(Math.abs(tripResult.savingsThb)).toLocaleString('th-TH')}{' '}
              บาท
            </span>
          </div>

          {/* Remaining Fuel Sufficiency Check */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              เชื้อเพลิงที่เหลือตอนนี้พอไหม?
            </h3>

            <div
              data-testid="trip-ngv-sufficiency"
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
                tripResult.ngvEnough
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-100'
              }`}
            >
              {tripResult.ngvEnough ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              )}
              <div>
                <div className="font-semibold">
                  {tripResult.ngvEnough ? 'แก๊ส NGV เพียงพอ' : 'แก๊ส NGV ไม่พอ'}
                </div>
                <div className="mt-0.5 text-xs opacity-85 tabular-nums">
                  {tripResult.ngvEnough
                    ? `แก๊สเหลือ ~${Math.round(metrics.remainingNgvKm)} กม. (จะเหลืออีก ~${Math.round(ngvDiffKm)} กม.)`
                    : `แก๊สเหลือ ~${Math.round(metrics.remainingNgvKm)} กม. (ขาดอีก ~${Math.round(Math.abs(ngvDiffKm))} กม.)`}
                </div>
              </div>
            </div>

            <div
              data-testid="trip-combined-sufficiency"
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
                tripResult.combinedEnough === null
                  ? 'border-slate-700 bg-slate-950 text-slate-300'
                  : tripResult.combinedEnough
                    ? 'border-sky-500/30 bg-sky-500/10 text-sky-100'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-100'
              }`}
            >
              {tripResult.combinedEnough ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              )}
              <div>
                <div className="font-semibold">
                  {tripResult.combinedEnough === null
                    ? 'ยังไม่ระบุระดับน้ำมัน'
                    : tripResult.combinedEnough
                      ? 'แก๊ส + น้ำมัน รวมเพียงพอ'
                      : 'รวมแก๊ส + น้ำมันยังไม่พอ'}
                </div>
                <div className="mt-0.5 text-xs opacity-85 tabular-nums">
                  {tripResult.combinedEnough === null
                    ? 'อัพเดตระดับเข็มน้ำมันในการเช็คอินเพื่อคำนวณระยะทางรวม'
                    : tripResult.combinedEnough
                      ? `ระยะทางรวมตอนนี้ ~${Math.round(metrics.combinedRemainingKm ?? 0)} กม. (เหลือสำรอง ~${Math.round(combinedDiffKm ?? 0)} กม.)`
                      : `ระยะทางรวมตอนนี้ ~${Math.round(metrics.combinedRemainingKm ?? 0)} กม. (ขาดอีก ~${Math.round(Math.abs(combinedDiffKm ?? 0))} กม.)`}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
