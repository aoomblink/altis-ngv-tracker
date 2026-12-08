import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckinModal, NgvRefuelModal, GasolineRefuelModal } from './index';
import { DEFAULT_SETTINGS } from '../../constants';
import type { CheckinEntry, RefuelGasolineEntry, RefuelNgvEntry } from '../../types';

describe('CheckinModal', () => {
  it('auto-switches fuelMode to gasoline when tapping แก๊สหมด, warns non-blockingly on lower odometer, and saves selected gasoline needle chip', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckinModal
        open
        latestOdometerKm={185000}
        onClose={onClose}
        onSave={onSave}
      />
    );

    const odoInput = screen.getByLabelText(/เลขไมล์/);
    expect(odoInput).toHaveAttribute('inputmode', 'numeric');

    await user.type(odoInput, '184900');
    // Non-blocking Thai warning for lower odometer
    expect(screen.getByText(/น้อยกว่าครั้งล่าสุด/)).toBeInTheDocument();

    // Tap แก๊สหมด -> auto-switches fuelMode to gasoline
    await user.click(screen.getByRole('button', { name: /แก๊สหมด/ }));
    expect(screen.getByRole('button', { name: 'วิ่งน้ำมัน' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Tap gasoline needle chip 1/2
    await user.click(screen.getByRole('button', { name: '1/2' }));

    await user.click(screen.getByRole('button', { name: /บันทึกเช็คอิน/ }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'checkin',
        odometerKm: 184900,
        ngvStatus: 'empty',
        fuelMode: 'gasoline',
        gasolineLevel: 0.5,
      })
    );
  });

  it('prefills values and preserves id when editing an existing CheckinEntry', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const initialEntry: CheckinEntry = {
      id: 'chk-42',
      type: 'checkin',
      timestamp: '2026-12-06T09:30:00.000Z',
      odometerKm: 185100,
      ngvStatus: '2',
      fuelMode: 'gasoline',
      gasolineLevel: 0.75,
      note: 'ทดลองวิ่งน้ำมัน',
    };

    render(
      <CheckinModal
        open
        latestOdometerKm={185100}
        initialEntry={initialEntry}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    expect(screen.getByLabelText(/เลขไมล์/)).toHaveValue('185100');
    expect(screen.getByRole('button', { name: 'วิ่งน้ำมัน' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: '3/4' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await user.click(screen.getByRole('button', { name: /บันทึกการแก้ไข/ }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'chk-42',
        timestamp: '2026-12-06T09:30:00.000Z',
        type: 'checkin',
        odometerKm: 185100,
        ngvStatus: '2',
        fuelMode: 'gasoline',
        gasolineLevel: 0.75,
        note: 'ทดลองวิ่งน้ำมัน',
      })
    );
  });
});

describe('NgvRefuelModal', () => {
  it('prefills pricePerKg, auto-computes totalCost, shows gasolineKmBeforeFill when in ngv mode, and submits RefuelNgvEntry', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <NgvRefuelModal
        open
        latestOdometerKm={185000}
        currentFuelMode="ngv"
        settings={DEFAULT_SETTINGS}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    const odoInput = screen.getByLabelText(/เลขไมล์/);
    const kgInput = screen.getByLabelText(/จำนวนแก๊สที่เติม/);
    const priceInput = screen.getByLabelText(/ราคาแก๊ส/);
    const totalInput = screen.getByLabelText(/ราคารวม/);
    const gasKmInput = screen.getByLabelText(/วิ่งน้ำมันก่อนเติมกี่ กม\./);

    expect(odoInput).toHaveAttribute('inputmode', 'numeric');
    expect(kgInput).toHaveAttribute('inputmode', 'decimal');
    expect(priceInput).toHaveAttribute('inputmode', 'decimal');
    expect(totalInput).toHaveAttribute('inputmode', 'decimal');
    expect(priceInput).toHaveValue('21.05');

    await user.type(odoInput, '185120');
    await user.type(kgInput, '10');
    expect(totalInput).toHaveValue('210.5');

    await user.type(gasKmInput, '15');

    await user.click(screen.getByRole('button', { name: /บันทึกการเติมแก๊ส/ }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'refuel_ngv',
        odometerKm: 185120,
        ngvKg: 10,
        pricePerKg: 21.05,
        totalCost: 210.5,
        isFullFill: true,
        ngvStatusAfter: '4',
        gasolineKmBeforeFill: 15,
      })
    );
  });

  it('auto-computes ngvKg when user enters totalCost (e.g. 203.46 THB at 21.05 THB/kg -> 9.666 kg)', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <NgvRefuelModal
        open
        latestOdometerKm={329660}
        currentFuelMode="ngv"
        settings={DEFAULT_SETTINGS}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    await user.type(screen.getByLabelText(/เลขไมล์/), '329672');
    await user.type(screen.getByLabelText(/ราคารวม/), '203.46');

    expect(screen.getByLabelText(/จำนวนแก๊สที่เติม/)).toHaveValue('9.666');

    await user.click(screen.getByRole('button', { name: /บันทึกการเติมแก๊ส/ }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        odometerKm: 329672,
        ngvKg: 9.666,
        pricePerKg: 21.05,
        totalCost: 203.46,
      })
    );
  });

  it('hides gasolineKmBeforeFill when currentFuelMode is gasoline and supports edit mode', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    const { rerender } = render(
      <NgvRefuelModal
        open
        latestOdometerKm={185000}
        currentFuelMode="gasoline"
        settings={DEFAULT_SETTINGS}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    expect(screen.queryByLabelText(/วิ่งน้ำมันก่อนเติมกี่ กม\./)).not.toBeInTheDocument();

    const initialEntry: RefuelNgvEntry = {
      id: 'ngv-9',
      type: 'refuel_ngv',
      timestamp: '2026-12-05T12:00:00.000Z',
      odometerKm: 184800,
      ngvKg: 9.5,
      pricePerKg: 21.05,
      totalCost: 199.98,
      isFullFill: false,
      ngvStatusAfter: '3',
    };

    rerender(
      <NgvRefuelModal
        open
        latestOdometerKm={185000}
        currentFuelMode="gasoline"
        settings={DEFAULT_SETTINGS}
        initialEntry={initialEntry}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    expect(screen.getByLabelText(/จำนวนแก๊สที่เติม/)).toHaveValue('9.5');
    await user.click(screen.getByRole('button', { name: /บันทึกการแก้ไข/ }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'ngv-9',
        isFullFill: false,
        ngvStatusAfter: '3',
        ngvKg: 9.5,
      })
    );
  });
});

describe('GasolineRefuelModal', () => {
  it('auto-calculates liters from totalCost and pricePerLiter (2-of-3) and submits with optional gasolineLevelAfter', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <GasolineRefuelModal
        open
        latestOdometerKm={185000}
        settings={DEFAULT_SETTINGS}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    const odoInput = screen.getByLabelText(/เลขไมล์/);
    const totalInput = screen.getByLabelText(/ราคารวม/);
    const priceInput = screen.getByLabelText(/ราคาน้ำมัน/);
    const litersInput = screen.getByLabelText(/จำนวนลิตร/);

    expect(odoInput).toHaveAttribute('inputmode', 'numeric');
    expect(totalInput).toHaveAttribute('inputmode', 'decimal');
    expect(priceInput).toHaveAttribute('inputmode', 'decimal');
    expect(litersInput).toHaveAttribute('inputmode', 'decimal');
    expect(priceInput).toHaveValue('36');

    await user.type(odoInput, '185200');
    await user.type(totalInput, '500');

    expect(Number((litersInput as HTMLInputElement).value)).toBeCloseTo(13.89, 2);

    // Select optional needle after fill
    await user.click(screen.getByRole('button', { name: '3/4' }));

    await user.click(screen.getByRole('button', { name: /บันทึกการเติมน้ำมัน/ }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0] as Omit<RefuelGasolineEntry, 'id'>;
    expect(saved.type).toBe('refuel_gasoline');
    expect(saved.odometerKm).toBe(185200);
    expect(saved.totalCost).toBe(500);
    expect(saved.pricePerLiter).toBe(36);
    expect(saved.liters).toBeCloseTo(13.89, 2);
    expect(saved.gasolineLevelAfter).toBe(0.75);
  });

  it('auto-calculates pricePerLiter from totalCost + liters and totalCost from liters + pricePerLiter (2-of-3)', async () => {
    const user = userEvent.setup();

    render(
      <GasolineRefuelModal
        open
        latestOdometerKm={185000}
        settings={DEFAULT_SETTINGS}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const priceInput = screen.getByLabelText(/ราคาน้ำมัน/);
    const totalInput = screen.getByLabelText(/ราคารวม/);
    const litersInput = screen.getByLabelText(/จำนวนลิตร/);

    // Direction 2: liters + pricePerLiter -> totalCost
    await user.type(litersInput, '10');
    expect(totalInput).toHaveValue('360');

    // Direction 3: clear price, set totalCost + liters -> pricePerLiter
    await user.clear(priceInput);
    await user.clear(totalInput);
    await user.clear(litersInput);
    await user.type(totalInput, '500');
    await user.type(litersInput, '12.5');

    expect(priceInput).toHaveValue('40');
  });

  it('prefills values and preserves id when editing an existing RefuelGasolineEntry', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    const initialEntry: RefuelGasolineEntry = {
      id: 'gas-7',
      type: 'refuel_gasoline',
      timestamp: '2026-12-04T15:00:00.000Z',
      odometerKm: 184500,
      liters: 15,
      pricePerLiter: 36,
      totalCost: 540,
      gasolineLevelAfter: 0.5,
    };

    render(
      <GasolineRefuelModal
        open
        latestOdometerKm={185000}
        settings={DEFAULT_SETTINGS}
        initialEntry={initialEntry}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    expect(screen.getByLabelText(/ราคารวม/)).toHaveValue('540');
    expect(screen.getByLabelText(/จำนวนลิตร/)).toHaveValue('15');

    await user.click(screen.getByRole('button', { name: /บันทึกการแก้ไข/ }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'gas-7',
        timestamp: '2026-12-04T15:00:00.000Z',
        liters: 15,
        pricePerLiter: 36,
        totalCost: 540,
        gasolineLevelAfter: 0.5,
      })
    );
  });
});
