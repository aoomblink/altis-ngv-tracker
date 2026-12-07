# Altis 2009 NGV + Gasoline Tracker (PWA) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a 100% offline-capable, mobile-first Thai PWA for a Toyota Altis 2009 dual-fuel (NGV + Gasoline) car that logs check-ins and refuels, learns real NGV efficiency (`km/kg`) and per-LED remaining distances from history, estimates remaining NGV/Gasoline/Combined range, and supports JSON/CSV backup.

**Architecture:** Single-page React + TypeScript + Vite PWA styled with Tailwind CSS, backed by a pure deterministic calculation engine that replays the sorted unified timeline (`odometerKm` asc, `timestamp` asc) on every read so edits and deletes never drift. Persistence lives in versioned `localStorage` with schema-validated JSON backup/restore and UTF-8 BOM CSV export; `vite-plugin-pwa` provides Workbox offline precaching with relative `./` asset paths for static hosting.

**Tech Stack:** React 19, TypeScript 5, Vite 6, Tailwind CSS 4 (`@tailwindcss/vite`), `vite-plugin-pwa`, `lucide-react`, Vitest 3, `@testing-library/react`, `jsdom`.

**Spec:** `docs/superpowers/specs/2026-12-07-altis-ngv-tracker-design.md`

## Global Constraints

- **UI Language:** Thai (`ภาษาไทย`) across all screens, labels, buttons, empty states, and validation messages; `<html lang="th">`.
- **Target Device & Offline-First:** Android Chrome standalone PWA (`display: "standalone"`, `registerType: "autoUpdate"`, Workbox precaching for 100% offline launch/logging), high-contrast dark-slate car-dashboard UI (`theme_color: "#0f172a"`, `background_color: "#0f172a"`), large touch targets, `inputMode="numeric"` / `inputMode="decimal"` on numeric inputs, and `viewport-fit=cover` safe-area padding.
- **Static Hosting Portability:** Vite `base: './'` so the built `dist/` runs identically on GitHub Pages subpaths and Netlify/Cloudflare root domains.
- **Exact Spec Defaults (`src/constants.ts`):** NGV tank `12.0 kg`, NGV price `21.05 THB/kg`, fallback NGV efficiency `12.0 km/kg`, typical fill fallback `10.5 kg`, Gasoline tank `55.0 L`, Gasoline price `36.00 THB/L`, Gasoline efficiency `11.5 km/L`, startup gasoline burn `0.0 L / 100 NGV km`, LED priors `{ '4': 0.8, '3': 0.6, '2': 0.4, '1': 0.2, 'red': 0.1 }`, 9-step gasoline needle (`0` to `1` in `0.125` increments, `E` to `F`).
- **Deterministic Replay & Transparency:** Never cache mutated running totals in storage; always derive all stats from `entries` + `settings`. Always surface estimate provenance (`ค่าตั้งต้น` vs `จากข้อมูลจริง N รอบ` and odo vs LED breakdown).
- **Locked Shared Contracts:** Wave 2 modules must import shared types and constants strictly from `src/types.ts` and `src/constants.ts` without breaking exported signatures.

## Review Focus

1. **Duplicate / same-odometer check-in + refuel & backdated entries:** Logging `empty` at `185000 km` then `refuel_ngv` at `185000 km` (or inserting a backdated entry) must sort cleanly by `(odometerKm asc, timestamp asc)` so the `empty` check-in closes the prior cycle with `deltaKm = 0` before the new refuel starts the next tank. (Pinned in Task 1 & Task 2)
2. **Forgotten `empty` log with `gasolineKmBeforeFill > deltaKm`:** When a user estimates gasoline km larger than the odometer delta since the previous entry, gasoline km must clamp to `deltaKm` (never producing negative NGV km), the cycle must close for efficiency & reset `tankStartKg = refuel.ngvKg`, and the cycle must be excluded from `learnedDotKm` training. (Pinned in Task 1 & Task 2)
3. **Manual gasoline mode while NGV still has dots (`ngvStatus !== 'empty'`, `fuelMode === 'gasoline'`):** Subsequent km must subtract from gasoline only while remaining NGV km stays preserved (paused, not zeroed or decremented) and included in Combined Remaining Range with `isNgvPausedOnGasoline === true`. (Pinned in Task 3)
4. **Malformed / hostile JSON import or corrupted `localStorage`:** Corrupted storage must fall back cleanly to default state without throwing; invalid JSON imports (wrong schema, negative odometer, `ngvKg <= 0`, unknown entry type) must be rejected with a Thai error message without touching existing data. (Pinned in Task 4 & Task 5)
5. **Thai CSV escaping & Excel BOM compatibility:** Notes containing Thai text, commas, double quotes, or line breaks must be RFC-4180 escaped and prefixed with `\uFEFF` (UTF-8 BOM) so Excel and Google Sheets open the file cleanly. (Pinned in Task 5)

---

## File Structure & Module Ownership

```
altis-ngv-tracker/
├── index.html                                  # [Scaffold - Done] Thai HTML shell & mobile PWA meta
├── package.json                                # [Scaffold - Done] Dependencies & scripts (dev/build/preview/test)
├── tsconfig.json                               # [Scaffold - Done] Strict TypeScript config
├── vite.config.ts                              # [Scaffold - Done] Vite + React + Tailwind + VitePWA (base: './') + Vitest
├── public/
│   ├── favicon.svg                             # [Scaffold - Done] Vector app icon
│   ├── icon-192.png                            # [Scaffold - Done] Valid 192x192 PNG PWA icon
│   └── icon-512.png                            # [Scaffold - Done] Valid 512x512 PNG PWA icon
├── src/
│   ├── index.css                               # [Scaffold - Done] Tailwind + dark-slate dashboard base styles
│   ├── main.tsx                                # [Scaffold - Done] React root mount
│   ├── types.ts                                # [Scaffold - Done] All locked domain interfaces
│   ├── constants.ts                            # [Scaffold - Done] All locked spec defaults & lookup tables
│   ├── constants.test.ts                       # [Scaffold - Done] Smoke test verifying spec defaults
│   ├── engine/                                 # [Module 1: Calculation Engine — Tasks 1–3]
│   │   ├── sortAndSegment.ts                   # Deterministic sorting + NGV/Gasoline segment attribution
│   │   ├── efficiency.ts                       # Empty-to-empty & full-to-full km/kg + per-LED calibration
│   │   ├── metrics.ts                          # Live range, gasoline tracking, period summaries, calculator math
│   │   ├── index.ts                            # Barrel export
│   │   ├── sortAndSegment.test.ts
│   │   ├── efficiency.test.ts
│   │   └── metrics.test.ts
│   ├── storage/                                # [Module 2: Storage & Backup — Tasks 4–5]
│   │   ├── localStore.ts                       # Versioned localStorage persistence & migration guard
│   │   ├── backup.ts                           # JSON export/import validator + UTF-8 BOM CSV export + download
│   │   ├── index.ts                            # Barrel export
│   │   ├── localStore.test.ts
│   │   └── backup.test.ts
│   ├── components/
│   │   ├── dashboard/                          # [Module 3: Dashboard & Modals — Tasks 6–7]
│   │   │   ├── NgvLedBar.tsx                   # Reusable Altis 5-LED indicator (4 amber + 1 red / empty)
│   │   │   ├── DashboardTab.tsx                # Hero card, fuel cards, rate strip, quick actions, calibration table
│   │   │   ├── index.ts
│   │   │   └── DashboardTab.test.tsx
│   │   ├── modals/                             # [Module 3: Dashboard & Modals — Task 7]
│   │   │   ├── CheckinModal.tsx                # Quick Check-in / Edit Check-in sheet
│   │   │   ├── NgvRefuelModal.tsx              # NGV Refuel / Edit modal
│   │   │   ├── GasolineRefuelModal.tsx         # Gasoline Refuel / Edit modal (2-of-3 auto-calc)
│   │   │   ├── index.ts
│   │   │   └── Modals.test.tsx
│   │   ├── calculator/                         # [Module 4: Secondary Tabs & Shell — Task 8]
│   │   │   ├── CalculatorTab.tsx               # Mode A (refuel->km) & Mode B (trip planner)
│   │   │   └── CalculatorTab.test.tsx
│   │   ├── history/                            # [Module 4: Secondary Tabs & Shell — Task 9]
│   │   │   ├── HistoryTab.tsx                  # Period summary, filter chips, timeline cards, edit/delete
│   │   │   └── HistoryTab.test.tsx
│   │   └── settings/                           # [Module 4: Secondary Tabs & Shell — Task 10]
│   │       ├── SettingsTab.tsx                 # Vehicle/price form, JSON/CSV backup, reset, PWA guide
│   │       └── SettingsTab.test.tsx
│   ├── App.tsx                                 # [Module 4: Secondary Tabs & Shell — Task 11] Full app shell
│   └── App.test.tsx                            # [Module 4: Secondary Tabs & Shell — Task 11] End-to-end UI tests
└── README.md                                   # [Module 4: Secondary Tabs & Shell — Task 11] Thai hosting & Android PWA guide
```

---

## Module 1: Calculation Engine (`src/engine/`)

### Task 1: Timeline Sorting & Dual-Fuel Segment Attribution

**Files:**
- Create: `src/engine/sortAndSegment.ts`
- Test: `src/engine/sortAndSegment.test.ts`

**Interfaces:**
- Consumes: `LogEntry`, `FuelMode`, `SegmentAttribution` from `src/types.ts`
- Produces:
  - `sortEntries(entries: readonly LogEntry[]): LogEntry[]`
  - `buildSegments(sortedEntries: readonly LogEntry[]): SegmentAttribution[]`

- [ ] **Step 1: Write the failing tests in `src/engine/sortAndSegment.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { sortEntries, buildSegments } from './sortAndSegment';
import type { LogEntry } from '../types';

describe('sortEntries', () => {
  it('sorts by odometerKm ascending, then timestamp ascending on ties', () => {
    const entries: LogEntry[] = [
      { id: 'r1', type: 'refuel_ngv', timestamp: '2026-12-07T08:05:00Z', odometerKm: 185000, ngvKg: 10.5, pricePerKg: 21.05, totalCost: 221.03, isFullFill: true, ngvStatusAfter: '4' },
      { id: 'c2', type: 'checkin', timestamp: '2026-12-07T08:00:00Z', odometerKm: 185000, ngvStatus: 'empty', fuelMode: 'gasoline' },
      { id: 'c1', type: 'checkin', timestamp: '2026-12-06T08:00:00Z', odometerKm: 184900, ngvStatus: '2', fuelMode: 'ngv' },
    ];
    expect(sortEntries(entries).map((e) => e.id)).toEqual(['c1', 'c2', 'r1']);
  });
});

describe('buildSegments', () => {
  it('attributes NGV and gasoline segments across empty transition and refuel', () => {
    const sorted: LogEntry[] = [
      { id: 'r1', type: 'refuel_ngv', timestamp: '2026-12-01T08:00:00Z', odometerKm: 100000, ngvKg: 10, pricePerKg: 21.05, totalCost: 210.5, isFullFill: true, ngvStatusAfter: '4' },
      { id: 'c1', type: 'checkin', timestamp: '2026-12-02T08:00:00Z', odometerKm: 100110, ngvStatus: 'empty', fuelMode: 'gasoline' },
      { id: 'g1', type: 'refuel_gasoline', timestamp: '2026-12-02T09:00:00Z', odometerKm: 100130, liters: 15, pricePerLiter: 36, totalCost: 540 },
      { id: 'r2', type: 'refuel_ngv', timestamp: '2026-12-02T10:00:00Z', odometerKm: 100150, ngvKg: 11, pricePerKg: 21.05, totalCost: 231.55, isFullFill: true, ngvStatusAfter: '4' },
    ];
    const segs = buildSegments(sorted);
    expect(segs).toEqual([
      { fromEntryId: 'r1', toEntryId: 'c1', deltaKm: 110, ngvKm: 110, gasolineKm: 0, mode: 'ngv' },
      { fromEntryId: 'c1', toEntryId: 'g1', deltaKm: 20, ngvKm: 0, gasolineKm: 20, mode: 'gasoline' },
      { fromEntryId: 'g1', toEntryId: 'r2', deltaKm: 20, ngvKm: 0, gasolineKm: 20, mode: 'gasoline' },
    ]);
  });

  it('splits gasolineKmBeforeFill on refuel_ngv and clamps to deltaKm', () => {
    const sorted: LogEntry[] = [
      { id: 'c1', type: 'checkin', timestamp: '2026-12-01T08:00:00Z', odometerKm: 100000, ngvStatus: '1', fuelMode: 'ngv' },
      { id: 'r1', type: 'refuel_ngv', timestamp: '2026-12-01T10:00:00Z', odometerKm: 100030, ngvKg: 10.5, pricePerKg: 21.05, totalCost: 221.03, isFullFill: true, ngvStatusAfter: '4', gasolineKmBeforeFill: 12 },
      { id: 'r2', type: 'refuel_ngv', timestamp: '2026-12-01T12:00:00Z', odometerKm: 100040, ngvKg: 10.0, pricePerKg: 21.05, totalCost: 210.5, isFullFill: true, ngvStatusAfter: '4', gasolineKmBeforeFill: 25 },
    ];
    const segs = buildSegments(sorted);
    expect(segs[0]).toMatchObject({ deltaKm: 30, ngvKm: 18, gasolineKm: 12, mode: 'ngv' });
    expect(segs[1]).toMatchObject({ deltaKm: 10, ngvKm: 0, gasolineKm: 10, mode: 'ngv' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/engine/sortAndSegment.test.ts`
Expected: FAIL because `./sortAndSegment` does not exist.

- [ ] **Step 3: Implement `sortEntries` and `buildSegments` in `src/engine/sortAndSegment.ts`**

Follow Spec §6.1–§6.2:
- `sortEntries`: return shallow copy sorted by `a.odometerKm - b.odometerKm`, tie-broken by `a.timestamp.localeCompare(b.timestamp)` (then `a.id.localeCompare(b.id)` for total determinism).
- `buildSegments`: initialize `activeMode: FuelMode` from `sortedEntries[0]` (`refuel_ngv` -> `'ngv'`, `checkin` -> `entry.fuelMode`, `refuel_gasoline` -> `'ngv'`). For each adjacent pair `(prev, curr)`:
  - `deltaKm = Math.max(0, curr.odometerKm - prev.odometerKm)`.
  - If `activeMode === 'gasoline'`: `ngvKm = 0`, `gasolineKm = deltaKm`.
  - Else if `curr.type === 'refuel_ngv'` and `(curr.gasolineKmBeforeFill ?? 0) > 0`: `gasolineKm = Math.min(deltaKm, curr.gasolineKmBeforeFill!)`, `ngvKm = deltaKm - gasolineKm`.
  - Else: `ngvKm = deltaKm`, `gasolineKm = 0`.
  - Update `activeMode` after the segment: `refuel_ngv` sets `'ngv'`, `checkin` sets `curr.fuelMode`, `refuel_gasoline` leaves unchanged.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/engine/sortAndSegment.test.ts`
Expected: PASS (3/3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/sortAndSegment.ts src/engine/sortAndSegment.test.ts
git commit -m "feat(engine): add timeline sorting and dual-fuel segment attribution"
```

---

### Task 2: Real NGV Efficiency & Per-LED-Dot Calibration Engine

**Files:**
- Create: `src/engine/efficiency.ts`
- Test: `src/engine/efficiency.test.ts`

**Interfaces:**
- Consumes: `LogEntry`, `NgvActiveLedStatus`, `VehicleSettings`, `EfficiencyEstimate`, `DotCalibrationStat`, `SegmentAttribution` from `src/types.ts`; constants from `src/constants.ts` (`MIN_VALID_NGV_KM_PER_KG`, `MAX_VALID_NGV_KM_PER_KG`, `RECENT_EFFICIENCY_CYCLES_LIMIT`, `DOT_OBSERVATIONS_LIMIT`, `DOT_MIN_SAMPLES_FOR_LEARNED`, `MAX_VALID_DOT_REMAINING_KM`, `LED_PRIOR_FRACTIONS`, `NGV_ACTIVE_LED_ORDER`, `TYPICAL_NGV_FILL_FALLBACK_KG`)
- Produces:
  - `computeTypicalFillKg(sortedEntries: readonly LogEntry[]): number`
  - `computeNgvEfficiency(sortedEntries: readonly LogEntry[], segments: readonly SegmentAttribution[], settings: VehicleSettings): EfficiencyEstimate`
  - `computeDotCalibration(sortedEntries: readonly LogEntry[], segments: readonly SegmentAttribution[], effectiveKmPerKg: number, typicalFillKg: number): Record<NgvActiveLedStatus, DotCalibrationStat>`

- [ ] **Step 1: Write the failing tests in `src/engine/efficiency.test.ts`**

Write tests verifying:
1. Empty history returns `{ value: 12.0, source: 'default', sampleCount: 0 }` and `typicalFillKg = 10.5`.
2. Empty-to-empty cycle with variable fills (e.g., `empty` -> `refuel_ngv` 9.5 kg -> drive 114 km NGV -> `empty`) produces `12.0 km/kg` with `source: 'real', sampleCount: 1`. Multi-refill inside one empty-to-empty cycle sums all `ngvKg` filled between the two empties.
3. Implicit empty anchor via `gasolineKmBeforeFill > 0` closes an efficiency cycle cleanly and excludes gasoline km from `ngvKmInCycle`, while **NOT** training `learnedDotKm`.
4. Full-to-full cutoff cycle (`isFullFill: true` -> `isFullFill: true`, no `empty` between them) computes `ngvKmInCycle / endRefuel.ngvKg`, while `isFullFill: false` top-up does **not** close a full-to-full cycle, and full-to-full cycles do **not** train `learnedDotKm`.
5. Outlier cycles (`< 4 km/kg` or `> 30 km/kg`) are discarded; only the most recent **5** valid cycles are averaged.
6. Per-LED calibration: explicit `empty` check-in at end of cycle records `observedRemainingKm = totalNgvKmFromCheckinToEmpty` for each `'4' | '3' | '2' | '1' | 'red'` check-in in that cycle (ignoring `<= 0` or `> 250 km`); uses `source: 'default'` (prior fraction × `typicalFillKg * effectiveKmPerKg`) when `sampleCount < 2` and `source: 'real'` (mean of up to last 10 observations) when `sampleCount >= 2`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/engine/efficiency.test.ts`
Expected: FAIL because `./efficiency` does not exist.

- [ ] **Step 3: Implement `computeTypicalFillKg`, `computeNgvEfficiency`, and `computeDotCalibration` in `src/engine/efficiency.ts`**

Follow Spec §6.3–§6.4 verbatim:
- `computeTypicalFillKg`: mean of up to last 5 `refuel_ngv` entries' `ngvKg` (or `TYPICAL_NGV_FILL_FALLBACK_KG = 10.5` if none exist).
- `computeNgvEfficiency`:
  - Walk `sortedEntries` with aligned `segments` (where `segments[i - 1]` connects `sortedEntries[i - 1]` to `sortedEntries[i]`).
  - Track Priority 1 (empty-to-empty):
    - An empty anchor is either `entry.type === 'checkin' && entry.ngvStatus === 'empty'` OR `entry.type === 'refuel_ngv' && (entry.gasolineKmBeforeFill ?? 0) > 0`.
    - When an empty anchor closes a previously opened empty-anchored cycle that had `sumNgvKg > 0` and `ngvKmInCycle > 0`, push `ngvKmInCycle / sumNgvKg` if within `[4, 30]`. Then reset the empty-cycle accumulators; if the closing entry was a `refuel_ngv` with `gasolineKmBeforeFill > 0`, immediately start the next empty-anchored cycle with `sumNgvKg = entry.ngvKg, ngvKmInCycle = 0`.
  - Track Priority 2 (full-to-full):
    - Between consecutive `refuel_ngv (isFullFill === true)` entries when no empty anchor occurred in between (and no intervening `isFullFill === false` top-up without summing — specifically accumulate `ngvKmSinceFull` and `extraTopupKg`, and at the next `isFullFill === true`, use `ngvKmSinceFull / (endRefuel.ngvKg + extraTopupKg)` if no empty anchor intervened). Push if within `[4, 30]`.
  - Keep valid cycles in chronological order, take the last `RECENT_EFFICIENCY_CYCLES_LIMIT` (5), return `{ value: mean, source: 'real', sampleCount }` or default fallback.
- `computeDotCalibration`:
  - Walk entries accumulating pending check-ins (`status in NGV_ACTIVE_LED_ORDER`) along with cumulative `ngvKm` at each check-in.
  - Reset pending check-ins whenever a `refuel_ngv` occurs (do NOT emit observations on `refuel_ngv`, even if `isFullFill` or `gasolineKmBeforeFill > 0`).
  - When an explicit `checkin` with `ngvStatus === 'empty'` occurs: for each pending check-in since the last refuel/empty, compute `remaining = cumulativeNgvKm - checkin.cumulativeNgvKm`; if `remaining > 0 && remaining <= MAX_VALID_DOT_REMAINING_KM`, push to `observations[checkin.status]`. Clear pending list.
  - For each status in `NGV_ACTIVE_LED_ORDER`, slice the last `DOT_OBSERVATIONS_LIMIT` (10) observations. Compute `learnedMeanKm` (mean if `length > 0`, else `null`). If `length >= DOT_MIN_SAMPLES_FOR_LEARNED` (2), `estimatedKm = learnedMeanKm`, `source = 'real'`; else `estimatedKm = LED_PRIOR_FRACTIONS[status] * typicalFillKg * effectiveKmPerKg`, `source = 'default'`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/engine/efficiency.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/engine/efficiency.ts src/engine/efficiency.test.ts
git commit -m "feat(engine): add NGV efficiency cycles and per-LED dot calibration"
```

---

### Task 3: Live Remaining Range, Gasoline Tracking, Period Summaries & Calculator Math

**Files:**
- Create: `src/engine/metrics.ts`
- Create: `src/engine/index.ts`
- Test: `src/engine/metrics.test.ts`

**Interfaces:**
- Consumes: `LogEntry`, `VehicleSettings`, `DashboardMetrics`, `PeriodSummary`, `NgvRangeSource` from `src/types.ts`; `sortEntries`, `buildSegments` from `./sortAndSegment`; `computeTypicalFillKg`, `computeNgvEfficiency`, `computeDotCalibration` from `./efficiency`
- Produces:
  - `computePeriodSummary(sortedEntries: readonly LogEntry[], segments: readonly SegmentAttribution[], filter?: { year: number; monthIndex: number }): PeriodSummary`
  - `computeDashboardMetrics(entries: readonly LogEntry[], settings: VehicleSettings, now?: Date): DashboardMetrics`
  - `calculateRefuelEstimate(input: { fuel: 'ngv' | 'gasoline'; amount?: number; costThb?: number }, metrics: DashboardMetrics, settings: VehicleSettings): { fuelUnits: number; costThb: number; estimatedKm: number }`
  - `calculateTripPlan(distanceKm: number, metrics: DashboardMetrics, settings: VehicleSettings): { ngvCostThb: number; gasolineCostThb: number; savingsThb: number; ngvKgNeeded: number; gasolineLitersNeeded: number; ngvEnough: boolean; combinedEnough: boolean | null }`
  - `src/engine/index.ts` re-exporting all functions from Tasks 1–3.

- [ ] **Step 1: Write the failing tests in `src/engine/metrics.test.ts`**

Write tests verifying:
1. Empty log returns `latestEntry: null`, `latestOdometerKm: null`, `remainingGasolineKm: null`, `combinedRemainingKm: null`, `ngvRangeSource: 'led_prior'`, `ngvCostPerKm = 21.05 / 12.0`, `gasolineCostPerKm = 36.0 / 11.5`.
2. Odometer countdown after `refuel_ngv`:
   - After explicit `empty` or `gasolineKmBeforeFill > 0`, `tankStartKg = refuel.ngvKg`.
   - After non-empty refuel, `tankStartKg = Math.min(settings.ngvTankCapacityKg, prevEstimatedRemainingKg + refuel.ngvKg)` (and at least `refuel.ngvKg` if `isFullFill`).
   - `odoEstNgvKm = Math.max(0, tankStartKg * effectiveNgvKmPerKg - ngvKmSinceLastRefuel)`.
3. Blending weights (Spec §6.5):
   - When `dotCalibration[status].sampleCount >= 2` and `odoEstNgvKm !== null`:
     - For `'4'`, `'3'`, `'2'`: `0.5 * odoEstNgvKm + 0.5 * dotEstNgvKm`.
     - For `'1'`, `'red'`: `0.3 * odoEstNgvKm + 0.7 * dotEstNgvKm`.
   - When `sampleCount < 2` and `odoEstNgvKm !== null`: uses `odoEstNgvKm` (`ngvRangeSource: 'odometer'`).
   - When `currentNgvStatus === 'empty'`: `remainingNgvKm === 0`, `ngvRangeSource === 'empty'`.
4. **Decoupled manual gasoline mode (Review Focus #3):** Check-in with `ngvStatus: '2', fuelMode: 'gasoline'`, then drive 40 km -> `isNgvPausedOnGasoline === true`, `remainingNgvKm` stays paused (unchanged by the 40 km), `remainingGasolineLiters` drops by `40 / 11.5`, and `combinedRemainingKm === remainingNgvKm + remainingGasolineKm`.
5. Gasoline needle re-anchoring & optional startup burn: explicit `gasolineLevel: 0.5` anchors to `27.5 L`; subsequent `refuel_gasoline` adds liters capped at `55 L`; `startupGasolineLitersPer100NgvKm = 0.5` subtracts `0.5 L` per 100 NGV km.
6. Period summaries: separates `thisMonthSummary` (matching `now.getFullYear()` & `now.getMonth()`) vs `allTimeSummary`, handles `totalKmTracked === 0` (`avgCostPerKm: null`), and builds `entryDeltaKmById`.
7. Calculator helpers: `calculateRefuelEstimate` (e.g., 10 kg NGV or 250 THB NGV) and `calculateTripPlan` (savings & `ngvEnough` / `combinedEnough`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/engine/metrics.test.ts`
Expected: FAIL because `./metrics` does not exist.

- [ ] **Step 3: Implement `src/engine/metrics.ts` and `src/engine/index.ts`**

Implement the exact formulas from Spec §6.5 in `src/engine/metrics.ts` and re-export all public engine symbols in `src/engine/index.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/engine/`
Expected: PASS (all engine test files green).

- [ ] **Step 5: Commit**

```bash
git add src/engine/
git commit -m "feat(engine): add live range metrics, gasoline tracking, summaries, and calculator math"
```

---

## Module 2: Local Storage & JSON/CSV Backup (`src/storage/`)

### Task 4: Versioned `localStorage` Store & Migration Guard

**Files:**
- Create: `src/storage/localStore.ts`
- Test: `src/storage/localStore.test.ts`

**Interfaces:**
- Consumes: `AppState`, `VehicleSettings`, `LogEntry` from `src/types.ts`; `STORAGE_KEY`, `SCHEMA_VERSION`, `DEFAULT_SETTINGS` from `src/constants.ts`
- Produces:
  - `createDefaultAppState(): AppState`
  - `loadAppState(storage?: Storage): AppState`
  - `saveAppState(state: AppState, storage?: Storage): void`
  - `clearAppState(storage?: Storage): void`

- [ ] **Step 1: Write the failing tests in `src/storage/localStore.test.ts`**

Write tests verifying:
1. `loadAppState` on empty storage returns `createDefaultAppState()` with `schemaVersion: 1`, `DEFAULT_SETTINGS`, `entries: []`.
2. `saveAppState` + `loadAppState` round-trips entries and custom settings cleanly.
3. Partial settings in stored JSON (e.g., missing newly added field `startupGasolineLitersPer100NgvKm`) merges safely with `DEFAULT_SETTINGS`.
4. Corrupted JSON or wrong shape in `localStorage` (Review Focus #4) falls back safely to `createDefaultAppState()` without throwing.
5. `clearAppState` removes `STORAGE_KEY`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/storage/localStore.test.ts`
Expected: FAIL because `./localStore` does not exist.

- [ ] **Step 3: Implement `src/storage/localStore.ts`**

Use `window.localStorage` as default `storage` parameter (guarded for SSR/test environments). Wrap `getItem`/`setItem`/`JSON.parse` in `try/catch`; merge loaded `settings` onto `DEFAULT_SETTINGS` with finite-number validation; filter/validate `entries` array safely.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/storage/localStore.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/storage/localStore.ts src/storage/localStore.test.ts
git commit -m "feat(storage): add versioned localStorage persistence with migration guard"
```

---

### Task 5: JSON Backup Validation/Import & UTF-8 BOM CSV Export

**Files:**
- Create: `src/storage/backup.ts`
- Create: `src/storage/index.ts`
- Test: `src/storage/backup.test.ts`

**Interfaces:**
- Consumes: `AppState`, `LogEntry`, `BackupValidationResult` from `src/types.ts`; `SCHEMA_VERSION`, `DEFAULT_SETTINGS`, `NGV_STATUS_LABELS` from `src/constants.ts`; `sortEntries` from `src/engine/sortAndSegment` (or sort locally by `odometerKm`/`timestamp` so Module 2 has zero runtime dependency on Module 1 during parallel Wave 2 build — **sort inline in `backup.ts`** so Module 2 is 100% independent!)
- Produces:
  - `serializeBackupJson(state: AppState): string`
  - `getBackupFilename(date?: Date): string` (`altis-ngv-backup-YYYY-MM-DD.json`)
  - `parseAndValidateBackupJson(rawText: string): BackupValidationResult`
  - `exportEntriesToCsv(entries: readonly LogEntry[]): string` (UTF-8 BOM `\uFEFF` + Thai headers + RFC-4180 escaping)
  - `getCsvFilename(date?: Date): string` (`altis-ngv-history-YYYY-MM-DD.csv`)
  - `triggerFileDownload(content: string, filename: string, mimeType: string): void`
  - `src/storage/index.ts` re-exporting `localStore` and `backup`.

- [ ] **Step 1: Write the failing tests in `src/storage/backup.test.ts`**

Write tests verifying:
1. `serializeBackupJson` + `parseAndValidateBackupJson` round-trips a full `AppState` with all 3 entry types and returns `{ ok: true, state, entryCount }`.
2. `parseAndValidateBackupJson` rejects malformed JSON, missing `entries` array, unsupported future `schemaVersion > SCHEMA_VERSION`, negative `odometerKm`, `ngvKg <= 0`, invalid `ngvStatus`, or unknown entry `type` with `{ ok: false, error: <non-empty Thai string> }` (Review Focus #4).
3. `getBackupFilename(new Date('2026-12-07T10:00:00Z'))` returns `'altis-ngv-backup-2026-12-07.json'`.
4. `exportEntriesToCsv` starts with `\uFEFF`, includes Thai header row, outputs all 3 entry types cleanly, and properly RFC-4180 quotes/escapes Thai notes containing commas, double quotes (`""`), and newlines (Review Focus #5).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/storage/backup.test.ts`
Expected: FAIL because `./backup` does not exist.

- [ ] **Step 3: Implement `src/storage/backup.ts` and `src/storage/index.ts`**

Validate every entry field strictly by discriminated `type` (`'checkin' | 'refuel_ngv' | 'refuel_gasoline'`). Return clear Thai error messages on failure. For CSV, prepend `\uFEFF` and escape any cell containing `,`, `"`, `\n`, or `\r`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/storage/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/storage/
git commit -m "feat(storage): add JSON backup validation and UTF-8 BOM CSV export"
```

---

## Module 3: Dashboard & Quick Entry Modals (`src/components/dashboard/` & `src/components/modals/`)

### Task 6: Altis 5-LED Indicator & Dashboard Tab

**Files:**
- Create: `src/components/dashboard/NgvLedBar.tsx`
- Create: `src/components/dashboard/DashboardTab.tsx`
- Create: `src/components/dashboard/index.ts`
- Test: `src/components/dashboard/DashboardTab.test.tsx`

**Interfaces:**
- Consumes: `NgvStatus`, `DashboardMetrics`, `VehicleSettings` from `src/types.ts`; `NGV_ACTIVE_LED_ORDER`, `NGV_STATUS_LABELS` from `src/constants.ts`
- Produces:
  - `NgvLedBar({ status, compact }: { status: NgvStatus; compact?: boolean })`
  - `DashboardTab({ metrics, settings, onOpenCheckin, onOpenNgvRefuel, onOpenGasolineRefuel }: DashboardTabProps)`

- [ ] **Step 1: Write the failing tests in `src/components/dashboard/DashboardTab.test.tsx`**

Write tests using `@testing-library/react` verifying:
1. Renders hero NGV remaining km, 5-LED visual bar, active fuel mode badge (`กำลังวิ่งแก๊ส`), key rate strip (`กม./กก.`, `บาท/กม.`, latest odometer), and all 3 quick action buttons triggering `onOpenCheckin`, `onOpenNgvRefuel`, `onOpenGasolineRefuel`.
2. When `isNgvPausedOnGasoline === true`, displays `สลับวิ่งน้ำมัน • แก๊สคงเหลือชั่วคราว` badge while still showing remaining NGV km and combined range.
3. When `remainingGasolineKm === null`, displays `ยังไม่ระบุระดับน้ำมัน` prompt instead of a fake number.
4. Renders the Learned LED Calibration Card showing all 5 LED rows (`4 จุดเหลือง` down to `ไฟแดง`) with `ค่าตั้งต้น` vs `จากข้อมูลจริง N รอบ` labels.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/components/dashboard/DashboardTab.test.tsx`
Expected: FAIL because `DashboardTab` does not exist.

- [ ] **Step 3: Implement `NgvLedBar.tsx`, `DashboardTab.tsx`, and `index.ts`**

Design for high-contrast car-dashboard readability: dark slate surface cards (`bg-slate-900/90 border-slate-800`), bright amber glowing dots for yellow LEDs (`4..1`), crisp red glowing dot for `red`, crimson alert badge for `empty`, emerald/cyan numbers for remaining km, and thumb-friendly action buttons (`min-h-[48px]`). Include the transparent estimate breakdown line (e.g., `คำนวณจากไมล์ ~XX กม. • สถิติไฟ ... ~YY กม.`) whenever applicable.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/components/dashboard/DashboardTab.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/dashboard/
git commit -m "feat(ui): add Altis 5-LED bar and Dashboard tab"
```

---

### Task 7: Quick Check-in, NGV Refuel, and Gasoline Refuel Modals

**Files:**
- Create: `src/components/modals/CheckinModal.tsx`
- Create: `src/components/modals/NgvRefuelModal.tsx`
- Create: `src/components/modals/GasolineRefuelModal.tsx`
- Create: `src/components/modals/index.ts`
- Test: `src/components/modals/Modals.test.tsx`

**Interfaces:**
- Consumes: `CheckinEntry`, `RefuelNgvEntry`, `RefuelGasolineEntry`, `NgvStatus`, `NgvActiveLedStatus`, `FuelMode`, `VehicleSettings` from `src/types.ts`; `GASOLINE_LEVEL_STEPS`, `NGV_STATUS_LABELS` from `src/constants.ts`; `NgvLedBar` from `../dashboard/NgvLedBar`
- Produces:
  - `CheckinModal({ open, latestOdometerKm, initialEntry, onClose, onSave }: CheckinModalProps)` where `onSave: (entry: Omit<CheckinEntry, 'id'> & { id?: string }) => void`
  - `NgvRefuelModal({ open, latestOdometerKm, currentFuelMode, settings, initialEntry, onClose, onSave }: NgvRefuelModalProps)` where `onSave: (entry: Omit<RefuelNgvEntry, 'id'> & { id?: string }) => void`
  - `GasolineRefuelModal({ open, latestOdometerKm, settings, initialEntry, onClose, onSave }: GasolineRefuelModalProps)` where `onSave: (entry: Omit<RefuelGasolineEntry, 'id'> & { id?: string }) => void`

- [ ] **Step 1: Write the failing tests in `src/components/modals/Modals.test.tsx`**

Write tests verifying:
1. `CheckinModal`: tapping `แก๊สหมด` automatically switches `fuelMode` to `'gasoline'`; entering an odometer lower than `latestOdometerKm` shows a non-blocking Thai warning without blocking save; tapping a gasoline needle chip (`1/2`) saves `gasolineLevel: 0.5`; editing an existing `initialEntry` preserves its `id` and prefills values.
2. `NgvRefuelModal`: prefills `pricePerKg` from `settings.ngvPricePerKg` (`21.05`); typing `ngvKg = 10` auto-computes `totalCost = 210.5`; shows optional `วิ่งน้ำมันก่อนเติมกี่ กม.` field when `currentFuelMode === 'ngv'`; submits valid `RefuelNgvEntry`.
3. `GasolineRefuelModal`: auto-calculates the 3rd field from any 2 (`totalCost = 500`, `pricePerLiter = 36` -> `liters ≈ 13.89`); submits valid `RefuelGasolineEntry` with optional `gasolineLevelAfter`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/components/modals/Modals.test.tsx`
Expected: FAIL because modal files do not exist.

- [ ] **Step 3: Implement `CheckinModal.tsx`, `NgvRefuelModal.tsx`, `GasolineRefuelModal.tsx`, and `index.ts`**

Ensure all numeric inputs have `inputMode="numeric"` (odometer) or `inputMode="decimal"` (kg/liters/price/cost), large tap buttons, mobile bottom-sheet / centered-card layout, and clean edit-mode support (`initialEntry`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/components/modals/Modals.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/modals/
git commit -m "feat(ui): add Quick Check-in, NGV Refuel, and Gasoline Refuel modals"
```

---

## Module 4: Calculator, History, Settings Tabs, App Shell & Deployment Guide

### Task 8: Trip & Refuel Calculator Tab

**Files:**
- Create: `src/components/calculator/CalculatorTab.tsx`
- Test: `src/components/calculator/CalculatorTab.test.tsx`

**Interfaces:**
- Consumes: `DashboardMetrics`, `VehicleSettings` from `src/types.ts`; `calculateRefuelEstimate`, `calculateTripPlan` from `src/engine`
- Produces:
  - `CalculatorTab({ metrics, settings }: { metrics: DashboardMetrics; settings: VehicleSettings })`

- [ ] **Step 1: Write the failing tests in `src/components/calculator/CalculatorTab.test.tsx`**

Write tests verifying:
1. Mode A (`เติมเท่านี้วิ่งได้กี่โล?`): clicking quick presets (`9 กก.`, `10 กก.`, `11 กก.`, `200 บาท`, `250 บาท`) updates estimated distance using `metrics.effectiveNgvKmPerKg.value` and `settings.ngvPricePerKg`; switching to gasoline calculates with `settings.gasolineKmPerL` and `settings.gasolinePricePerLiter`.
2. Mode B (`วางแผนระยะทาง`): entering `100` km shows NGV cost, Gasoline cost, THB saved, and sufficiency badges comparing against `metrics.remainingNgvKm` and `metrics.combinedRemainingKm`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/components/calculator/CalculatorTab.test.tsx`
Expected: FAIL because `CalculatorTab` does not exist.

- [ ] **Step 3: Implement `src/components/calculator/CalculatorTab.tsx`**

Provide clean segmented toggle between Mode A and Mode B, quick-tap preset chips, `inputMode="decimal"` numeric fields, and transparent rate badges showing live `km/kg` source.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/components/calculator/CalculatorTab.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/calculator/
git commit -m "feat(ui): add Trip and Refuel Calculator tab"
```

---

### Task 9: History Tab

**Files:**
- Create: `src/components/history/HistoryTab.tsx`
- Test: `src/components/history/HistoryTab.test.tsx`

**Interfaces:**
- Consumes: `LogEntry`, `DashboardMetrics` from `src/types.ts`; `NGV_STATUS_LABELS` from `src/constants.ts`; `NgvLedBar` from `../dashboard/NgvLedBar`
- Produces:
  - `HistoryTab({ entries, metrics, onEditEntry, onDeleteEntry }: { entries: readonly LogEntry[]; metrics: DashboardMetrics; onEditEntry: (entry: LogEntry) => void; onDeleteEntry: (id: string) => void })`

- [ ] **Step 1: Write the failing tests in `src/components/history/HistoryTab.test.tsx`**

Write tests verifying:
1. Summary header toggles between `เดือนนี้` (`thisMonthSummary`) and `ทั้งหมด` (`allTimeSummary`).
2. Filter chips (`ทั้งหมด`, `เช็คอิน`, `เติมแก๊ส`, `เติมน้ำมัน`) filter the newest-first timeline accurately.
3. Clicking Edit invokes `onEditEntry(entry)`; clicking Delete prompts confirmation and calls `onDeleteEntry(entry.id)` only after confirming.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/components/history/HistoryTab.test.tsx`
Expected: FAIL because `HistoryTab` does not exist.

- [ ] **Step 3: Implement `src/components/history/HistoryTab.tsx`**

Display sorted entries newest-first (reversing chronological order), showing Thai date/time, odometer, `+Δ กม.` from `metrics.entryDeltaKmById`, LED dots / kg / liters / THB, fuel mode badge, and clean Edit + confirmable Delete actions.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/components/history/HistoryTab.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/history/
git commit -m "feat(ui): add History tab with summaries, filters, edit and delete"
```

---

### Task 10: Settings & Data Backup Tab

**Files:**
- Create: `src/components/settings/SettingsTab.tsx`
- Test: `src/components/settings/SettingsTab.test.tsx`

**Interfaces:**
- Consumes: `AppState`, `VehicleSettings`, `BackupValidationResult` from `src/types.ts`; `serializeBackupJson`, `getBackupFilename`, `parseAndValidateBackupJson`, `exportEntriesToCsv`, `getCsvFilename`, `triggerFileDownload` from `src/storage`
- Produces:
  - `SettingsTab({ state, onUpdateSettings, onImportState, onResetAllData }: SettingsTabProps)`

- [ ] **Step 1: Write the failing tests in `src/components/settings/SettingsTab.test.tsx`**

Write tests verifying:
1. Editing NGV price (`21.05` -> `22.50`) and clicking Save calls `onUpdateSettings` with updated numeric values.
2. Uploading a valid `.json` backup file displays entry count preview and only calls `onImportState` after user clicks confirm; uploading an invalid `.json` displays a Thai error without calling `onImportState`.
3. Clicking `ล้างข้อมูลทั้งหมด` requires double confirmation before calling `onResetAllData`.
4. Renders offline/PWA status badge and Thai Android Chrome Home Screen install tip.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/components/settings/SettingsTab.test.tsx`
Expected: FAIL because `SettingsTab` does not exist.

- [ ] **Step 3: Implement `src/components/settings/SettingsTab.tsx`**

Expose all 7 numeric settings from Spec §7.4, one-tap JSON export, file-picker JSON import with preview + confirmation, UTF-8 BOM CSV export, double-confirmed Reset All, and online/offline + Android PWA install guide.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/components/settings/SettingsTab.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/settings/
git commit -m "feat(ui): add Settings and JSON/CSV Backup tab"
```

---

### Task 11: App Shell Integration, End-to-End Tests & Thai Deployment README

**Files:**
- Modify: `src/App.tsx`
- Create: `src/App.test.tsx`
- Create: `README.md`

**Interfaces:**
- Consumes: `computeDashboardMetrics` from `src/engine`; `loadAppState`, `saveAppState`, `clearAppState`, `createDefaultAppState` from `src/storage`; `DashboardTab` from `src/components/dashboard`; `CheckinModal`, `NgvRefuelModal`, `GasolineRefuelModal` from `src/components/modals`; `CalculatorTab` from `src/components/calculator/CalculatorTab`; `HistoryTab` from `src/components/history/HistoryTab`; `SettingsTab` from `src/components/settings/SettingsTab`
- Produces: Full `App` component with 4-tab bottom navigation (`หน้าหลัก`, `คำนวณ`, `ประวัติ`, `ตั้งค่า`), persistent state sync, CRUD entry lifecycle, and deployment guide.

- [ ] **Step 1: Write the failing integration test in `src/App.test.tsx`**

Write integration tests verifying:
1. User opens app on Dashboard, taps `เติมแก๊ส NGV`, logs `100000 km / 10 kg`, sees updated odometer `100,000 กม.` and NGV range `~120 กม.` persisted in `localStorage`.
2. User switches to `ประวัติ`, sees the new entry, deletes it after confirming, and Dashboard resets cleanly.
3. Switching across all 4 bottom nav tabs (`หน้าหลัก`, `คำนวณ`, `ประวัติ`, `ตั้งค่า`) renders each screen cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/App.test.tsx`
Expected: FAIL against placeholder `src/App.tsx`.

- [ ] **Step 3: Implement `src/App.tsx` and write concise Thai `README.md`**

- `src/App.tsx`: initialize state via `loadAppState()`, sync to `saveAppState(state)` via `useEffect`, memoize `computeDashboardMetrics(state.entries, state.settings)`, handle add/update/delete entries with UUID generation (`crypto.randomUUID` with fallback), route edit clicks from History into the matching modal (`CheckinModal` / `NgvRefuelModal` / `GasolineRefuelModal`), render sticky header + active tab + fixed bottom 4-tab nav with safe-area padding + subtle toast banner on save/import/export.
- `README.md`: concise Thai instructions for local dev (`npm install`, `npm run dev`, `npm run build`, `npm test`), free static HTTPS hosting (GitHub Pages, Netlify Drop, Cloudflare Pages), and installing onto Android Chrome (`เพิ่มลงหน้าจอหลัก / ติดตั้งแอป`).

- [ ] **Step 4: Run full verification suite**

Run: `npx.cmd vitest run` and `npm.cmd run build`
Expected: All tests PASS and production PWA build succeeds with Service Worker (`dist/sw.js` & `dist/manifest.webmanifest`) generated.

- [ ] **Step 5: Commit**

```bash
git add src/App.tsx src/App.test.tsx README.md
git commit -m "feat: wire App shell, end-to-end tests, and Thai PWA deployment README"
```
