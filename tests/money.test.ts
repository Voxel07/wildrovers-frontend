// Unit tests for money related form logic: run with `bun test ./tests`.
import { describe, expect, test } from 'bun:test';

import { itemError, itemPayload, makeOrderItem, orderFromServer, resetsPayments, seenEntries, toOrderPayload, validateOrder } from '../src/helper/orderForm';
import { selectedMember } from '../src/helper/treasuryForm';
import type { CollectiveOrder } from '../src/types';

const order = {
  id: 1, postId: 2, title: 'Hosen', description: null, link: null, closed: false, closedAt: null,
  creatorId: 1, creatorName: 'Anna', canManage: true, canJoin: true,
  items: [
    { id: 10, name: 'Hose M', price: 40, quantity: 3, entries: [
      { id: 100, userId: 1, userName: 'Anna', quantity: 1, paid: false },
      { id: 101, userId: 2, userName: 'Ben', quantity: 2, paid: true },
    ] },
    // The backend leaves out null fields, such as a missing price.
    { id: 11, name: 'Aufnäher', quantity: 1, entries: [{ id: 102, userId: 2, userName: 'Ben', quantity: 1, paid: false }] },
  ],
} as unknown as CollectiveOrder;

describe('editing a collective order', () => {
  test('only items removed in the form are reported as removed', () => {
    const form = orderFromServer(order);
    expect(toOrderPayload(form).removedItemIds).toEqual([]);
    const payload = toOrderPayload({ ...form, items: form.items.slice(1) });
    expect(payload.removedItemIds).toEqual([10]);
    expect(payload.items.map((item) => item.id)).toEqual([11]);
  });
  test('clearing the name of an existing item is an error, an empty new row is not', () => {
    const form = orderFromServer(order);
    const [first, second] = form.items;
    expect(validateOrder(form)).toBeNull();
    expect(validateOrder({ ...form, items: [{ ...first, name: ' ' }, second] })).toContain('Namen');
    expect(validateOrder({ ...form, items: [first, second, { ...second, key: 99, id: null, name: '' }] })).toBeNull();
  });
  test('a new price resets payments only where somebody paid', () => {
    const form = orderFromServer(order);
    const [paid, unpaid] = form.items;
    expect(resetsPayments(order, form)).toBe(false);
    expect(resetsPayments(order, { ...form, items: [{ ...paid, price: '40' }, unpaid] })).toBe(false);
    expect(resetsPayments(order, { ...form, items: [{ ...paid, price: '42,50' }, unpaid] })).toBe(true);
    expect(resetsPayments(order, { ...form, items: [paid, { ...unpaid, price: '5' }] })).toBe(false);
  });
  test('the entries sent with a payment are the ones on screen', () => {
    expect(seenEntries(order, 2)).toEqual([
      { itemId: 10, quantity: 2, price: 40 },
      { itemId: 11, quantity: 1, price: null },
    ]);
  });
});

describe('a single order item', () => {
  test('bad prices and links are reported with the item name', () => {
    expect(itemError(makeOrderItem({ name: 'Hose', price: 'zehn' }))).toContain('Ungültiger Preis bei „Hose“');
    expect(itemError(makeOrderItem({ name: 'Hose', link: 'ftp://shop' }))).toContain('http://');
    expect(itemError(makeOrderItem({ name: 'Hose', price: '12,50' }))).toBeNull();
  });
  test('is sent trimmed, with the price as a number', () => {
    expect(itemPayload(makeOrderItem({ name: ' Hose ', price: '12,50 €' }))).toEqual({ name: 'Hose', price: 12.5, link: null });
  });
});

describe('selectedMember', () => {
  const anna = { id: 1, userName: 'Anna', role: 'Mitglied' };
  test('a picked member counts while the text is their name', () => {
    expect(selectedMember(anna, 'Anna')).toBe(anna);
    expect(selectedMember(anna, ' Anna ')).toBe(anna);
  });
  test('typing over the member makes it a free name', () => {
    expect(selectedMember(anna, 'Annas Mutter')).toBeNull();
    expect(selectedMember(anna, '')).toBeNull();
    expect(selectedMember('Baumarkt', 'Baumarkt')).toBeNull();
    expect(selectedMember(null, 'Anna')).toBeNull();
  });
});
