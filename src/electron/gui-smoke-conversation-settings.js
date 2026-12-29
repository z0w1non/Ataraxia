// 実際の会話、確認ダイアログ、履歴の操作と永続値を確認する。
export async function inspectConversationSettings(waitForDom) {
  const previousManualReview = window.__ataraxiaGuiSmokeManualSettingsReview;
  window.__ataraxiaGuiSmokeManualSettingsReview = true;
  try {
  const wait = predicate => waitForDom(predicate, { timeoutMs: 15000, characterData: false });
  const byId = id => document.getElementById(id);
  const review = byId('settings-change-review');
  const field = key => review.querySelector('[data-settings-review="' + key + '"]');
  const config = async () => (await window.ataraxia.configuration.get()).gui.font_scale;
  const waitConfig = async expected => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (await config() === expected) return true;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    return false;
  };
  const initial = await config();
  const input = byId('conversation-request');
  input.value = '文字を一段階大きくして';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  byId('conversation-submit').click();
  const button = () => document.querySelector('.conversation-settings-proposal button');
  if (!await wait(button)) return { passed: false, phase: 'proposal' };
  const notAutomaticallySaved = await config() === initial;
  button().click();
  if (!await wait(() => review.open)) return { passed: false, phase: 'review' };
  const values = field('current').textContent === String(initial)
    && field('next').textContent === String(initial + 10)
    && field('default').textContent && field('label').textContent.includes('文字');
  field('reset').click();
  const reset = field('next').textContent === field('default').textContent;
  field('cancel').click();
  if (!await wait(() => !review.open)) return { passed: false, phase: 'cancel' };
  const cancelled = await config() === initial;
  if (!await wait(() => button() && !button().disabled)) return { passed: false, phase: 'cancel' };
  button().click();
  if (!await wait(() => review.open)) return { passed: false, phase: 'review-again' };
  field('edit').value = String(initial + 20);
  field('edit').dispatchEvent(new Event('input', { bubbles: true }));
  field('save').click();
  if (!await wait(() => !review.open)) return { passed: false, phase: 'save' };
  const undo = byId('operation-toast-undo');
  if (!await wait(() => { if (undo.hidden) return false; undo.click(); return true; })) return { passed: false, phase: 'history' };
  if (!await wait(() => review.open)) return { passed: false, phase: 'restore-review' };
  const saved = await wait(() => button()?.disabled) && await waitConfig(initial + 20);
  if (!saved) return { passed: false, phase: 'save', buttonDisabled: button()?.disabled === true,
    status: document.querySelector('.conversation-settings-proposal [role="status"]')?.textContent ?? '' };
  const history = await window.ataraxia.configuration.changeHistory();
  const hasHistory = history.some(entry => entry.source && entry.changes.some(change => change.path === 'gui.font_scale'));
  field('save').click();
  if (!await wait(() => !review.open)) return { passed: false, phase: 'restore-save' };
  const restored = await waitConfig(initial);
  return { passed: Boolean(notAutomaticallySaved && values && reset && cancelled && saved && hasHistory && restored),
    notAutomaticallySaved, values: Boolean(values), reset, cancelled, saved, hasHistory, restored };
  } finally { window.__ataraxiaGuiSmokeManualSettingsReview = previousManualReview; }
}
