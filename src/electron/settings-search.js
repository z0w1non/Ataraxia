const settingsGroups = [
  { id: 'general', terms: ['一般', 'general', '実行設定', 'appearance', 'theme', 'テーマ', 'display', '表示', 'conversation text size',
    'conversation width', 'text size', '会話', '文字', 'font', '幅', 'motion', '動き', '自動追従', '追従', 'auto-scroll', 'auto scroll', 'scroll', 'follow'], fallbackTerms: ['設定', 'settings', 'config'] },
  { id: 'model-profile', parents: ['model'], terms: ['connection profile', 'display name', 'model id', 'completion API path',
    'embedding model id', 'embedding API path', 'connection test', 'test connection', 'tokenizer API path', 'tokenizer API', 'tokenizer path',
    'tokenizer', 'loopback host', 'port', 'protocol', '表示名', 'Model ID', 'Completion API path', 'Embedding Model ID', 'Embedding API path',
    '接続をテスト', '画像', 'image', '音声', 'audio', '接続profile', '接続プロファイル', 'profile manager', 'profile管理', 'プロファイル管理', 'profile', 'プロファイル'] },
  { id: 'model', terms: ['local connection profiles', 'ローカル接続プロファイル', 'automatic detection', 'explicit selection',
    '自動判定', 'モデル', 'model', 'kobold', 'connection', '接続', 'token', 'トークン', 'parameter', 'パラメータ', 'temperature', '温度', 'thinking', '思考', 'workflow', 'ワークフロー', '画像', 'image', '音声', 'audio', '音声認識', 'transcription', 'embedding', '埋め込み', 'gguf', 'ビルド', 'build'] },
  { id: 'tools', terms: ['read only retrieval result', 'read only content', 'arguments json', '読み取り専用の取得結果', '読み取り専用の本文', '引数JSON', 'mcp', 'tool', 'tools', 'ツール', 'サーバー', 'server', 'resource', 'リソース', 'prompt', 'oauth', 'bearer', 'token'] },
  { id: 'command', terms: ['allow rules json array', '許可規則のJSON配列', 'allow rules', 'command', 'コマンド', 'permission', '権限', '許可規則', 'allowlist', 'harness'] },
  { id: 'openapi', terms: ['security scheme name', 'input json', '認証スキーム名', '入力値JSON', 'Bearer tokenまたはheader API key', '操作するサーバー', 'server to operate on', 'header API key', 'api server',
    'openapi', 'open api', 'api', '資格情報', 'credential', 'api key'] },
  { id: 'web-search', terms: ['web search', 'web検索', '検索', 'search', 'searxng', 'endpoint', '検索結果', 'ページ読取'] },
];

export function resolveSettingsSearchGroups(query) {
  const text = String(query ?? '').trim().toLocaleLowerCase();
  if (!text) return [];
  const candidates = settingsGroups.map((group, index) => {
    const matchedTerms = group.terms.filter((term) => text.includes(term.toLocaleLowerCase()));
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
  ['appearance', 'gui-theme-select'], ['画面テーマ', 'gui-theme-select'], ['theme', 'gui-theme-select'], ['テーマ', 'gui-theme-select'],
  ['conversation text size', 'gui-font-scale'], ['会話の文字サイズ', 'gui-font-scale'],
  ['conversation width', 'gui-conversation-width'], ['会話の幅', 'gui-conversation-width'],
  ['automatic detection or explicit selection', 'koboldcpp-build-request'], ['自動判定または明示選択', 'koboldcpp-build-request'],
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

export function connectSettingsSearch({ input, status, groups, scrollContainer = null,
  targets = {}, requestFrame = (callback) => callback(), translate = (text) => text, reduceMotion = () => false }) {
  if (!input || !status || !groups || typeof groups !== 'object') throw new TypeError('設定検索の要素が不足しています。');
  if (typeof translate !== 'function') throw new TypeError('設定検索の翻訳関数が不正です。');
  if (typeof reduceMotion !== 'function') throw new TypeError('動きの設定取得関数が不正です。');
  if (typeof requestFrame !== 'function') throw new TypeError('設定検索のフレーム予約関数が不正です。');
  let expandedBeforeSearch = null;
  let scrollTopBeforeSearch = null;
  let searchRevision = 0;
  let focusTarget = null;
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !focusTarget) return;
    event.preventDefault();
    focusTarget.focus({ preventScroll: true });
  });
  input.addEventListener('input', () => {
    const revision = ++searchRevision;
    const query = String(input.value ?? '').trim();
    if (query && expandedBeforeSearch === null) {
      expandedBeforeSearch = new Map(Object.entries(groups).map(([id, element]) => [id, Boolean(element?.open)]));
      scrollTopBeforeSearch = Number.isFinite(scrollContainer?.scrollTop) ? scrollContainer.scrollTop : null;
    }
    if (!query && expandedBeforeSearch !== null) {
      for (const [id, element] of Object.entries(groups)) {
        if (element) element.open = expandedBeforeSearch.get(id) ?? false;
      }
      if (scrollContainer && scrollTopBeforeSearch !== null) {
        const restoreScrollTop = scrollTopBeforeSearch;
        requestFrame(() => {
          if (revision === searchRevision) scrollContainer.scrollTop = restoreScrollTop;
        });
      }
      expandedBeforeSearch = null;
      scrollTopBeforeSearch = null;
      focusTarget = null;
      status.textContent = '';
      return;
    }
    const matchingGroups = resolveSettingsSearchGroups(query);
    const expandedGroups = new Set(matchingGroups);
    for (const id of matchingGroups) {
      for (const parent of settingsGroups.find((item) => item.id === id)?.parents ?? []) expandedGroups.add(parent);
    }
    for (const [id, element] of Object.entries(groups)) {
      if (element) element.open = expandedGroups.has(id);
    }
    focusTarget = null;
    if (matchingGroups.length === 1) {
      const targetId = resolveSettingsSearchTarget(query);
      const specificTarget = targetId ? targets[targetId] : null;
      const fallbackTarget = groups[matchingGroups[0]]?.querySelector?.(':scope > summary');
      focusTarget = specificTarget && !specificTarget.disabled && !specificTarget.matches?.(':disabled')
        ? specificTarget : fallbackTarget ?? null;
    }
    status.textContent = matchingGroups.length > 1
      ? translate('複数の設定に該当しました。該当する設定をご確認ください。')
      : matchingGroups.length === 1 ? translate('該当する設定を表示しました。Enterキーで設定へ移動できます。')
      : input.value.trim() ? translate('該当する設定がありません。') : '';
    const navigationTarget = matchingGroups[0];
    if (navigationTarget) {
      const targetId = resolveSettingsSearchTarget(query);
      const target = targetId ? targets[targetId] : null;
      const scroll = () => {
        if (revision !== searchRevision) return;
        (target ?? groups[navigationTarget])?.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'instant' : 'smooth' });
      };
      if (target) requestFrame(scroll);
      else scroll();
    }
  });
}
