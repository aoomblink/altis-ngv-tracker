import { DOT_MIN_SAMPLES_FOR_LEARNED } from '../constants';
import type {
  DashboardMetrics,
  FuelMode,
  LogEntry,
  NgvRangeSource,
  NgvStatus,
  PeriodSummary,
  SegmentAttribution,
  VehicleSettings,
} from '../types';
import {
  computeDotCalibration,
  computeNgvEfficiency,
  computeTypicalFillKg,
} from './efficiency';
import { buildSegments, sortEntries } from './sortAndSegment';

export interface PeriodFilter {
  year: number;
  monthIndex: number;
}

export interface RefuelEstimateInput {
  fuel: 'ngv' | 'gasoline';
  amount?: number;
  costThb?: number;
}

export interface RefuelEstimateResult {
  fuelUnits: number;
  costThb: number;
  estimatedKm: number;
}

export interface TripPlanResult {
  ngvCostThb: number;
  gasolineCostThb: number;
  savingsThb: number;
  ngvKgNeeded: number;
  gasolineLitersNeeded: number;
  ngvEnough: boolean;
  combinedEnough: boolean | null;
}

function matchesPeriod(timestamp: string, filter?: PeriodFilter): boolean {
  if (!filter) {
    return true;
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  return (
    date.getFullYear() === filter.year &&
    date.getMonth() === filter.monthIndex
  );
}

export function computePeriodSummary(
  sortedEntries: readonly LogEntry[],
  segments: readonly SegmentAttribution[],
  filter?: PeriodFilter,
): PeriodSummary {
  let totalNgvSpent = 0;
  let totalNgvKg = 0;
  let totalGasolineSpent = 0;
  let totalGasolineLiters = 0;
  let ngvKmTracked = 0;
  let gasolineKmTracked = 0;
  let totalKmTracked = 0;

  for (let i = 0; i < sortedEntries.length; i += 1) {
    const entry = sortedEntries[i];
    if (!matchesPeriod(entry.timestamp, filter)) {
      continue;
    }

    if (entry.type === 'refuel_ngv') {
      totalNgvSpent += entry.totalCost;
      totalNgvKg += entry.ngvKg;
    } else if (entry.type === 'refuel_gasoline') {
      totalGasolineSpent += entry.totalCost;
      totalGasolineLiters += entry.liters;
    }

    if (i > 0) {
      const seg = segments[i - 1];
      if (seg) {
        ngvKmTracked += seg.ngvKm;
        gasolineKmTracked += seg.gasolineKm;
        totalKmTracked += seg.deltaKm;
      }
    }
  }

  const totalSpent = totalNgvSpent + totalGasolineSpent;
  const avgCostPerKm = totalKmTracked > 0 ? totalSpent / totalKmTracked : null;

  return {
    totalNgvSpent,
    totalNgvKg,
    totalGasolineSpent,
    totalGasolineLiters,
    totalSpent,
    ngvKmTracked,
    gasolineKmTracked,
    totalKmTracked,
    avgCostPerKm,
  };
}

export function computeDashboardMetrics(
  entries: readonly LogEntry[],
  settings: VehicleSettings,
  now: Date = new Date(),
): DashboardMetrics {
  const sortedEntries = sortEntries(entries);
  const segments = buildSegments(sortedEntries);

  const typicalFillKg = computeTypicalFillKg(
    sortedEntries,
    settings.ngvTankCapacityKg,
  );
  const effectiveNgvKmPerKg = computeNgvEfficiency(
    sortedEntries,
    segments,
    settings,
  );
  const effectiveKmPerKg = effectiveNgvKmPerKg.value;

  const dotCalibration = computeDotCalibration(
    sortedEntries,
    segments,
    effectiveKmPerKg,
    typicalFillKg,
  );

  const ngvCostPerKm =
    effectiveKmPerKg > 0 ? settings.ngvPricePerKg / effectiveKmPerKg : 0;
  const gasolineCostPerKm =
    settings.gasolineKmPerL > 0
      ? settings.gasolinePricePerLiter / settings.gasolineKmPerL
      : 0;

  const entryDeltaKmById: Record<string, number> = {};
  for (const seg of segments) {
    entryDeltaKmById[seg.toEntryId] = seg.deltaKm;
  }

  const thisMonthSummary = computePeriodSummary(sortedEntries, segments, {
    year: now.getFullYear(),
    monthIndex: now.getMonth(),
  });
  const allTimeSummary = computePeriodSummary(sortedEntries, segments);

  // Replay live NGV and Gasoline state deterministically
  let currentNgvStatus: NgvStatus = '4';
  let activeFuelMode: FuelMode = 'ngv';
  let hasSeenNgvEntry = false;
  let wasEmptyBeforeRefuel = false;
  let tankStartKg: number | null = null;
  let ngvKmSinceLastRefuel: number | null = null;
  let ngvKmSinceLastStatus = 0;
  let estimatedGasolineLiters: number | null = null;

  for (let i = 0; i < sortedEntries.length; i += 1) {
    const entry = sortedEntries[i];

    if (i > 0) {
      const seg = segments[i - 1];
      if (seg) {
        if (ngvKmSinceLastRefuel !== null) {
          ngvKmSinceLastRefuel += seg.ngvKm;
        }
        ngvKmSinceLastStatus += seg.ngvKm;

        if (estimatedGasolineLiters !== null) {
          if (seg.gasolineKm > 0 && settings.gasolineKmPerL > 0) {
            estimatedGasolineLiters -= seg.gasolineKm / settings.gasolineKmPerL;
          }
          if (seg.ngvKm > 0 && settings.startupGasolineLitersPer100NgvKm > 0) {
            estimatedGasolineLiters -=
              (seg.ngvKm / 100) * settings.startupGasolineLitersPer100NgvKm;
          }
          estimatedGasolineLiters = Math.max(0, estimatedGasolineLiters);
        }
      }
    }

    if (entry.type === 'checkin') {
      const statusChanged =
        !hasSeenNgvEntry || entry.ngvStatus !== currentNgvStatus;
      currentNgvStatus = entry.ngvStatus;
      activeFuelMode =
        entry.ngvStatus === 'empty' ? 'gasoline' : entry.fuelMode;
      hasSeenNgvEntry = true;
      if (statusChanged) {
        ngvKmSinceLastStatus = 0;
      }

      if (entry.ngvStatus === 'empty') {
        wasEmptyBeforeRefuel = true;
        tankStartKg = null;
        ngvKmSinceLastRefuel = null;
      }

      if (entry.gasolineLevel !== undefined) {
        const clamped = Math.max(0, Math.min(1, entry.gasolineLevel));
        estimatedGasolineLiters = clamped * settings.gasolineTankCapacityLiters;
      }
    } else if (entry.type === 'refuel_ngv') {
      const startedFromEmpty =
        wasEmptyBeforeRefuel || (entry.gasolineKmBeforeFill ?? 0) > 0;

      if (startedFromEmpty) {
        tankStartKg = entry.ngvKg;
      } else {
        let prevEstimatedRemainingKg = 0;
        if (
          tankStartKg !== null &&
          ngvKmSinceLastRefuel !== null &&
          effectiveKmPerKg > 0
        ) {
          prevEstimatedRemainingKg = Math.max(
            0,
            tankStartKg - ngvKmSinceLastRefuel / effectiveKmPerKg,
          );
        } else if (
          hasSeenNgvEntry &&
          currentNgvStatus !== 'empty' &&
          effectiveKmPerKg > 0
        ) {
          prevEstimatedRemainingKg = Math.max(
            0,
            (dotCalibration[currentNgvStatus].estimatedKm -
              ngvKmSinceLastStatus) /
              effectiveKmPerKg,
          );
        }

        let computedStartKg = Math.min(
          settings.ngvTankCapacityKg,
          prevEstimatedRemainingKg + entry.ngvKg,
        );
        if (entry.isFullFill) {
          computedStartKg = Math.min(
            settings.ngvTankCapacityKg,
            Math.max(typicalFillKg, entry.ngvKg, computedStartKg),
          );
        }
        tankStartKg = computedStartKg;
      }

      hasSeenNgvEntry = true;
      wasEmptyBeforeRefuel = false;
      ngvKmSinceLastRefuel = 0;
      ngvKmSinceLastStatus = 0;
      currentNgvStatus = entry.ngvStatusAfter;
      activeFuelMode = 'ngv';
    } else if (entry.type === 'refuel_gasoline') {
      if (entry.gasolineLevelAfter !== undefined) {
        const clamped = Math.max(0, Math.min(1, entry.gasolineLevelAfter));
        estimatedGasolineLiters = clamped * settings.gasolineTankCapacityLiters;
      } else {
        const baseLiters = estimatedGasolineLiters ?? 0;
        estimatedGasolineLiters = Math.min(
          settings.gasolineTankCapacityLiters,
          baseLiters + Math.max(0, entry.liters),
        );
      }
    }
  }

  const latestEntry =
    sortedEntries.length > 0 ? sortedEntries[sortedEntries.length - 1] : null;
  const latestOdometerKm = latestEntry ? latestEntry.odometerKm : null;
  const isNgvPausedOnGasoline =
    currentNgvStatus !== 'empty' && activeFuelMode === 'gasoline';

  // Remaining NGV km calculation
  let odoEstNgvKm: number | null = null;
  let dotEstNgvKm = 0;
  let remainingNgvKm = 0;
  let ngvRangeSource: NgvRangeSource = 'empty';

  if (currentNgvStatus === 'empty') {
    odoEstNgvKm = null;
    dotEstNgvKm = 0;
    remainingNgvKm = 0;
    ngvRangeSource = 'empty';
  } else {
    const dotStat = dotCalibration[currentNgvStatus];
    dotEstNgvKm = dotStat.estimatedKm;
    odoEstNgvKm =
      tankStartKg !== null && ngvKmSinceLastRefuel !== null
        ? Math.max(0, tankStartKg * effectiveKmPerKg - ngvKmSinceLastRefuel)
        : null;

    const hasLearnedDot =
      dotStat.source === 'real' &&
      dotStat.sampleCount >= DOT_MIN_SAMPLES_FOR_LEARNED;

    if (odoEstNgvKm !== null && hasLearnedDot) {
      if (currentNgvStatus === '1' || currentNgvStatus === 'red') {
        remainingNgvKm = 0.3 * odoEstNgvKm + 0.7 * dotEstNgvKm;
      } else {
        remainingNgvKm = 0.5 * odoEstNgvKm + 0.5 * dotEstNgvKm;
      }
      ngvRangeSource = 'blended';
    } else if (odoEstNgvKm !== null) {
      remainingNgvKm = odoEstNgvKm;
      ngvRangeSource = 'odometer';
    } else if (hasLearnedDot) {
      remainingNgvKm = Math.max(0, dotEstNgvKm - ngvKmSinceLastStatus);
      ngvRangeSource = 'led_learned';
    } else {
      remainingNgvKm = Math.max(0, dotEstNgvKm - ngvKmSinceLastStatus);
      ngvRangeSource = 'led_prior';
    }
  }

  // Remaining Gasoline & Combined Range
  let remainingGasolineLiters: number | null = null;
  let remainingGasolineKm: number | null = null;
  let remainingGasolineFraction: number | null = null;
  let combinedRemainingKm: number | null = null;

  if (estimatedGasolineLiters !== null) {
    remainingGasolineLiters = Math.max(
      0,
      Math.min(settings.gasolineTankCapacityLiters, estimatedGasolineLiters),
    );
    remainingGasolineKm = Math.max(
      0,
      remainingGasolineLiters * settings.gasolineKmPerL,
    );
    remainingGasolineFraction =
      settings.gasolineTankCapacityLiters > 0
        ? remainingGasolineLiters / settings.gasolineTankCapacityLiters
        : 0;
    combinedRemainingKm = remainingNgvKm + remainingGasolineKm;
  }

  return {
    latestEntry,
    latestOdometerKm,
    currentNgvStatus,
    activeFuelMode,
    isNgvPausedOnGasoline,
    effectiveNgvKmPerKg,
    typicalFillKg,
    ngvCostPerKm,
    gasolineCostPerKm,
    remainingNgvKm,
    odoEstNgvKm,
    dotEstNgvKm,
    ngvRangeSource,
    ngvKmSinceLastRefuel,
    remainingGasolineLiters,
    remainingGasolineKm,
    remainingGasolineFraction,
    combinedRemainingKm,
    dotCalibration,
    thisMonthSummary,
    allTimeSummary,
    entryDeltaKmById,
  };
}

export function calculateRefuelEstimate(
  input: RefuelEstimateInput,
  metrics: DashboardMetrics,
  settings: VehicleSettings,
): RefuelEstimateResult {
  const pricePerUnit =
    input.fuel === 'ngv'
      ? settings.ngvPricePerKg
      : settings.gasolinePricePerLiter;
  const kmPerUnit =
    input.fuel === 'ngv'
      ? metrics.effectiveNgvKmPerKg.value
      : settings.gasolineKmPerL;

  if (input.amount !== undefined && Number.isFinite(input.amount) && input.amount > 0) {
    const fuelUnits = input.amount;
    return {
      fuelUnits,
      costThb: fuelUnits * pricePerUnit,
      estimatedKm: fuelUnits * kmPerUnit,
    };
  }

  if (input.costThb !== undefined && Number.isFinite(input.costThb) && input.costThb > 0) {
    const costThb = input.costThb;
    const fuelUnits = pricePerUnit > 0 ? costThb / pricePerUnit : 0;
    return {
      fuelUnits,
      costThb,
      estimatedKm: fuelUnits * kmPerUnit,
    };
  }

  return {
    fuelUnits: 0,
    costThb: 0,
    estimatedKm: 0,
  };
}

export function calculateTripPlan(
  distanceKm: number,
  metrics: DashboardMetrics,
  settings: VehicleSettings,
): TripPlanResult {
  const safeKm = Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;
  const ngvKmPerKg = metrics.effectiveNgvKmPerKg.value;
  const ngvKgNeeded = ngvKmPerKg > 0 ? safeKm / ngvKmPerKg : 0;
  const ngvCostThb = ngvKgNeeded * settings.ngvPricePerKg;

  const gasolineLitersNeeded =
    settings.gasolineKmPerL > 0 ? safeKm / settings.gasolineKmPerL : 0;
  const gasolineCostThb = gasolineLitersNeeded * settings.gasolinePricePerLiter;

  const savingsThb = gasolineCostThb - ngvCostThb;
  const ngvEnough = metrics.remainingNgvKm >= safeKm;
  const combinedEnough =
    metrics.combinedRemainingKm === null
      ? null
      : metrics.combinedRemainingKm >= safeKm;

  return {
    ngvCostThb,
    gasolineCostThb,
    savingsThb,
    ngvKgNeeded,
    gasolineLitersNeeded,
    ngvEnough,
    combinedEnough,
  };
}
