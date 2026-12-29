const GiB = 1024 ** 3;
const repoPart = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/u;
const filePart = /^[A-Za-z0-9][A-Za-z0-9._-]{0,239}\.gguf$/iu;

export function parseTextModelSource(repository, file) {
  if (typeof repository !== 'string' || typeof file !== 'string') throw new TypeError('Invalid model source.');
  let repo = repository.trim();
  if (repo.startsWith('https://')) {
    const url = new URL(repo);
    if (url.hostname !== 'huggingface.co' || url.port || url.username || url.password || url.search || url.hash) {
      throw new TypeError('Invalid model repository URL.');
    }
    repo = url.pathname.replace(/^\/|\/$/gu, '');
  }
  const parts = repo.split('/');
  if (parts.length !== 2 || parts.some(part => !repoPart.test(part) || part.includes('..'))
      || !filePart.test(file.trim()) || file.includes('..') || /-\d{5}-of-\d{5}\.gguf$/iu.test(file.trim())) throw new TypeError('Invalid model source.');
  return { repository: parts.join('/'), file: file.trim() };
}

// 重みとKVキャッシュの概算に実行時余裕を加え、実測容量を超える候補を除く。
export function recommendTextModels(models, { purpose = 'general', freeVram, freeRam, context = 4096,
  runtimeReserve = GiB, gpuFamily = 'unknown' } = {}) {
  if (!Array.isArray(models) || !['general', 'work', 'roleplay'].includes(purpose)
      || !Number.isSafeInteger(context) || context < 512 || context > 1048576
      || !Number.isSafeInteger(runtimeReserve) || runtimeReserve < 0
      || [freeVram, freeRam].some(n => n !== null && n !== undefined && (!Number.isSafeInteger(n) || n < 0))) {
    throw new TypeError('Invalid model recommendation conditions.');
  }
  const results = [];
  for (const model of models) {
    if (!model || !Array.isArray(model.purposes) || !model.purposes.includes(purpose)
        || !Number.isSafeInteger(model.bytes) || model.bytes < 1
        || !Number.isSafeInteger(model.kvBytesPerToken) || model.kvBytesPerToken < 1) continue;
    const kvBytes = model.kvBytesPerToken * context;
    const required = model.bytes + kvBytes + runtimeReserve;
    if (!Number.isSafeInteger(required)) continue;
    const capacityKnown = Number.isSafeInteger(freeVram);
    const fitsGpu = capacityKnown && required <= freeVram;
    const fitsRam = Number.isSafeInteger(freeRam) && required <= freeRam;
    results.push({ model, kvBytes, required, status: fitsGpu ? 'gpu' : fitsRam ? 'cpu_or_partial' :
      capacityKnown && Number.isSafeInteger(freeRam) ? 'insufficient' : 'unknown', gpuFamily });
  }
  const rank = { gpu: 0, cpu_or_partial: 1, unknown: 2, insufficient: 3 };
  return results.sort((a, b) => rank[a.status] - rank[b.status] || b.model.bytes - a.model.bytes);
}
