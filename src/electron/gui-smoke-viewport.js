export async function calibrateResponsiveSmokeWidth({ targetWidth, initialWidth, expectedMatch, narrow,
  setZoom, measure, settle }) {
  let zoom = initialWidth / targetWidth;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    setZoom(zoom);
    await settle();
    const sample = await measure();
    if (sample.width === targetWidth && sample.matches === expectedMatch) return sample;
    if (sample.width !== targetWidth) zoom *= sample.width / targetWidth;
    else if (sample.matches !== expectedMatch) zoom *= 1 + (narrow ? 0.05 : -0.05) / targetWidth;
  }
  throw new Error(`応答境界 ${targetWidth}px の表示条件を確認できません。`);
}

export async function calibrateSmokeViewport({ target, zoomFactor, getBounds, resize, measure, settle }) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await settle();
    const viewport = await measure();
    if (viewport.width === target.width && viewport.height === target.height) return viewport;
    const bounds = getBounds();
    resize(Math.round(bounds.width + (target.width - viewport.width) * zoomFactor),
      Math.round(bounds.height + (target.height - viewport.height) * zoomFactor));
  }
  throw new Error(`GUI smoke cannot reach ${target.width} by ${target.height} CSS px viewport.`);
}
