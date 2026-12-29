import { parseTextModelSource } from '../domain/text-model-acquisition.js';

export function createHuggingFaceTextModelMetadata({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch port is required.');
  return async (repository, file, { signal } = {}) => {
    const source = parseTextModelSource(repository, file);
    const response = await fetchImpl('https://huggingface.co/api/models/' + source.repository + '?blobs=true', {
      signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(15000)]),
      redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    if (!response.ok || typeof response.body?.getReader !== 'function') throw new Error('モデルの公開情報を取得できません。');
    const reader = response.body.getReader(), chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4 * 1024 ** 2) throw new RangeError('モデルの公開情報が大きすぎます。');
        chunks.push(Buffer.from(value));
      }
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
    const info = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (info.private || info.gated || !/^[a-f0-9]{40}$/u.test(info.sha ?? '')) {
      throw new Error('認証または同意を要するモデル、固定版を確認できないモデルは取得できません。');
    }
    const matches = Array.isArray(info.siblings) ? info.siblings.filter(item => item.rfilename === source.file) : [];
    const entry = matches.length === 1 ? matches[0] : null;
    const bytes = entry?.lfs?.size ?? entry?.size;
    const sha256 = entry?.lfs?.sha256;
    if (!entry || !Number.isSafeInteger(bytes) || bytes < 4 || bytes > 256 * 1024 ** 3) {
      throw new Error('指定した GGUF の容量を確認できません。');
    }
    const base = 'https://huggingface.co/' + source.repository;
    const license = typeof info.cardData?.license === 'string' ? info.cardData.license.slice(0, 160) : '';
    const origin = Array.isArray(info.cardData?.base_model) ? info.cardData.base_model[0] : info.cardData?.base_model;
    return { ...source, revision: info.sha, bytes, sha256: /^[a-f0-9]{64}$/u.test(sha256 ?? '') ? sha256 : null,
      base: typeof origin === 'string' && /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/u.test(origin) && !origin.includes('..') ? origin : null,
      license, pageUrl: base, licenseUrl: base + '/blob/' + info.sha + '/README.md',
      url: base + '/resolve/' + info.sha + '/' + encodeURIComponent(source.file) };
  };
}
