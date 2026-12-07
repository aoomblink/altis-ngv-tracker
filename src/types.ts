export type NgvStatus = '4' | '3' | '2' | '1' | 'red' | 'empty';

export type NgvActiveLedStatus = Exclude<NgvStatus, 'empty'>;

export type FuelMode = 'ngv' | 'gasoline';

export interface CheckinEntry {
  id: string;
  type: 'checkin';
  timestamp: string;
  odometerKm: number;
  ngvStatus: NgvStatus;
  fuelMode: FuelMode;
  gasolineLevel?: number;
  note?: string;
}

export interface RefuelNgvEntry {
  id: string;
  type: 'refuel_ngv';
  timestamp: string;
  odometerKm: number;
  ngvKg: number;
  pricePerKg: number;
  totalCost: number;
  isFullFill: boolean;
  ngvStatusAfter: NgvActiveLedStatus;
  gasolineKmBeforeFill?: number;
  note?: string;
}

export interface RefuelGasolineEntry {
  id: string;
  type: 'refuel_gasoline';
  timestamp: string;
  odometerKm: number;
  liters: number;
  pricePerLiter: number;
  totalCost: number;
  gasolineLevelAfter?: number;
  note?: string;
}

export type LogEntry = CheckinEntry | RefuelNgvEntry | RefuelGasolineEntry;

export interface VehicleSettings {
  vehicleName: string;
  ngvTankCapacityKg: number;
  ngvPricePerKg: number;
  defaultNgvKmPerKg: number;
  gasolineTankCapacityLiters: number;
  gasolinePricePerLiter: number;
  gasolineKmPerL: number;
  startupGasolineLitersPer100NgvKm: number;
}

export interface EfficiencyEstimate {
  value: number;
  source: 'real' | 'default';
  sampleCount: number;
}

export interface DotCalibrationStat {
  status: NgvActiveLedStatus;
  estimatedKm: number;
  source: 'real' | 'default';
  sampleCount: number;
  learnedMeanKm: number | null;
}

export interface SegmentAttribution {
  fromEntryId: string;
  toEntryId: string;
  deltaKm: number;
  ngvKm: number;
  gasolineKm: number;
  mode: FuelMode;
}

export interface PeriodSummary {
  totalNgvSpent: number;
  totalNgvKg: number;
  totalGasolineSpent: number;
  totalGasolineLiters: number;
  totalSpent: number;
  ngvKmTracked: number;
  gasolineKmTracked: number;
  totalKmTracked: number;
  avgCostPerKm: number | null;
}

export type NgvRangeSource =
  | 'empty'
  | 'blended'
  | 'odometer'
  | 'led_learned'
  | 'led_prior';

export interface DashboardMetrics {
  latestEntry: LogEntry | null;
  latestOdometerKm: number | null;
  currentNgvStatus: NgvStatus;
  activeFuelMode: FuelMode;
  isNgvPausedOnGasoline: boolean;
  effectiveNgvKmPerKg: EfficiencyEstimate;
  typicalFillKg: number;
  ngvCostPerKm: number;
  gasolineCostPerKm: number;
  remainingNgvKm: number;
  odoEstNgvKm: number | null;
  dotEstNgvKm: number;
  ngvRangeSource: NgvRangeSource;
  ngvKmSinceLastRefuel: number | null;
  remainingGasolineLiters: number | null;
  remainingGasolineKm: number | null;
  remainingGasolineFraction: number | null;
  combinedRemainingKm: number | null;
  dotCalibration: Record<NgvActiveLedStatus, DotCalibrationStat>;
  thisMonthSummary: PeriodSummary;
  allTimeSummary: PeriodSummary;
  entryDeltaKmById: Record<string, number>;
}

export interface AppState {
  schemaVersion: number;
  settings: VehicleSettings;
  entries: LogEntry[];
  updatedAt: string;
}

export interface GasolineLevelStep {
  value: number;
  label: string;
  percent: number;
}

export interface BackupValidationSuccess {
  ok: true;
  state: AppState;
  entryCount: number;
}

export interface BackupValidationError {
  ok: false;
  error: string;
}

export type BackupValidationResult =
  | BackupValidationSuccess
  | BackupValidationError;
