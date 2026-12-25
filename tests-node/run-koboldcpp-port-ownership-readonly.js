import process from 'node:process';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppExternalBackendRuntime } from '../src/composition/koboldcpp-external-backend-runtime.js';
import { verifyKoboldCppReadonlyAcceptance } from './koboldcpp-readonly-acceptance.js';

// --probe を明示した場合だけ、照合済みの既存 IPv4 loopback に GET を送る。
// 起動・停止・生成は行わない。通信が拒否された場合に再試行しない。
const args = process.argv.slice(2);
const match = args.length === 5 || args.length === 6;
if (!match || args[0] !== '--read-only' || args[1] !== '--port' || args[3] !== '--pid'
    || !/^[1-9]\d{0,4}$/u.test(args[2]) || !/^[1-9]\d{0,9}$/u.test(args[4])
    || (args.length === 6 && args[5] !== '--probe')) {
  throw new Error('Run explicitly with --read-only --port <port> --pid <expected-pid> [--probe].');
}
if (process.platform !== 'win32') throw new Error('Windows is required.');
const port = Number(args[2]), pid = Number(args[4]);
if (port > 65535 || pid > 0xffffffff) throw new RangeError('Invalid port or PID.');
const inspect = createKoboldCppPortOwnershipInspector();
const probe = args[5] === '--probe' ? async ({ signal }) => {
  // lifecycle の接続許可はこの明示指定の固定接続先だけに限定する。
  const backend = createKoboldCppExternalBackendRuntime({ id: 'readonly-acceptance', mode: 'external',
    endpoint: 'http://127.0.0.1:' + port,
    authorize: request => request.id === 'readonly-acceptance' && request.mode === 'external' && request.action === 'connect' });
  try { return (await backend.connect({ signal })).state === 'connected'; }
  finally { await backend.disconnect(); }
} : undefined;
const evidence = await verifyKoboldCppReadonlyAcceptance({ port, pid, inspect, probe });
process.stdout.write(JSON.stringify({ platform: process.platform, port, pid, ...evidence }) + '\n');
