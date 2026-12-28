// 読込済みの候補に存在する値だけを保存できる。
export function canSaveSessionSelection({ options, value, loaded, busy }) {
  return Boolean(loaded && !busy && value && Array.isArray(options)
    && options.some((option) => option.value === value && !option.disabled));
}

// 設定の保存中は同じメニューで続けて選択できるようにする。
export function shouldCloseSessionMenuForButton(button) {
  return Boolean(button && !button.matches('[data-session-submenu-trigger]')
    && !button.closest('.session-submenu:has(select)'));
}
