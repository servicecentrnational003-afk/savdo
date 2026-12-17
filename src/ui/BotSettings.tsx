import { useState } from 'react';
import { clearBot, setBotSettings, useBotSettings } from '../bot/settings';
import { looksLikeToken, Telegram } from '../bot/telegram';
import { parseSom } from '../domain/money';
import { useT } from '../i18n';
import { useBot } from './bot';
import { som } from './util';

export function BotSettings() {
  const { t } = useT();
  const tg = t.tg;
  const s = useBotSettings();
  const { status, runner } = useBot();
  const [token, setToken] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const value = token.trim();
    if (!looksLikeToken(value)) { setErr(tg.badToken); return; }
    setBusy(true);
    try {
      const me = await new Telegram(value).getMe();
      setBotSettings({ token: value, botUsername: me.username, chatId: undefined, pairCode: '', wrongTries: 0, offset: 0 });
      setToken('');
    } catch {
      setErr(tg.badToken);
    } finally { setBusy(false); }
  }

  const dot = status === 'online' ? 'on' : status === 'pairing' || status === 'starting' || status === 'otherTab' ? 'wait' : 'bad';

  return (
    <section className="card bot">
      <h2>{tg.title} {s.token && <span className={'pill ' + dot}>{tg.status[status]}</span>}</h2>
      <p className="muted">{tg.intro}</p>

      {!s.token && (
        <form className="form" onSubmit={connect}>
          <p>{tg.step1}</p>
          <label>{tg.token}
            <span className="inline">
              <input type="password" autoComplete="off" spellCheck={false} value={token} onChange={e => setToken(e.target.value)} placeholder="123456789:AA…" />
              <button className="btn solid" disabled={busy || !token}>{tg.connect}</button>
            </span>
          </label>
          {err && <p className="error">{err}</p>}
          <p className="muted small">{tg.note}</p>
        </form>
      )}

      {s.token && s.chatId === undefined && status !== 'badToken' && s.pairCode && (
        <div className="pair">
          <p>{tg.step2}</p>
          <div className="code" aria-label="code">{s.pairCode.replace(/(\d{3})(\d{3})/, '$1 $2')}</div>
          {s.botUsername && (
            <a className="btn solid" href={`https://t.me/${s.botUsername}?start=${s.pairCode}`} target="_blank" rel="noreferrer">
              {tg.openBot} @{s.botUsername}
            </a>
          )}
        </div>
      )}

      {s.token && s.chatId !== undefined && (
        <div className="form">
          <p>✅ {tg.connected}: <b>@{s.botUsername}</b> · {tg.owner}: {s.ownerName}</p>
          <div className="row2">
            <label>{tg.evening}
              <select value={s.eveningHour ?? ''} onChange={e => setBotSettings({ eveningHour: e.target.value === '' ? null : Number(e.target.value), lastEvening: undefined })}>
                <option value="">{tg.off}</option>
                {[18, 19, 20, 21, 22, 23].map(h => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </label>
            <label>{tg.threshold}
              <input inputMode="numeric" defaultValue={som(s.nasiyaThreshold)}
                onBlur={e => { const v = parseSom(e.target.value); if (v !== null) setBotSettings({ nasiyaThreshold: v }); }} />
            </label>
          </div>
          <label className="check"><input type="checkbox" checked={s.alerts} onChange={e => setBotSettings({ alerts: e.target.checked })} /> {tg.alerts}</label>
          <div className="pay-row left">
            <button className="btn solid" disabled={!runner} onClick={async () => { await runner?.sendNow(); setSent(true); setTimeout(() => setSent(false), 2000); }}>
              {sent ? tg.sent : tg.testSend}
            </button>
          </div>
        </div>
      )}

      {s.token && (
        <div className="pay-row left">
          <button className="btn ghost danger" onClick={clearBot}>{tg.disconnect}</button>
        </div>
      )}
    </section>
  );
}
