import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

function subscribeToSmokeFile(file, notify) {
  let watcher;
  try {
    const name = path.basename(file);
    watcher = watch(path.dirname(file), (_event, changed) => {
      if (changed == null || String(changed).toLowerCase() === name.toLowerCase()) notify();
    });
    // 通知が使えない環境では期限内の低頻度再読取を続ける。
    watcher.on('error', () => { watcher.close(); notify(); });
  } catch { /* ディレクトリ通知を利用できない場合も再読取は可能。 */ }
  return () => watcher?.close();
}

// 別プロセスの書込みを通知で待ち、通知欠落時も期限内だけ再読取する。
export async function readCompleteSmokeJson(file, {
  read = (name) => readFile(name, 'utf8'), now = Date.now, wait,
  subscribe = subscribeToSmokeFile, timeoutMs = 45000,
} = {}) {
  const deadline = now() + timeoutMs;
  let revision = 0;
  let wake;
  let timer;
  const close = subscribe(file, () => { revision++; wake?.(); });
  try {
    while (now() < deadline) {
      const observed = revision;
      try { return JSON.parse(await read(file)); }
      catch (error) {
        if (error?.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
      }
      const remaining = deadline - now();
      if (remaining <= 0) break;
      if (revision !== observed) continue;
      if (wait) await wait(Math.min(1000, remaining));
      else await new Promise((resolve) => {
        wake = resolve;
        timer = setTimeout(resolve, Math.min(1000, remaining));
      });
      clearTimeout(timer);
      wake = undefined;
    }
    throw new Error('GUIスモーク結果の読取り期限を超えました。');
  } finally {
    clearTimeout(timer);
    close();
  }
}
