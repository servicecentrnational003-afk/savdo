import { lineAmount } from './money';
import type { Product, Som } from './types';

export interface CartLine {
  productId: string;
  qty: number;
}

export interface Cart {
  lines: CartLine[];
  /** Discount in so'm for the whole receipt. */
  discount: Som;
}

export const emptyCart: Cart = { lines: [], discount: 0 };

export type CartAction =
  | { type: 'add'; product: Product; qty?: number }
  | { type: 'setQty'; productId: string; qty: number }
  | { type: 'remove'; productId: string }
  | { type: 'discount'; amount: Som }
  | { type: 'clear' };

/** Weighed goods accept grams (3 decimals); piece goods only whole numbers. */
export function normalizeQty(unit: Product['unit'], qty: number): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  return unit === 'pcs' ? Math.floor(qty) : Math.round(qty * 1000) / 1000;
}

export function cartReducer(cart: Cart, action: CartAction): Cart {
  switch (action.type) {
    case 'add': {
      const step = action.qty ?? 1;
      const existing = cart.lines.find(l => l.productId === action.product.id);
      const lines = existing
        ? cart.lines.map(l => l.productId === action.product.id
            ? { ...l, qty: normalizeQty(action.product.unit, l.qty + step) }
            : l)
        : [...cart.lines, { productId: action.product.id, qty: normalizeQty(action.product.unit, step) }];
      return { ...cart, lines: lines.filter(l => l.qty > 0) };
    }
    case 'setQty':
      return {
        ...cart,
        lines: action.qty > 0
          ? cart.lines.map(l => l.productId === action.productId ? { ...l, qty: action.qty } : l)
          : cart.lines.filter(l => l.productId !== action.productId),
      };
    case 'remove':
      return { ...cart, lines: cart.lines.filter(l => l.productId !== action.productId) };
    case 'discount':
      return { ...cart, discount: Math.max(0, Math.round(action.amount)) };
    case 'clear':
      return emptyCart;
  }
}

export interface PricedLine extends CartLine {
  product: Product;
  amount: Som;
  /** True when the cart asks for more than is on the shelf. */
  short: boolean;
}

export interface CartTotals {
  lines: PricedLine[];
  subtotal: Som;
  discount: Som;
  total: Som;
  /** Lines whose product no longer exists (deleted while in the cart). */
  missing: string[];
}

export function priceCart(cart: Cart, products: Map<string, Product>): CartTotals {
  const lines: PricedLine[] = [];
  const missing: string[] = [];
  for (const line of cart.lines) {
    const product = products.get(line.productId);
    if (!product) { missing.push(line.productId); continue; }
    lines.push({ ...line, product, amount: lineAmount(line.qty, product.price), short: line.qty > product.stock + 1e-9 });
  }
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  // A discount can never make the receipt negative.
  const discount = Math.min(cart.discount, subtotal);
  return { lines, subtotal, discount, total: subtotal - discount, missing };
}
