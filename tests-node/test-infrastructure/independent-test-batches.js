// 通常のテスト失敗を集約し、終了を確認できない実行では後続を開始しない。
export async function runIndependentTestBatches(batches, runBatch, unconfirmedCode = 125) {
  if (!Array.isArray(batches) || typeof runBatch !== 'function') throw new TypeError('Invalid test batches.');
  let result = { code: 0, signal: null, timedOut: false };
  let failedCode = 0;
  for (const batch of batches) {
    result = await runBatch(batch);
    if (result.timedOut || result.signal || result.code === unconfirmedCode || !Number.isInteger(result.code)) return result;
    if (result.code !== 0) failedCode ||= result.code;
  }
  return { ...result, code: failedCode || result.code };
}
