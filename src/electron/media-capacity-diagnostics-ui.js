// Diagnostics are read-only. Session-specific GPU queries use the existing permission boundary.
export function connectMediaCapacityDiagnostics({ button, list, document, read, getIdentity, format, formatBytes }) {
  if (!button || !list || !document || ![read, getIdentity, format, formatBytes].every(port => typeof port === 'function')) {
    throw new TypeError('Media capacity diagnostic controls and ports are required.');
  }
  const identityKey = identity => JSON.stringify(identity ?? null);
  const bytes = value => Number.isSafeInteger(value) && value >= 0 ? formatBytes(value) : format('gui_capacity_unknown');
  function show(lines) {
    list.replaceChildren(...lines.map(line => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    }));
  }
  let disposed = false;
  async function refresh() {
    if (button.disabled || disposed) return;
    const identity = getIdentity();
    const key = identityKey(identity);
    button.disabled = true;
    show([format('gui_capacity_loading')]);
    try {
      const result = await read(identity);
      if (disposed) return;
      if (key !== identityKey(getIdentity())) { show([format('gui_capacity_changed')]); return; }
      if (!result || !Array.isArray(result.gpus) || !Array.isArray(result.storage)) throw new TypeError('Invalid observation.');
      const lines = [format('gui_capacity_ram', bytes(result.ram?.free_bytes), bytes(result.ram?.total_bytes))];
      if (!result.gpus.length) lines.push(format('gui_capacity_gpu_unknown'));
      for (const gpu of result.gpus) {
        const model = typeof gpu?.name === 'string' && gpu.name.trim() ? gpu.name.slice(0, 256) : format('gui_capacity_unknown');
        const vendor = new Map([['nvidia', 'NVIDIA'], ['amd', 'AMD'], ['intel', 'Intel'],
          ['apple', 'Apple'], ['qualcomm', 'Qualcomm']]).get(gpu?.vendor);
        const name = vendor && !model.toLowerCase().includes(vendor.toLowerCase()) ? `${model} (${vendor})` : model;
        lines.push(format('gui_capacity_gpu', name, bytes(gpu?.free_bytes), bytes(gpu?.total_bytes)));
      }
      for (const kind of ['destination', 'temporary']) {
        const storage = result.storage.find(entry => entry?.kind === kind);
        lines.push(format(kind === 'destination' ? 'gui_capacity_destination' : 'gui_capacity_temporary', bytes(storage?.free_bytes)));
      }
      if (result.gpus.some(gpu => gpu?.free_bytes == null)) lines.push(format('gui_capacity_gpu_memory_unknown'));
      show(lines);
    } catch {
      if (!disposed) show([format('gui_capacity_failed')]);
    } finally {
      if (!disposed) button.disabled = false;
    }
  }
  return { refresh, dispose: () => { disposed = true; } };
}
