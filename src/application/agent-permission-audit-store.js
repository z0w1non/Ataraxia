// 監査には判定時のハッシュと状態だけを保存する。
export function createAgentPermissionAuditStore({ read, write, hashText }) {
  let queue = Promise.resolve();
  async function load() {
    try {
      const value = await read();
      if (!Array.isArray(value)) throw new TypeError('Invalid permission audit.');
      return value;
    } catch (error) { if (error?.code === 'ENOENT') return []; throw error; }
  }
  return Object.freeze({
    append(event) {
      const result = queue.then(async () => {
        const entries = await load();
        await write([...entries, structuredClone(event)].slice(-500));
      });
      queue = result.catch(() => undefined);
      return result;
    },
    async list(scope = {}) {
      await queue;
      const project = scope.level !== 'application' && scope.project ? hashText(JSON.stringify(scope.project)) : null;
      const session = scope.level === 'session' ? hashText(JSON.stringify(scope.session)) : null;
      return (await load()).filter(entry => (!project || entry.project === project) && (!session || entry.session === session));
    },
  });
}
