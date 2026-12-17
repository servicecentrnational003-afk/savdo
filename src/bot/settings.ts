import { useSyncExternalStore } from 'react';

export interface BotSettings {
  token?: string;
  botUsername?: string;
  chatId?: number;
  ownerName?: string;
  pairCode: string;
  wrongTries: number;
  /** Hour (0-23) of the end-of-day report; null turns it off. */
  eveningHour: number | null;
  alerts: boolean;
  /** Nasiya sales from this amount trigger an alert. */
  nasiyaThreshold: number;
  /** YYYY-MM-DD of the last day whose evening report went out. */
  lastEvening?: string;
  /** Telegram update offset: the next update_id to fetch. */
  offset: number;
}

const KEY = 'savdo.bot';
const defaults = (): BotSettings => ({ pairCode: '', wrongTries: 0, eveningHour: 21, alerts: true, nasiyaThreshold: 100000, offset: 0 });

// The token stays on this device only: localStorage of the till, like the rest of the shop's data.
let cache: BotSettings | null = null;
const listeners = new Set<() => void>();

export function getBotSettings(): BotSettings {
  if (!cache) {
    try { cache = { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; }
    catch { cache = defaults(); }
  }
  return cache!;
}

export function setBotSettings(patch: Partial<BotSettings>) {
  cache = { ...getBotSettings(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach(l => l());
}

export function clearBot() {
  cache = defaults();
  localStorage.removeItem(KEY);
  listeners.forEach(l => l());
}

// Another tab changed the settings (paired, disconnected): drop the cache.
if (typeof window !== 'undefined') {
  addEventListener('storage', e => { if (e.key === KEY) { cache = null; listeners.forEach(l => l()); } });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const useBotSettings = () => useSyncExternalStore(subscribe, getBotSettings);

export const dateKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
