import { emptyCart, cartReducer, type Cart } from '../domain/cart';
import { ean13CheckDigit, internalEan13 } from '../domain/ean';
import { DAY, dayStart } from '../domain/reports';
import type { Customer, Product, Unit } from '../domain/types';
import { commitSale, newId, payDebt, receiveStock, type SavdoDB } from './db';

/** Deterministic PRNG (mulberry32) so every demo shop looks the same. */
export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Row = [uz: string, ru: string, unit: Unit, price: number, cost: number, stock: number, min: number, popularity: number];

// A neighbourhood grocery (do'kon). Prices in so'm, fictional but realistic for 2026.
const CATALOGUE: Row[] = [
  ['Non (tandir)', 'Лепёшка тандырная', 'pcs', 4000, 3000, 60, 15, 10],
  ['Sut 1 l', 'Молоко 1 л', 'pcs', 14000, 11500, 30, 8, 8],
  ['Qatiq 0,5 l', 'Катык 0,5 л', 'pcs', 9000, 7200, 18, 6, 5],
  ['Tuxum, 10 dona', 'Яйца, 10 шт', 'pcs', 18000, 15000, 25, 6, 6],
  ['Guruch Lazer', 'Рис Лазер', 'kg', 24000, 20000, 48, 10, 5],
  ['Paxta yog\'i 1 l', 'Хлопковое масло 1 л', 'pcs', 26000, 22000, 24, 6, 5],
  ['Shakar', 'Сахар', 'kg', 14000, 12000, 40, 10, 5],
  ['Un, 1-nav', 'Мука, 1 сорт', 'kg', 7000, 5800, 60, 15, 4],
  ['Ko\'k choy 100 g', 'Зелёный чай 100 г', 'pcs', 12000, 9500, 30, 8, 6],
  ['Qora choy 100 g', 'Чёрный чай 100 г', 'pcs', 15000, 12000, 20, 6, 3],
  ['Makaron 400 g', 'Макароны 400 г', 'pcs', 8000, 6300, 35, 8, 4],
  ['Tuz 1 kg', 'Соль 1 кг', 'pcs', 3000, 2200, 25, 5, 2],
  ['Gazli suv 1,5 l', 'Газировка 1,5 л', 'pcs', 9000, 7000, 36, 10, 6],
  ['Mineral suv 1 l', 'Минеральная вода 1 л', 'pcs', 4000, 2900, 48, 12, 7],
  ['Sharbat 1 l', 'Сок 1 л', 'pcs', 16000, 12500, 16, 5, 3],
  ['Pishloq', 'Сыр', 'kg', 95000, 78000, 6, 2, 2],
  ['Kolbasa', 'Колбаса', 'kg', 80000, 66000, 8, 2, 3],
  ['Pechenye 300 g', 'Печенье 300 г', 'pcs', 11000, 8500, 28, 8, 4],
  ['Shokolad 90 g', 'Шоколад 90 г', 'pcs', 14000, 10500, 22, 6, 3],
  ['Sovun', 'Мыло', 'pcs', 6000, 4300, 20, 5, 2],
  ['Kir kukuni 1 kg', 'Стиральный порошок 1 кг', 'pcs', 28000, 22500, 10, 3, 1],
  ['Tish pastasi', 'Зубная паста', 'pcs', 15000, 11500, 12, 4, 1],
  ['Gugurt', 'Спички', 'pcs', 1000, 600, 50, 10, 2],
  ['Paket', 'Пакет', 'pcs', 500, 200, 200, 40, 6],
];

const CUSTOMERS: [string, string][] = [
  ['Dilnoza opa', '+998 90 000 11 01'],
  ['Sardor aka', '+998 90 000 11 02'],
  ['Gulnora', '+998 90 000 11 03'],
  ['Bekzod', '+998 90 000 11 04'],
  ['Malika opa', '+998 90 000 11 05'],
  ['Rustam aka', '+998 90 000 11 06'],
];

function factoryEan(i: number): string {
  // 478 is Uzbekistan's GS1 prefix; the company and item parts are made up.
  const body = '478' + '99001' + String(i).padStart(4, '0');
  return body + ean13CheckDigit(body);
}

export function demoProducts(): Product[] {
  return CATALOGUE.map(([uz, ru, unit, price, cost, stock, minStock], i) => ({
    id: `p${String(i + 1).padStart(2, '0')}`,
    // Bread and weighed goods get in-store codes, packaged goods factory ones.
    barcode: unit !== 'pcs' || i === 0 ? internalEan13(i + 1) : factoryEan(i + 1),
    name: { uz, ru }, unit, price, cost,
    stock: stock * 2, minStock,
  }));
}

export function demoCustomers(): Customer[] {
  return CUSTOMERS.map(([name, phone], i) => ({ id: `c${i + 1}`, name, phone }));
}

/** Fills an empty database with 30 days of plausible trading. */
export async function seed(db: SavdoDB, now = Date.now()) {
  if ((await db.meta.get('seeded'))?.value) return;
  const rand = rng(20261217);
  const products = demoProducts();
  const customers = demoCustomers();
  const start = dayStart(now) - 29 * DAY;
  // A seed cut short (tab closed halfway) leaves no "seeded" flag: start again from empty.
  await db.transaction('rw', [db.products, db.customers, db.sales, db.moves, db.debts, db.meta], async () => {
    await Promise.all([db.products.clear(), db.customers.clear(), db.sales.clear(), db.moves.clear(), db.debts.clear(), db.meta.clear()]);
    await db.products.bulkPut(products);
    await db.moves.bulkAdd(products.map(p => ({ id: newId(), at: start, productId: p.id, delta: p.stock, reason: 'receipt' as const })));
    await db.customers.bulkPut(customers);
  });
  const weights = CATALOGUE.map(r => r[7]);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const pick = () => {
    let r = rand() * totalWeight;
    for (let i = 0; i < weights.length; i++) { r -= weights[i]!; if (r <= 0) return products[i]!; }
    return products[0]!;
  };

  for (let d = 0; d < 30; d++) {
    const day = start + d * DAY;
    // Morning delivery: anything running low is restocked, at a slightly different price each time.
    for (const [i, row] of CATALOGUE.entries()) {
      const p = (await db.products.get(products[i]!.id))!;
      if (p.stock < row[6] * 2) {
        const qty = Math.round((row[5] * 2 - p.stock) * 10) / 10;
        await receiveStock(db, p.id, qty, Math.round((row[4] * (0.96 + rand() * 0.08)) / 100) * 100, day + 7 * 3_600_000);
      }
    }
    const receipts = 14 + Math.floor(rand() * 10) + (new Date(day).getDay() === 6 ? 8 : 0);
    for (let r = 0; r < receipts; r++) {
      const at = day + (8 + rand() * 13) * 3_600_000;
      if (at > now) continue;
      let cart: Cart = emptyCart;
      const items = 1 + Math.floor(rand() * 4);
      for (let k = 0; k < items; k++) {
        const p = pick();
        const qty = p.unit === 'pcs' ? 1 + Math.floor(rand() * 2) : Math.round((0.5 + rand() * 2) * 10) / 10;
        cart = cartReducer(cart, { type: 'add', product: p, qty });
      }
      const roll = rand();
      const method = roll < 0.12 ? 'nasiya' : roll < 0.45 ? 'card' : 'cash';
      const customerId = method === 'nasiya' ? customers[Math.floor(rand() * customers.length)]!.id : undefined;
      try {
        await commitSale(db, { cart, method, customerId, at });
      } catch {
        // Ran out of something in the simulation: that customer just leaves.
      }
    }
    // Some debtors pay back part of what they owe every few days.
    if (d % 3 === 2) {
      for (const c of customers.slice(0, 4)) {
        const owed = (await db.debts.where('customerId').equals(c.id).toArray()).reduce((s, e) => s + e.amount, 0);
        if (owed > 20000 && rand() < 0.6) {
          await payDebt(db, c.id, Math.round((owed * (0.3 + rand() * 0.5)) / 1000) * 1000, day + 19 * 3_600_000);
        }
      }
    }
  }
  // Top the shelves back up to the catalogue levels after a month of selling,
  // leaving a few items low so the stock warnings have something to show.
  const lowOnPurpose = new Set(['p02', 'p06', 'p16']);
  // Logged as stock moves, so the ledger still adds up to the stock on the shelf.
  await db.transaction('rw', [db.products, db.moves], async () => {
    for (const [i, row] of CATALOGUE.entries()) {
      const p = (await db.products.get(products[i]!.id))!;
      const target = lowOnPurpose.has(p.id) ? Math.max(1, row[6] - 2) : row[5];
      const delta = Math.round((target - p.stock) * 1000) / 1000;
      if (delta === 0) continue;
      await db.products.update(p.id, { stock: target });
      await db.moves.add({ id: newId(), at: now - 3_600_000, productId: p.id, delta, reason: delta > 0 ? 'receipt' : 'writeoff' });
    }
  });
  await db.meta.put({ key: 'seeded', value: 1 });
}
