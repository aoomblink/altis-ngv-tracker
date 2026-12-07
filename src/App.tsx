import { DEFAULT_SETTINGS } from './constants';

export default function App() {
  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center shadow-lg">
        <h1 className="text-xl font-bold text-emerald-400">Altis NGV Tracker</h1>
        <p className="mt-2 text-sm text-slate-400">
          {DEFAULT_SETTINGS.vehicleName} • โครงสร้างแอปพร้อมใช้งาน
        </p>
      </div>
    </div>
  );
}
