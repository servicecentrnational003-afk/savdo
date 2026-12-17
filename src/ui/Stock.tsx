import { useState } from 'react';
import { newId, receiveStock } from '../db/db';
import { internalEan13, isValidEan13 } from '../domain/ean';
import { parseSom } from '../domain/money';
import type { Product, Unit } from '../domain/types';
import { useT } from '../i18n';
import { db, useProducts } from './store';
import { pname, qtyText, som } from './util';

function ReceiveDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const { t, lang } = useT();
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState(String(product.cost));
  const [err, setErr] = useState('');
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const q = Number(qty.replace(',', '.'));
    const c = parseSom(cost);
    if (!(q > 0) || c === null) { setErr('!'); return; }
    await receiveStock(db, product.id, q, c);
    onClose();
  }
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t.receiveTitle}>
      <form className="sheet form" onSubmit={save}>
        <h2>{t.receiveTitle}: {pname(product, lang)}</h2>
        <label>{t.qty} ({t.units[product.unit]})<input autoFocus inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} required /></label>
        <label>{t.unitCost}<input inputMode="numeric" value={cost} onChange={e => setCost(e.target.value)} required /></label>
        {err && <p className="error">{t.qty}?</p>}
        <div className="pay-row">
          <button type="button" className="btn ghost" onClick={onClose}>{t.cancel}</button>
          <button className="btn solid">{t.save}</button>
        </div>
      </form>
    </div>
  );
}

function NewProductDialog({ count, onClose }: { count: number; onClose: () => void }) {
  const { t } = useT();
  const [f, setF] = useState({ uz: '', ru: '', unit: 'pcs' as Unit, price: '', cost: '', barcode: '', min: '5' });
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const price = parseSom(f.price), cost = parseSom(f.cost || '0');
    if (price === null || cost === null) { setErr(t.price + '?'); return; }
    if (!isValidEan13(f.barcode) && !/^\d{8}$/.test(f.barcode)) { setErr(t.barcode + '?'); return; }
    if (await db.products.where('barcode').equals(f.barcode).count()) { setErr(t.barcode + ' ≠'); return; }
    await db.products.add({
      id: newId(), barcode: f.barcode, name: { uz: f.uz, ru: f.ru || f.uz }, unit: f.unit,
      price, cost, stock: 0, minStock: Number(f.min) || 0,
    });
    onClose();
  }
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t.newProduct}>
      <form className="sheet form" onSubmit={save}>
        <h2>{t.newProduct}</h2>
        <label>{t.nameUz}<input autoFocus value={f.uz} onChange={set('uz')} required /></label>
        <label>{t.nameRu}<input value={f.ru} onChange={set('ru')} /></label>
        <div className="row2">
          <label>{t.unit}<select value={f.unit} onChange={set('unit')}>{(['pcs', 'kg', 'l'] as Unit[]).map(u => <option key={u} value={u}>{t.units[u]}</option>)}</select></label>
          <label>{t.min}<input inputMode="decimal" value={f.min} onChange={set('min')} /></label>
        </div>
        <div className="row2">
          <label>{t.price}<input inputMode="numeric" value={f.price} onChange={set('price')} required /></label>
          <label>{t.cost}<input inputMode="numeric" value={f.cost} onChange={set('cost')} /></label>
        </div>
        <label>{t.barcode}
          <span className="inline">
            <input inputMode="numeric" value={f.barcode} onChange={set('barcode')} required />
            <button type="button" className="btn ghost" onClick={() => setF({ ...f, barcode: internalEan13(1000 + count) })}>{t.genBarcode}</button>
          </span>
        </label>
        {err && <p className="error">{err}</p>}
        <div className="pay-row">
          <button type="button" className="btn ghost" onClick={onClose}>{t.cancel}</button>
          <button className="btn solid">{t.save}</button>
        </div>
      </form>
    </div>
  );
}

export function Stock() {
  const { t, lang } = useT();
  const products = useProducts();
  const [onlyLow, setOnlyLow] = useState(false);
  const [receiving, setReceiving] = useState<Product | null>(null);
  const [adding, setAdding] = useState(false);
  if (!products) return null;
  const rows = products.list.filter(p => !onlyLow || p.stock <= p.minStock);
  const value = products.list.reduce((s, p) => s + Math.max(0, p.stock) * p.cost, 0);
  return (
    <div className="page">
      <div className="toolbar">
        <label className="check"><input type="checkbox" checked={onlyLow} onChange={e => setOnlyLow(e.target.checked)} /> {t.onlyLow}</label>
        <span className="muted">Σ {som(value)} {t.som}</span>
        <button className="btn solid" onClick={() => setAdding(true)}>+ {t.newProduct}</button>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr>
            <th>{t.product}</th><th>{t.barcode}</th><th className="num">{t.stock}</th><th className="num">{t.min}</th>
            <th className="num">{t.cost}</th><th className="num">{t.price}</th><th className="num">{t.margin}</th><th />
          </tr></thead>
          <tbody>
            {rows.map(p => (
              <tr key={p.id} className={p.stock <= p.minStock ? 'low' : ''}>
                <td>{pname(p, lang)}</td>
                <td className="mono">{p.barcode}</td>
                <td className="num">{qtyText(p.stock)} {t.units[p.unit]}</td>
                <td className="num">{qtyText(p.minStock)}</td>
                <td className="num">{som(p.cost)}</td>
                <td className="num">{som(p.price)}</td>
                <td className="num">{p.cost > 0 ? Math.round((p.price / p.cost - 1) * 100) + '%' : '—'}</td>
                <td><button className="btn ghost sm" onClick={() => setReceiving(p)}>+ {t.receive}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {receiving && <ReceiveDialog product={receiving} onClose={() => setReceiving(null)} />}
      {adding && <NewProductDialog count={products.list.length} onClose={() => setAdding(false)} />}
    </div>
  );
}
