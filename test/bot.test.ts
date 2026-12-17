import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';

// Node has no localStorage by default; the bot settings live there in the browser.
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const { route, commandOf, newPairCode } = await import('../src/bot/router');
const { dayReport, debtsReport, esc, saleAlerts, weekReport } = await import('../src/bot/texts');
const { Telegram, TgError, looksLikeToken } = await import('../src/bot/telegram');
const { BotRunner } = await import('../src/bot/runner');
const { clearBot, getBotSettings, setBotSettings } = await import('../src/bot/settings');
const { SavdoDB } = await import('../src/db/db');
import type { ShopSnapshot } from '../src/bot/texts';
import type { TgUpdate } from '../src/bot/telegram';
import type { Product, Sale } from '../src/domain/types';

const now = new Date(2026, 11, 17, 15).getTime();
const milk: Product = { id: 'milk', barcode: '1', name: { uz: 'Sut', ru: 'Молоко' }, unit: 'pcs', price: 14000, cost: 11000, stock: 3, minStock: 3 };
const sale = (at: number, total: number, extra: Partial<Sale> = {}): Sale => ({
  id: String(at), number: 1, at, discount: 0, total, method: 'cash',
  lines: [{ productId: 'milk', qty: total / 14000, price: 14000, cost: 11000 }], ...extra,
});
const snap = (over: Partial<ShopSnapshot> = {}): ShopSnapshot => ({
  now, lang: 'ru', shop: 'Магазин <Тест>',
  products: [milk],
  customers: [{ id: 'c1', name: 'Dilnoza opa', phone: '' }],
  debts: [{ id: 'd1', at: now - 5 * 86400000, customerId: 'c1', amount: 42000 }],
  sales: [sale(now - 3600000, 28000), sale(now - 86400000, 14000, { method: 'card' })],
  ...over,
});
const text = (chatId: number, t: string, type = 'private'): TgUpdate =>
  ({ update_id: 1, message: { message_id: 1, date: 0, chat: { id: chatId, type }, from: { id: chatId, first_name: 'Ali' }, text: t } });
const press = (chatId: number, data: string): TgUpdate =>
  ({ update_id: 2, callback_query: { id: 'cb', from: { id: chatId, first_name: 'Ali' }, data, message: { message_id: 1, date: 0, chat: { id: chatId, type: 'private' } } } });

describe('pairing', () => {
  const unpaired = { pairCode: '482913' };
  it('pairs the chat that sends the code from the deep link', () => {
    const a = route(text(7, '/start 482913'), unpaired, snap());
    expect(a[0]).toEqual({ type: 'paired', chatId: 7, name: 'Ali' });
    expect(a[1]).toMatchObject({ type: 'send', chatId: 7 });
  });
  it('reveals nothing before pairing and counts wrong codes', () => {
    expect(route(text(7, '/start'), unpaired, snap())).toEqual([{ type: 'send', chatId: 7, text: expect.stringContaining('6-значный') }]);
    const wrong = route(text(7, '111111'), unpaired, snap());
    expect(wrong.map(a => a.type)).toEqual(['wrongCode', 'send']);
    expect(JSON.stringify(wrong)).not.toContain('42');
  });
  it('ignores groups and strangers once paired', () => {
    expect(route(text(7, '482913', 'group'), unpaired, snap())).toEqual([]);
    const a = route(text(8, '/bugun'), { chatId: 7, pairCode: '' }, snap());
    expect(a).toEqual([{ type: 'send', chatId: 8, text: 'Этот бот подключён к другому магазину.' }]);
  });
  it('makes six-digit codes', () => {
    expect(newPairCode(() => 0)).toBe('100000');
    expect(newPairCode(() => 0.999999)).toMatch(/^\d{6}$/);
  });
});

describe('commands', () => {
  const owner = { chatId: 7, pairCode: '' };
  it('understands Uzbek, Russian and slash forms', () => {
    expect(commandOf('/bugun')).toBe('today');
    expect(commandOf('/today@savdo_demo_bot')).toBe('today');
    expect(commandOf('Насия')).toBe('debts');
    expect(commandOf('hello')).toBeUndefined();
  });
  it('answers a button press and replies with the report', () => {
    const a = route(press(7, 'today'), owner, snap());
    expect(a[0]).toEqual({ type: 'answer', callbackId: 'cb' });
    expect(a[1]).toMatchObject({ type: 'send', text: expect.stringContaining('28 000') });
  });
  it('builds a reminder the owner can forward', () => {
    const a = route(press(7, 'remind:c1'), owner, snap());
    expect(a.at(-1)).toMatchObject({ text: expect.stringContaining('42 000') });
  });
});

describe('texts', () => {
  it('escapes HTML in names', () => {
    expect(esc('<b>&')).toBe('&lt;b&gt;&amp;');
    expect(dayReport(snap(), now, 'Сегодня')).toContain('Магазин &lt;Тест&gt;');
  });
  it('reports only the asked day', () => {
    const r = dayReport(snap(), now, 'Сегодня');
    expect(r).toContain('Выручка: <b>28 000 сум</b>');
    expect(r).toContain('Чеков: 1');
  });
  it('draws a week bar chart in a <pre> block', () => {
    const r = weekReport(snap());
    expect(r).toMatch(/<pre>[\s\S]*▇[\s\S]*<\/pre>/);
    expect(r.match(/(?:\n|<pre>)\d\d\.\d\d /g)).toHaveLength(7);
  });
  it('lists debtors with reminder buttons', () => {
    const d = debtsReport(snap());
    expect(d.text).toContain('Dilnoza opa — <b>42 000</b>');
    expect(d.keyboard[0]![0]!.callback_data).toBe('remind:c1');
  });
  it('alerts once, when a sale takes stock under the minimum', () => {
    expect(saleAlerts(snap(), sale(now, 14000), 100000)).toHaveLength(1); // 4 -> 3, min 3
    expect(saleAlerts(snap({ products: [{ ...milk, stock: 2 }] }), sale(now, 14000), 100000)).toHaveLength(0); // was already under
  });
  it('alerts on big nasiya sales with the new balance', () => {
    const big = sale(now, 140000, { method: 'nasiya', customerId: 'c1' });
    const alerts = saleAlerts(snap({ products: [{ ...milk, stock: 50 }], debts: [{ id: 'x', at: now, customerId: 'c1', amount: 182000 }] }), big, 100000);
    expect(alerts).toEqual([expect.stringMatching(/Dilnoza opa.*140 000.*182 000/)]);
    expect(saleAlerts(snap({ products: [{ ...milk, stock: 50 }] }), { ...big, total: 50000 }, 100000)).toEqual([]);
  });
});

/** A fake Bot API: records sent messages, answers getMe. */
function fakeTelegram(status = 200) {
  const sent: Record<string, string>[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    const method = url.split('/').pop()!;
    const params = Object.fromEntries(new URLSearchParams(init.body as URLSearchParams));
    sent.push({ method, ...params });
    if (status !== 200) return new Response(JSON.stringify({ ok: false, error_code: status, description: 'Unauthorized' }), { status });
    const result = method === 'getMe' ? { id: 1, first_name: 'Savdo', username: 'savdo_demo_bot' } : method === 'getUpdates' ? [] : true;
    return new Response(JSON.stringify({ ok: true, result }));
  }) as unknown as typeof fetch;
  return { sent, fetchFn };
}

describe('Telegram client', () => {
  it('sends form-encoded posts (no CORS preflight) with JSON-encoded objects', async () => {
    const { sent, fetchFn } = fakeTelegram();
    await new Telegram('1:x', fetchFn).sendMessage(5, 'hi', [[{ text: 'A', callback_data: 'a' }]]);
    expect(sent[0]).toMatchObject({ method: 'sendMessage', chat_id: '5', parse_mode: 'HTML' });
    expect(JSON.parse(sent[0]!.reply_markup!)).toEqual({ inline_keyboard: [[{ text: 'A', callback_data: 'a' }]] });
  });
  it('turns API errors into TgError with the status', async () => {
    const { fetchFn } = fakeTelegram(401);
    await expect(new Telegram('1:x', fetchFn).getMe()).rejects.toMatchObject({ status: 401 });
    expect(new TgError(1, 'x')).toBeInstanceOf(Error);
  });
  it('checks the token shape before calling', () => {
    expect(looksLikeToken('123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw')).toBe(true);
    expect(looksLikeToken('hello')).toBe(false);
  });
});

describe('end-of-day report', () => {
  let db: InstanceType<typeof SavdoDB>;
  beforeEach(async () => {
    clearBot();
    db = new SavdoDB('bot-' + crypto.randomUUID());
    await db.sales.add(sale(new Date(2026, 11, 17, 10).getTime(), 28000));
  });

  it('goes out once after the set hour', async () => {
    setBotSettings({ chatId: 7, eveningHour: 21 });
    const { sent, fetchFn } = fakeTelegram();
    const runner = new BotRunner(db, '1:x', () => {}, fetchFn);
    await runner.eveningReport(new Date(2026, 11, 17, 20).getTime());
    expect(sent).toHaveLength(0);
    await runner.eveningReport(new Date(2026, 11, 17, 21, 5).getTime());
    await runner.eveningReport(new Date(2026, 11, 17, 22).getTime());
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('28');
    expect(getBotSettings().lastEvening).toBe('2026-12-17');
  });

  it('sends yesterday\'s report in the morning if the till was closed at night', async () => {
    setBotSettings({ chatId: 7, eveningHour: 21, lastEvening: '2026-12-16' });
    const { sent, fetchFn } = fakeTelegram();
    await new BotRunner(db, '1:x', () => {}, fetchFn).eveningReport(new Date(2026, 11, 18, 9).getTime());
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('☀️');
    expect(getBotSettings().lastEvening).toBe('2026-12-17');
  });
});
