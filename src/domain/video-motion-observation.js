// 縮小輝度画像の差は変化の観測値であり、動作の意味や口唇同期を判定しない。
export function observeVideoFrameChanges(samples) {
  if (!Array.isArray(samples) || samples.length !== 3 || samples.some(sample =>
    !(sample instanceof Uint8Array) || sample.length !== 4096)) {
    return { status: 'indeterminate', differences: [] };
  }
  const differences = [];
  for (let index = 1; index < samples.length; index++) {
    let sum = 0;
    for (let pixel = 0; pixel < 4096; pixel++) sum += Math.abs(samples[index][pixel] - samples[index - 1][pixel]);
    differences.push(Math.round(sum / (4096 * 255) * 1000) / 1000);
  }
  return { status: 'observed', differences };
}
