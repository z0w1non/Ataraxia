export async function inspectSettingsSearchStickyNavigation(waitForDom) {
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
  const nextFrame = () => new Promise((resolve) => {
    const fallback = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 25);
    const frame = requestAnimationFrame(() => { clearTimeout(fallback); resolve(); });
  });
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
      await nextFrame();
      layout = measure();
    }
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.dispatchEvent(enter);
    const targetFocused = enter.defaultPrevented && document.activeElement === target;
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#settings-tab-display').click();
    const definition = document.querySelector('#structured-state-settings-details h3');
    input.focus({ preventScroll: true });
    input.value = definition.textContent.trim().slice(0, -1);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await waitForDom(() => definition.checkVisibility(), { timeoutMs: 5000 });
    const crossTabSearch = definition.checkVisibility()
      && document.querySelector('#settings-tab-structured-state').getAttribute('aria-selected') === 'true';
    return { ...layout, targetFocused, crossTabSearch, passed: stable >= 3 && targetFocused && crossTabSearch };
  } finally {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (selectedTab.getAttribute('aria-selected') !== 'true') selectedTab.click();
    const status = document.querySelector('#settings-search-status');
    await waitForDom(() => selectedTab.getAttribute('aria-selected') === 'true' && !status?.textContent, { timeoutMs: 5000 });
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
export async function inspectFocusedSettingsSearch(waitForDom) {
  const input = document.querySelector('#settings-search');
  const status = document.querySelector('#settings-search-status');
  const target = document.querySelector('#gui-auto-scroll');
  const group = document.querySelector('#display-settings-details');
  const panel = document.querySelector('#settings-panel');
  const scroll = document.scrollingElement;
  if (!input || !status || !target || !group || !panel || !scroll || input.value || panel.hidden) return false;
  const initialOpen = group.checkVisibility();
  const initialScroll = scroll.scrollTop;
  let found = false;
  try {
    input.value = 'auto-scroll';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    found = await waitForDom(() => group.checkVisibility() && target.checkVisibility() && Boolean(status.textContent), { timeoutMs: 5000 });
  } finally {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await waitForDom(() => !status.textContent && group.checkVisibility() === initialOpen, { timeoutMs: 5000 });
    scroll.scrollTop = initialScroll;
  }
  return found && !status.textContent && group.checkVisibility() === initialOpen;
}

export const settingsSearchSmokeScript = `(async () => {
      const isStableSearchLayout = (${isStableSearchLayout.toString()});
      const input = document.querySelector('#settings-search');
      const status = document.querySelector('#settings-search-status');
      const settingsViewVisible = !document.querySelector('#settings-panel')?.hidden;
      const settingsSearchPlacements = [];
      const timing = { searchCount: 0, scrollLayoutWaitMs: 0, placementReadMs: 0, referenceIpcMs: 0 };
      let nativeScrollChecked = false;
      const viewportBoundaryTolerance = 1;
      const scrollContainer = document.scrollingElement;
      const initialScrollTop = scrollContainer?.scrollTop ?? 0;
      const groups = {
        background: document.querySelector('#background-settings-details'),
        general: document.querySelector('#display-settings-details'), model: document.querySelector('#settings-page-model-connection'),
        media: document.querySelector('#settings-page-media-generation'),
        generation: document.querySelector('#model-generation-settings-details'),
        tools: document.querySelector('#mcp-settings-details'), command: document.querySelector('#command-policy-details'),
        openapi: document.querySelector('#openapi-settings-details'), 'web-search': document.querySelector('#web-search-settings-details'),
        'model-profile': document.querySelector('#model-profile-manager'),
      };
      const settingsSearchGroupTabs = { background: 'background', general: 'display', application: 'application', model: 'model-connection', media: 'media-generation',
        generation: 'generation', tools: 'mcp', command: 'command-policy', openapi: 'openapi',
        'web-search': 'web-search', 'model-profile': 'model-connection' };
      if (!input || !status || Object.values(groups).some((group) => !group)) return { available: false, settingsViewVisible };
      if (!settingsViewVisible) return { available: false, settingsViewVisible };
      const { resolveSettingsSearchGroups } = await import('./settings-search.js');
      const initialOpenStates = Object.fromEntries(Object.entries(groups).map(([id, group]) => [id, group.hasAttribute('data-static-group')]));
      const nextFrame = () => new Promise((resolve) => {
        const fallback = setTimeout(() => {
          cancelAnimationFrame(frame);
          document.documentElement.getBoundingClientRect();
          resolve();
        }, 25);
        const frame = requestAnimationFrame(() => { clearTimeout(fallback); resolve(); });
      });
      const waitForLayout = async () => { await nextFrame(); await nextFrame(); };
      const waitForScrollSettled = async (started, instant) => {
        const deadline = Date.now() + 2000;
        const sample = () => ({ top: scrollContainer?.scrollTop ?? 0, height: scrollContainer?.scrollHeight ?? 0,
          width: window.innerWidth, viewport: window.innerHeight });
        let previous = sample();
        // 即時スクロールでは同期読取りを最初の観測とし、以後の描画でも安定を確認する。
        let stableFrames = instant && started() ? 1 : 0;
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
        timing.searchCount++;
        const targetIds = Array.isArray(targetId) ? targetId : targetId ? [targetId] : [];
        const preserveScrollMotion = targetIds.length > 0 && !nativeScrollChecked;
        let scrollObserved = false;
        let scrollTarget = null;
        // 設定の開示見出しは非表示のため、グループの先頭領域を測る。
        const measureTarget = (element) => {
          const rect = element?.getBoundingClientRect();
          if (!rect || !element.matches('[data-static-group]')) return rect;
          const height = Math.min(rect.height, 44);
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.top + height,
            width: rect.width, height };
        };
        const scrollIntoView = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function (...args) {
          scrollObserved = true;
          scrollTarget = this;
          if (preserveScrollMotion) {
            nativeScrollChecked = true;
            return scrollIntoView.apply(this, args);
          }
          // 各移動先の配置は同じ方法で測り、繰り返す検索のアニメーションを省く。
          const options = args[0] && typeof args[0] === 'object' ? args[0] : {};
          return scrollIntoView.call(this, { ...options, behavior: 'instant' });
        };
        try {
          input.value = query; input.dispatchEvent(new Event('input', { bubbles: true }));
          const waitStarted = performance.now();
          if (targetIds.length) await waitForScrollSettled(() => {
            const rect = measureTarget(scrollTarget);
            const searchBottom = document.querySelector('#settings-search-area')?.getBoundingClientRect().bottom ?? 0;
            return scrollObserved && rect && rect.top >= searchBottom - 1 && rect.bottom <= innerHeight + 1;
          }, !preserveScrollMotion).catch((error) => { throw new Error('設定検索の移動先が表示されませんでした: ' + query
            + ' ' + JSON.stringify({ target: scrollTarget?.id, tag: scrollTarget?.tagName, text: scrollTarget?.textContent?.trim().slice(0, 80),
              selected: document.querySelector('#settings-navigation [aria-selected="true"]')?.id,
              rect: scrollTarget?.getBoundingClientRect().toJSON(),
              viewport: innerHeight,
              scrollTop: scrollContainer?.scrollTop, scrollHeight: scrollContainer?.scrollHeight,
              searchBottom: document.querySelector('#settings-search-area')?.getBoundingClientRect().bottom }), { cause: error }); });
          timing.scrollLayoutWaitMs += performance.now() - waitStarted;
        } finally { Element.prototype.scrollIntoView = scrollIntoView; }
        if (targetIds.length) {
          const placementStarted = performance.now();
          const viewport = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight,
            width: window.innerWidth, height: window.innerHeight };
          const documentScroll = document.scrollingElement;
          for (const target of targetIds) {
            const control = target === targetId && targetControlId ? document.getElementById(targetControlId) : null;
            const summary = groups[target]?.querySelector(':scope > h3');
            const measuredTarget = control ?? (target === targetIds[0] ? scrollTarget : null)
              ?? summary ?? document.querySelector('#settings-tab-' + settingsSearchGroupTabs[target]);
            const rect = measureTarget(measuredTarget);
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
          timing.placementReadMs += performance.now() - placementStarted;
        }
        const matched = resolveSettingsSearchGroups(query);
        return Object.fromEntries(Object.keys(groups).map(id => [id, matched.includes(id)
          || matched.some(child => child === 'model-profile' && id === 'model')]));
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
      if (!genericTokenDisambiguated || !ambiguousSearchKeepsFocus) throw new Error('曖昧な検索の状態: '
        + JSON.stringify({ genericTokenState, status: status.textContent, prevented: ambiguousEnter.defaultPrevented,
          focus: document.activeElement?.id }));
      const openApiState = await search('OpenAPI連携', 'openapi');
      const openApiOpened = openApiState['openapi'];
      const webSearchState = await search('Web検索設定', 'web-search');
      const webSearchOpened = webSearchState['web-search'];
      const commandState = await search('コマンド許可規則', 'command');
      const commandOpened = commandState['command'];
      const profileState = await search('接続プロファイル', 'model-profile');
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
            ? groups[route.target]?.querySelector(':scope > h3') : control;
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
      const measureReference = async (path) => {
        const started = performance.now();
        try { return await window.ataraxia.configuration.searchReferences(path, 1); }
        finally { timing.referenceIpcMs += performance.now() - started; }
      };
      const fontScaleReferences = await measureReference('gui.font_scale');
      const maxTokenReferences = await measureReference('koboldcpp.request_parameters.max_tokens');
      const webSearchLimitReferences = await measureReference('integrations.web_search.maximum_results');
      const privateBackgroundReferences = await measureReference('gui.background_image');
      await search('Conversation text size', 'general', 'gui-font-scale');
      const referenceSection = document.querySelector('#settings-reference-results');
      const referenceList = document.querySelector('#settings-reference-result-list');
      const referenceDeadline = Date.now() + 5000;
      while ((!referenceSection || referenceSection.hidden || !referenceList?.textContent.includes('gui.font_scale'))
          && Date.now() < referenceDeadline) await nextFrame();
      await search('モデルの最大生成トークン数', 'generation', 'model-parameter-max_tokens');
      const modelReferenceDeadline = Date.now() + 5000;
      while (!referenceList?.textContent.includes('koboldcpp.request_parameters.max_tokens')
          && Date.now() < modelReferenceDeadline) await nextFrame();
      await search('Web検索の最大結果数', 'web-search', 'web-search-maximum-results');
      const webSearchReferenceDeadline = Date.now() + 5000;
      while (!referenceList?.textContent.includes('integrations.web_search.maximum_results')
          && Date.now() < webSearchReferenceDeadline) await nextFrame();
      const settingsReferencesVerified = Array.isArray(fontScaleReferences) && fontScaleReferences.length === 1
        && fontScaleReferences[0].path === 'gui.font_scale' && fontScaleReferences[0].current !== undefined
        && fontScaleReferences[0].default !== undefined && !privateBackgroundReferences.length
        && Array.isArray(maxTokenReferences) && maxTokenReferences.length === 1
        && maxTokenReferences[0].path === 'koboldcpp.request_parameters.max_tokens'
        && typeof maxTokenReferences[0].current === 'number' && typeof maxTokenReferences[0].default === 'number'
        && Array.isArray(webSearchLimitReferences) && webSearchLimitReferences.length === 1
        && webSearchLimitReferences[0].path === 'integrations.web_search.maximum_results'
        && typeof webSearchLimitReferences[0].current === 'number' && typeof webSearchLimitReferences[0].default === 'number'
        && Boolean(referenceSection && !referenceSection.hidden
          && referenceList?.textContent.includes('integrations.web_search.maximum_results'));
      input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));
      await waitForRestoredScroll();
      const finalScrollTop = scrollContainer?.scrollTop ?? 0;
      const settingsSearchScrollRestored = Math.abs(finalScrollTop - initialScrollTop) <= 1;
      const settingsSearchLayoutValid = nativeScrollChecked && settingsSearchPlacements.length === labelRouteCases.length + 15
        && settingsSearchPlacements.every((placement) => placement.reachable);
      const groupsRestored = Object.entries(groups).every(([id, group]) => group.hasAttribute('data-static-group') === initialOpenStates[id]);
      const statusCleared = status.textContent === '';
      return { available: true, settingsViewVisible, generalOpened, modelOpened, generationOpened, toolsOpened, mcpTokenOpened, genericTokenDisambiguated,
        ambiguousSearchKeepsFocus,
        openApiOpened, webSearchOpened, commandOpened, profileOpened, connectionProfileOpened, settingsReferencesVerified,
        settingsSearchLabelRoutesPassed, settingsSearchLabelRoutes, tokenizerOpened,
        cleared: groupsRestored && statusCleared, groupsRestored, statusCleared,
        settingsSearchScrollRestored, initialScrollTop, finalScrollTop, settingsSearchLayoutValid, settingsSearchPlacements,
        settingsSearchTiming: { searchCount: timing.searchCount, scrollLayoutWaitMs: Math.round(timing.scrollLayoutWaitMs),
          placementReadMs: Math.round(timing.placementReadMs), referenceIpcMs: Math.round(timing.referenceIpcMs) } };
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
  "settingsReferencesVerified",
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
