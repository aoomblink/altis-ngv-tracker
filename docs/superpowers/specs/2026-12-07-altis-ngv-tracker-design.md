# Design Document: Altis 2009 NGV + Gasoline Distance & Cost Tracker (PWA)

**Date:** 2026-12-07  
**Project Size:** Project (new single-user mobile web application from scratch)  
**Target Directory:** `C:\Users\aoomp\.gemini\antigravity\scratch\altis-ngv-tracker`  
**Language of UI:** Thai (ภาษาไทย)

---

## 1. Intent & The Why

The user owns a **Toyota Altis 2009** dual-fuel vehicle (**NGV/CNG + Gasoline**) and wants a personal, single-user app to answer one practical everyday question when sitting in the car or at a fuel station:

> **"With the gas lights and fuel I have left right now, roughly how many kilometers can I still drive — and how much does it cost?"**

The user explicitly understands that a generic static formula cannot accurately predict range on an older NGV car. Instead, they want the app to **record every check-in** (current odometer + NGV LED dot status) and **every refuel** (especially NGV fills, which vary around 9, 10, 11 kg rather than a constant 12 kg), and **calculate estimates from real logged history**.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Ultra-fast Quick Check-in (อัพเดตเลขไมล์/ไฟแก๊ส):** Every time the user opens the app to check or update status, they can enter current odometer (`เลขไมล์ปัจจุบัน`), tap the current NGV LED state (`4 yellow dots`, `3 dots`, `2 dots`, `1 dot`, `Red`, or `NGV Empty / Running Gasoline`), and optionally update the gasoline needle level. **Every check-in is saved permanently to history.**
2. **Accurate Refuel Logging:**
   - **NGV Refuel (`เติมแก๊ส NGV`):** Log odometer, kg filled (supports variable fills like 9, 10, 11 kg up to ~12 kg tank), adjustable price/kg (default `21.05` THB/kg, editable anytime; past records retain their historical price), and total THB.
   - **Gasoline Refuel (`เติมน้ำมัน`):** Log odometer, liters / price per liter / total THB (auto-calculating the 3rd from any 2), and optional needle level after fill.
3. **Dual-Fuel Odometer Separation:** The user primarily uses gasoline only for starting (very slow burn during NGV driving) **except when NGV runs out — which happens frequently**, causing them to run on gasoline until the next NGV refill. The app must separate NGV kilometers from gasoline-only kilometers cleanly so NGV efficiency (`กม./กก.`) stays accurate and gasoline remaining range updates accordingly.
4. **Real-Data Range & Cost Calculation:**
   - Estimate remaining **NGV km**, remaining **Gasoline km**, and **Combined total km**.
   - Learn the car's actual **km/kg** and **THB/km** from real refill cycles.
   - Learn **typical remaining km at each NGV LED state** (`4`, `3`, `2`, `1`, `Red`) from actual past check-ins, starting from editable defaults on day 1 and transitioning transparently to real data as logs accumulate.
   - Provide an interactive **Trip / Refuel Calculator** ("If I fill X kg / Y THB, how far can I go? For a Z km trip, how much on NGV vs. Gasoline?").
5. **History & Safe Local Storage with File Backup:**
   - Full chronological log of all check-ins and refuels, with edit and delete support (recomputing all derived stats cleanly).
   - Works **100% offline** on Android after PWA installation.
   - Local on-device persistence plus one-tap **Export / Import JSON backup file** and **Export CSV** for spreadsheets.

### Non-Goals
- Multi-user accounts, authentication, cloud database, or server sync.
- Multi-vehicle fleet management (tailored to this Toyota Altis 2009, with editable specs).
- GPS trip tracking, OBD-II Bluetooth integration, or live online fuel price scraping.
- Native `.apk` build or Google Play Store publishing in v1.

### Anti-Goals (Failure Conditions)
- Tedious multi-screen forms that take >10 seconds to submit while stopped in traffic or at an NGV pump.
- Breaking or blocking the user if they forget to log the exact moment NGV ran out.
- Silently corrupting NGV `km/kg` with gasoline-only kilometers when the user *did* log `แก๊สหมด`.
- Requiring internet access to open or log entries.
- Opaque "magic numbers" with no indication of whether an estimate comes from initial defaults or real logged data.

---

## 3. Constraints

- **Target Device:** Android smartphone via Chrome (installed to Home Screen as a standalone PWA); mobile-first layout, also usable on desktop browsers.
- **Development Environment:** Windows PC with Node.js/npm installed; no Android SDK or Java JDK installed.
- **Offline-First:** Service Worker must cache app assets so it launches and operates with zero network connectivity.
- **Data Ownership:** All data stored locally in the browser on-device, plus explicit file export/import (`.json` and `.csv`).

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs |
|---|---|---|
| **1. Mobile-first PWA (Selected)** | React + Vite + TypeScript web app with PWA manifest & Service Worker, installed to Android Home Screen via Chrome ("Add to Home Screen / Install App"). Local storage + JSON/CSV file export/import. | Fast to build and test immediately with Node.js; full-screen app feel; 100% offline after first install; works on desktop too. Requires hosting static files once (e.g., free GitHub Pages / Netlify / Cloudflare Pages) for HTTPS PWA installation. |
| **2. Single-File HTML** | Bundle entire app into one `.html` file copied directly onto Android storage and opened in Chrome. | Zero hosting needed. Cannot install as full-screen PWA on Android (`file://` restriction); browser storage on local files is more fragile across cache clears. |
| **3. Native Android `.apk` (Capacitor)** | Wrap web app into an installable `.apk` binary. | True native Android install without browser cache risk. Machine currently lacks Android SDK and Java JDK (requires multi-GB install or cloud CI build setup). |

**Decision:** The user selected **Approach 1 (Mobile-first PWA)**.

---

## 5. Decisions Made by User vs. Agent Calls

### Decided by User
- **Car & Fuel Setup:** Toyota Altis 2009, NGV tank nominal capacity ~12 kg (actual fills frequently 9, 10, or 11 kg), NGV starting price `21.05` THB/kg (editable as prices change), plus gasoline.
- **NGV Indicator:** 4 yellow LED dots + 1 red LED (near empty), plus frequent `แก๊สหมด` (empty → running gasoline) transitions.
- **Core Logging Behavior:** Every app update logs current odometer + current NGV LED dots and is saved to history; NGV refuels record actual kg filled.
- **Gasoline Usage Pattern:** Normally used only for starting (very minimal decrease while running NGV), except frequent stretches running on gasoline when NGV runs out.
- **Platform & Storage:** Android single-device PWA, local storage with file save/backup support.

### Agent Proposals / Defaults (Subject to User Confirmation)
- **Default Vehicle Baselines (all editable in Settings):**
  - NGV tank capacity: `12.0 kg`, default NGV price: `21.05 THB/kg`, initial fallback efficiency: `12.0 km/kg`.
  - Gasoline tank capacity: `55.0 L` (Toyota Altis 2009 spec), default gasoline price: `36.00 THB/L`, configurable gasoline efficiency: `11.5 km/L` (user-editable in Settings; *not* auto-learned from full-to-full cycles because on an NGV car gasoline is mostly topped up partially and slowly consumed on cold starts).
  - Optional background gasoline startup burn while running NGV: default `0.0 L` (disabled by default since user noted it drops very slowly; needle check-in re-anchors remaining gasoline anytime; user may optionally configure a small rate in Settings if desired).
- **NGV Status Scale (6 states):** `4` (4 จุดเหลือง), `3` (3 จุด), `2` (2 จุด), `1` (1 จุด), `red` (ไฟแดง), `empty` (แก๊สหมด / สลับวิ่งน้ำมัน).
- **Gasoline Needle Scale (optional on check-in/refuel):** 9 discrete steps matching a car gauge (`E`, `1/8`, `1/4`, `3/8`, `1/2`, `5/8`, `3/4`, `7/8`, `F`, i.e., `0%` to `100%` in `12.5%` increments).
- **Default LED Remaining-Fraction Priors (used only before per-dot history exists):**
  - `4 dots`: 80%, `3 dots`: 60%, `2 dots`: 40%, `1 dot`: 20%, `red`: 10% of estimated usable tank range (`empty`: 0%).
- **Storage & Backup Formats:** Local persistence in browser storage (`localStorage` with versioned JSON schema; single-user log data is tiny, <1 MB even after 10+ years) plus `.json` full backup/restore and `.csv` spreadsheet export.

---

## 6. Domain Model & Calculation Specification

### 6.1 Log Entry Schema (Single Unified Timeline)
All user actions append an entry to a single chronological log (ordered by `odometerKm` ascending, tie-broken by `timestamp` ascending). All metrics are derived deterministically by replaying the sorted log so editing or deleting any historical entry immediately keeps all calculations consistent.

1. **Check-in (`type: 'checkin'`)**
   - `id: string`
   - `timestamp: string` (ISO 8601)
   - `odometerKm: number` (non-negative, validated to warn if lower than previous chronological entry unless backdated)
   - `ngvStatus: '4' | '3' | '2' | '1' | 'red' | 'empty'`
   - `fuelMode: 'ngv' | 'gasoline'` (defaults to `'gasoline'` when `ngvStatus === 'empty'`, `'ngv'` otherwise; user can manually override if driving on gasoline intentionally)
   - `gasolineLevel?: number` (`0` to `1`, optional, in 0.125 increments)
   - `note?: string`

2. **NGV Refuel (`type: 'refuel_ngv'`)**
   - `id: string`
   - `timestamp: string`
   - `odometerKm: number`
   - `ngvKg: number` (> 0, e.g., `9.45`, `10.80`, `11.60`)
   - `pricePerKg: number` (> 0, prefilled from Settings current NGV price)
   - `totalCost: number` (> 0, auto-computed as `ngvKg * pricePerKg`, editable)
   - `isFullFill: boolean` (default `true` — meaning filled until pump cut-off even if 9–11 kg; user can uncheck if they only topped up a small amount like 100 THB)
   - `ngvStatusAfter: '4' | '3' | '2' | '1' | 'red'` (default `'4'`)
   - `gasolineKmBeforeFill?: number` (optional ≥ 0; lets user enter approximate gasoline km driven if they forgot to log `empty` before arriving at the NGV station)
   - `note?: string`

3. **Gasoline Refuel (`type: 'refuel_gasoline'`)**
   - `id: string`
   - `timestamp: string`
   - `odometerKm: number`
   - `liters: number` (> 0)
   - `pricePerLiter: number` (> 0)
   - `totalCost: number` (> 0)
   - `gasolineLevelAfter?: number` (`0` to `1`, optional)
   - `note?: string`

### 6.2 Segment Attribution (NGV km vs. Gasoline km)
Walk entries sequentially from oldest to newest (`entries[0 .. n-1]`):
- Maintain `activeMode: 'ngv' | 'gasoline'`.
  - `refuel_ngv` sets `activeMode = 'ngv'`.
  - `checkin` sets `activeMode = entry.fuelMode` (which is `'gasoline'` when `ngvStatus === 'empty'`).
  - `refuel_gasoline` leaves `activeMode` unchanged.
- For each adjacent pair `(prev, curr)` with `deltaKm = Math.max(0, curr.odometerKm - prev.odometerKm)`:
  - If `activeMode === 'gasoline'`, assign all `deltaKm` to **gasoline**.
  - If `activeMode === 'ngv'`:
    - If `curr.type === 'refuel_ngv'` and `curr.gasolineKmBeforeFill > 0`, assign `Math.min(deltaKm, curr.gasolineKmBeforeFill)` to **gasoline** and the remainder to **NGV**.
    - Otherwise assign all `deltaKm` to **NGV**.

### 6.3 Real NGV Efficiency (`effectiveNgvKmPerKg`)
Because NGV pump pressure varies (causing full fills to land between 9 and 12 kg), efficiency is computed per completed NGV cycle:
- **Priority 1 — Empty-to-Empty cycle (highest accuracy):** A cycle starting at an empty tank (an explicit `empty` check-in, OR an implicit empty anchor from `refuel_ngv.gasolineKmBeforeFill > 0`, followed by one or more `refuel_ngv` entries) and ending at the next empty point (explicit `empty` check-in or inferred empty point `refuel_ngv.odometerKm - gasolineKmBeforeFill`). Total NGV consumed equals the exact sum of `ngvKg` filled in that cycle; `cycleKmPerKg = ngvKmInCycle / sumNgvKg`.
- **Priority 2 — Full-to-Full cutoff cycle:** Between consecutive `refuel_ngv (isFullFill === true)` entries when no empty anchor closed the cycle. `cycleKmPerKg = ngvKmInCycle / endRefuel.ngvKg`.
- **Filtering & Smoothing:** Discard implausible outlier cycles (`< 4 km/kg` or `> 30 km/kg`, e.g., from a missed fill). Take the average of the most recent **5 valid cycles** (simple mean across recent valid cycles).
- **Fallback:** If 0 valid cycles exist, use `settings.defaultNgvKmPerKg` (`12.0`).
- **Transparency:** Expose `{ value, source: 'real' | 'default', sampleCount }` so the UI clearly tells the user whether the rate is learned from `N` real cycles or using the initial baseline.
- **Gasoline Efficiency (Agent Call):** Uses `settings.gasolineKmPerL` directly (default `11.5 km/L`, editable anytime in Settings) rather than trying to infer full-to-full cycles, since gasoline on an NGV car is mostly topped up partially and consumed during cold starts.

### 6.4 Per-LED-Dot Remaining-km Learning
For every completed NGV cycle that ends at an **explicit** `empty` check-in (where true remaining NGV km = `0` at an exact recorded odometer):
- For every `checkin` inside that cycle with `ngvStatus` in `{'4', '3', '2', '1', 'red'}`:
  - Compute `observedRemainingKm = totalNgvKmFromCheckinToEmpty`.
  - Record this observation under `ngvStatus` (ignoring non-positive or outlier values `> 250 km`).
- **Exclusions (Agent Call):**
  - Cycles ending at a `refuel_ngv (isFullFill === true)` *without* hitting `empty` do **not** train `learnedDotKm` (to avoid underestimating remaining distance when refilling early).
  - Cycles ending via an approximate `gasolineKmBeforeFill > 0` on `refuel_ngv` do **not** train `learnedDotKm` (to avoid polluting LED calibration with human-guessed km), even though they still close the efficiency cycle and reset `tankStartKg`.
- For each dot state, take the mean of up to the last **10 observations** (`learnedDotKm[state]`, with `sampleCount`).

### 6.5 Live Remaining Range Calculation (Shown on Dashboard)
1. **Remaining NGV km:**
   - Tank-empty state is decoupled from `activeMode` (Agent Call):
     - If the latest `ngvStatus === 'empty'`: **`0 km`**.
     - If `ngvStatus !== 'empty'` while `activeMode === 'gasoline'` (user manually switched to gasoline with gas still in the tank): **preserve (pause)** the remaining NGV km and keep it included in Combined Remaining Range, while clearly displaying a badge that the car is currently running on gasoline (`สลับวิ่งน้ำมัน • แก๊สคงเหลือชั่วคราว`).
   - Otherwise (or when computing the preserved non-empty NGV range), compute two signals:
     - **Odometer Countdown (`odoEstKm`):** Available if there is a `refuel_ngv` in the current cycle.
       - Estimate starting NGV kg in tank after the latest refuel: if the refuel followed an explicit `empty` check-in **or** had `gasolineKmBeforeFill > 0`, reset cleanly to `tankStartKg = refuel.ngvKg`; otherwise `tankStartKg = Math.min(settings.ngvTankCapacityKg, prevEstimatedRemainingKg + refuel.ngvKg)` (and if `isFullFill`, at least `refuel.ngvKg`).
       - `odoEstKm = Math.max(0, tankStartKg * effectiveNgvKmPerKg - ngvKmDrivenSinceRefuel)` (note: `ngvKmDrivenSinceRefuel` excludes gasoline-attributed segments).
     - **LED Dot Estimate (`dotEstKm`):**
       - If `learnedDotKm[currentStatus]` has `sampleCount >= 2`, use `learnedDotKm[currentStatus]`.
       - Otherwise use `priorFraction[currentStatus] * (typicalFillKg * effectiveNgvKmPerKg)` where `typicalFillKg` is the average of recent `refuel_ngv.ngvKg` (or `10.5 kg` if none logged yet).
     - **Primary Displayed Estimate:**
       - If both `odoEstKm` and `learnedDotKm` (with `sampleCount >= 2`) exist: blend them (50/50 for `4`/`3`/`2` dots; 30% odo / 70% learned LED for `1` dot and `red` because near-empty LED readings are more reliable when pump pressure varied).
       - If only `odoEstKm` exists (no learned dot history yet): use `odoEstKm`.
       - If no `refuel_ngv` has ever been logged yet: use `dotEstKm` prior.
     - Always display a compact breakdown line below the primary number when applicable (e.g., `คำนวณจากไมล์ ~52 กม. • สถิติไฟ 2 จุด ~45 กม.`) so the user understands how the number was derived.
2. **Remaining Gasoline km:**
   - Track `estimatedGasolineLiters` forward from the most recent anchor:
     - Any entry with an explicit `gasolineLevel` / `gasolineLevelAfter` sets `estimatedGasolineLiters = level * settings.gasolineTankCapacityLiters`.
     - Any subsequent `refuel_gasoline` adds `liters` (capped at `settings.gasolineTankCapacityLiters`) unless `gasolineLevelAfter` is explicitly provided on that entry.
     - Any subsequent gasoline-attributed segment subtracts `gasolineSegmentKm / settings.gasolineKmPerL`.
     - If `settings.startupGasolineLitersPer100NgvKm > 0`, subtract proportional startup burn on NGV segments.
   - If the user has never logged a gasoline level or refill yet, display `ยังไม่ระบุระดับน้ำมัน` with a quick prompt to set the needle level (rather than inventing a fake number).
   - Otherwise `remainingGasolineKm = Math.max(0, estimatedGasolineLiters * settings.gasolineKmPerL)`.
3. **Combined Remaining Range:**
   - `remainingNgvKm + remainingGasolineKm` (if gasoline level is known; otherwise show NGV range alone with a prompt to add gasoline level).
4. **Cost Metrics:**
   - Current NGV cost/km: `settings.ngvPricePerKg / effectiveNgvKmPerKg`.
   - Current Gasoline cost/km: `settings.gasolinePricePerLiter / settings.gasolineKmPerL`.
   - Historical period summaries (This Month & All Time): total NGV spent, total NGV kg, total gasoline spent, total gasoline liters, total km tracked, overall average THB/km.

---

## 7. Information Architecture & Core Screens (Thai UI)

Bottom navigation bar with **4 tabs** (large touch targets, Android-friendly numeric keyboards using `inputMode="decimal"` / `inputMode="numeric"`):

1. **หน้าหลัก (Dashboard)**
   - **Hero Range Card:**
     - Prominent remaining **NGV km** (`แก๊ส NGV เหลือประมาณ ~XX กม.`), visual Altis-style 5-LED bar (`4 yellow + 1 red`, or `แก๊สหมด` badge), active fuel mode indicator (`กำลังวิ่งแก๊ส` / `กำลังวิ่งน้ำมัน`), and estimate source/breakdown subtitle.
     - Side-by-side secondary cards: **น้ำมันเหลือ ~YY กม.** (with mini gauge bar) and **รวมวิ่งได้อีก ~ZZ กม.**.
     - Key rate strip: `XX.X กม./กก.` • `X.XX บาท/กม.` • ล่าสุดเลขไมล์ `XXX,XXX กม.`.
   - **Primary Quick Actions (thumb zone):**
     - **`+ อัพเดตไมล์ / ไฟแก๊ส`** (opens Quick Check-in sheet/modal: pre-shows last odometer as hint, 6-button LED tap selector including `แก๊สหมด`, optional gasoline needle slider/chips, Save button).
     - **`เติมแก๊ส NGV`** (opens NGV Refuel modal: odometer, kg filled, price/kg prefilled at `21.05` or latest setting, auto total THB, full-cutoff toggle, optional "วิ่งน้ำมันก่อนเติมกี่ กม." field if user wasn't already in `empty` mode).
     - **`เติมน้ำมัน`** (opens Gasoline Refuel modal: odometer, total THB / liters / price per liter auto-calc, optional needle after fill).
   - **Learned LED Calibration Card:** Compact visual table showing each LED level (`4 จุด` → `ไฟแดง`), its estimated remaining km, and how many real cycles trained it (e.g., `ค่าตั้งต้น` vs `จากข้อมูลจริง 4 รอบ`).

2. **คำนวณ (Trip & Refuel Calculator)**
   - **Mode A — เติมเท่านี้วิ่งได้กี่โล?:** Enter NGV kg or THB (or Gasoline THB/liters) → instantly shows estimated distance using the car's live `km/kg` & price (with quick-tap presets like `9 กก.`, `10 กก.`, `11 กก.`, `200 บาท`, `250 บาท`).
   - **Mode B — วางแผนระยะทาง:** Enter target distance (km) → compares NGV cost vs. Gasoline cost, savings in THB, and whether current remaining NGV/Gasoline is enough to reach the destination.

3. **ประวัติ (History)**
   - Summary header (total spent, total km, average THB/km; toggleable This Month / All Time).
   - Filter chips: `ทั้งหมด`, `เช็คอิน`, `เติมแก๊ส`, `เติมน้ำมัน`.
   - Chronological cards (newest first) showing date/time, odometer, delta km since previous entry, LED dots / kg / liters / THB, and fuel mode badge.
   - Tap any entry to **Edit** or **Delete** (with confirmation).

4. **ตั้งค่า (Settings & Data Backup)**
   - **Vehicle & Prices:** Current NGV price/kg (default `21.05`), NGV tank capacity (`12` kg), default NGV `km/kg` (`12.0`), current Gasoline price/L (`36.00`), Gasoline tank capacity (`55` L), default Gasoline `km/L` (`11.5`), optional startup gasoline burn rate.
   - **Data Backup & File Management:**
     - **สำรองข้อมูลเป็นไฟล์ (`.json`)** — downloads timestamped backup file (`altis-ngv-backup-YYYY-MM-DD.json`).
     - **นำเข้าข้อมูลจากไฟล์ (`.json`)** — validates file schema, shows entry count preview, and asks confirmation before restoring/replacing.
     - **ส่งออกตาราง (`.csv`)** — UTF-8 with BOM so Thai text opens cleanly in Excel / Google Sheets.
     - **ล้างข้อมูลทั้งหมด** (double confirmation).
   - **App Info:** Offline/PWA status indicator + short Thai tip on installing to Android Home Screen.

---

## 8. What's Left to the Builder

- **Tech Stack & Tooling:** React + TypeScript + Vite + `vite-plugin-pwa` (Workbox offline precaching) + Tailwind CSS (or clean CSS modules) — builder may choose styling library and icon set (`lucide-react` or inline SVGs).
- **Visual Design:** High-contrast, clean, car-dashboard-inspired aesthetic readable both in bright sunlight and at night inside a car (e.g., refined dark slate/charcoal theme or crisp light/dark support with unmistakable amber/yellow LED dots, red alert LED, and emerald/cyan range accents).
- **Storage Implementation:** Versioned `localStorage` store (with automatic backup-safe JSON serialization and migration guard) or `IndexedDB`.
- **Unit & Integration Testing:** Comprehensive unit tests (e.g., Vitest) covering all calculation engine edge cases: partial 9–11 kg fills, empty-to-empty cycles, forgotten `empty` logs with `gasolineKmBeforeFill`, per-dot learning, gasoline needle re-anchoring, editing/deleting past logs, and JSON backup validation.
- **Deployment Guide:** Concise Thai instructions in `README.md` for hosting statically for free (e.g., GitHub Pages / Netlify Drop / Cloudflare Pages) and installing onto Android Chrome.
