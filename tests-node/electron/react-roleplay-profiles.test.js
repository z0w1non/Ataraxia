import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFile } from 'node:fs/promises';
import { RoleplayProfilePanel, RoleplaySelectionOptions, RoleplayEditorFields, RoleplayDialogHeader, RoleplayDialogActions } from '../../src/electron/react-roleplay-profiles.js';

test('設定の名前はアイコンの有無にかかわらず同じ幅の領域の後に置く', async () => {
  const html = renderToStaticMarkup(createElement(RoleplayProfilePanel, {
    profiles: [
      { id: 'with', kind: 'persona', name: '画像あり', has_icon: true },
      { id: 'without', kind: 'persona', name: '画像なし', has_icon: false },
    ],
    translate: String, loadIcon() {}, onAdd() {}, onEdit() {}, onRemove() {},
  }));
  for (const [id, name] of [['with', '画像あり'], ['without', '画像なし']]) {
    const row = html.split(`data-roleplay-id="${id}"`)[1].split('data-roleplay-id=')[0];
    assert.match(row, /<span class="roleplay-profile-icon-slot" aria-hidden="true"><img class="roleplay-profile-icon"/u);
    assert.ok(row.includes(`<span class="roleplay-profile-name">${name}</span>`));
  }
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.roleplay-profile-icon-slot\s*\{[^}]*flex:\s*0 0 2\.5rem/u);
  assert.match(css, /\.roleplay-profile-name\s*\{[^}]*flex:\s*1/u);
});

test('ロールプレイ一覧は種別ごとの追加・編集・削除を表示する', () => {
  const calls = [];
  const props = { profiles: [{ id: 'p1', kind: 'persona', name: '名前' }], translate: String,
    onAdd: (...args) => calls.push(args), onEdit: (...args) => calls.push(args), onRemove: (...args) => calls.push(args),
    onDuplicate: (...args) => calls.push(args) };
  const sections = RoleplayProfilePanel(props);
  assert.equal(sections.length, 2);
  const html = renderToStaticMarkup(createElement(RoleplayProfilePanel, props));
  assert.match(html, /data-roleplay-kind="persona"/);
  assert.match(html, /data-roleplay-id="p1"/);
  assert.match(html, /data-icon="add"/);
  assert.match(html, /data-roleplay-duplicate=""/);
  assert.match(html, /data-icon="edit-last"[^>]*>編集</u);
  assert.match(html, /data-icon="copy"[^>]*>複製</u);
  const persona = html.split('data-roleplay-kind="persona"')[1].split('</fieldset>')[0];
  assert.ok(persona.indexOf('data-roleplay-id="p1"') < persona.indexOf('data-roleplay-add=""'));
});

test('設定画面の編集と複製はそれぞれの SVG を参照する', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  for (const icon of ['edit-last', 'copy', 'dialog-file', 'remove-attachment']) {
    assert.match(css, new RegExp(`button\\[data-icon="${icon}"\\]\\s*\\{\\s*--ui-action-mask: url\\("[^"]*/${icon}\\.svg"\\)`, 'u'));
    await readFile(new URL(`../../assets/ui-icons/${icon}.svg`, import.meta.url));
  }
});

test('選択肢は未選択を含み変更された識別子を通知する', () => {
  const calls = [];
  const props = { kind: 'persona', profiles: [{ id: 'p1', kind: 'persona', name: '名前' }],
    selected: 'p1', translate: String, onSelect: (...args) => calls.push(args) };
  const rows = RoleplaySelectionOptions(props);
  assert.equal(rows.length, 2);
  const radio = rows[1].props.children[0];
  assert.equal(radio.props.defaultChecked, true);
  radio.props.onChange({ currentTarget: { checked: true, value: 'p1' } });
  assert.deepEqual(calls, [['persona', 'p1']]);
});

test('編集欄は既存値と入力制限、保存操作を表示する', () => {
  const html = renderToStaticMarkup(createElement('form', null, createElement(RoleplayEditorFields, {
    profile: { name: '名前', description: '説明', has_icon: true }, translate: String,
    onChoose() {}, onCrop() {}, onClear() {}, onCancel() {},
  })));
  assert.match(html, /maxlength="200"/i);
  assert.match(html, /maxlength="32768"/i);
  assert.match(html, /data-roleplay-save=""/);
  assert.match(html, /data-roleplay-name=""/);
});

test('確認操作は見出しと操作名を関連付ける', () => {
  const header = renderToStaticMarkup(createElement(RoleplayDialogHeader, {
    id: 'title', title: '確認', closeLabel: '閉じる', onClose() {},
  }));
  const actions = renderToStaticMarkup(createElement(RoleplayDialogActions, {
    actions: [{ id: 'confirm', label: '保存', icon: 'save', disabled: true, onClick() {} }],
  }));
  assert.match(header, /<h3 id="title">確認<\/h3>/);
  assert.match(actions, /data-roleplay-action="confirm"/);
  assert.match(actions, /disabled=""/);
});
