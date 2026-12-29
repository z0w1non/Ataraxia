const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().trim().replace(/\s+/gu, ' ');

// 非表示のタブと子項目も含めて、設定のラベルから移動先を収集する。
export function collectSettingsSearchEntries(root, translate = value => value) {
  const entries = [];
  for (const page of root.querySelectorAll('[data-settings-content]')) {
    const pageId = page.dataset.settingsContent;
    const pageLabel = root.querySelector('#settings-tab-' + pageId)?.textContent?.trim() || pageId;
    for (const control of page.querySelectorAll('input:not([type="hidden"]), select, textarea, button, h3, h4, legend')) {
      if (control.closest('dialog, template, [data-settings-search-ignore]')) continue;
      const label = control.getAttribute('aria-label') || [...(control.labels ?? [])]
        .map(item => [...item.childNodes].filter(node => node.nodeType === 3 || node.nodeName === 'SPAN')
          .map(node => node.textContent).join(' ').trim()).filter(Boolean).join(' ')
        || (['BUTTON', 'H3', 'H4', 'LEGEND'].includes(control.tagName) ? control.textContent : '')
        || control.getAttribute('placeholder');
      if (!label?.trim()) continue;
      const subpage = control.closest('[data-settings-subpage]')?.dataset.settingsSubpage;
      entries.push({ target: control, page: pageId, subpage, pageLabel, label: translate(label.trim()) });
    }
  }
  return entries;
}

export function searchSettingsEntries(entries, query) {
  const text = normalize(query);
  if (!text) return [];
  const words = text.split(' ');
  return entries.map((entry, index) => {
    const label = normalize(entry.label);
    const context = normalize(entry.pageLabel);
    const combined = label + ' ' + context;
    const score = label === text ? 3 : label.includes(text) ? 2 : words.every(word => combined.includes(word)) ? 1 : 0;
    return { entry, score, index };
  }).filter(item => item.score).sort((a, b) => b.score - a.score || a.index - b.index).map(item => item.entry);
}
