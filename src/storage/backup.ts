import { DEFAULT_SETTINGS, NGV_STATUS_LABELS, SCHEMA_VERSION } from '../constants';
import type {
  AppState,
  BackupValidationResult,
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

const CSV_HEADERS: readonly string[] = [
  'วันที่-เวลา',
  'ประเภท',
  'เลขไมล์ (กม.)',
  'โหมดเชื้อเพลิง',
  'ไฟแก๊ส NGV',
  'แก๊สที่เติม (กก.)',
  'ราคาแก๊ส (บาท/กก.)',
  'เต็มถังตัด',
  'วิ่งน้ำมันก่อนเติม (กม.)',
  'น้ำมันที่เติม (ลิตร)',
  'ราคาน้ำมัน (บาท/ลิตร)',
  'ระดับน้ำมัน (%)',
  'ยอดเงิน (บาท)',
  'หมายเหตุ',
];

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

function formatDateYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sortEntriesInline(entries: readonly LogEntry[]): LogEntry[] {
  return [...entries].sort((a, b) => {
    if (a.odometerKm !== b.odometerKm) {
      return a.odometerKm - b.odometerKm;
    }
    const timeCmp = a.timestamp.localeCompare(b.timestamp);
    if (timeCmp !== 0) {
      return timeCmp;
    }
    return a.id.localeCompare(b.id);
  });
}

function escapeCsvCell(value: string): string {
  if (
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function validateAndMergeSettings(
  raw: unknown,
): { ok: true; settings: VehicleSettings } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, settings: { ...DEFAULT_SETTINGS } };
  }
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      error: 'ข้อมูลการตั้งค่า (settings) ในไฟล์สำรองไม่ถูกต้อง',
    };
  }

  let vehicleName = DEFAULT_SETTINGS.vehicleName;
  if (raw.vehicleName !== undefined) {
    if (typeof raw.vehicleName !== 'string' || raw.vehicleName.trim().length === 0) {
      return { ok: false, error: 'ชื่อรถในข้อมูลการตั้งค่าไม่ถูกต้อง' };
    }
    vehicleName = raw.vehicleName;
  }

  const positiveFields: Array<{
    key: Exclude<keyof VehicleSettings, 'vehicleName' | 'startupGasolineLitersPer100NgvKm'>;
    label: string;
  }> = [
    { key: 'ngvTankCapacityKg', label: 'ขนาดถังแก๊ส NGV' },
    { key: 'ngvPricePerKg', label: 'ราคาแก๊ส NGV ต่อ กก.' },
    { key: 'defaultNgvKmPerKg', label: 'อัตราสิ้นเปลืองแก๊ส NGV เริ่มต้น' },
    { key: 'gasolineTankCapacityLiters', label: 'ขนาดถังน้ำมัน' },
    { key: 'gasolinePricePerLiter', label: 'ราคาน้ำมันต่อลิตร' },
    { key: 'gasolineKmPerL', label: 'อัตราสิ้นเปลืองน้ำมัน' },
  ];

  const merged: VehicleSettings = {
    ...DEFAULT_SETTINGS,
    vehicleName,
  };

  for (const field of positiveFields) {
    const val = raw[field.key];
    if (val !== undefined) {
      if (!isPositiveFiniteNumber(val)) {
        return {
          ok: false,
          error: `ค่าการตั้งค่า "${field.label}" ต้องเป็นตัวเลขที่มากกว่า 0`,
        };
      }
      merged[field.key] = val;
    }
  }

  if (raw.startupGasolineLitersPer100NgvKm !== undefined) {
    if (!isNonNegativeFiniteNumber(raw.startupGasolineLitersPer100NgvKm)) {
      return {
        ok: false,
        error: 'ค่าการตั้งค่า "อัตราน้ำมันสตาร์ท" ต้องเป็นตัวเลขที่ไม่ติดลบ',
      };
    }
    merged.startupGasolineLitersPer100NgvKm = raw.startupGasolineLitersPer100NgvKm;
  }

  return { ok: true, settings: merged };
}

function validateEntry(
  raw: unknown,
  index: number,
): { ok: true; entry: LogEntry } | { ok: false; error: string } {
  const rowNum = index + 1;
  if (!isPlainObject(raw)) {
    return { ok: false, error: `รายการที่ ${rowNum}: รูปแบบข้อมูลไม่ถูกต้อง` };
  }

  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    return { ok: false, error: `รายการที่ ${rowNum}: ไม่พบรหัสอ้างอิง (id) ที่ถูกต้อง` };
  }

  if (
    typeof raw.timestamp !== 'string' ||
    raw.timestamp.trim().length === 0 ||
    Number.isNaN(Date.parse(raw.timestamp))
  ) {
    return { ok: false, error: `รายการที่ ${rowNum}: วันที่และเวลา (timestamp) ไม่ถูกต้อง` };
  }

  if (!isNonNegativeFiniteNumber(raw.odometerKm)) {
    return {
      ok: false,
      error: `รายการที่ ${rowNum}: เลขไมล์ (odometerKm) ต้องเป็นตัวเลขที่ไม่ติดลบ`,
    };
  }

  if (raw.note !== undefined && typeof raw.note !== 'string') {
    return { ok: false, error: `รายการที่ ${rowNum}: หมายเหตุ (note) ต้องเป็นข้อความ` };
  }

  if (raw.type === 'checkin') {
    if (typeof raw.ngvStatus !== 'string' || !VALID_NGV_STATUSES.has(raw.ngvStatus)) {
      return { ok: false, error: `รายการที่ ${rowNum}: สถานะไฟแก๊ส NGV ไม่ถูกต้อง` };
    }
    if (typeof raw.fuelMode !== 'string' || !VALID_FUEL_MODES.has(raw.fuelMode)) {
      return { ok: false, error: `รายการที่ ${rowNum}: โหมดเชื้อเพลิงไม่ถูกต้อง` };
    }
    if (raw.gasolineLevel !== undefined && !isUnitFraction(raw.gasolineLevel)) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ระดับเข็มน้ำมันต้องอยู่ระหว่าง 0 ถึง 1`,
      };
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
    return { ok: true, entry };
  }

  if (raw.type === 'refuel_ngv') {
    if (!isPositiveFiniteNumber(raw.ngvKg)) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ปริมาณแก๊ส NGV (ngvKg) ต้องมากกว่า 0`,
      };
    }
    if (!isPositiveFiniteNumber(raw.pricePerKg)) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ราคาแก๊สต่อ กก. (pricePerKg) ต้องมากกว่า 0`,
      };
    }
    if (!isPositiveFiniteNumber(raw.totalCost)) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ยอดเงินที่จ่าย (totalCost) ต้องมากกว่า 0`,
      };
    }
    if (typeof raw.isFullFill !== 'boolean') {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ค่าสถานะเติมเต็มถัง (isFullFill) ไม่ถูกต้อง`,
      };
    }
    if (
      typeof raw.ngvStatusAfter !== 'string' ||
      !VALID_NGV_ACTIVE_STATUSES.has(raw.ngvStatusAfter)
    ) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: สถานะไฟแก๊สหลังเติม (ngvStatusAfter) ไม่ถูกต้อง`,
      };
    }
    if (
      raw.gasolineKmBeforeFill !== undefined &&
      !isNonNegativeFiniteNumber(raw.gasolineKmBeforeFill)
    ) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ระยะวิ่งน้ำมันก่อนเติมต้องเป็นตัวเลขที่ไม่ติดลบ`,
      };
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
    return { ok: true, entry };
  }

  if (raw.type === 'refuel_gasoline') {
    if (!isPositiveFiniteNumber(raw.liters)) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ปริมาณน้ำมัน (liters) ต้องมากกว่า 0`,
      };
    }
    if (!isPositiveFiniteNumber(raw.pricePerLiter)) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ราคาน้ำมันต่อลิตร (pricePerLiter) ต้องมากกว่า 0`,
      };
    }
    if (!isPositiveFiniteNumber(raw.totalCost)) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ยอดเงินที่จ่าย (totalCost) ต้องมากกว่า 0`,
      };
    }
    if (
      raw.gasolineLevelAfter !== undefined &&
      !isUnitFraction(raw.gasolineLevelAfter)
    ) {
      return {
        ok: false,
        error: `รายการที่ ${rowNum}: ระดับเข็มน้ำมันหลังเติมต้องอยู่ระหว่าง 0 ถึง 1`,
      };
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
    return { ok: true, entry };
  }

  return {
    ok: false,
    error: `รายการที่ ${rowNum}: ประเภทข้อมูลไม่รองรับ`,
  };
}

export function serializeBackupJson(state: AppState): string {
  const payload: AppState = {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...state.settings },
    entries: state.entries,
    updatedAt: state.updatedAt || new Date().toISOString(),
  };
  return JSON.stringify(payload, null, 2);
}

export function getBackupFilename(date: Date = new Date()): string {
  return `altis-ngv-backup-${formatDateYmd(date)}.json`;
}

export function getCsvFilename(date: Date = new Date()): string {
  return `altis-ngv-history-${formatDateYmd(date)}.csv`;
}

export function parseAndValidateBackupJson(rawText: string): BackupValidationResult {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { ok: false, error: 'ไฟล์สำรองว่างเปล่า ไม่พบข้อมูลสำหรับนำเข้า' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'ไฟล์ JSON ไม่ถูกต้อง ไม่สามารถอ่านโครงสร้างข้อมูลได้',
    };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'รูปแบบไฟล์สำรองไม่ถูกต้อง (ต้องเป็นข้อมูล JSON Object)' };
  }

  const schemaVersion = parsed.schemaVersion;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return {
      ok: false,
      error: 'ไม่พบเวอร์ชันข้อมูล (schemaVersion) ที่ถูกต้องในไฟล์สำรอง',
    };
  }

  if (schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `ไฟล์สำรองนี้สร้างจากเวอร์ชันที่ใหม่กว่า (v${schemaVersion}) แอปปัจจุบันรองรับถึง v${SCHEMA_VERSION}`,
    };
  }

  if (!Array.isArray(parsed.entries)) {
    return {
      ok: false,
      error: 'ไม่พบรายการประวัติ (entries) ในไฟล์สำรอง',
    };
  }

  const settingsResult = validateAndMergeSettings(parsed.settings);
  if (!settingsResult.ok) {
    return settingsResult;
  }

  const validatedEntries: LogEntry[] = [];
  for (let i = 0; i < parsed.entries.length; i += 1) {
    const entryResult = validateEntry(parsed.entries[i], i);
    if (!entryResult.ok) {
      return entryResult;
    }
    validatedEntries.push(entryResult.entry);
  }

  const updatedAt =
    typeof parsed.updatedAt === 'string' &&
    parsed.updatedAt.trim().length > 0 &&
    !Number.isNaN(Date.parse(parsed.updatedAt))
      ? parsed.updatedAt
      : new Date().toISOString();

  const state: AppState = {
    schemaVersion: SCHEMA_VERSION,
    settings: settingsResult.settings,
    entries: validatedEntries,
    updatedAt,
  };

  return {
    ok: true,
    state,
    entryCount: validatedEntries.length,
  };
}

function formatGasolinePercent(level: number | undefined): string {
  if (level === undefined) {
    return '';
  }
  return String(Math.round(level * 1000) / 10);
}

export function exportEntriesToCsv(entries: readonly LogEntry[]): string {
  const sorted = sortEntriesInline(entries);
  const rows: string[] = [CSV_HEADERS.map(escapeCsvCell).join(',')];

  for (const entry of sorted) {
    let cells: string[];

    if (entry.type === 'checkin') {
      cells = [
        entry.timestamp,
        'เช็คอิน',
        String(entry.odometerKm),
        entry.fuelMode === 'gasoline' ? 'น้ำมัน' : 'แก๊ส NGV',
        NGV_STATUS_LABELS[entry.ngvStatus],
        '',
        '',
        '',
        '',
        '',
        '',
        formatGasolinePercent(entry.gasolineLevel),
        '',
        entry.note ?? '',
      ];
    } else if (entry.type === 'refuel_ngv') {
      cells = [
        entry.timestamp,
        'เติมแก๊ส NGV',
        String(entry.odometerKm),
        'แก๊ส NGV',
        NGV_STATUS_LABELS[entry.ngvStatusAfter],
        String(entry.ngvKg),
        String(entry.pricePerKg),
        entry.isFullFill ? 'ใช่' : 'ไม่ใช่',
        entry.gasolineKmBeforeFill !== undefined ? String(entry.gasolineKmBeforeFill) : '',
        '',
        '',
        '',
        String(entry.totalCost),
        entry.note ?? '',
      ];
    } else {
      cells = [
        entry.timestamp,
        'เติมน้ำมัน',
        String(entry.odometerKm),
        '',
        '',
        '',
        '',
        '',
        '',
        String(entry.liters),
        String(entry.pricePerLiter),
        formatGasolinePercent(entry.gasolineLevelAfter),
        String(entry.totalCost),
        entry.note ?? '',
      ];
    }

    rows.push(cells.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string,
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}
