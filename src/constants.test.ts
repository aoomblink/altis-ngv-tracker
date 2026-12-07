import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SETTINGS,
  GASOLINE_LEVEL_STEPS,
  LED_PRIOR_FRACTIONS,
  NGV_ACTIVE_LED_ORDER,
  SCHEMA_VERSION,
  STORAGE_KEY,
  TYPICAL_NGV_FILL_FALLBACK_KG,
} from './constants';

describe('spec defaults and constants', () => {
  it('matches Toyota Altis 2009 NGV + Gasoline default vehicle specs', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      vehicleName: 'Toyota Altis 2009',
      ngvTankCapacityKg: 12.0,
      ngvPricePerKg: 21.05,
      defaultNgvKmPerKg: 12.0,
      gasolineTankCapacityLiters: 55.0,
      gasolinePricePerLiter: 36.0,
      gasolineKmPerL: 11.5,
      startupGasolineLitersPer100NgvKm: 0.0,
    });
    expect(TYPICAL_NGV_FILL_FALLBACK_KG).toBe(10.5);
  });

  it('defines exact LED remaining-fraction priors in descending order', () => {
    expect(NGV_ACTIVE_LED_ORDER).toEqual(['4', '3', '2', '1', 'red']);
    expect(LED_PRIOR_FRACTIONS).toEqual({
      '4': 0.8,
      '3': 0.6,
      '2': 0.4,
      '1': 0.2,
      red: 0.1,
    });
  });

  it('defines 9 gasoline needle steps from E (0) to F (1) in 0.125 increments', () => {
    expect(GASOLINE_LEVEL_STEPS).toHaveLength(9);
    expect(GASOLINE_LEVEL_STEPS[0]).toEqual({ value: 0, label: 'E', percent: 0 });
    expect(GASOLINE_LEVEL_STEPS[4]).toEqual({ value: 0.5, label: '1/2', percent: 50 });
    expect(GASOLINE_LEVEL_STEPS[8]).toEqual({ value: 1, label: 'F', percent: 100 });
    for (let i = 1; i < GASOLINE_LEVEL_STEPS.length; i++) {
      expect(GASOLINE_LEVEL_STEPS[i].value - GASOLINE_LEVEL_STEPS[i - 1].value).toBeCloseTo(
        0.125,
        6
      );
    }
  });

  it('locks storage key and schema version', () => {
    expect(STORAGE_KEY).toBe('altis_ngv_tracker_state_v1');
    expect(SCHEMA_VERSION).toBe(1);
  });
});
