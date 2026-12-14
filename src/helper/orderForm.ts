import type { CollectiveOrder } from '../types';
import { pollToday, POLL_LINK_MAX_LENGTH, safePollLink } from './pollForm';

// Form model of the collective order dialogs (create, edit) and the overview calculations of
// OrderWidget. Items carry a local `key` for React; `id` is the server id (null for new items).

/** Same limits as the backend (ForumOrderOrm). */
export const MAX_ORDER_ITEMS = 50;
export const MAX_ORDER_QUANTITY = 99;
export const ORDER_TITLE_MAX = 200;
export const ORDER_DESCRIPTION_MAX = 1000;
export const ORDER_ITEM_NAME_MAX = 200;

export interface OrderItemForm {
  key: number;
  id: number | null;
  name: string;
  /** Price as typed ("12,50"); '' for no price. */
  price: string;
  /** Pieces already ordered (edit only), to warn before removing the item. */
  quantity: number;
}

export interface OrderForm {
  title: string;
  description: string;
  link: string;
  /** null: closed by hand; '' or yyyy-MM-dd: deadline. */
  closingDate: string | null;
  items: OrderItemForm[];
}

export interface OrderPayload {
  title: string;
  description: string | null;
  link: string | null;
  closingDate: string | null;
  items: Array<{ id: number | null; name: string; price: number | null }>;
}

let nextItemKey = 0;

export function makeOrderItem(fields: Partial<Omit<OrderItemForm, 'key'>> = {}): OrderItemForm {
  return { key: nextItemKey++, id: null, name: '', price: '', quantity: 0, ...fields };
}

export function createEmptyOrder(): OrderForm {
  return { title: '', description: '', link: '', closingDate: null, items: [makeOrderItem(), makeOrderItem()] };
}

const priceText = (price: number) => price.toFixed(2).replace('.', ',');

export function orderFromServer(order: CollectiveOrder): OrderForm {
  return {
    title: order.title,
    description: order.description ?? '',
    link: order.link ?? '',
    closingDate: order.closingDate,
    items: order.items.map((item) => makeOrderItem({
      id: item.id,
      name: item.name,
      price: item.price != null ? priceText(item.price) : '',
      quantity: item.quantity,
    })),
  };
}

/** Moves the item with `key` one place up (-1) or down (+1); unchanged at either end. */
export function moveOrderItem(items: OrderItemForm[], key: number, delta: -1 | 1): OrderItemForm[] {
  const index = items.findIndex((item) => item.key === key);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}

/** "12", "12,5", "12.50 €" → 12.5; null for an empty field; NaN for anything else. */
export function parsePrice(text: string): number | null {
  const normalized = text.trim().replace(/\s|€/g, '').replace(',', '.');
  if (normalized === '') return null;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(normalized)) return NaN;
  return Number(normalized);
}

/** Items that will be saved: those with a name. */
export function filledItems(order: OrderForm): OrderItemForm[] {
  return order.items.filter((item) => item.name.trim() !== '');
}

/** @returns an error message for the user, or null if the order can be saved */
export function validateOrder(order: OrderForm, closingDateChanged = true): string | null {
  if (!order.title.trim()) return 'Bitte gib einen Titel ein.';
  if (order.title.trim().length > ORDER_TITLE_MAX) return `Der Titel darf höchstens ${ORDER_TITLE_MAX} Zeichen lang sein.`;
  if (order.description.trim().length > ORDER_DESCRIPTION_MAX) {
    return `Die Beschreibung darf höchstens ${ORDER_DESCRIPTION_MAX} Zeichen lang sein.`;
  }
  if (order.closingDate !== null && (!order.closingDate || (closingDateChanged && order.closingDate < pollToday()))) {
    return 'Bitte wähle für den Bestellschluss heute oder ein späteres Datum.';
  }
  const items = filledItems(order);
  if (items.length === 0) return 'Bitte gib mindestens einen Artikel ein.';
  if (items.length > MAX_ORDER_ITEMS) return `Eine Sammelbestellung darf höchstens ${MAX_ORDER_ITEMS} Artikel haben.`;
  for (const item of items) {
    if (item.name.trim().length > ORDER_ITEM_NAME_MAX) {
      return `Ein Artikelname darf höchstens ${ORDER_ITEM_NAME_MAX} Zeichen lang sein.`;
    }
    if (Number.isNaN(parsePrice(item.price))) return `Ungültiger Preis bei „${item.name.trim()}“ (z. B. 12,50).`;
  }
  const link = order.link.trim();
  if (link && link.length > POLL_LINK_MAX_LENGTH) return `Der Link darf höchstens ${POLL_LINK_MAX_LENGTH} Zeichen lang sein.`;
  if (link && !safePollLink(link)) return 'Der Link muss mit http:// oder https:// beginnen.';
  return null;
}

/** Request body for /forum/order/create and /forum/order/update. */
export function toOrderPayload(order: OrderForm): OrderPayload {
  return {
    title: order.title.trim(),
    description: order.description.trim() || null,
    link: order.link.trim() || null,
    closingDate: order.closingDate,
    items: filledItems(order).map((item) => ({ id: item.id, name: item.name.trim(), price: parsePrice(item.price) })),
  };
}

// ── Overview ──────────────────────────────────────────────────────────────

/** Money is added up in cents, so sums of prices like 0,10 stay exact. */
const cents = (price: number | null) => (price == null ? 0 : Math.round(price * 100));

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const formatCents = (value: number) => euro.format(value / 100);
export const formatPrice = (price: number) => euro.format(price);

export type PaymentStatus = 'PAID' | 'PARTIAL' | 'OPEN';

/** What one member ordered in total. */
export interface MemberSummary {
  userId: number;
  userName: string;
  lines: Array<{ itemId: number; name: string; quantity: number; paid: boolean }>;
  pieces: number;
  /** Cents for items with a price. */
  total: number;
  open: number;
  status: PaymentStatus;
}

export interface OrderTotals {
  pieces: number;
  total: number;
  paid: number;
  open: number;
  /** Some ordered item has no price, so the sums are incomplete. */
  missingPrices: boolean;
}

export function memberSummaries(order: CollectiveOrder): MemberSummary[] {
  const byUser = new Map<number, MemberSummary>();
  for (const item of order.items) {
    for (const entry of item.entries) {
      let member = byUser.get(entry.userId);
      if (!member) {
        member = { userId: entry.userId, userName: entry.userName, lines: [], pieces: 0, total: 0, open: 0, status: 'OPEN' };
        byUser.set(entry.userId, member);
      }
      const amount = cents(item.price) * entry.quantity;
      member.lines.push({ itemId: item.id, name: item.name, quantity: entry.quantity, paid: entry.paid });
      member.pieces += entry.quantity;
      member.total += amount;
      if (!entry.paid) member.open += amount;
    }
  }
  const members = [...byUser.values()];
  for (const member of members) {
    const paidLines = member.lines.filter((line) => line.paid).length;
    member.status = paidLines === member.lines.length ? 'PAID' : paidLines > 0 ? 'PARTIAL' : 'OPEN';
  }
  return members.sort((a, b) => a.userName.localeCompare(b.userName, 'de', { sensitivity: 'base' }));
}

export function orderTotals(order: CollectiveOrder): OrderTotals {
  let pieces = 0;
  let total = 0;
  let paid = 0;
  let missingPrices = false;
  for (const item of order.items) {
    pieces += item.quantity;
    if (item.quantity > 0 && item.price == null) missingPrices = true;
    for (const entry of item.entries) {
      const amount = cents(item.price) * entry.quantity;
      total += amount;
      if (entry.paid) paid += amount;
    }
  }
  return { pieces, total, paid, open: total - paid, missingPrices };
}

/** Plain-text shopping list of everything ordered, e.g. for the shop or a message. */
export function shoppingListText(order: CollectiveOrder): string {
  const lines = order.items
    .filter((item) => item.quantity > 0)
    .map((item) => `${item.quantity}× ${item.name}${item.price != null ? ` (${formatCents(cents(item.price) * item.quantity)})` : ''}`);
  const totals = orderTotals(order);
  return [
    order.title,
    ...lines,
    totals.total > 0 ? `Summe: ${formatCents(totals.total)}${totals.missingPrices ? ' (ohne Artikel ohne Preis)' : ''}` : null,
  ].filter(Boolean).join('\n');
}
