import path from 'node:path';

const supportedPlatforms = new Set(['win32', 'darwin', 'linux']);
const supportedArchitectures = new Set(['x64', 'arm64']);
const excludedRoots = new Set(['.agents', '.codex', '.github', '.git', 'launcher', 'models', 'projects',
  'runtime', 'scripts', 'tests', 'tests-node', 'tools']);

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`));
}

export function shouldIgnoreElectronPackagePath(root, candidate) {
  const absolute = path.resolve(candidate);
  let relative;
  if (isInside(root, absolute)) {
    relative = path.relative(root, absolute);
  } else {
    const normalizedCandidate = String(candidate).replaceAll('\\', '/');
    if (!normalizedCandidate.startsWith('/') || /^[A-Za-z]:\//u.test(normalizedCandidate)) return false;
    relative = normalizedCandidate.replace(/^\/+/, '');
  }
  if (!relative) return false;
  const portableRelative = relative.replaceAll('\\', '/');
  const segments = portableRelative.split('/').map((segment) => segment.toLowerCase());
  const first = segments[0].toLowerCase();
  if (excludedRoots.has(first) || first === 'dist' || first === 'out') return true;
  if (first === 'node_modules' && segments[1] === '.bin') return true;
  if (first === 'docs') return portableRelative !== 'docs' && !/^docs\/THIRD_PARTY_NOTICES\.md$/iu.test(portableRelative);
  return ['.gitignore', '.gitattributes', '.npmrc', 'agents.md', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']
    .includes(portableRelative.toLowerCase());
}

export function getElectronPackagedAsarPath(bundleDirectory, platform) {
  if (typeof bundleDirectory !== 'string' || !path.isAbsolute(bundleDirectory)) {
    throw new TypeError('Electron bundle directory must be absolute.');
  }
  if (!supportedPlatforms.has(platform)) throw new RangeError('Electron packaging platform is unsupported.');
  return platform === 'darwin'
    ? path.join(bundleDirectory, 'Ataraxia.app', 'Contents', 'Resources', 'app.asar')
    : path.join(bundleDirectory, 'resources', 'app.asar');
}

export function createElectronPackagingOptions({ root, outputDirectory, platform, arch, electronZipDir } = {}) {
  if (typeof root !== 'string' || !path.isAbsolute(root)
      || typeof outputDirectory !== 'string' || !path.isAbsolute(outputDirectory)) {
    throw new TypeError('Electron packaging requires absolute source and output directories.');
  }
  const normalizedRoot = path.resolve(root);
  const normalizedOutput = path.resolve(outputDirectory);
  const distributionRoot = path.join(normalizedRoot, 'dist');
  if (path.dirname(normalizedOutput) !== distributionRoot) {
    throw new RangeError('Electron package output must be a direct child of the dedicated dist directory.');
  }
  if (!supportedPlatforms.has(platform)) throw new RangeError('Electron packaging platform is unsupported.');
  if (!supportedArchitectures.has(arch)) throw new RangeError('Electron packaging architecture is unsupported.');
  if (electronZipDir !== undefined && (typeof electronZipDir !== 'string' || !path.isAbsolute(electronZipDir))) {
    throw new TypeError('Electron ZIP cache directory must be absolute.');
  }
  return {
    dir: normalizedRoot,
    out: normalizedOutput,
    name: 'Ataraxia',
    executableName: 'Ataraxia',
    platform,
    arch,
    ...(electronZipDir ? { electronZipDir: path.resolve(electronZipDir) } : {}),
    asar: true,
    prune: true,
    overwrite: false,
    ...(platform === 'win32' ? { icon: path.join(normalizedRoot, 'assets', 'branding', 'ataraxia-app-icon.ico') } : {}),
    ignore: (candidate) => shouldIgnoreElectronPackagePath(normalizedRoot, candidate),
  };
}
