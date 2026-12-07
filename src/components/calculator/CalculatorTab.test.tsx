import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_SETTINGS } from '../../constants';
import { computeDashboardMetrics } from '../../engine';
import type { DashboardMetrics, LogEntry } from '../../types';
import { CalculatorTab } from './CalculatorTab';

function buildMetrics(entries: LogEntry[] = []): DashboardMetrics {
  return computeDashboardMetrics(entries, DEFAULT_SETTINGS, new Date('2026-12-07T10:00:00Z'));
}

describe('CalculatorTab', () => {
  describe('Mode A — เติมเท่านี้วิ่งได้กี่โล?', () => {
    it('calculates NGV distance from quick presets (kg and THB) using live efficiency', async () => {
      const user = userEvent.setup();
      // Base metrics: default 12.0 km/kg, 21.05 THB/kg
      const metrics = buildMetrics();
      render(<CalculatorTab metrics={metrics} settings={DEFAULT_SETTINGS} />);

      // Default shows Mode A with 10 กก. -> 120 กม.
      expect(screen.getByRole('button', { name: 'เติมเท่านี้วิ่งได้กี่โล?' })).toBeInTheDocument();
      expect(screen.getByTestId('refuel-estimated-km')).toHaveTextContent('120');

      // Tap 9 กก. -> 9 * 12 = 108 กม.
      await user.click(screen.getByRole('button', { name: '9 กก.' }));
      expect(screen.getByTestId('refuel-estimated-km')).toHaveTextContent('108');
      expect(screen.getByTestId('refuel-cost-thb')).toHaveTextContent('189.45');

      // Tap 11 กก. -> 11 * 12 = 132 กม.
      await user.click(screen.getByRole('button', { name: '11 กก.' }));
      expect(screen.getByTestId('refuel-estimated-km')).toHaveTextContent('132');

      // Tap 200 บาท -> (200 / 21.05) * 12 = 114.01 -> ~114 กม.
      await user.click(screen.getByRole('button', { name: '200 บาท' }));
      expect(screen.getByTestId('refuel-estimated-km')).toHaveTextContent('114');
      expect(screen.getByTestId('refuel-fuel-units')).toHaveTextContent('9.50 กก.');

      // Tap 250 บาท -> (250 / 21.05) * 12 = 142.52 -> ~143 กม.
      await user.click(screen.getByRole('button', { name: '250 บาท' }));
      expect(screen.getByTestId('refuel-estimated-km')).toHaveTextContent('143');
    });

    it('switches to gasoline mode and calculates using gasolineKmPerL and gasolinePricePerLiter', async () => {
      const user = userEvent.setup();
      const metrics = buildMetrics();
      render(<CalculatorTab metrics={metrics} settings={DEFAULT_SETTINGS} />);

      await user.click(screen.getByRole('button', { name: 'น้ำมันเบนซิน' }));
      await user.click(screen.getByRole('button', { name: '500 บาท' }));

      // (500 / 36) * 11.5 = 159.72 -> ~160 กม.
      expect(screen.getByTestId('refuel-estimated-km')).toHaveTextContent('160');
      expect(screen.getByTestId('refuel-fuel-units')).toHaveTextContent('13.89 ลิตร');
    });

    it('displays real efficiency source badge when learned from real cycles', () => {
      const metrics: DashboardMetrics = {
        ...buildMetrics(),
        effectiveNgvKmPerKg: { value: 13.5, source: 'real', sampleCount: 3 },
      };
      render(<CalculatorTab metrics={metrics} settings={DEFAULT_SETTINGS} />);

      expect(screen.getByText(/จากข้อมูลจริง 3 รอบ/)).toBeInTheDocument();
      // Default 10 kg * 13.5 = 135 กม.
      expect(screen.getByTestId('refuel-estimated-km')).toHaveTextContent('135');
    });
  });

  describe('Mode B — วางแผนระยะทาง', () => {
    it('compares NGV vs Gasoline cost, savings in THB, and sufficiency against remaining range', async () => {
      const user = userEvent.setup();
      // Refuel 10 kg at 100000 km + gasoline at 1/2 tank (27.5 L = 316.25 km)
      const entries: LogEntry[] = [
        {
          id: 'c0',
          type: 'checkin',
          timestamp: '2026-12-07T08:00:00Z',
          odometerKm: 100000,
          ngvStatus: 'empty',
          fuelMode: 'gasoline',
          gasolineLevel: 0.5,
        },
        {
          id: 'r1',
          type: 'refuel_ngv',
          timestamp: '2026-12-07T08:05:00Z',
          odometerKm: 100000,
          ngvKg: 10,
          pricePerKg: 21.05,
          totalCost: 210.5,
          isFullFill: true,
          ngvStatusAfter: '4',
        },
      ];
      const metrics = buildMetrics(entries);
      // remainingNgvKm = 120, remainingGasolineKm = 316.25, combined = 436.25
      render(<CalculatorTab metrics={metrics} settings={DEFAULT_SETTINGS} />);

      await user.click(screen.getByRole('button', { name: 'วางแผนระยะทาง' }));

      const distanceInput = screen.getByLabelText(/ระยะทางที่ต้องการเดินทาง/);
      await user.clear(distanceInput);
      await user.type(distanceInput, '100');

      // 100 km: NGV = (100/12)*21.05 = 175.42 THB, Gas = (100/11.5)*36 = 313.04 THB, savings = 137.63 THB
      expect(screen.getByTestId('trip-ngv-cost')).toHaveTextContent('175');
      expect(screen.getByTestId('trip-gasoline-cost')).toHaveTextContent('313');
      expect(screen.getByTestId('trip-savings')).toHaveTextContent('138');
      expect(screen.getByTestId('trip-ngv-sufficiency')).toHaveTextContent('แก๊ส NGV เพียงพอ');
      expect(screen.getByTestId('trip-combined-sufficiency')).toHaveTextContent('รวมเพียงพอ');

      // Increase to 200 km -> NGV (120 km) is NOT enough, Combined (436 km) IS enough
      await user.clear(distanceInput);
      await user.type(distanceInput, '200');
      expect(screen.getByTestId('trip-ngv-sufficiency')).toHaveTextContent('แก๊ส NGV ไม่พอ');
      expect(screen.getByTestId('trip-combined-sufficiency')).toHaveTextContent('รวมเพียงพอ');
    });

    it('shows prompt when gasoline level is unknown (combinedEnough === null)', async () => {
      const user = userEvent.setup();
      const metrics = buildMetrics();
      render(<CalculatorTab metrics={metrics} settings={DEFAULT_SETTINGS} />);

      await user.click(screen.getByRole('button', { name: 'วางแผนระยะทาง' }));
      expect(screen.getByTestId('trip-combined-sufficiency')).toHaveTextContent(
        'ยังไม่ระบุระดับน้ำมัน'
      );
    });
  });
});
