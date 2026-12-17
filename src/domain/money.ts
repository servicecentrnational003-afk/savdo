import type { Som } from './types';

/** "1250000" -> "1 250 000". Uses a narrow no-break space, as on Uzbek receipts. */
export function formatSom(value: Som): string {
  const sign = value < 0 ? '−' : '';
  const digits = Math.abs(Math.round(value)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
}

/** Rounds to the nearest whole so'm; banker's rounding is not used by shops here. */
export function roundSom(value: number): Som {
  return Math.round(value);
}

/** Quantity times price, safe for weighed goods (qty with up to 3 decimals). */
export function lineAmount(qty: number, price: Som): Som {
  return roundSom((Math.round(qty * 1000) * price) / 1000);
}

/** Parses user input such as "12 500" or "12500 so'm" into so'm; null when not a number. */
export function parseSom(input: string): Som | null {
  const cleaned = input.replace(/[\s\u202F\u00A0]|so'?m|сум/gi, '');
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}
