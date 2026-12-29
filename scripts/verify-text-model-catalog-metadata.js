import { curatedTextModels } from '../src/domain/curated-text-models.js';

// 明示実行時のみ公開 API を照合する。重みファイルへの接続は行わない。
const groups = new Map();
for (const model of curatedTextModels) {
  const key = model.repository + '/revision/' + model.revision;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(model);
}
const pending = [...groups.entries()];
let verified = 0, failures = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (pending.length) {
    const [key, models] = pending.shift();
    try {
      const response = await fetch('https://huggingface.co/api/models/' + key + '?blobs=true', {
        redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const info = await response.json();
      if (info.sha !== models[0].revision || info.private || info.gated) throw new Error('固定版または公開状態が不一致');
      for (const model of models) {
        const file = info.siblings?.find(item => item.rfilename === model.file);
        if (file?.lfs?.sha256 !== model.sha256 || file?.lfs?.size !== model.bytes) {
          failures++; console.error('不一致', model.repository, model.file);
        } else verified++;
      }
    } catch (error) { failures += models.length; console.error('未照合', key, error.message); }
  }
}));
console.log(JSON.stringify({ verified, failures, repositories: groups.size }));
if (failures) process.exitCode = 1;
