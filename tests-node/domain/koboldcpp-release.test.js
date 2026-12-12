import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveKoboldCppReleaseAsset } from '../../src/domain/koboldcpp-release.js';

const release = { tag_name: 'v1.2.3', assets: [
  { name: 'koboldcpp.exe', browser_download_url: 'https://github.com/LostRuins/koboldcpp/releases/download/v1/koboldcpp.exe', digest: `sha256:${'a'.repeat(64)}` },
  { name: 'koboldcpp-linux-x64-nocuda', browser_download_url: 'https://github.com/LostRuins/koboldcpp/releases/download/v1/koboldcpp-linux-x64-nocuda', digest: `sha256:${'b'.repeat(64)}` },
  { name: 'koboldcpp-mac-arm64', browser_download_url: 'https://github.com/LostRuins/koboldcpp/releases/download/v1/koboldcpp-mac-arm64', digest: `sha256:${'c'.repeat(64)}` },
] };

test('selects exact official asset for supported OS, architecture and requested build', () => {
  assert.equal(resolveKoboldCppReleaseAsset(release, { platform: 'win32', arch: 'x64', build: 'cuda' }).name, 'koboldcpp.exe');
  assert.equal(resolveKoboldCppReleaseAsset(release, { platform: 'linux', arch: 'x64', build: 'nocuda' }).name, 'koboldcpp-linux-x64-nocuda');
  assert.equal(resolveKoboldCppReleaseAsset(release, { platform: 'darwin', arch: 'arm64', build: 'auto' }).name, 'koboldcpp-mac-arm64');
});

test('covers every supported KoboldCpp platform, architecture, and build asset mapping', () => {
  const mappings = [
    ['win32', 'x64', 'cuda', 'koboldcpp.exe'],
    ['win32', 'x64', 'nocuda', 'koboldcpp-nocuda.exe'],
    ['win32', 'x64', 'oldpc', 'koboldcpp-oldpc.exe'],
    ['linux', 'x64', 'cuda', 'koboldcpp-linux-x64'],
    ['linux', 'x64', 'nocuda', 'koboldcpp-linux-x64-nocuda'],
    ['linux', 'x64', 'oldpc', 'koboldcpp-linux-x64-oldpc'],
    ['darwin', 'arm64', 'auto', 'koboldcpp-mac-arm64'],
    ['darwin', 'arm64', 'cuda', 'koboldcpp-mac-arm64'],
    ['darwin', 'arm64', 'nocuda', 'koboldcpp-mac-arm64'],
    ['darwin', 'arm64', 'oldpc', 'koboldcpp-mac-arm64'],
  ];
  const names = [...new Set(mappings.map(([, , , name]) => name))];
  const matrixRelease = { tag_name: 'v2.0.0', assets: names.map((name, index) => ({
    name,
    browser_download_url: `https://github.com/LostRuins/koboldcpp/releases/download/v2/${name}`,
    digest: `sha256:${String(index + 1).padStart(64, '0')}`,
  })) };

  for (const [platform, arch, build, expectedName] of mappings) {
    const selected = resolveKoboldCppReleaseAsset(matrixRelease, { platform, arch, build });
    assert.equal(selected.name, expectedName, `${platform}/${arch}/${build}`);
    assert.equal(selected.sha256, matrixRelease.assets.find(({ name }) => name === expectedName).digest.slice(7));
  }
});

test('rejects automatic and unavailable builds before any platform asset can be selected', () => {
  for (const target of [
    { platform: 'win32', arch: 'x64', build: 'auto' },
    { platform: 'linux', arch: 'x64', build: 'auto' },
    { platform: 'win32', arch: 'arm64', build: 'cuda' },
    { platform: 'linux', arch: 'arm64', build: 'nocuda' },
    { platform: 'darwin', arch: 'x64', build: 'oldpc' },
    { platform: 'freebsd', arch: 'x64', build: 'cuda' },
  ]) assert.throws(() => resolveKoboldCppReleaseAsset(release, target), undefined, JSON.stringify(target));
});

test('rejects unavailable platform/build combinations and non-release archives', () => {
  assert.throws(() => resolveKoboldCppReleaseAsset(release, { platform: 'darwin', arch: 'x64', build: 'cuda' }));
  assert.throws(() => resolveKoboldCppReleaseAsset(release, { platform: 'linux', arch: 'arm64', build: 'cuda' }));
  assert.throws(() => resolveKoboldCppReleaseAsset({ ...release, assets: [{ name: 'Source code (zip)', browser_download_url: 'https://github.com/source.zip', digest: `sha256:${'d'.repeat(64)}` }] }, { platform: 'win32', arch: 'x64', build: 'cuda' }));
});

test('rejects missing checksum, malformed checksum and unsafe download URL', () => {
  for (const asset of [
    { ...release.assets[0], digest: undefined },
    { ...release.assets[0], digest: 'sha256:123' },
    { ...release.assets[0], browser_download_url: 'http://github.com/file' },
    { ...release.assets[0], browser_download_url: 'https://user:pass@github.com/file' },
    { ...release.assets[0], browser_download_url: 'https://attacker.invalid/file' },
  ]) assert.throws(() => resolveKoboldCppReleaseAsset({ ...release, assets: [asset] }, { platform: 'win32', arch: 'x64', build: 'cuda' }));
});
