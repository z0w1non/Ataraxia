import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { findKoboldCppExecutable, resolveKoboldCppRuntimePaths } from '../../src/composition/koboldcpp-runtime-paths.js';

test('KoboldCppの相対インストール先と実行ファイルをconfig.jsonの場所基準で解決する', () => {
  const result = resolveKoboldCppRuntimePaths({ configurationRoot: 'C:\\Users\\user\\AppData\\Roaming\\Ataraxia',
    settings: { paths: { install_directory: 'runtime/koboldcpp', executable: 'runtime/custom/koboldcpp.exe' } },
    assetName: 'koboldcpp.exe', pathApi: path.win32 });
  assert.deepEqual(result, {
    installDirectory: 'C:\\Users\\user\\AppData\\Roaming\\Ataraxia\\runtime\\koboldcpp',
    configuredExecutablePath: 'C:\\Users\\user\\AppData\\Roaming\\Ataraxia\\runtime\\custom\\koboldcpp.exe',
    fallbackExecutablePath: 'C:\\Users\\user\\AppData\\Roaming\\Ataraxia\\runtime\\koboldcpp\\koboldcpp.exe',
  });
});

test('KoboldCppの絶対インストール先と実行ファイル指定を保持する', () => {
  const result = resolveKoboldCppRuntimePaths({ configurationRoot: 'C:\\config',
    settings: { paths: { install_directory: 'F:\\models\\kobold', executable: 'F:\\tools\\koboldcpp.exe' } },
    assetName: 'koboldcpp-nocuda.exe', pathApi: path.win32 });
  assert.equal(result.installDirectory, 'F:\\models\\kobold');
  assert.equal(result.configuredExecutablePath, 'F:\\tools\\koboldcpp.exe');
  assert.equal(result.fallbackExecutablePath, 'F:\\models\\kobold\\koboldcpp-nocuda.exe');
});

test('設定済みの実行ファイルを優先し、存在しない場合だけinstall directoryのbuildへ戻す', async () => {
  const inspected = [];
  const paths = { configuredExecutablePath: 'C:\\custom\\kobold.exe', fallbackExecutablePath: 'C:\\runtime\\koboldcpp.exe' };
  const selected = await findKoboldCppExecutable({ runtimePaths: paths, inspectPath: async (candidate) => {
    inspected.push(candidate);
    return candidate === paths.configuredExecutablePath
      ? { isFile: true, isSymbolicLink: false, isReparsePoint: false } : null;
  } });
  assert.equal(selected, paths.configuredExecutablePath);
  assert.deepEqual(inspected, [paths.configuredExecutablePath]);

  const fallback = await findKoboldCppExecutable({ runtimePaths: paths, inspectPath: async (candidate) =>
    candidate === paths.fallbackExecutablePath ? { isFile: true } : null });
  assert.equal(fallback, paths.fallbackExecutablePath);
  assert.equal(await findKoboldCppExecutable({ runtimePaths: paths, inspectPath: async () => null }), null);
});

test('実行ファイルの検査失敗はfallbackとして隠さず呼出側へ伝える', async () => {
  await assert.rejects(findKoboldCppExecutable({
    runtimePaths: { configuredExecutablePath: 'C:\\private.exe', fallbackExecutablePath: 'C:\\fallback.exe' },
    inspectPath: async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); },
  }), { code: 'EACCES' });
});
