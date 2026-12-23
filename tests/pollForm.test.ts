// Poll and order form rules shared by the create and edit dialogs.
import { describe, expect, test } from 'bun:test';

import { createEmptyPoll, linkValue, toPollPayload, validatePoll } from '../src/helper/pollForm';
import type { PollForm } from '../src/helper/pollForm';

const poll = (texts: Array<[id: number | null, text: string]>): PollForm => ({
  ...createEmptyPoll(),
  question: 'Wann?',
  options: texts.map(([id, optionText], key) => ({ ...createEmptyPoll().options[0], key, id, optionText })),
});

describe('poll options', () => {
  test('emptying a saved option is refused, since saving would delete its votes', () => {
    expect(validatePoll(poll([[1, 'A'], [2, ' '], [3, 'C']]))).toContain('keinen Text mehr');
  });
  test('unused new rows are left out', () => {
    const form = poll([[1, 'A'], [2, 'B'], [null, '']]);
    expect(validatePoll(form)).toBeNull();
    expect(toPollPayload(form).options.map(o => o.id)).toEqual([1, 2]);
  });
});

test('links keep special characters and lose only blanks', () => {
  expect(linkValue('  ')).toBeNull();
  expect(linkValue(' https://shop.example/a b?f=x|y ')).toBe('https://shop.example/a%20b?f=x|y');
});
