// Who already got their items of a collective order.
import { describe, expect, test } from 'bun:test';

import { handoutStatus } from '../src/helper/orderForm';
import type { CollectiveOrder } from '../src/types';

type Line = { delivered: boolean; handedOut?: boolean; received?: boolean };

const order = (...lines: Line[]) => ({
  items: lines.map(({ delivered, handedOut = false, received = false }, id) => ({
    id, name: `Artikel ${id}`, price: null, quantity: 2, deliveredOn: delivered ? '2026-12-10' : null,
    entries: [
      { id: id * 2, userId: 5, userName: 'Anna', quantity: 1, paid: false, handedOut, received },
      { id: id * 2 + 1, userId: 6, userName: 'Ben', quantity: 1, paid: false },
    ],
  })),
}) as unknown as CollectiveOrder;

const label = (...lines: Line[]) => handoutStatus(order(...lines), 5).label;

describe('handout of a collective order', () => {
  test('"Erhalten" only when everything ordered was received', () => {
    expect(label({ delivered: true, received: true })).toBe('Erhalten');
    expect(label({ delivered: true, received: true }, { delivered: true })).toBe('Teilweise erhalten');
    expect(label({ delivered: true, received: true }, { delivered: false })).toBe('Teilweise erhalten');
  });
  test('"Ausgegeben" only when everything ordered was handed out', () => {
    expect(label({ delivered: true, handedOut: true })).toBe('Ausgegeben');
    expect(label({ delivered: true, handedOut: true }, { delivered: false })).toBe('Teilweise ausgegeben');
    expect(label({ delivered: true })).toBeNull();
  });
  test('an item the member confirmed no longer waits for the handout', () => {
    expect(handoutStatus(order({ delivered: true, received: true }, { delivered: true }), 5)).toMatchObject({ delivered: 2, waiting: 1 });
  });
  test('other members do not count', () => {
    expect(handoutStatus(order({ delivered: true, received: true }), 6)).toMatchObject({ total: 1, received: 0, waiting: 1 });
  });
});
