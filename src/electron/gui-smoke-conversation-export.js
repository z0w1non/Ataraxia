export async function inspectConversationExport(projectName, sessionId, sessionTitle) {
  const projectRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  const sessionRow = [...(projectRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId)?.closest('li');
  if (!sessionRow) throw new Error('Export session row is missing.');
  const exportFormats = [
    ['json', 'JSON'], ['jsonl', 'JSONL（Ataraxia）'], ['training_jsonl', '学習用JSONL'],
    ['text', 'テキスト'], ['markdown', 'Markdown'], ['csv', 'CSV'],
  ];
  const conversationExportFormatResults = [];
  for (const [format, label] of exportFormats) {
    const exportButton = sessionRow?.querySelector('[data-export-session-id="' + CSS.escape(sessionId) + '"][data-export-format="' + format + '"]');
    exportButton?.click();
    const exportDeadline = Date.now() + 5000;
    while (Date.now() < exportDeadline
        && !document.querySelector('#project-status').textContent.includes(label + '形式でクリップボードへコピーしました')) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    conversationExportFormatResults.push(document.querySelector('#project-status').textContent
      .includes(label + '形式でクリップボードへコピーしました'));
  }
  const conversationExportCopied = conversationExportFormatResults.length === 6
    && conversationExportFormatResults.every(Boolean);
  const exportSaveFormats = [
    ['json', 'json'], ['jsonl', 'jsonl'], ['training_jsonl', 'jsonl'],
    ['text', 'txt'], ['markdown', 'md'], ['csv', 'csv'],
  ];
  const conversationExportSaveResults = [];
  for (const [format, extension] of exportSaveFormats) {
    const saveButton = sessionRow?.querySelector('[data-export-session-id="' + CSS.escape(sessionId) + '"][data-export-format="' + format + '"][data-export-action="save"]');
    const saveButtonReadyDeadline = Date.now() + 3000;
    while (Date.now() < saveButtonReadyDeadline && saveButton?.disabled) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    saveButton?.click();
    const fileName = format + '-' + sessionTitle + '.' + extension;
    const expectedSaveStatus = '「' + sessionTitle + '」の会話を' + fileName + 'に保存しました。';
    const saveDeadline = Date.now() + 5000;
    while (Date.now() < saveDeadline
        && (document.querySelector('#project-status').textContent !== expectedSaveStatus || saveButton?.disabled)) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    conversationExportSaveResults.push({ format, fileName,
      saved: document.querySelector('#project-status').textContent === expectedSaveStatus
        && Boolean(saveButton) && !saveButton.disabled });
  }
  const conversationExportFileSaved = conversationExportSaveResults.some((item) => item.format === 'json' && item.saved);
  const saveCancelButton = sessionRow?.querySelector('[data-export-session-id="' + CSS.escape(sessionId) + '"][data-export-format="markdown"][data-export-action="save"]');
  const cancelButtonReadyDeadline = Date.now() + 3000;
  while (Date.now() < cancelButtonReadyDeadline && saveCancelButton?.disabled) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  saveCancelButton?.click();
  const saveCancelDeadline = Date.now() + 5000;
  while (Date.now() < saveCancelDeadline
      && (document.querySelector('#project-status').textContent !== 'ファイルへの保存をキャンセルしました。'
        || saveCancelButton?.disabled)) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const conversationExportSaveCancelled = document.querySelector('#project-status').textContent === 'ファイルへの保存をキャンセルしました。'
    && Boolean(saveCancelButton) && !saveCancelButton.disabled;
  const conversationExportSaveCancelStatus = document.querySelector('#project-status').textContent;
  return { conversationExportCopied, conversationExportFileSaved, conversationExportSaveResults,
    conversationExportSaveCancelled, conversationExportSaveCancelStatus, conversationExportFormatResults };
}

export function assessConversationExportFiles(files, sessionId) {
  const request = 'Synthetic GUI conversation request';
  const parseJson = (text) => { try { return JSON.parse(text ?? ''); } catch { return null; } };
  const parseLines = (text) => {
    try { return (text ?? '').trimEnd().split('\n').filter(Boolean).map((line) => JSON.parse(line)); }
    catch { return []; }
  };
  const json = parseJson(files.json);
  return {
    json: json?.artifact_type === 'ataraxia_conversation_export' && json.session?.id === sessionId
      && Boolean(json.conversation?.entries?.some((entry) => entry.body === request)),
    jsonl: parseLines(files.jsonl).some((record) => record.record_type === 'user_query' && record.body === request),
    training_jsonl: parseLines(files.training_jsonl).some((record) => record.messages?.[0]?.content === request),
    text: files.text?.includes(request) ?? false,
    markdown: files.markdown?.includes(request) ?? false,
    csv: files.csv?.includes(request) ?? false,
  };
}
