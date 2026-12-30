import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { inspectSafetensors } from '../../src/platform/safetensors-inspection.js';
import { inspectModelStructure, annotateModelInventory } from '../../src/platform/model-structure-inspection.js';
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
    await assert.rejects(inspectSafetensors(file, { kind: 'lora' }), { code: 'INVALID_SAFETENSORS' });
    await writeFile(file, fixture({ 'layer.lora_down.weight': { ...tensor, data_offsets: [0, 4] },
      'layer.lora_up.weight': { ...tensor, data_offsets: [4, 8] } }, Buffer.alloc(8)));
    assert.equal((await inspectSafetensors(file, { kind: 'lora' })).tensors, 2);
    await assert.rejects(inspectSafetensors(file, { kind: 'controlnet' }), { code: 'INVALID_SAFETENSORS' });
    await writeFile(file, fixture({ 'control_model.input_hint_block.0.weight': { ...tensor, data_offsets: [0, 4] },
      'control_model.zero_convs.0.weight': { ...tensor, data_offsets: [4, 8] } }, Buffer.alloc(8)));
    assert.equal((await inspectSafetensors(file, { kind: 'controlnet' })).tensors, 2);
    await assert.rejects(inspectSafetensors(file, { kind: 'upscale' }), { code: 'INVALID_SAFETENSORS' });
    const conv = { dtype: 'F16', shape: [1, 3, 1, 1], data_offsets: [0, 6] };
    await writeFile(file, fixture({ 'conv1.weight': conv, 'conv2.weight': { ...conv, data_offsets: [6, 12] },
      'conv3.weight': { ...conv, data_offsets: [12, 18] } }, Buffer.alloc(18)));
    assert.equal((await inspectSafetensors(file, { kind: 'upscale' })).tensors, 3);
    for (const header of [{ weight: { ...tensor, shape: [3] } }, { weight: { ...tensor, data_offsets: [1, 5] } },
      { a: tensor, b: tensor }, { weight: { ...tensor, dtype: 'UNKNOWN' } }, { __metadata__: { x: 3 }, weight: tensor }]) {
      await writeFile(file, fixture(header));
      await assert.rejects(inspectSafetensors(file), { code: 'INVALID_SAFETENSORS' });
    }
    await writeFile(file, Buffer.alloc(9, 255));
    await assert.rejects(inspectSafetensors(file), { code: 'INVALID_SAFETENSORS' });
  } finally { isolated.cleanup(); }
});


test('静的解析は形式とヘッダーを確認し破損・変更時は候補を返さない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'unrelated.safetensors');
    const tensor = { dtype: 'F16', shape: [2], data_offsets: [0, 4] };
    await writeFile(file, fixture({ 'x.lora_A.weight': tensor, 'x.lora_B.weight': { ...tensor, data_offsets: [4, 8] } }, Buffer.alloc(8)));
    assert.equal((await inspectModelStructure(file)).candidates[0]?.kind, 'lora');
    assert.equal((await annotateModelInventory([{ path: file }]))[0].analysis.candidates[0]?.kind, 'lora');
    await writeFile(file, fixture({ weight: tensor }));
    assert.deepEqual((await annotateModelInventory([{ path: file }]))[0].analysis.candidates, []);
    await writeFile(file, Buffer.alloc(9, 255));
    assert.deepEqual((await inspectModelStructure(file)).candidates, []);
    const gguf = path.join(isolated.root, 'model.gguf');
    const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
    const u64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
    const str = s => Buffer.concat([u64(Buffer.byteLength(s)), Buffer.from(s)]);
    const descriptor = name => Buffer.concat([str(name), u32(1), u64(1), u32(0), u64(0)]);
    await writeFile(gguf, Buffer.concat([Buffer.from('GGUF'), u32(3), u64(2), u64(1),
      str('general.architecture'), u32(8), str('llama'),
      descriptor('token_embd.weight'), descriptor('blk.0.attn_q.weight')]));
    assert.equal((await inspectModelStructure(gguf)).candidates[0]?.kind, 'main');
    await writeFile(gguf, Buffer.from('GGUF'));
    assert.deepEqual((await inspectModelStructure(gguf)).candidates, []);
  } finally { isolated.cleanup(); }
});
