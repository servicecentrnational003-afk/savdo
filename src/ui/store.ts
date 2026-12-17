import { useLiveQuery } from 'dexie-react-hooks';
import { SavdoDB } from '../db/db';
import type { Product } from '../domain/types';

export const db = new SavdoDB();

/** Live product map; re-renders whenever any table row changes, in this tab or another. */
export function useProducts(): { list: Product[]; byId: Map<string, Product> } | undefined {
  const list = useLiveQuery(() => db.products.toArray(), []);
  if (!list) return undefined;
  list.sort((a, b) => a.id.localeCompare(b.id));
  return { list, byId: new Map(list.map(p => [p.id, p])) };
}
