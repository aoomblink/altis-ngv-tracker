import type { FuelMode, LogEntry, SegmentAttribution } from '../types';

export function sortEntries(entries: readonly LogEntry[]): LogEntry[] {
  return [...entries].sort((a, b) => {
    if (a.odometerKm !== b.odometerKm) {
      return a.odometerKm - b.odometerKm;
    }
    const tsCmp = a.timestamp.localeCompare(b.timestamp);
    if (tsCmp !== 0) {
      return tsCmp;
    }
    return a.id.localeCompare(b.id);
  });
}

function resolveInitialFuelMode(entry: LogEntry): FuelMode {
  if (entry.type === 'checkin') {
    return entry.ngvStatus === 'empty' ? 'gasoline' : entry.fuelMode;
  }
  return 'ngv';
}

function nextFuelModeAfterEntry(entry: LogEntry, currentMode: FuelMode): FuelMode {
  if (entry.type === 'refuel_ngv') {
    return 'ngv';
  }
  if (entry.type === 'checkin') {
    return entry.ngvStatus === 'empty' ? 'gasoline' : entry.fuelMode;
  }
  return currentMode;
}

export function buildSegments(
  sortedEntries: readonly LogEntry[],
): SegmentAttribution[] {
  if (sortedEntries.length < 2) {
    return [];
  }

  const segments: SegmentAttribution[] = [];
  let activeMode: FuelMode = resolveInitialFuelMode(sortedEntries[0]);

  for (let i = 1; i < sortedEntries.length; i += 1) {
    const prev = sortedEntries[i - 1];
    const curr = sortedEntries[i];
    const deltaKm = Math.max(0, curr.odometerKm - prev.odometerKm);

    let ngvKm = 0;
    let gasolineKm = 0;

    if (activeMode === 'gasoline') {
      gasolineKm = deltaKm;
    } else if (
      curr.type === 'refuel_ngv' &&
      curr.gasolineKmBeforeFill !== undefined &&
      curr.gasolineKmBeforeFill > 0
    ) {
      gasolineKm = Math.min(deltaKm, curr.gasolineKmBeforeFill);
      ngvKm = deltaKm - gasolineKm;
    } else {
      ngvKm = deltaKm;
    }

    segments.push({
      fromEntryId: prev.id,
      toEntryId: curr.id,
      deltaKm,
      ngvKm,
      gasolineKm,
      mode: activeMode,
    });

    activeMode = nextFuelModeAfterEntry(curr, activeMode);
  }

  return segments;
}
