import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { cartReducer, emptyCart } from '../src/domain/cart';
import { commitSale, debtBalance, exportBackup, importBackup, payDebt, receiveStock, SavdoDB } from '../src/db/db';
import { seed } from '../src/db/seed';
import type { Product } from '../src/domain/types';

const milk: Product = { id: 'milk', barcode: '4780000000017', name: { uz: 'Sut', ru: 'Молоко' }, unit: 'pcs', price: 14000, cost: 11500, stock: 1, minStock: 1 };
let db: SavdoDB;

beforeEach(async () => {
  db = new SavdoDB('test-' + crypto.randomUUID());
  await db.products.add(milk);
  await db.customers.add({ id: 'c1', name: 'Dilnoza opa', phone: '' });
});

const oneMilk = cartReducer(emptyCart, { type: 'add', product: milk });

describe('database', () => {
  it('lets only one of two tills sell the last bottle', async () => {
    const results = await Promise.allSettled([
      commitSale(db, { cart: oneMilk, method: 'cash' }),
      commitSale(db, { cart: oneMilk, method: 'card' }),
    ]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect((await db.products.get('milk'))!.stock).toBe(0);
    expect(await db.sales.count()).toBe(1);
    expect(await db.meta.get('receiptSeq')).toMatchObject({ value: 1 }); // failed sale rolled back its number too
  });

  it('records nasiya and payments against the balance', async () => {
    await commitSale(db, { cart: oneMilk, method: 'nasiya', customerId: 'c1' });
    await payDebt(db, 'c1', 4000);
    expect(await debtBalance(db, 'c1')).toBe(10000);
    await expect(payDebt(db, 'c1', 20000)).rejects.toThrow();
  });

  it('averages cost on receipt', async () => {
    await receiveStock(db, 'milk', 3, 12300);
    expect(await db.products.get('milk')).toMatchObject({ stock: 4, cost: 12100 });
  });

  it('round-trips a backup', async () => {
    await commitSale(db, { cart: oneMilk, method: 'cash' });
    const backup = JSON.parse(JSON.stringify(await exportBackup(db)));
    const other = new SavdoDB('restore-' + crypto.randomUUID());
    await importBackup(other, backup);
    expect(await other.sales.count()).toBe(1);
    expect(await other.meta.get('receiptSeq')).toMatchObject({ value: 1 });
    await expect(importBackup(other, { app: 'other' })).rejects.toThrow();
  });

  it('seeds a month whose stock ledger matches the shelves', async () => {
    const shop = new SavdoDB('seed-' + crypto.randomUUID());
    await seed(shop, new Date(2026, 11, 17, 18).getTime());
    expect(await shop.sales.count()).toBeGreaterThan(300);
    for (const p of await shop.products.toArray()) {
      const moves = await shop.moves.where('productId').equals(p.id).toArray();
      const sum = Math.round(moves.reduce((s, m) => s + m.delta, 0) * 1000) / 1000;
      expect(sum, p.id).toBe(p.stock);
    }
  }, 60_000);
});
