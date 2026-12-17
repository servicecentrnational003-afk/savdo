import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { announceSale } from '../bot/events';
import { commitSale } from '../db/db';
import { cartReducer, emptyCart, normalizeQty, priceCart, type Cart } from '../domain/cart';
import { CheckoutError } from '../domain/checkout';
import { parseSom } from '../domain/money';
import type { PaymentMethod, Sale } from '../domain/types';
import { useT } from '../i18n';
import { Receipt } from './Receipt';
import { Scanner } from './Scanner';
import { db, useProducts } from './store';
import { pname, qtyText, som } from './util';

/** Cash amounts a cashier is likely to be handed for a given total. */
function quickCash(total: number): number[] {
  const out = new Set<number>([total]);
  for (const step of [5000, 10000, 50000, 100000, 200000]) out.add(Math.ceil(total / step) * step);
  return [...out].filter(v => v >= total).sort((a, b) => a - b).slice(0, 4);
}

// The open receipt survives switching tabs and reloads, like a paused ticket on a real till.
const CART_KEY = 'savdo.cart';
function loadCart(): Cart {
  try {
    const c = JSON.parse(sessionStorage.getItem(CART_KEY) ?? '');
    return Array.isArray(c?.lines) && typeof c.discount === 'number' ? c : emptyCart;
  } catch { return emptyCart; }
}

export function Till() {
  const { t, lang } = useT();
  const products = useProducts();
  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray(), []);
  const [cart, dispatch] = useReducer(cartReducer, undefined, loadCart);
  useEffect(() => { sessionStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);
  const [query, setQuery] = useState('');
  const [flash, setFlash] = useState<{ text: string; bad?: boolean } | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [customerId, setCustomerId] = useState('');
  const [tendered, setTendered] = useState('');
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [done, setDone] = useState<{ sale: Sale; change: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const flashTimer = useRef<number>(0);

  const say = (text: string, bad = false) => {
    setFlash({ text, bad });
    clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1800);
  };

  const totals = useMemo(() => products ? priceCart(cart, products.byId) : null, [cart, products]);
  const matches = useMemo(() => {
    if (!products) return [];
    const q = query.trim().toLowerCase();
    if (!q) return products.list;
    return products.list.filter(p => p.barcode.includes(q) || p.name.uz.toLowerCase().includes(q) || p.name.ru.toLowerCase().includes(q));
  }, [products, query]);

  function addByBarcode(code: string): boolean {
    const p = products?.list.find(x => x.barcode === code);
    if (!p) { say(`${t.notFound}: ${code}`, true); return false; }
    dispatch({ type: 'add', product: p });
    say(`${pname(p, lang)} ${t.added}`);
    return true;
  }

  function onSearchEnter() {
    const q = query.trim();
    // USB/Bluetooth scanners type the digits and press Enter.
    if (/^\d{8,14}$/.test(q)) { if (addByBarcode(q)) setQuery(''); return; }
    if (matches.length === 1) { dispatch({ type: 'add', product: matches[0]! }); say(`${pname(matches[0]!, lang)} ${t.added}`); setQuery(''); }
  }

  async function pay() {
    if (!totals) return;
    setError('');
    const cash = method === 'cash' && tendered ? parseSom(tendered) : null;
    if (method === 'cash' && tendered && cash === null) { setError(t.errors.cashShort); return; }
    setBusy(true);
    try {
      const r = await commitSale(db, { cart, method, customerId: customerId || undefined, tendered: cash ?? undefined });
      announceSale(r.sale);
      setDone({ sale: r.sale, change: r.change });
      dispatch({ type: 'clear' });
      setTendered(''); setCustomerId(''); setMethod('cash');
    } catch (e) {
      setError(e instanceof CheckoutError ? t.errors[e.code] : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (!products || !totals) return null;
  const cashValue = parseSom(tendered);
  const change = method === 'cash' && cashValue !== null ? cashValue - totals.total : null;

  return (
    <div className="till">
      <section className="pick">
        <div className="searchbar">
          <input
            ref={searchRef} autoFocus value={query} placeholder={t.searchPh} inputMode="search"
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') onSearchEnter(); if (e.key === 'Escape') setQuery(''); }}
            aria-label={t.searchPh}
          />
          <button className="btn ghost" onClick={() => setScanning(true)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M17 8v8" stroke="currentColor" strokeWidth="1.8" fill="none"/></svg>
            {t.scan}
          </button>
        </div>
        {flash && <div className={'flash' + (flash.bad ? ' bad' : '')} role="status">{flash.text}</div>}
        <div className="grid">
          {matches.map(p => (
            <button key={p.id} className={'tile' + (p.stock <= 0 ? ' out' : '')} onClick={() => { dispatch({ type: 'add', product: p }); searchRef.current?.focus(); }}>
              <span className="tname">{pname(p, lang)}</span>
              <span className="tprice">{som(p.price)}<small>/{t.units[p.unit]}</small></span>
              <span className={'tstock' + (p.stock <= p.minStock ? ' low' : '')}>{t.inStock} {qtyText(p.stock)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="cart" id="cart" aria-label={t.receipt}>
        <div className="cart-lines">
          {totals.lines.length === 0 && <p className="muted center">{t.emptyCart}</p>}
          {totals.lines.map(l => (
            <div className={'line' + (l.short ? ' short' : '')} key={l.productId}>
              <div className="lname">
                {pname(l.product, lang)}
                <small>{som(l.product.price)} × {qtyText(l.qty)} {t.units[l.product.unit]}{l.short ? ` · ${t.short}` : ''}</small>
              </div>
              <div className="qty">
                <button aria-label="−" onClick={() => dispatch({ type: 'setQty', productId: l.productId, qty: normalizeQty(l.product.unit, l.qty - (l.product.unit === 'pcs' ? 1 : 0.1)) })}>−</button>
                <input
                  value={qtyText(l.qty)} inputMode="decimal" aria-label={t.qty}
                  onChange={e => {
                    const v = Number(e.target.value.replace(',', '.'));
                    if (Number.isFinite(v)) dispatch({ type: 'setQty', productId: l.productId, qty: normalizeQty(l.product.unit, v) });
                  }}
                />
                <button aria-label="+" onClick={() => dispatch({ type: 'add', product: l.product, qty: l.product.unit === 'pcs' ? 1 : 0.1 })}>+</button>
              </div>
              <div className="lsum">{som(l.amount)}</div>
            </div>
          ))}
        </div>

        <div className="sums">
          <div><span>{t.subtotal}</span><span>{som(totals.subtotal)}</span></div>
          <div className="disc">
            <label htmlFor="disc">{t.discount}</label>
            <input id="disc" inputMode="numeric" value={cart.discount ? som(cart.discount) : ''} placeholder="0"
              onChange={e => dispatch({ type: 'discount', amount: parseSom(e.target.value || '0') ?? 0 })} />
          </div>
          <div className="grand"><span>{t.total}</span><span>{som(totals.total)} <small>{t.som}</small></span></div>
        </div>

        <div className="methods" role="radiogroup" aria-label={t.total}>
          {(['cash', 'card', 'nasiya'] as PaymentMethod[]).map(m => (
            <button key={m} role="radio" aria-checked={method === m} className={method === m ? 'on' : ''} onClick={() => { setMethod(m); setError(''); }}>{t[m]}</button>
          ))}
        </div>

        {method === 'cash' && totals.total > 0 && (
          <div className="cashbox">
            <label>{t.tendered}
              <input inputMode="numeric" value={tendered} onChange={e => setTendered(e.target.value)} placeholder={som(totals.total)} />
            </label>
            <div className="chips">
              {quickCash(totals.total).map(v => <button key={v} onClick={() => setTendered(String(v))}>{som(v)}</button>)}
            </div>
            {change !== null && <div className={'change' + (change < 0 ? ' neg' : '')}>{t.change}: <b>{som(change)}</b></div>}
          </div>
        )}
        {method === 'nasiya' && (
          <label className="custsel">{t.customer}
            <select value={customerId} onChange={e => setCustomerId(e.target.value)}>
              <option value="">{t.pickCustomer}</option>
              {customers?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}

        {error && <div className="error" role="alert">{error}</div>}
        <div className="pay-row">
          <button className="btn ghost" onClick={() => dispatch({ type: 'clear' })} disabled={!cart.lines.length}>{t.clear}</button>
          <button className="btn solid big" onClick={pay} disabled={busy || !totals.lines.length}>{t.pay} · {som(totals.total)}</button>
        </div>
      </section>

      {totals.lines.length > 0 && (
        <button className="mobile-bar" onClick={() => document.getElementById('cart')?.scrollIntoView({ behavior: 'smooth' })}>
          <span>{t.receipt} · {totals.lines.length}</span><b>{som(totals.total)} {t.som} ↓</b>
        </button>
      )}
      {scanning && <Scanner onClose={() => setScanning(false)} onCode={code => { if (addByBarcode(code)) setScanning(false); }} />}
      {done && <Receipt sale={done.sale} change={done.change} products={products.byId} onClose={() => { setDone(null); searchRef.current?.focus(); }} />}
    </div>
  );
}
