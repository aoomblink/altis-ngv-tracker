import { describe, it, expect, vi } from 'vitest';
import {
  serializeBackupJson,
  getBackupFilename,
  parseAndValidateBackupJson,
  exportEntriesToCsv,
  getCsvFilename,
  triggerFileDownload,
} from './index';
import { DEFAULT_SETTINGS, SCHEMA_VERSION } from '../constants';
import type { AppState, LogEntry } from '../types';

const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/;

function makeSampleState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      ...DEFAULT_SETTINGS,
      ngvPricePerKg: 21.55,
      startupGasolineLitersPer100NgvKm: 0.2,
    },
    entries: [
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: '2',
        fuelMode: 'ngv',
        gasolineLevel: 0.5,
        note: 'ไฟ 2 จุด ขับไปทำงาน',
      },
      {
        id: 'r1',
        type: 'refuel_ngv',
        timestamp: '2026-12-07T12:30:00Z',
        odometerKm: 185060,
        ngvKg: 10.25,
        pricePerKg: 21.55,
        totalCost: 220.89,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: 4,
        note: 'ปั๊ม ปตท. วิภาวดี',
      },
      {
        id: 'g1',
        type: 'refuel_gasoline',
        timestamp: '2026-12-07T17:45:00Z',
        odometerKm: 185110,
        liters: 13.89,
        pricePerLiter: 36,
        totalCost: 500,
        gasolineLevelAfter: 0.75,
        note: 'เติมแก๊สโซฮอล์ 95',
      },
    ],
    updatedAt: '2026-12-07T18:00:00Z',
  };
}

describe('backup JSON serialization and validation', () => {
  it('round-trips a full AppState with all 3 entry types', () => {
    const original = makeSampleState();
    const json = serializeBackupJson(original);
    const result = parseAndValidateBackupJson(json);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.entryCount).toBe(3);
      expect(result.state).toEqual(original);
    }
  });

  it('merges partial settings onto DEFAULT_SETTINGS when importing valid older backup', () => {
    const partialBackup = {
      schemaVersion: SCHEMA_VERSION,
      settings: {
        ngvPricePerKg: 22.0,
      },
      entries: [],
      updatedAt: '2026-12-07T10:00:00Z',
    };
    const result = parseAndValidateBackupJson(JSON.stringify(partialBackup));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.entryCount).toBe(0);
      expect(result.state.settings).toEqual({
        ...DEFAULT_SETTINGS,
        ngvPricePerKg: 22.0,
      });
    }
  });

  it('rejects malformed or structurally invalid JSON with Thai error messages', () => {
    const invalidCases: string[] = [
      '',
      '   ',
      '{broken json',
      'null',
      '[]',
      '"text"',
      JSON.stringify({ schemaVersion: SCHEMA_VERSION }),
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, entries: 'not-an-array' }),
      JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, settings: DEFAULT_SETTINGS, entries: [] }),
      JSON.stringify({ schemaVersion: 0, settings: DEFAULT_SETTINGS, entries: [] }),
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, settings: 'bad', entries: [] }),
      JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        settings: { ngvPricePerKg: -10 },
        entries: [],
      }),
    ];

    for (const raw of invalidCases) {
      const result = parseAndValidateBackupJson(raw);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.trim().length).toBeGreaterThan(0);
        expect(result.error).toMatch(THAI_CHAR_REGEX);
      }
    }
  });

  it('rejects hostile or invalid entries across all entry types with Thai errors', () => {
    const badEntries: unknown[] = [
      // Negative odometer
      {
        id: 'e1',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: -10,
        ngvStatus: '4',
        fuelMode: 'ngv',
      },
      // Invalid ngvStatus on checkin
      {
        id: 'e2',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: '5',
        fuelMode: 'ngv',
      },
      // Invalid fuelMode on checkin
      {
        id: 'e3',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: '2',
        fuelMode: 'diesel',
      },
      // gasolineLevel out of [0, 1]
      {
        id: 'e4',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: '2',
        fuelMode: 'ngv',
        gasolineLevel: 1.5,
      },
      // ngvKg <= 0
      {
        id: 'e5',
        type: 'refuel_ngv',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvKg: 0,
        pricePerKg: 21.05,
        totalCost: 200,
        isFullFill: true,
        ngvStatusAfter: '4',
      },
      // ngvStatusAfter cannot be 'empty'
      {
        id: 'e6',
        type: 'refuel_ngv',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: 'empty',
      },
      // Negative gasolineKmBeforeFill
      {
        id: 'e7',
        type: 'refuel_ngv',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: -3,
      },
      // Gasoline liters <= 0
      {
        id: 'e8',
        type: 'refuel_gasoline',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        liters: -5,
        pricePerLiter: 36,
        totalCost: 500,
      },
      // Unknown entry type
      {
        id: 'e9',
        type: 'maintenance',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
      },
      // Invalid timestamp
      {
        id: 'e10',
        type: 'checkin',
        timestamp: 'not-a-date',
        odometerKm: 185000,
        ngvStatus: '4',
        fuelMode: 'ngv',
      },
    ];

    for (const badEntry of badEntries) {
      const payload = JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        settings: DEFAULT_SETTINGS,
        entries: [badEntry],
        updatedAt: '2026-12-07T08:00:00Z',
      });
      const result = parseAndValidateBackupJson(payload);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.trim().length).toBeGreaterThan(0);
        expect(result.error).toMatch(THAI_CHAR_REGEX);
      }
    }
  });
});

describe('filenames', () => {
  it('formats backup and CSV filenames as YYYY-MM-DD', () => {
    const d = new Date('2026-12-07T10:00:00Z');
    expect(getBackupFilename(d)).toBe('altis-ngv-backup-2026-12-07.json');
    expect(getCsvFilename(d)).toBe('altis-ngv-history-2026-12-07.csv');
  });
});

describe('exportEntriesToCsv', () => {
  it('starts with UTF-8 BOM, includes Thai header row, and sorts entries inline', () => {
    const unsorted: LogEntry[] = [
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
        id: 'g1',
        type: 'refuel_gasoline',
        timestamp: '2026-12-06T08:00:00Z',
        odometerKm: 184950,
        liters: 14,
        pricePerLiter: 36,
        totalCost: 504,
        gasolineLevelAfter: 0.625,
      },
    ];

    const csv = exportEntriesToCsv(unsorted);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('เลขไมล์');
    expect(lines[0]).toContain('หมายเหตุ');
    // Chronological order: g1 (184950) -> c2 (185000, 08:00) -> r1 (185000, 08:05)
    expect(lines[1]).toContain('184950');
    expect(lines[1]).toContain('เติมน้ำมัน');
    expect(lines[2]).toContain('185000');
    expect(lines[2]).toContain('แก๊สหมด (น้ำมัน)');
    expect(lines[3]).toContain('เติมแก๊ส NGV');
    expect(lines[3]).toContain('10.5');
  });

  it('properly RFC-4180 quotes and escapes commas, double quotes, and newlines in Thai notes', () => {
    const entries: LogEntry[] = [
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-07T09:00:00Z',
        odometerKm: 185200,
        ngvStatus: 'red',
        fuelMode: 'ngv',
        note: 'รถติดมาก, "วิภาวดี"\nต้องรีบหาปั๊ม',
      },
    ];

    const csv = exportEntriesToCsv(entries);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"รถติดมาก, ""วิภาวดี""\nต้องรีบหาปั๊ม"');
  });
});

describe('triggerFileDownload', () => {
  it('creates an object URL, clicks a temporary download link, and revokes the URL', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      triggerFileDownload('{"ok":true}', 'test-backup.json', 'application/json');
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });
});
