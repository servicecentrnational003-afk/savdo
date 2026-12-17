import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { BotRunner, type BotStatus } from '../bot/runner';
import { useBotSettings } from '../bot/settings';
import { db } from './store';

const BotContext = createContext<{ status: BotStatus; runner: BotRunner | null }>({ status: 'off', runner: null });
export const useBot = () => useContext(BotContext);

/** Keeps the bot running for the whole app, whichever tab of the till is open. */
export function BotProvider({ children }: { children: ReactNode }) {
  const { token } = useBotSettings();
  const [status, setStatus] = useState<BotStatus>('off');
  const runnerRef = useRef<BotRunner | null>(null);
  const [, force] = useState(0);
  useEffect(() => {
    if (!token) { setStatus('off'); return; }
    const runner = new BotRunner(db, token, setStatus);
    runnerRef.current = runner;
    force(n => n + 1);
    runner.start();
    return () => { runner.stop(); runnerRef.current = null; };
  }, [token]);
  return <BotContext.Provider value={{ status, runner: runnerRef.current }}>{children}</BotContext.Provider>;
}
