import { randomUUID } from 'node:crypto';

// 進捗は専用 client_id と prompt_id の両方で生成要求に結び付ける。
export async function openComfyProgressSocket(port, { signal, WebSocketImpl = globalThis.WebSocket, timeoutMs = 2000 } = {}) {
  if (typeof WebSocketImpl !== 'function') return null;
  const clientId = randomUUID();
  let socket;
  try { socket = new WebSocketImpl('ws://127.0.0.1:' + port + '/ws?clientId=' + clientId); }
  catch { return null; }
  const values = new Map();
  socket.addEventListener('message', event => {
    if (typeof event.data !== 'string' || event.data.length > 65536) return;
    try {
      const message = JSON.parse(event.data), data = message.data;
      if (message.type !== 'progress' || typeof data?.prompt_id !== 'string'
          || !Number.isSafeInteger(data.value) || !Number.isSafeInteger(data.max)
          || data.max <= 0 || data.value < 0 || data.value > data.max) return;
      if (values.size >= 8 && !values.has(data.prompt_id)) return;
      values.set(data.prompt_id, Math.min(99, Math.floor(data.value * 100 / data.max)));
    } catch { /* 進捗以外の通知は使用しない。 */ }
  });
  const opened = await new Promise(resolve => {
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); resolve(value);
    };
    const abort = () => finish(false);
    const timer = setTimeout(() => finish(false), timeoutMs);
    socket.addEventListener('open', () => finish(true), { once: true });
    socket.addEventListener('error', () => finish(false), { once: true });
    socket.addEventListener('close', () => finish(false), { once: true });
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
  if (!opened) { try { socket.close(); } catch {} signal?.throwIfAborted(); return null; }
  return { clientId, get: id => values.get(id), close() { try { socket.close(); } catch {} values.clear(); } };
}
