import { resolveUiTranslationKeys } from './ui-localization.js';

export function conversationExportTranslations(locale) {
  const keys = ['gui_file_save_cancelled', 'gui_conversation_export_copy_status', 'gui_conversation_export_file_status'];
  const labels = ['json', 'jsonl', 'training_jsonl', 'text', 'markdown', 'csv'].map((format) => 'gui_export_format_' + format);
  const values = resolveUiTranslationKeys(locale, [...keys, ...labels]);
  return [...values.slice(0, keys.length), Object.fromEntries(labels.map((key, index) => [key, values[keys.length + index]]))];
}

export async function inspectConversationExport(projectName, sessionId, sessionTitle, saveCancelledStatus, copyTemplate, saveTemplate, formatLabels) {
  if (typeof saveCancelledStatus !== 'string' || !saveCancelledStatus) throw new Error('Save cancellation translation is missing.');
  if (![copyTemplate, saveTemplate].every((value) => typeof value === 'string' && value.includes('{0}') && value.includes('{1}'))) {
    throw new Error('Export status translation arguments are missing.');
  }
  const status = (template, second) => template.replace(/\{([01])\}/gu, (_, index) => index === '0' ? sessionTitle : second);
  const findSessionRow = () => {
    const projectRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((row) => row.dataset.projectName === projectName);
    return [...(projectRow?.querySelectorAll('[data-session-select]') ?? [])]
      .find((button) => button.dataset.sessionId === sessionId)?.closest('li');
  };
  const sessionRow = findSessionRow();
  if (!sessionRow) throw new Error('Export session row is missing.');
  const exportFormats = ['json', 'jsonl', 'training_jsonl', 'text', 'markdown', 'csv']
    .map((format) => [format, formatLabels?.['gui_export_format_' + format]]);
  if (exportFormats.some(([, label]) => typeof label !== 'string' || !label)) throw new Error('Export format translation is missing.');
  const conversationExportFormatResults = [];
  for (const [format, label] of exportFormats) {
    const exportButton = findSessionRow()?.querySelector('[data-export-session-id="' + CSS.escape(sessionId) + '"][data-export-format="' + format + '"][data-export-action="copy"]');
    const expectedCopyStatus = status(copyTemplate, label);
    exportButton?.click();
    const exportDeadline = Date.now() + 5000;
    while (Date.now() < exportDeadline
        && document.querySelector('#project-status').textContent !== expectedCopyStatus) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    conversationExportFormatResults.push(document.querySelector('#project-status').textContent === expectedCopyStatus);
  }
  const conversationExportCopied = conversationExportFormatResults.length === 6
    && conversationExportFormatResults.every(Boolean);
  const exportSaveFormats = [
    ['json', 'json'], ['jsonl', 'jsonl'], ['training_jsonl', 'jsonl'],
    ['text', 'txt'], ['markdown', 'md'], ['csv', 'csv'],
  ];
  const conversationExportSaveResults = [];
  for (const [format, extension] of exportSaveFormats) {
    const saveButton = findSessionRow()?.querySelector('[data-export-session-id="' + CSS.escape(sessionId) + '"][data-export-format="' + format + '"][data-export-action="save"]');
    const saveButtonReadyDeadline = Date.now() + 3000;
    while (Date.now() < saveButtonReadyDeadline && saveButton?.disabled) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    saveButton?.click();
    const fileName = format + '-' + sessionTitle + '.' + extension;
    const expectedSaveStatus = status(saveTemplate, fileName);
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
  const saveCancelButton = findSessionRow()?.querySelector('[data-export-session-id="' + CSS.escape(sessionId) + '"][data-export-format="markdown"][data-export-action="save"]');
  const cancelButtonReadyDeadline = Date.now() + 3000;
  while (Date.now() < cancelButtonReadyDeadline && saveCancelButton?.disabled) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  saveCancelButton?.click();
  const saveCancelDeadline = Date.now() + 5000;
  while (Date.now() < saveCancelDeadline
      && (document.querySelector('#project-status').textContent !== saveCancelledStatus
        || saveCancelButton?.disabled)) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const conversationExportSaveCancelled = document.querySelector('#project-status').textContent === saveCancelledStatus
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
