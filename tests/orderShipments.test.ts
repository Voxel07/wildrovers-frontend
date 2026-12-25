// The order status shown above the tabs of a collective order.
import { describe, expect, test } from 'bun:test';

import { orderShipments } from '../src/helper/orderForm';
import type { CollectiveOrder, OrderItem } from '../src/types';

// The backend leaves out null fields, such as the order date of an item that is not ordered.
const order = (...items: Array<Partial<OrderItem>>) => ({
  items: items.map((item, id) => ({ id, name: `Artikel ${id}`, price: null, quantity: 1, entries: [], ...item })),
}) as unknown as CollectiveOrder;

const ids = (...items: Array<Partial<OrderItem>>) => orderShipments(order(...items)).map((s) => s.items.map((item) => item.id));

describe('status of a collective order', () => {
  const marked = { orderedOn: '2026-12-19', trackingLink: 'https://track.example/1', deliveredOn: '2026-12-22' };

  test('an order marked as a whole is one shipment', () => {
    expect(orderShipments(order(marked, marked))).toMatchObject([marked]);
    expect(ids({}, {})).toEqual([[0, 1]]);
  });
  test('different dates or links stay apart, what is not ordered yet comes last', () => {
    expect(ids({}, marked, { ...marked, trackingLink: null }, marked)).toEqual([[1, 3], [2], [0]]);
  });
  test('items nobody wants only count once they are marked', () => {
    expect(ids({ quantity: 0 })).toEqual([]);
    expect(ids(marked, { quantity: 0 }, { ...marked, quantity: 0 })).toEqual([[0, 2]]);
  });
});
