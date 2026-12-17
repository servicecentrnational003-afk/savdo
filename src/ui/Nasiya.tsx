import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { payDebt } from '../db/db';
import { debtors } from '../domain/debt';
import { parseSom } from '../domain/money';
import { DAY } from '../domain/reports';
import { useT } from '../i18n';
import { db } from './store';
import { dateText, som } from './util';

export function Nasiya() {
  const { t, lang } = useT();
  const data = useLiveQuery(async () => ({ customers: await db.customers.toArray(), entries: await db.debts.toArray() }), []);
  const [open, setOpen] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState('');
  if (!data) return null;
  const rows = debtors(data.customers, data.entries);
  const total = rows.reduce((s, r) => s + Math.max(0, r.balance), 0);
  const age = (at?: number) => at === undefined ? '' : Math.floor((Date.now() - at) / DAY) === 0 ? t.today : `${Math.floor((Date.now() - at) / DAY)} ${t.daysAgo}`;

  async function take(customerId: string, balance: number) {
    setErr('');
    const v = parseSom(amount);
    if (v === null || v <= 0 || v > balance) { setErr(`${t.amount}: 1 … ${som(balance)}`); return; }
    await payDebt(db, customerId, v);
    setAmount('');
  }

  return (
    <div className="page">
      <div className="kpis one"><div className="kpi"><span>{t.totalDebt}</span><b>{som(total)} <small>{t.som}</small></b></div></div>
      <ul className="debtors">
        {rows.map(r => {
          const history = data.entries.filter(e => e.customerId === r.customer.id).sort((a, b) => b.at - a.at);
          const isOpen = open === r.customer.id;
          const stale = r.oldestUnpaidAt !== undefined && Date.now() - r.oldestUnpaidAt > 14 * DAY;
          return (
            <li key={r.customer.id} className={isOpen ? 'open' : ''}>
              <button className="debtor" aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? null : r.customer.id); setAmount(''); setErr(''); }}>
                <span className="dname">{r.customer.name}<small>{r.customer.phone}</small></span>
                <span className="dmeta">
                  {r.balance > 0
                    ? <>{t.oldest}: <b className={stale ? 'warn' : ''}>{age(r.oldestUnpaidAt)}</b> · {t.lastPaid}: {r.lastPaymentAt ? age(r.lastPaymentAt) : t.never}</>
                    : t.noDebt}
                </span>
                <span className={'dbal' + (r.balance > 0 ? ' owe' : '')}>{som(r.balance)}</span>
              </button>
              {isOpen && (
                <div className="dbody">
                  {r.balance > 0 && (
                    <form className="inline" onSubmit={e => { e.preventDefault(); take(r.customer.id, r.balance); }}>
                      <input autoFocus inputMode="numeric" placeholder={som(r.balance)} value={amount} onChange={e => setAmount(e.target.value)} aria-label={t.amount} />
                      <button type="button" className="btn ghost" onClick={() => setAmount(String(r.balance))}>{som(r.balance)}</button>
                      <button className="btn solid">{t.takePayment}</button>
                    </form>
                  )}
                  {err && <p className="error">{err}</p>}
                  <h3>{t.history}</h3>
                  <ul className="hist">
                    {history.slice(0, 30).map(e => (
                      <li key={e.id}><span>{dateText(e.at, lang)}</span><span>{e.amount > 0 ? t.bought : t.paid}</span><span className={e.amount > 0 ? 'owe' : 'paid'}>{e.amount > 0 ? '+' : ''}{som(e.amount)}</span></li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
