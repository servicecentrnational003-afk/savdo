import type { Sale } from '../domain/types';

/**
 * Sales announced by the till. A BroadcastChannel reaches the bot even when it runs
 * in another tab; the local target covers the tab that made the sale (a channel does
 * not deliver to its own sender).
 */
const local = new EventTarget();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('savdo-sales') : null;

export function announceSale(sale: Sale) {
  local.dispatchEvent(new CustomEvent('sale', { detail: sale }));
  channel?.postMessage(sale);
}

export function onSale(fn: (sale: Sale) => void): () => void {
  const l = (e: Event) => fn((e as CustomEvent<Sale>).detail);
  const c = (e: MessageEvent<Sale>) => fn(e.data);
  local.addEventListener('sale', l);
  channel?.addEventListener('message', c);
  return () => { local.removeEventListener('sale', l); channel?.removeEventListener('message', c); };
}
