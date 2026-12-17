import type { Customer, DebtEntry, Som } from './types';

export interface DebtorRow {
  customer: Customer;
  balance: Som;
  /** Oldest unpaid credit sale, by FIFO matching of payments to purchases. */
  oldestUnpaidAt?: number;
  lastPaymentAt?: number;
}

/**
 * Balance per customer plus the age of the oldest unpaid purchase. Payments settle the
 * oldest purchases first, the way shopkeepers count it in their notebooks.
 */
export function debtors(customers: Customer[], entries: DebtEntry[]): DebtorRow[] {
  const byCustomer = new Map<string, DebtEntry[]>();
  for (const e of entries) {
    const list = byCustomer.get(e.customerId) ?? [];
    list.push(e);
    byCustomer.set(e.customerId, list);
  }
  const rows: DebtorRow[] = [];
  for (const customer of customers) {
    const list = (byCustomer.get(customer.id) ?? []).slice().sort((a, b) => a.at - b.at);
    let paid = list.filter(e => e.amount < 0).reduce((s, e) => s - e.amount, 0);
    const balance = list.reduce((s, e) => s + e.amount, 0);
    let oldestUnpaidAt: number | undefined;
    for (const e of list) {
      if (e.amount <= 0) continue;
      if (paid >= e.amount) { paid -= e.amount; continue; }
      oldestUnpaidAt = e.at;
      break;
    }
    const lastPayment = list.filter(e => e.amount < 0).at(-1);
    rows.push({ customer, balance, oldestUnpaidAt: balance > 0 ? oldestUnpaidAt : undefined, lastPaymentAt: lastPayment?.at });
  }
  return rows.sort((a, b) => b.balance - a.balance);
}

export class PaymentError extends Error {}

/** A payment entry; refuses to take more than the customer owes. */
export function payment(balance: Som, amount: Som, customerId: string, at: number, id: string): DebtEntry {
  if (!Number.isInteger(amount) || amount <= 0) throw new PaymentError('amount');
  if (amount > balance) throw new PaymentError('overpay');
  return { id, at, customerId, amount: -amount, note: 'payment' };
}
