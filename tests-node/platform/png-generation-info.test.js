import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { readPngGenerationInfo, writePngGenerationInfo } from '../../src/platform/png-generation-info.js';
import { validateGeneratedPng } from '../../src/platform/validate-generated-png.js';
import { parsePngParameters } from '../../src/domain/png-parameters.js';
import { createConversationImageReference } from '../../src/platform/electron-image-reference.js';
import { createWorkspaceMediaFilePort } from '../../src/platform/workspace-media-file-port.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

function chunk(type, body) {
  const tag = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4);
  size.writeUInt32BE(body.length); crc.writeUInt32BE(crc32(Buffer.concat([tag, body])));
  return Buffer.concat([size, tag, body, crc]);
}
function image(extra = []) {
  const header = Buffer.alloc(13); header.writeUInt32BE(64); header.writeUInt32BE(64, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), ...extra,
    chunk('IDAT', deflateSync(Buffer.alloc(193 * 64))), chunk('IEND', Buffer.alloc(0))]);
}
const info = { version: 1, application: 'Ataraxia', prompt: '日本語の風景', negative: 'ぼけ', width: 64, height: 64,
  modelId: 'sample', modelSha256: 'a'.repeat(64), seed: 123, steps: 20, cfg: 6,
  sampling: { sampler: 'euler', scheduler: 'normal' } };

test('PNG生成情報は日本語を保持し、画像を変更せず重複テキストを置換する', () => {
  const original = image([chunk('tEXt', Buffer.from('prompt\0private'))]);
  const result = writePngGenerationInfo(original, info);
  assert.deepEqual(validateGeneratedPng(result), validateGeneratedPng(original));
  const decoded = readPngGenerationInfo(result);
  assert.deepEqual(decoded.structured, info);
  assert.match(decoded.parameters, /日本語の風景/u);
  assert.deepEqual(readPngGenerationInfo(writePngGenerationInfo(result, info)), decoded);
  assert.ok(!result.includes(Buffer.from('private')));
  assert.equal(readPngGenerationInfo(Buffer.from('invalid')), null);
  const damaged = Buffer.from(result); damaged[20] ^= 1;
  assert.equal(readPngGenerationInfo(damaged), null);
});

test('外部PNGの圧縮テキストと基本設定を読み、範囲外の値を拒否する', () => {
  const parameters = 'landscape\nNegative prompt: blur\nSteps: 20, Sampler: Euler, Schedule type: Normal, CFG scale: 6, Seed: 123, Size: 64x64, Model hash: aaaaaaaa';
  const encoded = Buffer.concat([Buffer.from('parameters\0\0'), deflateSync(Buffer.from(parameters))]);
  const result = readPngGenerationInfo(image([chunk('zTXt', encoded)]));
  assert.equal(result.parameters, parameters);
  assert.deepEqual(result.basic, { prompt: 'landscape', negative: 'blur', width: 64, height: 64, steps: 20, cfg: 6,
    seed: 123, sampling: { sampler: 'euler', scheduler: 'normal' }, modelSha256: 'aaaaaaaa' });
  assert.equal(parsePngParameters(parameters.replace('20,', '999,') ), null);
});

test('依頼画像の参照コピーは元画像を保持し、必要な余白だけを付ける', () => {
  const original = image();
  let bitmap, size;
  const native = {
    createFromBuffer: () => ({ isEmpty: () => false, getSize: () => ({ width: 61, height: 63 }),
      toBitmap: () => Buffer.alloc(61 * 63 * 4, 127) }),
    createFromBitmap: (pixels, dimensions) => { bitmap = pixels; size = dimensions; return { toPNG: () => image() }; },
  };
  const convert = createConversationImageReference(native);
  assert.equal(convert(original), original);
  assert.deepEqual(convert(Buffer.from([0xff, 0xd8, 0xff])), image());
  assert.deepEqual(size, { width: 64, height: 64, scaleFactor: 1 });
  assert.equal(bitmap[0], 0);
  assert.equal(bitmap[4], 127);
  assert.equal(bitmap[63 * 4], 0);
});

test('依頼添付のPNG情報を信頼できないメタデータとして読み取る', async () => {
  const bytes = writePngGenerationInfo(image(), info);
  const paths = createNodePathAdapter({ platform: 'linux' });
  const port = createWorkspaceMediaFilePort({ paths, showOpenDialog: async () => null, fileSystem: {
    realpath: async value => value, lstat: async () => ({ isFile: () => true, isDirectory: () => true, isSymbolicLink: () => false }),
    readFile: async () => bytes,
  } });
  const [attachment] = await port.readSelected({ workspaceRoot: '/synthetic', paths: ['sample.png'], maxFileBytes: 100000, maxTotalBytes: 100000 });
  assert.match(attachment.untrusted_png_parameters, /日本語の風景/u);
  assert.equal(attachment.data_base64, bytes.toString('base64'));
});
