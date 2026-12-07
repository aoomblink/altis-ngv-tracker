export { sortEntries, buildSegments } from './sortAndSegment';
export {
  computeTypicalFillKg,
  computeNgvEfficiency,
  computeDotCalibration,
} from './efficiency';
export {
  computePeriodSummary,
  computeDashboardMetrics,
  calculateRefuelEstimate,
  calculateTripPlan,
} from './metrics';
export type {
  PeriodFilter,
  RefuelEstimateInput,
  RefuelEstimateResult,
  TripPlanResult,
} from './metrics';
