// Unit tests for the "@name" suggestions: run with `bun test ./tests`.
import { describe, expect, test } from 'bun:test';

import { fitsMention, mentionQuery } from '../src/helper/mention';

describe('mentionQuery', () => {
  test('finds the name being typed, also with spaces', () => {
    expect(mentionQuery('@')).toBe('');
    expect(mentionQuery('Hallo @Max')).toBe('Max');
    expect(mentionQuery('Hallo @Max M')).toBe('Max M');
    expect(mentionQuery('Hallo @Max\u00a0Mu')).toBe('Max\u00a0Mu');
    expect(mentionQuery('(@toast.brot')).toBe('toast.brot');
  });
  test('stops after a finished name, in addresses and in long sentences', () => {
    expect(mentionQuery('Hallo @Max ')).toBeNull();
    expect(mentionQuery('mail@example')).toBeNull();
    expect(mentionQuery('@Max, kommst')).toBeNull();
    expect(mentionQuery('@Max hast du heute noch Zeit')).toBeNull();
  });
});

test('suggestions that no longer fit the text are dropped', () => {
  expect(fitsMention('Max Mustermann', 'max m')).toBe(true);
  expect(fitsMention('Max Mustermann', 'Max\u00a0Must')).toBe(true);
  expect(fitsMention('Max Mustermann', 'Max Morgen')).toBe(false);
});
