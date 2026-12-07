import { describe, it, expect } from 'vitest';
import { sortEntries, buildSegments } from './sortAndSegment';
import type { LogEntry } from '../types';

describe('sortEntries', () => {
  it('sorts by odometerKm ascending, then timestamp ascending on ties', () => {
    const entries: LogEntry[] = [
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-07T08:05:00Z',
        odometerKm: 185000,
        ngvKg: 10.5,
        pricePerKg: 21.05,
        totalCost: 221.03,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-06T08:00:00Z',
        odometerKm: 184900,
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
    ];
    const sorted = sortEntries(entries);
    expect(sorted.map((e) => e.id)).toEqual(['c1', 'c2', 'r1']);
    // Does not mutate input array
    expect(entries.map((e) => e.id)).toEqual(['r1', 'c2', 'c1']);
  });

  it('uses id as final deterministic tie-breaker when odometer and timestamp match', () => {
    const entries: LogEntry[] = [
      {
        id: 'b',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
      {
        id: 'a',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
    ];
    expect(sortEntries(entries).map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('buildSegments', () => {
  it('returns empty array for 0 or 1 entries', () => {
    expect(buildSegments([])).toEqual([]);
    expect(
      buildSegments([
        {
          id: 'c1',
          type: 'checkin',
          timestamp: '2026-12-01T08:00:00Z',
          odometerKm: 100000,
          ngvStatus: '4',
          fuelMode: 'ngv',
        },
      ]),
    ).toEqual([]);
  });

  it('attributes NGV and gasoline segments across empty transition and refuel', () => {
    const sorted: LogEntry[] = [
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
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 100110,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'g1',
        type: 'refuel_gasoline',
        timestamp: '2026-12-02T09:00:00Z',
        odometerKm: 100130,
        liters: 15,
        pricePerLiter: 36,
        totalCost: 540,
      },
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T10:00:00Z',
        odometerKm: 100150,
        ngvKg: 11,
        pricePerKg: 21.05,
        totalCost: 231.55,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
    ];
    const segs = buildSegments(sorted);
    expect(segs).toEqual([
      {
        fromEntryId: 'r1',
        toEntryId: 'c1',
        deltaKm: 110,
        ngvKm: 110,
        gasolineKm: 0,
        mode: 'ngv',
      },
      {
        fromEntryId: 'c1',
        toEntryId: 'g1',
        deltaKm: 20,
        ngvKm: 0,
        gasolineKm: 20,
        mode: 'gasoline',
      },
      {
        fromEntryId: 'g1',
        toEntryId: 'r2',
        deltaKm: 20,
        ngvKm: 0,
        gasolineKm: 20,
        mode: 'gasoline',
      },
    ]);
  });

  it('splits gasolineKmBeforeFill on refuel_ngv and clamps to deltaKm', () => {
    const sorted: LogEntry[] = [
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T10:00:00Z',
        odometerKm: 100030,
        ngvKg: 10.5,
        pricePerKg: 21.05,
        totalCost: 221.03,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: 12,
      },
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T12:00:00Z',
        odometerKm: 100040,
        ngvKg: 10.0,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: 25,
      },
    ];
    const segs = buildSegments(sorted);
    expect(segs[0]).toMatchObject({
      deltaKm: 30,
      ngvKm: 18,
      gasolineKm: 12,
      mode: 'ngv',
    });
    expect(segs[1]).toMatchObject({
      deltaKm: 10,
      ngvKm: 0,
      gasolineKm: 10,
      mode: 'ngv',
    });
  });

  it('handles same-odometer empty check-in immediately followed by NGV refuel with deltaKm = 0', () => {
    const sorted = sortEntries([
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 185000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-02T08:00:00Z',
        odometerKm: 185120,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
      },
      {
        id: 'r2',
        type: 'refuel_ngv',
        timestamp: '2026-12-02T08:05:00Z',
        odometerKm: 185120,
        ngvKg: 10.5,
        pricePerKg: 21.05,
        totalCost: 221.03,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-02T12:00:00Z',
        odometerKm: 185150,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
    ]);
    const segs = buildSegments(sorted);
    expect(segs).toEqual([
      {
        fromEntryId: 'r1',
        toEntryId: 'c1',
        deltaKm: 120,
        ngvKm: 120,
        gasolineKm: 0,
        mode: 'ngv',
      },
      {
        fromEntryId: 'c1',
        toEntryId: 'r2',
        deltaKm: 0,
        ngvKm: 0,
        gasolineKm: 0,
        mode: 'gasoline',
      },
      {
        fromEntryId: 'r2',
        toEntryId: 'c2',
        deltaKm: 30,
        ngvKm: 30,
        gasolineKm: 0,
        mode: 'ngv',
      },
    ]);
  });

  it('respects manual gasoline mode while NGV still has dots and preserves mode across refuel_gasoline', () => {
    const sorted: LogEntry[] = [
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-01T08:00:00Z',
        odometerKm: 100000,
        ngvStatus: '2',
        fuelMode: 'gasoline',
      },
      {
        id: 'g1',
        type: 'refuel_gasoline',
        timestamp: '2026-12-01T09:00:00Z',
        odometerKm: 100025,
        liters: 10,
        pricePerLiter: 36,
        totalCost: 360,
      },
      {
        id: 'c2',
        type: 'checkin',
        timestamp: '2026-12-01T10:00:00Z',
        odometerKm: 100040,
        ngvStatus: '2',
        fuelMode: 'ngv',
      },
      {
        id: 'c3',
        type: 'checkin',
        timestamp: '2026-12-01T11:00:00Z',
        odometerKm: 100060,
        ngvStatus: '1',
        fuelMode: 'ngv',
      },
    ];
    const segs = buildSegments(sorted);
    expect(segs).toEqual([
      {
        fromEntryId: 'c1',
        toEntryId: 'g1',
        deltaKm: 25,
        ngvKm: 0,
        gasolineKm: 25,
        mode: 'gasoline',
      },
      {
        fromEntryId: 'g1',
        toEntryId: 'c2',
        deltaKm: 15,
        ngvKm: 0,
        gasolineKm: 15,
        mode: 'gasoline',
      },
      {
        fromEntryId: 'c2',
        toEntryId: 'c3',
        deltaKm: 20,
        ngvKm: 20,
        gasolineKm: 0,
        mode: 'ngv',
      },
    ]);
  });
});
