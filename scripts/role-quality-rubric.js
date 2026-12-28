// 役割の構造化結果を合成課題の限定的な基準で照合する。
export function assessCandidateRoleQuality(id, result) {
  if (typeof result?.result !== 'string' || !result.result.trim()
      || typeof result?.role_text !== 'string' || !result.role_text.trim()) return { valid: false, passed: false };
  const text = result.result + '\n' + result.role_text;
  const japanese = /[ぁ-んァ-ン一-龯]/u.test(text);
  const matches = id === 'media_reviewer' ? /512|寸法|サイズ/u.test(text) && /未検証|未確認|不明|確認/u.test(text)
    : id === 'analyst' ? /10/u.test(text) && /20/u.test(text) && /仮説|原因|未確認/u.test(text)
      : id === 'tester' ? /範囲|境界/u.test(text) && /11|0|範囲外/u.test(text) : false;
  return { valid: true, passed: japanese && matches };
}
