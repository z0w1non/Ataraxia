import { localModelKinds, localModelExtensions, localModelCapabilities } from '../domain/local-model-import.js';
import { validateMediaModel } from '../domain/media-model-catalog.js';

export function registerLocalModelImportIpc({ ipcMain, getWindow, chooseFile, importer, createId, now = Date.now }) {
  let plan = null, selection = null, controller = null, choosing = false;
  function trusted(event) {
    const window = getWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted model import sender.');
    return window;
  }
  ipcMain.handle('ataraxia:local-model-import:choose', async (event, kind, selectionId) => {
    const window = trusted(event);
    if (choosing || controller || !(Object.hasOwn(localModelKinds, kind) || (kind === '' && selectionId === undefined))) {
      throw new Error('Invalid import request.');
    }
    plan = null; choosing = true;
    try {
      let source;
      if (selectionId !== undefined) {
        if (!selection || selection.id !== selectionId || now() >= selection.expires
            || !selection.kinds.includes(kind)) throw new Error('Invalid model selection.');
        source = selection.source;
      } else {
        selection = null;
        source = await chooseFile(window, localModelExtensions);
        if (source) {
          const extension = source.match(/\.[^.\\/]+$/u)?.[0].toLowerCase();
          const kinds = Object.keys(localModelKinds).filter(key => localModelKinds[key].includes(extension));
          if (!kinds.length) throw new Error('Unsupported model extension.');
          if (!kinds.includes(kind)) {
            selection = { id: createId(), source, kinds, expires: now() + 600000 };
            return { selectionId: selection.id, kinds };
          }
        }
      }
      selection = null;
      if (!source) return null;
      const preview = await importer.preview(source, kind);
      plan = { ...preview, id: createId(), expires: now() + 600000 };
      return { id: plan.id, source: preview.source, destination: preview.destination, bytes: preview.bytes, sha256: preview.sha256 };
    } finally { choosing = false; }
  });
  ipcMain.handle('ataraxia:local-model-import:execute', async (event, input) => {
    const window = trusted(event);
    if (controller || !plan || plan.id !== input?.id || now() >= plan.expires) throw new Error('Import preview expired.');
    let metadata;
    const capabilities = localModelCapabilities(plan.kind, input?.purpose);
    if (capabilities.length) {
      const m = input.metadata;
      const text = value => typeof value === 'string' && value.trim() && value.length <= 160 && !/[\x00-\x1f\x7f]/u.test(value);
      if (!m || !text(m.label) || ![m.version, m.license].every(value => value == null || text(value))) throw new Error('Invalid catalog metadata.');
      metadata = validateMediaModel({ id: 'model-' + createId(), label: m.label.trim(), version: m.version?.trim() || null,
        license: m.license?.trim() || null, backend: 'comfyui-nvidia', capabilities, platforms: ['win32'],
        sha256: plan.sha256, bytes: plan.bytes, locations: [], ram_bytes: m.ram_bytes ?? null, vram_bytes: m.vram_bytes ?? null,
      });
    }
    const current = plan;
    controller = new AbortController();
    let last = 0;
    try {
      return await importer.execute(current, { signal: controller.signal, metadata, onProgress(bytes) {
        if (now() - last < 100) return;
        last = now();
        if (!window.isDestroyed()) window.webContents.send('ataraxia:local-model-import:progress', { id: current.id, bytes });
      } });
    } finally { controller = null; plan = null; }
  });
  ipcMain.handle('ataraxia:local-model-import:cancel', event => {
    trusted(event);
    controller?.abort();
    plan = null; selection = null;
  });
  return () => {
    controller?.abort();
    for (const action of ['choose', 'execute', 'cancel']) ipcMain.removeHandler('ataraxia:local-model-import:' + action);
  };
}
