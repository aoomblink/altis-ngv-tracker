import { Fuel } from 'lucide-react';

export interface GasolineGaugePickerProps {
  label: string;
  value: number | undefined;
  onChange: (next: number | undefined) => void;
}

const QUICK_MARKS = [
  { label: 'E', value: 0 },
  { label: '1/4', value: 0.25 },
  { label: '1/2', value: 0.5 },
  { label: '3/4', value: 0.75 },
  { label: 'F', value: 1 },
] as const;

function describeLevel(value: number | undefined): string {
  if (value === undefined) return 'ยังไม่ระบุ (เลื่อนเข็มให้ตรงหน้าปัดรถ)';
  const pct = Math.round(value * 100);
  if (pct <= 2) return `ใกล้หมด (E • ${pct}%)`;
  if (pct >= 98) return `เต็มถัง (F • ${pct}%)`;
  if (pct === 50) return 'ครึ่งถัง (1/2 • 50%)';
  if (pct === 25) return 'หนึ่งในสี่ (1/4 • 25%)';
  if (pct === 75) return 'สามในสี่ (3/4 • 75%)';
  return `ประมาณ ${pct}% ของถัง`;
}

/**
 * Visual Toyota Altis 2009 right-arc fuel gauge picker.
 * Needle pivots from the left hub: E is at +52° (bottom-right), 1/2 is 0° (horizontal right), F is -52° (top-right).
 */
export function GasolineGaugePicker({
  label,
  value,
  onChange,
}: GasolineGaugePickerProps) {
  const activeLevel = value ?? 0.5;
  // Map 0 (E) -> +52 deg, 0.5 (1/2) -> 0 deg, 1 (F) -> -52 deg
  const angleDeg = 52 - activeLevel * 104;

  const cx = 42;
  const cy = 62;
  const radius = 50;

  const polar = (deg: number, r: number) => {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const arcStart = polar(-52, radius);
  const arcEnd = polar(52, radius);
  const needleTip = polar(angleDeg, radius - 4);
  const needleTail = polar(angleDeg + 180, 8);

  const ticks = [
    { deg: -52, major: true, text: 'F' },
    { deg: -26, major: false, text: '' },
    { deg: 0, major: true, text: '' },
    { deg: 26, major: false, text: '' },
    { deg: 52, major: true, text: 'E' },
  ];

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-200">{label}</span>
        {value !== undefined && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-xs text-slate-400 underline hover:text-slate-200"
          >
            ล้างค่า
          </button>
        )}
      </div>

      {/* Altis 2009 Cluster-style Visual Fuel Dial */}
      <div className="mt-2.5 flex items-center gap-3">
        <div className="relative flex h-[116px] w-[132px] shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90">
          <div className="absolute left-3 top-2 flex items-center gap-0.5 text-[10px] font-semibold text-slate-400">
            <span>◀</span>
            <Fuel className="h-3 w-3" />
          </div>
          <svg
            viewBox="0 0 120 124"
            className="h-full w-full"
            aria-hidden="true"
          >
            {/* Outer gauge arc (F to E) */}
            <path
              d={`M ${arcStart.x.toFixed(1)} ${arcStart.y.toFixed(1)} A ${radius} ${radius} 0 0 1 ${arcEnd.x.toFixed(1)} ${arcEnd.y.toFixed(1)}`}
              fill="none"
              stroke="#64748b"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Tick marks */}
            {ticks.map((t) => {
              const p1 = polar(t.deg, radius - (t.major ? 10 : 6));
              const p2 = polar(t.deg, radius);
              const labelPos = polar(t.deg, radius - 18);
              return (
                <g key={t.deg}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={t.major ? '#e2e8f0' : '#94a3b8'}
                    strokeWidth={t.major ? '2.5' : '1.5'}
                    strokeLinecap="round"
                  />
                  {t.text && (
                    <text
                      x={labelPos.x}
                      y={labelPos.y + 4}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="12"
                      fontWeight="700"
                    >
                      {t.text}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Orange-red Altis Needle */}
            <line
              x1={needleTail.x}
              y1={needleTail.y}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke={value === undefined ? '#475569' : '#f97316'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Center hub */}
            <circle cx={cx} cy={cy} r="10" fill="#1e293b" stroke="#475569" strokeWidth="2" />
            <circle
              cx={cx}
              cy={cy}
              r="3.5"
              fill={value === undefined ? '#64748b' : '#f97316'}
            />
          </svg>
        </div>

        <div className="flex-1 space-y-2.5">
          <p
            className={`text-xs font-semibold ${
              value === undefined ? 'text-slate-400' : 'text-sky-300'
            }`}
          >
            {describeLevel(value)}
          </p>

          <div>
            <input
              type="range"
              aria-label={label}
              min={0}
              max={100}
              step={5}
              value={Math.round(activeLevel * 100)}
              onChange={(e) => onChange(Number(e.target.value) / 100)}
              className="h-2.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-orange-500"
            />
            <div className="mt-1 flex justify-between text-[10px] font-semibold text-slate-500">
              <span>E</span>
              <span>1/4</span>
              <span>1/2</span>
              <span>3/4</span>
              <span>F</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick-tap snap buttons matching main Altis gauge ticks */}
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {QUICK_MARKS.map((mark) => {
          const selected = value !== undefined && Math.abs(value - mark.value) < 0.01;
          return (
            <button
              key={mark.label}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? undefined : mark.value)}
              className={`min-h-[38px] rounded-lg border px-1.5 py-1 tabular-nums text-xs font-semibold transition ${
                selected
                  ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                  : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-600'
              }`}
            >
              {mark.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
