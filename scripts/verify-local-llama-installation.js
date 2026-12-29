import path from 'node:path';
import { createLlamaCppInstallationApplication } from '../src/application/llama-cpp-installation.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';

// 取得済みの固定版だけを照合する。配布取得とプロセス起動は行わない。
if (process.platform !== 'win32' || process.argv.length !== 3 || process.argv[2] !== '--inspect-approved-local-llama') {
  throw new Error('明示実行が必要です。');
}
const records = {
  cpu: { tag: 'b13721', build: 'cpu', bytes: 27791359, sha256: '70a96c31253011ed1950834ecb530e59a69054539a57d09ac87f83ca1ceea9a4' },
  vulkan: { tag: 'b13721', build: 'vulkan', bytes: 31191694, sha256: '3f70ff3e095674ff18579206c09eaf1a19f662b59fdea535fca6d7a589bdc2f5' }
};
const forbidden = () => { throw new Error('取得と実行は無効です。'); };
const app = createLlamaCppInstallationApplication({ pathApi: path, getRelease: forbidden,
  readRecord: async build => records[build], saveRecord: forbidden,
  createRuntime: resolveAsset => createManagedAssetRuntime({
    root: path.resolve('runtime/approved-llama-install-verification-b13721'), resolveAsset,
    authorize: forbidden, checkCapacity: forbidden, fetchImpl: forbidden
  }) });
for (const build of ['cpu', 'vulkan']) {
  const result = await app.inspect(build, { signal: AbortSignal.timeout(120000) });
  if (!result || result.releaseTag !== records[build].tag) throw new Error('インストールを確認できません。');
  console.log(JSON.stringify({ result: 'pass', build, release: result.releaseTag, executablePresent: true }));
}
