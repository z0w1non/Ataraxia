import { getLanWebStartConditions } from '../domain/lan-web-start-conditions.js';

// LAN公開の設定変更と起動停止を直列化し、変更時は既存接続も切断する。
export function createLanWebAccessApplication({ initial, save, startServer, createId, createPolicy, listInterfaces, readTls, createTls, now = Date.now }) {
  let settings = { address: '', port: 8443, autoStart: false, certificatePath: '', keyPath: '',
    addresses: [], devices: [], ...structuredClone(initial ?? {}) };
  // 前回の公開が正常に停止しなかった場合は、保存済み端末を再承認するまで使わない。
  let recoveryRequired = settings.listenerActive === true;
  const credentialsReset = recoveryRequired;
  let policy = createPolicy({ now, initial: recoveryRequired ? { ...settings, devices: [] } : settings });
  let server = null, queue = Promise.resolve();
  const serial = action => { const next = queue.then(action); queue = next.catch(() => {}); return next; };
  const view = () => ({ address: settings.address, port: settings.port, autoStart: settings.autoStart,
    certificateSelected: !!settings.certificatePath, keySelected: !!settings.keyPath,
    addresses: policy.snapshot().addresses, devices: policy.snapshot().devices.map(({ tokenHash, ...device }) => device),
    interfaces: listInterfaces(), running: !!server, origin: server?.origin ?? null, credentialsReset,
    generatedCertificate: settings.generatedCertificate ?? null });
  async function stop() {
    if (!server) return;
    await server.close(); server = null;
    const updated = { ...settings, ...policy.snapshot(), listenerActive: false };
    try { await save(updated); settings = updated; }
    catch (error) { recoveryRequired = true; throw error; }
  }
  async function persist() { const next = { ...settings, ...policy.snapshot() }; await save(next); settings = next; }
  async function saveStartState(value) {
    try { await save(value); }
    catch (cause) { throw Object.assign(new Error('公開状態を保存できません。', { cause }), { code: 'LAN_STORAGE_FAILED' }); }
  }
  async function start() {
    if (server) return view();
    if (recoveryRequired) {
      policy = createPolicy({ now, initial: { ...policy.snapshot(), devices: [] } });
      const recovered = { ...settings, ...policy.snapshot(), listenerActive: false };
      await saveStartState(recovered); settings = recovered; recoveryRequired = false;
    }
    const missing = getLanWebStartConditions({ address: settings.address, interfaces: listInterfaces(),
      certificateSelected: !!settings.certificatePath, keySelected: !!settings.keyPath, addresses: policy.snapshot().addresses,
      generatedCertificate: settings.generatedCertificate });
    if (missing.length) throw Object.assign(new TypeError('HTTPS公開の設定を確認してください。'), { code: missing[0] });
    const tls = await readTls(settings.certificatePath, settings.keyPath);
    const active = { ...settings, ...policy.snapshot(), listenerActive: true };
    await saveStartState(active); settings = active;
    try { server = await startServer({ address: settings.address, port: settings.port, ...tls, policy }); }
    catch (error) {
      const inactive = { ...settings, listenerActive: false };
      try { await save(inactive); settings = inactive; } catch { recoveryRequired = true; }
      throw error;
    }
    return view();
  }
  return Object.freeze({
    status: () => serial(view),
    configure: input => serial(async () => {
      if (!input || !Number.isInteger(input.port) || input.port < 1024 || input.port > 65535
          || typeof input.autoStart !== 'boolean' || typeof input.address !== 'string'
          || (input.address && !listInterfaces().some(item => item.address === input.address))) throw new TypeError('Invalid listener settings.');
      const next = createPolicy({ now, initial: policy.snapshot() });
      next.setAddresses(input.addresses);
      await stop();
      const updated = { ...settings, address: input.address, port: input.port, autoStart: input.autoStart, ...next.snapshot() };
      await save(updated);
      settings = updated; policy = next; return view();
    }),
    selectTls: (kind, file) => serial(async () => {
      if (!['certificate', 'key'].includes(kind) || typeof file !== 'string' || !file) throw new TypeError('Invalid TLS selection.');
      await stop();
      const updated = { ...settings, ...policy.snapshot(), generatedCertificate: null,
        [kind === 'certificate' ? 'certificatePath' : 'keyPath']: file };
      await save(updated); settings = updated; return view();
    }),
    createTls: () => serial(async () => {
      if (server || typeof createTls !== 'function' || !listInterfaces().some(item => item.address === settings.address)) {
        throw new TypeError('停止中に利用可能な待受アダプターを保存してください。');
      }
      const pair = await createTls(settings.address);
      const updated = { ...settings, ...policy.snapshot(), certificatePath: pair.certificatePath, keyPath: pair.keyPath,
        generatedCertificate: { fingerprint: pair.fingerprint, expiresAt: pair.expiresAt, address: settings.address } };
      try { await save(updated); }
      catch (error) { await pair.cleanup(); throw error; }
      settings = updated; return view();
    }),
    certificatePath: () => serial(() => settings.certificatePath),
    issue: input => serial(async () => {
      if (!server) throw new Error('HTTPS公開を起動してください。');
      const id = createId(), token = policy.issue({ ...input, id });
      try { await persist(); } catch (error) { policy.revoke(id); await stop(); throw error; }
      return { token, state: view() };
    }),
    setDeviceRequests: (id, requests) => serial(async () => {
      if (typeof id !== 'string' || typeof requests !== 'boolean') throw new TypeError('Invalid device permission.');
      const next = createPolicy({ now, initial: policy.snapshot() });
      next.setDeviceRequests(id, requests);
      const updated = { ...settings, ...next.snapshot() };
      if (requests) {
        // 保存が成功するまで実行権限を有効にしない。
        await save(updated); settings = updated;
        policy.setDeviceRequests(id, true);
      } else {
        // 降格は先に反映し、保存失敗時も公開を継続しない。
        policy.setDeviceRequests(id, false);
        try {
          await server?.disconnect();
          await save(updated); settings = updated;
        } catch (error) {
          recoveryRequired = true;
          await stop();
          throw error;
        }
        return view();
      }
      try { await server?.disconnect(); }
      catch (error) { await stop(); throw error; }
      return view();
    }),
    revoke: id => serial(async () => {
      policy.revoke(id);
      try { await server?.disconnect(); await persist(); }
      catch (error) { await stop(); throw error; }
      return view();
    }),
    start: () => serial(start),
    stop: () => serial(async () => { await stop(); return view(); }),
    autoStart: () => serial(async () => settings.autoStart ? start() : view()),
  });
}
