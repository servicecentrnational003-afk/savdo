import { DAY } from '../domain/reports';
import type { Sale } from '../domain/types';
import { dictionaries, type Lang } from '../i18n';
import type { SavdoDB } from '../db/db';
import { onSale } from './events';
import { BOT_COMMANDS, MAX_TRIES, newPairCode, route, type Action } from './router';
import { dateKey, getBotSettings, setBotSettings } from './settings';
import { Telegram, TgError } from './telegram';
import { botText, dayReport, saleAlerts, type ShopSnapshot } from './texts';

export type BotStatus = 'off' | 'starting' | 'pairing' | 'online' | 'offline' | 'badToken' | 'otherTab' | 'conflict';

export async function loadSnapshot(db: SavdoDB, now = Date.now()): Promise<ShopSnapshot> {
  const lang = ((typeof localStorage !== 'undefined' && localStorage.getItem('savdo.lang')) || 'uz') as Lang;
  return {
    now, lang, shop: dictionaries[lang].shop,
    products: await db.products.toArray(),
    customers: await db.customers.toArray(),
    debts: await db.debts.toArray(),
    sales: await db.sales.where('at').above(now - 31 * DAY).toArray(),
  };
}

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>(r => {
  const id = setTimeout(r, ms);
  signal.addEventListener('abort', () => { clearTimeout(id); r(); }, { once: true });
});

/**
 * Runs the bot from inside the till: long-polls Telegram, answers commands from the local
 * database, sends alerts after sales and the end-of-day report. A Web Lock makes sure only
 * one tab polls, since Telegram rejects two concurrent getUpdates on the same bot.
 */
export class BotRunner {
  private abort = new AbortController();
  private tg: Telegram;

  constructor(private db: SavdoDB, token: string, private onStatus: (s: BotStatus) => void, fetchFn?: typeof fetch) {
    this.tg = new Telegram(token, fetchFn);
  }

  stop() { this.abort.abort(); }

  start() {
    const signal = this.abort.signal;
    const run = () => this.loop(signal);
    if (navigator.locks) {
      this.onStatus('otherTab');
      navigator.locks.request('savdo-bot', { signal }, run).catch(() => {});
    } else {
      run();
    }
  }

  private async loop(signal: AbortSignal): Promise<void> {
    this.onStatus('starting');
    try {
      const me = await this.tg.getMe();
      setBotSettings({ botUsername: me.username });
      const s = getBotSettings();
      if (!s.pairCode && s.chatId === undefined) setBotSettings({ pairCode: newPairCode() });
      const lang = (localStorage.getItem('savdo.lang') || 'uz') as Lang;
      await this.tg.setCommands(BOT_COMMANDS[lang]).catch(() => {});
    } catch (e) {
      this.onStatus(e instanceof TgError && (e.status === 401 || e.status === 404) ? 'badToken' : 'offline');
      if (e instanceof TgError && (e.status === 401 || e.status === 404)) return;
      await sleep(5000, signal);
      if (!signal.aborted) return this.loop(signal);
      return;
    }

    const unsub = onSale(sale => { this.alert(sale).catch(() => {}); });
    const evening = setInterval(() => { this.eveningReport().catch(() => {}); }, 60_000);
    this.eveningReport().catch(() => {});
    try {
      let failures = 0;
      while (!signal.aborted) {
        this.onStatus(getBotSettings().chatId === undefined ? 'pairing' : 'online');
        try {
          const updates = await this.tg.getUpdates(getBotSettings().offset, 25, signal);
          failures = 0;
          for (const u of updates) {
            await this.handle(u);
            setBotSettings({ offset: u.update_id + 1 });
          }
        } catch (e) {
          if (signal.aborted) break;
          if (e instanceof TgError && e.status === 401) { this.onStatus('badToken'); break; }
          // 409: the same bot is polled elsewhere (another device or a webhook).
          this.onStatus(e instanceof TgError && e.status === 409 ? 'conflict' : 'offline');
          failures++;
          await sleep(Math.min(30_000, 2000 * failures), signal);
        }
      }
    } finally {
      unsub();
      clearInterval(evening);
    }
  }

  private async handle(update: Parameters<typeof route>[0]) {
    const s = getBotSettings();
    const actions = route(update, { chatId: s.chatId, pairCode: s.pairCode, wrongTries: s.wrongTries }, await loadSnapshot(this.db));
    for (const a of actions) await this.exec(a);
  }

  private async exec(a: Action) {
    switch (a.type) {
      case 'send': await this.tg.sendMessage(a.chatId, a.text, a.keyboard); break;
      case 'answer': await this.tg.answerCallback(a.callbackId).catch(() => {}); break;
      case 'paired': setBotSettings({ chatId: a.chatId, ownerName: a.name, pairCode: '', wrongTries: 0 }); break;
      case 'wrongCode': {
        const tries = getBotSettings().wrongTries + 1;
        setBotSettings(tries >= MAX_TRIES ? { wrongTries: 0, pairCode: newPairCode() } : { wrongTries: tries });
        break;
      }
    }
  }

  private async alert(sale: Sale) {
    const s = getBotSettings();
    if (s.chatId === undefined || !s.alerts) return;
    const snap = await loadSnapshot(this.db);
    for (const text of saleAlerts(snap, sale, s.nasiyaThreshold)) await this.tg.sendMessage(s.chatId, text);
  }

  /** Sends today's report after the set hour; a till opened the next morning sends yesterday's. */
  async eveningReport(now = Date.now()) {
    const s = getBotSettings();
    if (s.chatId === undefined || s.eveningHour === null) return;
    const today = dateKey(now);
    const yesterday = dateKey(now - DAY);
    const snap = await loadSnapshot(this.db, now);
    const t = botText(snap.lang);
    if (new Date(now).getHours() >= s.eveningHour && s.lastEvening !== today) {
      setBotSettings({ lastEvening: today });
      await this.tg.sendMessage(s.chatId, '🌙 ' + dayReport(snap, now, t.evening));
    } else if (s.lastEvening && s.lastEvening < yesterday) {
      setBotSettings({ lastEvening: yesterday });
      await this.tg.sendMessage(s.chatId, '☀️ ' + dayReport(snap, now - DAY, t.catchUp));
    }
  }

  /** "Send a test report now" from the settings screen. */
  async sendNow() {
    const s = getBotSettings();
    if (s.chatId === undefined) return;
    const snap = await loadSnapshot(this.db);
    await this.tg.sendMessage(s.chatId, dayReport(snap, snap.now, botText(snap.lang).today));
  }
}
