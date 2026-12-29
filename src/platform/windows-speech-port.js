import { createHash } from 'node:crypto';
import { createNodePathAdapter } from './node-path-adapter.js';
import { validateSpeechPlan } from '../domain/speech-plan.js';

const windowsPaths = createNodePathAdapter({ platform: 'win32' }).pathApi;
const voiceId = name => createHash('sha256').update(name, 'utf8').digest().readUInt32BE(0) & 0x7fffffff;

// 入力は標準入力の JSON で渡し、プロセス引数に文章を含めない。
export function createWindowsSpeechPort({ spawn, resolveExecutable, platform = process.platform } = {}) {
  if (![spawn, resolveExecutable].every(port => typeof port === 'function')) throw new TypeError('Windows speech ports are required.');
  async function invoke(request, { signal } = {}) {
    if (platform !== 'win32') throw new Error('Windows speech is unavailable.');
    signal?.throwIfAborted();
    const executable = resolveExecutable();
    if (!windowsPaths.isAbsolute(executable ?? '')) throw new TypeError('An absolute speech helper path is required.');
    return new Promise((resolve, reject) => {
      const child = spawn(executable, [], { windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'], signal, timeout: 120000 });
      const chunks = []; let size = 0, failure;
      child.stdout.on('data', chunk => {
        size += chunk.length;
        if (size > 44 * 1024 ** 2) { failure = new RangeError('Windows speech output exceeds limit.'); child.kill(); }
        else chunks.push(chunk);
      });
      child.stderr.resume();
      child.stdin.on('error', error => { failure ??= error; });
      child.once('error', reject);
      child.once('close', code => {
        if (failure) reject(failure);
        else if (code !== 0) reject(new Error('Windows speech failed.'));
        else resolve(Buffer.concat(chunks).toString('utf8'));
      });
      child.stdin.end(JSON.stringify(request));
    });
  }
  async function speakers(options) {
    const voices = JSON.parse(await invoke({ operation: 'voices' }, options));
    if (!Array.isArray(voices) || voices.length > 1000 || voices.some(v => typeof v?.name !== 'string'
        || !v.name || v.name.length > 256 || typeof v.culture !== 'string' || v.culture.length > 32)) {
      throw new Error('Invalid Windows speech voices.');
    }
    const result = voices.map(v => ({ id: voiceId(v.name), name: v.name + ' / ' + v.culture, voice: v.name, culture: v.culture }));
    if (new Set(result.map(v => v.id)).size !== result.length) throw new Error('Windows speech voice IDs conflict.');
    return result;
  }
  return Object.freeze({
    async list(options) { return (await speakers(options)).map(({ id, name, culture }) => ({ id, name, culture })); },
    async synthesize(segment, options) {
      const request = validateSpeechPlan([segment])[0];
      if (request.morph || (request.settings.pitch ?? 0) !== 0 || (request.settings.intonation ?? 1) !== 1
          || (request.settings.volume ?? 1) > 1) throw new RangeError('Unsupported Windows speech settings.');
      const voice = (await speakers(options)).find(v => v.id === request.speaker);
      if (!voice) throw new Error('Windows speech voice is unavailable.');
      const encoded = await invoke({ operation: 'synthesize', voice: voice.voice, text: request.text,
        rate: Math.round(((request.settings.speed ?? 1) - 1) * ((request.settings.speed ?? 1) < 1 ? 20 : 10)),
        volume: Math.round((request.settings.volume ?? 1) * 100) }, options);
      const pcm = Buffer.from(encoded, 'base64');
      if (!pcm.length || pcm.length % 2 || pcm.length > 32 * 1024 ** 2) throw new Error('Invalid Windows speech PCM.');
      const header = Buffer.alloc(44);
      header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8);
      header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
      header.writeUInt32LE(24000, 24); header.writeUInt32LE(48000, 28); header.writeUInt16LE(2, 32);
      header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
      return Buffer.concat([header, pcm]);
    }
  });
}
