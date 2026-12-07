import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SettingsTab } from './SettingsTab';
import { DEFAULT_SETTINGS, SCHEMA_VERSION } from '../../constants';
import { serializeBackupJson } from '../../storage';
import * as storageModule from '../../storage';
import type { AppState } from '../../types';

function makeState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    entries: [
      {
        id: 'c1',
        type: 'checkin',
        timestamp: '2026-12-07T08:00:00Z',
        odometerKm: 185000,
        ngvStatus: '3',
        fuelMode: 'ngv',
      },
    ],
    updatedAt: '2026-12-07T08:00:00Z',
  };
}

describe('SettingsTab', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('edits NGV price (21.05 -> 22.50) and submits updated numeric settings via onUpdateSettings', () => {
    const onUpdateSettings = vi.fn();
    const onImportState = vi.fn();
    const onResetAllData = vi.fn();

    render(
      <SettingsTab
        state={makeState()}
        onUpdateSettings={onUpdateSettings}
        onImportState={onImportState}
        onResetAllData={onResetAllData}
      />,
    );

    const ngvPriceInput = screen.getByLabelText(/ราคาแก๊ส NGV/i) as HTMLInputElement;
    expect(ngvPriceInput.value).toBe('21.05');
    expect(ngvPriceInput.getAttribute('inputmode')).toBe('decimal');

    fireEvent.change(ngvPriceInput, { target: { value: '22.50' } });
    fireEvent.click(screen.getByRole('button', { name: /บันทึกการตั้งค่า/i }));

    expect(onUpdateSettings).toHaveBeenCalledTimes(1);
    expect(onUpdateSettings).toHaveBeenCalledWith({
      ...DEFAULT_SETTINGS,
      ngvPricePerKg: 22.5,
    });
  });

  it('triggers JSON backup and UTF-8 BOM CSV downloads', () => {
    const downloadSpy = vi
      .spyOn(storageModule, 'triggerFileDownload')
      .mockImplementation(() => {});

    render(
      <SettingsTab
        state={makeState()}
        onUpdateSettings={vi.fn()}
        onImportState={vi.fn()}
        onResetAllData={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /สำรองข้อมูลเป็นไฟล์/i }));
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0][1]).toMatch(/^altis-ngv-backup-\d{4}-\d{2}-\d{2}\.json$/);

    fireEvent.click(screen.getByRole('button', { name: /ส่งออกตาราง/i }));
    expect(downloadSpy).toHaveBeenCalledTimes(2);
    expect(downloadSpy.mock.calls[1][0].startsWith('\uFEFF')).toBe(true);
    expect(downloadSpy.mock.calls[1][1]).toMatch(/^altis-ngv-history-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it('previews entry count on valid JSON upload and calls onImportState only after confirm', async () => {
    const onImportState = vi.fn();
    const backupState: AppState = {
      schemaVersion: SCHEMA_VERSION,
      settings: { ...DEFAULT_SETTINGS, ngvPricePerKg: 23.0 },
      entries: [
        {
          id: 'r1',
          type: 'refuel_ngv',
          timestamp: '2026-12-07T09:00:00Z',
          odometerKm: 185100,
          ngvKg: 10.5,
          pricePerKg: 23.0,
          totalCost: 241.5,
          isFullFill: true,
          ngvStatusAfter: '4',
        },
        {
          id: 'c2',
          type: 'checkin',
          timestamp: '2026-12-07T11:00:00Z',
          odometerKm: 185160,
          ngvStatus: '2',
          fuelMode: 'ngv',
        },
      ],
      updatedAt: '2026-12-07T11:05:00Z',
    };

    render(
      <SettingsTab
        state={makeState()}
        onUpdateSettings={vi.fn()}
        onImportState={onImportState}
        onResetAllData={vi.fn()}
      />,
    );

    const fileInput = screen.getByLabelText(/นำเข้าข้อมูลจากไฟล์/i) as HTMLInputElement;
    const validFile = new File([serializeBackupJson(backupState)], 'altis-backup.json', {
      type: 'application/json',
    });

    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(screen.getByText(/2 รายการ/)).toBeInTheDocument();
    });
    expect(onImportState).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /ยืนยันนำเข้าข้อมูล/i }));
    expect(onImportState).toHaveBeenCalledTimes(1);
    expect(onImportState).toHaveBeenCalledWith(backupState);
  });

  it('shows Thai error without calling onImportState when uploading invalid JSON', async () => {
    const onImportState = vi.fn();

    render(
      <SettingsTab
        state={makeState()}
        onUpdateSettings={vi.fn()}
        onImportState={onImportState}
        onResetAllData={vi.fn()}
      />,
    );

    const fileInput = screen.getByLabelText(/นำเข้าข้อมูลจากไฟล์/i) as HTMLInputElement;
    const badFile = new File(['{bad json'], 'corrupt.json', {
      type: 'application/json',
    });

    fireEvent.change(fileInput, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/JSON ไม่ถูกต้อง/i);
    });
    expect(onImportState).not.toHaveBeenCalled();
  });

  it('requires double confirmation before calling onResetAllData', () => {
    const onResetAllData = vi.fn();

    render(
      <SettingsTab
        state={makeState()}
        onUpdateSettings={vi.fn()}
        onImportState={vi.fn()}
        onResetAllData={onResetAllData}
      />,
    );

    // Click initial reset trigger
    fireEvent.click(screen.getByRole('button', { name: /ล้างข้อมูลทั้งหมด/i }));
    expect(onResetAllData).not.toHaveBeenCalled();

    // First confirmation
    fireEvent.click(screen.getByRole('button', { name: /ยืนยันครั้งที่ 1/i }));
    expect(onResetAllData).not.toHaveBeenCalled();

    // Second (final) confirmation
    fireEvent.click(screen.getByRole('button', { name: /ยืนยันล้างข้อมูลถาวร/i }));
    expect(onResetAllData).toHaveBeenCalledTimes(1);
  });

  it('renders offline/PWA status badge and Thai Android Chrome install tip', () => {
    render(
      <SettingsTab
        state={makeState()}
        onUpdateSettings={vi.fn()}
        onImportState={vi.fn()}
        onResetAllData={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/ออนไลน์ • พร้อมใช้งานออฟไลน์|ออฟไลน์ • บันทึกได้ปกติ/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Android Chrome/i)).toBeInTheDocument();
    expect(screen.getByText(/เพิ่มลงหน้าจอหลัก/)).toBeInTheDocument();

    fireEvent(window, new Event('offline'));
    expect(screen.getByText(/ออฟไลน์ • บันทึกได้ปกติ/)).toBeInTheDocument();
  });

  it('shows Thai validation error and skips onUpdateSettings when a numeric setting is invalid', () => {
    const onUpdateSettings = vi.fn();

    render(
      <SettingsTab
        state={makeState()}
        onUpdateSettings={onUpdateSettings}
        onImportState={vi.fn()}
        onResetAllData={vi.fn()}
      />,
    );

    const ngvPriceInput = screen.getByLabelText(/ราคาแก๊ส NGV/i);
    fireEvent.change(ngvPriceInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /บันทึกการตั้งค่า/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/มากกว่า 0/);
    expect(onUpdateSettings).not.toHaveBeenCalled();
  });
});
