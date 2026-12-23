import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { initializeOpenApiUi } from '../../src/electron/openapi-ui.js';
import { reactRendererStub } from '../support/react-renderer-stub.js';

async function createCredentialDialogFixture() {
  const document = new EventTarget();
  const controls = new Map();
  document.activeElement = null;
  document.querySelector = (selector) => {
    if (!controls.has(selector)) controls.set(selector, createControl());
    return controls.get(selector);
  };
  function createControl() {
    return Object.assign(new EventTarget(), {
      ownerDocument: document, value: '', disabled: false, open: false, isConnected: true,
      classList: { add() {} }, append() {}, replaceChildren() {},
      focus() { document.activeElement = this; },
      showModal() { this.open = true; },
      close() { this.open = false; this.dispatchEvent(new Event('close')); },
      click() { if (!this.disabled) this.dispatchEvent(new Event('click')); },
    });
  }
  document.createElement = createControl;
  const get = (name) => document.querySelector('#openapi-' + name);
  get('credential-scheme').value = 'apiKey';
  let stored = true;
  let failure = false;
  const deletions = [];
  const bridge = { openApi: {
    async listServers() { return [{ id: 'local', name: 'Local', enabled: true }]; },
    async getCredentialStatus() { return { stored }; },
    async deleteCredential(server, scheme) {
      deletions.push([server, scheme]);
      if (failure) throw new Error('synthetic failure');
      stored = false;
    },
  } };
  await initializeOpenApiUi(document, bridge, undefined, reactRendererStub);
  await nextTurn();
  // select の初期選択を簡易 DOM に反映する。
  get('server-select').value = 'local';
  get('credential-scheme').dispatchEvent(new Event('change'));
  await nextTurn();
  return { document, get, deletions, failDeletion() { failure = true; } };
}

test('資格情報削除の取消は起点へ戻り、削除を実行しない', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { document, get, deletions } = await createCredentialDialogFixture();
  const opener = get('credential-delete');
  opener.focus();
  opener.click();
  assert.equal(get('credential-delete-dialog').open, true);
  assert.equal(document.activeElement, get('credential-delete-cancel'));
  get('credential-delete-cancel').click();
  t.mock.timers.tick(750);
  assert.equal(document.activeElement, opener);
  assert.deepEqual(deletions, []);
});

test('資格情報削除成功後は無効になった起点から認証スキーム欄へ移る', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { document, get, deletions } = await createCredentialDialogFixture();
  const opener = get('credential-delete');
  opener.focus();
  opener.click();
  get('credential-delete-confirm').click();
  await nextTurn();
  assert.deepEqual(deletions, [['local', 'apiKey']]);
  assert.equal(get('credential-delete-dialog').open, false);
  assert.equal(opener.disabled, true);
  assert.equal(document.activeElement, get('credential-scheme'));
  t.mock.timers.tick(750);
  assert.equal(document.activeElement, get('credential-scheme'));
});

test('削除失敗時はダイアログを維持し再操作を許す', async () => {
  const { document, get, failDeletion } = await createCredentialDialogFixture();
  failDeletion();
  get('credential-delete').click();
  get('credential-delete-confirm').click();
  await nextTurn();
  assert.equal(get('credential-delete-dialog').open, true);
  assert.equal(get('credential-delete-confirm').disabled, false);
  assert.equal(get('credential-delete-cancel').disabled, false);
  assert.equal(document.activeElement, get('credential-delete-cancel'));
  assert.match(get('credential-delete-status').textContent, /削除できません/u);
});
