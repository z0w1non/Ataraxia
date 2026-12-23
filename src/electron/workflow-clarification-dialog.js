import { createUiDialog } from './ui-control-catalog.js';
import { MAX_WORKFLOW_CLARIFICATION_QUESTIONS } from '../domain/workflow-clarification.js';

export function collectWorkflowClarification(pending, { document: page = globalThis.document,
  dialogLayer = page.querySelector('#dialog-layer'), translate = (text) => text, reactRuntime } = {}) {
  if (!pending || typeof pending.request_id !== 'string' || !Array.isArray(pending.questions)
      || !pending.questions.length || pending.questions.length > MAX_WORKFLOW_CLARIFICATION_QUESTIONS
      || pending.questions.some((item) => !item || typeof item.id !== 'string'
        || typeof item.question !== 'string' || !item.question.trim() || item.question.length > 4096)) {
    throw new TypeError('確認質問が不正です。');
  }
  const previous = page.activeElement;
  if (!dialogLayer) throw new Error('共有ダイアログ層がありません。');
  if (!reactRuntime) throw new Error('React描画環境がありません。');
  const dialog = createUiDialog(page);
  dialog.id = 'workflow-clarification-dialog';
  dialog.classList.add('confirmation-dialog');
  dialog.setAttribute('aria-labelledby', 'workflow-clarification-title');
  const inputs = pending.questions.map(({ id }) => ({ id, input: null }));
  let form, cancel;
  const root = reactRuntime.createRoot(dialog);
  try {
    reactRuntime.flushSync(() => root.render(reactRuntime.createElement(reactRuntime.WorkflowClarificationForm, {
      questions: pending.questions, translate, bindForm: (node) => { form = node; },
      bindCancel: (node) => { cancel = node; }, bindInput: (index, node) => { inputs[index].input = node; },
    })));
    if (!form || !cancel || inputs.some(({ input }) => !input)) throw new Error('確認質問の描画を確認できません。');
  } catch (error) { root.unmount(); throw error; }
  dialogLayer.append(dialog);
  return new Promise((resolve, reject) => {
    let finished = false;
    const finish = (response) => {
      if (finished) return;
      finished = true;
      dialog.close();
      root.unmount();
      dialog.remove();
      if (previous?.isConnected && !previous.disabled) previous.focus({ preventScroll: true });
      resolve(response);
    };
    const cancelled = () => finish({ request_id: pending.request_id, cancelled: true });
    cancel.addEventListener('click', cancelled);
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); cancelled(); });
    dialog.addEventListener('close', cancelled);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const empty = inputs.find(({ input }) => !input.value.trim());
      if (empty) { empty.input.focus(); return; }
      finish({ request_id: pending.request_id, answers: inputs.map(({ id, input }) => ({ id, value: input.value })) });
    });
    try { dialog.showModal(); inputs[0].input.focus(); }
    catch (error) { root.unmount(); dialog.remove(); reject(error); }
  });
}
