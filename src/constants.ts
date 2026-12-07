import type {
  GasolineLevelStep,
  NgvActiveLedStatus,
  NgvStatus,
  VehicleSettings,
} from './types';

export const STORAGE_KEY = 'altis_ngv_tracker_state_v1';
export const SCHEMA_VERSION = 1;

export const TYPICAL_NGV_FILL_FALLBACK_KG = 10.5;
export const MIN_VALID_NGV_KM_PER_KG = 4;
export const MAX_VALID_NGV_KM_PER_KG = 30;
export const RECENT_EFFICIENCY_CYCLES_LIMIT = 5;
export const DOT_OBSERVATIONS_LIMIT = 10;
export const DOT_MIN_SAMPLES_FOR_LEARNED = 2;
export const MAX_VALID_DOT_REMAINING_KM = 250;

export const DEFAULT_SETTINGS: VehicleSettings = {
  vehicleName: 'Toyota Altis 2009',
  ngvTankCapacityKg: 12.0,
  ngvPricePerKg: 21.05,
  defaultNgvKmPerKg: 12.0,
  gasolineTankCapacityLiters: 55.0,
  gasolinePricePerLiter: 36.0,
  gasolineKmPerL: 11.5,
  startupGasolineLitersPer100NgvKm: 0.0,
};

export const NGV_ACTIVE_LED_ORDER: readonly NgvActiveLedStatus[] = [
  '4',
  '3',
  '2',
  '1',
  'red',
] as const;

export const LED_PRIOR_FRACTIONS: Record<NgvActiveLedStatus, number> = {
  '4': 0.8,
  '3': 0.6,
  '2': 0.4,
  '1': 0.2,
  red: 0.1,
};

export const NGV_STATUS_LABELS: Record<NgvStatus, string> = {
  '4': '4 จุดเหลือง',
  '3': '3 จุดเหลือง',
  '2': '2 จุดเหลือง',
  '1': '1 จุดเหลือง',
  red: 'ไฟแดง',
  empty: 'แก๊สหมด (น้ำมัน)',
};

export const GASOLINE_LEVEL_STEPS: readonly GasolineLevelStep[] = [
  { value: 0, label: 'E', percent: 0 },
  { value: 0.125, label: '1/8', percent: 12.5 },
  { value: 0.25, label: '1/4', percent: 25 },
  { value: 0.375, label: '3/8', percent: 37.5 },
  { value: 0.5, label: '1/2', percent: 50 },
  { value: 0.625, label: '5/8', percent: 62.5 },
  { value: 0.75, label: '3/4', percent: 75 },
  { value: 0.875, label: '7/8', percent: 87.5 },
  { value: 1, label: 'F', percent: 100 },
] as const;
