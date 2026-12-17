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
