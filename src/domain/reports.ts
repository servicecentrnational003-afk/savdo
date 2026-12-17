import { lineAmount } from './money';
import type { Product, Sale, Som } from './types';

export const DAY = 86_400_000;

/** Local-midnight timestamp of the day containing t (Tashkent shops close the day at midnight). */
export function dayStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export interface DayRow { day: number; revenue: Som; profit: Som; receipts: number }

/** Revenue and gross profit per day for the last `days` days, oldest first, gaps filled with zero. */
export function daily(sales: Sale[], now: number, days: number): DayRow[] {
  const today = dayStart(now);
  const rows = new Map<number, DayRow>();
  for (let i = days - 1; i >= 0; i--) {
    const day = dayStart(today - i * DAY + DAY / 2); // half-day nudge survives DST shifts
    rows.set(day, { day, revenue: 0, profit: 0, receipts: 0 });
  }
  for (const s of sales) {
    const row = rows.get(dayStart(s.at));
    if (!row) continue;
    row.revenue += s.total;
    row.profit += saleProfit(s);
    row.receipts += 1;
  }
  return [...rows.values()];
}

/** Gross profit of one sale: revenue minus cost of goods; the discount comes off the profit. */
export function saleProfit(s: Sale): Som {
  const cost = s.lines.reduce((sum, l) => sum + lineAmount(l.qty, l.cost), 0);
  return s.total - cost;
}

export interface TopRow { productId: string; qty: number; revenue: Som }

export function topProducts(sales: Sale[], since: number, limit: number): TopRow[] {
  const acc = new Map<string, TopRow>();
  for (const s of sales) {
    if (s.at < since) continue;
    for (const l of s.lines) {
      const row = acc.get(l.productId) ?? { productId: l.productId, qty: 0, revenue: 0 };
      row.qty += l.qty;
      row.revenue += lineAmount(l.qty, l.price);
      acc.set(l.productId, row);
    }
  }
  return [...acc.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit);
}

export interface LowStockRow { product: Product; daysLeft: number | null }

/**
 * Products at or under their minimum, with a forecast of days until empty
 * from the average daily sales of the last 14 days.
 */
export function lowStock(products: Product[], sales: Sale[], now: number): LowStockRow[] {
  const since = now - 14 * DAY;
  const sold = new Map<string, number>();
  for (const s of sales) {
    if (s.at < since) continue;
    for (const l of s.lines) sold.set(l.productId, (sold.get(l.productId) ?? 0) + l.qty);
  }
  return products
    .map(product => {
      const perDay = (sold.get(product.id) ?? 0) / 14;
      return { product, daysLeft: perDay > 0 ? Math.floor(Math.max(0, product.stock) / perDay) : null };
    })
    .filter(r => r.product.stock <= r.product.minStock || (r.daysLeft !== null && r.daysLeft <= 3))
    .sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
}
