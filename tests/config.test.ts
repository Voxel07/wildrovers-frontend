import { describe, expect, test } from 'bun:test';

import { readConfig } from '../src/helper/config';

describe('readConfig', () => {
  test('keeps real values', () => {
    expect(readConfig({ apiUrl: 'https://api.example.com', openobserveEnabled: 'false' }))
      .toEqual({ apiUrl: 'https://api.example.com', openobserveEnabled: 'false' });
  });

  test('drops empty values and ones that were never filled in', () => {
    expect(readConfig({
      apiUrl: '%VITE_API_URL%',
      openobserveSite: 'PLACEHOLDER_VITE_OPENOBSERVE_SITE',
      immichProxyUrl: '',
      oidcAuthority: undefined,
    })).toEqual({});
  });
});
