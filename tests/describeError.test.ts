// The text shown when a request fails.
import { describe, expect, test } from 'bun:test';
import { AxiosError, type AxiosResponse } from 'axios';

import { describeError } from '../src/helper/api';

describe('describeError', () => {
  test('an answer of the server is shown with its status', () => {
    const response = { status: 409, data: { message: 'Schon vorhanden' } } as AxiosResponse;
    expect(describeError(new AxiosError('failed', 'ERR_BAD_REQUEST', undefined, undefined, response))).toBe('409: Schon vorhanden');
  });
  test('a request without any answer makes up no status', () => {
    expect(describeError(new AxiosError('Network Error', 'ERR_NETWORK'))).toStartWith('Keine Verbindung zum Server');
  });
});
