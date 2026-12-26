// The text shown for a failed request: run with `bun test ./tests`.
import { describe, expect, test } from 'bun:test';
import { AxiosError, type AxiosResponse } from 'axios';

import { extractErrorMessage } from '../src/helper/api';

const failed = (data: unknown) => new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined,
  { data, status: 400 } as AxiosResponse);

describe('extractErrorMessage', () => {
  test('takes the message of the answer, or a plain text body', () => {
    expect(extractErrorMessage(failed({ status: 'error', code: 'X', message: 'Titel fehlt' }))).toBe('Titel fehlt');
    expect(extractErrorMessage(failed('Zu groß'))).toBe('Zu groß');
  });
  test('never shows a raw body', () => {
    expect(extractErrorMessage(failed({ status: 'error' }))).toBe('Request failed');
    expect(extractErrorMessage(failed(''))).toBe('Request failed');
    expect(extractErrorMessage(null)).toBe('Unbekannter Fehler');
  });
});
