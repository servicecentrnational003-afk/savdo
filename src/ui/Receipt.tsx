import { useEffect, useRef } from 'react';
import { lineAmount } from '../domain/money';
import type { Product, Sale } from '../domain/types';
import { useLiveQuery } from 'dexie-react-hooks';
import { useT } from '../i18n';
import { db } from './store';
import { dateText, pname, qtyText, som } from './util';

/** 58 mm thermal-printer style receipt; printing shows only this block. */
export function Receipt({ sale, change, products, onClose }: { sale: Sale; change: number; products: Map<string, Product>; onClose: () => void }) {
  const { t, lang } = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  const customer = useLiveQuery(() => sale.customerId ? db.customers.get(sale.customerId) : undefined, [sale.customerId]);
  useEffect(() => { closeRef.current?.focus(); }, []);
  const subtotal = sale.total + sale.discount;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t.receipt} onKeyDown={e => e.key === 'Escape' && onClose()}>
      <div className="sheet">
        <div className="paper" id="print-receipt">
          <div className="pc">{t.shop}</div>
          <div className="pc small">{t.receiptNo}{sale.number} · {dateText(sale.at, lang)}</div>
          <hr />
          {sale.lines.map(l => {
            const p = products.get(l.productId);
            return (
              <div className="pl" key={l.productId}>
                <div>{p ? pname(p, lang) : l.productId}</div>
                <div className="pr"><span>{qtyText(l.qty)} × {som(l.price)}</span><span>{som(lineAmount(l.qty, l.price))}</span></div>
              </div>
            );
          })}
          <hr />
          {sale.discount > 0 && <>
            <div className="pr"><span>{t.subtotal}</span><span>{som(subtotal)}</span></div>
            <div className="pr"><span>{t.discount}</span><span>−{som(sale.discount)}</span></div>
          </>}
          <div className="pr big"><span>{t.total}</span><span>{som(sale.total)}</span></div>
          <div className="pr"><span>{t[sale.method]}{customer ? ` · ${customer.name}` : ''}</span><span>{change > 0 ? `${t.change} ${som(change)}` : ''}</span></div>
          <hr />
          <div className="pc">{t.thanks}</div>
          <div className="pc small">{t.conceptNote}</div>
        </div>
        <div className="pay-row">
          <button className="btn ghost" onClick={() => window.print()}>{t.print}</button>
          <button ref={closeRef} className="btn solid" onClick={onClose}>{t.newSale}</button>
        </div>
      </div>
    </div>
  );
}
