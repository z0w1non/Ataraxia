// 参照編集の連鎖では直前と遡れる最初の画像を比較する。
export async function compareImageLineage(candidateId, { readImage, compareImages, validateId }, { signal } = {}) {
  if (![readImage, compareImages, validateId].every(port => typeof port === 'function')) throw new TypeError('Image comparison ports are required.');
  const chain = [];
  let current = validateId(candidateId);
  let followReferences = false;
  for (let depth = 0; depth <= 3; depth++) {
    signal?.throwIfAborted();
    if (chain.some(item => item.id === current)) throw new Error('Invalid image reference chain.');
    const { metadata } = await readImage(current, { signal });
    chain.push({ id: current, hash: metadata?.sha256, parent: metadata?.parentId ?? null });
    if (depth === 0) followReferences = metadata?.edit?.mode === 'reference';
    if (!metadata?.parentId || depth === 3 || (depth > 0 && (!followReferences || metadata.edit?.mode !== 'reference'))) break;
    current = validateId(metadata.parentId);
  }
  if (chain.length < 2) throw new Error('A reference image is required.');
  const verify = async () => {
    for (const item of chain) {
      signal?.throwIfAborted();
      const { metadata } = await readImage(item.id, { signal });
      if (metadata?.sha256 !== item.hash || (metadata?.parentId ?? null) !== item.parent) throw new Error('Image reference chain changed.');
    }
  };
  await verify();
  const immediate = await compareImages(chain[1].id, candidateId, { signal });
  await verify();
  if (chain.length === 2) return immediate;
  const earlier = await compareImages(chain.at(-1).id, candidateId, { signal });
  await verify();
  const outcome = [immediate?.outcome, earlier?.outcome].includes('improve') ? 'improve'
    : immediate?.outcome === 'pass' && earlier?.outcome === 'pass' ? 'pass' : 'indeterminate';
  const evidence = [immediate?.evidence, earlier?.evidence].map(value => typeof value === 'string' ? value.slice(0, 2000) : '未判定');
  return { outcome, evidence: '直前画像との比較 ' + evidence[0] + ' / 遡った参照画像との比較 ' + evidence[1] };
}
