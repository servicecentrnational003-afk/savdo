import Dexie, { type Table } from 'dexie';
import type { Cart } from '../domain/cart';
import { checkout, weightedCost, type CheckoutResult } from '../domain/checkout';
import { payment } from '../domain/debt';
import type { Customer, DebtEntry, PaymentMethod, Product, Sale, StockMove } from '../domain/types';

interface Meta { key: string; value: number }

export class SavdoDB extends Dexie {
  products!: Table<Product, string>;
  customers!: Table<Customer, string>;
  sales!: Table<Sale, string>;
  moves!: Table<StockMove, string>;
  debts!: Table<DebtEntry, string>;
  meta!: Table<Meta, string>;

  constructor(name = 'savdo') {
    super(name);
    this.version(1).stores({
      products: 'id, &barcode',
      customers: 'id, name',
      sales: 'id, at, number, customerId',
      moves: 'id, at, productId',
      debts: 'id, at, customerId',
      meta: 'key',
    });
  }
}

export const newId = (): string => crypto.randomUUID();

async function nextReceiptNumber(db: SavdoDB): Promise<number> {
  const current = (await db.meta.get('receiptSeq'))?.value ?? 0;
  await db.meta.put({ key: 'receiptSeq', value: current + 1 });
  return current + 1;
}

/**
 * Records a sale atomically. Stock is re-read inside the transaction, so two tills
 * (or two tabs) selling the last item cannot both succeed: the second one throws.
 */
export async function commitSale(
  db: SavdoDB,
  args: { cart: Cart; method: PaymentMethod; customerId?: string; tendered?: number; at?: number },
): Promise<CheckoutResult> {
  return db.transaction('rw', [db.products, db.sales, db.moves, db.debts, db.meta], async () => {
    const ids = args.cart.lines.map(l => l.productId);
    const fresh = await db.products.bulkGet(ids);
    const products = new Map(fresh.filter((p): p is Product => !!p).map(p => [p.id, p]));
    const result = checkout({
      ...args,
      products,
      number: await nextReceiptNumber(db),
      at: args.at ?? Date.now(),
      newId,
    });
    for (const move of result.moves) {
      const p = products.get(move.productId)!;
      await db.products.update(p.id, { stock: Math.round((p.stock + move.delta) * 1000) / 1000 });
    }
    await db.sales.add(result.sale);
    await db.moves.bulkAdd(result.moves);
    if (result.debt) await db.debts.add(result.debt);
    return result;
  });
}

/** Goods arriving from a supplier: raises stock and recomputes the average cost. */
export async function receiveStock(db: SavdoDB, productId: string, qty: number, unitCost: number, at = Date.now()) {
  if (!(qty > 0) || !(unitCost >= 0)) throw new Error('bad receipt');
  return db.transaction('rw', [db.products, db.moves], async () => {
    const p = await db.products.get(productId);
    if (!p) throw new Error('no product');
    await db.products.update(productId, {
      stock: Math.round((p.stock + qty) * 1000) / 1000,
      cost: weightedCost(p, qty, unitCost),
    });
    await db.moves.add({ id: newId(), at, productId, delta: qty, reason: 'receipt' });
  });
}

export async function debtBalance(db: SavdoDB, customerId: string): Promise<number> {
  const entries = await db.debts.where('customerId').equals(customerId).toArray();
  return entries.reduce((s, e) => s + e.amount, 0);
}

/** A nasiya payment; the balance is read inside the transaction to block double payments. */
export async function payDebt(db: SavdoDB, customerId: string, amount: number, at = Date.now()) {
  return db.transaction('rw', db.debts, async () => {
    const entry = payment(await debtBalance(db, customerId), amount, customerId, at, newId());
    await db.debts.add(entry);
    return entry;
  });
}

export interface Backup {
  app: 'savdo';
  version: 1;
  exportedAt: number;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  moves: StockMove[];
  debts: DebtEntry[];
  receiptSeq: number;
}

export async function exportBackup(db: SavdoDB): Promise<Backup> {
  return {
    app: 'savdo', version: 1, exportedAt: Date.now(),
    products: await db.products.toArray(),
    customers: await db.customers.toArray(),
    sales: await db.sales.toArray(),
    moves: await db.moves.toArray(),
    debts: await db.debts.toArray(),
    receiptSeq: (await db.meta.get('receiptSeq'))?.value ?? 0,
  };
}

/** Replaces everything with the backup, all or nothing. */
export async function importBackup(db: SavdoDB, data: unknown) {
  const b = data as Partial<Backup>;
  if (b?.app !== 'savdo' || b.version !== 1 || !Array.isArray(b.products) || !Array.isArray(b.sales)) {
    throw new Error('not a Savdo backup');
  }
  await db.transaction('rw', [db.products, db.customers, db.sales, db.moves, db.debts, db.meta], async () => {
    await Promise.all([db.products.clear(), db.customers.clear(), db.sales.clear(), db.moves.clear(), db.debts.clear()]);
    await db.products.bulkAdd(b.products!);
    await db.customers.bulkAdd(b.customers ?? []);
    await db.sales.bulkAdd(b.sales!);
    await db.moves.bulkAdd(b.moves ?? []);
    await db.debts.bulkAdd(b.debts ?? []);
    await db.meta.put({ key: 'receiptSeq', value: b.receiptSeq ?? b.sales!.length });
  });
}
