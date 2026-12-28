export function initializeControlAccessibility(document, window, language) {
  const actionIcons = [
    [/cancel|close|キャンセル|閉じる/iu, 'dialog-close'],
    [/restore|復元|元に戻/iu, 'document-restore'],
    [/rename|名前変更|名前を変更/iu, 'rename-session'],
    [/duplicate|copy|複製|コピー/iu, 'copy'],
    [/compare|比較/iu, 'compare-text'],
    [/insert|挿入|入力欄へ追加/iu, 'text-insert'],
    [/import|取り込|取込/iu, 'import'],
    [/search|検索/iu, 'search'],
    [/diagnos|診断/iu, 'diagnose'],
    [/apply|適用|反映|確定/iu, 'action-apply'],
    [/delete|remove|削除|解除/iu, 'trash'],
    [/save|保存/iu, 'save'],
    [/edit|編集/iu, 'edit-last'],
    [/refresh|更新/iu, 'refresh'],
    [/add|追加/iu, 'add'],
    [/run|start|実行|起動/iu, 'run-task'],
  ];
  function prepare(root) {
    if (!root?.querySelectorAll) return;
    const textControls = 'input[type="text"], input:not([type]), textarea';
    for (const input of [...(root.matches?.(textControls) ? [root] : []), ...root.querySelectorAll(textControls)]) {
      if (input.hasAttribute('placeholder') || input.readOnly || input.hidden) continue;
      const label = input.labels?.[0]?.textContent?.trim() || input.getAttribute('aria-label')?.trim();
      if (label) input.placeholder = language === 'ja' ? `${label}を入力` : `${label} — enter a value`;
    }
    for (const button of [...(root.matches?.('dialog button.ui-button') ? [root] : []), ...root.querySelectorAll('dialog button.ui-button')]) {
      if (button.dataset.dialogPrepared) continue;
      button.dataset.dialogPrepared = 'true';
      if (button.classList.contains('icon-button') || button.classList.contains('session-branch-map-toggle')) continue;
      const icon = button.dataset.icon ?? actionIcons.find(([pattern]) => pattern.test(button.textContent))?.[1] ?? 'dialog-text';
      button.classList.add('button-with-icon');
      button.dataset.icon = icon;
      if (/^[a-z0-9-]+$/u.test(icon)) button.style.setProperty('--dialog-action-icon', `url("../../assets/ui-icons/${icon}.svg")`);
    }
  }
  prepare(document);
  const observer = new window.MutationObserver((records) => {
    for (const record of records) for (const node of record.addedNodes) prepare(node);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
