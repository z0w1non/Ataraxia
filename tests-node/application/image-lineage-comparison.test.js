import test from 'node:test';
import assert from 'node:assert/strict';
import { compareImageLineage } from '../../src/application/image-lineage-comparison.js';

function fixture() {
  const records = new Map(['a', 'b', 'c', 'd', 'e'].map((id, index, ids) => [id, {
    sha256: String(index), parentId: ids[index - 1] ?? null, ...(index ? { edit: { mode: 'reference' } } : {})
  }]));
  const calls = [];
  const ports = {
    validateId: id => { if (!records.has(id)) throw Error('invalid'); return id; },
    readImage: async id => { if (!records.has(id)) throw Error('revoked'); return { metadata: { ...records.get(id) } }; },
    compareImages: async (reference, candidate) => {
      calls.push([reference, candidate]); return { outcome: reference === 'a' ? 'improve' : 'pass', evidence: reference };
    }
  };
  return { records, calls, ports };
}

test('連続参照編集は直前と最大3段遡った画像を比較する', async () => {
  const { calls, ports } = fixture();
  const result = await compareImageLineage('d', ports);
  assert.deepEqual(calls, [['c', 'd'], ['a', 'd']]);
  assert.equal(result.outcome, 'improve');
  calls.length = 0;
  await compareImageLineage('e', ports);
  assert.deepEqual(calls, [['d', 'e'], ['b', 'e']]);
});

test('単独の派生画像は直前のみを比較し、参照取消と循環を拒否する', async () => {
  const { records, calls, ports } = fixture();
  records.get('d').edit = { mode: 'region' };
  await compareImageLineage('d', ports);
  assert.deepEqual(calls, [['c', 'd']]);
  calls.length = 0;
  records.get('d').edit = { mode: 'reference' };
  records.get('c').parentId = 'd';
  await assert.rejects(compareImageLineage('d', ports), /chain/u);
  assert.equal(calls.length, 0);
  records.get('c').parentId = 'b';
  ports.compareImages = async () => { records.delete('a'); return { outcome: 'pass', evidence: 'x' }; };
  await assert.rejects(compareImageLineage('d', ports), /revoked/u);
});

test('比較中の変更と取消を検出し後続の比較を行わない', async () => {
  const { records, calls, ports } = fixture();
  ports.compareImages = async (reference, candidate) => {
    calls.push([reference, candidate]); records.get('b').sha256 = 'changed'; return { outcome: 'pass', evidence: 'x' };
  };
  await assert.rejects(compareImageLineage('d', ports), /changed/u);
  assert.equal(calls.length, 1);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(compareImageLineage('d', ports, { signal: controller.signal }));
});
