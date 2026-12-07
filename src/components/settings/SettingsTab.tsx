import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Save,
  Smartphone,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  exportEntriesToCsv,
  getBackupFilename,
  getCsvFilename,
  parseAndValidateBackupJson,
  serializeBackupJson,
  triggerFileDownload,
} from '../../storage';
import type { AppState, BackupValidationResult, VehicleSettings } from '../../types';

export interface SettingsTabProps {
  state: AppState;
  onUpdateSettings: (settings: VehicleSettings) => void;
  onImportState: (state: AppState) => void;
  onResetAllData: () => void;
}

interface SettingsFormValues {
  vehicleName: string;
  ngvPricePerKg: string;
  ngvTankCapacityKg: string;
  defaultNgvKmPerKg: string;
  gasolinePricePerLiter: string;
  gasolineTankCapacityLiters: string;
  gasolineKmPerL: string;
  startupGasolineLitersPer100NgvKm: string;
}

interface PendingImport {
  state: AppState;
  entryCount: number;
  filename: string;
}

function settingsToForm(settings: VehicleSettings): SettingsFormValues {
  return {
    vehicleName: settings.vehicleName,
    ngvPricePerKg: String(settings.ngvPricePerKg),
    ngvTankCapacityKg: String(settings.ngvTankCapacityKg),
    defaultNgvKmPerKg: String(settings.defaultNgvKmPerKg),
    gasolinePricePerLiter: String(settings.gasolinePricePerLiter),
    gasolineTankCapacityLiters: String(settings.gasolineTankCapacityLiters),
    gasolineKmPerL: String(settings.gasolineKmPerL),
    startupGasolineLitersPer100NgvKm: String(settings.startupGasolineLitersPer100NgvKm),
  };
}

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
    reader.readAsText(file, 'utf-8');
  });
}

function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return mediaStandalone || iosStandalone;
}

export function SettingsTab({
  state,
  onUpdateSettings,
  onImportState,
  onResetAllData,
}: SettingsTabProps) {
  const [form, setForm] = useState<SettingsFormValues>(() => settingsToForm(state.settings));
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isStandalone] = useState<boolean>(() => detectStandalonePwa());

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm(settingsToForm(state.settings));
  }, [state.settings]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleFieldChange = (field: keyof SettingsFormValues, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFormError(null);
    setSavedNotice(null);
  };

  const handleSaveSettings = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSavedNotice(null);

    const vehicleName = form.vehicleName.trim();
    if (!vehicleName) {
      setFormError('กรุณาระบุชื่อรถ');
      return;
    }

    const ngvPricePerKg = Number(form.ngvPricePerKg);
    const ngvTankCapacityKg = Number(form.ngvTankCapacityKg);
    const defaultNgvKmPerKg = Number(form.defaultNgvKmPerKg);
    const gasolinePricePerLiter = Number(form.gasolinePricePerLiter);
    const gasolineTankCapacityLiters = Number(form.gasolineTankCapacityLiters);
    const gasolineKmPerL = Number(form.gasolineKmPerL);
    const startupGasolineLitersPer100NgvKm = Number(form.startupGasolineLitersPer100NgvKm);

    const positiveChecks: Array<[number, string]> = [
      [ngvPricePerKg, 'ราคาแก๊ส NGV (บาท/กก.)'],
      [ngvTankCapacityKg, 'ขนาดถังแก๊ส NGV (กก.)'],
      [defaultNgvKmPerKg, 'อัตราประหยัดแก๊สเริ่มต้น (กม./กก.)'],
      [gasolinePricePerLiter, 'ราคาน้ำมัน (บาท/ลิตร)'],
      [gasolineTankCapacityLiters, 'ขนาดถังน้ำมัน (ลิตร)'],
      [gasolineKmPerL, 'อัตราประหยัดน้ำมัน (กม./ลิตร)'],
    ];

    for (const [val, label] of positiveChecks) {
      if (!Number.isFinite(val) || val <= 0) {
        setFormError(`${label} ต้องเป็นตัวเลขที่มากกว่า 0`);
        return;
      }
    }

    if (
      !Number.isFinite(startupGasolineLitersPer100NgvKm) ||
      startupGasolineLitersPer100NgvKm < 0
    ) {
      setFormError('น้ำมันสตาร์ทเครื่องต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    onUpdateSettings({
      vehicleName,
      ngvPricePerKg,
      ngvTankCapacityKg,
      defaultNgvKmPerKg,
      gasolinePricePerLiter,
      gasolineTankCapacityLiters,
      gasolineKmPerL,
      startupGasolineLitersPer100NgvKm,
    });
    setSavedNotice('บันทึกการตั้งค่าเรียบร้อยแล้ว');
  };

  const handleExportJson = () => {
    const json = serializeBackupJson(state);
    const filename = getBackupFilename();
    triggerFileDownload(json, filename, 'application/json;charset=utf-8');
    setBackupNotice(`ส่งออกไฟล์สำรอง ${filename} แล้ว`);
  };

  const handleExportCsv = () => {
    const csv = exportEntriesToCsv(state.entries);
    const filename = getCsvFilename();
    triggerFileDownload(csv, filename, 'text/csv;charset=utf-8');
    setBackupNotice(`ส่งออกตาราง ${filename} แล้ว (รองรับภาษาไทยใน Excel)`);
  };

  const handleImportFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setImportError(null);
    setPendingImport(null);
    setBackupNotice(null);

    if (!file) {
      return;
    }

    try {
      const rawText = await readFileAsText(file);
      const result: BackupValidationResult = parseAndValidateBackupJson(rawText);
      if (!result.ok) {
        setImportError(result.error);
      } else {
        setPendingImport({
          state: result.state,
          entryCount: result.entryCount,
          filename: file.name,
        });
      }
    } catch {
      setImportError('ไม่สามารถอ่านไฟล์ที่เลือกได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) {
      return;
    }
    onImportState(pendingImport.state);
    setBackupNotice(`นำเข้าข้อมูลสำเร็จ (${pendingImport.entryCount} รายการ)`);
    setPendingImport(null);
    setImportError(null);
  };

  const handleCancelImport = () => {
    setPendingImport(null);
    setImportError(null);
  };

  const handleFinalReset = () => {
    onResetAllData();
    setResetStep(0);
    setPendingImport(null);
    setImportError(null);
    setBackupNotice('ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว');
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Vehicle & Fuel Settings */}
      <section
        aria-label="ตั้งค่ารถและราคาเชื้อเพลิง"
        className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
      >
        <div className="flex items-center gap-2">
          <Car className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-slate-100">ตั้งค่ารถและราคาเชื้อเพลิง</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          ปรับราคาแก๊ส/น้ำมันและค่าเริ่มต้นของรถได้ทุกเมื่อ ประวัติเก่าจะยังคงเก็บราคาเดิมไว้
        </p>

        <form onSubmit={handleSaveSettings} className="mt-4 space-y-3" noValidate>
          <div>
            <label
              htmlFor="settings-vehicle-name"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              ชื่อรถ
            </label>
            <input
              id="settings-vehicle-name"
              type="text"
              value={form.vehicleName}
              onChange={(e) => handleFieldChange('vehicleName', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="settings-ngv-price"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                ราคาแก๊ส NGV (บาท/กก.)
              </label>
              <input
                id="settings-ngv-price"
                type="text"
                inputMode="decimal"
                value={form.ngvPricePerKg}
                onChange={(e) => handleFieldChange('ngvPricePerKg', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm tabular-nums text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-ngv-tank"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                ขนาดถังแก๊ส NGV (กก.)
              </label>
              <input
                id="settings-ngv-tank"
                type="text"
                inputMode="decimal"
                value={form.ngvTankCapacityKg}
                onChange={(e) => handleFieldChange('ngvTankCapacityKg', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm tabular-nums text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="settings-ngv-km-per-kg"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                ประหยัดแก๊สเริ่มต้น (กม./กก.)
              </label>
              <input
                id="settings-ngv-km-per-kg"
                type="text"
                inputMode="decimal"
                value={form.defaultNgvKmPerKg}
                onChange={(e) => handleFieldChange('defaultNgvKmPerKg', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm tabular-nums text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-gasoline-price"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                ราคาน้ำมัน (บาท/ลิตร)
              </label>
              <input
                id="settings-gasoline-price"
                type="text"
                inputMode="decimal"
                value={form.gasolinePricePerLiter}
                onChange={(e) => handleFieldChange('gasolinePricePerLiter', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm tabular-nums text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="settings-gasoline-tank"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                ขนาดถังน้ำมัน (ลิตร)
              </label>
              <input
                id="settings-gasoline-tank"
                type="text"
                inputMode="decimal"
                value={form.gasolineTankCapacityLiters}
                onChange={(e) => handleFieldChange('gasolineTankCapacityLiters', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm tabular-nums text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-gasoline-km-per-l"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                ประหยัดน้ำมัน (กม./ลิตร)
              </label>
              <input
                id="settings-gasoline-km-per-l"
                type="text"
                inputMode="decimal"
                value={form.gasolineKmPerL}
                onChange={(e) => handleFieldChange('gasolineKmPerL', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm tabular-nums text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="settings-startup-burn"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              น้ำมันสตาร์ทเครื่อง (ลิตร / 100 กม. แก๊ส)
            </label>
            <input
              id="settings-startup-burn"
              type="text"
              inputMode="decimal"
              value={form.startupGasolineLitersPer100NgvKm}
              onChange={(e) =>
                handleFieldChange('startupGasolineLitersPer100NgvKm', e.target.value)
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm tabular-nums text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              ค่าเริ่มต้น 0.0 (ไม่หักอัตโนมัติ ปรับระดับด้วยเข็มน้ำมันตอนเช็คอินได้ตลอด)
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs text-red-200"
            >
              {formError}
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400 active:scale-[0.99]"
          >
            <Save className="h-4 w-4" />
            <span>บันทึกการตั้งค่า</span>
          </button>
        </form>
      </section>

      {/* Data Backup & File Management */}
      <section
        aria-label="สำรองและจัดการข้อมูล"
        className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-100">สำรองและจัดการข้อมูล</h2>
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] tabular-nums text-slate-300">
            บันทึกแล้ว {state.entries.length.toLocaleString('th-TH')} รายการ
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          ข้อมูลเก็บไว้ในเครื่องนี้ แนะนำให้สำรองเป็นไฟล์ .json เก็บไว้เป็นระยะ
        </p>

        <div className="mt-3 space-y-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            <Download className="h-4 w-4" />
            <span>สำรองข้อมูลเป็นไฟล์ (.json)</span>
          </button>

          <div>
            <label
              htmlFor="settings-import-json"
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/25"
            >
              <Upload className="h-4 w-4" />
              <span>นำเข้าข้อมูลจากไฟล์ (.json)</span>
            </label>
            <input
              ref={fileInputRef}
              id="settings-import-json"
              type="file"
              accept=".json,application/json"
              onChange={handleImportFileChange}
              className="sr-only"
            />
          </div>

          {importError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2.5 text-xs text-red-200"
            >
              {importError}
            </div>
          )}

          {pendingImport && (
            <div className="space-y-2.5 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3">
              <div className="text-xs text-amber-100">
                <p className="font-semibold">พร้อมนำเข้าไฟล์: {pendingImport.filename}</p>
                <p className="mt-1">
                  พบประวัติทั้งหมด{' '}
                  <span className="font-bold tabular-nums">
                    {pendingImport.entryCount} รายการ
                  </span>{' '}
                  — การยืนยันจะแทนที่ข้อมูลปัจจุบันในเครื่องทั้งหมด
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCancelImport}
                  className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="min-h-[44px] rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  ยืนยันนำเข้าข้อมูล
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>ส่งออกตาราง (.csv)</span>
          </button>

          {backupNotice && (
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{backupNotice}</span>
            </div>
          )}
        </div>

        {/* Danger Zone: Double-Confirmed Reset */}
        <div className="mt-4 border-t border-slate-800 pt-4">
          {resetStep === 0 && (
            <button
              type="button"
              onClick={() => setResetStep(1)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/20"
            >
              <Trash2 className="h-4 w-4" />
              <span>ล้างข้อมูลทั้งหมด</span>
            </button>
          )}

          {resetStep === 1 && (
            <div className="space-y-2.5 rounded-xl border border-red-500/50 bg-red-950/40 p-3">
              <div className="flex items-start gap-2 text-xs text-red-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <p>
                  คุณแน่ใจหรือไม่ที่จะล้างประวัติและการตั้งค่าทั้งหมด? แนะนำให้สำรองไฟล์ .json
                  ก่อนลบ
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setResetStep(0)}
                  className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => setResetStep(2)}
                  className="min-h-[44px] rounded-xl border border-red-500/60 bg-red-500/25 px-3 py-2 text-xs font-bold text-red-100 hover:bg-red-500/35"
                >
                  ยืนยันครั้งที่ 1
                </button>
              </div>
            </div>
          )}

          {resetStep === 2 && (
            <div className="space-y-2.5 rounded-xl border border-red-500 bg-red-950/70 p-3">
              <div className="flex items-start gap-2 text-xs text-red-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <p className="font-semibold">
                  ยืนยันครั้งสุดท้าย: ข้อมูลทั้งหมดจะถูกลบถาวรและไม่สามารถกู้คืนได้หากไม่มีไฟล์สำรอง
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setResetStep(0)}
                  className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleFinalReset}
                  className="min-h-[44px] rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-500"
                >
                  ยืนยันล้างข้อมูลถาวร
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* App Info & Android PWA Guide */}
      <section
        aria-label="ข้อมูลแอปและสถานะออฟไลน์"
        className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-slate-100">ข้อมูลแอปและสถานะออฟไลน์</h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              isOnline
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span>{isOnline ? 'ออนไลน์ • พร้อมใช้งานออฟไลน์' : 'ออฟไลน์ • บันทึกได้ปกติ'}</span>
          </span>
        </div>

        <div className="mt-3 space-y-2 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 text-xs text-slate-300">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>โหมดการทำงาน</span>
            <span className="font-medium text-slate-200">
              {isStandalone ? 'แอปติดตั้งบนหน้าจอ (PWA)' : 'เว็บเบราว์เซอร์ (รองรับ PWA)'}
            </span>
          </div>
          <p className="font-semibold text-slate-100">
            วิธีติดตั้งบนมือถือ Android Chrome เพื่อใช้งานออฟไลน์ 100%
          </p>
          <ol className="list-decimal space-y-1 pl-4 text-slate-300">
            <li>เปิดหน้าเว็บนี้ด้วยแอป Google Chrome บน Android</li>
            <li>แตะปุ่มเมนู ⋮ ที่มุมขวาบนของเบราว์เซอร์</li>
            <li>เลือก &ldquo;เพิ่มลงหน้าจอหลัก&rdquo; หรือ &ldquo;ติดตั้งแอป&rdquo; แล้วกดยืนยัน</li>
          </ol>
        </div>
      </section>
    </div>
  );
}
