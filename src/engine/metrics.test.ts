import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS } from '../constants';
import type { LogEntry, VehicleSettings } from '../types';
import { sortEntries, buildSegments } from './sortAndSegment';
import {
  computePeriodSummary,
  computeDashboardMetrics,
  calculateRefuelEstimate,
  calculateTripPlan,
} from './metrics';

describe('computeDashboardMetrics', () => {
  it('returns clean default metrics on empty log', () => {
    const metrics = computeDashboardMetrics([], DEFAULT_SETTINGS);

    expect(metrics.latestEntry).toBeNull();
    expect(metrics.latestOdometerKm).toBeNull();
    expect(metrics.currentNgvStatus).toBe('4');
    expect(metrics.activeFuelMode).toBe('ngv');
    expect(metrics.isNgvPausedOnGasoline).toBe(false);
    expect(metrics.effectiveNgvKmPerKg).toEqual({
      value: 12.0,
      source: 'default',
      sampleCount: 0,
    });
    expect(metrics.typicalFillKg).toBe(10.5);
    expect(metrics.ngvCostPerKm).toBeCloseTo(21.05 / 12.0, 6);
    expect(metrics.gasolineCostPerKm).toBeCloseTo(36.0 / 11.5, 6);
    expect(metrics.odoEstNgvKm).toBeNull();
    expect(metrics.ngvKmSinceLastRefuel).toBeNull();
    expect(metrics.ngvRangeSource).toBe('led_prior');
    // 0.8 * 10.5 * 12.0 = 100.8 km
    expect(metrics.dotEstNgvKm).toBeCloseTo(100.8, 5);
    expect(metrics.remainingNgvKm).toBeCloseTo(100.8, 5);
    expect(metrics.remainingGasolineLiters).toBeNull();
    expect(metrics.remainingGasolineKm).toBeNull();
    expect(metrics.remainingGasolineFraction).toBeNull();
    expect(metrics.combinedRemainingKm).toBeNull();
    expect(metrics.entryDeltaKmById).toEqual({});
    expect(metrics.allTimeSummary.avgCostPerKm).toBeNull();
    expect(metrics.thisMonthSummary.avgCostPerKm).toBeNull();
  });

  it('computes odometer countdown after empty refuel, gasolineKmBeforeFill refuel, and non-empty top-up', () => {
    // 1. After explicit empty -> tankStartKg = refuel.ngvKg
    const entriesAfterEmpty: LogEntry[] = [
      {
        id: 'e1',
        type: 'checkin',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:05:00Z',
        odometerKm: 100000,
        ngvKg: 10.0,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-01T12:00:00Z',
        odometerKm: 100045,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
    ];
    const m1 = computeDashboardMetrics(entriesAfterEmpty, DEFAULT_SETTINGS);
    expect(m1.ngvKmSinceLastRefuel).toBe(45);
    expect(m1.odoEstNgvKm).toBeCloseTo(10.0 * 12.0 - 45, 5); // 75 km
    expect(m1.remainingNgvKm).toBeCloseTo(75, 5);
    expect(m1.ngvRangeSource).toBe('odometer');

    // 2. Non-empty top-up: prevRemaining = 10 - 45/12 = 6.25 kg; top up 4 kg -> min(12, 10.25) = 10.25 kg
    const entriesAfterTopup: LogEntry[] = [
      ...entriesAfterEmpty,
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T14:00:00Z',
        odometerKm: 100045,
        ngvKg: 4.0,
        pricePerKg: 21.05,
        totalCost: 84.2,
        isFullFill: false,
        ngvStatusAfter: '4',
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-01T16:00:00Z',
        odometerKm: 100065,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
    ];
    const m2 = computeDashboardMetrics(entriesAfterTopup, DEFAULT_SETTINGS);
    expect(m2.ngvKmSinceLastRefuel).toBe(20);
    expect(m2.odoEstNgvKm).toBeCloseTo(10.25 * 12.0 - 20, 5); // 103 km

    // 3. Refuel with gasolineKmBeforeFill > 0 resets tankStartKg = refuel.ngvKg
    const entriesAfterImplicitEmpty: LogEntry[] = [
      ...entriesAfterTopup,
      {
        id: 'r3',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 100180,
        ngvKg: 9.5,
        pricePerKg: 21.05,
        totalCost: 199.98,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: 15,
      },
      {
        id: 'c3',
        type: 'checkin',
        timestamp: '2026-12-02T10:00:00Z',
        odometerKm: 100200,
        ngvStatus: '4',
        fuelMode: 'ngv',
      },
    ];
    const m3 = computeDashboardMetrics(entriesAfterImplicitEmpty, DEFAULT_SETTINGS);
    const eff = m3.effectiveNgvKmPerKg.value;
    expect(m3.ngvKmSinceLastRefuel).toBe(20);
    expect(m3.odoEstNgvKm).toBeCloseTo(9.5 * eff - 20, 5);
  });

  it('treats a small full-cutoff top-up (e.g. 106 THB / 5.036 kg) as a full tank, not a 5 kg tank', () => {
    const entries: LogEntry[] = [
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-08T08:00:00Z',
        odometerKm: 329685,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-11T08:00:00Z',
        odometerKm: 329739,
        ngvKg: 5.036,
        pricePerKg: 21.05,
        totalCost: 106,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-11T08:10:00Z',
        odometerKm: 329740,
        ngvStatus: '4',
        fuelMode: 'ngv',
      },
    ];

    const m = computeDashboardMetrics(entries, DEFAULT_SETTINGS);
    expect(m.typicalFillKg).toBe(10.5);
    // Full tank (10.5 kg * 12 km/kg = 126 km) minus 1 km driven = 125 km
    expect(m.remainingNgvKm).toBeCloseTo(125, 1);
    expect(m.dotCalibration['4'].estimatedKm).toBeCloseTo(100.8, 1);
  });

  it('decrements LED-based remaining NGV km when odometer increases while the LED dot stays the same', () => {
    const entries: LogEntry[] = [
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-08T08:00:00Z',
        odometerKm: 329685,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-09T08:00:00Z',
        odometerKm: 329715,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
    ];

    const m = computeDashboardMetrics(entries, DEFAULT_SETTINGS);
    // 3 dots prior = 0.6 * 10.5 * 12 = 75.6 km; drove 30 km on 3 dots => 45.6 km remaining
    expect(m.remainingNgvKm).toBeCloseTo(45.6, 1);
  });

  it('blends 50/50 for dots 4/3/2 and 30/70 for dot 1/red when learned dot samples >= 2', () => {
    // Build 2 explicit empty-to-empty cycles (each 10 kg -> 120 km => 12 km/kg)
    // Learning '2' = 40 km (samples [38, 42]) and 'red' = 15 km (samples [14, 16])
    const baseEntries: LogEntry[] = [
      {
        id: 'e0',
        type: 'checkin',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:05:00Z',
        odometerKm: 100000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c1a',
        type: 'checkin',
        timestamp: '2026-12-01T10:00:00Z',
        odometerKm: 100082,
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
      {
        id: 'c1b',
        type: 'checkin',
        timestamp: '2026-12-01T11:00:00Z',
        odometerKm: 100106,
        ngvStatus: 'red',
        fuelMode: 'ngv',
      },
      {
        id: 'e1',
        type: 'checkin',
        timestamp: '2026-12-01T12:00:00Z',
        odometerKm: 100120,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 100120,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c2a',
        type: 'checkin',
        timestamp: '2026-12-02T10:00:00Z',
        odometerKm: 100198,
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
      {
        id: 'c2b',
        type: 'checkin',
        timestamp: '2026-12-02T11:00:00Z',
        odometerKm: 100224,
        ngvStatus: 'red',
        fuelMode: 'ngv',
      },
      {
        id: 'e2',
        type: 'checkin',
        timestamp: '2026-12-02T12:00:00Z',
        odometerKm: 100240,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'r3',
        type: 'refuel_ngv',
        timestamp: '2026-12-03T08:00:00Z',
        odometerKm: 100240,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
    ];

    // Check-in at '2' after driving 60 km -> odoEst = 60, dotEst = 40 -> 50/50 = 50
    const mDot2 = computeDashboardMetrics(
      [
        ...baseEntries,
        {
          id: 'c3a',
          type: 'checkin',
          timestamp: '2026-12-03T10:00:00Z',
          odometerKm: 100300,
          ngvStatus: '2',
          fuelMode: 'ngv',
        },
      ],
      DEFAULT_SETTINGS,
    );
    expect(mDot2.ngvRangeSource).toBe('blended');
    expect(mDot2.odoEstNgvKm).toBeCloseTo(60, 5);
    expect(mDot2.dotEstNgvKm).toBeCloseTo(40, 5);
    expect(mDot2.remainingNgvKm).toBeCloseTo(0.5 * 60 + 0.5 * 40, 5);

    // Check-in at 'red' after driving 100 km -> odoEst = 20, dotEst = 15 -> 30/70 = 16.5
    const mRed = computeDashboardMetrics(
      [
        ...baseEntries,
        {
          id: 'c3b',
          type: 'checkin',
          timestamp: '2026-12-03T11:00:00Z',
          odometerKm: 100340,
          ngvStatus: 'red',
          fuelMode: 'ngv',
        },
      ],
      DEFAULT_SETTINGS,
    );
    expect(mRed.ngvRangeSource).toBe('blended');
    expect(mRed.odoEstNgvKm).toBeCloseTo(20, 5);
    expect(mRed.dotEstNgvKm).toBeCloseTo(15, 5);
    expect(mRed.remainingNgvKm).toBeCloseTo(0.3 * 20 + 0.7 * 15, 5);

    // Check-in at '1' with learned samples >= 2 also blends 30/70
    const entriesWithDot1: LogEntry[] = [
      ...baseEntries.slice(0, 4),
      {
        id: 'c1_dot1',
        type: 'checkin',
        timestamp: '2026-12-01T10:30:00Z',
        odometerKm: 100095, // 25 km to e1 (100120)
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
      ...baseEntries.slice(4, 8),
      {
        id: 'c2_dot1',
        type: 'checkin',
        timestamp: '2026-12-02T10:30:00Z',
        odometerKm: 100215, // 25 km to e2 (100240)
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
      ...baseEntries.slice(8),
      {
        id: 'c3_dot1',
        type: 'checkin',
        timestamp: '2026-12-03T10:30:00Z',
        odometerKm: 100330, // 90 km driven -> odoEst = 30, dotEst = 25 -> 0.3*30 + 0.7*25 = 26.5
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
    ];
    const mDot1 = computeDashboardMetrics(entriesWithDot1, DEFAULT_SETTINGS);
    expect(mDot1.ngvRangeSource).toBe('blended');
    expect(mDot1.odoEstNgvKm).toBeCloseTo(30, 5);
    expect(mDot1.dotEstNgvKm).toBeCloseTo(25, 5);
    expect(mDot1.remainingNgvKm).toBeCloseTo(0.3 * 30 + 0.7 * 25, 5);

    // Check-in at 'empty' -> 0 km and ngvRangeSource = 'empty'
    const mEmpty = computeDashboardMetrics(
      [
        ...baseEntries,
        {
          id: 'e3',
          type: 'checkin',
          timestamp: '2026-12-03T12:00:00Z',
          odometerKm: 100360,
          ngvStatus: 'empty',
          fuelMode: 'gasoline',
        },
      ],
      DEFAULT_SETTINGS,
    );
    expect(mEmpty.remainingNgvKm).toBe(0);
    expect(mEmpty.ngvRangeSource).toBe('empty');
    expect(mEmpty.isNgvPausedOnGasoline).toBe(false);
  });

  it('pauses NGV remaining km while running manual gasoline mode with dots remaining', () => {
    const entriesBeforeDrive: LogEntry[] = [
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-01T10:00:00Z',
        odometerKm: 100060,
        ngvStatus: '2',
        fuelMode: 'gasoline',
        gasolineLevel: 0.5, // 27.5 L
      },
    ];

    const mBefore = computeDashboardMetrics(entriesBeforeDrive, DEFAULT_SETTINGS);
    expect(mBefore.isNgvPausedOnGasoline).toBe(true);
    expect(mBefore.remainingNgvKm).toBeCloseTo(60, 5);
    expect(mBefore.remainingGasolineLiters).toBeCloseTo(27.5, 5);

    // Drive 40 km while still in manual gasoline mode
    const entriesAfterDrive: LogEntry[] = [
      ...entriesBeforeDrive,
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-01T11:00:00Z',
        odometerKm: 100100,
        ngvStatus: '2',
        fuelMode: 'gasoline',
      },
    ];
    const mAfter = computeDashboardMetrics(entriesAfterDrive, DEFAULT_SETTINGS);
    expect(mAfter.isNgvPausedOnGasoline).toBe(true);
    expect(mAfter.activeFuelMode).toBe('gasoline');
    expect(mAfter.currentNgvStatus).toBe('2');
    // NGV remaining stays paused at 60 km!
    expect(mAfter.remainingNgvKm).toBeCloseTo(60, 5);
    // Gasoline drops by 40 / 11.5 L
    const expectedLiters = 27.5 - 40 / 11.5;
    expect(mAfter.remainingGasolineLiters).toBeCloseTo(expectedLiters, 5);
    expect(mAfter.remainingGasolineKm).toBeCloseTo(expectedLiters * 11.5, 5);
    expect(mAfter.combinedRemainingKm).toBeCloseTo(
      mAfter.remainingNgvKm + mAfter.remainingGasolineKm!,
      5,
    );
  });

  it('re-anchors gasoline needle, caps refills at tank capacity, and applies optional startup burn', () => {
    const settingsWithStartup: VehicleSettings = {
      ...DEFAULT_SETTINGS,
      startupGasolineLitersPer100NgvKm: 0.5,
    };

    const entries: LogEntry[] = [
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-01T09:00:00Z',
        odometerKm: 100000,
        ngvStatus: '4',
        fuelMode: 'ngv',
        gasolineLevel: 0.5, // anchors to 27.5 L
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-01T11:00:00Z',
        odometerKm: 100100, // 100 NGV km -> subtracts 0.5 L startup burn => 27.0 L
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
      {
        id: 'g1',
        type: 'refuel_gasoline',
        timestamp: '2026-12-01T12:00:00Z',
        odometerKm: 100100,
        liters: 40, // 27 + 40 = 67 -> capped at 55 L
        pricePerLiter: 36,
        totalCost: 1440,
      },
    ];

    const metrics = computeDashboardMetrics(entries, settingsWithStartup);
    expect(metrics.remainingGasolineLiters).toBeCloseTo(55, 5);
    expect(metrics.remainingGasolineFraction).toBeCloseTo(1, 5);
    expect(metrics.remainingGasolineKm).toBeCloseTo(55 * 11.5, 5);

    // Verify startup burn alone before refuel g1
    const beforeRefuel = computeDashboardMetrics(
      entries.slice(0, 3),
      settingsWithStartup,
    );
    expect(beforeRefuel.remainingGasolineLiters).toBeCloseTo(27.0, 5);

    // Explicit gasolineLevelAfter on refuel_gasoline anchors directly instead of adding liters
    const withLevelAfter = computeDashboardMetrics(
      [
        ...entries.slice(0, 3),
        {
          id: 'g2',
          type: 'refuel_gasoline',
          timestamp: '2026-12-01T12:00:00Z',
          odometerKm: 100100,
          liters: 10,
          pricePerLiter: 36,
          totalCost: 360,
          gasolineLevelAfter: 0.75, // 41.25 L
        },
      ],
      settingsWithStartup,
    );
    expect(withLevelAfter.remainingGasolineLiters).toBeCloseTo(41.25, 5);
  });

  it('produces identical results regardless of input entry ordering (backdated entries)', () => {
    const ordered: LogEntry[] = [
      {
        id: 'e1',
        type: 'checkin',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:05:00Z',
        odometerKm: 185000,
        ngvKg: 12.4, // exceeds nominal 12 kg capacity on full fill
        pricePerKg: 21.05,
        totalCost: 261.02,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-01T12:00:00Z',
        odometerKm: 185050,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
    ];
    const shuffled = [ordered[2], ordered[0], ordered[1]];

    const mOrdered = computeDashboardMetrics(ordered, DEFAULT_SETTINGS);
    const mShuffled = computeDashboardMetrics(shuffled, DEFAULT_SETTINGS);

    expect(mShuffled).toEqual(mOrdered);
    // tankStartKg preserves full-fill 12.4 kg even above 12.0 kg nominal setting
    expect(mOrdered.odoEstNgvKm).toBeCloseTo(12.4 * 12.0 - 50, 5);
  });

  it('separates thisMonthSummary from allTimeSummary and populates entryDeltaKmById', () => {
    const entries: LogEntry[] = [
      {
        id: 'nov1',
        type: 'refuel_ngv',
        timestamp: '2026-11-20T08:00:00Z',
        odometerKm: 100000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'nov2',
        type: 'checkin',
        timestamp: '2026-11-21T08:00:00Z',
        odometerKm: 100100,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'dec1',
        type: 'refuel_ngv',
        timestamp: '2026-12-05T08:00:00Z',
        odometerKm: 100120,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'dec2',
        type: 'refuel_gasoline',
        timestamp: '2026-12-06T08:00:00Z',
        odometerKm: 100180,
        liters: 10,
        pricePerLiter: 36,
        totalCost: 360,
      },
    ];

    const now = new Date('2026-12-07T12:00:00Z');
    const metrics = computeDashboardMetrics(entries, DEFAULT_SETTINGS, now);

    expect(metrics.entryDeltaKmById).toEqual({
      nov2: 100,
      dec1: 20,
      dec2: 60,
    });

    // All-time: 180 km total (160 NGV, 20 gasoline), 421 NGV THB + 360 Gas THB = 781 THB
    expect(metrics.allTimeSummary.totalNgvSpent).toBeCloseTo(421, 5);
    expect(metrics.allTimeSummary.totalGasolineSpent).toBeCloseTo(360, 5);
    expect(metrics.allTimeSummary.totalSpent).toBeCloseTo(781, 5);
    expect(metrics.allTimeSummary.ngvKmTracked).toBe(160);
    expect(metrics.allTimeSummary.gasolineKmTracked).toBe(20);
    expect(metrics.allTimeSummary.totalKmTracked).toBe(180);
    expect(metrics.allTimeSummary.avgCostPerKm).toBeCloseTo(781 / 180, 5);

    // This month (Dec 2026): dec1 (+20 gas km, 210.5 NGV) + dec2 (+60 NGV km, 360 Gas)
    expect(metrics.thisMonthSummary.totalNgvSpent).toBeCloseTo(210.5, 5);
    expect(metrics.thisMonthSummary.totalGasolineSpent).toBeCloseTo(360, 5);
    expect(metrics.thisMonthSummary.totalSpent).toBeCloseTo(570.5, 5);
    expect(metrics.thisMonthSummary.totalKmTracked).toBe(80);
    expect(metrics.thisMonthSummary.avgCostPerKm).toBeCloseTo(570.5 / 80, 5);

    // Explicit computePeriodSummary check with 0 km month returns avgCostPerKm: null
    const sorted = sortEntries(entries);
    const segs = buildSegments(sorted);
    const janSummary = computePeriodSummary(sorted, segs, {
      year: 2026,
      monthIndex: 0,
    });
    expect(janSummary.totalKmTracked).toBe(0);
    expect(janSummary.avgCostPerKm).toBeNull();
  });
});

describe('calculateRefuelEstimate', () => {
  it('calculates NGV and Gasoline estimates from fuel amount or costThb', () => {
    const metrics = computeDashboardMetrics([], DEFAULT_SETTINGS);

    const ngvByKg = calculateRefuelEstimate(
      { fuel: 'ngv', amount: 10 },
      metrics,
      DEFAULT_SETTINGS,
    );
    expect(ngvByKg.fuelUnits).toBeCloseTo(10, 5);
    expect(ngvByKg.costThb).toBeCloseTo(210.5, 5);
    expect(ngvByKg.estimatedKm).toBeCloseTo(120, 5);

    const ngvByThb = calculateRefuelEstimate(
      { fuel: 'ngv', costThb: 250 },
      metrics,
      DEFAULT_SETTINGS,
    );
    expect(ngvByThb.costThb).toBeCloseTo(250, 5);
    expect(ngvByThb.fuelUnits).toBeCloseTo(250 / 21.05, 5);
    expect(ngvByThb.estimatedKm).toBeCloseTo((250 / 21.05) * 12, 5);

    const gasByThb = calculateRefuelEstimate(
      { fuel: 'gasoline', costThb: 500 },
      metrics,
      DEFAULT_SETTINGS,
    );
    expect(gasByThb.fuelUnits).toBeCloseTo(500 / 36, 5);
    expect(gasByThb.estimatedKm).toBeCloseTo((500 / 36) * 11.5, 5);
  });
});

describe('calculateTripPlan', () => {
  it('compares NGV vs Gasoline cost, calculates savings, and checks sufficiency', () => {
    const entries: LogEntry[] = [
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-01T08:10:00Z',
        odometerKm: 100000,
        ngvStatus: '4',
        fuelMode: 'ngv',
        gasolineLevel: 0.25, // 13.75 L -> 158.125 km
      },
    ];
    const metrics = computeDashboardMetrics(entries, DEFAULT_SETTINGS);
    // remainingNgvKm = 120 km, combinedRemainingKm = 278.125 km

    const shortTrip = calculateTripPlan(100, metrics, DEFAULT_SETTINGS);
    expect(shortTrip.ngvKgNeeded).toBeCloseTo(100 / 12, 5);
    expect(shortTrip.ngvCostThb).toBeCloseTo((100 / 12) * 21.05, 5);
    expect(shortTrip.gasolineLitersNeeded).toBeCloseTo(100 / 11.5, 5);
    expect(shortTrip.gasolineCostThb).toBeCloseTo((100 / 11.5) * 36, 5);
    expect(shortTrip.savingsThb).toBeCloseTo(
      shortTrip.gasolineCostThb - shortTrip.ngvCostThb,
      5,
    );
    expect(shortTrip.ngvEnough).toBe(true);
    expect(shortTrip.combinedEnough).toBe(true);

    const midTrip = calculateTripPlan(200, metrics, DEFAULT_SETTINGS);
    expect(midTrip.ngvEnough).toBe(false);
    expect(midTrip.combinedEnough).toBe(true);

    // Unknown gasoline level -> combinedEnough is null
    const noGasMetrics = computeDashboardMetrics([], DEFAULT_SETTINGS);
    const noGasTrip = calculateTripPlan(150, noGasMetrics, DEFAULT_SETTINGS);
    expect(noGasTrip.ngvEnough).toBe(false);
    expect(noGasTrip.combinedEnough).toBeNull();
  });
});
