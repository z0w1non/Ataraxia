import { readGoalInstructions } from '../domain/session-goal-instructions.js';

// Explicit user selection associates a criterion with a pinned workspace artifact.
export function createSessionGoalBindingsUi({ document, api, translate = String } = {}) {
  const el = (tag, label, className) => {
    const node = document.createElement(tag);
    if (label) node.textContent = translate(label);
    if (className) node.className = className;
    return node;
  };
  const panel = el('details', null, 'ui-disclosure');
  panel.id = 'session-goal-bindings';
  panel.hidden = true;
  panel.append(el('summary', '達成根拠の対応付け'));
  panel.append(el('p', '利用者が確認した成果物と達成条件を対応付けます。SHA-256 が一致した場合だけ根拠として使用します。'));
  const rows = el('div'), status = el('p'); status.setAttribute('role', 'status');
  let target, saved, goal, instructions = [], entries = [], serial = 0, generation = 0;
  const button = (label, handler) => {
    const node = el('button', label, 'ui-button'); node.type = 'button'; node.addEventListener('click', handler); return node;
  };
  const add = button('成果物の対応を追加', () => { entries.push(makeRow()); render(); });
  const save = button('達成根拠の対応を保存', () => void persist());
  panel.append(rows, add, save, status);
  function makeRow(binding) {
    const row = el('div', null, 'ui-field');
    const criterion = el('select', null, 'ui-input'); criterion.setAttribute('aria-label', translate('達成条件'));
    const criteria = [['goal:original', goal.original], ...goal.conditions.map((text, i) => ['condition:' + i, text]),
      ...goal.constraints.map((text, i) => ['constraint:' + i, text]), ...instructions.map(item => ['instruction:' + item.id, item.text])];
    for (const [id, text] of criteria) {
      const option = el('option'); option.value = id; option.textContent = text; criterion.append(option);
    }
    criterion.value = binding?.criterionId ?? criteria[0][0];
    const input = label => {
      const wrapper = el('label', label, 'ui-label'); const value = el('input', null, 'ui-input');
      value.type = 'text'; wrapper.append(value); row.append(wrapper); return value;
    };
    row.append(criterion);
    const path = input('ワークスペース相対パス'); path.value = binding?.path ?? '';
    const sha = input('SHA-256'); sha.value = binding?.sha256 ?? '';
    let generated;
    if (!binding) {
      do { generated = 'artifact-' + (++serial); }
      while (saved?.bindings.some(item => item.id === generated) || entries.some(item => item.id === generated));
    }
    const entry = { row, criterion, path, sha, id: binding?.id ?? generated };
    row.append(button('対応を削除', () => { entries = entries.filter(item => item !== entry); render(); }));
    return entry;
  }
  function render() { rows.replaceChildren(...entries.map(item => item.row)); }
  async function persist() {
    if (!target || !saved || save.disabled) return;
    const token = generation, location = target;
    const bindings = [...(saved.bindings ?? []).filter(item => item.kind !== 'artifact'), ...entries.map(item => ({
      id: item.id, criterionId: item.criterion.value, kind: 'artifact', path: item.path.value.trim(), sha256: item.sha.value.trim().toLowerCase(),
    }))];
    save.disabled = true;
    try {
      const result = await api.save(location.project, location.session, { revision: saved.revision, version: saved.version, bindings });
      if (token === generation) { saved = result; status.textContent = translate('達成根拠の対応を保存しました。'); }
    } catch { if (token === generation) status.textContent = translate('対応を保存できませんでした。パス、SHA-256、重複と目標の変更を確認してください。'); }
    finally { if (token === generation) save.disabled = false; }
  }
  return Object.freeze({ panel, async load(project, session, state, draft) {
    const token = ++generation;
    target = saved = undefined; entries = []; serial = 0; rows.replaceChildren(); status.textContent = '';
    panel.hidden = !api || !state?.goal || Boolean(draft); panel.open = false;
    if (panel.hidden) return;
    try {
      const result = await api.get(project, session);
      if (token !== generation || result.revision !== state.revision) return;
      target = { project, session }; saved = result; goal = state.goal; instructions = readGoalInstructions(state);
      entries = result.bindings.filter(item => item.kind === 'artifact').map(makeRow);
      serial = result.bindings.length;
      render();
    } catch { if (token === generation) panel.hidden = true; }
  } });
}
