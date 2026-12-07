import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HistoryTab } from './HistoryTab';
import type { DashboardMetrics, LogEntry } from '../../types';

const sampleEntries: LogEntry[] = [
  {
    id: 'r1',
    type: 'refuel_ngv',
    timestamp: '2026-11-28T08:00:00.000Z',
    odometerKm: 185000,
    ngvKg: 10.5,
    pricePerKg: 21.05,
    totalCost: 221.03,
    isFullFill: true,
    ngvStatusAfter: '4',
    note: 'ปั๊ม ปตท.',
  },
  {
    id: 'c1',
    type: 'checkin',
    timestamp: '2026-12-05T10:30:00.000Z',
    odometerKm: 185110,
    ngvStatus: 'empty',
    fuelMode: 'gasoline',
    gasolineLevel: 0.5,
    note: 'แก๊สหมดหน้าปากซอย',
  },
  {
    id: 'g1',
    type: 'refuel_gasoline',
    timestamp: '2026-12-06T14:15:00.000Z',
    odometerKm: 185150,
    liters: 13.89,
    pricePerLiter: 36,
    totalCost: 500,
    gasolineLevelAfter: 0.75,
    note: 'แก๊สโซฮอล์ 95',
  },
];

const sampleMetrics: DashboardMetrics = {
  latestEntry: sampleEntries[2],
  latestOdometerKm: 185150,
  currentNgvStatus: 'empty',
  activeFuelMode: 'gasoline',
  isNgvPausedOnGasoline: false,
  effectiveNgvKmPerKg: { value: 12.0, source: 'default', sampleCount: 0 },
  typicalFillKg: 10.5,
  ngvCostPerKm: 21.05 / 12,
  gasolineCostPerKm: 36 / 11.5,
  remainingNgvKm: 0,
  odoEstNgvKm: 0,
  dotEstNgvKm: 0,
  ngvRangeSource: 'empty',
  ngvKmSinceLastRefuel: 110,
  remainingGasolineLiters: 41.25,
  remainingGasolineKm: 474.38,
  remainingGasolineFraction: 0.75,
  combinedRemainingKm: 474.38,
  dotCalibration: {
    '4': { status: '4', estimatedKm: 100.8, source: 'default', sampleCount: 0, learnedMeanKm: null },
    '3': { status: '3', estimatedKm: 75.6, source: 'default', sampleCount: 0, learnedMeanKm: null },
    '2': { status: '2', estimatedKm: 50.4, source: 'default', sampleCount: 0, learnedMeanKm: null },
    '1': { status: '1', estimatedKm: 25.2, source: 'default', sampleCount: 0, learnedMeanKm: null },
    red: { status: 'red', estimatedKm: 12.6, source: 'default', sampleCount: 0, learnedMeanKm: null },
  },
  thisMonthSummary: {
    totalNgvSpent: 0,
    totalNgvKg: 0,
    totalGasolineSpent: 500,
    totalGasolineLiters: 13.89,
    totalSpent: 500,
    ngvKmTracked: 110,
    gasolineKmTracked: 40,
    totalKmTracked: 150,
    avgCostPerKm: 500 / 150,
  },
  allTimeSummary: {
    totalNgvSpent: 221.03,
    totalNgvKg: 10.5,
    totalGasolineSpent: 500,
    totalGasolineLiters: 13.89,
    totalSpent: 721.03,
    ngvKmTracked: 110,
    gasolineKmTracked: 40,
    totalKmTracked: 150,
    avgCostPerKm: 721.03 / 150,
  },
  entryDeltaKmById: {
    r1: 0,
    c1: 110,
    g1: 40,
  },
};

describe('HistoryTab', () => {
  it('toggles summary header between เดือนนี้ (thisMonthSummary) and ทั้งหมด (allTimeSummary)', async () => {
    const user = userEvent.setup();

    render(
      <HistoryTab
        entries={sampleEntries}
        metrics={sampleMetrics}
        onEditEntry={vi.fn()}
        onDeleteEntry={vi.fn()}
      />
    );

    const summarySection = screen.getByLabelText('สรุปค่าใช้จ่ายและระยะทาง');
    expect(within(summarySection).getByText('500 บ.')).toBeInTheDocument();
    expect(within(summarySection).getByText('150 กม.')).toBeInTheDocument();
    expect(within(summarySection).getByText('3.33 บาท/กม.')).toBeInTheDocument();

    // Switch to ทั้งหมด (All Time)
    const allTimeBtn = within(summarySection).getByRole('button', { name: 'ทั้งหมด' });
    await user.click(allTimeBtn);

    expect(within(summarySection).getByText('721.03 บ.')).toBeInTheDocument();
    expect(within(summarySection).getByText('4.81 บาท/กม.')).toBeInTheDocument();
  });

  it('orders timeline newest-first, displays +Δ กม., and filters accurately via filter chips', async () => {
    const user = userEvent.setup();

    render(
      <HistoryTab
        entries={sampleEntries}
        metrics={sampleMetrics}
        onEditEntry={vi.fn()}
        onDeleteEntry={vi.fn()}
      />
    );

    const items = screen.getAllByRole('article');
    expect(items).toHaveLength(3);
    // Newest first: g1 (185,150) -> c1 (185,110) -> r1 (185,000)
    expect(within(items[0]).getByText(/185,150 กม\./)).toBeInTheDocument();
    expect(within(items[0]).getByText(/\+40 กม\./)).toBeInTheDocument();
    expect(within(items[1]).getByText(/185,110 กม\./)).toBeInTheDocument();
    expect(within(items[1]).getByText(/\+110 กม\./)).toBeInTheDocument();
    expect(within(items[2]).getByText(/185,000 กม\./)).toBeInTheDocument();

    const filterGroup = screen.getByLabelText('ตัวกรองประเภทประวัติ');

    // Filter: เช็คอิน
    await user.click(within(filterGroup).getByRole('button', { name: /เช็คอิน/ }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText(/แก๊สหมดหน้าปากซอย/)).toBeInTheDocument();

    // Filter: เติมแก๊ส
    await user.click(within(filterGroup).getByRole('button', { name: /เติมแก๊ส/ }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText(/ปั๊ม ปตท\./)).toBeInTheDocument();

    // Filter: เติมน้ำมัน
    await user.click(within(filterGroup).getByRole('button', { name: /เติมน้ำมัน/ }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText(/แก๊สโซฮอล์ 95/)).toBeInTheDocument();

    // Filter: ทั้งหมด
    await user.click(within(filterGroup).getByRole('button', { name: /ทั้งหมด/ }));
    expect(screen.getAllByRole('article')).toHaveLength(3);
  });

  it('calls onEditEntry on Edit click and requires confirmation before calling onDeleteEntry', async () => {
    const user = userEvent.setup();
    const onEditEntry = vi.fn();
    const onDeleteEntry = vi.fn();

    render(
      <HistoryTab
        entries={sampleEntries}
        metrics={sampleMetrics}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
      />
    );

    const firstCard = screen.getAllByRole('article')[0]; // g1

    // Edit
    await user.click(within(firstCard).getByRole('button', { name: /แก้ไข/ }));
    expect(onEditEntry).toHaveBeenCalledTimes(1);
    expect(onEditEntry).toHaveBeenCalledWith(sampleEntries[2]);

    // Delete -> cancel first
    await user.click(within(firstCard).getByRole('button', { name: /^ลบ$/ }));
    expect(onDeleteEntry).not.toHaveBeenCalled();
    await user.click(within(firstCard).getByRole('button', { name: /ยกเลิก/ }));
    expect(onDeleteEntry).not.toHaveBeenCalled();

    // Delete -> confirm
    await user.click(within(firstCard).getByRole('button', { name: /^ลบ$/ }));
    await user.click(within(firstCard).getByRole('button', { name: /ยืนยันลบ/ }));
    expect(onDeleteEntry).toHaveBeenCalledTimes(1);
    expect(onDeleteEntry).toHaveBeenCalledWith('g1');
  });

  it('renders clean Thai empty state when there are no entries', () => {
    render(
      <HistoryTab
        entries={[]}
        metrics={{
          ...sampleMetrics,
          thisMonthSummary: {
            ...sampleMetrics.thisMonthSummary,
            totalSpent: 0,
            totalKmTracked: 0,
            avgCostPerKm: null,
          },
        }}
        onEditEntry={vi.fn()}
        onDeleteEntry={vi.fn()}
      />
    );

    expect(screen.getByText(/ยังไม่มีประวัติการบันทึก/)).toBeInTheDocument();
  });
});
