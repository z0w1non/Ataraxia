// 合成画像を各組の参照元にする。実行回数は承認された3件または12件に限定する。
export function createSdxlEditEvaluationCases(limit) {
  if (![3, 12].includes(limit)) throw new TypeError('Unsupported image evaluation budget.');
  const prompts = [
    'A small blue ceramic teapot on a wooden table, soft studio light',
    'A watercolor mountain lake with pine trees and a clear sky',
    'A simple red geometric sculpture in a bright gallery'
  ];
  const cases = [];
  for (let round = 0; round < Math.ceil(limit / 4); round++) {
    const scenario = round === 1 ? 0 : round === 2 ? 1 : 0;
    const memoryMode = round === 1 ? 'low_memory' : 'automatic';
    const source = 'text-' + round, base = { modelId: 'sdxl-base-1', prompt: prompts[scenario], negative: '',
      width: 768, height: 768, steps: 20, cfg: 6, seed: 401 + scenario };
    cases.push({ id: source, memoryMode, request: { ...base } });
    cases.push({ id: 'reference-' + round, memoryMode, source, request: { ...base, edit: { mode: 'reference', denoise: 0.5 } } });
    cases.push({ id: 'region-' + round, memoryMode, source, request: { ...base,
      edit: { mode: 'region', denoise: 0.7, region: { x: 256, y: 256, width: 256, height: 256 } } } });
    cases.push({ id: 'outpaint-' + round, memoryMode, source, request: { ...base, width: 832,
      edit: { mode: 'outpaint', denoise: 1, padding: { left: 0, top: 0, right: 64, bottom: 0 } } } });
  }
  return cases.slice(0, limit);
}
