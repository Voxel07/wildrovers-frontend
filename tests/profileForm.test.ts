// Prefill of the profile form: run with `bun test ./tests`.
import { expect, test } from 'bun:test';

import { registrationDay, toEditData } from '../src/helper/profileForm';

test('toEditData turns missing values into empty fields', () => {
  expect(Object.values(toEditData({})).every(value => value === '')).toBe(true);
});

test('toEditData prefills the join date with the registration day until one is set', () => {
  const regDate = new Date(2024, 2, 5, 12).getTime();
  expect(registrationDay(regDate)).toBe('2024-03-05');
  expect(toEditData({ regDate }).joinedOn).toBe('2024-03-05');
  expect(toEditData({ regDate, joinedOn: '2020-01-01' }).joinedOn).toBe('2020-01-01');
});
