import { useEffect, useMemo, useState } from 'react';
import { seed } from '../db/seed';
import { dictionaries, LangContext, type Lang } from '../i18n';
import { BotProvider } from './bot';
import { Nasiya } from './Nasiya';
import { Reports } from './Reports';
import { Settings } from './Settings';
import { Stock } from './Stock';
import { db } from './store';
import { Till } from './Till';

// StrictMode runs effects twice in development; the demo shop must be seeded once.
let seeding: Promise<void> | undefined;
// Two open tabs must not seed at the same time either: a Web Lock serialises them.
const seedOnce = () => (seeding ??= navigator.locks
  ? navigator.locks.request('savdo-seed', () => seed(db))
  : seed(db));

type Tab = 'till' | 'stock' | 'nasiya' | 'reports' | 'settings';
const TABS: Tab[] = ['till', 'stock', 'nasiya', 'reports', 'settings'];

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  return online;
}

export function App() {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('savdo.lang') as Lang) || 'uz');
  const [tab, setTab] = useState<Tab>(() => (TABS.find(t => '#' + t === location.hash) ?? 'till'));
  const [ready, setReady] = useState(false);
  const online = useOnline();
  const ctx = useMemo(() => ({
    lang, t: dictionaries[lang],
    setLang: (l: Lang) => { localStorage.setItem('savdo.lang', l); setLangState(l); },
  }), [lang]);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { history.replaceState(null, '', '#' + tab); }, [tab]);
  useEffect(() => { seedOnce().then(() => setReady(true)); }, []);

  const t = ctx.t;
  return (
    <LangContext.Provider value={ctx}>
      <BotProvider>
      <div className="app">
        <header className="top">
          <div className="brand">
            <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true"><path d="M18 22h28l-3 22H21z" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/><path d="M25 22v-3a7 7 0 0 1 14 0v3" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/></svg>
            <span className="word">Savdo</span>
            <span className="shop">{t.shop}</span>
            <span className="demo-badge">{t.demo}</span>
          </div>
          <div className="top-right">
            <span className={'net ' + (online ? 'on' : 'off')}>{online ? t.online : t.offline}</span>
            <div className="lang" role="group" aria-label="Til / Язык">
              {(['uz', 'ru'] as Lang[]).map(l => (
                <button key={l} aria-pressed={lang === l} onClick={() => ctx.setLang(l)}>{l.toUpperCase()}</button>
              ))}
            </div>
          </div>
        </header>
        <nav className="tabs">
          {TABS.map(id => (
            <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
              {t.tabs[id]}
            </button>
          ))}
        </nav>
        <main className="main">
          {!ready ? <div className="loading">{t.preparing}</div>
            : tab === 'till' ? <Till />
            : tab === 'stock' ? <Stock />
            : tab === 'nasiya' ? <Nasiya />
            : tab === 'reports' ? <Reports />
            : <Settings />}
        </main>
      </div>
      </BotProvider>
    </LangContext.Provider>
  );
}
