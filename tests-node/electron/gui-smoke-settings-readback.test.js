import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { inspectApplicationConfiguration } from '../../src/electron/gui-smoke-application-configuration.js';
import { createGuiObservedWait, waitForGuiSmokeState } from '../../src/electron/gui-smoke-state-wait.js';
import { settingsDraftGroup } from '../../src/electron/settings-draft-groups.js';

// 設定画面の操作と保存境界だけを再現し、実際のスモーク関数を実行する。
function settingsHarness({ corruptReset = false } = {}) {
  const fields = [
    ['project-name', 'SyntheticProject'], ['resources-root', 'SyntheticRoot'], ['resources-user', 'SyntheticUser'],
    ['interface-language', 'Japanese'], ['user-output-language', 'Japanese'], ['json-retry-limit', 2],
    ['workflow-budget-enabled', true], ['workflow-budget-calls', 3], ['workflow-budget-tokens', 4],
    ['workflow-budget-time', 5], ['context-enabled', true], ['context-trigger', 6], ['context-target', 7],
    ['context-role', 'role'], ['llm-input-format', 'json'], ['json-pretty', true], ['json-indent', 2],
    ['workflow-max-roles', 3],
    ['stream-fade', true], ['stream-interval', 20], ['stream-fade-duration', 120],
  ];
  const state = { api_type: 'openai', model_storage_directory: '', koboldcpp: { startup_parameters: [] }, gui: {} };
  const nodes = new Map(), events = [], submissions = [], rows = [];
  let reads = 0;
  const document = { activeElement: null, querySelectorAll: () => rows, getElementById: (id) => nodes.get(id),
    querySelector: (selector) => nodes.get(selector.slice(1)) };
  const add = (id, extra = {}) => {
    const node = { id, value: '', disabled: false, parentElement: null, validity: { valid: true },
      getClientRects: () => [1], getAttribute: () => null, matches: () => true, closest: () => null,
      click() {}, dispatchEvent() {}, ...extra };
    nodes.set(id, node);
    return node;
  };
  for (const [suffix, value] of fields) {
    const id = 'config-' + suffix;
    const path = ({ 'stream-fade': 'gui.stream_fade_enabled', 'stream-interval': 'gui.stream_interval_ms',
      'stream-fade-duration': 'gui.stream_fade_ms' })[suffix] ?? suffix.replaceAll('-', '_');
    const target = path.startsWith('gui.') ? state.gui : state;
    const key = path.startsWith('gui.') ? path.slice(4) : path;
    target[key] = value;
    const node = add(id, { dataset: { configPath: path }, type: typeof value === 'boolean' ? 'checkbox'
      : typeof value === 'number' ? 'number' : 'text', value: String(value), checked: value === true });
    if (suffix === 'stream-interval') { node.step = '5'; node.max = '100'; }
    if (suffix === 'stream-fade-duration') { node.step = '10'; node.max = '500'; }
    node.options = ['Japanese', 'English'].map((language) => ({ value: language, textContent: language }));
    node.dispatchEvent = (event) => {
      if (event.type !== 'change') return;
      if (node.dataset.settingsDraftGroup) return;
      events.push(id);
      submissions.push({ id, value: node.value });
      const value = node.type === 'checkbox' ? node.checked : node.type === 'number' ? Number(node.value) : node.value;
      if (value === '../synthetic' || id === 'config-json-indent' && value === 9
          || id === 'config-stream-interval' && value === 11
          || id === 'config-stream-fade-duration' && value === 51) {
        node.value = String(target[key]);
        return;
      }
      target[key] = value;
    };
    if (suffix.endsWith('language')) {
      const search = add(id + '-search');
      search.dispatchEvent = (event) => {
        if (event.type === 'change') { node.value = search.value; node.dispatchEvent(event); }
      };
    }
  }
  const status = add('application-config-status', { textContent: '確認' });
  const storage = add('config-model-storage-directory', { value: '', dispatchEvent(event) {
    if (event.type === 'change') state.model_storage_directory = storage.value;
  } });
  add('model-storage-choose', { click() {
    storage.value = 'C:\\SyntheticModels';
    storage.dispatchEvent(new Event('change'));
  } });
  add('config-file-location', { textContent: 'C:\\SyntheticConfig\\config.json' });
  add('project-status', { textContent: status.textContent });
  add('operation-toast-container', { hidden: false });
  const review = add('settings-change-review', { open: false });
  const reviewItems = Object.fromEntries(['current', 'next', 'default', 'scope', 'reset', 'cancel']
    .map((key) => [key, { textContent: key === 'scope' ? '全体' : '' }]));
  reviewItems.current.textContent = state.project_name;
  reviewItems.default.textContent = 'DefaultProject';
  reviewItems.reset.click = () => { reviewItems.next.textContent = reviewItems.default.textContent; };
  reviewItems.cancel.click = () => { review.open = false; nodes.get('config-project-name').value = state.project_name; };
  review.querySelector = (selector) => reviewItems[selector.match(/"([^"]+)"/u)[1]];
  const reset = add('config-reset-dialog', { open: false });
  const cancel = add('config-reset-cancel', { click() {
    reset.open = false;
    if (corruptReset) state.project_name = 'UnexpectedMutation';
  } });
  add('config-reset-open', { click() { reset.open = true; document.activeElement = cancel; } });
  add('model-profile-protocol', { value: 'koboldcpp' });
  const parameters = add('koboldcpp-startup-parameters', { value: JSON.stringify([], null, 2) });
  parameters.getAttribute = (key) => key === 'data-config-format' ? 'json' : null;
  parameters.dispatchEvent = (event) => {
    if (event.type === 'change') {
      events.push(parameters.id);
      submissions.push({ id: parameters.id, value: parameters.value });
      parameters.value = JSON.stringify(state.koboldcpp.startup_parameters, null, 2);
    }
  };
  add('startup-parameter-save', { click() { parameters.dispatchEvent(new Event('change')); } });
  const groupStatuses = new Map();
  for (const node of [...nodes.values()].filter(item => item.dataset?.configPath || item === parameters || item === storage)) {
    if (!node.dataset) node.dataset = {};
    const path = node.dataset.configPath ?? (node === parameters ? 'koboldcpp.startup_parameters' : 'model_storage_directory');
    const group = settingsDraftGroup(path, node.type ?? 'text');
    if (!group) continue;
    node.dataset.settingsDraftGroup = group;
    if (!groupStatuses.has(group)) groupStatuses.set(group, { textContent: '' });
    const status = groupStatuses.get(group);
    const getValue = () => path.split('.').reduce((value, key) => value?.[key], state);
    const restore = () => {
      const value = getValue();
      if (node.type === 'checkbox') node.checked = value;
      else node.value = node === parameters ? JSON.stringify(value, null, 2) : String(value ?? '');
      node.validity.valid = true;
    };
    const commit = () => {
      let value;
      if (node === parameters) { events.push(node.id); submissions.push({ id: node.id, value: node.value }); }
      try { value = node === parameters ? JSON.parse(node.value) : node.type === 'checkbox' ? node.checked
        : node.type === 'number' ? Number(node.value) : node.value; } catch { status.textContent = '失敗'; return; }
      if (JSON.stringify(value) === JSON.stringify(getValue())) return;
      if (node !== parameters) { events.push(node.id); submissions.push({ id: node.id, value: node.value }); }
      node.validity.valid = !(value === '../synthetic' || node.id === 'config-json-indent' && value === 9
        || node.id === 'config-stream-interval' && value === 11 || node.id === 'config-stream-fade-duration' && value === 51);
      if (!node.validity.valid || node === parameters && value[0]?.name === 'model') { status.textContent = '失敗'; return; }
      const keys = path.split('.'); const key = keys.pop();
      const target = keys.reduce((object, part) => object[part] ??= {}, state);
      target[key] = value; status.textContent = '保存';
    };
    rows.push({ dataset: { settingsDraftGroup: group }, querySelector: () => status,
      querySelectorAll: () => [{ click: commit }, { click: restore }] });
  }
  for (const id of new Set(rows.map(row => row.dataset.settingsDraftGroup))) {
    const members = rows.filter(row => row.dataset.settingsDraftGroup === id);
    if (members.length < 2) continue;
    const first = members[0];
    const originalActions = first.querySelectorAll();
    first.querySelectorAll = () => [0, 1].map(index => ({ click() {
      for (const member of members) if (member !== first) member.querySelectorAll()[index].click();
      originalActions[index].click();
    } }));
  }
  const unsaved = add('settings-unsaved-dialog', { open: false });
  add('settings-panel', { hidden: false });
  const closeListeners = [];
  unsaved.addEventListener = (name, fn) => { if (name === 'close') closeListeners.push(fn); };
  const appTab = add('settings-tab-application', { selected: true });
  const displayTab = add('settings-tab-display', { selected: false });
  let pendingTab;
  for (const tab of [appTab, displayTab]) {
    tab.getAttribute = () => String(tab.selected);
    tab.click = () => {
      if (nodes.get('config-project-name').value !== state.project_name) { unsaved.open = true; pendingTab = tab; return; }
      appTab.selected = tab === appTab; displayTab.selected = tab === displayTab;
    };
  }
  for (const action of ['cancel', 'discard', 'save']) add('settings-unsaved-' + action, { click() {
    const row = rows.find(item => item.dataset.settingsDraftGroup === 'project_name');
    if (action === 'discard') row.querySelectorAll()[1].click();
    if (action === 'save') row.querySelectorAll()[0].click();
    if (action !== 'cancel') { appTab.selected = pendingTab === appTab; displayTab.selected = pendingTab === displayTab; }
    unsaved.open = false; closeListeners.splice(0).forEach(fn => fn());
  } });
  const window = { ataraxia: { configuration: {
    get: async () => { reads++; return structuredClone(state); }, getDefault: async () => 'DefaultProject',
    set: async (id, value) => { submissions.push({ id, value }); throw new TypeError('Invalid API type'); },
  } } };
  const run = vm.runInNewContext('(' + inspectApplicationConfiguration.toString() + ')',
    { window, document, Event, Date, setTimeout });
  return { run: () => run(createGuiObservedWait(waitForGuiSmokeState, { root: null, Observer: null })),
    state, events, submissions, reads: () => reads };
}

test('設定スモークは保存と復元、初期化取消、不正入力の拒否を実際に確認する', async () => {
  const harness = settingsHarness();
  const before = structuredClone(harness.state);
  const result = await harness.run();
  assert.equal(result.passed, true, JSON.stringify(result));
  assert.equal(result.resetCancelledUnchanged, true);
  assert.equal(result.apiTypeRejected, true);
  assert.equal(result.directChangeNoDialog, true);
  assert.equal(result.directChangeSaved, true);
  assert.equal(result.directChangeRestored, true);
  assert.equal(result.fields.length, 22);
  for (const id of ['config-context-role', 'config-workflow-max-roles']) {
    assert.ok(result.fields.some((field) => field.id === id && field.saved && field.restored));
  }
  assert.equal(result.fields.find((field) => field.id === 'config-project-name').rejected, true);
  assert.equal(result.fields.find((field) => field.id === 'koboldcpp-startup-parameters').rejected, true);
  assert.deepEqual(harness.state, before);
  assert.ok(harness.reads() <= 75, '保存・復元と画面移動の確認以外の不要な再読取を増やさない');
  assert.equal(harness.events.filter((id) => id === 'koboldcpp-startup-parameters').length, 2);
  for (const id of ['config-project-name', 'config-resources-user']) {
    assert.ok(harness.submissions.some((entry) => entry.id === id && entry.value === '../synthetic'));
  }
  assert.ok(harness.submissions.some((entry) => entry.id === 'api_type' && entry.value === 'invalid-synthetic-api'));
  const parameters = harness.submissions.filter((entry) => entry.id === 'koboldcpp-startup-parameters');
  assert.equal(parameters[0].value, '{');
  assert.equal(JSON.parse(parameters[1].value)[0].name, 'model');
});

test('初期化取消が保存状態を変えた場合は設定スモークを成功にしない', async () => {
  const result = await settingsHarness({ corruptReset: true }).run();
  assert.equal(result.resetCancelledUnchanged, false);
  assert.equal(result.passed, false);
});
