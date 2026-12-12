import { lstat, readdir, readFile, realpath, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isOwnedLayoutEvidencePair, planEvidenceRetention } from '../src/domain/evidence-retention.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const cliArguments = process.argv.slice(2);
const applyChanges = cliArguments.includes('--apply');
const listAll = cliArguments.includes('--list');
const allowedSourceExtensions = new Set(['.md', '.txt', '.js', '.cjs', '.mjs', '.ps1', '.json', '.yml', '.yaml']);
const sourceRoots = ['docs', 'tests', 'tests-node', 'scripts', 'src', '.github'];
const protectedDirectories = new Set(['.git', 'node_modules', 'evidence']);

async function collectSourceFiles(directory, result = []) {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error?.code === 'ENOENT') return result; throw error; }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!protectedDirectories.has(entry.name)) await collectSourceFiles(filePath, result);
    } else if (entry.isFile() && allowedSourceExtensions.has(path.extname(entry.name).toLowerCase())) {
      result.push(filePath);
    }
  }
  return result;
}

async function collectReferencedNames() {
  const sourcePaths = [path.join(repositoryRoot, 'README.md'), path.join(repositoryRoot, 'package.json')];
  for (const name of sourceRoots) sourcePaths.push(...await collectSourceFiles(path.join(repositoryRoot, name)));
  const referenced = new Set();
  let evidenceNames = [];
  try {
    evidenceNames = (await readdir(evidenceDirectory, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && !entry.isSymbolicLink()).map((entry) => entry.name);
  } catch (error) { if (error?.code !== 'ENOENT') throw error; }
  for (const sourcePath of sourcePaths) {
    const info = await lstat(sourcePath);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 8_388_608) continue;
    const text = await readFile(sourcePath, 'utf8');
    for (const name of evidenceNames) if (text.includes(name)) referenced.add(name);
  }
  return referenced;
}

let evidenceRootRealPath;
let entries = [];
try {
  const evidenceRootInfo = await lstat(evidenceDirectory);
  if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) {
    throw new TypeError('Evidence directory must be a real directory.');
  }
  evidenceRootRealPath = await realpath(evidenceDirectory);
  entries = await readdir(evidenceDirectory, { withFileTypes: true });
} catch (error) { if (error?.code !== 'ENOENT') throw error; }
const referencedNames = await collectReferencedNames();
const explicitlyRetainedNames = new Set();
if (process.env.ATARAXIA_KEEP_TEST_EVIDENCE === '1') {
  for (const entry of entries) {
    if (entry.isFile() && !entry.isSymbolicLink()) explicitlyRetainedNames.add(entry.name);
  }
}
const plan = planEvidenceRetention({
  files: entries.map((entry) => ({ name: entry.name, isFile: entry.isFile(), isSymbolicLink: entry.isSymbolicLink() })),
  pathApi: path,
  referencedNames,
  explicitlyRetainedNames,
});

const deleted = [];
if (applyChanges) {
  const removablePaths = [];
  for (const name of plan.removable) {
    const targetPath = path.resolve(evidenceDirectory, name);
    if (path.dirname(targetPath) !== evidenceDirectory || await realpath(path.dirname(targetPath)) !== evidenceRootRealPath) {
      throw new TypeError(`Evidence cleanup target escaped its root: ${name}`);
    }
    const info = await lstat(targetPath);
    if (!info.isFile() || info.isSymbolicLink()) throw new TypeError(`Evidence cleanup target is no longer a regular file: ${name}`);
    removablePaths.push({ name, targetPath });
  }
  const layoutArtifactPattern = /^electron-layout-[0-9a-f]{32}-[a-z0-9-]+\.png(?:\.owner)?$/u;
  for (const name of plan.removable.filter((item) => layoutArtifactPattern.test(item))) {
    const imageName = name.endsWith('.owner') ? name.slice(0, -'.owner'.length) : name;
    const ownerName = `${imageName}.owner`;
    const imagePath = path.resolve(evidenceDirectory, imageName);
    const ownerPath = path.resolve(evidenceDirectory, ownerName);
    const imageInfo = await lstat(imagePath);
    const ownerInfo = await lstat(ownerPath);
    if (!imageInfo.isFile() || imageInfo.isSymbolicLink() || !ownerInfo.isFile() || ownerInfo.isSymbolicLink()
        || !isOwnedLayoutEvidencePair(imageName, ownerName, await readFile(ownerPath, 'utf8'))
        || !plan.removable.includes(imageName) || !plan.removable.includes(ownerName)) {
      throw new TypeError(`Layout evidence owner marker did not match its complete artifact pair: ${name}`);
    }
  }
  for (const { name, targetPath } of removablePaths) {
    await unlink(targetPath);
    deleted.push(name);
  }
  try { await rmdir(evidenceDirectory); }
  catch (error) { if (error?.code !== 'ENOTEMPTY' && error?.code !== 'ENOENT') throw error; }
}

process.stdout.write(`${JSON.stringify({ mode: applyChanges ? 'apply' : 'dry-run', removable_count: plan.removable.length,
  referenced_count: plan.retainedReferenced.length, explicit_count: plan.retainedExplicit.length,
  unclassified_count: plan.retainedUnclassified.length, deleted_count: deleted.length,
  deleted_sample: deleted.slice(0, 20), removable_sample: applyChanges || listAll ? undefined : plan.removable.slice(0, 20),
  removable: !applyChanges && listAll ? plan.removable : undefined }, null, 2)}\n`);
