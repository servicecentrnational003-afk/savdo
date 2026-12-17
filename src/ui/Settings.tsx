import { useRef, useState } from 'react';
import { exportBackup, importBackup } from '../db/db';
import { useT } from '../i18n';
import { BotSettings } from './BotSettings';
import { db } from './store';

export function Settings() {
  const { t } = useT();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [armed, setArmed] = useState(false);

  async function download() {
    const data = await exportBackup(db);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `savdo-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
    URL.revokeObjectURL(url);
  }
  async function restore(f: File) {
    try { await importBackup(db, JSON.parse(await f.text())); setMsg(t.importDone); }
    catch { setMsg(t.importFail); }
  }
  async function reset() {
    await db.delete();
    location.reload();
  }

  return (
    <div className="page narrow">
      <section className="card">
        <p>{t.about}</p>
        <p className="muted">{t.install}</p>
      </section>
      <BotSettings />
      <section className="card">
        <h2>{t.backup}</h2>
        <div className="pay-row left">
          <button className="btn solid" onClick={download}>{t.exportBtn}</button>
          <button className="btn ghost" onClick={() => file.current?.click()}>{t.importBtn}</button>
          <input ref={file} type="file" accept="application/json" hidden onChange={e => e.target.files?.[0] && restore(e.target.files[0])} />
        </div>
        {msg && <p role="status">{msg}</p>}
      </section>
      <section className="card">
        {!armed
          ? <button className="btn ghost danger" onClick={() => setArmed(true)}>{t.reset}</button>
          : <><p>{t.resetConfirm}</p><div className="pay-row left">
              <button className="btn ghost" onClick={() => setArmed(false)}>{t.cancel}</button>
              <button className="btn solid danger" onClick={reset}>{t.reset}</button>
            </div></>}
      </section>
      <p className="muted small">Savdo · concept demo · <a href="https://github.com/servicecentrnational003-afk/savdo">GitHub</a></p>
    </div>
  );
}
