const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const samePath = (pathApi, left, right) => pathApi.relative(pathApi.resolve(left), pathApi.resolve(right)) === '';

export function createAgentProfileImportFileAdapter({ fs, dialog, getMainWindow, paths, smokeCard, smokeSkillsJson } = {}) {
  if (typeof fs?.realpath !== 'function' || typeof fs?.lstat !== 'function' || typeof fs?.readFile !== 'function'
      || typeof paths?.pathApi?.resolve !== 'function' || typeof paths?.pathApi?.relative !== 'function'
      || typeof paths?.pathApi?.extname !== 'function'
      || typeof dialog?.showOpenDialog !== 'function' || typeof getMainWindow !== 'function') {
    throw new TypeError('Agent profile import file adapter dependencies are incomplete.');
  }
  const pathApi = paths.pathApi;
  async function selectAndRead(kind) {
    const card = kind === 'sillytavern';
    if (card && smokeCard !== undefined) return structuredClone(smokeCard);
    if (!card && smokeSkillsJson !== undefined) return { jsonText: smokeSkillsJson };
    const selection = await dialog.showOpenDialog(getMainWindow(), {
      title: card ? 'SillyTavernキャラクターカードを取り込む' : 'Open WebUI Skillsを取り込む',
      properties: ['openFile'], filters: [card
        ? { name: 'SillyTavern Character Card', extensions: ['json', 'png'] }
        : { name: 'Open WebUI Skills JSON', extensions: ['json'] }],
    });
    if (selection.canceled || selection.filePaths.length !== 1) return null;
    const filePath = pathApi.resolve(selection.filePaths[0]);
    const extension = pathApi.extname(filePath).toLowerCase();
    if (card ? !['.json', '.png'].includes(extension) : extension !== '.json') {
      fail('AGENT_PROFILE_IMPORT_FORMAT_UNSUPPORTED', 'Selected profile import file format is unsupported.');
    }
    const limit = card && extension === '.png' ? 67_108_864 : 4_194_304;
    const info = await fs.lstat(filePath);
    if (info.isSymbolicLink() || !info.isFile() || !samePath(pathApi, await fs.realpath(filePath), filePath)) {
      fail('AGENT_PROFILE_IMPORT_PATH_UNSAFE', 'Selected profile import must be a regular file, not a reparse point.');
    }
    if (!Number.isSafeInteger(info.size) || info.size < 1 || info.size > limit) {
      fail('AGENT_PROFILE_IMPORT_SIZE_LIMIT', 'Selected profile import file is empty or exceeds its size limit.');
    }
    const bytes = await fs.readFile(filePath);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength !== info.size) fail('AGENT_PROFILE_IMPORT_FILE_CHANGED', 'Selected profile import file changed while it was read.');
    if (extension === '.png') return { pngBytes: bytes };
    let jsonText;
    try { jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/u, ''); }
    catch (cause) { throw Object.assign(new Error('Selected profile import file is not valid UTF-8.'), { code: 'AGENT_PROFILE_IMPORT_UTF8_INVALID', cause }); }
    return { jsonText };
  }
  return Object.freeze({
    selectSillyTavern: () => selectAndRead('sillytavern'),
    selectOpenWebUiSkills: () => selectAndRead('openwebui'),
  });
}
