import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { installGuiWaitTrace } from './gui-smoke-wait-trace.js';

export function createGuiSmokeFocusAudit(window) {
  let restoreTrace;
  if (process.env.ATARAXIA_GUI_WAIT_TRACE === '1' && process.env.ATARAXIA_SMOKE_CHATGPT_ZIP
      && process.argv.includes('--ataraxia-gui-smoke')) {
    const flag = process.argv.indexOf('--ataraxia-gui-smoke');
    const owner = flag < 0 ? '' : process.argv[flag + 1];
    const manifest = path.join(path.dirname(process.env.ATARAXIA_SMOKE_CHATGPT_ZIP ?? ''), 'gui-wait-manifest.json');
    restoreTrace = installGuiWaitTrace(window.webContents, manifest, owner, realpathSync(tmpdir()));
  }
  const initiallyFocused = window.isFocused();
  let focusCount = 0;
  const onFocus = () => { focusCount += 1; };
  window.on('focus', onFocus);
  return {
    snapshot: () => ({ initiallyFocused, focusCount }),
    dispose: () => { window.removeListener('focus', onFocus); restoreTrace?.(); },
  };
}
