export async function inspectMediaModelAcquisition(waitForDom) {
  const find = id => document.querySelector('#media-model-acquisition-' + id);
  const select = find('select'), preview = find('preview'), install = find('install');
  if (!select?.checkVisibility() || !preview || !install?.disabled) return { passed: false };
  const original = select.value;
  const expected = ['sdxl-base-1', 'birefnet', 'controlnet-openpose-sdxl', 'ltxv-2b-098-fp8',
    'ltx-23-distilled-fp8', 't5xxl-fp16', 'gemma-3-12b-fp4', 'kobold-whisper-small-q5', 'nomic-embed-text-v15-q8',
    'realesrgan-x4plus', 'anime-face-detector', 'face-yolov8m', 'pixel-art-xl',
    'wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae'];
  try {
    if (expected.some(id => !Array.from(select.options).some(option => option.value === id))) return { passed: false };
    select.value = 'birefnet';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    preview.click();
    const ready = await waitForDom(() => !install.disabled && find('details').textContent.includes('SHA-256'), { timeoutMs: 8000 });
    select.value = 'kobold-whisper-small-q5';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const reset = install.disabled && find('cancel').disabled && !find('details').textContent;
    preview.click();
    const speechReady = await waitForDom(() => !install.disabled && find('details').textContent.includes('whisper'), { timeoutMs: 8000 });
    return { passed: Boolean(ready && reset && speechReady && find('register').disabled) };
  } finally {
    select.value = original;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
