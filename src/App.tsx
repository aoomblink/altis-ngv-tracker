import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Flame,
  Gauge,
  History,
  Settings,
} from 'lucide-react';
import { CalculatorTab } from './components/calculator/CalculatorTab';
import { DashboardTab } from './components/dashboard';
import { HistoryTab } from './components/history/HistoryTab';
import {
  CheckinModal,
  GasolineRefuelModal,
  NgvRefuelModal,
} from './components/modals';
import { SettingsTab } from './components/settings/SettingsTab';
import { computeDashboardMetrics } from './engine';
import {
  clearAppState,
  createDefaultAppState,
  loadAppState,
  saveAppState,
} from './storage';
import type {
  AppState,
  CheckinEntry,
  LogEntry,
  RefuelGasolineEntry,
  RefuelNgvEntry,
  VehicleSettings,
} from './types';

type TabId = 'dashboard' | 'calculator' | 'history' | 'settings';
type ModalKind = 'checkin' | 'refuel_ngv' | 'refuel_gasoline' | null;

const NAV_TABS: readonly {
  id: TabId;
  label: string;
  Icon: typeof Gauge;
}[] = [
  { id: 'dashboard', label: 'หน้าหลัก', Icon: Gauge },
  { id: 'calculator', label: 'คำนวณ', Icon: Calculator },
  { id: 'history', label: 'ประวัติ', Icon: History },
  { id: 'settings', label: 'ตั้งค่า', Icon: Settings },
];

function generateEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [openModal, setOpenModal] = useState<ModalKind>(null);
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const metrics = useMemo(
    () => computeDashboardMetrics(state.entries, state.settings),
    [state.entries, state.settings]
  );

  const closeModal = useCallback(() => {
    setOpenModal(null);
    setEditingEntry(null);
  }, []);

  const upsertEntry = useCallback(
    (entry: LogEntry, isEdit: boolean, createdToast: string) => {
      setState((prev) => {
        const nextEntries = isEdit
          ? prev.entries.map((item) => (item.id === entry.id ? entry : item))
          : [...prev.entries, entry];
        return {
          ...prev,
          entries: nextEntries,
          updatedAt: new Date().toISOString(),
        };
      });
      closeModal();
      showToast(isEdit ? 'แก้ไขรายการเรียบร้อยแล้ว' : createdToast);
    },
    [closeModal, showToast]
  );

  const handleSaveCheckin = useCallback(
    (draft: Omit<CheckinEntry, 'id'> & { id?: string }) => {
      const isEdit = Boolean(draft.id);
      const entry: CheckinEntry = {
        ...draft,
        id: draft.id ?? generateEntryId(),
      };
      upsertEntry(entry, isEdit, 'บันทึกเช็คอินเรียบร้อยแล้ว');
    },
    [upsertEntry]
  );

  const handleSaveNgvRefuel = useCallback(
    (draft: Omit<RefuelNgvEntry, 'id'> & { id?: string }) => {
      const isEdit = Boolean(draft.id);
      const entry: RefuelNgvEntry = {
        ...draft,
        id: draft.id ?? generateEntryId(),
      };
      upsertEntry(entry, isEdit, 'บันทึกการเติมแก๊ส NGV แล้ว');
    },
    [upsertEntry]
  );

  const handleSaveGasolineRefuel = useCallback(
    (draft: Omit<RefuelGasolineEntry, 'id'> & { id?: string }) => {
      const isEdit = Boolean(draft.id);
      const entry: RefuelGasolineEntry = {
        ...draft,
        id: draft.id ?? generateEntryId(),
      };
      upsertEntry(entry, isEdit, 'บันทึกการเติมน้ำมันแล้ว');
    },
    [upsertEntry]
  );

  const handleEditEntry = useCallback((entry: LogEntry) => {
    setEditingEntry(entry);
    setOpenModal(entry.type);
  }, []);

  const handleDeleteEntry = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        entries: prev.entries.filter((item) => item.id !== id),
        updatedAt: new Date().toISOString(),
      }));
      showToast('ลบรายการเรียบร้อยแล้ว');
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback(
    (nextSettings: VehicleSettings) => {
      setState((prev) => ({
        ...prev,
        settings: nextSettings,
        updatedAt: new Date().toISOString(),
      }));
      showToast('บันทึกการตั้งค่ารถและราคาแล้ว');
    },
    [showToast]
  );

  const handleImportState = useCallback(
    (imported: AppState) => {
      setState({
        ...imported,
        updatedAt: new Date().toISOString(),
      });
      showToast(`นำเข้าข้อมูล ${imported.entries.length} รายการเรียบร้อยแล้ว`);
    },
    [showToast]
  );

  const handleResetAllData = useCallback(() => {
    clearAppState();
    setState(createDefaultAppState());
    showToast('ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว');
  }, [showToast]);

  const openCreateModal = useCallback((kind: Exclude<ModalKind, null>) => {
    setEditingEntry(null);
    setOpenModal(kind);
  }, []);

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100">
      {/* Sticky Top Header */}
      <header className="safe-top sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-500/30">
              <Flame className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-white">
                Altis NGV Tracker
              </h1>
              <p className="text-xs text-slate-400">{state.settings.vehicleName}</p>
            </div>
          </div>

          <div className="text-right text-xs text-slate-400 tabular-nums">
            <div>{state.entries.length} รายการ</div>
            <div className="text-[11px] text-emerald-400">
              {metrics.effectiveNgvKmPerKg.value.toFixed(1)} กม./กก.
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-lg px-4 pb-28 pt-4">
        {activeTab === 'dashboard' && (
          <DashboardTab
            metrics={metrics}
            settings={state.settings}
            onOpenCheckin={() => openCreateModal('checkin')}
            onOpenNgvRefuel={() => openCreateModal('refuel_ngv')}
            onOpenGasolineRefuel={() => openCreateModal('refuel_gasoline')}
          />
        )}

        {activeTab === 'calculator' && (
          <CalculatorTab metrics={metrics} settings={state.settings} />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            entries={state.entries}
            metrics={metrics}
            onEditEntry={handleEditEntry}
            onDeleteEntry={handleDeleteEntry}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            state={state}
            onUpdateSettings={handleUpdateSettings}
            onImportState={handleImportState}
            onResetAllData={handleResetAllData}
          />
        )}
      </main>

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2"
        >
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-slate-900/95 px-4 py-3 text-sm font-medium text-emerald-200 shadow-2xl backdrop-blur">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* Bottom 4-Tab Navigation Bar */}
      <nav
        aria-label="แถบนำทางหลัก"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-slate-950/95 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 pt-1.5">
          {NAV_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick Entry & Edit Modals */}
      <CheckinModal
        open={openModal === 'checkin'}
        latestOdometerKm={metrics.latestOdometerKm}
        initialEntry={editingEntry?.type === 'checkin' ? editingEntry : null}
        onClose={closeModal}
        onSave={handleSaveCheckin}
      />

      <NgvRefuelModal
        open={openModal === 'refuel_ngv'}
        latestOdometerKm={metrics.latestOdometerKm}
        currentFuelMode={metrics.activeFuelMode}
        settings={state.settings}
        initialEntry={editingEntry?.type === 'refuel_ngv' ? editingEntry : null}
        onClose={closeModal}
        onSave={handleSaveNgvRefuel}
      />

      <GasolineRefuelModal
        open={openModal === 'refuel_gasoline'}
        latestOdometerKm={metrics.latestOdometerKm}
        settings={state.settings}
        initialEntry={
          editingEntry?.type === 'refuel_gasoline' ? editingEntry : null
        }
        onClose={closeModal}
        onSave={handleSaveGasolineRefuel}
      />
    </div>
  );
}
