import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS } from '../constants';
import type { LogEntry } from '../types';
import { sortEntries, buildSegments } from './sortAndSegment';
import {
  computeTypicalFillKg,
  computeNgvEfficiency,
  computeDotCalibration,
} from './efficiency';

function prepare(entries: LogEntry[]) {
  const sorted = sortEntries(entries);
  const segments = buildSegments(sorted);
  return { sorted, segments };
}

describe('computeTypicalFillKg', () => {
  it('returns fallback 10.5 kg when no NGV refuels exist', () => {
    expect(computeTypicalFillKg([])).toBe(10.5);
  });

  it('averages up to the last 5 NGV refuels', () => {
    const entries: LogEntry[] = [9, 10, 11, 10, 10, 11].map((kg, idx) => ({
      id: `r${idx}`,
      type: 'refuel_ngv',
      timestamp: `2026-12-0${idx + 1}T08:00:00Z`,
      odometerKm: 100000 + idx * 120,
      ngvKg: kg,
      pricePerKg: 21.05,
      totalCost: kg * 21.05,
      isFullFill: true,
      ngvStatusAfter: '4',
    }));
    // Last 5 are [10, 11, 10, 10, 11] => mean 10.4
    expect(computeTypicalFillKg(entries)).toBeCloseTo(10.4, 5);
  });

  it('ignores small top-ups (< 70% of tank capacity) when estimating typical full tank kg', () => {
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
    ];
    // 5.036 kg is a top-up from half-full, not a full empty-to-full tank -> keep 10.5 kg fallback
    expect(computeTypicalFillKg(entries, DEFAULT_SETTINGS.ngvTankCapacityKg)).toBe(10.5);
  });
});

describe('computeNgvEfficiency', () => {
  it('returns default efficiency when history is empty', () => {
    const result = computeNgvEfficiency([], [], DEFAULT_SETTINGS);
    expect(result).toEqual({
      value: 12.0,
      source: 'default',
      sampleCount: 0,
    });
  });

  it('computes Priority 1 empty-to-empty cycle with variable fill', () => {
    const { sorted, segments } = prepare([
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
        timestamp: '2026-12-01T08:10:00Z',
        odometerKm: 100005,
        ngvKg: 9.5,
        pricePerKg: 21.05,
        totalCost: 199.98,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'e2',
        type: 'checkin',
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 100119,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
    ]);

    const result = computeNgvEfficiency(sorted, segments, DEFAULT_SETTINGS);
    expect(result).toEqual({
      value: 12.0,
      source: 'real',
      sampleCount: 1,
    });
  });

  it('sums multiple refills inside one empty-to-empty cycle', () => {
    const { sorted, segments } = prepare([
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
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T14:00:00Z',
        odometerKm: 100070,
        ngvKg: 5.0,
        pricePerKg: 21.05,
        totalCost: 105.25,
        isFullFill: false,
        ngvStatusAfter: '3',
      },
      {
        id: 'e2',
        type: 'checkin',
        timestamp: '2026-12-02T10:00:00Z',
        odometerKm: 100195,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
    ]);

    const result = computeNgvEfficiency(sorted, segments, DEFAULT_SETTINGS);
    // 195 km / 15 kg = 13.0 km/kg
    expect(result).toEqual({
      value: 13.0,
      source: 'real',
      sampleCount: 1,
    });
  });

  it('closes cycle via implicit empty anchor (gasolineKmBeforeFill > 0) and excludes gasoline km', () => {
    const { sorted, segments } = prepare([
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
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 100100,
        ngvStatus: 'red',
        fuelMode: 'ngv',
      },
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T12:00:00Z',
        odometerKm: 100140,
        ngvKg: 10.5,
        pricePerKg: 21.05,
        totalCost: 221.03,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: 15,
      },
      {
        id: 'e2',
        type: 'checkin',
        timestamp: '2026-12-03T12:00:00Z',
        odometerKm: 100287,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
    ]);

    const result = computeNgvEfficiency(sorted, segments, DEFAULT_SETTINGS);
    // Cycle 1: 100 + (40 - 15) = 125 km / 10 kg = 12.5 km/kg
    // Cycle 2 (started by r2 implicit empty anchor): 147 km / 10.5 kg = 14.0 km/kg
    expect(result.source).toBe('real');
    expect(result.sampleCount).toBe(2);
    expect(result.value).toBeCloseTo((12.5 + 14.0) / 2, 5);
  });

  it('computes Priority 2 full-to-full cutoff cycle and ignores partial top-up as closing anchor', () => {
    const { sorted, segments } = prepare([
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvKg: 10.0,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T14:00:00Z',
        odometerKm: 100050,
        ngvKg: 4.0,
        pricePerKg: 21.05,
        totalCost: 84.2,
        isFullFill: false,
        ngvStatusAfter: '3',
      },
    ]);

    // Partial top-up should NOT close a full-to-full cycle
    expect(computeNgvEfficiency(sorted, segments, DEFAULT_SETTINGS)).toEqual({
      value: 12.0,
      source: 'default',
      sampleCount: 0,
    });

    // Adding a closing full fill sums the intervening partial top-up kg
    const withClose = prepare([
      ...sorted,
      {
        id: 'r3',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 100150,
        ngvKg: 6.0,
        pricePerKg: 21.05,
        totalCost: 126.3,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
    ]);

    const res = computeNgvEfficiency(
      withClose.sorted,
      withClose.segments,
      DEFAULT_SETTINGS,
    );
    // 150 km / (4 + 6 kg) = 15.0 km/kg
    expect(res).toEqual({
      value: 15.0,
      source: 'real',
      sampleCount: 1,
    });
  });

  it('discards outlier cycles (< 4 or > 30 km/kg) and averages only the most recent 5 valid cycles', () => {
    // Create 8 full-to-full cycles:
    // rates: 10 (old, dropped), 3.5 (outlier), 35 (outlier), 11, 12, 13, 14, 15 (last 5 valid)
    const entries: LogEntry[] = [
      {
        id: 'r0',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T00:00:00Z',
        odometerKm: 100000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
    ];
    const rates = [10, 3.5, 35, 11, 12, 13, 14, 15];
    let odo = 100000;
    rates.forEach((rate, idx) => {
      odo += rate * 10;
      entries.push({
        id: `r${idx + 1}`,
        type: 'refuel_ngv',
        timestamp: `2026-12-0${idx + 2}T00:00:00Z`,
        odometerKm: odo,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      });
    });

    const { sorted, segments } = prepare(entries);
    const res = computeNgvEfficiency(sorted, segments, DEFAULT_SETTINGS);
    // Last 5 valid: [11, 12, 13, 14, 15] -> mean 13.0
    expect(res).toEqual({
      value: 13.0,
      source: 'real',
      sampleCount: 5,
    });
  });
});

describe('computeDotCalibration', () => {
  it('uses priors when sampleCount < 2 and transitions to learned mean when >= 2 from explicit empty check-ins only', () => {
    const { sorted, segments } = prepare([
      // Cycle 1: explicit empty -> learns '2' = 40 km, 'red' = 12 km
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
        odometerKm: 100080,
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-01T11:00:00Z',
        odometerKm: 100108,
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

      // Cycle 2: ends in refuel with gasolineKmBeforeFill > 0 -> MUST NOT train dot calibration
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 100130,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c3',
        type: 'checkin',
        timestamp: '2026-12-02T10:00:00Z',
        odometerKm: 100200,
        ngvStatus: 'red',
        fuelMode: 'ngv',
      },
      {
        id: 'r3',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T12:00:00Z',
        odometerKm: 100250,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: 10,
      },

      // Cycle 3: ends in full-to-full refuel without empty -> MUST NOT train dot calibration
      {
        id: 'c4',
        type: 'checkin',
        timestamp: '2026-12-03T10:00:00Z',
        odometerKm: 100310,
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
      {
        id: 'r4',
        type: 'refuel_ngv',
        timestamp: '2026-12-03T12:00:00Z',
        odometerKm: 100330,
        ngvKg: 8,
        pricePerKg: 21.05,
        totalCost: 168.4,
        isFullFill: true,
        ngvStatusAfter: '4',
      },

      // Cycle 4: explicit empty with manual gasoline stretch in between -> learns '2' = 50 km, 'red' = 16 km
      {
        id: 'c5',
        type: 'checkin',
        timestamp: '2026-12-04T09:00:00Z',
        odometerKm: 100400,
        ngvStatus: '2',
        fuelMode: 'gasoline',
      },
      {
        id: 'c6',
        type: 'checkin',
        timestamp: '2026-12-04T10:00:00Z',
        odometerKm: 100430, // 30 km driven on gasoline — excluded from NGV remaining!
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
      {
        id: 'c7',
        type: 'checkin',
        timestamp: '2026-12-04T11:00:00Z',
        odometerKm: 100464,
        ngvStatus: 'red',
        fuelMode: 'ngv',
      },
      {
        id: 'e2',
        type: 'checkin',
        timestamp: '2026-12-04T12:00:00Z',
        odometerKm: 100480,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
    ]);

    const cal = computeDotCalibration(sorted, segments, 12.0, 10.0);

    // 'red': observations = [12, 16] => mean 14, source 'real', sampleCount 2
    expect(cal.red).toEqual({
      status: 'red',
      estimatedKm: 14,
      source: 'real',
      sampleCount: 2,
      learnedMeanKm: 14,
    });

    // '2': observations = [40, 50 (from c5), 50 (from c6)] => mean 46.6667, source 'real', sampleCount 3
    expect(cal['2'].source).toBe('real');
    expect(cal['2'].sampleCount).toBe(3);
    expect(cal['2'].estimatedKm).toBeCloseTo((40 + 50 + 50) / 3, 5);

    // '4': 0 observations => prior 0.8 * 10 * 12 = 96, source 'default'
    expect(cal['4']).toEqual({
      status: '4',
      estimatedKm: 96,
      source: 'default',
      sampleCount: 0,
      learnedMeanKm: null,
    });
  });

  it('ignores non-positive and > 250 km dot observations and keeps only the last 10', () => {
    const entries: LogEntry[] = [];
    let odo = 100000;
    // One outlier (> 250 km) and one zero-km observation
    entries.push(
      {
        id: 'r0',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T00:00:00Z',
        odometerKm: odo,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c_outlier',
        type: 'checkin',
        timestamp: '2026-12-01T01:00:00Z',
        odometerKm: odo,
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
      {
        id: 'c_zero',
        type: 'checkin',
        timestamp: '2026-12-01T02:00:00Z',
        odometerKm: odo + 260,
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
      {
        id: 'e0',
        type: 'checkin',
        timestamp: '2026-12-01T03:00:00Z',
        odometerKm: odo + 260,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
    );
    odo += 260;

    // Add 12 valid observations for '1': 11, 12, ..., 22 -> last 10 are 13..22 (mean 17.5)
    for (let i = 1; i <= 12; i += 1) {
      const rem = 10 + i;
      const day = String(i + 1).padStart(2, '0');
      entries.push(
        {
          id: `rf${i}`,
          type: 'refuel_ngv',
          timestamp: `2026-12-${day}T08:00:00Z`,
          odometerKm: odo,
          ngvKg: 10,
          pricePerKg: 21.05,
          totalCost: 210.5,
          isFullFill: true,
          ngvStatusAfter: '4',
        },
        {
          id: `ck${i}`,
          type: 'checkin',
          timestamp: `2026-12-${day}T10:00:00Z`,
          odometerKm: odo + 80,
          ngvStatus: '1',
          fuelMode: 'ngv',
        },
        {
          id: `em${i}`,
          type: 'checkin',
          timestamp: `2026-12-${day}T12:00:00Z`,
          odometerKm: odo + 80 + rem,
          ngvStatus: 'empty',
          fuelMode: 'gasoline',
        },
      );
      odo += 80 + rem;
    }

    const { sorted, segments } = prepare(entries);
    const cal = computeDotCalibration(sorted, segments, 12.0, 10.0);

    expect(cal['1'].sampleCount).toBe(10);
    expect(cal['1'].source).toBe('real');
    expect(cal['1'].estimatedKm).toBeCloseTo(17.5, 5);
  });

  it('keeps prior as estimatedKm when only 1 sample exists while exposing learnedMeanKm', () => {
    const { sorted, segments } = prepare([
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
        odometerKm: 100100,
        ngvStatus: 'red',
        fuelMode: 'ngv',
      },
      {
        id: 'e1',
        type: 'checkin',
        timestamp: '2026-12-01T11:00:00Z',
        odometerKm: 100118,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
    ]);

    const cal = computeDotCalibration(sorted, segments, 12.0, 10.0);
    expect(cal.red).toEqual({
      status: 'red',
      estimatedKm: 12, // prior: 0.1 * 10 * 12
      source: 'default',
      sampleCount: 1,
      learnedMeanKm: 18,
    });
  });
});
