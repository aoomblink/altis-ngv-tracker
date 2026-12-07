import { describe, it, expect, beforeEach } from 'vitest';
import {
  createDefaultAppState,
  loadAppState,
  saveAppState,
  clearAppState,
} from './localStore';
import { DEFAULT_SETTINGS, SCHEMA_VERSION, STORAGE_KEY } from '../constants';
import type { AppState } from '../types';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('localStore', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
  });

  it('returns default app state when storage is empty', () => {
    const state = loadAppState(storage);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.entries).toEqual([]);
    expect(typeof state.updatedAt).toBe('string');
    expect(Number.isNaN(Date.parse(state.updatedAt))).toBe(false);
  });

  it('returns independent clones from createDefaultAppState', () => {
    const a = createDefaultAppState();
    const b = createDefaultAppState();
    a.settings.ngvPricePerKg = 25;
    a.entries.push({
      id: 'c1',
      type: 'checkin',
      timestamp: '2026-12-07T08:00:00Z',
      odometerKm: 185000,
      ngvStatus: '3',
      fuelMode: 'ngv',
    });
    expect(b.settings.ngvPricePerKg).toBe(DEFAULT_SETTINGS.ngvPricePerKg);
    expect(b.entries).toEqual([]);
  });

  it('round-trips entries and custom settings via saveAppState and loadAppState', () => {
    const customState: AppState = {
      schemaVersion: SCHEMA_VERSION,
      settings: {
        ...DEFAULT_SETTINGS,
        vehicleName: 'Altis คันเก่ง',
        ngvPricePerKg: 22.5,
        gasolinePricePerLiter: 37.25,
        startupGasolineLitersPer100NgvKm: 0.4,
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
          note: 'ขับไปทำงาน',
        },
        {
          id: 'r1',
          type: 'refuel_ngv',
          timestamp: '2026-12-07T12:00:00Z',
          odometerKm: 185050,
          ngvKg: 10.45,
          pricePerKg: 22.5,
          totalCost: 235.13,
          isFullFill: true,
          ngvStatusAfter: '4',
          gasolineKmBeforeFill: 5,
        },
        {
          id: 'g1',
          type: 'refuel_gasoline',
          timestamp: '2026-12-07T18:00:00Z',
          odometerKm: 185100,
          liters: 13.42,
          pricePerLiter: 37.25,
          totalCost: 500,
          gasolineLevelAfter: 0.75,
        },
      ],
      updatedAt: '2026-12-07T18:05:00Z',
    };

    saveAppState(customState, storage);
    const loaded = loadAppState(storage);

    expect(loaded).toEqual(customState);
  });

  it('merges partial settings safely onto DEFAULT_SETTINGS', () => {
    const partialStored = {
      schemaVersion: SCHEMA_VERSION,
      settings: {
        ngvPricePerKg: 21.8,
        gasolineKmPerL: 12.2,
        // missing startupGasolineLitersPer100NgvKm, vehicleName, etc.
      },
      entries: [],
      updatedAt: '2026-12-07T09:00:00Z',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(partialStored));

    const loaded = loadAppState(storage);
    expect(loaded.settings).toEqual({
      ...DEFAULT_SETTINGS,
      ngvPricePerKg: 21.8,
      gasolineKmPerL: 12.2,
    });
  });

  it('replaces invalid numeric settings fields with defaults while keeping valid ones', () => {
    const weirdSettings = {
      schemaVersion: SCHEMA_VERSION,
      settings: {
        ngvPricePerKg: -5,
        ngvTankCapacityKg: Number.NaN,
        defaultNgvKmPerKg: 13.5,
        startupGasolineLitersPer100NgvKm: -1,
      },
      entries: [],
      updatedAt: '2026-12-07T09:00:00Z',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(weirdSettings));

    const loaded = loadAppState(storage);
    expect(loaded.settings.ngvPricePerKg).toBe(DEFAULT_SETTINGS.ngvPricePerKg);
    expect(loaded.settings.ngvTankCapacityKg).toBe(DEFAULT_SETTINGS.ngvTankCapacityKg);
    expect(loaded.settings.defaultNgvKmPerKg).toBe(13.5);
    expect(loaded.settings.startupGasolineLitersPer100NgvKm).toBe(
      DEFAULT_SETTINGS.startupGasolineLitersPer100NgvKm,
    );
  });

  it('falls back safely to default state on corrupted JSON or wrong shape', () => {
    const corruptedPayloads = [
      '{not valid json!!!',
      'null',
      '[]',
      '"just a string"',
      '42',
      JSON.stringify({ foo: 'bar' }),
      JSON.stringify({ schemaVersion: 999, settings: DEFAULT_SETTINGS, entries: [] }),
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, settings: DEFAULT_SETTINGS, entries: 'not-array' }),
    ];

    for (const payload of corruptedPayloads) {
      storage.setItem(STORAGE_KEY, payload);
      const loaded = loadAppState(storage);
      expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
      expect(loaded.settings).toEqual(DEFAULT_SETTINGS);
      expect(loaded.entries).toEqual([]);
    }
  });

  it('drops malformed individual entries without crashing when loading state', () => {
    const mixedState = {
      schemaVersion: SCHEMA_VERSION,
      settings: DEFAULT_SETTINGS,
      entries: [
        {
          id: 'valid-1',
          type: 'checkin',
          timestamp: '2026-12-07T08:00:00Z',
          odometerKm: 185000,
          ngvStatus: '4',
          fuelMode: 'ngv',
        },
        {
          id: 'bad-1',
          type: 'unknown_type',
          timestamp: '2026-12-07T09:00:00Z',
          odometerKm: 185010,
        },
        {
          id: 'bad-2',
          type: 'refuel_ngv',
          timestamp: '2026-12-07T10:00:00Z',
          odometerKm: 185020,
          ngvKg: -2,
          pricePerKg: 21.05,
          totalCost: 200,
          isFullFill: true,
          ngvStatusAfter: '4',
        },
      ],
      updatedAt: '2026-12-07T10:05:00Z',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(mixedState));

    const loaded = loadAppState(storage);
    expect(loaded.entries).toHaveLength(1);
    expect(loaded.entries[0].id).toBe('valid-1');
  });

  it('removes STORAGE_KEY on clearAppState', () => {
    saveAppState(createDefaultAppState(), storage);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();

    clearAppState(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('does not throw if storage throws on read, write, or clear', () => {
    const brokenStorage: Storage = {
      length: 0,
      clear() {
        throw new Error('blocked');
      },
      getItem() {
        throw new Error('blocked');
      },
      key() {
        return null;
      },
      removeItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('quota exceeded');
      },
    };

    expect(() => loadAppState(brokenStorage)).not.toThrow();
    expect(loadAppState(brokenStorage).entries).toEqual([]);
    expect(() => saveAppState(createDefaultAppState(), brokenStorage)).not.toThrow();
    expect(() => clearAppState(brokenStorage)).not.toThrow();
  });

  it('defaults to window.localStorage when storage argument is omitted', () => {
    const mockWindowStorage = createMemoryStorage();
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      value: mockWindowStorage,
      configurable: true,
    });

    try {
      clearAppState();
      expect(loadAppState().entries).toEqual([]);

      const state = createDefaultAppState();
      state.settings.ngvPricePerKg = 23.1;
      saveAppState(state);
      expect(loadAppState().settings.ngvPricePerKg).toBe(23.1);

      clearAppState();
      expect(mockWindowStorage.getItem(STORAGE_KEY)).toBeNull();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });
});
