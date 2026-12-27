import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { inspectImageWorkflow } from '../domain/image-workflow-catalog.js';

// 利用者が選択した API 形式だけを読み、検査後も実行や登録は行わない。
export async function readImageWorkflowFile(file) {
  if (typeof file !== 'string' || extname(file).toLowerCase() !== '.json') throw new TypeError('JSON file required.');
  const handle = await open(file, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 2 || stat.size > 64000) throw new TypeError('Invalid workflow file size.');
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (offset !== stat.size || after.size !== stat.size || after.mtimeMs !== stat.mtimeMs) throw new Error('Workflow file changed.');
    const graph = JSON.parse(buffer.subarray(0, offset).toString('utf8'));
    const { mode } = inspectImageWorkflow(graph);
    return { graph, mode };
  } finally { await handle.close(); }
}
