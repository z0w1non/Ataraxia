// 検証専用ウィンドウだけで強制色を再現し、終了時に通常の表示へ戻す。
export async function inspectGuiForcedColors(webContents) {
  const session = webContents.debugger;
  if (session.isAttached()) throw new Error('強制色検証には未接続のデバッグセッションが必要です。');
  session.attach('1.3');
  let emulated = false;
  try {
    await session.sendCommand('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }],
    });
    emulated = true;
    return await webContents.executeJavaScript(`(() => {
      const toggle = document.querySelector('#settings-view-toggle');
      const panel = document.querySelector('#settings-panel');
      const close = document.querySelector('#settings-close');
      const originalFocus = document.activeElement;
      if (!toggle || !panel?.hidden || !close) throw new Error('強制色検証の開始状態が不正です。');
      const inspect = (element) => {
        if (!element) return null;
        const style = getComputedStyle(element);
        return { visible: element.checkVisibility(), foreground: style.color,
          background: style.backgroundColor, adjust: style.forcedColorAdjust };
      };
      try {
        const active = matchMedia('(forced-colors: active)').matches;
        const main = inspect(toggle);
        toggle.click();
        const settings = inspect(document.querySelector('#settings-search'));
        return { active, main, settings };
      } finally {
        if (!panel.hidden) close.click();
        if (originalFocus instanceof HTMLElement && originalFocus.isConnected) originalFocus.focus({ preventScroll: true });
      }
    })()`, true);
  } finally {
    try {
      if (emulated) await session.sendCommand('Emulation.setEmulatedMedia', { features: [] });
    } finally {
      if (session.isAttached()) session.detach();
    }
  }
}

export function assessGuiForcedColors(result) {
  const valid = (sample) => sample?.visible === true && sample.adjust === 'auto'
    && typeof sample.foreground === 'string' && sample.foreground.length > 0
    && typeof sample.background === 'string' && sample.background.length > 0;
  return result?.active === true && valid(result.main) && valid(result.settings);
}
