import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { daily, DAY, dayStart, lowStock, topProducts, type DayRow } from '../domain/reports';
import type { PaymentMethod } from '../domain/types';
import { useT } from '../i18n';
import { db, useProducts } from './store';
import { pname, qtyText, som } from './util';

const short = (v: number) => v >= 1e6 ? (v / 1e6).toFixed(1).replace('.0', '') + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : String(v);

/** Revenue and profit per day: two series on one so'm axis, legend + hover tooltip + table fallback. */
function DailyChart({ rows }: { rows: DayRow[] }) {
  const { t, lang } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000, H = 260, L = 48, B = 26, T = 12;
  const max = Math.max(1, ...rows.map(r => r.revenue));
  const step = 10 ** Math.floor(Math.log10(max)) * (max / 10 ** Math.floor(Math.log10(max)) > 5 ? 2 : 1);
  const ticks = Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
  const top = ticks.at(-1)!;
  const y = (v: number) => H - B - (v / top) * (H - B - T);
  const slot = (W - L) / rows.length;
  const bw = Math.min(22, slot / 2 - 4);
  const day = (d: number) => new Date(d).toLocaleDateString(lang === 'uz' ? 'uz-Latn-UZ' : 'ru-RU', { day: 'numeric', month: 'short' });
  const h = hover !== null ? rows[hover] : null;
  return (
    <figure className="chart">
      <div className="legend">
        <span><i className="sw rev" />{t.revenue}</span>
        <span><i className="sw pro" />{t.profit}</span>
      </div>
      <div className="plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.last14} onMouseLeave={() => setHover(null)}>
          {ticks.map(v => (
            <g key={v}>
              <line x1={L} x2={W} y1={y(v)} y2={y(v)} className="grid" />
              <text x={L - 6} y={y(v) + 4} className="axis" textAnchor="end">{short(v)}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const x = L + i * slot + slot / 2;
            return (
              <g key={r.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${day(r.day)}: ${som(r.revenue)} / ${som(r.profit)}`}>
                <rect x={L + i * slot} y={T} width={slot} height={H - B - T} className={'hit' + (hover === i ? ' on' : '')} />
                <rect x={x - bw - 1} y={y(r.revenue)} width={bw} height={H - B - y(r.revenue)} rx={3} className="bar rev" />
                <rect x={x + 1} y={y(Math.max(0, r.profit))} width={bw} height={H - B - y(Math.max(0, r.profit))} rx={3} className="bar pro" />
                {(i % 2 === rows.length % 2 || rows.length < 10) && <text x={x} y={H - 6} className="axis" textAnchor="middle">{new Date(r.day).getDate()}</text>}
              </g>
            );
          })}
        </svg>
        {h && (
          <div className="tip" style={{ left: `${((L + hover! * slot + slot / 2) / W) * 100}%` }}>
            <b>{day(h.day)}</b>
            <span><i className="sw rev" />{t.revenue} {som(h.revenue)}</span>
            <span><i className="sw pro" />{t.profit} {som(h.profit)}</span>
            <span>{t.receipts}: {h.receipts}</span>
          </div>
        )}
      </div>
      <details>
        <summary>{t.asTable}</summary>
        <table><tbody>{rows.map(r => <tr key={r.day}><td>{day(r.day)}</td><td className="num">{som(r.revenue)}</td><td className="num">{som(r.profit)}</td><td className="num">{r.receipts}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

function BarList({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map(r => r.value));
  return (
    <ul className="barlist">
      {rows.map(r => (
        <li key={r.label}>
          <span className="bl-label">{r.label}</span>
          <span className="bl-track"><span className="bl-fill" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="bl-val">{som(r.value)}{r.note && <small> {r.note}</small>}</span>
        </li>
      ))}
    </ul>
  );
}

export function Reports() {
  const { t, lang } = useT();
  const products = useProducts();
  const now = Date.now();
  const sales = useLiveQuery(() => db.sales.where('at').above(now - 31 * DAY).toArray(), []);
  if (!sales || !products) return null;
  const today = sales.filter(s => s.at >= dayStart(now));
  const days = daily(sales, now, 14);
  const t0 = days.at(-1)!;
  const month = sales.filter(s => s.at >= now - 30 * DAY);
  const byMethod = (['cash', 'card', 'nasiya'] as PaymentMethod[]).map(m => ({
    label: t[m], value: month.filter(s => s.method === m).reduce((a, s) => a + s.total, 0),
    note: `${Math.round((month.filter(s => s.method === m).length / Math.max(1, month.length)) * 100)}%`,
  }));
  const top = topProducts(month, 0, 7).map(r => {
    const p = products.byId.get(r.productId);
    return { label: p ? pname(p, lang) : r.productId, value: r.revenue, note: p ? `${qtyText(Math.round(r.qty * 10) / 10)} ${t.units[p.unit]}` : '' };
  });
  const low = lowStock(products.list, sales, now);

  return (
    <div className="page reports">
      <div className="kpis">
        <div className="kpi"><span>{t.revenueToday}</span><b>{som(t0.revenue)}</b></div>
        <div className="kpi"><span>{t.profitToday}</span><b>{som(t0.profit)}</b></div>
        <div className="kpi"><span>{t.receipts}</span><b>{today.length}</b></div>
        <div className="kpi"><span>{t.avgCheck}</span><b>{som(today.length ? Math.round(t0.revenue / today.length) : 0)}</b></div>
      </div>
      <section className="card wide"><h2>{t.last14}</h2><DailyChart rows={days} /></section>
      <section className="card"><h2>{t.methods}</h2><BarList rows={byMethod} /></section>
      <section className="card"><h2>{t.top}</h2><BarList rows={top} /></section>
      <section className="card">
        <h2>{t.lowStock}</h2>
        {low.length === 0 ? <p className="muted">{t.allGood}</p> : (
          <ul className="lowlist">
            {low.map(r => (
              <li key={r.product.id}>
                <span className="status" aria-hidden="true">▲</span>
                <span>{pname(r.product, lang)}</span>
                <span className="muted">{qtyText(r.product.stock)} {t.units[r.product.unit]}</span>
                <b>{r.daysLeft === null ? t.noSales : `≈ ${r.daysLeft} ${t.daysLeft}`}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
