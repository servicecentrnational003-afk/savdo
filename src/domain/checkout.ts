import { priceCart, type Cart } from './cart';
import type { DebtEntry, PaymentMethod, Product, Sale, StockMove } from './types';

export class CheckoutError extends Error {
  constructor(public code: 'empty' | 'missing' | 'short' | 'noCustomer' | 'cashShort', public detail?: string) {
    super(code + (detail ? `: ${detail}` : ''));
  }
}

export interface CheckoutInput {
  cart: Cart;
  products: Map<string, Product>;
  method: PaymentMethod;
  customerId?: string;
  /** Cash handed over, for change. Only for cash payments. */
  tendered?: number;
  number: number;
  at: number;
  newId: () => string;
}

export interface CheckoutResult {
  sale: Sale;
  moves: StockMove[];
  debt?: DebtEntry;
  change: number;
}

/**
 * Turns a cart into the records one sale writes: the sale, one stock move per line
 * and, for nasiya, a debt entry. Pure: the caller stores them in one transaction.
 */
export function checkout(input: CheckoutInput): CheckoutResult {
  const { cart, products, method, customerId, at } = input;
  const totals = priceCart(cart, products);
  if (totals.lines.length === 0 && totals.missing.length === 0) throw new CheckoutError('empty');
  if (totals.missing.length) throw new CheckoutError('missing', totals.missing.join(','));
  const short = totals.lines.find(l => l.short);
  if (short) throw new CheckoutError('short', short.productId);
  if (method === 'nasiya' && !customerId) throw new CheckoutError('noCustomer');
  const tendered = input.tendered ?? totals.total;
  if (method === 'cash' && tendered < totals.total) throw new CheckoutError('cashShort');

  const sale: Sale = {
    id: input.newId(),
    number: input.number,
    at,
    lines: totals.lines.map(l => ({ productId: l.productId, qty: l.qty, price: l.product.price, cost: l.product.cost })),
    discount: totals.discount,
    total: totals.total,
    method,
    ...(method === 'nasiya' ? { customerId } : {}),
  };
  const moves: StockMove[] = totals.lines.map(l => ({
    id: input.newId(), at, productId: l.productId, delta: -l.qty, reason: 'sale', refId: sale.id,
  }));
  const debt: DebtEntry | undefined = method === 'nasiya'
    ? { id: input.newId(), at, customerId: customerId!, amount: totals.total, saleId: sale.id }
    : undefined;
  return { sale, moves, debt, change: method === 'cash' ? tendered - totals.total : 0 };
}

/** New average cost after receiving goods: (old stock × old cost + qty × new cost) / total. */
export function weightedCost(product: Pick<Product, 'stock' | 'cost'>, qty: number, unitCost: number): number {
  const onHand = Math.max(0, product.stock);
  const total = onHand + qty;
  if (total <= 0) return unitCost;
  return Math.round((onHand * product.cost + qty * unitCost) / total);
}
