import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { inspectSafetensors } from '../../src/platform/safetensors-inspection.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

function fixture(header, data = Buffer.alloc(4)) {
  const json = Buffer.from(JSON.stringify(header)), length = Buffer.alloc(8);
  length.writeBigUInt64LE(BigInt(json.length));
  return Buffer.concat([length, json, data]);
}
test('Safetensors の形状、領域、長さを実ファイルと照合する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'fixture.safetensors');
    const tensor = { dtype: 'F16', shape: [2], data_offsets: [0, 4] };
    await writeFile(file, fixture({ weight: tensor, __metadata__: { format: 'pt' } }));
    assert.equal((await inspectSafetensors(file)).tensors, 1);
    for (const header of [{ weight: { ...tensor, shape: [3] } }, { weight: { ...tensor, data_offsets: [1, 5] } },
      { a: tensor, b: tensor }, { weight: { ...tensor, dtype: 'UNKNOWN' } }, { __metadata__: { x: 3 }, weight: tensor }]) {
      await writeFile(file, fixture(header));
      await assert.rejects(inspectSafetensors(file), { code: 'INVALID_SAFETENSORS' });
    }
    await writeFile(file, Buffer.alloc(9, 255));
    await assert.rejects(inspectSafetensors(file), { code: 'INVALID_SAFETENSORS' });
  } finally { isolated.cleanup(); }
});
