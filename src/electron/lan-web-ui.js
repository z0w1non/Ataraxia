import { createUiButton, createUiInput } from './ui-control-catalog.js';
import { getLanWebStartConditions } from '../domain/lan-web-start-conditions.js';
import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

const startMessages = {
  LAN_ADDRESS_REQUIRED: '現在利用できる待受アダプターを選択して設定を保存してください。',
  LAN_CERTIFICATE_REQUIRED: 'HTTPSと許可IPの詳細設定で証明書を選択してください。',
  LAN_KEY_REQUIRED: 'HTTPSと許可IPの詳細設定で秘密鍵を選択してください。',
  LAN_ALLOWLIST_REQUIRED: 'HTTPSと許可IPの詳細設定で接続を許可する端末のIPを追加し、有効にして保存してください。',
  LAN_CERTIFICATE_ADDRESS_MISMATCH: '待受IPが変わりました。証明書と秘密鍵を作成し直してください。',
  LAN_TLS_READ_FAILED: '証明書または秘密鍵を読み込めません。ファイルを選択し直してください。',
  LAN_TLS_INVALID: '証明書と秘密鍵を確認してください。対応するPEM形式の組が必要です。',
  LAN_PORT_IN_USE: 'ポートが使用中です。別のポートを設定して保存してください。',
  LAN_BIND_FAILED: '待受アダプターまたはポートに接続できません。ネットワーク設定を確認してください。',
  LAN_STORAGE_FAILED: '公開状態を保存できません。ユーザーデータディレクトリの書き込み権限と空き容量を確認してください。',
  LAN_START_FAILED: 'HTTPS公開を開始できませんでした。診断ログを確認してください。',
};

const operationFailureKeys = Object.freeze({
  status: 'gui_lan_status_failed',
  configure: 'gui_lan_save_failed',
  start: 'gui_lan_start_failed',
  stop: 'gui_lan_stop_failed',
  'choose-certificate': 'gui_lan_certificate_failed',
  'choose-key': 'gui_lan_key_failed',
  'create-certificate': 'gui_lan_create_failed',
  'export-certificate': 'gui_lan_export_failed',
  issue: 'gui_lan_issue_failed',
  revoke: 'gui_lan_revoke_failed',
  'set-requests': 'gui_lan_permissions_failed',
});

export function initializeLanWebUi(document, invoke, translate = value => value, notify = () => {}, translateKey = key => key) {
  const elements = {
    "status": document.querySelector('#lan-web-status'),
    "url": document.querySelector('#lan-web-url'),
    "start": document.querySelector('#lan-web-start'),
    "stop": document.querySelector('#lan-web-stop'),
    "save": document.querySelector('#lan-web-save'),
    "issue": document.querySelector('#lan-web-issue'),
    "device-address": document.querySelector('#lan-web-device-address'),
    "device-name": document.querySelector('#lan-web-device-name'),
    "copy": document.querySelector('#lan-web-copy'),
    "addresses": document.querySelector('#lan-web-addresses'),
    "devices": document.querySelector('#lan-web-devices'),
    "address": document.querySelector('#lan-web-address'),
    "port": document.querySelector('#lan-web-port'),
    "auto": document.querySelector('#lan-web-auto'),
    "add": document.querySelector('#lan-web-add'),
    "cert": document.querySelector('#lan-web-cert'),
    "key": document.querySelector('#lan-web-key'),
    "device-requests": document.querySelector('#lan-web-device-requests'),
    "readiness": document.querySelector('#lan-web-readiness'),
    "create-cert": document.querySelector('#lan-web-create-cert'),
    "export-cert": document.querySelector('#lan-web-export-cert'),
    "fingerprint": document.querySelector('#lan-web-fingerprint'),
  };
  const get = id => elements[id];
  const panel = document.querySelector('#settings-tab-lan-web');
  if (!panel || typeof invoke !== 'function') return;
  const status = get('status'), url = get('url');
  let state, dirty = false, busy = false, active = false, lastGuidance = '';
  const make = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
  const button = (label, action) => { const node = createUiButton(document, translate(label));
    node.addEventListener('click', action); return node; };
  const options = (select, items, selected) => {
    select.replaceChildren(...items.map(({ value, label }) => { const option = make('option', label); option.value = value; return option; }));
    select.value = selected ?? '';
  };
  function controls() {
    const missing = state ? getLanWebStartConditions(state) : [];
    get('start').disabled = busy || dirty || !state || state.running || missing.length > 0;
    if (get('readiness')) get('readiness').textContent = '';
    get('cert').disabled = get('key').disabled = busy || dirty;
    if (get('create-cert')) get('create-cert').disabled = busy || dirty || !state || state.running
      || !state.interfaces.some(item => item.address === state.address);
    if (get('export-cert')) get('export-cert').disabled = busy || dirty || !state?.certificateSelected;
    get('stop').disabled = busy || !state?.running;
    get('save').disabled = busy || !dirty;
    get('issue').disabled = busy || dirty || !state?.running || !get('device-address').value || !get('device-name').value.trim();
    get('copy').disabled = !url.value;
  }
  function announceReadiness() {
    const message = state && !state.running ? (dirty ? translate('変更した設定を保存してください。')
      : getLanWebStartConditions(state).map(code => translate(startMessages[code])).join(' ')) : '';
    if (active && message && message !== lastGuidance) notify(message);
    lastGuidance = message;
  }
  function changed() { dirty = true; url.value = ''; controls(); }
  const order = createSettingsListReordering({ rows: get('addresses'), document, translate, move(from, to) {
    const rows = [...get('addresses').children];
    if (moveSettingsListItem(rows, from, to)) { get('addresses').replaceChildren(...rows); changed(); }
  } });
  function addressRow(item = { address: '', enabled: true }) {
    const row = make('div'); row.className = 'ui-inline';
    const address = createUiInput(document); address.value = item.address;
    address.setAttribute('aria-label', translate('許可IP'));
    const label = make('label'); const enabled = createUiInput(document, 'checkbox'); enabled.checked = item.enabled;
    label.append(enabled, document.createTextNode(translate('有効')));
    row.append(order.decorate(row), address, label, button('削除', () => { row.remove(); changed(); }));
    row.addEventListener('input', changed); get('addresses').append(row);
  }
  function render(next) {
    state = next; dirty = false;
    options(get('address'), [{ value: '', label: translate('未選択') }, ...state.interfaces.map(item => ({
      value: item.address, label: item.name + '（' + item.address + '）' }))], state.address);
    get('port').value = String(state.port); get('auto').checked = state.autoStart;
    get('addresses').replaceChildren(); state.addresses.forEach(addressRow);
    options(get('device-address'), [{ value: '', label: translate('未選択') }, ...state.addresses.filter(item => item.enabled)
      .map(item => ({ value: item.address, label: item.address }))], '');
    get('devices').replaceChildren(...state.devices.map(device => {
      const row = make('div'); row.className = 'ui-inline';
      row.append(make('span', device.name + '（' + device.address + '）' + '：' + new Date(device.expiresAt).toLocaleString()
        + '（' + translate(device.requests ? '依頼実行を許可' : '閲覧専用') + '）'),
        button(device.requests ? '依頼実行を無効にする' : '依頼実行を許可', () => void run('set-requests', {
          id: device.id, requests: !device.requests })),
        button('失効', () => void run('revoke', device.id)));
      return row;
    }));
    status.textContent = (state.running ? translate('公開中') + ' ' + state.origin : translate('停止中'))
      + '（' + translate('証明書') + '：' + (state.certificateSelected ? '✓' : '—')
      + '、' + translate('秘密鍵') + '：' + (state.keySelected ? '✓' : '—') + '）'
      + (state.credentialsReset ? ' ' + translate('前回の公開が正常に終了しなかったため、端末認証を失効しました。') : '');
    if (get('fingerprint')) get('fingerprint').textContent = state.generatedCertificate
      ? translate('証明書の指紋 SHA-256') + '：' + state.generatedCertificate.fingerprint + '（'
        + translate('有効期限') + '：' + new Date(state.generatedCertificate.expiresAt).toLocaleString() + '）' : '';
    controls();
  }
  async function run(operation, input) {
    if (busy) return;
    busy = true; url.value = ''; controls();
    try {
      const result = await invoke(operation, input);
      if (result.failure) {
        notify(translate(startMessages[result.failure] ?? startMessages.LAN_START_FAILED));
        return;
      }
      render(result.state ?? result);
      announceReadiness();
      if (operation === 'issue') url.value = result.state.origin + '/#token=' + encodeURIComponent(result.token);
    } catch {
      notify(translateKey(operationFailureKeys[operation] ?? 'gui_lan_status_failed'));
    }
    finally { busy = false; controls(); }
  }
  panel.addEventListener('click', () => { if (!state) void run('status'); });
  document.querySelector('#settings-tab-lan-web')?.addEventListener('click', () => {
    active = true; lastGuidance = '';
    if (!state) void run('status'); else announceReadiness();
  });
  for (const id of ['address', 'port', 'auto']) get(id).addEventListener('input', changed);
  get('add').addEventListener('click', () => { addressRow(); changed(); });
  get('cert').addEventListener('click', () => void run('choose-certificate'));
  get('key').addEventListener('click', () => void run('choose-key'));
  get('create-cert')?.addEventListener('click', () => void run('create-certificate'));
  get('export-cert')?.addEventListener('click', () => void run('export-certificate'));
  get('save').addEventListener('click', () => {
    const addresses = [...get('addresses').children].map(row => ({ address: row.querySelector('input').value.trim(),
      enabled: row.querySelector('input[type="checkbox"]').checked }));
    void run('configure', { address: get('address').value, port: Number(get('port').value), autoStart: get('auto').checked, addresses });
  });
  for (const operation of ['start', 'stop']) get(operation).addEventListener('click', () => void run(operation));
  for (const id of ['device-name', 'device-address']) get(id).addEventListener('input', controls);
  get('issue').addEventListener('click', () => void run('issue', { name: get('device-name').value.trim(),
    address: get('device-address').value, requests: get('device-requests').checked }));
  get('copy').addEventListener('click', async () => {
    if (!url.value) return;
    try { await navigator.clipboard.writeText(url.value); url.value = ''; notify(translate('接続URLをコピーしました。')); }
    catch { notify(translate('接続URLをコピーできませんでした。')); }
    controls();
  });
  controls();
}
