function endpoint(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/'
      || !url.hostname.includes('.') || /^(?:localhost|\d+\.|\[)/iu.test(url.hostname)) throw new TypeError('An approved HTTPS origin is required.');
  return url.origin;
}

export function validateRemoteMediaJournalState(state, id = state?.id) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(id ?? '')
      || !state || state.id !== id || endpoint(state.origin) !== state.origin || !Number.isSafeInteger(state.maxCostMinor)
      || state.maxCostMinor < 0 || !/^[A-Z]{3}$/u.test(state.currency ?? '') || !/^[a-f0-9]{64}$/u.test(state.fingerprint ?? '')) {
    throw new Error('Unknown remote media request.');
  }
  return state;
}

// 外部送信は明示された接続先・内容・費用の許可後に限る。切断時は同じ識別子を照合する。
export function createRemoteMediaExecution({ authorize, transport, journal, createId, fingerprintText } = {}) {
  if (![authorize, transport?.submit, transport?.lookup, transport?.cancel, journal?.save, journal?.read, createId, fingerprintText]
    .every(fn => typeof fn === 'function')) {
    throw new TypeError('Remote media ports are required.');
  }
  const owned = new WeakMap();
  async function start({ origin, payload, maxCostMinor, currency } = {}, { signal } = {}) {
    origin = endpoint(origin);
    if (!Number.isSafeInteger(maxCostMinor) || maxCostMinor < 0 || !/^[A-Z]{3}$/u.test(currency ?? '')
        || !payload || typeof payload !== 'object' || Array.isArray(payload)) throw new TypeError('Invalid remote media request.');
    const data = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(data).length;
    if (bytes > 1024 ** 2) throw new RangeError('Remote media request exceeds limit.');
    const fingerprint = await fingerprintText(data);
    if (!/^[a-f0-9]{64}$/u.test(fingerprint ?? '')) throw new Error('Invalid remote request fingerprint.');
    const id = createId();
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(id)) throw new TypeError('Invalid remote request ID.');
    signal?.throwIfAborted();
    if (await authorize({ origin, payload: JSON.parse(data), fingerprint, bytes, maxCostMinor, currency }, { signal }) !== true) {
      throw new Error('Remote media transmission was not authorized.');
    }
    signal?.throwIfAborted();
    const handle = Object.freeze({ id, origin });
    owned.set(handle, { id, origin, maxCostMinor, currency, fingerprint });
    const state = owned.get(handle);
    // 送信前に照合識別子を永続化する。保存できない場合は送信しない。
    await journal.save(state);
    signal?.throwIfAborted();
    try {
      const receipt = await transport.submit({ origin, id, payload: JSON.parse(data), maxCostMinor, currency }, { signal });
      checkReceipt(receipt, state);
      return { handle, receipt };
    } catch (error) {
      // 応答喪失時も再送せず、呼出元へ照合可能な所有ハンドルを返す。
      return { handle, receipt: null, uncertain: true };
    }
  }
  function checkReceipt(receipt, state) {
    if (!receipt || receipt.id !== state.id || receipt.currency !== state.currency
        || !Number.isSafeInteger(receipt.costMinor) || receipt.costMinor < 0 || receipt.costMinor > state.maxCostMinor
        || !['queued', 'running', 'completed', 'cancelled', 'failed'].includes(receipt.status)) {
      throw new Error('Invalid remote media receipt.');
    }
  }
  function stateFor(handle) {
    const state = owned.get(handle);
    if (!state) throw new Error('Unknown remote media request.');
    return state;
  }
  return Object.freeze({ start, async resume(id) {
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(id ?? '')) throw new TypeError('Invalid remote request ID.');
    const state = validateRemoteMediaJournalState(await journal.read(id), id);
    const handle = Object.freeze({ id, origin: state.origin }); owned.set(handle, state); return handle;
  }, async reconcile(handle, { signal } = {}) {
    const state = stateFor(handle); signal?.throwIfAborted();
    const receipt = await transport.lookup({ origin: state.origin, id: state.id }, { signal });
    if (receipt !== null) checkReceipt(receipt, state);
    return receipt;
  }, async cancel(handle, { signal } = {}) {
    const state = stateFor(handle); signal?.throwIfAborted();
    const receipt = await transport.cancel({ origin: state.origin, id: state.id }, { signal });
    checkReceipt(receipt, state);
    return receipt;
  }, async receive(handle, { signal } = {}) {
    const state = stateFor(handle);
    if (typeof transport.download !== 'function') throw new Error('Remote media download is unavailable.');
    if (await authorize({ origin: state.origin, id: state.id, operation: 'lookup' }, { signal }) !== true) return null;
    signal?.throwIfAborted();
    const receipt = await transport.lookup({ origin: state.origin, id: state.id }, { signal });
    checkReceipt(receipt, state);
    const artifact = receipt.artifact;
    if (receipt.status !== 'completed' || !artifact || !['image', 'audio', 'video'].includes(artifact.kind)
        || !/^[a-f0-9]{64}$/u.test(artifact.sha256 ?? '') || !Number.isSafeInteger(artifact.bytes)
        || artifact.bytes < 12 || artifact.bytes > 64 * 1024 ** 2) throw new Error('Invalid remote media artifact.');
    const checked = { kind: artifact.kind, sha256: artifact.sha256, bytes: artifact.bytes };
    if (await authorize({ origin: state.origin, id: state.id, operation: 'download', artifact: checked }, { signal }) !== true) return null;
    signal?.throwIfAborted();
    const bytes = await transport.download({ origin: state.origin, id: state.id }, { signal });
    if (!(bytes instanceof Uint8Array) || bytes.length !== artifact.bytes) throw new Error('Remote media size mismatch.');
    return { artifact: checked, bytes };
  } });
}
