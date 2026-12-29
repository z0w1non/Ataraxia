import { createNodePathAdapter } from './node-path-adapter.js';

const supportedPlatforms = new Set(['win32', 'darwin', 'linux']);
const supportedArchitectures = new Set(['x64', 'arm64']);
const excludedRoots = new Set(['.agents', '.codex', '.github', '.git', 'configs', 'launcher', 'models', 'projects',
  'runtime', 'scripts', 'tests', 'tests-node', 'tools']);
const excludedFiles = new Set(['assets/branding/ataraxia-logo.png',
  'src/platform/windows/hiddenconsolelauncher.cs', 'src/platform/windows/windowsspeech.cs']);

function isInside(root, candidate, pathApi) {
  const relative = pathApi.relative(root, candidate);
  return relative === '' || (!pathApi.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${pathApi.sep}`));
}

export function shouldIgnoreElectronPackagePath(root, candidate, pathApi = createNodePathAdapter().pathApi) {
  const absolute = pathApi.resolve(candidate);
  let relative;
  if (isInside(root, absolute, pathApi)) {
    relative = pathApi.relative(root, absolute);
  } else {
    const normalizedCandidate = String(candidate).replaceAll('\\', '/');
    if (!normalizedCandidate.startsWith('/') || /^[A-Za-z]:\//u.test(normalizedCandidate)) return false;
    relative = normalizedCandidate.replace(/^\/+/, '');
  }
  if (!relative) return false;
  const portableRelative = relative.replaceAll('\\', '/');
  const segments = portableRelative.split('/').map((segment) => segment.toLowerCase());
  const first = segments[0].toLowerCase();
  // 型契約とコンパイラ設定は開発時だけ使用する。
  if (first === 'src' && /\.(?:ts|tsx)$/iu.test(portableRelative)) return true;
  if (segments.length === 1 && /^tsconfig(?:\.[a-z0-9-]+)?\.json$/iu.test(first)) return true;
  if (first === 'data' && segments.length > 1 && segments[1] !== 'default-user') return true;
  if (excludedRoots.has(first) || first === 'dist' || first === 'out') return true;
  if (excludedFiles.has(portableRelative.toLowerCase())) return true;
  if (first === 'node_modules' && ['.bin', '.cache'].includes(segments[1])) return true;
  if (first === 'node_modules' && segments[1] === '@napi-rs'
      && /^canvas(?:-|$)/u.test(segments[2] ?? '')) return true;
  if (first === 'docs') return portableRelative !== 'docs' && !/^docs\/THIRD_PARTY_NOTICES\.md$/iu.test(portableRelative);
  return ['.gitignore', '.gitattributes', '.npmrc', 'agents.md', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']
    .includes(portableRelative.toLowerCase());
}

export function getElectronPackagedAsarPath(bundleDirectory, platform, pathApi = createNodePathAdapter().pathApi) {
  if (typeof bundleDirectory !== 'string' || !pathApi.isAbsolute(bundleDirectory)) {
    throw new TypeError('Electron bundle directory must be absolute.');
  }
  if (!supportedPlatforms.has(platform)) throw new RangeError('Electron packaging platform is unsupported.');
  return platform === 'darwin'
    ? pathApi.join(bundleDirectory, 'Ataraxia.app', 'Contents', 'Resources', 'app.asar')
    : pathApi.join(bundleDirectory, 'resources', 'app.asar');
}

export function createElectronPackagingOptions({ root, outputDirectory, platform, arch, electronZipDir, electronDownload, overwrite = false,
  pathApi = createNodePathAdapter().pathApi } = {}) {
  if (!pathApi || typeof pathApi.isAbsolute !== 'function' || typeof pathApi.resolve !== 'function'
      || typeof pathApi.join !== 'function' || typeof pathApi.relative !== 'function'
      || typeof pathApi.dirname !== 'function' || typeof pathApi.isAbsolute !== 'function') {
    throw new TypeError('Electron packaging requires a Node path API.');
  }
  if (typeof root !== 'string' || !pathApi.isAbsolute(root)
      || typeof outputDirectory !== 'string' || !pathApi.isAbsolute(outputDirectory)) {
    throw new TypeError('Electron packaging requires absolute source and output directories.');
  }
  const normalizedRoot = pathApi.resolve(root);
  const normalizedOutput = pathApi.resolve(outputDirectory);
  const distributionRoot = pathApi.join(normalizedRoot, 'dist');
  if (pathApi.dirname(normalizedOutput) !== distributionRoot) {
    throw new RangeError('Electron package output must be a direct child of the dedicated dist directory.');
  }
  if (!supportedPlatforms.has(platform)) throw new RangeError('Electron packaging platform is unsupported.');
  if (!supportedArchitectures.has(arch)) throw new RangeError('Electron packaging architecture is unsupported.');
  if (electronZipDir !== undefined && (typeof electronZipDir !== 'string' || !pathApi.isAbsolute(electronZipDir))) {
    throw new TypeError('Electron ZIP cache directory must be absolute.');
  }
  let download;
  if (electronDownload !== undefined) {
    const { version, checksums } = electronDownload ?? {};
    const file = `electron-v${version}-${platform}-${arch}.zip`;
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/u.test(version)
        || typeof checksums?.[file] !== 'string' || !/^[a-f0-9]{64}$/u.test(checksums[file])) {
      throw new TypeError('The installed Electron version and ZIP checksum are required.');
    }
    download = { cacheRoot: pathApi.join(normalizedRoot, 'node_modules', '.cache', 'ataraxia-electron'),
      checksums: { [file]: checksums[file] } };
  }
  return {
    dir: normalizedRoot,
    out: normalizedOutput,
    name: 'Ataraxia',
    executableName: 'Ataraxia',
    appCopyright: 'Copyright (c) 2026 Nozomi',
    platform,
    arch,
    ...(download ? { electronVersion: electronDownload.version, download } : {}),
    ...(electronZipDir ? { electronZipDir: pathApi.resolve(electronZipDir) } : {}),
    asar: true,
    prune: true,
    overwrite: overwrite === true,
    ...(platform === 'win32' ? { icon: pathApi.join(normalizedRoot, 'assets', 'branding', 'ataraxia-app-icon.ico') } : {}),
    ignore: (candidate) => shouldIgnoreElectronPackagePath(normalizedRoot, candidate, pathApi),
  };
}
