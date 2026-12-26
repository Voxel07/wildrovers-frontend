// Target size of uploaded pictures: run with `bun test ./tests`.
import { describe, expect, test } from 'bun:test';

import { fitWithin } from '../src/helper/image';

describe('fitWithin', () => {
  test('shrinks the long edge and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 400)).toEqual({ width: 400, height: 300 });
    expect(fitWithin(3000, 4000, 1200)).toEqual({ width: 900, height: 1200 });
  });
  test('does not enlarge, and never gets an edge of zero', () => {
    expect(fitWithin(200, 100, 400)).toEqual({ width: 200, height: 100 });
    expect(fitWithin(5000, 2, 400)).toEqual({ width: 400, height: 1 });
  });
});
