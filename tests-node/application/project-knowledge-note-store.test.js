import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectKnowledgeNoteStore } from '../../src/application/project-knowledge-note-store.js';

function setup({ catalog, linked = false, outside = false } = {}) {
  const files = new Map(catalog ? [['/projects/Alpha/knowledge-notes.json', catalog]] : []);
  const calls = [];
  const fileSystem = {
    async listDirectories() { return [{ name: 'Alpha', isDirectory: true, isSymbolicLink: false }]; },
    async inspectPath(target) {
      if (target === '/projects/Alpha') return { isDirectory: true, isFile: false, isSymbolicLink: false, size: 0 };
      return files.has(target) ? { isDirectory: false, isFile: true, isSymbolicLink: linked,
        size: Buffer.byteLength(JSON.stringify(files.get(target))) } : null;
    },
    async readJson(target) { return structuredClone(files.get(target)); },
    async writeJsonAtomically(target, value) { calls.push(target); files.set(target, structuredClone(value)); },
  };
  const paths = { resolveProjectPath: (root, name) => `${root}/${name}`,
    resolveProjectKnowledgeNotesPath: (root, name) => `${root}/${name}/knowledge-notes.json`,
    isWithinDirectory: (root, target) => !outside && target.startsWith(`${root}/`), };
  return { files, calls, store: createProjectKnowledgeNoteStore({ root: '/projects', fileSystem, paths }) };
}

test('returns a validated empty catalog for projects without knowledge notes and saves a bounded catalog', async () => {
  const { store, files, calls } = setup();
  assert.deepEqual(await store.getCatalog('Alpha'), { schema_version: 1, scan_depth: 1,
    recursive_scan_enabled: false, max_recursion_steps: 2, notes: [] });
  const catalog = { schema_version: 1, scan_depth: 1, recursive_scan_enabled: false, max_recursion_steps: 2,
    notes: [{ id: 'note', title: 'Fixture', content: 'Reference', source: 'test', keywords: ['trigger'],
      secondary_keywords: [], regex_keywords: [], secondary_regex_keywords: [], selective_logic: 'and_any',
      case_sensitive: false, match_whole_words: false, exclude_recursion: false, prevent_recursion: false, enabled: true }] };
  await store.saveCatalog('Alpha', catalog);
  assert.deepEqual(await store.getCatalog('Alpha'), { ...catalog, notes: catalog.notes.map((entry) => ({ ...entry, scan_depth: null })) });
  assert.equal(calls.length, 1);
  assert.equal(files.has('/projects/Alpha/knowledge-notes.json'), true);
});

test('rejects unsafe project names, linked catalog paths and catalogs outside the project', async () => {
  const { store } = setup();
  await assert.rejects(store.getCatalog('../Alpha'), { code: 'PROJECT_NAME_INVALID' });
  const linked = setup({ catalog: { schema_version: 1 }, linked: true });
  await assert.rejects(linked.store.getCatalog('Alpha'), { code: 'KNOWLEDGE_CATALOG_INVALID' });
  const outside = setup({ outside: true });
  await assert.rejects(outside.store.getCatalog('Alpha'), { code: 'UNSAFE_KNOWLEDGE_PATH' });
});
