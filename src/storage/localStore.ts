import { DEFAULT_SETTINGS, SCHEMA_VERSION, STORAGE_KEY } from '../constants';
import type {
  AppState,
  CheckinEntry,
  FuelMode,
  LogEntry,
  NgvActiveLedStatus,
  NgvStatus,
  RefuelGasolineEntry,
  RefuelNgvEntry,
  VehicleSettings,
} from '../types';

const VALID_NGV_ACTIVE_STATUSES: ReadonlySet<string> = new Set<NgvActiveLedStatus>([
  '4',
  '3',
  '2',
  '1',
  'red',
]);

const VALID_NGV_STATUSES: ReadonlySet<string> = new Set<NgvStatus>([
  '4',
  '3',
  '2',
  '1',
  'red',
  'empty',
]);

const VALID_FUEL_MODES: ReadonlySet<string> = new Set<FuelMode>(['ngv', 'gasoline']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isUnitFraction(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function getDefaultStorage(): Storage | null {
  try {
    if (
      typeof window !== 'undefined' &&
      window.localStorage &&
      typeof window.localStorage.getItem === 'function' &&
      typeof window.localStorage.setItem === 'function' &&
      typeof window.localStorage.removeItem === 'function'
    ) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function mergeSettings(raw: unknown): VehicleSettings {
  if (!isPlainObject(raw)) {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    vehicleName:
      typeof raw.vehicleName === 'string' && raw.vehicleName.trim().length > 0
        ? raw.vehicleName
        : DEFAULT_SETTINGS.vehicleName,
    ngvTankCapacityKg: isPositiveFiniteNumber(raw.ngvTankCapacityKg)
      ? raw.ngvTankCapacityKg
      : DEFAULT_SETTINGS.ngvTankCapacityKg,
    ngvPricePerKg: isPositiveFiniteNumber(raw.ngvPricePerKg)
      ? raw.ngvPricePerKg
      : DEFAULT_SETTINGS.ngvPricePerKg,
    defaultNgvKmPerKg: isPositiveFiniteNumber(raw.defaultNgvKmPerKg)
      ? raw.defaultNgvKmPerKg
      : DEFAULT_SETTINGS.defaultNgvKmPerKg,
    gasolineTankCapacityLiters: isPositiveFiniteNumber(raw.gasolineTankCapacityLiters)
      ? raw.gasolineTankCapacityLiters
      : DEFAULT_SETTINGS.gasolineTankCapacityLiters,
    gasolinePricePerLiter: isPositiveFiniteNumber(raw.gasolinePricePerLiter)
      ? raw.gasolinePricePerLiter
      : DEFAULT_SETTINGS.gasolinePricePerLiter,
    gasolineKmPerL: isPositiveFiniteNumber(raw.gasolineKmPerL)
      ? raw.gasolineKmPerL
      : DEFAULT_SETTINGS.gasolineKmPerL,
    startupGasolineLitersPer100NgvKm: isNonNegativeFiniteNumber(
      raw.startupGasolineLitersPer100NgvKm,
    )
      ? raw.startupGasolineLitersPer100NgvKm
      : DEFAULT_SETTINGS.startupGasolineLitersPer100NgvKm,
  };
}

function sanitizeEntry(raw: unknown): LogEntry | null {
  if (!isPlainObject(raw)) {
    return null;
  }

  if (
    typeof raw.id !== 'string' ||
    raw.id.trim().length === 0 ||
    typeof raw.timestamp !== 'string' ||
    raw.timestamp.trim().length === 0 ||
    Number.isNaN(Date.parse(raw.timestamp)) ||
    !isNonNegativeFiniteNumber(raw.odometerKm)
  ) {
    return null;
  }

  if (raw.note !== undefined && typeof raw.note !== 'string') {
    return null;
  }

  if (raw.type === 'checkin') {
    if (
      typeof raw.ngvStatus !== 'string' ||
      !VALID_NGV_STATUSES.has(raw.ngvStatus) ||
      typeof raw.fuelMode !== 'string' ||
      !VALID_FUEL_MODES.has(raw.fuelMode)
    ) {
      return null;
    }
    if (raw.gasolineLevel !== undefined && !isUnitFraction(raw.gasolineLevel)) {
      return null;
    }

    const entry: CheckinEntry = {
      id: raw.id,
      type: 'checkin',
      timestamp: raw.timestamp,
      odometerKm: raw.odometerKm,
      ngvStatus: raw.ngvStatus as NgvStatus,
      fuelMode: raw.fuelMode as FuelMode,
    };
    if (raw.gasolineLevel !== undefined) {
      entry.gasolineLevel = raw.gasolineLevel;
    }
    if (raw.note !== undefined) {
      entry.note = raw.note;
    }
    return entry;
  }

  if (raw.type === 'refuel_ngv') {
    if (
      !isPositiveFiniteNumber(raw.ngvKg) ||
      !isPositiveFiniteNumber(raw.pricePerKg) ||
      !isPositiveFiniteNumber(raw.totalCost) ||
      typeof raw.isFullFill !== 'boolean' ||
      typeof raw.ngvStatusAfter !== 'string' ||
      !VALID_NGV_ACTIVE_STATUSES.has(raw.ngvStatusAfter)
    ) {
      return null;
    }
    if (
      raw.gasolineKmBeforeFill !== undefined &&
      !isNonNegativeFiniteNumber(raw.gasolineKmBeforeFill)
    ) {
      return null;
    }

    const entry: RefuelNgvEntry = {
      id: raw.id,
      type: 'refuel_ngv',
      timestamp: raw.timestamp,
      odometerKm: raw.odometerKm,
      ngvKg: raw.ngvKg,
      pricePerKg: raw.pricePerKg,
      totalCost: raw.totalCost,
      isFullFill: raw.isFullFill,
      ngvStatusAfter: raw.ngvStatusAfter as NgvActiveLedStatus,
    };
    if (raw.gasolineKmBeforeFill !== undefined) {
      entry.gasolineKmBeforeFill = raw.gasolineKmBeforeFill;
    }
    if (raw.note !== undefined) {
      entry.note = raw.note;
    }
    return entry;
  }

  if (raw.type === 'refuel_gasoline') {
    if (
      !isPositiveFiniteNumber(raw.liters) ||
      !isPositiveFiniteNumber(raw.pricePerLiter) ||
      !isPositiveFiniteNumber(raw.totalCost)
    ) {
      return null;
    }
    if (
      raw.gasolineLevelAfter !== undefined &&
      !isUnitFraction(raw.gasolineLevelAfter)
    ) {
      return null;
    }

    const entry: RefuelGasolineEntry = {
      id: raw.id,
      type: 'refuel_gasoline',
      timestamp: raw.timestamp,
      odometerKm: raw.odometerKm,
      liters: raw.liters,
      pricePerLiter: raw.pricePerLiter,
      totalCost: raw.totalCost,
    };
    if (raw.gasolineLevelAfter !== undefined) {
      entry.gasolineLevelAfter = raw.gasolineLevelAfter;
    }
    if (raw.note !== undefined) {
      entry.note = raw.note;
    }
    return entry;
  }

  return null;
}

export function createDefaultAppState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    entries: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadAppState(storage?: Storage): AppState {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return createDefaultAppState();
  }

  try {
    const raw = targetStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultAppState();
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return createDefaultAppState();
    }

    const schemaVersion = parsed.schemaVersion;
    if (
      typeof schemaVersion !== 'number' ||
      !Number.isInteger(schemaVersion) ||
      schemaVersion < 1 ||
      schemaVersion > SCHEMA_VERSION
    ) {
      return createDefaultAppState();
    }

    if (!Array.isArray(parsed.entries)) {
      return createDefaultAppState();
    }

    const entries: LogEntry[] = [];
    for (const item of parsed.entries) {
      const sanitized = sanitizeEntry(item);
      if (sanitized !== null) {
        entries.push(sanitized);
      }
    }

    const updatedAt =
      typeof parsed.updatedAt === 'string' &&
      parsed.updatedAt.trim().length > 0 &&
      !Number.isNaN(Date.parse(parsed.updatedAt))
        ? parsed.updatedAt
        : new Date().toISOString();

    return {
      schemaVersion: SCHEMA_VERSION,
      settings: mergeSettings(parsed.settings),
      entries,
      updatedAt,
    };
  } catch {
    return createDefaultAppState();
  }
}

export function saveAppState(state: AppState, storage?: Storage): void {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return;
  }

  try {
    const payload: AppState = {
      schemaVersion: SCHEMA_VERSION,
      settings: mergeSettings(state.settings),
      entries: state.entries,
      updatedAt: state.updatedAt || new Date().toISOString(),
    };
    targetStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage write errors (e.g. quota exceeded or private browsing restrictions)
  }
}

export function clearAppState(storage?: Storage): void {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return;
  }

  try {
    targetStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
