import test from 'node:test';
import assert from 'node:assert/strict';
import { readOwnedKoboldCppVersion } from '../support/koboldcpp-measurement-version.js';

test('計測版は所有するループバックだけから検証済みの版文字列を取得する', async () => {
  let url;
  const version = await readOwnedKoboldCppVersion(12345, { fetchImpl: async (value) => {
    url = value; return Response.json({ result: 'KoboldCpp', version: '2026.11.01' });
  } });
  assert.equal(url, 'http://127.0.0.1:12345/api/extra/version');
  assert.equal(version, '2026.11.01');
  assert.equal(await readOwnedKoboldCppVersion(12345, { fetchImpl: async () => Response.json({ result: 'KoboldCpp', version: 'private/path' }) }), '');
  assert.equal(await readOwnedKoboldCppVersion(12345, { fetchImpl: async () => { throw new Error('unavailable'); } }), '');
  await assert.rejects(readOwnedKoboldCppVersion(0), TypeError);
});
