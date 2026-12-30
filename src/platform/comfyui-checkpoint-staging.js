import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';

const owner = 'ataraxia-comfy-checkpoint-v1';
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid checkpoint path.');
  return info;
}
async function directory(file) {
  try { await mkdir(file); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  await regular(file, true);
}
async function digest(file, signal) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(file, { signal })) { hash.update(chunk); bytes += chunk.length; }
  return { sha256: hash.digest('hex'), bytes };
}

// 検証済みのモデルを所有ワークスペースへ複製し、再利用時にも照合する。
export function createComfyCheckpointStaging({ prepareWorkspace } = {}) {
  if (typeof prepareWorkspace !== 'function') throw new TypeError('A workspace preparation port is required.');
  const pending = new Map();
  async function stage({ ref, sha256, bytes, kind = 'checkpoint' }, { signal } = {}) {
    if (typeof ref !== 'string' || !path.isAbsolute(ref) || path.resolve(ref) !== ref
        || !['checkpoint', 'lora', 'controlnet', 'upscale', 'text_encoder', 'diffusion_model', 'vae', 'background_removal', 'face_detector'].includes(kind) || !/^[a-f0-9]{64}$/u.test(sha256) || !Number.isSafeInteger(bytes) || bytes < 1) {
      throw new TypeError('Invalid checkpoint descriptor.');
    }
    signal?.throwIfAborted();
    const root = await prepareWorkspace({ signal });
    await regular(root, true);
    await regular(ref);
    const models = path.join(root, 'models'), checkpoints = path.join(models, { checkpoint: 'checkpoints', lora: 'loras', controlnet: 'controlnet', upscale: 'upscale_models', text_encoder: 'text_encoders', diffusion_model: 'diffusion_models', vae: 'vae', background_removal: 'background_removal', face_detector: 'ataraxia_detectors' }[kind]);
    await directory(models); await directory(checkpoints);
    const checkpoint = sha256 + '.safetensors';
    const target = path.join(checkpoints, checkpoint), marker = target + '.ataraxia-owner.json';
    const record = { owner, checkpoint, sha256, bytes };
    try {
      await regular(target);
      await regular(marker);
      const saved = JSON.parse(await readFile(marker, 'utf8'));
      if (Object.keys(record).some(key => saved[key] !== record[key])) throw new Error('Unowned checkpoint.');
      const actual = await digest(target, signal);
      if (actual.sha256 !== sha256 || actual.bytes !== bytes) throw new Error('Checkpoint integrity failed.');
      return checkpoint;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // 片方だけ存在する場合は上書きしない。
      for (const file of [target, marker]) {
        try { await lstat(file); } catch (missing) { if (missing.code === 'ENOENT') continue; throw missing; }
        throw new Error('Incomplete or unowned checkpoint.');
      }
    }
    let created = false, marked = false, count = 0;
    const hash = createHash('sha256');
    const verify = new Transform({ transform(chunk, _encoding, callback) {
      count += chunk.length;
      if (count > bytes) { callback(new Error('Checkpoint exceeds expected size.')); return; }
      hash.update(chunk); callback(null, chunk);
    } });
    try {
      const output = createWriteStream(target, { flags: 'wx', mode: 0o600 });
      output.once('open', () => { created = true; });
      await pipeline(createReadStream(ref), verify, output, { signal });
      if (count !== bytes || hash.digest('hex') !== sha256) throw new Error('Checkpoint integrity failed.');
      await writeFile(marker, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
      marked = true;
      return checkpoint;
    } catch (error) {
      if (marked) await unlink(marker);
      if (created) await unlink(target);
      throw error;
    }
  }
  return function stageSerially(descriptor, options) {
    const key = String(descriptor?.kind ?? 'checkpoint') + ':' + String(descriptor?.sha256);
    const previous = pending.get(key) ?? Promise.resolve();
    const result = previous.catch(() => {}).then(() => stage(descriptor, options));
    pending.set(key, result);
    void result.finally(() => { if (pending.get(key) === result) pending.delete(key); }).catch(() => {});
    return result;
  };
}
