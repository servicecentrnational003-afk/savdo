import type { InlineKeyboard, TgUpdate } from './telegram';
import { botText, dayReport, debtsReport, lowReport, menu, reminderFor, weekReport, type ShopSnapshot } from './texts';

export interface BotLink {
  /** Chat that owns the shop's bot; undefined until someone pairs with the code. */
  chatId?: number;
  /** One-time code shown on the till; whoever sends it to the bot becomes the owner. */
  pairCode: string;
  /** Wrong codes since the code was issued; after MAX_TRIES the till issues a new one. */
  wrongTries?: number;
}

export const MAX_TRIES = 5;

export type Action =
  | { type: 'send'; chatId: number; text: string; keyboard?: InlineKeyboard }
  | { type: 'answer'; callbackId: string }
  | { type: 'paired'; chatId: number; name: string }
  | { type: 'wrongCode' };

/**
 * Turns one Telegram update into what the bot should do. Pure: no network, no database.
 * Until paired, the bot reveals nothing about the shop, only asks for the code.
 */
export function route(update: TgUpdate, link: BotLink, snap: ShopSnapshot): Action[] {
  const t = botText(snap.lang);
  const msg = update.message;
  const cb = update.callback_query;
  const chatId = msg?.chat.id ?? cb?.message?.chat.id;
  if (chatId === undefined) return [];
  const out: Action[] = cb ? [{ type: 'answer', callbackId: cb.id }] : [];

  // Private chats only: a shop's figures must not land in a group.
  const chatType = msg?.chat.type ?? cb?.message?.chat.type;
  if (chatType !== 'private') return out;

  if (link.chatId === undefined) {
    const text = (msg?.text ?? '').trim();
    // "/start 123456" arrives when the owner opens the deep link shown on the till.
    const code = text.replace(/^\/start\s*/, '').trim();
    if (code && code === link.pairCode) {
      const name = msg?.from?.first_name ?? '';
      return [
        { type: 'paired', chatId, name },
        { type: 'send', chatId, text: t.paired(snap.shop), keyboard: menu(snap.lang) },
      ];
    }
    // Any non-empty guess counts, so a 6-digit code cannot be brute-forced: after a few
    // wrong tries the till rotates it and the old one stops working.
    if (code) return [...out, { type: 'wrongCode' }, { type: 'send', chatId, text: t.pairWrong }];
    return [...out, { type: 'send', chatId, text: t.pairAsk }];
  }
  if (chatId !== link.chatId) return [...out, { type: 'send', chatId, text: t.otherShop }];

  const command = cb?.data ?? commandOf(msg?.text ?? '');
  const reply = (text: string, keyboard: InlineKeyboard | undefined = menu(snap.lang)): Action => ({ type: 'send', chatId, text, keyboard });
  switch (command) {
    case 'today': return [...out, reply(dayReport(snap, snap.now, t.today))];
    case 'week': return [...out, reply(weekReport(snap))];
    case 'debts': { const d = debtsReport(snap); return [...out, reply(d.text, d.keyboard)]; }
    case 'low': return [...out, reply(lowReport(snap))];
    case 'start': case 'menu': return [...out, reply(t.menu)];
  }
  if (command?.startsWith('remind:')) {
    const text = reminderFor(snap, command.slice(7));
    return text ? [...out, reply(t.reminderIntro, undefined), reply(text, undefined)] : [...out, reply(t.noDebts)];
  }
  return [...out, reply(t.unknown)];
}

/** "/bugun", "/today@savdo_bot" and plain words map to the same commands. */
export function commandOf(text: string): string | undefined {
  const word = text.trim().split(/\s+/)[0]?.replace(/^\//, '').replace(/@\w+$/, '').toLowerCase() ?? '';
  const map: Record<string, string> = {
    start: 'start', menu: 'menu', help: 'menu',
    today: 'today', bugun: 'today', сегодня: 'today',
    week: 'week', hafta: 'week', неделя: 'week',
    debts: 'debts', nasiya: 'debts', qarz: 'debts', насия: 'debts', долги: 'debts',
    low: 'low', kam: 'low', склад: 'low',
  };
  return map[word];
}

export const BOT_COMMANDS = {
  uz: [
    { command: 'bugun', description: 'Bugungi tushum va foyda' },
    { command: 'hafta', description: "So'nggi 7 kun" },
    { command: 'nasiya', description: 'Qarzdorlar' },
    { command: 'kam', description: 'Tugab qolayotgan tovarlar' },
  ],
  ru: [
    { command: 'bugun', description: 'Выручка и прибыль за сегодня' },
    { command: 'hafta', description: 'Последние 7 дней' },
    { command: 'nasiya', description: 'Должники' },
    { command: 'kam', description: 'Что заканчивается' },
  ],
};

const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

export function newPairCode(rand: () => number = secureRandom): string {
  return String(Math.floor(rand() * 900000) + 100000);
}
