import {
  Droplets,
  Flame,
  Fuel,
  Gauge,
  Plus,
  Route,
  Sparkles,
} from 'lucide-react';
import { NGV_ACTIVE_LED_ORDER, NGV_STATUS_LABELS } from '../../constants';
import type { DashboardMetrics, NgvRangeSource, VehicleSettings } from '../../types';
import { NgvLedBar } from './NgvLedBar';

export interface DashboardTabProps {
  metrics: DashboardMetrics;
  settings: VehicleSettings;
  onOpenCheckin: () => void;
  onOpenNgvRefuel: () => void;
  onOpenGasolineRefuel: () => void;
}

const RANGE_SOURCE_BADGE: Record<NgvRangeSource, string> = {
  empty: 'แก๊สหมดถัง',
  blended: 'ผสมไมล์ + สถิติไฟ',
  odometer: 'คำนวณจากเลขไมล์',
  led_learned: 'จากสถิติไฟจริง',
  led_prior: 'ค่าตั้งต้นไฟแก๊ส',
};

function formatKm(value: number): string {
  return Math.round(value).toLocaleString('th-TH');
}

export function DashboardTab({
  metrics,
  settings,
  onOpenCheckin,
  onOpenNgvRefuel,
  onOpenGasolineRefuel,
}: DashboardTabProps) {
  const isEmpty = metrics.currentNgvStatus === 'empty';
  const currentStatusLabel = NGV_STATUS_LABELS[metrics.currentNgvStatus];

  const activeBadge = metrics.isNgvPausedOnGasoline
    ? {
        label: 'สลับวิ่งน้ำมัน • แก๊สคงเหลือชั่วคราว',
        className: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
      }
    : metrics.activeFuelMode === 'gasoline'
      ? {
          label: 'กำลังวิ่งน้ำมัน',
          className: 'border-orange-500/50 bg-orange-500/15 text-orange-200',
        }
      : {
          label: 'กำลังวิ่งแก๊ส',
          className: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
        };

  const gasFillPercent =
    metrics.remainingGasolineFraction !== null
      ? Math.max(0, Math.min(100, Math.round(metrics.remainingGasolineFraction * 100)))
      : 0;

  return (
    <div className="space-y-4 pb-6">
      {/* Hero NGV Range Card */}
      <section
        aria-label="ระยะทางคงเหลือแก๊ส NGV"
        className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900/95 to-slate-950 p-4 shadow-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <Flame className="h-4 w-4 text-amber-400" />
            <span>แก๊ส NGV เหลือประมาณ</span>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${activeBadge.className}`}
          >
            {activeBadge.label}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            {isEmpty ? (
              <div className="tabular-nums text-4xl font-bold tracking-tight text-red-400 sm:text-5xl">
                0 กม.
              </div>
            ) : (
              <div className="tabular-nums text-4xl font-bold tracking-tight text-emerald-400 sm:text-5xl">
                ~{formatKm(metrics.remainingNgvKm)} กม.
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-medium text-slate-200">{currentStatusLabel}</span>
              <span aria-hidden="true">•</span>
              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[11px] text-slate-300">
                {RANGE_SOURCE_BADGE[metrics.ngvRangeSource]}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            <NgvLedBar status={metrics.currentNgvStatus} />
          </div>
        </div>

        {/* Transparent Estimate Breakdown Subtitle */}
        <div className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2 text-xs text-slate-300">
          {isEmpty ? (
            <p>แก๊ส NGV หมดถังแล้ว — ระบบนับระยะทางเข้าส่วนน้ำมันอัตโนมัติจนกว่าจะเติมแก๊ส</p>
          ) : metrics.odoEstNgvKm !== null ? (
            <p className="tabular-nums">
              คำนวณจากไมล์ ~{formatKm(metrics.odoEstNgvKm)} กม. • สถิติไฟ {currentStatusLabel} ~
              {formatKm(metrics.dotEstNgvKm)} กม.
            </p>
          ) : (
            <p className="tabular-nums">
              สถิติไฟ {currentStatusLabel} ~{formatKm(metrics.dotEstNgvKm)} กม. •
              ยังไม่มีประวัติเติมแก๊ส NGV
            </p>
          )}
          {metrics.ngvKmSinceLastRefuel !== null && !isEmpty && (
            <p className="mt-0.5 tabular-nums text-[11px] text-slate-400">
              วิ่งแก๊สแล้ว {formatKm(metrics.ngvKmSinceLastRefuel)} กม. ตั้งแต่เติมล่าสุด
            </p>
          )}
        </div>
      </section>

      {/* Secondary Cards: Gasoline + Combined Range */}
      <section className="grid grid-cols-2 gap-3" aria-label="น้ำมันคงเหลือและระยะทางรวม">
        {/* Gasoline Remaining Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Droplets className="h-4 w-4 text-sky-400" />
            <span>น้ำมันคงเหลือ</span>
          </div>

          {metrics.remainingGasolineKm === null ? (
            <div className="mt-2.5 space-y-2">
              <p className="text-sm font-semibold text-slate-200">ยังไม่ระบุระดับน้ำมัน</p>
              <button
                type="button"
                onClick={onOpenCheckin}
                className="w-full rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
              >
                ระบุเข็มน้ำมัน
              </button>
            </div>
          ) : (
            <div className="mt-2">
              <div className="tabular-nums text-2xl font-bold text-sky-300">
                ~{formatKm(metrics.remainingGasolineKm)} กม.
              </div>
              <div className="mt-0.5 tabular-nums text-xs text-slate-400">
                เหลือ ~{(metrics.remainingGasolineLiters ?? 0).toFixed(1)} ลิตร ({gasFillPercent}%)
              </div>
              {/* Mini Fuel Gauge Bar */}
              <div className="mt-2.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      gasFillPercent <= 15
                        ? 'bg-red-500'
                        : gasFillPercent <= 30
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                    }`}
                    style={{ width: `${gasFillPercent}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-500">
                  <span>E</span>
                  <span>1/2</span>
                  <span>F</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Combined Range Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Route className="h-4 w-4 text-cyan-400" />
            <span>รวมวิ่งได้อีก</span>
          </div>

          {metrics.combinedRemainingKm !== null ? (
            <div className="mt-2">
              <div className="tabular-nums text-2xl font-bold text-cyan-300">
                ~{formatKm(metrics.combinedRemainingKm)} กม.
              </div>
              <p className="mt-1 tabular-nums text-xs text-slate-400">
                แก๊ส ~{formatKm(metrics.remainingNgvKm)} + น้ำมัน ~
                {formatKm(metrics.remainingGasolineKm ?? 0)} กม.
              </p>
              <p className="mt-2 text-[11px] text-slate-500">
                น้ำมัน {settings.gasolineKmPerL.toFixed(1)} กม./ลิตร
              </p>
            </div>
          ) : (
            <div className="mt-2">
              <div className="tabular-nums text-2xl font-bold text-slate-200">
                ~{formatKm(metrics.remainingNgvKm)} กม.
              </div>
              <p className="mt-1 text-xs text-slate-400">
                เฉพาะแก๊ส NGV • ระบุระดับน้ำมันเพื่อดูระยะรวม
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Key Rate Strip */}
      <section
        aria-label="อัตราสิ้นเปลืองและเลขไมล์ล่าสุด"
        className="grid grid-cols-3 divide-x divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/90 py-3"
      >
        <div className="px-2.5 text-center">
          <div className="text-[11px] text-slate-400">อัตราประหยัด NGV</div>
          <div className="mt-0.5 tabular-nums text-sm font-bold text-slate-100">
            {metrics.effectiveNgvKmPerKg.value.toFixed(1)} กม./กก.
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            {metrics.effectiveNgvKmPerKg.source === 'real'
              ? `จริง ${metrics.effectiveNgvKmPerKg.sampleCount} รอบ`
              : 'ค่าตั้งต้น'}
          </div>
        </div>

        <div className="px-2.5 text-center">
          <div className="text-[11px] text-slate-400">ค่าแก๊สเฉลี่ย</div>
          <div className="mt-0.5 tabular-nums text-sm font-bold text-emerald-300">
            {metrics.ngvCostPerKm.toFixed(2)} บาท/กม.
          </div>
          <div className="mt-0.5 tabular-nums text-[10px] text-slate-400">
            {settings.ngvPricePerKg.toFixed(2)} บ./กก.
          </div>
        </div>

        <div className="px-2.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
            <Gauge className="h-3 w-3" />
            <span>ไมล์ล่าสุด</span>
          </div>
          <div className="mt-0.5 tabular-nums text-sm font-bold text-slate-100">
            {metrics.latestOdometerKm !== null
              ? `${metrics.latestOdometerKm.toLocaleString('th-TH')} กม.`
              : 'ยังไม่มี'}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">{settings.vehicleName}</div>
        </div>
      </section>

      {/* Primary Quick Actions (Thumb Zone) */}
      <section aria-label="ปุ่มบันทึกด่วน" className="space-y-2.5">
        <button
          type="button"
          onClick={onOpenCheckin}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition active:scale-[0.99] hover:bg-emerald-400"
        >
          <Plus className="h-5 w-5 stroke-[2.5]" />
          <span>+ อัพเดตไมล์ / ไฟแก๊ส</span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenNgvRefuel}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 px-3 py-3 text-sm font-semibold text-amber-200 transition active:scale-[0.99] hover:bg-amber-500/25"
          >
            <Flame className="h-4 w-4 text-amber-400" />
            <span>เติมแก๊ส NGV</span>
          </button>

          <button
            type="button"
            onClick={onOpenGasolineRefuel}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-sky-500/40 bg-sky-500/15 px-3 py-3 text-sm font-semibold text-sky-200 transition active:scale-[0.99] hover:bg-sky-500/25"
          >
            <Fuel className="h-4 w-4 text-sky-400" />
            <span>เติมน้ำมัน</span>
          </button>
        </div>
      </section>

      {/* Learned LED Calibration Card */}
      <section
        aria-label="ตารางสถิติระยะทางแต่ละระดับไฟแก๊ส"
        className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-slate-100">
              สถิติระยะทางแต่ละระดับไฟแก๊ส
            </h2>
          </div>
          <span className="tabular-nums text-[11px] text-slate-400">
            ถังเฉลี่ย {metrics.typicalFillKg.toFixed(1)} กก.
          </span>
        </div>

        <p className="mt-1 text-xs text-slate-400">
          ระบบจะเรียนรู้ระยะทางที่เหลือจริงเมื่อบันทึกเช็คอินไฟแก๊สและกด &ldquo;แก๊สหมด&rdquo; ครบอย่างน้อย 2 รอบ
        </p>

        <div className="mt-3 divide-y divide-slate-800/80 overflow-hidden rounded-xl border border-slate-800/80 bg-slate-950/60">
          {NGV_ACTIVE_LED_ORDER.map((ledStatus) => {
            const stat = metrics.dotCalibration[ledStatus];
            const isCurrent = metrics.currentNgvStatus === ledStatus;

            return (
              <div
                key={ledStatus}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                  isCurrent ? 'bg-emerald-500/10' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <NgvLedBar status={ledStatus} compact />
                  <span
                    className={`truncate text-xs font-medium ${
                      isCurrent ? 'text-emerald-300' : 'text-slate-200'
                    }`}
                  >
                    {NGV_STATUS_LABELS[ledStatus]}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums text-sm font-bold text-slate-100">
                    ~{formatKm(stat.estimatedKm)} กม.
                  </span>
                  {stat.source === 'real' ? (
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      จากข้อมูลจริง {stat.sampleCount} รอบ
                    </span>
                  ) : (
                    <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-400">
                      ค่าตั้งต้น
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
