import { pathToFileURL } from 'node:url';
import { curatedTextModels } from '../src/domain/curated-text-models.js';

// 計画の系列名とカタログの系列名を対応させる。
const families = ['Mistral', 'Llama', 'Qwen', 'Gemma', 'DeepSeek', 'GLM', 'Phi', 'Command-R', 'Falcon',
  'Granite', 'OLMo', 'Yi', 'InternLM', 'EXAONE', 'Aya', 'gpt-oss', 'Nemotron', 'Codestral', 'Devstral',
  'DeepSeek-Coder', 'StarCoder', 'CodeGemma', 'Qwen-Coder', 'Code-Llama', 'Granite-Code',
  'ELYZA', 'Swallow', 'rinna', 'KARAKURI', 'Dolphin', 'Airoboros'];

// 公式モデルの第三者量子化は公式モデルとして照合し、配布者はカタログに別記する。
const unresolved = {
  GLM: '公式モデルの量子化は第三者配布を確認。公式配布の単一 GGUF は未照合。',
  'CodeGemma': '無検閲系の検索結果は派生元と利用条件を確認できず、固定候補に採用していない。',
  'Granite-Code': 'コード系列の無検閲系 GGUF は公開固定版を確認できていない。',
  rinna: 'rinna の対象モデルに由来する無検閲系 GGUF は公開固定版を確認できていない。',
  KARAKURI: 'KARAKURI の対象モデルに由来する無検閲系 GGUF は公開固定版を確認できていない。',
  'Airoboros': '原著者モデルの量子化を収録。追加の無検閲系派生は公開固定版を確認できていない。',
};

function missingReasons(family, official, derivative) {
  return [
    ...(!official.length ? ['公式モデル由来の公開固定版を未照合。' + (unresolved[family] ?? '')] : []),
    ...(!derivative.length ? [unresolved[family] ?? '当該系列由来の無検閲系 GGUF の公開固定版を未照合。'] : []),
  ];
}

function quantizationCoverage(models) {
  return {
    light: [...new Set(models.filter(model => /^Q[23]_/iu.test(model.quantization)).map(model => model.repository))],
    high: [...new Set(models.filter(model => /^Q[68]_/iu.test(model.quantization)).map(model => model.repository))],
  };
}

export function auditTextModelCatalog(models = curatedTextModels) {
  const rows = families.map(family => {
    const matches = models.filter(model => model.family.toLowerCase() === family.toLowerCase());
    const official = [...new Set(matches.filter(model => model.officialUpstream).map(model => model.repository))];
    const derivative = [...new Set(matches.filter(model => model.distribution === 'derivative').map(model => model.repository))];
    return { family, official, derivative, missing: missingReasons(family, official, derivative),
      quantizations: quantizationCoverage(matches) };
  });
  const matches = (family, pattern) => models.filter(model => model.family.toLowerCase() === family
    && pattern.test(model.label + ' ' + model.repository));
  for (const [family, rowsFound] of [
    ['DeepSeek R1', matches('deepseek', /r1/iu)], ['Qwen 推論系', matches('qwen', /qwen3/iu)],
  ]) {
    const official = [...new Set(rowsFound.filter(model => model.officialUpstream).map(model => model.repository))];
    const derivative = [...new Set(rowsFound.filter(model => model.distribution === 'derivative').map(model => model.repository))];
    rows.push({ family, official, derivative, missing: missingReasons(family, official, derivative),
      quantizations: quantizationCoverage(rowsFound) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const row of auditTextModelCatalog()) {
    process.stdout.write([row.family, row.official.join(', ') || '未照合', row.derivative.join(', ') || '未照合',
      '軽量 ' + (row.quantizations.light.length ? '収録' : '固定版未収録'),
      '高品質 ' + (row.quantizations.high.length ? '収録' : '固定版未収録'), row.missing.join(' / ')].join('\t') + '\n');
  }
}
