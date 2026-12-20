export async function collectEvidenceReferencesLazily(evidenceNames, listSources, operations) {
  if (!Array.isArray(evidenceNames) || typeof listSources !== 'function') {
    throw new TypeError('証跡一覧と参照元の列挙が必要です。');
  }
  if (!evidenceNames.length) return new Set();
  return collectEvidenceReferences(await listSources(), evidenceNames, operations);
}

export async function collectEvidenceReferences(sourcePaths, evidenceNames, {
  inspect, read, concurrency = 24,
} = {}) {
  if (!Array.isArray(sourcePaths) || !Array.isArray(evidenceNames) || typeof inspect !== 'function'
      || typeof read !== 'function' || !Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 64) {
    throw new TypeError('Evidence reference scan requires paths, names and bounded file operations.');
  }
  const referenced = new Set();
  if (evidenceNames.length === 0) return referenced;
  for (let offset = 0; offset < sourcePaths.length; offset += concurrency) {
    await Promise.all(sourcePaths.slice(offset, offset + concurrency).map(async (sourcePath) => {
      const info = await inspect(sourcePath);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 8_388_608) return;
      const text = await read(sourcePath);
      for (const name of evidenceNames) if (text.includes(name)) referenced.add(name);
    }));
  }
  return referenced;
}
