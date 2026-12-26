// Amount input of the Teamkasse and the member fees: run with `bun test ./tests`.
import { describe, expect, test } from 'bun:test';

import { parseAmount } from '../src/helper/money';
import { todayIso } from '../src/helper/dateFormat';

describe('parseAmount', () => {
  test('accepts comma, point and a euro sign', () => {
    expect(parseAmount('12,50 €')).toBe(12.5);
    expect(parseAmount('12.5')).toBe(12.5);
  });
  test('rejects everything else and amounts outside the limit', () => {
    for (const text of ['', '0', '-1', '1,234', 'abc']) expect(parseAmount(text)).toBeNull();
    expect(parseAmount('1000000', 1_000_000)).toBe(1_000_000);
    expect(parseAmount('1000001', 1_000_000)).toBeNull();
    expect(parseAmount('1000001')).toBe(1_000_001);
  });
});

test('todayIso is the local day', () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  expect(todayIso()).toBe(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
});
