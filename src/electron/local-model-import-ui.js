import { localCatalogCapabilities, localModelKinds, localModelPurposes } from '../domain/local-model-import.js';
import { inferMediaModelVersion, readMediaModelMetadata } from './media-model-metadata-fields.js';
import { updateProgressDisplay } from './progress-display.js';

export function connectLocalModelImport({ document, api, translate, onImported }) {
  const get = id => document.querySelector('#local-model-import-' + id);
  const dialog = get('dialog'), kind = document.querySelector('#local-model-import-kind');
  const choose = document.querySelector('#local-model-import-choose'), copy = get('copy');
  const cancel = document.querySelector('#local-model-import-cancel'), preview = get('preview'), metadata = get('metadata');
  const form = document.querySelector('#local-model-import-form');
  const status = get('status'), progress = get('progress'), percent = get('percent');
  const purposeRow = get('purpose-row'), purpose = get('purpose');
  let purposeKind;
  const purposeLabels = { image: '画像チェックポイント', 'video-checkpoint': '動画チェックポイント',
    'image-diffusion': '画像生成', 'wan-high': 'Wan 高ノイズ動画生成', 'wan-low': 'Wan 低ノイズ動画生成',
    'image-lora': '画像生成', 'video-lora': '動画生成', 'media-encoder': '共通エンコーダー',
    'wan-encoder': 'Wan テキストエンコーダー', 'media-vae': '共通VAE', 'wan-vae': 'Wan VAE' };
  let plan = null, selection = null, busy = false, copying = false, cancelling = false;
  function update() {
    const choices = localModelPurposes[kind.value] ?? [];
    purposeRow.hidden = !choices.length;
    if (purposeKind !== kind.value) {
      purposeKind = kind.value;
      purpose.replaceChildren(...choices.map(value => {
        const option = document.createElement('option'); option.value = value; option.textContent = translate(purposeLabels[value]); return option;
      }));
    }
    purpose.disabled = busy || !choices.length;
    metadata.hidden = !Object.hasOwn(localCatalogCapabilities, kind.value) && !choices.length;
    kind.disabled = choose.disabled = busy;
    metadata.disabled = busy || metadata.hidden;
    copy.disabled = busy || !plan;
    cancel.disabled = busy && !copying;
    cancel.textContent = translate(copying ? '取消' : '閉じる');
    if (!copying) { progress.hidden = true; percent.hidden = true; }
  }
  function reset() {
    selection = null;
    for (const option of kind.options) option.disabled = !option.value;
    plan = null; preview.hidden = true; preview.textContent = ''; status.textContent = '';
    progress.removeAttribute('value');
    update();
  }
  function open(event) {
    const button = event.target.closest('[data-open-local-model-import]');
    if (!button) return;
    kind.value = button.dataset.openLocalModelImport;
    for (const name of ['name', 'version', 'license', 'ram', 'vram']) get(name).value = '';
    reset();
    dialog.showModal();
  }
  async function select(selectionId) {
    reset(); busy = true; update();
    status.textContent = translate('モデルを確認しています。');
    try {
      const result = await api.choose(kind.value, selectionId);
      if (result?.selectionId) {
        selection = result;
        for (const option of kind.options) option.disabled = !result.kinds.includes(option.value);
        kind.value = '';
        status.textContent = translate('選択したファイルの用途を指定してください。');
        return;
      }
      plan = result;
      if (plan) {
        preview.textContent = [plan.source, '→ ' + plan.destination, plan.bytes + ' bytes', 'SHA-256: ' + plan.sha256].join('\n');
        preview.hidden = false;
        get('name').value = plan.source.split(/[\\/]/u).at(-1);
        get('version').value = inferMediaModelVersion(plan.source);
        status.textContent = translate('配置先を確認してコピーを実行してください。');
      } else status.textContent = '';
    } catch { status.textContent = translate('モデルを確認できませんでした。形式とファイルを確認してください。'); }
    finally { busy = false; update(); }
  }
  function changeKind() {
    if (selection && Object.hasOwn(localModelKinds, kind.value) && selection.kinds.includes(kind.value)) {
      void select(selection.selectionId);
    } else reset();
  }
  const chooseFile = () => { void select(); };
  async function execute(event) {
    event.preventDefault();
    if (!plan || busy || (!metadata.hidden && ![...metadata.querySelectorAll('input')].every(input => input.reportValidity()))) return;
    const value = name => get(name).value;
    const info = metadata.hidden ? undefined : { label: value('name'), ...readMediaModelMetadata(value) };
    busy = copying = true; cancelling = false; update();
    updateProgressDisplay(progress, percent, 0, plan.bytes);
    status.textContent = translate('コピーしています。');
    try {
      const result = await api.execute({ id: plan.id, metadata: info, purpose: purpose.value });
      status.textContent = translate(result.registration === 'registered' ? 'コピーして登録しました。モデルの選択は変更していません。'
        : result.registration === 'failed' ? 'コピーしましたが、登録に失敗しました。配置済みファイルは保持しています。'
          : '指定先へコピーしました。必要に応じて利用先を設定してください。');
      try { await onImported(result); } catch { /* 配置結果は確定済み。再表示の失敗でコピー失敗と表示しない。 */ }
    } catch {
      status.textContent = translate(cancelling ? 'コピーを取り消しました。'
        : 'コピーできませんでした。空き容量、同名ファイル、保存先を確認してください。');
    } finally { plan = null; busy = copying = false; update(); }
  }
  function close() {
    if (copying) { cancelling = true; void api.cancel(); return; }
    if (!busy) { void api.cancel(); dialog.close(); }
  }
  function escape(event) { event.preventDefault(); close(); }
  const stop = api.onProgress(value => {
    if (copying && value.id === plan?.id) updateProgressDisplay(progress, percent, value.bytes, plan.bytes);
  });
  document.addEventListener('click', open);
  kind.addEventListener('change', changeKind);
  choose.addEventListener('click', chooseFile);
  form.addEventListener('submit', execute);
  cancel.addEventListener('click', close);
  dialog.addEventListener('cancel', escape);
  return () => {
    stop(); document.removeEventListener('click', open); kind.removeEventListener('change', changeKind);
    choose.removeEventListener('click', chooseFile); form.removeEventListener('submit', execute);
    cancel.removeEventListener('click', close); dialog.removeEventListener('cancel', escape);
    void api.cancel();
  };
}
