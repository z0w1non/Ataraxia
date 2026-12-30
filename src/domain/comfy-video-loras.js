import { imageLoras } from './comfy-image-workflow.js';

// 動画でも順序付きの ID と強度を検証する。ファイル名は検証済み資産から取得する。
export function videoLoras(request) {
  return imageLoras({ loras: request.loras });
}

export function applyVideoLoras(graph, requested, verified = []) {
  const selections = videoLoras(requested);
  if (!Array.isArray(verified) || verified.length !== selections.length) throw new TypeError('Verified video LoRAs are required.');
  let model = ['1', 0];
  for (const [index, asset] of verified.entries()) {
    if (asset?.id !== selections[index].id || asset.strength !== selections[index].strength
        || !/^[a-f0-9]{64}\.safetensors$/u.test(asset.filename ?? '')) throw new TypeError('Invalid video LoRA.');
    // 既存のフレームガイド用ノード番号と衝突しない領域を使う。
    const id = String(100000 + index);
    graph[id] = { class_type: 'LoraLoaderModelOnly', inputs: { model, lora_name: asset.filename, strength_model: asset.strength } };
    model = [id, 0];
  }
  return model;
}
