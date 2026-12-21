import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

// 別プロセスの writeFile が完了する前の読取りを期限内だけ再試行する。
export async function readCompleteSmokeJson(file, {
  read = (name) => readFile(name, 'utf8'), now = Date.now, wait = delay, timeoutMs = 45000,
} = {}) {
  const deadline = now() + timeoutMs;
  while (now() < deadline) {
    try { return JSON.parse(await read(file)); }
    catch (error) {
      if (error?.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    }
    await wait(100);
  }
  throw new Error('GUIスモーク結果の読取り期限を超えました。');
}
