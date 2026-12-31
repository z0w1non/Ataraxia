const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);

// 高・低ノイズの組合せは推測せず、利用者が指定した資産を使う。
export function validateWanA14BAssets(value, steps) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['mode', 'highId', 'lowId', 'encoderId', 'vaeId', 'splitStep', 'pairs'].includes(key))
      || !['i2v', 't2v'].includes(value.mode) || ![value.highId, value.lowId, value.encoderId, value.vaeId].every(id)
      || value.highId === value.lowId || !Number.isSafeInteger(value.splitStep) || value.splitStep < 1 || value.splitStep >= steps
      || !Array.isArray(value.pairs) || value.pairs.length > 16
      || value.pairs.some(pair => !pair || Object.keys(pair).some(key => !['highId', 'lowId', 'highStrength', 'lowStrength'].includes(key))
        || ![pair.highId, pair.lowId].every(id) || pair.highId === pair.lowId
        || ![pair.highStrength, pair.lowStrength].every(n => Number.isFinite(n) && Math.abs(n) <= 2))) {
    throw new TypeError('Invalid Wan A14B assets.');
  }
  return structuredClone(value);
}
