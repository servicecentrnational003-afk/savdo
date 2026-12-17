import { describe, expect, it } from 'vitest';
import { cartReducer, emptyCart, priceCart } from '../src/domain/cart';
import { checkout, CheckoutError, weightedCost } from '../src/domain/checkout';
import { debtors, payment, PaymentError } from '../src/domain/debt';
import { ean13CheckDigit, internalEan13, isValidEan13 } from '../src/domain/ean';
import { formatSom, lineAmount, parseSom } from '../src/domain/money';
import { daily, DAY, lowStock, saleProfit, topProducts } from '../src/domain/reports';
import type { Product, Sale } from '../src/domain/types';

const bread: Product = { id: 'bread', barcode: '2000000000015', name: { uz: 'Non', ru: 'Лепёшка' }, unit: 'pcs', price: 4000, cost: 3000, stock: 10, minStock: 2 };
const rice: Product = { id: 'rice', barcode: '2000000000022', name: { uz: 'Guruch', ru: 'Рис' }, unit: 'kg', price: 24000, cost: 20000, stock: 5, minStock: 1 };
const catalogue = new Map([bread, rice].map(p => [p.id, p]));
let n = 0;
const newId = () => `id${++n}`;

describe('money', () => {
  it('formats with thin spaces and a real minus', () => {
    expect(formatSom(1250000)).toBe('1\u202F250\u202F000');
    expect(formatSom(-500)).toBe('−500');
  });
  it('prices weighed goods by the gram without float drift', () => {
    expect(lineAmount(1.235, 24000)).toBe(29640);
    expect(lineAmount(0.1 + 0.2, 10000)).toBe(3000);
  });
  it('parses what a cashier types', () => {
    expect(parseSom("12 500 so'm")).toBe(12500);
    expect(parseSom('12,5')).toBeNull();
  });
});

describe('EAN-13', () => {
  it('matches a known real code', () => {
    expect(ean13CheckDigit('400638133393')).toBe(1);
    expect(isValidEan13('4006381333931')).toBe(true);
    expect(isValidEan13('4006381333932')).toBe(false);
  });
  it('makes valid in-store codes with prefix 2', () => {
    const code = internalEan13(42);
    expect(code.startsWith('2')).toBe(true);
    expect(isValidEan13(code)).toBe(true);
  });
});

describe('cart', () => {
  it('merges repeated scans and keeps piece goods whole', () => {
    let c = cartReducer(emptyCart, { type: 'add', product: bread });
    c = cartReducer(c, { type: 'add', product: bread, qty: 1.7 });
    expect(c.lines).toEqual([{ productId: 'bread', qty: 2 }]);
  });
  it('keeps grams for weighed goods', () => {
    const c = cartReducer(emptyCart, { type: 'add', product: rice, qty: 1.2345 });
    expect(c.lines[0]!.qty).toBe(1.235);
  });
  it('never lets a discount push the total below zero', () => {
    let c = cartReducer(emptyCart, { type: 'add', product: bread });
    c = cartReducer(c, { type: 'discount', amount: 99999 });
    expect(priceCart(c, catalogue).total).toBe(0);
  });
  it('flags lines that ask for more than is on the shelf', () => {
    const c = cartReducer(emptyCart, { type: 'add', product: rice, qty: 6 });
    expect(priceCart(c, catalogue).lines[0]!.short).toBe(true);
  });
});

describe('checkout', () => {
  const cart = cartReducer(cartReducer(emptyCart, { type: 'add', product: bread, qty: 3 }), { type: 'add', product: rice, qty: 1.5 });
  const base = { cart, products: catalogue, number: 7, at: 1000, newId };

  it('writes one stock move per line and gives change', () => {
    const r = checkout({ ...base, method: 'cash', tendered: 50000 });
    expect(r.sale.total).toBe(12000 + 36000);
    expect(r.moves.map(m => m.delta)).toEqual([-3, -1.5]);
    expect(r.change).toBe(2000);
    expect(r.debt).toBeUndefined();
  });
  it('turns a nasiya sale into a debt entry', () => {
    const r = checkout({ ...base, method: 'nasiya', customerId: 'c1' });
    expect(r.debt).toMatchObject({ customerId: 'c1', amount: 48000, saleId: r.sale.id });
  });
  it('refuses nasiya without a customer, short cash and empty carts', () => {
    expect(() => checkout({ ...base, method: 'nasiya' })).toThrow(CheckoutError);
    expect(() => checkout({ ...base, method: 'cash', tendered: 100 })).toThrow(/cashShort/);
    expect(() => checkout({ ...base, cart: emptyCart, method: 'card' })).toThrow(/empty/);
  });
  it('averages cost when new goods arrive at another price', () => {
    expect(weightedCost({ stock: 10, cost: 3000 }, 10, 3400)).toBe(3200);
    expect(weightedCost({ stock: -2, cost: 3000 }, 5, 3400)).toBe(3400);
  });
});

describe('nasiya', () => {
  const customers = [{ id: 'c1', name: 'A', phone: '' }, { id: 'c2', name: 'B', phone: '' }];
  it('settles the oldest purchase first', () => {
    const rows = debtors(customers, [
      { id: '1', at: 1, customerId: 'c1', amount: 10000 },
      { id: '2', at: 2, customerId: 'c1', amount: 20000 },
      { id: '3', at: 3, customerId: 'c1', amount: -12000 },
    ]);
    expect(rows[0]).toMatchObject({ balance: 18000, oldestUnpaidAt: 2, lastPaymentAt: 3 });
    expect(rows[1]).toMatchObject({ balance: 0, oldestUnpaidAt: undefined });
  });
  it('does not accept more than is owed', () => {
    expect(() => payment(5000, 6000, 'c1', 0, 'x')).toThrow(PaymentError);
    expect(payment(5000, 5000, 'c1', 0, 'x').amount).toBe(-5000);
  });
});

describe('reports', () => {
  const now = new Date(2026, 11, 17, 15).getTime();
  const sale = (at: number, qty: number, discount = 0): Sale => ({
    id: String(at), number: 1, at, method: 'cash', discount,
    lines: [{ productId: 'bread', qty, price: 4000, cost: 3000 }], total: qty * 4000 - discount,
  });
  it('counts the discount against profit', () => {
    expect(saleProfit(sale(now, 2, 500))).toBe(1500);
  });
  it('buckets by day and fills empty days', () => {
    const rows = daily([sale(now, 1), sale(now - DAY, 2)], now, 7);
    expect(rows).toHaveLength(7);
    expect(rows.at(-1)!.revenue).toBe(4000);
    expect(rows.at(-2)!.receipts).toBe(1);
    expect(rows[0]!.revenue).toBe(0);
  });
  it('ranks top products by revenue', () => {
    expect(topProducts([sale(now, 3)], 0, 5)).toEqual([{ productId: 'bread', qty: 3, revenue: 12000 }]);
  });
  it('forecasts days until a product runs out', () => {
    const sales = Array.from({ length: 14 }, (_, i) => sale(now - i * DAY, 2));
    const [row] = lowStock([{ ...bread, stock: 5 }], sales, now);
    expect(row!.daysLeft).toBe(2);
  });
});
