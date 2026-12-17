import { formatSom } from '../domain/money';
import type { Lang } from '../i18n';
import type { Product } from '../domain/types';

export const som = (v: number) => formatSom(v);
export const pname = (p: Product, lang: Lang) => p.name[lang];
export const qtyText = (q: number) => (Number.isInteger(q) ? String(q) : q.toFixed(3).replace(/0+$/, '').replace('.', ','));
/** "17.12 18:21" — the same in both languages, as on Uzbek receipts. */
export const dateText = (t: number, _lang?: Lang) => {
  const d = new Date(t), p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
