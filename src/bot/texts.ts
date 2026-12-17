import { debtors } from '../domain/debt';
import { daily, DAY, dayStart, lowStock, saleProfit, topProducts } from '../domain/reports';
import type { Customer, DebtEntry, PaymentMethod, Product, Sale } from '../domain/types';
import { formatSom } from '../domain/money';
import type { Lang } from '../i18n';
import type { InlineKeyboard } from './telegram';

/** Everything a bot reply can be built from: a read-only picture of the shop. */
export interface ShopSnapshot {
  now: number;
  lang: Lang;
  shop: string;
  products: Product[];
  customers: Customer[];
  debts: DebtEntry[];
  /** Sales of the last 31 days. */
  sales: Sale[];
}

const L = {
  uz: {
    today: 'Bugun', yesterday: 'Kecha', week: "So'nggi 7 kun", revenue: 'Tushum', profit: 'Foyda', receipts: 'Cheklar',
    avg: "O'rtacha chek", cash: 'Naqd', card: 'Karta', nasiya: 'Nasiya', top: "Ko'p sotilgan", low: 'Tugab qolayotganlar',
    none: "yo'q", debts: 'Qarzdorlar', total: 'Jami', days: 'kun', daysAgo: 'kun oldin', allStocked: "Hammasi yetarli ✅",
    noDebts: "Qarzdorlar yo'q ✅", bestDay: 'Eng yaxshi kun', nasiyaGiven: 'Nasiyaga berildi', nasiyaPaid: "Nasiya to'landi",
    lasts: 'kunga yetadi', notSelling: 'sotilmayapti', som: "so'm", evening: 'Kun yakuni', catchUp: 'Kechagi hisobot',
    menu: 'Nima kerak?', btnToday: '📊 Bugun', btnWeek: '📈 Hafta', btnDebts: '📒 Nasiya', btnLow: '📦 Kam qolgan',
    remind: 'Eslatish', reminderIntro: "Mijozga yuborish uchun matn (nusxa oling):",
    reminder: (name: string, sum: string, shop: string) =>
      `Assalomu alaykum, ${name}! ${shop} do'konidagi nasiyangiz ${sum} so'm. Qulay vaqtda kirib o'ting. Rahmat!`,
    pairAsk: "Salom! Bu bot Savdo kassasiga ulanadi. Kassadagi «Sozlamalar → Telegram» bo'limida ko'rsatilgan 6 xonali kodni yuboring.",
    pairWrong: "Kod noto'g'ri. Kassadagi kodni tekshiring.",
    paired: (shop: string) => `✅ Ulandi: ${shop}. Endi hisobotlar shu yerga keladi.`,
    otherShop: "Bu bot boshqa do'konga ulangan.",
    unknown: 'Tugmalardan birini tanlang.',
    alertLow: (name: string, left: string) => `📦 <b>${name}</b> tugab qolyapti: ${left} qoldi.`,
    alertNasiya: (name: string, sum: string, total: string) => `📒 Nasiya: <b>${name}</b> ${sum} so'm oldi. Jami qarzi ${total} so'm.`,
    oldest: 'eng eskisi',
  },
  ru: {
    today: 'Сегодня', yesterday: 'Вчера', week: 'Последние 7 дней', revenue: 'Выручка', profit: 'Прибыль', receipts: 'Чеков',
    avg: 'Средний чек', cash: 'Наличные', card: 'Карта', nasiya: 'Насия', top: 'Топ продаж', low: 'Заканчиваются',
    none: 'нет', debts: 'Должники', total: 'Итого', days: 'дн.', daysAgo: 'дн. назад', allStocked: 'Всего хватает ✅',
    noDebts: 'Должников нет ✅', bestDay: 'Лучший день', nasiyaGiven: 'Отдано в насию', nasiyaPaid: 'Вернули по насии',
    lasts: 'дн. хватит', notSelling: 'не продаётся', som: 'сум', evening: 'Итоги дня', catchUp: 'Отчёт за вчера',
    menu: 'Что показать?', btnToday: '📊 Сегодня', btnWeek: '📈 Неделя', btnDebts: '📒 Насия', btnLow: '📦 Заканчивается',
    remind: 'Напомнить', reminderIntro: 'Текст для покупателя (скопируйте и отправьте):',
    reminder: (name: string, sum: string, shop: string) =>
      `Ассалому алейкум, ${name}! За вами в магазине ${shop} насия ${sum} сум. Зайдите, когда будет удобно. Спасибо!`,
    pairAsk: 'Здравствуйте! Этот бот подключается к кассе Savdo. Отправьте 6-значный код из раздела «Настройки → Telegram» на кассе.',
    pairWrong: 'Код неверный. Проверьте код на кассе.',
    paired: (shop: string) => `✅ Подключено: ${shop}. Отчёты будут приходить сюда.`,
    otherShop: 'Этот бот подключён к другому магазину.',
    unknown: 'Выберите кнопку ниже.',
    alertLow: (name: string, left: string) => `📦 Заканчивается <b>${name}</b>: осталось ${left}.`,
    alertNasiya: (name: string, sum: string, total: string) => `📒 Насия: <b>${name}</b> взял(а) на ${sum} сум. Всего долг ${total} сум.`,
    oldest: 'самый старый',
  },
};
export const botText = (lang: Lang) => L[lang];

/** Telegram HTML mode: only these three characters need escaping. */
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const som = (v: number) => formatSom(v).replace(/\u202F/g, ' ');
const qty = (q: number) => (Number.isInteger(q) ? String(q) : q.toFixed(1).replace('.', ','));
const unitName = (p: Product, lang: Lang) => ({ uz: { pcs: 'dona', kg: 'kg', l: 'l' }, ru: { pcs: 'шт', kg: 'кг', l: 'л' } })[lang][p.unit];

export function menu(lang: Lang): InlineKeyboard {
  const t = L[lang];
  return [
    [{ text: t.btnToday, callback_data: 'today' }, { text: t.btnWeek, callback_data: 'week' }],
    [{ text: t.btnDebts, callback_data: 'debts' }, { text: t.btnLow, callback_data: 'low' }],
  ];
}

/** Report for one calendar day; `day` is any timestamp inside it. */
export function dayReport(s: ShopSnapshot, day: number, title: string): string {
  const t = L[s.lang];
  const from = dayStart(day), to = from + DAY;
  const sales = s.sales.filter(x => x.at >= from && x.at < to);
  const revenue = sales.reduce((a, x) => a + x.total, 0);
  const profit = sales.reduce((a, x) => a + saleProfit(x), 0);
  const by = (m: PaymentMethod) => sales.filter(x => x.method === m).reduce((a, x) => a + x.total, 0);
  const given = s.debts.filter(d => d.at >= from && d.at < to && d.amount > 0).reduce((a, d) => a + d.amount, 0);
  const paid = -s.debts.filter(d => d.at >= from && d.at < to && d.amount < 0).reduce((a, d) => a + d.amount, 0);
  const names = new Map(s.products.map(p => [p.id, p]));
  const top = topProducts(sales, 0, 3).map(r => {
    const p = names.get(r.productId);
    return `• ${esc(p ? p.name[s.lang] : r.productId)} — ${qty(r.qty)} ${p ? unitName(p, s.lang) : ''}, ${som(r.revenue)}`;
  });
  const low = lowStock(s.products, s.sales, s.now).length;
  return [
    `<b>${esc(title)} · ${esc(s.shop)}</b>`,
    `${t.revenue}: <b>${som(revenue)} ${t.som}</b>`,
    `${t.profit}: <b>${som(profit)} ${t.som}</b>`,
    `${t.receipts}: ${sales.length} · ${t.avg}: ${som(sales.length ? Math.round(revenue / sales.length) : 0)}`,
    '',
    `${t.cash} ${som(by('cash'))} · ${t.card} ${som(by('card'))} · ${t.nasiya} ${som(by('nasiya'))}`,
    `${t.nasiyaGiven}: ${som(given)} · ${t.nasiyaPaid}: ${som(paid)}`,
    ...(top.length ? ['', `<b>${t.top}</b>`, ...top] : []),
    ...(low ? ['', `📦 ${t.low}: ${low}`] : []),
  ].join('\n');
}

export function weekReport(s: ShopSnapshot): string {
  const t = L[s.lang];
  const rows = daily(s.sales, s.now, 7);
  const revenue = rows.reduce((a, r) => a + r.revenue, 0);
  const profit = rows.reduce((a, r) => a + r.profit, 0);
  const best = rows.reduce((a, r) => (r.revenue > a.revenue ? r : a), rows[0]!);
  const max = Math.max(1, ...rows.map(r => r.revenue));
  const date = (d: number) => { const x = new Date(d); return `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}`; };
  // A text bar chart: monospace inside <pre>, so the bars line up in Telegram.
  const bars = rows.map(r => `${date(r.day)} ${'▇'.repeat(Math.round((r.revenue / max) * 12)).padEnd(12, ' ')} ${som(r.revenue)}`);
  return [
    `<b>${t.week} · ${esc(s.shop)}</b>`,
    `${t.revenue}: <b>${som(revenue)} ${t.som}</b>`,
    `${t.profit}: <b>${som(profit)} ${t.som}</b>`,
    `${t.bestDay}: ${date(best.day)} (${som(best.revenue)})`,
    '',
    `<pre>${bars.join('\n')}</pre>`,
  ].join('\n');
}

export function debtsReport(s: ShopSnapshot): { text: string; keyboard: InlineKeyboard } {
  const t = L[s.lang];
  const rows = debtors(s.customers, s.debts).filter(r => r.balance > 0);
  if (!rows.length) return { text: t.noDebts, keyboard: menu(s.lang) };
  const total = rows.reduce((a, r) => a + r.balance, 0);
  const lines = rows.map(r => {
    const age = r.oldestUnpaidAt === undefined ? '' : `, ${t.oldest} ${Math.floor((s.now - r.oldestUnpaidAt) / DAY)} ${t.daysAgo}`;
    return `• ${esc(r.customer.name)} — <b>${som(r.balance)}</b>${age}`;
  });
  return {
    text: [`<b>${t.debts}</b>`, ...lines, '', `${t.total}: <b>${som(total)} ${t.som}</b>`].join('\n'),
    // One reminder button per debtor, two per row.
    keyboard: rows.slice(0, 8).reduce<InlineKeyboard>((kb, r, i) => {
      const btn = { text: `🔔 ${t.remind}: ${r.customer.name}`, callback_data: `remind:${r.customer.id}` };
      if (i % 2 === 0) kb.push([btn]); else kb[kb.length - 1]!.push(btn);
      return kb;
    }, []),
  };
}

export function lowReport(s: ShopSnapshot): string {
  const t = L[s.lang];
  const rows = lowStock(s.products, s.sales, s.now);
  if (!rows.length) return t.allStocked;
  return [`<b>${t.low}</b>`, ...rows.map(r =>
    `• ${esc(r.product.name[s.lang])} — ${qty(r.product.stock)} ${unitName(r.product, s.lang)}, ${r.daysLeft === null ? t.notSelling : `≈ ${r.daysLeft} ${t.lasts}`}`,
  )].join('\n');
}

export function reminderFor(s: ShopSnapshot, customerId: string): string | null {
  const row = debtors(s.customers, s.debts).find(r => r.customer.id === customerId);
  if (!row || row.balance <= 0) return null;
  return L[s.lang].reminder(row.customer.name, som(row.balance), s.shop);
}

/** Alerts after a sale: items that just crossed their minimum, and big nasiya sales. */
export function saleAlerts(s: ShopSnapshot, sale: Sale, nasiyaThreshold: number): string[] {
  const t = L[s.lang];
  const out: string[] = [];
  const byId = new Map(s.products.map(p => [p.id, p]));
  for (const l of sale.lines) {
    const p = byId.get(l.productId);
    if (!p) continue;
    const before = p.stock + l.qty;
    if (p.stock <= p.minStock && before > p.minStock) out.push(t.alertLow(esc(p.name[s.lang]), `${qty(p.stock)} ${unitName(p, s.lang)}`));
  }
  if (sale.method === 'nasiya' && sale.customerId && sale.total >= nasiyaThreshold) {
    const c = s.customers.find(x => x.id === sale.customerId);
    const balance = s.debts.filter(d => d.customerId === sale.customerId).reduce((a, d) => a + d.amount, 0);
    if (c) out.push(t.alertNasiya(esc(c.name), som(sale.total), som(balance)));
  }
  return out;
}

