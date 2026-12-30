import { randomUUID } from 'node:crypto';
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 実モデルの対比較中に作業ツリーが変わっても、同一条件のコピーで評価する。
const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(workspace, 'runtime', 'evaluation-snapshots');
const marker = '.ataraxia-evaluation-snapshot';
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

async function regularTree(directory, visit) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const item = path.join(directory, entry.name);
    const info = await lstat(item);
    if (info.isSymbolicLink()) throw new Error('Snapshot links are forbidden.');
    if (info.isDirectory()) await regularTree(item, visit);
    else if (info.isFile()) await visit(item);
    else throw new Error('Unsupported snapshot entry.');
  }
}

async function checkedRoot() {
  await mkdir(root, { recursive: true });
  if ((await lstat(path.dirname(root))).isSymbolicLink() || (await lstat(root)).isSymbolicLink()
      || path.relative(await realpath(workspace), await realpath(root)) !== path.join('runtime', 'evaluation-snapshots')) {
    throw new Error('Unexpected snapshot root.');
  }
}

async function createSnapshot() {
  await checkedRoot();
  const id = randomUUID(), target = path.join(root, id);
  await mkdir(target);
  await writeFile(path.join(target, marker), id, { flag: 'wx' });
  const copy = async file => {
    if (!(await lstat(file)).isFile() || (await lstat(file)).isSymbolicLink()) throw new Error('Invalid snapshot source.');
    const destination = path.join(target, path.relative(workspace, file));
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(file, destination);
  };
  for (const directory of ['src', 'scripts', 'tests-node/support', 'tests-node/test-infrastructure', 'data/default-user/sysprompt']) {
    await regularTree(path.join(workspace, directory), copy);
  }
  const data = path.join(workspace, 'tests', 'data');
  for (const entry of await readdir(data, { withFileTypes: true })) {
    if (entry.isFile() && /^core-workflow-[\w-]+\.json$/u.test(entry.name)) await copy(path.join(data, entry.name));
  }
  await regularTree(path.join(data, 'core-reviews'), copy);
  for (const name of ['package.json', 'config.json']) await copy(path.join(workspace, name));
  await mkdir(path.join(target, 'runtime'));
  return { id, directory: target };
}

async function removeSnapshot(id) {
  if (!idPattern.test(id ?? '')) throw new Error('Invalid snapshot ID.');
  await checkedRoot();
  const target = path.join(root, id);
  if ((await lstat(target)).isSymbolicLink() || path.relative(await realpath(root), await realpath(target)) !== id
      || (await readFile(path.join(target, marker), 'utf8')) !== id) throw new Error('Snapshot ownership mismatch.');
  await regularTree(target, async () => {});
  await rm(target, { recursive: true });
  return { removed: id };
}

const [operation, id] = process.argv.slice(2);
if (operation !== 'create' && operation !== 'remove') throw new Error('Specify create or remove and an owned snapshot ID.');
console.log(JSON.stringify(operation === 'create' ? await createSnapshot() : await removeSnapshot(id)));
