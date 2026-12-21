export async function inspectSettingsSearchStickyNavigation() {
  const input = document.querySelector('#settings-search');
  const area = document.querySelector('#settings-search-area');
  const target = document.querySelector('#model-profile-token-path');
  const selectedTab = document.querySelector('#settings-navigation [role="tab"][aria-selected="true"]');
  const scrolling = document.scrollingElement;
  if (!input || !area || !target || !selectedTab || input.value || !scrolling) {
    throw new Error('Sticky settings search probe requires an open settings view and an empty search.');
  }
  const originalScroll = scrolling.scrollTop;
  const originalFocus = document.activeElement;
  const measure = () => {
    const search = area.getBoundingClientRect();
    const field = target.getBoundingClientRect();
    const searchBottom = search.bottom;
    const targetTop = field.top;
    return { searchBottom, searchTop: search.top, targetTop, targetBottom: field.bottom, viewportHeight: innerHeight,
      scrollMargin: getComputedStyle(target).scrollMarginBlockStart, scrollTop: scrolling.scrollTop,
      visible: target.checkVisibility() && field.width > 0 && field.height > 0
        && targetTop >= searchBottom - 1 && field.bottom <= innerHeight + 1 };
  };
  try {
    input.focus({ preventScroll: true });
    input.value = 'Tokenizer API path';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const deadline = Date.now() + 5000;
    let previous;
    let stable = 0;
    let layout = measure();
    while (Date.now() < deadline) {
      stable = layout.visible && previous !== undefined && Math.abs(layout.targetTop - previous) <= 0.5 ? stable + 1 : 0;
      if (stable >= 3) break;
      previous = layout.targetTop;
      await new Promise((resolve) => setTimeout(resolve, 20));
      layout = measure();
    }
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.dispatchEvent(enter);
    const targetFocused = enter.defaultPrevented && document.activeElement === target;
    return { ...layout, targetFocused, passed: stable >= 3 && targetFocused };
  } finally {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (selectedTab.getAttribute('aria-selected') !== 'true') selectedTab.click();
    const restoreDeadline = Date.now() + 5000;
    const status = document.querySelector('#settings-search-status');
    while (Date.now() < restoreDeadline && (selectedTab.getAttribute('aria-selected') !== 'true' || status?.textContent)) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (selectedTab.getAttribute('aria-selected') !== 'true' || status?.textContent) {
      throw new Error('Settings search did not restore the selected tab.');
    }
    scrolling.scrollTop = originalScroll;
    if (originalFocus instanceof HTMLElement && originalFocus.isConnected) originalFocus.focus({ preventScroll: true });
  }
}

export function isStableSearchLayout(previous, current) {
  return Boolean(previous && current && Math.abs(previous.top - current.top) <= 0.5
    && previous.height === current.height && previous.width === current.width && previous.viewport === current.viewport);
}

// 設定機能の局所検証では検索の代表操作だけを準備確認に使う。
// 検索実装の変更と全件GUI検証では従来の全経路を実行する。
export async function inspectFocusedSettingsSearch() {
  const input = document.querySelector('#settings-search');
  const status = document.querySelector('#settings-search-status');
  const target = document.querySelector('#gui-auto-scroll');
  const group = document.querySelector('#display-settings-details');
  const panel = document.querySelector('#settings-panel');
  const scroll = document.scrollingElement;
  if (!input || !status || !target || !group || !panel || !scroll || input.value || panel.hidden) return false;
  const initialOpen = group.open;
  const initialScroll = scroll.scrollTop;
  const deadline = Date.now() + 5000;
  let found = false;
  try {
    input.value = 'auto-scroll';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    while (Date.now() < deadline) {
      if (group.open && target.checkVisibility() && status.textContent) { found = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  } finally {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const restoreDeadline = Date.now() + 5000;
    while ((status.textContent || group.open !== initialOpen) && Date.now() < restoreDeadline) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    scroll.scrollTop = initialScroll;
  }
  return found && !status.textContent && group.open === initialOpen;
}

export const settingsSearchSmokeScript = `(async () => {
      const isStableSearchLayout = (${isStableSearchLayout.toString()});
      const input = document.querySelector('#settings-search');
      const status = document.querySelector('#settings-search-status');
      const settingsViewVisible = !document.querySelector('#settings-panel')?.hidden;
      const settingsSearchPlacements = [];
      const viewportBoundaryTolerance = 1;
      const scrollContainer = document.scrollingElement;
      const initialScrollTop = scrollContainer?.scrollTop ?? 0;
      const groups = {
        background: document.querySelector('#background-settings-details'),
        general: document.querySelector('#display-settings-details'), model: document.querySelector('#model-settings-details'),
        generation: document.querySelector('#model-generation-settings-details'),
        tools: document.querySelector('#mcp-settings-details'), command: document.querySelector('#command-policy-details'),
        openapi: document.querySelector('#openapi-settings-details'), 'web-search': document.querySelector('#web-search-settings-details'),
        'model-profile': document.querySelector('#model-profile-manager'),
      };
      const settingsSearchGroupTabs = { background: 'background', general: 'display', application: 'application', model: 'model-connection',
        generation: 'generation', tools: 'mcp', command: 'command-policy', openapi: 'openapi',
        'web-search': 'web-search', 'model-profile': 'model-connection' };
      if (!input || !status || Object.values(groups).some((group) => !group)) return { available: false, settingsViewVisible };
      if (!settingsViewVisible) return { available: false, settingsViewVisible };
      const initialOpenStates = Object.fromEntries(Object.entries(groups).map(([id, group]) => [id, group.open]));
      const nextFrame = () => new Promise((resolve) => {
        const fallback = setTimeout(() => {
          cancelAnimationFrame(frame);
          document.documentElement.getBoundingClientRect();
          resolve();
        }, 25);
        const frame = requestAnimationFrame(() => { clearTimeout(fallback); resolve(); });
      });
      const waitForLayout = async () => { await nextFrame(); await nextFrame(); };
      const waitForScrollSettled = async (started) => {
        const deadline = Date.now() + 2000;
        const sample = () => ({ top: scrollContainer?.scrollTop ?? 0, height: scrollContainer?.scrollHeight ?? 0,
          width: window.innerWidth, viewport: window.innerHeight });
        let previous = sample();
        let stableFrames = 0;
        while (Date.now() < deadline && stableFrames < 3) {
          await nextFrame();
          const current = sample();
          stableFrames = started() && isStableSearchLayout(previous, current) ? stableFrames + 1 : 0;
          previous = current;
        }
        if (stableFrames < 3) throw new Error('設定検索の描画が安定しませんでした。');
      };
      const waitForRestoredScroll = async () => {
        const deadline = Date.now() + 5000;
        while (Math.abs((scrollContainer?.scrollTop ?? 0) - initialScrollTop) > 1 && Date.now() < deadline) {
          await nextFrame();
        }
        await waitForLayout();
      };
      const search = async (query, targetId, targetControlId = null) => {
        const targetIds = Array.isArray(targetId) ? targetId : targetId ? [targetId] : [];
        let scrollObserved = false;
        const scrollIntoView = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function (...args) {
          scrollObserved = true;
          return scrollIntoView.apply(this, args);
        };
        try {
          input.value = query; input.dispatchEvent(new Event('input', { bubbles: true }));
          if (targetIds.length) await waitForScrollSettled(() => scrollObserved);
        } finally { Element.prototype.scrollIntoView = scrollIntoView; }
        if (targetIds.length) {
          const viewport = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight,
            width: window.innerWidth, height: window.innerHeight };
          const documentScroll = document.scrollingElement;
          for (const target of targetIds) {
            const control = target === targetId && targetControlId ? document.getElementById(targetControlId) : null;
            const summary = groups[target]?.querySelector(':scope > summary');
            const measuredTarget = control ?? document.querySelector('#settings-tab-' + settingsSearchGroupTabs[target]) ?? summary;
            const rect = measuredTarget?.getBoundingClientRect();
            const measuredRect = rect && { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
              width: rect.width, height: rect.height };
            const searchRect = document.querySelector('#settings-search-area')?.getBoundingClientRect();
            const occludedBySearch = Boolean(measuredRect && searchRect
              && measuredRect.left < searchRect.right - viewportBoundaryTolerance
              && measuredRect.right > searchRect.left + viewportBoundaryTolerance
              && measuredRect.top < searchRect.bottom - viewportBoundaryTolerance
              && measuredRect.bottom > searchRect.top + viewportBoundaryTolerance);
            settingsSearchPlacements.push({ name: target, rect: measuredRect, viewport, occludedBySearch,
              scrollTop: documentScroll?.scrollTop ?? 0,
              maxScrollTop: documentScroll ? Math.max(0, documentScroll.scrollHeight - documentScroll.clientHeight) : 0,
              reachable: Boolean(!occludedBySearch && measuredRect && measuredRect.width > 0 && measuredRect.height > 0
                && measuredRect.left >= viewport.left - viewportBoundaryTolerance
                && measuredRect.right <= viewport.right + viewportBoundaryTolerance
                && measuredRect.top >= viewport.top - viewportBoundaryTolerance
                && measuredRect.bottom <= viewport.bottom + viewportBoundaryTolerance) });
          }
        }
        return Object.fromEntries(Object.entries(groups).map(([id, group]) => [id, group.open]));
      };
      const generalState = await search('auto-scroll', 'general');
      const generalOpened = generalState.general;
      const modelState = await search('embedding', 'model');
      const modelOpened = modelState.model;
      const generationState = await search('temperature', 'generation');
      const generationOpened = generationState.generation;
      const toolsState = await search('MCP', 'tools');
      const toolsOpened = toolsState['tools'] && /該当/.test(status.textContent);
      const mcpTokenState = await search('MCP token', 'tools');
      const mcpTokenOpened = mcpTokenState.tools && !mcpTokenState.model;
      const genericTokenState = await search('token', 'model');
      const genericTokenDisambiguated = genericTokenState.model && genericTokenState.tools
        && !genericTokenState.general && /複数/.test(status.textContent);
      const focusBeforeAmbiguousEnter = document.activeElement;
      const ambiguousEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      input.dispatchEvent(ambiguousEnter);
      const ambiguousSearchKeepsFocus = !ambiguousEnter.defaultPrevented && document.activeElement === focusBeforeAmbiguousEnter;
      const openApiState = await search('OpenAPI連携', 'openapi');
      const openApiOpened = openApiState['openapi'];
      const webSearchState = await search('Web検索設定', 'web-search');
      const webSearchOpened = webSearchState['web-search'];
      const commandState = await search('コマンド許可規則', 'command');
      const commandOpened = commandState['command'];
      const profileState = await search('接続profile', 'model-profile');
      const profileOpened = profileState.model && profileState['model-profile'] && !profileState.general;
      const connectionProfileState = await search('connection profile', 'model-profile');
      const connectionProfileOpened = connectionProfileState.model && connectionProfileState['model-profile'] && !connectionProfileState.general;
      const labelRouteCases = [
        { name: 'appearance-setting-ja', query: '画面テーマ', target: 'general', control: 'gui-theme-select', excluded: 'model' },
        { name: 'appearance-setting-en', query: 'Appearance', target: 'general', control: 'gui-theme-select', excluded: 'model' },
        { name: 'display-name-setting', query: 'Conversation text size', target: 'general', control: 'gui-font-scale', excluded: 'model' },
        { name: 'conversation-width-setting', query: 'Conversation width', target: 'general', control: 'gui-conversation-width', excluded: 'model' },
        { name: 'build-selection-setting', query: 'Automatic detection or explicit selection', target: 'model', control: 'koboldcpp-build-request', excluded: 'model-profile' },
        { name: 'active-connection-profile-en', query: 'Local connection profiles', target: 'model', control: 'model-profile-select', excluded: 'model-profile' },
        { name: 'profile-host-en', query: 'Loopback host', target: 'model-profile', control: 'model-profile-host', excluded: 'general' },
        { name: 'profile-port-en', query: 'Port', target: 'model-profile', control: 'model-profile-port', excluded: 'general' },
        { name: 'profile-protocol-en', query: 'Protocol', target: 'model-profile', control: 'model-profile-protocol', excluded: 'general' },
        { name: 'mcp-prompt-arguments-en', query: 'Arguments JSON', target: 'tools', control: 'mcp-prompts-open', excluded: 'command' },
        { name: 'mcp-prompt-result-en', query: 'Read only retrieval result', target: 'tools', control: 'mcp-prompts-open', excluded: 'command' },
        { name: 'mcp-resource-content-en', query: 'Read only content', target: 'tools', control: 'mcp-resources-open', excluded: 'command' },
        { name: 'command-allow-rules-en', query: 'Allow rules JSON array', target: 'command', control: 'command-policy-json', excluded: 'openapi' },
        { name: 'openapi-scheme-en', query: 'Security scheme name', target: 'openapi', control: 'openapi-credential-scheme', excluded: 'tools' },
        { name: 'openapi-input-json-en', query: 'Input JSON', target: 'openapi', control: 'openapi-operation-arguments', excluded: 'tools' },
        { name: 'active-connection-profile', query: 'ローカル接続プロファイル', target: 'model', control: 'model-profile-select', excluded: 'model-profile' },
        { name: 'profile-display-name', query: '表示名', target: 'model-profile', control: 'model-profile-name', excluded: 'general' },
        { name: 'profile-display-name-en', query: 'Display name', target: 'model-profile', control: 'model-profile-name', excluded: 'general' },
        { name: 'profile-model-id', query: 'Model ID', target: 'model-profile', control: 'model-profile-model-id', excluded: 'general' },
        { name: 'profile-completion-path', query: 'Completion API path', target: 'model-profile', control: 'model-profile-generate-path', excluded: 'openapi' },
        { name: 'profile-embedding-id', query: 'Embedding Model ID', target: 'model-profile', control: 'model-profile-embedding-id', excluded: 'general' },
        { name: 'profile-embedding-path', query: 'Embedding API path', target: 'model-profile', control: 'model-profile-embedding-path', excluded: 'openapi' },
        { name: 'profile-connection-test', query: '接続をテスト', target: 'model-profile', control: 'model-profile-test-connection', excluded: 'general' },
        { name: 'profile-connection-test-en', query: 'Test connection', target: 'model-profile', control: 'model-profile-test-connection', excluded: 'general' },
        { name: 'profile-image-capability', query: '画像', target: 'model-profile', excluded: 'general' },
        { name: 'profile-audio-capability', query: '音声', target: 'model-profile', excluded: 'general' },
        { name: 'openapi-server-select', query: '操作するサーバー', target: 'openapi', control: 'openapi-server-select', excluded: 'tools' },
        { name: 'openapi-server-select-en', query: 'Server to operate on', target: 'openapi', control: 'openapi-server-select', excluded: 'tools' },
        { name: 'openapi-credential-field', query: 'Bearer tokenまたはheader API key', target: 'openapi', control: 'openapi-credential-secret', excluded: 'tools' },
        { name: 'openapi-credential-field-en', query: 'Bearer token or header API key', target: 'openapi', control: 'openapi-credential-secret', excluded: 'tools' },
      ];
      const settingsSearchLabelRoutes = [];
      for (const route of labelRouteCases) {
        const state = await search(route.query, route.target, route.control);
        let keyboardTargetFocused = null;
        if (route.control) {
          const control = document.getElementById(route.control);
          const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
          input.dispatchEvent(enter);
          const expectedTarget = control.disabled || control.matches(':disabled')
            ? groups[route.target]?.querySelector(':scope > summary') : control;
          keyboardTargetFocused = enter.defaultPrevented && document.activeElement === expectedTarget;
        }
        settingsSearchLabelRoutes.push({ name: route.name, expectedGroup: route.target,
          opened: Boolean(state[route.target]), competingGroupClosed: !state[route.excluded], keyboardTargetFocused });
      }
      const settingsSearchLabelRoutesPassed = settingsSearchLabelRoutes.length === labelRouteCases.length
        && settingsSearchLabelRoutes.every((route) => route.opened && route.competingGroupClosed
          && (route.keyboardTargetFocused === null || route.keyboardTargetFocused));
      const tokenizerState = await search('Tokenizer API path', 'model-profile', 'model-profile-token-path');
      const tokenizerOpened = tokenizerState.model && tokenizerState['model-profile'] && !tokenizerState.general;
      input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));
      await waitForRestoredScroll();
      const finalScrollTop = scrollContainer?.scrollTop ?? 0;
      const settingsSearchScrollRestored = Math.abs(finalScrollTop - initialScrollTop) <= 1;
      const settingsSearchLayoutValid = settingsSearchPlacements.length === 42
        && settingsSearchPlacements.every((placement) => placement.reachable);
      const groupsRestored = Object.entries(groups).every(([id, group]) => group.open === initialOpenStates[id]);
      const statusCleared = status.textContent === '';
      return { available: true, settingsViewVisible, generalOpened, modelOpened, generationOpened, toolsOpened, mcpTokenOpened, genericTokenDisambiguated,
        ambiguousSearchKeepsFocus,
        openApiOpened, webSearchOpened, commandOpened, profileOpened, connectionProfileOpened,
        settingsSearchLabelRoutesPassed, settingsSearchLabelRoutes, tokenizerOpened,
        cleared: groupsRestored && statusCleared, groupsRestored, statusCleared,
        settingsSearchScrollRestored, initialScrollTop, finalScrollTop, settingsSearchLayoutValid, settingsSearchPlacements };
    })()`;

const requiredChecks = [
  "available",
  "settingsViewVisible",
  "generalOpened",
  "modelOpened",
  "generationOpened",
  "toolsOpened",
  "mcpTokenOpened",
  "genericTokenDisambiguated",
  "ambiguousSearchKeepsFocus",
  "openApiOpened",
  "webSearchOpened",
  "commandOpened",
  "profileOpened",
  "connectionProfileOpened",
  "settingsSearchLabelRoutesPassed",
  "tokenizerOpened",
  "cleared",
  "groupsRestored",
  "statusCleared",
  "settingsSearchScrollRestored",
  "settingsSearchLayoutValid"
];

export function assessSettingsSearchSmoke(result) {
  return Boolean(result && requiredChecks.every((key) => result[key] === true));
}

export function describeSettingsSearchSmokeFailures(result) {
  return requiredChecks.filter((key) => result?.[key] !== true);
}

export function requireSettingsSearchSmoke(result) {
  const failures = describeSettingsSearchSmokeFailures(result);
  if (failures.length) throw new Error(`設定検索の検証に失敗しました: ${failures.join(', ')}`);
  return true;
}
