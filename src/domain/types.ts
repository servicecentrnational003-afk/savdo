/** All money is an integer number of so'm. UZS has no fractional unit in practice. */
export type Som = number;

export type Unit = 'pcs' | 'kg' | 'l';

export interface Product {
  id: string;
  barcode: string;
  name: { uz: string; ru: string };
  unit: Unit;
  /** Sale price per unit. */
  price: Som;
  /** Average purchase cost per unit, updated on every stock receipt. */
  cost: Som;
  /** Units on hand. Weighed goods keep 3 decimals (grams). */
  stock: number;
  /** Warn when stock falls to this level or below. */
  minStock: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
}

export type PaymentMethod = 'cash' | 'card' | 'nasiya';

export interface SaleLine {
  productId: string;
  qty: number;
  price: Som;
  cost: Som;
}

export interface Sale {
  id: string;
  /** Sequential receipt number, shown on the printed receipt. */
  number: number;
  at: number;
  lines: SaleLine[];
  discount: Som;
  total: Som;
  method: PaymentMethod;
  customerId?: string;
}

export type StockReason = 'sale' | 'receipt' | 'writeoff';

export interface StockMove {
  id: string;
  at: number;
  productId: string;
  /** Positive for incoming goods, negative for outgoing. */
  delta: number;
  reason: StockReason;
  refId?: string;
}

/** Nasiya ledger: a sale on credit adds debt, a payment reduces it. */
export interface DebtEntry {
  id: string;
  at: number;
  customerId: string;
  /** Positive: customer owes more. Negative: customer paid. */
  amount: Som;
  saleId?: string;
  note?: string;
}
