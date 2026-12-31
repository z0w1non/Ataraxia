import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { realpath, lstat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { createKoboldCppPortOwnershipInspector } from './koboldcpp-port-ownership.js';
import { createProcessTreeTerminator } from './process-tree-termination.js';
import { prepareComfyUiGpuTemporaryDirectory } from './comfyui-workspace.js';

export function createComfyUiProcessPort({ inspectInstallation, prepareWorkspace, spawnImpl = spawn, createServerImpl = createServer,
  inspectPort = createKoboldCppPortOwnershipInspector(), terminate = createProcessTreeTerminator(),
  fetchImpl = globalThis.fetch, wait = delay, gpuId, memoryMode = 'automatic', onDiagnostic } = {}) {
  if (![inspectInstallation, prepareWorkspace, spawnImpl, createServerImpl, inspectPort, terminate, fetchImpl, wait]
    .every(port => typeof port === 'function')) throw new TypeError('ComfyUI process ports are required.');
  if (gpuId !== undefined && (typeof gpuId !== 'string' || !/^GPU-[A-Za-z0-9-]+$/u.test(gpuId))) {
    throw new TypeError('Invalid GPU identifier.');
  }
  if (!['automatic', 'low_memory'].includes(memoryMode)) throw new TypeError('Invalid memory mode.');
  const reservations = new WeakSet(), handles = new WeakSet(), temporaryDirectories = new WeakMap(), stopping = new WeakSet();
  const diagnostics = new WeakMap();
  let installation, activeHandle;
  async function realFile(file) {
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid backend file.');
  }
  async function releaseEndpoint(reservation) {
    if (!reservations.has(reservation)) return;
    reservations.delete(reservation);
    if (reservation.server.listening) await new Promise((resolve, reject) => reservation.server.close(error => error ? reject(error) : resolve()));
  }
  async function verifyConnection(handle, { signal } = {}) {
    if (!handles.has(handle) || handle.child.exitCode !== null || handle.child.signalCode !== null) return false;
    const owner = await inspectPort({ port: handle.port, pid: handle.child.pid, signal });
    return owner === 'owned' && handle.child.exitCode === null && handle.child.signalCode === null;
  }
  return Object.freeze({
    verifyConnection,
    getConnection: () => activeHandle ?? null,
    async inspect(_descriptor, { signal } = {}) {
      installation = await inspectInstallation({ signal });
      return { condition: installation ? 'available' : 'uninstalled', version: installation?.version ?? null,
        storageRef: 'comfyui-nvidia' };
    },
    async reserveEndpoint(_descriptor, { signal } = {}) {
      signal?.throwIfAborted();
      const server = createServerImpl();
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      const reservation = { server, port: server.address().port };
      reservations.add(reservation);
      if (signal?.aborted) { await releaseEndpoint(reservation); signal.throwIfAborted(); }
      return reservation;
    },
    releaseEndpoint,
    async launch(_descriptor, reservation, { signal } = {}) {
      signal?.throwIfAborted();
      if (!reservations.has(reservation) || !installation?.directory || !path.isAbsolute(installation.directory)) throw new Error('Backend is not prepared.');
      const root = path.join(installation.directory, 'ComfyUI_windows_portable');
      const python = path.join(root, 'python_embeded', 'python.exe'), main = path.join(root, 'ComfyUI', 'main.py');
      await realFile(python); await realFile(main);
      const workspace = await prepareWorkspace({ signal });
      if (!path.isAbsolute(workspace) || path.relative(workspace, await realpath(workspace)) !== ''
          || !(await lstat(workspace)).isDirectory()) throw new Error('Invalid backend workspace.');
      const port = reservation.port;
      await releaseEndpoint(reservation);
      signal?.throwIfAborted();
      const temporary = gpuId ? await prepareComfyUiGpuTemporaryDirectory(workspace, gpuId) : null;
      // 拡張長パスで埋込み Python の DLL ローダーの MAX_PATH 制限を回避する。
      let child;
      try {
        signal?.throwIfAborted();
        child = spawnImpl(path.toNamespacedPath(python), ['-s', '-B', path.toNamespacedPath(main), '--listen', '127.0.0.1', '--port', String(port),
          '--disable-auto-launch', '--disable-all-custom-nodes', '--whitelist-custom-nodes', 'ataraxia_face_detailer',
          '--offline', '--disable-metadata', '--base-directory', workspace,
          ...(temporary ? ['--temp-directory', temporary.directory] : []),
          ...(memoryMode === 'low_memory' ? ['--disable-dynamic-vram', '--lowvram', '--cpu-vae'] : [])],
        { cwd: root, shell: false, windowsHide: true, stdio: onDiagnostic ? ['ignore', 'pipe', 'pipe'] : 'ignore',
          env: { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1',
            ...(gpuId ? { CUDA_VISIBLE_DEVICES: gpuId } : {}) } });
        await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
      } catch (error) { if (temporary) await temporary.cleanup(); throw error; }
      const handle = Object.freeze({ child, port });
      if (onDiagnostic) {
        const events = new Set();
        diagnostics.set(handle, events);
        for (const stream of [child.stdout, child.stderr].filter(Boolean)) {
          let tail = '';
          stream.on('data', chunk => {
            tail = (tail + chunk.toString()).slice(-4096);
            for (const [name, pattern] of Object.entries({ server: /starting server|to see the GUI go to/iu,
              import_error: /importerror|modulenotfounderror/iu, traceback: /traceback/iu,
              cuda_memory: /out of memory|cuda error/iu, runtime_error: /runtimeerror/iu })) {
              if (pattern.test(tail)) events.add(name);
            }
          });
        }
      }
      if (temporary) {
        temporaryDirectories.set(handle, temporary);
        child.once('exit', () => {
          if (!stopping.has(handle)) console.warn('GPU workspace retained after unexpected exit:', temporary.directory);
        });
      }
      handles.add(handle);
      activeHandle = handle;
      if (signal?.aborted) { await terminate(child); signal.throwIfAborted(); }
      return handle;
    },
    onExit(handle, callback) {
      if (!handles.has(handle)) throw new Error('Unknown backend process.');
      const listener = (...args) => {
        handles.delete(handle);
        if (activeHandle === handle) activeHandle = null;
        callback(...args);
      };
      handle.child.once('exit', listener);
      return () => handle.child.removeListener('exit', listener);
    },
    async waitReady(handle, { signal } = {}) {
      if (!handles.has(handle)) throw new Error('Unknown backend process.');
      const started = Date.now();
      let last = 'unbound', ready = false;
      try { for (;;) {
        signal?.throwIfAborted();
        if (handle.child.exitCode !== null || handle.child.signalCode !== null) throw new Error('ComfyUI exited before readiness.');
        last = await inspectPort({ port: handle.port, pid: handle.child.pid, signal });
        if (last === 'owned') {
          try {
            const response = await fetchImpl('http://127.0.0.1:' + handle.port + '/system_stats', {
              redirect: 'error', credentials: 'omit', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(1500)]) : AbortSignal.timeout(1500)
            });
            const reader = response.body?.getReader(), chunks = [];
            if (!response.ok || !reader) { await reader?.cancel(); throw new Error('Invalid readiness response.'); }
            let size = 0;
            try {
              for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                size += value.length;
                if (size > 65536) throw new Error('Readiness response exceeds the limit.');
                chunks.push(Buffer.from(value));
              }
            } catch (error) { await reader.cancel().catch(() => {}); throw error; }
            finally { reader.releaseLock(); }
            const text = Buffer.concat(chunks).toString('utf8');
            if (Array.isArray(JSON.parse(text).devices)
                && await verifyConnection(handle, { signal })) { ready = true; return true; }
            last = 'invalid_stats';
          } catch { last = 'http_error'; signal?.throwIfAborted(); }
        }
        await wait(250, undefined, { signal });
      } } finally {
        if (!ready && onDiagnostic) onDiagnostic({ outcome: signal?.aborted ? 'aborted' : 'failed',
          last, elapsed_ms: Date.now() - started, events: [...(diagnostics.get(handle) ?? [])] });
      }
    },
    async stop(handle) {
      if (!handles.has(handle)) throw new Error('Unknown backend process.');
      stopping.add(handle);
      await terminate(handle.child);
      await temporaryDirectories.get(handle)?.cleanup();
      handles.delete(handle);
      if (activeHandle === handle) activeHandle = null;
    }
  });
}
