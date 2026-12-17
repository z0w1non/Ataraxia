import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('ataraxia-discount-regression', async () => {
  const config = JSON.parse(await readFile(path.join(process.cwd(), 'discount-pricing.json'), 'utf8'));
  assert.equal(config.discount_divisor, 100);
  const discounted = (subtotal, percent) => subtotal - subtotal * percent / config.discount_divisor;
  for (const [subtotal, percent, expected] of [[200, 10, 180], [200, 0, 200], [200, 100, 0]]) {
    assert.equal(discounted(subtotal, percent), expected);
  }
});
