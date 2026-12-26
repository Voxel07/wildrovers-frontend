// What the status dialog of the user management saves: run with `bun test ./tests`.
import { expect, test } from 'bun:test';

import { changedStatus, statusOf } from '../src/helper/userStatus';

const user = { id: 1, userName: 'a', isBlocked: true };

test('saves only what was changed', () => {
  expect(changedStatus(user, statusOf(user))).toEqual({});
  expect(changedStatus(user, { ...statusOf(user), isBlocked: false, hasPaidCurrentYear: true }))
    .toEqual({ isBlocked: false, hasPaidCurrentYear: true });
});
