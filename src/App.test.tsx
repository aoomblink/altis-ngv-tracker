import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { STORAGE_KEY } from './constants';
import App from './App';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('App end-to-end flows', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  it('logs an NGV refuel from Dashboard, persists to localStorage, then deletes it from History', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Starts on Dashboard tab
    expect(screen.getByRole('button', { name: /เติมแก๊ส NGV/ })).toBeInTheDocument();

    // Open NGV Refuel modal and log 100000 km, 10 kg
    await user.click(screen.getByRole('button', { name: /เติมแก๊ส NGV/ }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/เลขไมล์ตอนเติม/), '100000');
    await user.type(within(dialog).getByLabelText(/จำนวนแก๊สที่เติม/), '10');
    await user.click(within(dialog).getByRole('button', { name: /บันทึก/ }));

    // Dashboard updates with 100,000 km and ~120 km NGV range
    expect(screen.getByText(/100,000/)).toBeInTheDocument();
    expect(screen.getAllByText(/~120/).length).toBeGreaterThanOrEqual(1);

    // Persisted in localStorage
    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const saved = JSON.parse(raw!);
    expect(saved.entries).toHaveLength(1);
    expect(saved.entries[0].odometerKm).toBe(100000);
    expect(saved.entries[0].ngvKg).toBe(10);

    // Switch to History tab
    const nav = screen.getByRole('navigation', { name: 'แถบนำทางหลัก' });
    await user.click(within(nav).getByRole('button', { name: 'ประวัติ' }));
    expect(screen.getByText(/100,000 กม\./)).toBeInTheDocument();

    // Delete with confirmation
    await user.click(screen.getByRole('button', { name: 'ลบ' }));
    await user.click(screen.getByRole('button', { name: 'ยืนยันลบ' }));

    // Persisted empty state
    const afterDelete = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
    expect(afterDelete.entries).toHaveLength(0);
  });

  it('navigates cleanly across all 4 bottom navigation tabs', async () => {
    const user = userEvent.setup();
    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'แถบนำทางหลัก' });

    await user.click(within(nav).getByRole('button', { name: 'คำนวณ' }));
    expect(screen.getByText('เติมเท่านี้วิ่งได้กี่โล?')).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: 'ประวัติ' }));
    expect(screen.getByRole('button', { name: 'เดือนนี้' })).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: 'ตั้งค่า' }));
    expect(screen.getByText(/สำรองข้อมูลเป็นไฟล์/)).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: 'หน้าหลัก' }));
    expect(screen.getByText('แก๊ส NGV เหลือประมาณ')).toBeInTheDocument();
  });

  it('edits an existing entry from History via its matching modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Add a check-in first
    await user.click(screen.getByRole('button', { name: /อัพเดตไมล์/ }));
    let dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/เลขไมล์/), '185000');
    await user.click(within(dialog).getByRole('button', { name: /บันทึก/ }));

    // Go to History and edit it
    const nav = screen.getByRole('navigation', { name: 'แถบนำทางหลัก' });
    await user.click(within(nav).getByRole('button', { name: 'ประวัติ' }));
    await user.click(screen.getByRole('button', { name: 'แก้ไข' }));

    dialog = screen.getByRole('dialog');
    const odoInput = within(dialog).getByLabelText(/เลขไมล์/);
    await user.clear(odoInput);
    await user.type(odoInput, '185120');
    await user.click(within(dialog).getByRole('button', { name: /บันทึก/ }));

    expect(screen.getByText(/185,120 กม\./)).toBeInTheDocument();
  });
});
