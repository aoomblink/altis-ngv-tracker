import {
  DOT_MIN_SAMPLES_FOR_LEARNED,
  DOT_OBSERVATIONS_LIMIT,
  LED_PRIOR_FRACTIONS,
  MAX_VALID_DOT_REMAINING_KM,
  MAX_VALID_NGV_KM_PER_KG,
  MIN_VALID_NGV_KM_PER_KG,
  NGV_ACTIVE_LED_ORDER,
  RECENT_EFFICIENCY_CYCLES_LIMIT,
  TYPICAL_NGV_FILL_FALLBACK_KG,
} from '../constants';
import type {
  DotCalibrationStat,
  EfficiencyEstimate,
  LogEntry,
  NgvActiveLedStatus,
  SegmentAttribution,
  VehicleSettings,
} from '../types';

function mean(values: readonly number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function computeTypicalFillKg(
  sortedEntries: readonly LogEntry[],
  tankCapacityKg = 12,
): number {
  const minFullFillKg = Math.max(0, tankCapacityKg * 0.7);
  const fills: number[] = [];
  let wasEmpty = false;

  for (const entry of sortedEntries) {
    if (entry.type === 'checkin' && entry.ngvStatus === 'empty') {
      wasEmpty = true;
    } else if (entry.type === 'refuel_ngv' && entry.ngvKg > 0) {
      const startedFromEmpty =
        wasEmpty || (entry.gasolineKmBeforeFill ?? 0) > 0;
      if (
        entry.isFullFill &&
        (startedFromEmpty || entry.ngvKg >= minFullFillKg)
      ) {
        fills.push(entry.ngvKg);
      }
      wasEmpty = false;
    }
  }
  if (fills.length === 0) {
    return TYPICAL_NGV_FILL_FALLBACK_KG;
  }
  const recent = fills.slice(-RECENT_EFFICIENCY_CYCLES_LIMIT);
  return mean(recent);
}

function isValidEfficiency(rate: number): boolean {
  return (
    Number.isFinite(rate) &&
    rate >= MIN_VALID_NGV_KM_PER_KG &&
    rate <= MAX_VALID_NGV_KM_PER_KG
  );
}

export function computeNgvEfficiency(
  sortedEntries: readonly LogEntry[],
  segments: readonly SegmentAttribution[],
  settings: VehicleSettings,
): EfficiencyEstimate {
  const validCycles: number[] = [];

  // Priority 1: Empty-to-empty cycle state
  let emptyCycleOpen = false;
  let emptyCycleKg = 0;
  let emptyCycleNgvKm = 0;

  // Priority 2: Full-to-full cutoff cycle state
  let fullCycleOpen = false;
  let fullCycleNgvKm = 0;
  let fullCycleExtraTopupKg = 0;

  for (let i = 0; i < sortedEntries.length; i += 1) {
    const entry = sortedEntries[i];

    if (i > 0) {
      const seg = segments[i - 1];
      if (seg) {
        if (emptyCycleOpen) {
          emptyCycleNgvKm += seg.ngvKm;
        }
        if (fullCycleOpen) {
          fullCycleNgvKm += seg.ngvKm;
        }
      }
    }

    if (entry.type === 'checkin' && entry.ngvStatus === 'empty') {
      if (emptyCycleOpen && emptyCycleKg > 0 && emptyCycleNgvKm > 0) {
        const rate = emptyCycleNgvKm / emptyCycleKg;
        if (isValidEfficiency(rate)) {
          validCycles.push(rate);
        }
      }
      // Explicit empty opens a fresh empty-anchored cycle and resets full-to-full
      emptyCycleOpen = true;
      emptyCycleKg = 0;
      emptyCycleNgvKm = 0;

      fullCycleOpen = false;
      fullCycleNgvKm = 0;
      fullCycleExtraTopupKg = 0;
    } else if (entry.type === 'refuel_ngv') {
      const hasImplicitEmpty = (entry.gasolineKmBeforeFill ?? 0) > 0;

      if (hasImplicitEmpty) {
        // Implicit empty anchor immediately precedes this refill
        if (emptyCycleOpen && emptyCycleKg > 0 && emptyCycleNgvKm > 0) {
          const rate = emptyCycleNgvKm / emptyCycleKg;
          if (isValidEfficiency(rate)) {
            validCycles.push(rate);
          }
        }
        // Start next empty-anchored cycle with this refill
        emptyCycleOpen = true;
        emptyCycleKg = entry.ngvKg > 0 ? entry.ngvKg : 0;
        emptyCycleNgvKm = 0;

        // Implicit empty invalidates any prior full-to-full cycle;
        // if this refill itself is a full fill, it can start a new full-to-full cycle
        fullCycleOpen = entry.isFullFill;
        fullCycleNgvKm = 0;
        fullCycleExtraTopupKg = 0;
      } else {
        // Normal NGV refuel (no empty anchor right before it)
        if (emptyCycleOpen && entry.ngvKg > 0) {
          emptyCycleKg += entry.ngvKg;
        }

        if (entry.isFullFill) {
          if (fullCycleOpen && fullCycleNgvKm > 0) {
            const totalKg = entry.ngvKg + fullCycleExtraTopupKg;
            if (totalKg > 0) {
              const rate = fullCycleNgvKm / totalKg;
              if (isValidEfficiency(rate)) {
                validCycles.push(rate);
              }
            }
          }
          fullCycleOpen = true;
          fullCycleNgvKm = 0;
          fullCycleExtraTopupKg = 0;
        } else if (fullCycleOpen && entry.ngvKg > 0) {
          fullCycleExtraTopupKg += entry.ngvKg;
        }
      }
    }
  }

  if (validCycles.length === 0) {
    return {
      value: settings.defaultNgvKmPerKg,
      source: 'default',
      sampleCount: 0,
    };
  }

  const recent = validCycles.slice(-RECENT_EFFICIENCY_CYCLES_LIMIT);
  return {
    value: mean(recent),
    source: 'real',
    sampleCount: recent.length,
  };
}

export function computeDotCalibration(
  sortedEntries: readonly LogEntry[],
  segments: readonly SegmentAttribution[],
  effectiveKmPerKg: number,
  typicalFillKg: number,
): Record<NgvActiveLedStatus, DotCalibrationStat> {
  const observations: Record<NgvActiveLedStatus, number[]> = {
    '4': [],
    '3': [],
    '2': [],
    '1': [],
    red: [],
  };

  let cumulativeNgvKm = 0;
  let pending: Array<{ status: NgvActiveLedStatus; cumulativeNgvKm: number }> =
    [];

  for (let i = 0; i < sortedEntries.length; i += 1) {
    const entry = sortedEntries[i];

    if (i > 0) {
      const seg = segments[i - 1];
      if (seg) {
        cumulativeNgvKm += seg.ngvKm;
      }
    }

    if (entry.type === 'refuel_ngv') {
      // Do NOT train dot calibration on any refuel (full-to-full or gasolineKmBeforeFill)
      pending = [];
    } else if (entry.type === 'checkin') {
      if (entry.ngvStatus === 'empty') {
        for (const item of pending) {
          const remaining = cumulativeNgvKm - item.cumulativeNgvKm;
          if (remaining > 0 && remaining <= MAX_VALID_DOT_REMAINING_KM) {
            observations[item.status].push(remaining);
          }
        }
        pending = [];
      } else {
        pending.push({
          status: entry.ngvStatus,
          cumulativeNgvKm,
        });
      }
    }
  }

  const fullTankRangeKm = typicalFillKg * effectiveKmPerKg;
  const result = {} as Record<NgvActiveLedStatus, DotCalibrationStat>;

  for (const status of NGV_ACTIVE_LED_ORDER) {
    const recent = observations[status].slice(-DOT_OBSERVATIONS_LIMIT);
    const sampleCount = recent.length;
    const learnedMeanKm = sampleCount > 0 ? mean(recent) : null;
    const priorKm = LED_PRIOR_FRACTIONS[status] * fullTankRangeKm;

    if (sampleCount >= DOT_MIN_SAMPLES_FOR_LEARNED && learnedMeanKm !== null) {
      result[status] = {
        status,
        estimatedKm: learnedMeanKm,
        source: 'real',
        sampleCount,
        learnedMeanKm,
      };
    } else {
      result[status] = {
        status,
        estimatedKm: priorKm,
        source: 'default',
        sampleCount,
        learnedMeanKm,
      };
    }
  }

  return result;
}
