const failure = code => Object.assign(new Error(code), { code });

// 明示された PID とポートの一致だけを証拠にする。PID の一致は実行物の身元証明ではない。
export async function verifyKoboldCppReadonlyAcceptance({ port, pid, inspect, probe, signal } = {}) {
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535 || !Number.isSafeInteger(pid) || pid < 1
      || typeof inspect !== 'function' || (probe !== undefined && typeof probe !== 'function')) {
    throw new TypeError('Invalid read-only acceptance target.');
  }
  const requireMatch = async () => {
    signal?.throwIfAborted();
    const result = await inspect({ port, pid, signal });
    signal?.throwIfAborted();
    if (result !== 'owned') throw failure('BACKEND_LISTENER_' + (result === 'unknown' ? 'UNKNOWN' : 'MISMATCH'));
  };
  await requireMatch();
  if (!probe) return { pidMatchedBefore: true, pidMatchedAfter: null, responseVerified: null };
  // 失敗時は再試行しない。応答を受けた後も同じ PID が待受していることを確認する。
  const ready = await probe({ port, signal });
  signal?.throwIfAborted();
  if (ready !== true) throw failure('BACKEND_NOT_READY');
  await requireMatch();
  return { pidMatchedBefore: true, pidMatchedAfter: true, responseVerified: true };
}
