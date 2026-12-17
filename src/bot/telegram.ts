/**
 * Minimal Telegram Bot API client for the browser.
 * Every call is a form-encoded POST: a "simple" CORS request, so the browser sends no
 * preflight (api.telegram.org answers OPTIONS with 501, which would fail a preflight).
 */
export interface TgUser { id: number; first_name: string; username?: string }
export interface TgChat { id: number; type: string; first_name?: string; title?: string }
export interface TgMessage { message_id: number; chat: TgChat; from?: TgUser; text?: string; date: number }
export interface TgCallback { id: string; from: TgUser; message?: TgMessage; data?: string }
export interface TgUpdate { update_id: number; message?: TgMessage; callback_query?: TgCallback }

export type InlineKeyboard = { text: string; callback_data?: string; url?: string }[][];

export class TgError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export class Telegram {
  constructor(private token: string, private fetchFn: typeof fetch = fetch.bind(globalThis)) {}

  async call<T>(method: string, params: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined) continue;
      body.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    const res = await this.fetchFn(`https://api.telegram.org/bot${this.token}/${method}`, { method: 'POST', body, signal });
    const json = await res.json().catch(() => ({ ok: false, description: res.statusText }));
    if (!json.ok) throw new TgError(json.error_code ?? res.status, json.description ?? 'Telegram error');
    return json.result as T;
  }

  getMe() { return this.call<TgUser>('getMe'); }

  /** Long poll: Telegram holds the request up to `timeout` seconds until an update arrives. */
  getUpdates(offset: number, timeout: number, signal?: AbortSignal) {
    return this.call<TgUpdate[]>('getUpdates', { offset, timeout, allowed_updates: ['message', 'callback_query'] }, signal);
  }

  sendMessage(chatId: number, text: string, keyboard?: InlineKeyboard) {
    return this.call<TgMessage>('sendMessage', {
      chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
      reply_markup: keyboard ? { inline_keyboard: keyboard } : undefined,
    });
  }

  answerCallback(id: string) { return this.call<boolean>('answerCallbackQuery', { callback_query_id: id }); }

  setCommands(commands: { command: string; description: string }[]) {
    return this.call<boolean>('setMyCommands', { commands });
  }
}

/** Telegram tokens look like 123456789:AA…; checked before any network call. */
export const looksLikeToken = (t: string) => /^\d{5,12}:[A-Za-z0-9_-]{30,}$/.test(t.trim());
