import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DashboardTab, NgvLedBar } from './index';
import { DEFAULT_SETTINGS } from '../../constants';
import type { DashboardMetrics, PeriodSummary } from '../../types';

const emptySummary: PeriodSummary = {
  totalNgvSpent: 0,
  totalNgvKg: 0,
  totalGasolineSpent: 0,
  totalGasolineLiters: 0,
  totalSpent: 0,
  ngvKmTracked: 0,
  gasolineKmTracked: 0,
  totalKmTracked: 0,
  avgCostPerKm: null,
};

function makeMetrics(overrides: Partial<DashboardMetrics> = {}): DashboardMetrics {
  return {
    latestEntry: {
      id: 'c1',
      type: 'checkin',
      timestamp: '2026-12-07T08:00:00Z',
      odometerKm: 185420,
      ngvStatus: '2',
      fuelMode: 'ngv',
      gasolineLevel: 0.5,
    },
    latestOdometerKm: 185420,
    currentNgvStatus: '2',
    activeFuelMode: 'ngv',
    isNgvPausedOnGasoline: false,
    effectiveNgvKmPerKg: {
      value: 12.4,
      source: 'real',
      sampleCount: 3,
    },
    typicalFillKg: 10.5,
    ngvCostPerKm: 21.05 / 12.4,
    gasolineCostPerKm: 36.0 / 11.5,
    remainingNgvKm: 48.5,
    odoEstNgvKm: 52,
    dotEstNgvKm: 45,
    ngvRangeSource: 'blended',
    ngvKmSinceLastRefuel: 78,
    remainingGasolineLiters: 27.5,
    remainingGasolineKm: 316.25,
    remainingGasolineFraction: 0.5,
    combinedRemainingKm: 364.75,
    dotCalibration: {
      '4': { status: '4', estimatedKm: 104, source: 'real', sampleCount: 4, learnedMeanKm: 104 },
      '3': { status: '3', estimatedKm: 78, source: 'real', sampleCount: 3, learnedMeanKm: 78 },
      '2': { status: '2', estimatedKm: 45, source: 'real', sampleCount: 2, learnedMeanKm: 45 },
      '1': { status: '1', estimatedKm: 26, source: 'default', sampleCount: 1, learnedMeanKm: 24 },
      red: { status: 'red', estimatedKm: 13, source: 'default', sampleCount: 0, learnedMeanKm: null },
    },
    thisMonthSummary: emptySummary,
    allTimeSummary: emptySummary,
    entryDeltaKmById: {},
    ...overrides,
  };
}

describe('NgvLedBar', () => {
  it('renders 4 glowing amber dots when status is "4" and 1 red LED when status is "red"', () => {
    const { rerender, container } = render(<NgvLedBar status="4" />);
    expect(container.querySelectorAll('[data-led^="yellow-"][data-lit="true"]')).toHaveLength(4);
    expect(container.querySelector('[data-led="red"]')).toHaveAttribute('data-lit', 'false');

    rerender(<NgvLedBar status="red" compact />);
    expect(container.querySelectorAll('[data-led^="yellow-"][data-lit="true"]')).toHaveLength(0);
    expect(container.querySelector('[data-led="red"]')).toHaveAttribute('data-lit', 'true');
  });

  it('renders a crisp แก๊สหมด badge when status is "empty"', () => {
    render(<NgvLedBar status="empty" />);
    expect(screen.getByText('แก๊สหมด')).toBeInTheDocument();
  });
});

describe('DashboardTab', () => {
  it('renders hero NGV remaining km, breakdown subtitle, 5-LED bar, active mode badge, rate strip, and 3 quick action buttons', async () => {
    const user = userEvent.setup();
    const onOpenCheckin = vi.fn();
    const onOpenNgvRefuel = vi.fn();
    const onOpenGasolineRefuel = vi.fn();

    render(
      <DashboardTab
        metrics={makeMetrics()}
        settings={DEFAULT_SETTINGS}
        onOpenCheckin={onOpenCheckin}
        onOpenNgvRefuel={onOpenNgvRefuel}
        onOpenGasolineRefuel={onOpenGasolineRefuel}
      />
    );

    expect(screen.getByText(/~49 กม\./)).toBeInTheDocument();
    expect(screen.getByText('กำลังวิ่งแก๊ส')).toBeInTheDocument();
    expect(screen.getByText(/คำนวณจากไมล์ ~52 กม\./)).toBeInTheDocument();
    expect(screen.getByText(/สถิติไฟ 2 จุดเหลือง ~45 กม\./)).toBeInTheDocument();

    // Key rate strip
    expect(screen.getByText(/12\.4 กม\.\/กก\./)).toBeInTheDocument();
    expect(screen.getByText(/1\.70 บาท\/กม\./)).toBeInTheDocument();
    expect(screen.getByText(/185,420 กม\./)).toBeInTheDocument();

    // Gasoline and combined cards
    expect(screen.getByText('~316 กม.')).toBeInTheDocument();
    expect(screen.getByText('~365 กม.')).toBeInTheDocument();

    // Quick actions
    await user.click(screen.getByRole('button', { name: /\+ อัพเดตไมล์ \/ ไฟแก๊ส/ }));
    await user.click(screen.getByRole('button', { name: /เติมแก๊ส NGV/ }));
    await user.click(screen.getByRole('button', { name: /เติมน้ำมัน/ }));

    expect(onOpenCheckin).toHaveBeenCalledTimes(1);
    expect(onOpenNgvRefuel).toHaveBeenCalledTimes(1);
    expect(onOpenGasolineRefuel).toHaveBeenCalledTimes(1);
  });

  it('shows paused NGV badge when isNgvPausedOnGasoline is true while preserving remaining NGV and combined range', () => {
    render(
      <DashboardTab
        metrics={makeMetrics({
          activeFuelMode: 'gasoline',
          isNgvPausedOnGasoline: true,
          currentNgvStatus: '2',
          remainingNgvKm: 48.5,
          remainingGasolineKm: 316.25,
          combinedRemainingKm: 364.75,
        })}
        settings={DEFAULT_SETTINGS}
        onOpenCheckin={vi.fn()}
        onOpenNgvRefuel={vi.fn()}
        onOpenGasolineRefuel={vi.fn()}
      />
    );

    expect(screen.getByText('สลับวิ่งน้ำมัน • แก๊สคงเหลือชั่วคราว')).toBeInTheDocument();
    expect(screen.getByText(/~49 กม\./)).toBeInTheDocument();
    expect(screen.getByText(/~365 กม\./)).toBeInTheDocument();
  });

  it('shows ยังไม่ระบุระดับน้ำมัน prompt when remainingGasolineKm is null', () => {
    render(
      <DashboardTab
        metrics={makeMetrics({
          remainingGasolineLiters: null,
          remainingGasolineKm: null,
          remainingGasolineFraction: null,
          combinedRemainingKm: null,
        })}
        settings={DEFAULT_SETTINGS}
        onOpenCheckin={vi.fn()}
        onOpenNgvRefuel={vi.fn()}
        onOpenGasolineRefuel={vi.fn()}
      />
    );

    expect(screen.getByText('ยังไม่ระบุระดับน้ำมัน')).toBeInTheDocument();
  });

  it('renders Learned LED Calibration Card with all 5 LED rows and ค่าตั้งต้น vs จากข้อมูลจริง N รอบ labels', () => {
    render(
      <DashboardTab
        metrics={makeMetrics()}
        settings={DEFAULT_SETTINGS}
        onOpenCheckin={vi.fn()}
        onOpenNgvRefuel={vi.fn()}
        onOpenGasolineRefuel={vi.fn()}
      />
    );

    expect(screen.getByText('4 จุดเหลือง')).toBeInTheDocument();
    expect(screen.getByText('3 จุดเหลือง')).toBeInTheDocument();
    expect(screen.getAllByText('2 จุดเหลือง').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('1 จุดเหลือง')).toBeInTheDocument();
    expect(screen.getByText('ไฟแดง')).toBeInTheDocument();

    expect(screen.getByText('จากข้อมูลจริง 4 รอบ')).toBeInTheDocument();
    expect(screen.getByText('จากข้อมูลจริง 3 รอบ')).toBeInTheDocument();
    expect(screen.getByText('จากข้อมูลจริง 2 รอบ')).toBeInTheDocument();
    expect(screen.getAllByText(/ค่าตั้งต้น/).length).toBeGreaterThanOrEqual(2);
  });
});
