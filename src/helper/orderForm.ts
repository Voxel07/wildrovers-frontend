import type { CollectiveOrder, OrderItem } from '../types';
import { euro } from './money';
import { linkValue, pollToday, POLL_LINK_MAX_LENGTH, safePollLink } from './pollForm';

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
  /** http(s) link; '' for none. */
  link: string;
  /** Pieces already ordered (edit only), to warn before removing the item. */
  quantity: number;
}

export interface OrderForm {
  title: string;
  description: string;
  link: string;
  /** null: closed by hand; '' or yyyy-MM-dd: deadline. */
  closingDate: string | null;
  /** Members from Frischling up may add items while the order is open. */
  allowMemberItems: boolean;
  items: OrderItemForm[];
  /** Ids of the items the form was opened with (edit only), to tell the server which were removed. */
  loadedItemIds?: number[];
}

export interface OrderPayload {
  title: string;
  description: string | null;
  link: string | null;
  closingDate: string | null;
  allowMemberItems: boolean;
  items: Array<{ id: number | null; name: string; price: number | null; link: string | null }>;
  /** Items to delete with their entries; the server keeps every other item it knows. */
  removedItemIds: number[];
}

let nextItemKey = 0;

export function makeOrderItem(fields: Partial<Omit<OrderItemForm, 'key'>> = {}): OrderItemForm {
  return { key: nextItemKey++, id: null, name: '', price: '', link: '', quantity: 0, ...fields };
}

export function createEmptyOrder(): OrderForm {
  return {
    title: '', description: '', link: '', closingDate: null, allowMemberItems: true,
    items: [makeOrderItem(), makeOrderItem()],
  };
}

const priceText = (price: number) => price.toFixed(2).replace('.', ',');

export function orderFromServer(order: CollectiveOrder): OrderForm {
  return {
    title: order.title,
    description: order.description ?? '',
    link: order.link ?? '',
    // JSON-B leaves out null fields: no closingDate means the organizer closes the order by hand.
    closingDate: order.closingDate ?? null,
    allowMemberItems: Boolean(order.allowMemberItems),
    items: order.items.map((item) => makeOrderItem({
      id: item.id,
      name: item.name,
      price: item.price != null ? priceText(item.price) : '',
      link: item.link ?? '',
      quantity: item.quantity,
    })),
    loadedItemIds: order.items.map((item) => item.id),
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

// ── Size variants ("Hose S", "Hose M", …) ──────────────────────────────────

export const SIZE_PRESETS: ReadonlyArray<{ label: string; sizes: string }> = [
  { label: 'S–XL', sizes: 'S, M, L, XL' },
  { label: 'XS–XXL', sizes: 'XS, S, M, L, XL, XXL' },
  { label: '36–46', sizes: '36, 38, 40, 42, 44, 46' },
];

/** "S, M;L XL" → ['S', 'M', 'L', 'XL']: separated by commas, semicolons or spaces; repeats dropped. */
export function parseSizes(text: string): string[] {
  const seen = new Set<string>();
  const sizes: string[] = [];
  for (const part of text.split(/[,;\s]+/)) {
    const size = part.trim();
    if (size && !seen.has(size.toLowerCase())) {
      seen.add(size.toLowerCase());
      sizes.push(size);
    }
  }
  return sizes;
}

/** "Hose" and ['S', 'M'] → ['Hose S', 'Hose M']. */
export function sizeVariantNames(baseName: string, sizes: string[]): string[] {
  const base = baseName.trim();
  return sizes.map((size) => `${base} ${size}`);
}

/**
 * Puts generated items into the list: they fill empty rows first, then follow at the end. Names
 * already in the list (any case) are skipped.
 * @returns the new list and how many names were skipped as duplicates
 */
export function mergeGeneratedItems(
  items: OrderItemForm[],
  generated: Array<{ name: string; price: string; link: string }>,
): { items: OrderItemForm[]; skipped: number } {
  const names = new Set(items.map((item) => item.name.trim().toLowerCase()).filter(Boolean));
  const fresh = generated.filter((g) => {
    const key = g.name.trim().toLowerCase();
    if (names.has(key)) return false;
    names.add(key);
    return true;
  });
  const kept = items.filter((item) => item.id != null || item.name.trim() !== '' || item.price.trim() !== ''
    || item.link.trim() !== '');
  const merged = [...kept, ...fresh.map((g) => makeOrderItem({ name: g.name, price: g.price, link: g.link }))];
  return { items: merged.length > 0 ? merged : [makeOrderItem()], skipped: generated.length - fresh.length };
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
  // An item others may have ordered is removed with its button, not by clearing the name.
  if (order.items.some((item) => item.id != null && item.name.trim() === '')) {
    return 'Jeder Artikel braucht einen Namen. Zum Löschen nutze das Papierkorb-Symbol.';
  }
  const items = filledItems(order);
  if (items.length === 0) return 'Bitte gib mindestens einen Artikel ein.';
  if (items.length > MAX_ORDER_ITEMS) return `Eine Sammelbestellung darf höchstens ${MAX_ORDER_ITEMS} Artikel haben.`;
  for (const item of items) {
    const error = itemError(item);
    if (error) return error;
  }
  const link = order.link.trim();
  if (link && link.length > POLL_LINK_MAX_LENGTH) return `Der Link darf höchstens ${POLL_LINK_MAX_LENGTH} Zeichen lang sein.`;
  if (link && !safePollLink(link)) return 'Der Link muss mit http:// oder https:// beginnen.';
  return null;
}

/** @returns what keeps a named item from being saved, or null */
export function itemError(item: OrderItemForm): string | null {
  const name = item.name.trim();
  if (name.length > ORDER_ITEM_NAME_MAX) return `Ein Artikelname darf höchstens ${ORDER_ITEM_NAME_MAX} Zeichen lang sein.`;
  if (Number.isNaN(parsePrice(item.price))) return `Ungültiger Preis bei „${name}“ (z. B. 12,50).`;
  return linkError(item.link, name);
}

/** A named item as it is sent, without its id. */
export function itemPayload(item: OrderItemForm) {
  return { name: item.name.trim(), price: parsePrice(item.price), link: linkValue(item.link) };
}

/** Error message for an item link that cannot be saved; null when it is empty or fine. */
function linkError(text: string, itemName: string): string | null {
  const link = text.trim();
  if (!link) return null;
  if (link.length > POLL_LINK_MAX_LENGTH) return `Der Link bei „${itemName}“ ist zu lang.`;
  if (!safePollLink(link)) return `Der Link bei „${itemName}“ muss mit http:// oder https:// beginnen.`;
  return null;
}

/** Request body for /forum/order/create and /forum/order/update. */
export function toOrderPayload(order: OrderForm): OrderPayload {
  const listed = new Set(order.items.map((item) => item.id));
  return {
    title: order.title.trim(),
    description: order.description.trim() || null,
    link: linkValue(order.link),
    closingDate: order.closingDate,
    allowMemberItems: order.allowMemberItems,
    items: filledItems(order).map((item) => ({ id: item.id, ...itemPayload(item) })),
    removedItemIds: (order.loadedItemIds ?? []).filter((id) => !listed.has(id)),
  };
}

// ── Product groups ("Hose S", "Hose M" → "Hose" with sizes S, M) ──────────

export interface ItemGroup<T extends { name: string }> {
  /** Shared name ("Hose"), or the whole name of a single item. */
  name: string;
  /** The items with their variant ("S"); variant is '' for a single item. */
  items: Array<{ item: T; variant: string }>;
}

/**
 * Groups neighbouring items whose names differ only in the last word, like the generated sizes
 * "Hose S", "Hose M". Everything else stays a group of its own.
 */
export function groupOrderItems<T extends { name: string }>(items: T[]): Array<ItemGroup<T>> {
  const split = (name: string) => {
    const trimmed = name.trim();
    const cut = trimmed.lastIndexOf(' ');
    return cut > 0 ? { base: trimmed.slice(0, cut).trim(), variant: trimmed.slice(cut + 1) } : null;
  };
  const groups: Array<ItemGroup<T>> = [];
  for (let i = 0; i < items.length;) {
    const first = split(items[i].name);
    let end = i + 1;
    if (first) {
      while (end < items.length && split(items[end].name)?.base.toLowerCase() === first.base.toLowerCase()) end++;
    }
    if (first && end - i >= 2) {
      groups.push({ name: first.base, items: items.slice(i, end).map((item) => ({ item, variant: split(item.name)!.variant })) });
    } else {
      end = i + 1;
      groups.push({ name: items[i].name, items: [{ item: items[i], variant: '' }] });
    }
    i = end;
  }
  return groups;
}

// ── Overview ──────────────────────────────────────────────────────────────

/** Money is added up in cents, so sums of prices like 0,10 stay exact. */
const cents = (price: number | null) => (price == null ? 0 : Math.round(price * 100));

export const formatCents = (value: number) => euro.format(value / 100);
export const formatPrice = (price: number) => euro.format(price);

export type PaymentStatus = 'PAID' | 'PARTIAL' | 'OPEN';

export const PAYMENT_LABEL: Record<PaymentStatus, string> = { PAID: 'Bezahlt', PARTIAL: 'Teilweise bezahlt', OPEN: 'Offen' };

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

/**
 * A member's entries as shown, sent when marking them as paid: the server refuses the mark when
 * something was ordered or repriced since.
 */
export function seenEntries(order: CollectiveOrder, userId: number) {
  return order.items.flatMap((item) => item.entries
    .filter((entry) => entry.userId === userId)
    .map((entry) => ({ itemId: item.id, quantity: entry.quantity, price: item.price ?? null })));
}

/** How many of a member's entries are delivered, handed out by the organizer and confirmed by the member. */
export interface HandoutStatus {
  total: number;
  delivered: number;
  handedOut: number;
  received: number;
  /** Delivered, but neither handed out nor confirmed by the member. */
  waiting: number;
  /** Null while the member has nothing yet; "Erhalten" and "Ausgegeben" only when it is everything they ordered. */
  label: 'Erhalten' | 'Ausgegeben' | 'Teilweise erhalten' | 'Teilweise ausgegeben' | null;
}

export function handoutStatus(order: CollectiveOrder, userId: number): HandoutStatus {
  const status: HandoutStatus = { total: 0, delivered: 0, handedOut: 0, received: 0, waiting: 0, label: null };
  for (const item of order.items) {
    for (const entry of item.entries) {
      if (entry.userId !== userId) continue;
      status.total += 1;
      if (!item.deliveredOn) continue;
      status.delivered += 1;
      if (entry.handedOut) status.handedOut += 1;
      if (entry.received) status.received += 1;
      if (!entry.handedOut && !entry.received) status.waiting += 1;
    }
  }
  if (status.total > 0 && status.received === status.total) status.label = 'Erhalten';
  else if (status.total > 0 && status.waiting === 0 && status.delivered === status.total) status.label = 'Ausgegeben';
  else if (status.received > 0) status.label = 'Teilweise erhalten';
  else if (status.handedOut > 0) status.label = 'Teilweise ausgegeben';
  return status;
}

/** The member has everything they ordered, handed out or confirmed. */
export const isHandedOut = (status: HandoutStatus) => status.label === 'Erhalten' || status.label === 'Ausgegeben';

/** Items with the same order date, tracking link and delivery date. */
export interface OrderShipment {
  orderedOn: string | null;
  trackingLink: string | null;
  deliveredOn: string | null;
  items: OrderItem[];
}

/**
 * Status of the items somebody wants or that are marked. The organizer marks the whole order, so
 * this is normally one shipment; what is not ordered yet comes last.
 */
export function orderShipments(order: CollectiveOrder): OrderShipment[] {
  const shipments = new Map<string, OrderShipment>();
  for (const item of order.items) {
    if (item.quantity === 0 && !item.orderedOn) continue;
    const { orderedOn = null, trackingLink = null, deliveredOn = null } = item;
    const key = JSON.stringify([orderedOn, trackingLink, deliveredOn]);
    const shipment = shipments.get(key);
    if (shipment) shipment.items.push(item);
    else shipments.set(key, { orderedOn, trackingLink, deliveredOn, items: [item] });
  }
  return [...shipments.values()].sort((a, b) => Number(!a.orderedOn) - Number(!b.orderedOn));
}

/** Whether saving the form changes the price of an item somebody has paid for (that resets the mark). */
export function resetsPayments(order: CollectiveOrder, form: OrderForm): boolean {
  return form.items.some((item) => {
    const before = order.items.find((i) => i.id === item.id);
    return before !== undefined && cents(before.price) !== cents(parsePrice(item.price))
      && before.entries.some((entry) => entry.paid);
  });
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
