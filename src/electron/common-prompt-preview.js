import { composeMediaPrompts } from '../domain/common-media-prompts.js';

export function connectCommonPromptPreview({ button, output, getInput, getCommonPrompts, kind, format }) {
  if (!button || !output || typeof getCommonPrompts !== 'function') return Object.assign(() => {}, { dispose() {} });
  let revision = 0;
  const show = async () => {
    const current = ++revision;
    try {
      const common = await getCommonPrompts(kind);
      const result = composeMediaPrompts(getInput(), common, kind === 'video' ? 4000 : 16000);
      if (current !== revision) return;
      output.textContent = format('gui_common_prompt_positive') + '\n' + result.prompt + '\n\n'
        + format('gui_common_prompt_negative') + '\n' + result.negative
        + (result.promptComposition ? '\n\n' + format('gui_common_prompt_applied') + '\n'
          + ['positive', 'negative'].map(key => result.promptComposition.applied[key].mode + ' / '
            + result.promptComposition.applied[key].text + (result.promptComposition.applied[key].reason
              ? ' / ' + result.promptComposition.applied[key].reason : '')).join('\n') : '');
    } catch {
      if (current !== revision) return;
      output.textContent = format('gui_common_prompt_preview_failed');
    }
    output.hidden = false;
  };
  const reset = () => { revision++; output.hidden = true; };
  button.addEventListener('click', show);
  return Object.assign(reset, { dispose() { button.removeEventListener('click', show); } });
}
