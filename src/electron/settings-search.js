const settingsGroups = [
  { id: 'general', terms: ['Fade in generated text', 'Character display interval (ms)', 'Fade duration (ms)', '回答をフェードイン', '文字の表示間隔（ms）', 'フェード時間（ms）', 'Character and persona icon size', 'キャラクターとペルソナのアイコンサイズ', 'request time', 'response time', 'response generation time', 'times on conversation item hover', 'workflow details', 'inspect prompts after this run', '依頼時刻', '回答時刻', '回答生成時間', '時刻と生成時間', 'ワークフローの詳細', '実行後にプロンプトを確認する', '一般', 'general', '実行設定', 'appearance', 'theme', 'テーマ', 'display', '表示', 'conversation text size',
    'conversation width', 'text size', 'recent sessions to show', 'recent sessions', '最近のセッション表示数', '会話', '文字', 'font', '幅', 'motion', '動き', '自動追従', '追従', 'auto-scroll', 'auto scroll', 'scroll', 'follow', 'panel background opacity', 'panel background blur', 'disable blur', 'reset panel background settings', 'パネル背景の不透明度', 'パネル背景のぼかし', 'ぼかしを無効化', '背景面の設定を初期化'], fallbackTerms: ['設定', 'settings', 'config'] },
  { id: 'background', terms: ['background image', 'background images', '背景画像', '背景画像ディレクトリ'] },
  { id: 'application', terms: ['general', '全般', 'data and storage', 'データと保存先', 'model download directory', 'モデルの取得先', 'settings management', '設定管理', 'application and resources', 'application', 'resources', 'resource root path', 'resource user id', 'interface language',
    'default response language', 'configuration file paths', 'default project name', 'リソース', 'アプリケーション', '既定のプロジェクト名',
    'リソースのルートパス', 'リソース利用者ID', '画面の言語', '生成する回答の既定言語', '設定ファイルの場所'] },
  { id: 'media', terms: ['media generation', 'メディア生成', '実行環境', '画像生成', 'image generation',
    '動画生成', '動画の編集', 'video generation', 'video editing', '音声合成', 'speech synthesis',
    'VOICEVOX', 'ComfyUI', 'FFmpeg', 'メディア一覧', '音素材', '楽曲', '効果音', 'メディア目標', 'リモートメディア生成'] },
  { id: 'model-profile', parents: ['model'], terms: ['connection profile', 'display name', 'model id', 'completion API path',
    'embedding model id', 'embedding API path', 'connection test', 'test connection', 'tokenizer API path', 'tokenizer API', 'tokenizer path',
    'tokenizer', 'loopback host', 'port', 'protocol', '表示名', 'Model ID', 'Completion API path', 'Embedding Model ID', 'Embedding API path',
    '接続をテスト', '画像', 'image', '音声', 'audio', '接続profile', '接続プロファイル', 'profile manager', 'profile管理', 'プロファイル管理', 'profile', 'プロファイル'] },
  { id: 'generation', terms: ['design work steps automatically', '作業手順を自動設計する', '作業手順・コンテキスト', 'diagnostic objective', '設定診断の目的', 'overrides for this scope (json)', 'この範囲の上書き値（json）', 'generation and context', 'json response retries', 'context compression', 'compression trigger tokens', 'target tokens after compression', 'context compression role id', 'model input format', 'json indentation width', 'workflow role definitions file', 'workflow settings file', 'generation settings', 'generation parameter', 'model parameter', 'request parameter', 'max tokens', 'maximum model output tokens', 'model max tokens', 'モデルの最大生成トークン数',
    'temperature', 'top_p', 'top_k', 'presence penalty', 'frequency penalty', 'repetition penalty', 'stop sequence', 'stop strings',
    'thinking mode', 'thinking', 'workflow', 'ワークフロー', '生成設定', '生成パラメータ', 'パラメータ', '温度', '思考モード', '思考', '停止文字列', '停止語'] },
  { id: 'model', terms: ['LLM', '言語', 'language model', 'VOICEVOX', 'speech synthesis', '音声合成', 'connection type', 'model api type', 'model settings file', 'local connection profiles', 'installation directory', 'executable path',
    'additional launch arguments', 'installed build release tag', 'installed executable sha-256', 'インストール先ディレクトリ', '実行ファイルのパス',
    '追加の起動引数', '導入済みビルド', '導入済み実行ファイル', 'ローカル接続プロファイル', 'automatic detection', 'explicit selection',
    '自動判定', 'モデル', 'model', 'kobold', 'connection', '接続', 'token', 'トークン', '画像', 'image', '音声', 'audio', '音声認識', 'transcription', 'embedding', '埋め込み', 'gguf', 'ビルド', 'build'] },
  { id: 'tools', terms: ['read only retrieval result', 'read only content', 'arguments json', '読み取り専用の取得結果', '読み取り専用の本文', '引数JSON', 'mcp', 'tool', 'tools', 'ツール', 'サーバー', 'server', 'resource', 'リソース', 'prompt', 'oauth', 'bearer', 'token'] },
  { id: 'command', terms: ['command policy file', 'allow rules json array', '許可規則のJSON配列', 'allow rules', 'command', 'コマンド', 'permission', '権限', '許可規則', 'allowlist', 'harness'] },
  { id: 'openapi', terms: ['security scheme name', 'input json', '認証スキーム名', '入力値JSON', 'Bearer tokenまたはheader API key', '操作するサーバー', 'server to operate on', 'header API key', 'api server',
    'openapi', 'open api', 'api', '資格情報', 'credential', 'api key'] },
  { id: 'web-search', terms: ['maximum Web search results', 'Web search result limit', 'web search', 'web検索', '検索', 'search', 'searxng', 'endpoint', '検索結果', 'ページ読取'] },
];

export function resolveSettingsSearchGroups(query) {
  const text = String(query ?? '').trim().toLocaleLowerCase();
  if (!text) return [];
  if (['scope', '適用範囲'].includes(text)) return ['generation'];
  const candidates = settingsGroups.map((group, index) => {
    const matchedTerms = [...new Set(group.terms.filter((term) => text.includes(term.toLocaleLowerCase())))];
    const mostSpecificMatches = matchedTerms.filter((term) =>
      !matchedTerms.some((other) => other.length > term.length
        && other.toLocaleLowerCase().includes(term.toLocaleLowerCase())));
    return { id: group.id, index, score: mostSpecificMatches.reduce((sum, term) => sum + term.length, 0),
      longestTerm: Math.max(0, ...mostSpecificMatches.map((term) => term.length)) };
  }).filter((group) => group.score > 0);
  if (candidates.length) {
    candidates.sort((left, right) => right.score - left.score || right.longestTerm - left.longestTerm || left.index - right.index);
    const bestScore = candidates[0].score;
    return candidates.filter((candidate) => candidate.score === bestScore).map((candidate) => candidate.id);
  }
  return settingsGroups.some((group) => group.id === 'general'
    && group.fallbackTerms.some((term) => text.includes(term.toLocaleLowerCase()))) ? ['general'] : [];
}

export function resolveSettingsSearchGroup(query) {
  return resolveSettingsSearchGroups(query)[0] ?? null;
}

const settingsSearchTargets = [
  ['音声合成', 'speech-generation-add'], ['speech synthesis', 'speech-generation-add'], ['voicevox', 'speech-generation-add'],
  ['画像生成', 'generated-image-jobs'], ['image generation', 'generated-image-jobs'],
  ['動画の編集', 'video-edit-refresh'], ['video editing', 'video-edit-refresh'],
  ['動画生成', 'video-generation-run'], ['video generation', 'video-generation-run'],
  ['メディア一覧', 'media-gallery-list'], ['音素材の一覧', 'audio-gallery-list'],
  ['メディア目標', 'mixed-goal-example'], ['リモートメディア生成', 'remote-media-list'],
  ['ffmpeg', 'managed-media-asset'], ['comfyui', 'managed-media-asset'],
  ['voicevox', 'speech-generation-add'], ['speech synthesis', 'speech-generation-add'], ['音声合成', 'speech-generation-add'],
  ['display density', 'gui-density'], ['表示密度', 'gui-density'],
  ['display font', 'gui-font-family'], ['表示フォント', 'gui-font-family'], ['BIZ UD Gothic', 'gui-font-family'], ['UDEV Gothic', 'gui-font-family'],
  ['reset panel background settings', 'gui-panel-surface-reset'], ['背景面の設定を初期化', 'gui-panel-surface-reset'],
  ['panel background opacity', 'gui-panel-opacity'], ['パネル背景の不透明度', 'gui-panel-opacity'],
  ['panel background blur', 'gui-panel-blur'], ['パネル背景のぼかし', 'gui-panel-blur'],
  ['disable blur', 'gui-panel-blur-disabled'], ['ぼかしを無効化', 'gui-panel-blur-disabled'],
  ['background image', 'gui-background-add-folder'], ['背景画像', 'gui-background-add-folder'],
  ['recent sessions to show', 'gui-recent-sessions-max'], ['最近のセッション表示数', 'gui-recent-sessions-max'],
  ['default project name', 'config-project-name'], ['既定のプロジェクト名', 'config-project-name'],
  ['model download directory', 'config-model-storage-directory'], ['モデルの取得先', 'config-model-storage-directory'],
  ['resource root path', 'config-resources-root'], ['リソースのルートパス', 'config-resources-root'],
  ['resource user id', 'config-resources-user'], ['リソース利用者ID', 'config-resources-user'],
  ['interface language', 'config-interface-language'], ['画面の言語', 'config-interface-language'],
  ['default response language', 'config-user-output-language'], ['生成する回答の既定言語', 'config-user-output-language'],
  ['model api type', 'model-profile-protocol'], ['モデルAPI方式', 'model-profile-protocol'],
  ['model settings file', 'config-kobold-settings-path'], ['モデル設定ファイル', 'config-kobold-settings-path'],
  ['json response retries', 'config-json-retry-limit'], ['JSON応答の再試行回数', 'config-json-retry-limit'],
  ['per-request budget limits', 'config-workflow-budget-enabled'], ['依頼全体の予算制限', 'config-workflow-budget-enabled'],
  ['maximum model calls per request', 'config-workflow-budget-calls'], ['モデル呼出し上限', 'config-workflow-budget-calls'],
  ['maximum generated tokens per request', 'config-workflow-budget-tokens'], ['生成トークン上限', 'config-workflow-budget-tokens'],
  ['maximum elapsed time per request', 'config-workflow-budget-time'], ['経過時間上限', 'config-workflow-budget-time'],
  ['compression trigger tokens', 'config-context-trigger'], ['圧縮を開始するトークン数', 'config-context-trigger'],
  ['target tokens after compression', 'config-context-target'], ['圧縮後の目標トークン数', 'config-context-target'],
  ['context compression role id', 'config-context-role'], ['圧縮に使うロールID', 'config-context-role'],
  ['model input format', 'config-llm-input-format'], ['モデル入力形式', 'config-llm-input-format'],
  ['json indentation width', 'config-json-indent'], ['JSONのインデント幅', 'config-json-indent'],
  ['maximum model output tokens', 'model-parameter-max_tokens'], ['モデルの最大生成トークン数', 'model-parameter-max_tokens'],
  ['maximum web search results', 'web-search-maximum-results'], ['web検索の最大結果数', 'web-search-maximum-results'],
  ['design work steps automatically', 'core-workflow-enabled'], ['作業手順を自動設計する', 'core-workflow-enabled'],
  ['maximum workflow roles', 'config-workflow-max-roles'], ['ワークフローの最大ロール数', 'config-workflow-max-roles'],
  ['format json output', 'config-json-pretty'], ['JSONを整形して保存する', 'config-json-pretty'],
  ['enable context compression', 'config-context-enabled'], ['コンテキスト圧縮を有効にする', 'config-context-enabled'],
  ['appearance', 'gui-theme-select'], ['画面テーマ', 'gui-theme-select'], ['theme', 'gui-theme-select'], ['テーマ', 'gui-theme-select'],
  ['conversation text size', 'gui-font-scale'], ['会話の文字サイズ', 'gui-font-scale'],
  ['Character and persona icon size', 'gui-roleplay-icon-size'], ['キャラクターとペルソナのアイコンサイズ', 'gui-roleplay-icon-size'],
  ['conversation width', 'gui-conversation-width'], ['会話の幅', 'gui-conversation-width'],
  ['automatic detection or explicit selection', 'koboldcpp-build-request'], ['自動判定または明示選択', 'koboldcpp-build-request'],
  ['runtime backend', 'local-runtime-backend'], ['実行環境の管理対象', 'local-runtime-backend'],
  ['connection local backend', 'model-profile-local-backend'], ['接続の管理する実行環境', 'model-profile-local-backend'],
  ['llama.cpp runtime build', 'llama-cpp-build'], ['llama.cppの実行ビルド', 'llama-cpp-build'],
  ['llama.cpp startup management', 'llama-cpp-toggle'], ['llama.cppの起動管理', 'llama-cpp-toggle'],
  ['llama.cpp executable path', 'llama-cpp-executable'], ['llama.cppの実行ファイル', 'llama-cpp-executable'],
  ['llama.cpp additional launch arguments', 'llama-startup-parameters'], ['llama.cppの追加の起動引数', 'llama-startup-parameters'],
  ['installation directory', 'koboldcpp-install-directory'], ['インストール先ディレクトリ', 'koboldcpp-install-directory'],
  ['executable path', 'koboldcpp-executable'], ['実行ファイルのパス', 'koboldcpp-executable'],
  ['additional launch arguments', 'koboldcpp-startup-parameters'], ['追加の起動引数', 'koboldcpp-startup-parameters'],
  ['installed build release tag', 'koboldcpp-release-tag'], ['導入済みビルドのrelease tag', 'koboldcpp-release-tag'],
  ['installed executable sha-256', 'koboldcpp-sha256'], ['導入済み実行ファイルのsha-256', 'koboldcpp-sha256'],
  ['local connection profiles', 'model-profile-select'], ['ローカル接続プロファイル', 'model-profile-select'],
  ['loopback host', 'model-profile-host'], ['port', 'model-profile-port'], ['protocol', 'model-profile-protocol'],
  ['arguments json', 'mcp-prompts-open'], ['引数json', 'mcp-prompts-open'],
  ['read only retrieval result', 'mcp-prompts-open'], ['読み取り専用の取得結果', 'mcp-prompts-open'],
  ['read only content', 'mcp-resources-open'], ['読み取り専用の本文', 'mcp-resources-open'],
  ['allow rules json array', 'command-policy-json'], ['許可規則のjson配列', 'command-policy-json'],
  ['security scheme name', 'openapi-credential-scheme'], ['認証スキーム名', 'openapi-credential-scheme'],
  ['input json', 'openapi-operation-arguments'], ['入力値json', 'openapi-operation-arguments'],
  ['bearer token or header api key', 'openapi-credential-secret'],
  ['bearer tokenまたはheader api key', 'openapi-credential-secret'],
  ['embedding model id', 'model-profile-embedding-id'],
  ['completion api path', 'model-profile-generate-path'],
  ['tokenizer api path', 'model-profile-token-path'],
  ['embedding api path', 'model-profile-embedding-path'],
  ['model id', 'model-profile-model-id'],
  ['操作するサーバー', 'openapi-server-select'],
  ['server to operate on', 'openapi-server-select'],
  ['接続をテスト', 'model-profile-test-connection'],
  ['test connection', 'model-profile-test-connection'],
  ['表示名', 'model-profile-name'],
  ['display name', 'model-profile-name'],
];

export function resolveSettingsSearchTarget(query) {
  const text = String(query ?? '').trim().toLocaleLowerCase();
  return settingsSearchTargets.find(([term]) => text.includes(term))?.[1] ?? null;
}

export function renderConfigurationSettingReferences({ container, list, results, document = globalThis.document,
  translate = (text) => text } = {}) {
  if (!container || !list || typeof list.replaceChildren !== 'function' || typeof document?.createElement !== 'function'
      || typeof translate !== 'function') throw new TypeError('設定参照の描画要素が不正です。');
  const entries = Array.isArray(results) ? results.slice(0, 20) : [];
  list.replaceChildren();
  container.hidden = entries.length === 0;
  const format = (value) => typeof value === 'string' ? value : JSON.stringify(value);
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || typeof entry.label !== 'string' || typeof entry.purpose !== 'string') continue;
    const card = document.createElement('article');
    card.className = 'settings-reference-card';
    const title = document.createElement('h4');
    title.textContent = entry.label;
    const purpose = document.createElement('p');
    purpose.textContent = entry.purpose;
    const facts = document.createElement('dl');
    facts.className = 'settings-reference-facts';
    const values = [
      ['gui_reference_path', entry.path],
      ['gui_reference_current', entry.current], ['gui_reference_default', entry.default],
      ['gui_reference_constraints', entry.constraints], ['gui_reference_dependencies', entry.dependsOn],
      ['gui_reference_scope', entry.scope], ['gui_reference_applies_at', entry.appliesAt],
      ['gui_reference_editable', typeof entry.editable === 'boolean' ? translate(entry.editable ? 'gui_yes' : 'gui_no') : undefined],
    ];
    for (const [key, value] of values) {
      if (value === undefined) continue;
      const label = document.createElement('dt');
      label.textContent = translate(key);
      const detail = document.createElement('dd');
      detail.textContent = format(value);
      facts.append(label, detail);
    }
    card.append(title, purpose, facts);
    list.append(card);
  }
}

export function scheduleSettingsFrame(callback, { requestFrame, schedule, cancel }) {
  let completed = false;
  const run = () => {
    if (completed) return;
    completed = true;
    cancel(timer);
    callback();
  };
  const timer = schedule(run, 100);
  requestFrame(run);
}

export function connectSettingsSearchInset({ searchArea, content, ResizeObserverClass = globalThis.ResizeObserver }) {
  if (!searchArea || !content || typeof ResizeObserverClass !== 'function') {
    throw new TypeError('設定検索の固定領域が不足しています。');
  }
  const update = () => {
    const height = searchArea.getBoundingClientRect().height;
    if (Number.isFinite(height) && height > 0) {
      content.style.setProperty('--settings-search-inset', `${Math.ceil(height)}px`);
    }
  };
  const observer = new ResizeObserverClass(update);
  observer.observe(searchArea);
  update();
  return { refresh: update, disconnect: () => observer.disconnect() };
}

export function connectSettingsSearch({ input, status, groups, scrollContainer = null,
  targets = {}, requestFrame = (callback) => callback(), translate = (text) => text, reduceMotion = () => false,
  onGroupSelected = () => {}, refreshScrollInset = () => {}, getScrollInset = () => 0,
  getNavigationState = () => null, restoreNavigationState = () => {}, searchReferences, onReferencesChanged = () => {},
  findEntries = () => [], selectEntry = () => {}, showEntries = () => {} }) {
  if (!input || !status || !groups || typeof groups !== 'object') throw new TypeError('設定検索の要素が不足しています。');
  if (typeof translate !== 'function') throw new TypeError('設定検索の翻訳関数が不正です。');
  if (typeof reduceMotion !== 'function') throw new TypeError('動きの設定取得関数が不正です。');
  if (typeof requestFrame !== 'function') throw new TypeError('設定検索のフレーム予約関数が不正です。');
  if (searchReferences !== undefined && typeof searchReferences !== 'function') throw new TypeError('設定参照検索関数が不正です。');
  if (typeof onReferencesChanged !== 'function') throw new TypeError('設定参照結果の通知関数が不正です。');
  let expandedBeforeSearch = null;
  let scrollTopBeforeSearch = null;
  let navigationBeforeSearch = null;
  let searchRevision = 0;
  let focusTarget = null;
  const ensureTargetVisible = (target) => {
    const rect = target?.getBoundingClientRect?.();
    if (!rect || !scrollContainer?.clientHeight || !Number.isFinite(scrollContainer.scrollTop)) return;
    const inset = Math.max(0, Number(getScrollInset()) || 0);
    const targetHeight = Math.min(rect.height ?? 44, 44);
    if (rect.top < inset || rect.top + targetHeight > scrollContainer.clientHeight) {
      scrollContainer.scrollTop += rect.top - Math.max(120, inset + 8);
    }
  };
  const revealEntry = (entry, focus = false) => {
    if (!entry?.target) return;
    selectEntry(entry);
    for (let parent = entry.target.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
    focusTarget = entry.target;
    refreshScrollInset();
    entry.target.scrollIntoView({ block: 'start', behavior: 'instant' });
    // 最小化中などでネイティブのスクロールが反映されない場合も移動先を表示する。
    ensureTargetVisible(entry.target);
    if (focus) {
      if (!entry.target.matches?.('input, select, textarea, button')) entry.target.tabIndex = -1;
      entry.target.focus({ preventScroll: true });
    }
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') showEntries([], () => {});
    if (event.key !== 'Enter' || !focusTarget) return;
    event.preventDefault();
    showEntries([], () => {});
    focusTarget.focus({ preventScroll: true });
  });
  input.addEventListener('input', () => {
    const revision = ++searchRevision;
    const query = String(input.value ?? '').trim();
    let realignAfterReferences = () => {};
    if (!query || !searchReferences) onReferencesChanged([]);
    else Promise.resolve().then(() => searchReferences(query)).then((results) => {
      if (revision === searchRevision) {
        onReferencesChanged(Array.isArray(results) ? results.slice(0, 20) : []);
        realignAfterReferences();
      }
    }).catch(() => { if (revision === searchRevision) onReferencesChanged([]); });
    if (query && expandedBeforeSearch === null) {
      expandedBeforeSearch = new Map(Object.entries(groups).map(([id, element]) => [id, Boolean(element?.open)]));
      navigationBeforeSearch = getNavigationState();
      scrollTopBeforeSearch = Number.isFinite(scrollContainer?.scrollTop) ? scrollContainer.scrollTop : null;
    }
    if (!query && expandedBeforeSearch !== null) {
      restoreNavigationState(navigationBeforeSearch);
      for (const [id, element] of Object.entries(groups)) {
        if (element && !element.hasAttribute?.('data-static-group')) element.open = expandedBeforeSearch.get(id) ?? false;
      }
      if (scrollContainer && scrollTopBeforeSearch !== null) {
        const restoreScrollTop = scrollTopBeforeSearch;
        requestFrame(() => {
          if (revision === searchRevision) scrollContainer.scrollTop = restoreScrollTop;
        });
      }
      expandedBeforeSearch = null;
      scrollTopBeforeSearch = null;
      navigationBeforeSearch = null;
      focusTarget = null;
      showEntries([], () => {});
      status.textContent = '';
      return;
    }
    const entries = findEntries(query);
    showEntries(entries, entry => { showEntries([], () => {}); revealEntry(entry, true); });
    const aliasTarget = targets[resolveSettingsSearchTarget(query)];
    const matchingGroups = resolveSettingsSearchGroups(query);
    if (entries.length && !(aliasTarget && matchingGroups.length) && matchingGroups.length <= 1) {
      // 既存の別名に対応する移動先があれば、同じ候補の中で優先する。
      const selected = entries.find(entry => entry.target === aliasTarget) ?? entries[0];
      revealEntry(selected);
      // 参照情報の描画後に移動先が押し出された場合は再表示する。
      realignAfterReferences = () => requestFrame(() => {
        if (revision === searchRevision) revealEntry(selected);
      });
      status.textContent = translate('該当する設定を表示しました。Enterキーで設定へ移動できます。');
      return;
    }
    if (matchingGroups.length) onGroupSelected(matchingGroups[0]);
    const expandedGroups = new Set(matchingGroups);
    for (const id of matchingGroups) {
      for (const parent of settingsGroups.find((item) => item.id === id)?.parents ?? []) expandedGroups.add(parent);
    }
    for (const [id, element] of Object.entries(groups)) {
      if (element && !element.hasAttribute?.('data-static-group')) element.open = expandedGroups.has(id);
    }
    focusTarget = null;
    if (matchingGroups.length === 1) {
      const targetId = resolveSettingsSearchTarget(query);
      const specificTarget = targetId ? targets[targetId] : null;
      const fallbackTarget = groups[matchingGroups[0]]?.querySelector?.(':scope > h3, :scope > summary');
      focusTarget = specificTarget && !specificTarget.disabled && !specificTarget.matches?.(':disabled')
        ? specificTarget : fallbackTarget ?? null;
      if (focusTarget === fallbackTarget && fallbackTarget?.tagName === 'H3') fallbackTarget.tabIndex = -1;
    }
    status.textContent = matchingGroups.length > 1
      ? translate('複数の設定に該当しました。該当する設定をご確認ください。')
      : matchingGroups.length === 1 ? translate('該当する設定を表示しました。Enterキーで設定へ移動できます。')
      : input.value.trim() ? translate('該当する設定がありません。') : '';
    const navigationTarget = matchingGroups[0];
    if (navigationTarget) {
      const targetId = resolveSettingsSearchTarget(query);
      const target = targetId ? targets[targetId] : null;
      const destination = target ?? groups[navigationTarget];
      for (let parent = target?.parentElement; parent; parent = parent.parentElement) {
        if (parent.tagName === 'DETAILS') parent.open = true;
      }
      const scroll = (immediate = false) => {
        if (revision !== searchRevision) return;
        refreshScrollInset();
        destination?.scrollIntoView({ block: 'start', behavior: immediate || reduceMotion() ? 'instant' : 'smooth' });
        ensureTargetVisible(destination);
      };
      // 参照結果の非同期描画で移動先が押し下げられた場合だけ位置を補正する。
      realignAfterReferences = () => requestFrame(() => {
        if (revision !== searchRevision || !scrollContainer?.clientHeight) return;
        const rect = destination?.getBoundingClientRect?.();
        if (rect && (rect.top < (Number(getScrollInset()) || 0)
            || rect.top + Math.min(rect.height, 44) > scrollContainer.clientHeight)) scroll(true);
      });
      if (target) requestFrame(() => scroll());
      else scroll();
    }
  });
}
