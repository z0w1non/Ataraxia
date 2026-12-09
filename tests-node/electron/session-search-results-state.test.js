import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setSessionSearchResultsBusy } from '../../src/electron/session-search-results-state.js';

function createList() {
  const attributes = new Map();
  return { attributes, setAttribute(name, value) { attributes.set(name, value); } };
}

test('セッション検索はProject一覧と最近Session一覧のbusy状態を同時に設定する', () => {
  const projectList = createList();
  const recentSessionList = createList();
  setSessionSearchResultsBusy({ projectList, recentSessionList }, true);
  assert.equal(projectList.attributes.get('aria-busy'), 'true');
  assert.equal(recentSessionList.attributes.get('aria-busy'), 'true');
  setSessionSearchResultsBusy({ projectList, recentSessionList }, false);
  assert.equal(projectList.attributes.get('aria-busy'), 'false');
  assert.equal(recentSessionList.attributes.get('aria-busy'), 'false');
});

test('busy状態関数は一覧の片方だけ欠ける構成を受け入れない', () => {
  assert.throws(() => setSessionSearchResultsBusy({ projectList: createList() }, true), /Session search result lists/u);
});

test('Rendererは検索開始中に両一覧をbusyとし、最新revisionの完了後だけ解除する', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(source, /beforeSearch\(query\)\s*\{[\s\S]{0,240}setSessionSearchResultsBusy\(\{ projectList, recentSessionList \}, true\)/u);
  const start = source.indexOf('async function applyProjectSessionFilter(');
  const end = source.indexOf('\nfunction renderConversation(', start);
  const operation = source.slice(start, end);
  assert.match(operation, /if \(revision !== searchRevision\) return;[\s\S]{0,220}setSessionSearchResultsBusy\(\{ projectList, recentSessionList \}, true\)/u);
  assert.match(operation, /finally\s*\{\s*if \(revision === searchRevision\)\s*setSessionSearchResultsBusy\(\{ projectList, recentSessionList \}, false\);\s*\}/u);
});
