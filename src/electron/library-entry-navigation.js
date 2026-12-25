// JSON編集画面の既存項目へ移動する。曖昧な一致では選択範囲を変更しない。
export const LIBRARY_OPERATION_GUIDANCE = Object.freeze({
  common: 'プロジェクト · 編集',
  'edit-prompt': 'プロジェクト · 作成・編集・複製・削除・取込',
  versions: 'プロジェクト · 履歴保存・復元・取込',
  quick: 'プロジェクト · 作成・編集・複製・削除・取込',
  refinement: 'プロジェクト · 作成・編集・複製・削除',
  knowledge: 'プロジェクト · 作成・編集・複製・削除・取込',
  memory: '個人 · 作成・編集・複製・削除',
  profile: '全体 · 作成・編集・複製・削除・取込',
  roleplay: '全体 · 作成・編集・複製・削除・取込',
  preset: '全体 · 作成・編集・削除・取込',
});

export function libraryEntryRange(json, identity) {
  if (typeof json !== 'string' || !identity || !['id', 'name', 'title'].includes(identity.key)
      || typeof identity.value !== 'string') return null;
  try { JSON.parse(json); } catch { return null; }
  const needle = JSON.stringify(identity.key) + ': ' + JSON.stringify(identity.value);
  const start = json.indexOf(needle);
  if (start < 0 || json.indexOf(needle, start + needle.length) >= 0) return null;
  return { start, end: start + needle.length };
}

// 同じ保存先の項目を新しいIDで編集候補にする。保存は呼び出し元の管理画面で行う。
export function duplicateLibraryEntry(entries, id) {
  if (!Array.isArray(entries) || typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(id)) {
    throw new TypeError('Invalid library entry.');
  }
  const matches = entries.filter(entry => entry?.id === id);
  if (matches.length !== 1) throw new Error('Library entry is missing or ambiguous.');
  const used = new Set(entries.map(entry => String(entry?.id ?? '').toLowerCase()));
  let next;
  for (let index = 1; index <= entries.length + 1; index++) {
    const suffix = index === 1 ? '-copy' : '-copy-' + index;
    const candidate = id.slice(0, 64 - suffix.length) + suffix;
    if (!used.has(candidate.toLowerCase())) { next = candidate; break; }
  }
  if (!next) throw new Error('No library entry ID available.');
  const copy = structuredClone(matches[0]);
  copy.id = next;
  for (const field of ['name', 'title']) {
    if (typeof copy[field] === 'string') {
      const limit = field === 'title' ? 128 : 64;
      copy[field] = copy[field].slice(0, limit - 4).replace(/[\uD800-\uDBFF]$/u, '') + ' (2)';
    }
  }
  return [...entries, copy];
}

// 初期読込が完了した後、同じ編集画面が開いている場合だけ候補を反映する。
export async function stageLibraryCatalogDraft({ loaded, isCurrent, write }, entries) {
  await loaded;
  if (!isCurrent()) return false;
  write(JSON.stringify(typeof entries === 'function' ? entries() : entries, null, 2));
  return true;
}

export function focusLibraryEntry(document, entry, { now = Date.now, schedule = (callback) => requestAnimationFrame(callback) } = {}) {
  const selectors = { profile: '#agent-profile-manage-dialog[open] #agent-profile-catalog-json',
    memory: '#personal-memory-manage-dialog[open] #personal-memory-catalog-json',
    'edit-prompt': '#prompt-component-import-dialog[open] #prompt-component-import-json',
    knowledge: '#knowledge-note-import-dialog[open] #knowledge-note-import-json',
    refinement: '#response-refinement-manager[open] #response-refinement-catalog',
    quick: '.quick-request-manager[open] [data-quick-request-catalog]',
    preset: '#settings-panel:not([hidden]) #model-parameter-preset-select',
    versions: '#prompt-version-dialog[open] #prompt-version-select' };
  const selector = selectors[entry?.category];
  if (!selector || !entry.identity) return Promise.resolve(false);
  const deadline = now() + 8000;
  return new Promise(resolve => {
    const finish = result => {
      document.removeEventListener?.('pointerdown', cancel, true);
      document.removeEventListener?.('keydown', cancel, true);
      resolve(result);
    };
    let cancelled = false;
    const cancel = () => { cancelled = true; finish(false); };
    document.addEventListener?.('pointerdown', cancel, true);
    document.addEventListener?.('keydown', cancel, true);
    const check = () => {
      if (cancelled) return;
      const control = document.querySelector(selector);
      if (control && !control.disabled) {
        for (let parent = control.parentElement; parent; parent = parent.parentElement) {
          if (parent.tagName === 'DETAILS' && !parent.open) parent.querySelector(':scope > summary')?.click();
        }
        if (control.tagName === 'SELECT') {
          const option = [...control.options].find(item => item.value === entry.identity.value);
          if (option) { control.value = option.value; control.dispatchEvent(new document.defaultView.Event('change', { bubbles: true })); control.focus(); finish(true); return; }
        } else {
          const range = libraryEntryRange(control.value, entry.identity);
          if (range) { control.focus(); control.setSelectionRange(range.start, range.end); finish(true); return; }
        }
      }
      if (now() >= deadline) { finish(false); return; }
      schedule(check);
    };
    check();
  });
}
