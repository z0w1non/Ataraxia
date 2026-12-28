import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { lstat, realpath } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { createKoboldCppPortOwnershipInspector } from './koboldcpp-port-ownership.js';
import { createProcessTreeTerminator } from './process-tree-termination.js';

export function createVoicevoxProcessPort({ inspectInstallation, spawnImpl = spawn, createServerImpl = createServer,
  inspectPort = createKoboldCppPortOwnershipInspector(), terminate = createProcessTreeTerminator(),
  fetchImpl = globalThis.fetch, wait = delay } = {}) {
  if (![inspectInstallation, spawnImpl, createServerImpl, inspectPort, terminate, fetchImpl, wait].every(p => typeof p === 'function')) {
    throw new TypeError('VOICEVOX process ports are required.');
  }
  const reservations = new WeakSet(), handles = new WeakSet();
  let installation, active;
  async function releaseEndpoint(reservation) {
    if (!reservations.delete(reservation)) return;
    if (reservation.server.listening) await new Promise((resolve, reject) => reservation.server.close(e => e ? reject(e) : resolve()));
  }
  async function verifyConnection(handle, { signal } = {}) {
    if (!handles.has(handle) || handle.child.exitCode !== null || handle.child.signalCode !== null) return false;
    return await inspectPort({ port: handle.port, pid: handle.child.pid, signal }) === 'owned'
      && handle.child.exitCode === null && handle.child.signalCode === null;
  }
  return Object.freeze({
    verifyConnection, getConnection: () => active ?? null, releaseEndpoint,
    async inspect(_descriptor, options) {
      installation = await inspectInstallation(options);
      return { condition: installation ? 'available' : 'uninstalled', version: installation?.version ?? null, storageRef: 'voicevox-cpu' };
    },
    async reserveEndpoint(_descriptor, { signal } = {}) {
      signal?.throwIfAborted();
      const server = createServerImpl();
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
      const reservation = { server, port: server.address().port };
      reservations.add(reservation);
      if (signal?.aborted) { await releaseEndpoint(reservation); signal.throwIfAborted(); }
      return reservation;
    },
    async launch(_descriptor, reservation, { signal } = {}) {
      signal?.throwIfAborted();
      if (!reservations.has(reservation) || !path.isAbsolute(installation?.directory ?? '')) throw new Error('VOICEVOX is not installed.');
      const executable = path.join(installation.directory, 'windows-cpu', 'run.exe');
      const info = await lstat(executable);
      if (!info.isFile() || info.isSymbolicLink() || path.relative(executable, await realpath(executable)) !== '') throw new Error('Invalid VOICEVOX executable.');
      const port = reservation.port;
      await releaseEndpoint(reservation);
      signal?.throwIfAborted();
      const child = spawnImpl(executable, ['--host', '127.0.0.1', '--port', String(port), '--disable_mutable_api'],
        { cwd: path.dirname(executable), shell: false, windowsHide: true, stdio: 'ignore' });
      await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
      const handle = Object.freeze({ child, port });
      handles.add(handle); active = handle;
      if (signal?.aborted) { await terminate(child); handles.delete(handle); active = null; signal.throwIfAborted(); }
      return handle;
    },
    onExit(handle, callback) {
      if (!handles.has(handle)) throw new Error('Unknown VOICEVOX process.');
      const listener = (...args) => { handles.delete(handle); if (active === handle) active = null; callback(...args); };
      handle.child.once('exit', listener);
      return () => handle.child.removeListener('exit', listener);
    },
    async waitReady(handle, { signal } = {}) {
      while (handles.has(handle)) {
        signal?.throwIfAborted();
        if (handle.child.exitCode !== null || handle.child.signalCode !== null) throw new Error('VOICEVOX exited.');
        if (await verifyConnection(handle, { signal })) {
          try {
            const timeout = AbortSignal.timeout(1500);
            const response = await fetchImpl('http://127.0.0.1:' + handle.port + '/version', {
              redirect: 'error', credentials: 'omit', signal: signal ? AbortSignal.any([signal, timeout]) : timeout
            });
            // 本文は不要。巨大な応答を読み込まない。
            await response.body?.cancel();
            if (response.ok && await verifyConnection(handle, { signal })) return true;
          } catch { signal?.throwIfAborted(); }
        }
        await wait(250, undefined, { signal });
      }
      throw new Error('VOICEVOX process is unavailable.');
    },
    async stop(handle) {
      if (!handles.has(handle)) throw new Error('Unknown VOICEVOX process.');
      await terminate(handle.child);
      handles.delete(handle); if (active === handle) active = null;
    }
  });
}
