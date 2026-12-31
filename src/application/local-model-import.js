import { localModelKinds, resolveLocalModelDestination } from '../domain/local-model-import.js';

export function createLocalModelImport({ files, getRoot, pathApi, register }) {
  if (!files || typeof getRoot !== 'function' || typeof register !== 'function') throw new TypeError('Import ports are required.');
  async function preview(source, kind) {
    if (!Object.hasOwn(localModelKinds, kind)) throw new TypeError('Unsupported model kind.');
    const root = getRoot();
    const proposed = resolveLocalModelDestination(root, kind, pathApi.basename(source), pathApi);
    const identity = await files.inspect(source);
    if (!Number.isSafeInteger(identity.bytes) || identity.bytes < 1 || !/^[a-f0-9]{64}$/u.test(identity.sha256)) {
      throw new Error('Invalid model identity.');
    }
    const existing = await files.findExisting(pathApi.dirname(proposed), identity, pathApi.extname(proposed).toLowerCase());
    const destination = existing
      ? resolveLocalModelDestination(root, kind, pathApi.basename(existing), pathApi) : proposed;
    return { source, kind, destination, root, ...identity };
  }
  async function execute(plan, options = {}) {
    const destination = resolveLocalModelDestination(getRoot(), plan.kind, pathApi.basename(plan.destination), pathApi);
    if (getRoot() !== plan.root || destination !== plan.destination) throw new Error('Model storage changed.');
    const result = await files.copy(plan.source, destination, plan, options);
    // 配置後の登録失敗でも検証済みファイルを保持し、再実行時に再利用する。
    try {
      const registered = await register({ kind: plan.kind, destination, root: plan.root, identity: { bytes: plan.bytes, sha256: plan.sha256 },
        metadata: options.metadata, select: options.select === true });
      return { ...result, registration: registered === true ? 'registered' : 'placed', destination };
    } catch {
      return { ...result, registration: 'failed', destination };
    }
  }
  return Object.freeze({ preview, execute });
}
