import { curatedTextModels } from '../src/domain/curated-text-models.js';
import path from 'node:path';

// 取得機能の固定指紋と同じモデルだけを評価対象にする。
export function resolveEvaluationCatalogModel(name, catalog = curatedTextModels) {
  if (typeof name !== 'string' || !/^catalog-[0-9a-f]{64}$/u.test(name)) return null;
  const matches = catalog.filter(model => model.sha256 === name.slice(8));
  if (matches.length !== 1) throw new Error('Catalog model identity is missing or ambiguous.');
  const model = matches[0];
  if (typeof model.file !== 'string' || path.basename(model.file) !== model.file
      || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.gguf$/iu.test(model.file) || model.file.includes('..')) {
    throw new Error('Invalid catalog model filename.');
  }
  return [model.file, model.sha256];
}
