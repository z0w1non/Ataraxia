// 管理領域の取得専用。転送先の検証と最終ハッシュ照合は呼出元が行う。
export function createBoundedRangeFetch({ fetchImpl = globalThis.fetch, chunkBytes = 16 * 1024 ** 2, concurrency = 4 } = {}) {
  if (typeof fetchImpl !== 'function' || !Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > 32 * 1024 ** 2
      || !Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new TypeError('Invalid range limits.');
  return async function fetchRanges(url, options) {
    const probe = await fetchImpl(url, options);
    if (![200, 206].includes(probe.status)) return probe;
    const range = probe.headers.get('content-range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/u);
    const start = probe.status === 206 ? Number(range?.[1]) : 0;
    const total = probe.status === 206 ? Number(range?.[3]) : Number(probe.headers.get('content-length'));
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(total) || start < 0 || total <= start
        || (probe.status === 206 && Number(range?.[2]) !== total - 1)) return probe;
    await probe.body?.cancel();
    const controller = new AbortController();
    const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal;
    const pending = new Map();
    let next = start, position = start;
    async function readRange(from, to) {
      const response = await fetchImpl(url, { method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
        headers: { range: 'bytes=' + from + '-' + to }, signal });
      if (response.status !== 206 || response.headers.get('content-range') !== 'bytes ' + from + '-' + to + '/' + total
          || !response.body?.getReader) {
        await response.body?.cancel();
        throw new Error('Invalid range response.');
      }
      const bytes = new Uint8Array(to - from + 1), reader = response.body.getReader();
      let offset = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (offset + value.byteLength > bytes.length) throw new Error('Range exceeds limit.');
          bytes.set(value, offset); offset += value.byteLength;
        }
      } catch (error) { await reader.cancel().catch(() => {}); throw error; }
      finally { reader.releaseLock(); }
      if (offset !== bytes.length) throw new Error('Incomplete range.');
      return bytes;
    }
    function fill() {
      while (pending.size < concurrency && next < total) {
        const from = next, to = Math.min(total - 1, from + chunkBytes - 1);
        next = to + 1;
        pending.set(from, readRange(from, to).then(bytes => ({ bytes }), error => ({ error })));
      }
    }
    const body = new ReadableStream({
      async pull(stream) {
        try {
          signal.throwIfAborted();
          if (position === total) { stream.close(); return; }
          fill();
          const result = await pending.get(position);
          if (result.error) throw result.error;
          pending.delete(position); position += result.bytes.length;
          stream.enqueue(result.bytes);
        } catch (error) { controller.abort(error); stream.error(error); }
      },
      cancel(reason) { controller.abort(reason); }
    });
    return new Response(body, { status: start ? 206 : 200,
      headers: { 'content-length': String(total - start), ...(start ? { 'content-range': 'bytes ' + start + '-' + (total - 1) + '/' + total } : {}) } });
  };
}
