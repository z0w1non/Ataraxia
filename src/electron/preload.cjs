const { contextBridge, ipcRenderer } = require('electron');

const mediaListeners = new Set();
const notifyConversationMedia = () => { for (const listener of mediaListeners) listener(); };
ipcRenderer.on('ataraxia:conversation-media:changed', notifyConversationMedia);
async function invokeMedia(channel, ...args) {
  const result = await ipcRenderer.invoke(channel, ...args);
  if (result && !result.cancelled) notifyConversationMedia();
  return result;
}

contextBridge.exposeInMainWorld(
  'ataraxia',
  Object.freeze({
    conversationMedia: Object.freeze({
      onChanged: listener => { mediaListeners.add(listener); return () => mediaListeners.delete(listener); },
      listVideos: offset => ipcRenderer.invoke('ataraxia:video-edit:list', offset, true),
      listAudio: offset => ipcRenderer.invoke('ataraxia:audio-gallery:list', offset, true)
    }),
    lanWeb: (operation, input) => ipcRenderer.invoke('ataraxia:lan-web', operation, input),
    agentMedia: Object.freeze({
      propose: instruction => ipcRenderer.invoke('ataraxia:agent-media:propose', instruction),
      run: (request, origin) => invokeMedia('ataraxia:agent-media:run', request, ...(origin ? [origin] : [])),
      cancel: () => ipcRenderer.invoke('ataraxia:agent-media:cancel')
    }),
    videoGeneration: Object.freeze({
      images: offset => ipcRenderer.invoke('ataraxia:video-generation:images', ...(offset === undefined ? [] : [offset])),
      videos: offset => ipcRenderer.invoke('ataraxia:video-generation:videos', ...(offset === undefined ? [] : [offset])),
      audios: offset => ipcRenderer.invoke('ataraxia:video-generation:audios', ...(offset === undefined ? [] : [offset])),
      jobs: () => ipcRenderer.invoke('ataraxia:video-generation:jobs'),
      enqueue: input => ipcRenderer.invoke('ataraxia:video-generation:enqueue', input),
      retryQueued: id => ipcRenderer.invoke('ataraxia:video-generation:retry-queued', id),
      cancelJob: id => ipcRenderer.invoke('ataraxia:video-generation:cancel-job', id),
      retry: id => ipcRenderer.invoke('ataraxia:video-generation:retry', id),
      run: input => invokeMedia('ataraxia:video-generation:run', input),
      cancel: () => ipcRenderer.invoke('ataraxia:video-generation:cancel')
    }),
    mixedMediaGoal: Object.freeze({
      read: () => ipcRenderer.invoke('ataraxia:mixed-goal:read'),
      save: input => ipcRenderer.invoke('ataraxia:mixed-goal:save', input),
      check: plan => ipcRenderer.invoke('ataraxia:mixed-goal:check', plan),
      run: input => ipcRenderer.invoke('ataraxia:mixed-goal:run', input),
      retry: input => ipcRenderer.invoke('ataraxia:mixed-goal:retry', input),
      cancel: () => ipcRenderer.invoke('ataraxia:mixed-goal:cancel')
    }),
    remoteMedia: Object.freeze({
      list: after => ipcRenderer.invoke('ataraxia:remote-media:list', after),
      submit: input => ipcRenderer.invoke('ataraxia:remote-media:submit', input),
      lookup: input => ipcRenderer.invoke('ataraxia:remote-media:lookup', input),
      cancel: input => ipcRenderer.invoke('ataraxia:remote-media:cancel', input),
      receive: input => invokeMedia('ataraxia:remote-media:receive', input),
      abort: () => ipcRenderer.invoke('ataraxia:remote-media:abort')
    }),
    mediaComposition: Object.freeze({
      prepare: input => ipcRenderer.invoke('ataraxia:media-composition:prepare', input),
      list: () => ipcRenderer.invoke('ataraxia:media-composition:list'),
      export: input => ipcRenderer.invoke('ataraxia:media-composition:export', input),
      run: input => invokeMedia('ataraxia:media-composition:run', input),
      cancel: () => ipcRenderer.invoke('ataraxia:media-composition:cancel')
    }),
    audioGallery: Object.freeze({
      list: offset => ipcRenderer.invoke('ataraxia:audio-gallery:list', ...(offset === undefined ? [] : [offset])),
      import: kind => ipcRenderer.invoke('ataraxia:audio-gallery:import', kind),
      preview: ref => ipcRenderer.invoke('ataraxia:audio-gallery:preview', ref),
      thumbnail: ref => ipcRenderer.invoke('ataraxia:audio-gallery:thumbnail', ref),
      favorite: (ref, value) => ipcRenderer.invoke('ataraxia:audio-gallery:favorite', ref, value),
      revoke: ref => ipcRenderer.invoke('ataraxia:audio-gallery:revoke', ref),
      export: ref => ipcRenderer.invoke('ataraxia:audio-gallery:export', ref),
      cancel: () => ipcRenderer.invoke('ataraxia:audio-gallery:cancel')
    }),
    videoEdit: Object.freeze({
      list: offset => ipcRenderer.invoke('ataraxia:video-edit:list', ...(offset === undefined ? [] : [offset])),
      select: origin => origin ? ipcRenderer.invoke('ataraxia:video-edit:select', origin) : ipcRenderer.invoke('ataraxia:video-edit:select'),
      run: input => invokeMedia('ataraxia:video-edit:run', input),
      quality: input => ipcRenderer.invoke('ataraxia:video-edit:quality', input),
      favorite: input => ipcRenderer.invoke('ataraxia:video-edit:favorite', input),
      revoke: ref => ipcRenderer.invoke('ataraxia:video-edit:revoke', ref),
        thumbnail: ref => ipcRenderer.invoke('ataraxia:video-edit:thumbnail', ref),
      preview: ref => ipcRenderer.invoke('ataraxia:video-edit:preview', ref),
      reveal: ref => ipcRenderer.invoke('ataraxia:video-edit:reveal', ref),
      cancel: () => ipcRenderer.invoke('ataraxia:video-edit:cancel')
    }),
    music: Object.freeze({
      styles: () => ipcRenderer.invoke('ataraxia:music:styles'),
      generate: input => invokeMedia('ataraxia:music:generate', input),
      cancel: () => ipcRenderer.invoke('ataraxia:music:cancel')
    }),
    audioMix: Object.freeze({
      select: () => ipcRenderer.invoke('ataraxia:audio-mix:select'),
      gallery: ref => ipcRenderer.invoke('ataraxia:audio-mix:gallery', ref),
      restore: refs => ipcRenderer.invoke('ataraxia:audio-mix:restore', refs),
      forgetGallery: ref => ipcRenderer.invoke('ataraxia:audio-mix:forget-gallery', ref),
      run: input => invokeMedia('ataraxia:audio-mix:run', input),
      separate: input => invokeMedia('ataraxia:audio-mix:separate', input),
      effect: input => invokeMedia('ataraxia:audio-mix:effect', input),
      cancel: () => ipcRenderer.invoke('ataraxia:audio-mix:cancel')
    }),
    speech: Object.freeze({
      generate: input => invokeMedia('ataraxia:speech:generate', input),
      quality: input => ipcRenderer.invoke('ataraxia:speech:quality', input),
      speakers: backend => backend === undefined ? ipcRenderer.invoke('ataraxia:speech:speakers')
        : ipcRenderer.invoke('ataraxia:speech:speakers', backend),
      cancel: () => ipcRenderer.invoke('ataraxia:speech:cancel')
    }),
      generatedImages: Object.freeze({
        workflows: () => ipcRenderer.invoke('ataraxia:image-workflows:list'),
        inspectWorkflow: input => ipcRenderer.invoke('ataraxia:image-workflows:inspect', input),
        importWorkflow: () => ipcRenderer.invoke('ataraxia:image-workflows:import'),
        saveWorkflow: (input, options) => ipcRenderer.invoke('ataraxia:image-workflows:save', input, options),
        generate: input => invokeMedia('ataraxia:generated-images:generate', input),
        generateScene: input => ipcRenderer.invoke('ataraxia:generated-images:generate-scene', input),
        cancelScene: id => ipcRenderer.invoke('ataraxia:generated-images:cancel-scene', id),
        quality: input => ipcRenderer.invoke('ataraxia:generated-images:quality', input),
        compare: id => ipcRenderer.invoke('ataraxia:generated-images:compare', id),
        enqueue: input => ipcRenderer.invoke('ataraxia:generated-images:enqueue', input),
        upscale: input => invokeMedia('ataraxia:generated-images:upscale', input),
        removeBackground: input => invokeMedia('ataraxia:generated-images:remove-background', input),
        cancel: () => ipcRenderer.invoke('ataraxia:generated-images:cancel'),
        list: offset => offset === undefined ? ipcRenderer.invoke('ataraxia:generated-images:list')
          : ipcRenderer.invoke('ataraxia:generated-images:list', offset),
        importReference: () => ipcRenderer.invoke('ataraxia:generated-images:import-reference'),
        setFavorite: (id, favorite) => ipcRenderer.invoke('ataraxia:generated-images:favorite', id, favorite),
        revoke: id => ipcRenderer.invoke('ataraxia:generated-images:revoke', id),
        thumbnail: id => ipcRenderer.invoke('ataraxia:generated-images:thumbnail', id),
        preview: id => ipcRenderer.invoke('ataraxia:generated-images:preview', id),
        export: id => ipcRenderer.invoke('ataraxia:generated-images:export', id),
        attach: (projectName, sessionId, id) => ipcRenderer.invoke('ataraxia:generated-images:attach', projectName, sessionId, id),
        jobs: () => ipcRenderer.invoke('ataraxia:generated-images:jobs'),
          goalRead: () => ipcRenderer.invoke('ataraxia:generated-images:goal-read'),
          goalSave: input => ipcRenderer.invoke('ataraxia:generated-images:goal-save', input),
          goalReconcile: plan => ipcRenderer.invoke('ataraxia:generated-images:goal-reconcile', plan),
          goalDispatch: input => ipcRenderer.invoke('ataraxia:generated-images:goal-dispatch', input),
        retry: id => ipcRenderer.invoke('ataraxia:generated-images:retry', id),
        cancelJob: id => ipcRenderer.invoke('ataraxia:generated-images:cancel-job', id),
      }),
    initialSetup: Object.freeze({
      stageQueue: items => ipcRenderer.invoke('ataraxia:setup-queue:stage', items),
      finishQueueJob: (token, job) => ipcRenderer.invoke('ataraxia:setup-queue:finish', token, job),
      releaseQueue: (token, cancelled) => ipcRenderer.invoke('ataraxia:setup-queue:release', token, cancelled),
      revisions: () => ipcRenderer.invoke('ataraxia:initial-setup:revisions'),
      installBackend: (backend, token) => ipcRenderer.invoke('ataraxia:initial-setup:install', backend, token),
      cancelBackend: token => ipcRenderer.invoke('ataraxia:initial-setup:cancel-install', token),
      standardMediaDirectories: () => ipcRenderer.invoke('ataraxia:initial-setup:standard-media-directories'),
      listStoredModels: () => ipcRenderer.invoke('ataraxia:initial-setup:stored-models'),
      selectTextModel: file => ipcRenderer.invoke('ataraxia:initial-setup:select-text', file),
      inspect: backend => ipcRenderer.invoke('ataraxia:initial-setup:inspect', backend),
      quote: backend => ipcRenderer.invoke('ataraxia:initial-setup:quote', backend),
      select: (backend, profileId) => profileId === undefined
        ? ipcRenderer.invoke('ataraxia:initial-setup:select', backend)
        : ipcRenderer.invoke('ataraxia:initial-setup:select', backend, profileId),
    }),
    textModels: Object.freeze({
      list: () => ipcRenderer.invoke('ataraxia:text-models:list'),
      recommend: options => ipcRenderer.invoke('ataraxia:text-models:recommend', options),
      preview: input => ipcRenderer.invoke('ataraxia:text-models:preview', input),
      catalogPreview: index => ipcRenderer.invoke('ataraxia:text-models:catalog-preview', index),
      install: input => ipcRenderer.invoke('ataraxia:text-models:install', input),
      cancel: () => ipcRenderer.invoke('ataraxia:text-models:cancel'),
      link: input => ipcRenderer.invoke('ataraxia:text-models:link', input),
      onProgress: listener => {
        const receive = (_event, value) => listener(value);
        ipcRenderer.on('ataraxia:text-models:progress', receive);
        return () => ipcRenderer.removeListener('ataraxia:text-models:progress', receive);
      },
    }),
    localModelImport: Object.freeze({
      choose: (kind, selectionId) => ipcRenderer.invoke('ataraxia:local-model-import:choose', kind, selectionId),
      execute: input => ipcRenderer.invoke('ataraxia:local-model-import:execute', input),
      cancel: () => ipcRenderer.invoke('ataraxia:local-model-import:cancel'),
      onProgress: listener => {
        const receive = (_event, value) => listener(value);
        ipcRenderer.on('ataraxia:local-model-import:progress', receive);
        return () => ipcRenderer.removeListener('ataraxia:local-model-import:progress', receive);
      },
    }),
    mediaModels: Object.freeze({
      list: () => ipcRenderer.invoke('ataraxia:media-models:list'),
      files: () => ipcRenderer.invoke('ataraxia:media-models:files'),
      select: input => ipcRenderer.invoke('ataraxia:media-models:select', input),
      benchmark: id => ipcRenderer.invoke('ataraxia:media-models:benchmark', id),
      copy: input => ipcRenderer.invoke('ataraxia:media-models:copy', input),
        move: input => ipcRenderer.invoke('ataraxia:media-models:move', input),
      removeLocation: input => ipcRenderer.invoke('ataraxia:media-models:removeLocation', input),
      register: input => ipcRenderer.invoke('ataraxia:media-models:register', input),
      setImageComponents: (id, components) => ipcRenderer.invoke('ataraxia:media-models:setImageComponents', id, components),
      unregister: id => ipcRenderer.invoke('ataraxia:media-models:unregister', id),
    }),
    managedMediaAssets: Object.freeze({
      backendStatus: () => ipcRenderer.invoke('ataraxia:comfy-management:status'),
      backendAction: action => ipcRenderer.invoke('ataraxia:comfy-management:action', action),
      status: id => ipcRenderer.invoke('ataraxia:media-assets:status', id),
      registerModel: (id, select = false) => select
        ? ipcRenderer.invoke('ataraxia:media-assets:register', id, true)
        : ipcRenderer.invoke('ataraxia:media-assets:register', id),
      repair: id => ipcRenderer.invoke('ataraxia:media-assets:repair', id),
      install: (resumeId, id, token, setup = false) => ipcRenderer.invoke('ataraxia:media-assets:install', resumeId, id, token, setup),
      cancel: token => ipcRenderer.invoke('ataraxia:media-assets:cancel', token),
      cancelAsset: id => ipcRenderer.invoke('ataraxia:media-assets:cancel-asset', id),
      onProgress: listener => {
        const handler = (_event, progress) => listener(progress);
        ipcRenderer.on('ataraxia:media-assets:progress', handler);
        return () => ipcRenderer.removeListener('ataraxia:media-assets:progress', handler);
      },
    }),
    acquisitionRecovery: Object.freeze({
      onEvent: listener => {
        const handler = (_event, value) => listener(value);
        ipcRenderer.on('ataraxia:acquisition-recovery:event', handler);
        return () => ipcRenderer.removeListener('ataraxia:acquisition-recovery:event', handler);
      },
    }),
    agentPermissions: Object.freeze({
      onPending: listener => {
        const handler = (_event, context) => listener(context);
        ipcRenderer.on('ataraxia:agent-permissions:pending', handler);
        return () => ipcRenderer.removeListener('ataraxia:agent-permissions:pending', handler);
      },
      get: scope => ipcRenderer.invoke('ataraxia:agent-permissions:get', scope),
      preview: (scope, layer) => ipcRenderer.invoke('ataraxia:agent-permissions:preview', scope, layer),
      previewTarget: (scope, layer, operation, target) => ipcRenderer.invoke('ataraxia:agent-permissions:previewTarget', scope, layer, operation, target),
      save: (scope, layer, revision) => ipcRenderer.invoke('ataraxia:agent-permissions:save', scope, layer, revision),
      savePreset: (name, layer, revision) => ipcRenderer.invoke('ataraxia:agent-permissions:savePreset', name, layer, revision),
      approvals: scope => ipcRenderer.invoke('ataraxia:agent-permissions:approvals', scope),
      approve: (id, options) => ipcRenderer.invoke('ataraxia:agent-permissions:approve', id, options),
      dismiss: id => ipcRenderer.invoke('ataraxia:agent-permissions:dismiss', id),
      revoke: id => ipcRenderer.invoke('ataraxia:agent-permissions:revoke', id),
    }),
    structuredState: Object.freeze({
      catalog: () => ipcRenderer.invoke('ataraxia:structured-state:catalog'),
      get: (project, session) => ipcRenderer.invoke('ataraxia:structured-state:get', project, session),
      saveCatalog: (candidate, expected) => ipcRenderer.invoke('ataraxia:structured-state:saveCatalog', candidate, expected),
      configure: (project, session, ids, changes, revision) => ipcRenderer.invoke('ataraxia:structured-state:configure', project, session, ids, changes, revision),
    }),
    roleplay: Object.freeze({
      list: () => ipcRenderer.invoke('ataraxia:roleplay:list'),
      save: (profile) => ipcRenderer.invoke('ataraxia:roleplay:save', profile),
      remove: (kind, id) => ipcRenderer.invoke('ataraxia:roleplay:remove', kind, id),
      icon: (kind, id) => ipcRenderer.invoke('ataraxia:roleplay:icon', kind, id),
      iconSource: (kind, id) => ipcRenderer.invoke('ataraxia:roleplay:iconSource', kind, id),
      chooseIcon: () => ipcRenderer.invoke('ataraxia:roleplay:chooseIcon'),
      getSession: (project, session) => ipcRenderer.invoke('ataraxia:roleplay:getSession', project, session),
      setSession: (project, session, selection) => ipcRenderer.invoke('ataraxia:roleplay:setSession', project, session, selection),
    }),
    projects: Object.freeze({
      list: () => ipcRenderer.invoke('ataraxia:projects:list'),
      create: (name) => ipcRenderer.invoke('ataraxia:projects:create', name),
      rename: (oldName, newName) => ipcRenderer.invoke('ataraxia:projects:rename', oldName, newName),
      delete: (name) => ipcRenderer.invoke('ataraxia:projects:delete', name),
      getSettings: (name) => ipcRenderer.invoke('ataraxia:projects:get-settings', name),
    }),
    sessions: Object.freeze({
      goal: Object.freeze({
        onResult: listener => {
          const handler = (_event, result) => listener(result);
          ipcRenderer.on('ataraxia:session-goal:result', handler);
          return () => ipcRenderer.removeListener('ataraxia:session-goal:result', handler);
        },
        bindings: Object.freeze({
          get: (project, session) => ipcRenderer.invoke('ataraxia:goal-bindings:get', project, session),
          save: (project, session, input) => ipcRenderer.invoke('ataraxia:goal-bindings:save', project, session, input),
        }),
        instructions: Object.freeze({
          get: (project, session) => ipcRenderer.invoke('ataraxia:goal-instructions:get', project, session),
          save: (project, session, input) => ipcRenderer.invoke('ataraxia:goal-instructions:save', project, session, input),
        }),
        control: Object.freeze({
          get: (project, session) => ipcRenderer.invoke('ataraxia:session-goal:control-get', project, session),
          configure: (project, session, settings, expected) => ipcRenderer.invoke('ataraxia:session-goal:control-configure', project, session, settings, expected),
          stop: (project, session, expected) => ipcRenderer.invoke('ataraxia:session-goal:control-stop', project, session, expected),
          resume: (project, session, expected) => ipcRenderer.invoke('ataraxia:session-goal:control-resume', project, session, expected),
        }),
        get: (project, session) => ipcRenderer.invoke('ataraxia:session-goal:get', project, session),
        set: (project, session, goal, revision) => ipcRenderer.invoke('ataraxia:session-goal:set', project, session, goal, revision),
        edit: (project, session, goal, revision) => ipcRenderer.invoke('ataraxia:session-goal:edit', project, session, goal, revision),
        clear: (project, session, revision) => ipcRenderer.invoke('ataraxia:session-goal:clear', project, session, revision),
        mode: (project, session, enabled, revision) => ipcRenderer.invoke('ataraxia:session-goal:mode', project, session, enabled, revision),
        request: (project, session, request) => ipcRenderer.invoke('ataraxia:session-goal:request', project, session, request),
      }),
      list: (projectName) => ipcRenderer.invoke('ataraxia:sessions:list', projectName),
      getSummary: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:sessions:summary:get', projectName, sessionId),
      saveSummary: (projectName, sessionId, summary) => ipcRenderer.invoke('ataraxia:sessions:summary:save', projectName, sessionId, summary),
      generateSummary: (operationId, projectName, sessionId) => ipcRenderer.invoke('ataraxia:sessions:summary:generate', operationId, projectName, sessionId),
      cancelSummary: (operationId) => ipcRenderer.invoke('ataraxia:sessions:summary:cancel', operationId),
      restorePreviousSummary: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:sessions:summary:restore-previous', projectName, sessionId),
      getBranchNavigation: (projectName, currentSessionId) => ipcRenderer.invoke(
        'ataraxia:sessions:branch-navigation', projectName, currentSessionId,
      ),
      search: (query) => ipcRenderer.invoke('ataraxia:sessions:search', query),
      recent: () => ipcRenderer.invoke('ataraxia:sessions:recent'),
      create: (projectName, title) => ipcRenderer.invoke('ataraxia:sessions:create', projectName, title),
      rename: (projectName, sessionId, title) => ipcRenderer.invoke('ataraxia:sessions:rename', projectName, sessionId, title),
      delete: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:sessions:delete', projectName, sessionId),
      branch: (projectName, sessionId, entryIndex) => ipcRenderer.invoke(
        'ataraxia:sessions:branch', projectName, sessionId, entryIndex,
      ),
      setTags: (projectName, sessionId, tags) => ipcRenderer.invoke(
        'ataraxia:sessions:set-tags', projectName, sessionId, tags,
      ),
      setStatus: (projectName, sessionId, status) => ipcRenderer.invoke(
        'ataraxia:sessions:set-status', projectName, sessionId, status,
      ),
      setPriority: (projectName, sessionId, priority) => ipcRenderer.invoke(
        'ataraxia:sessions:set-priority', projectName, sessionId, priority,
      ),
      setPinned: (projectName, sessionId, value) => ipcRenderer.invoke(
        'ataraxia:sessions:set-pinned', projectName, sessionId, value,
      ),
      setArchived: (projectName, sessionId, value) => ipcRenderer.invoke(
        'ataraxia:sessions:set-archived', projectName, sessionId, value,
      ),
      setUnread: (projectName, sessionId, value) => ipcRenderer.invoke(
        'ataraxia:sessions:set-unread', projectName, sessionId, value,
      ),
      restoreClassification: (projectName, sessionId, change) => ipcRenderer.invoke(
        'ataraxia:sessions:restore-classification', projectName, sessionId, change,
      ),
      listCheckpoints: (projectName, sessionId) => ipcRenderer.invoke(
        'ataraxia:sessions:checkpoints:list', projectName, sessionId,
      ),
      createCheckpoint: (projectName, sessionId, checkpointName) => ipcRenderer.invoke(
        'ataraxia:sessions:checkpoints:create', projectName, sessionId, checkpointName,
      ),
      restoreCheckpoint: (projectName, sessionId, checkpointName) => ipcRenderer.invoke(
        'ataraxia:sessions:checkpoints:restore', projectName, sessionId, checkpointName,
      ),
      deleteCheckpoint: (projectName, sessionId, checkpointName) => ipcRenderer.invoke(
        'ataraxia:sessions:checkpoints:delete', projectName, sessionId, checkpointName,
      ),
      getSnapshotStorage: (projectName, sessionId) => ipcRenderer.invoke(
        'ataraxia:sessions:snapshots:storage', projectName, sessionId,
      ),
      cleanupSnapshotOrphans: (projectName, sessionId, expectedOrphanBlobCount, expectedOrphanBlobBytes) => ipcRenderer.invoke(
        'ataraxia:sessions:snapshots:cleanup-orphans', projectName, sessionId,
        expectedOrphanBlobCount, expectedOrphanBlobBytes,
      ),
      getCommandApprovals: (projectName, sessionId) => ipcRenderer.invoke(
        'ataraxia:sessions:get-command-approvals', projectName, sessionId,
      ),
      updateCommandApprovals: (projectName, sessionId, commandIds, recovery) => ipcRenderer.invoke(
        'ataraxia:sessions:update-command-approvals', projectName, sessionId, commandIds, ...(recovery === undefined ? [] : [recovery]),
      ),
    }),
    conversation: Object.freeze({
      onWorkflowProgress: (callback) => {
        const listener = (_event, progress) => callback(progress);
        ipcRenderer.on('ataraxia:conversation:workflow-progress', listener);
        return () => ipcRenderer.removeListener('ataraxia:conversation:workflow-progress', listener);
      },
      get: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:conversation:get', projectName, sessionId),
      countBodyTokens: (input) => ipcRenderer.invoke('ataraxia:conversation:count-body-tokens', input),
      searchRelated: (operationId, projectName, sessionId, query) => ipcRenderer.invoke(
        'ataraxia:conversation:search-related', operationId, projectName, sessionId, query,
      ),
      cancelRelatedSearch: (operationId) => ipcRenderer.invoke('ataraxia:conversation:cancel-search-related', operationId),
      canContinueReporter: (projectName, sessionId) => ipcRenderer.invoke(
        'ataraxia:conversation:can-continue-reporter', projectName, sessionId,
      ),
      getRecoveryAvailability: (projectName, sessionId, requestId, requestIndex) => ipcRenderer.invoke(
        'ataraxia:conversation:recovery-availability', projectName, sessionId, requestId, requestIndex,
      ),
      exportToClipboard: (projectName, sessionId, format) => ipcRenderer.invoke(
        'ataraxia:conversation:export-to-clipboard', projectName, sessionId, format,
      ),
      copyCodeBlocks: (messageText) => ipcRenderer.invoke('ataraxia:conversation:copy-code-blocks', messageText),
      saveToFile: (projectName, sessionId, format) => ipcRenderer.invoke(
        'ataraxia:conversation:save-to-file', projectName, sessionId, format,
      ),
      importIntoProject: (projectName) => ipcRenderer.invoke('ataraxia:conversation:import', projectName),
      completeImport: (token, conversationId) => ipcRenderer.invoke(
        'ataraxia:conversation:complete-import', token, conversationId,
      ),
      cancelImport: (token) => ipcRenderer.invoke('ataraxia:conversation:cancel-import', token),
      addRequest: (projectName, sessionId, body) => ipcRenderer.invoke(
        'ataraxia:conversation:add-request', projectName, sessionId, body,
      ),
      setCandidateFavorite: (projectName, sessionId, requestId, candidateId, isFavorite) => ipcRenderer.invoke(
        'ataraxia:conversation:set-candidate-favorite', projectName, sessionId, requestId, candidateId, isFavorite,
      ),
      setEntryVisibility: (projectName, sessionId, entryIndex, expectedKind, expectedBody, includedInContext) => ipcRenderer.invoke(
        'ataraxia:conversation:set-entry-visibility', projectName, sessionId, entryIndex, expectedKind, expectedBody, includedInContext,
      ),
      setUserQuery: (projectName, sessionId, entryIndex, expectedBody, body) => ipcRenderer.invoke(
        'ataraxia:conversation:set-user-query', projectName, sessionId, entryIndex, expectedBody, body,
      ),
      changeEntry: (...args) => ipcRenderer.invoke('ataraxia:conversation:change-entry', ...args),
      selectCandidate: (projectName, sessionId, entryIndex, requestId, candidateId) => ipcRenderer.invoke(
        'ataraxia:conversation:select-candidate', projectName, sessionId, entryIndex, requestId, candidateId,
      ),
      listWorkspaceArtifacts: (projectName, sessionId, entryIndex, candidateId) => ipcRenderer.invoke(
        'ataraxia:conversation:workspace-artifacts', projectName, sessionId, entryIndex, candidateId,
      ),
      accessWorkspaceArtifact: (projectName, sessionId, index, candidateId, relativePath, action) => ipcRenderer.invoke(
        'ataraxia:conversation:access-workspace-artifact', projectName, sessionId, index, candidateId, relativePath, action,
      ),
      readWorkspaceArtifact: (projectName, sessionId, entryIndex, candidateId, relativePath) => ipcRenderer.invoke(
        'ataraxia:conversation:read-workspace-artifact', projectName, sessionId, entryIndex, candidateId, relativePath,
      ),
      compareModels: (operationId, input) => ipcRenderer.invoke(
        'ataraxia:conversation:compare-models', operationId, input,
      ),
      cancelModelComparison: (operationId) => ipcRenderer.invoke(
        'ataraxia:conversation:cancel-model-comparison', operationId,
      ),
      translateMessage: (operationId, sourceText, targetLanguage) => ipcRenderer.invoke(
        'ataraxia:conversation:translate-message', operationId, sourceText, targetLanguage,
      ),
      cancelTranslation: (operationId) => ipcRenderer.invoke(
        'ataraxia:conversation:cancel-translation', operationId,
      ),
      runWorkflow: (projectName, sessionId, request, referenceAttachments, referenceAttachmentHashes,
        continueReporter = false, capturePromptInspection = false, mediaAttachments, regenerate, operationId, retryRequest, requestParameters, mediaSettings) => mediaSettings !== undefined
        ? ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
          referenceAttachments, referenceAttachmentHashes, continueReporter, capturePromptInspection, mediaAttachments, regenerate, operationId, retryRequest, undefined, requestParameters, mediaSettings)
        : requestParameters !== undefined
        ? ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
          referenceAttachments, referenceAttachmentHashes, continueReporter, capturePromptInspection, mediaAttachments, regenerate, operationId, retryRequest, undefined, requestParameters)
        : retryRequest !== undefined
        ? ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
          referenceAttachments, referenceAttachmentHashes, continueReporter, capturePromptInspection, mediaAttachments, regenerate, operationId, retryRequest)
        : operationId !== undefined
        ? ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
          referenceAttachments, referenceAttachmentHashes, continueReporter, capturePromptInspection, mediaAttachments, regenerate, operationId)
        : regenerate !== undefined
        ? ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
          referenceAttachments, referenceAttachmentHashes, continueReporter, capturePromptInspection, mediaAttachments, regenerate)
        : mediaAttachments !== undefined
        ? ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
          referenceAttachments, referenceAttachmentHashes, continueReporter, capturePromptInspection, mediaAttachments)
        : continueReporter || capturePromptInspection
          ? ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
            referenceAttachments, referenceAttachmentHashes, continueReporter, capturePromptInspection)
          : ipcRenderer.invoke('ataraxia:conversation:run-workflow', projectName, sessionId, request,
            referenceAttachments, referenceAttachmentHashes),
      respondToClarification: (projectName, sessionId, request, response, operationId) => ipcRenderer.invoke(
        'ataraxia:conversation:run-workflow', projectName, sessionId, request,
        undefined, undefined, false, false, undefined, undefined, operationId, undefined, response,
      ),
      stopWorkflow: (operationId) => ipcRenderer.invoke('ataraxia:conversation:stop-workflow', operationId),
      cancelMediaJob: (operationId, index) => ipcRenderer.invoke('ataraxia:conversation:cancel-media-job', operationId, index),
      previewRefinement: (input) => ipcRenderer.invoke('ataraxia:conversation:refinement-preview', input),
      acceptRefinement: (preview, revisedText) => ipcRenderer.invoke(
        'ataraxia:conversation:refinement-accept', preview, revisedText,
      ),
      cancelRefinement: (preview) => ipcRenderer.invoke('ataraxia:conversation:refinement-cancel', preview),
    }),
    workspaceReferences: Object.freeze({
      pick: (projectName, sessionId) => ipcRenderer.invoke(
        'ataraxia:workspace-references:pick', projectName, sessionId,
      ),
    }),
    temporarySession: Object.freeze({
      open: input => ipcRenderer.invoke('ataraxia:temporary-session:open', input),
      turn: (id, request, regenerate = false) => ipcRenderer.invoke('ataraxia:temporary-session:turn', id, request, regenerate),
      stop: id => ipcRenderer.invoke('ataraxia:temporary-session:stop', id),
        details: id => ipcRenderer.invoke('ataraxia:temporary-session:details', id),
      close: id => ipcRenderer.invoke('ataraxia:temporary-session:close', id)
    }),
    temporaryChat: Object.freeze({
      turn: (operationId, state, requestText) => ipcRenderer.invoke(
        'ataraxia:temporary-chat:turn', operationId, state, requestText,
      ),
      cancel: (operationId) => ipcRenderer.invoke('ataraxia:temporary-chat:cancel', operationId),
    }),
    commands: Object.freeze({
      getPolicy: () => ipcRenderer.invoke('ataraxia:commands:get-policy'),
      updatePolicy: (rules) => ipcRenderer.invoke('ataraxia:commands:update-policy', rules),
    }),
    models: Object.freeze({
      diagnoseSettings: (objective, options) => options === undefined
        ? ipcRenderer.invoke('ataraxia:models:diagnose-settings', objective)
        : ipcRenderer.invoke('ataraxia:models:diagnose-settings', objective, options),
      runSettingsTrial: candidate => ipcRenderer.invoke('ataraxia:models:settings-trial', candidate),
      cancelSettingsTrial: () => ipcRenderer.invoke('ataraxia:models:settings-trial-cancel'),
      getScopedParameters: context => ipcRenderer.invoke('ataraxia:models:scoped-read', context),
      setScopedParameters: input => ipcRenderer.invoke('ataraxia:models:scoped-write', input),
      selectKoboldCppBuild: (requestedBuild) => ipcRenderer.invoke('ataraxia:models:select-koboldcpp-build', requestedBuild),
        getLlamaCppStatus: () => ipcRenderer.invoke('ataraxia:models:llama-cpp-status'),
        inspectLlamaCppInstallation: () => ipcRenderer.invoke('ataraxia:models:llama-cpp-installation'),
        installLlamaCpp: () => ipcRenderer.invoke('ataraxia:models:install-llama-cpp'),
        startLlamaCpp: () => ipcRenderer.invoke('ataraxia:models:start-llama-cpp'),
        stopLlamaCpp: () => ipcRenderer.invoke('ataraxia:models:stop-llama-cpp'),
        onLlamaCppStatusChanged: callback => {
          if (typeof callback !== 'function') throw new TypeError('Status callback must be a function.');
          const listener = (_event, status) => callback(status);
          ipcRenderer.on('ataraxia:models:llama-cpp-status-changed', listener);
          return () => ipcRenderer.removeListener('ataraxia:models:llama-cpp-status-changed', listener);
        },
      installKoboldCpp: (requestedBuild) => ipcRenderer.invoke('ataraxia:models:install-koboldcpp', requestedBuild),
      startKoboldCpp: () => ipcRenderer.invoke('ataraxia:models:start-koboldcpp'),
      stopKoboldCpp: () => ipcRenderer.invoke('ataraxia:models:stop-koboldcpp'),
      getKoboldCppStatus: () => ipcRenderer.invoke('ataraxia:models:koboldcpp-status'),
      onKoboldCppStatusChanged: (callback) => {
        if (typeof callback !== 'function') throw new TypeError('KoboldCpp status callback must be a function.');
        const listener = (_event, status) => callback(status);
        ipcRenderer.on('ataraxia:models:koboldcpp-status-changed', listener);
        return () => ipcRenderer.removeListener('ataraxia:models:koboldcpp-status-changed', listener);
      },
      addKoboldCppModelDirectory: (kind) => ipcRenderer.invoke('ataraxia:models:add-koboldcpp-model-directory', kind),
      removeKoboldCppModelDirectory: (kind, directory) => ipcRenderer.invoke('ataraxia:models:remove-koboldcpp-model-directory', kind, directory),
      listKoboldCppModelFiles: (kind = 'main') => ipcRenderer.invoke('ataraxia:models:list-koboldcpp-model-files', kind),
      selectInstalledKoboldCppModelFile: (kind, modelPath) => ipcRenderer.invoke('ataraxia:models:select-installed-koboldcpp-model-file', kind, modelPath),
      getSettings: () => ipcRenderer.invoke('ataraxia:models:get-settings'),
      updateSettings: (settings) => ipcRenderer.invoke('ataraxia:models:update-settings', settings),
      createProfile: (profile) => ipcRenderer.invoke('ataraxia:models:create-profile', profile),
        resetProfiles: () => ipcRenderer.invoke('ataraxia:models:reset-profiles'),
      updateProfile: (profile) => ipcRenderer.invoke('ataraxia:models:update-profile', profile),
      deleteProfile: (profileId) => ipcRenderer.invoke('ataraxia:models:delete-profile', profileId),
      testConnection: (profileId) => ipcRenderer.invoke('ataraxia:models:test-connection', profileId),
      isAvailable: () => ipcRenderer.invoke('ataraxia:models:availability'),
      getParameterPresets: () => ipcRenderer.invoke('ataraxia:models:get-parameter-presets'),
      getSessionParameterPreset: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:models:get-session-parameter-preset', projectName, sessionId),
      setSessionParameterPreset: (projectName, sessionId, presetId) => ipcRenderer.invoke('ataraxia:models:set-session-parameter-preset', projectName, sessionId, presetId),
      selectParameterPreset: (presetId) => ipcRenderer.invoke('ataraxia:models:select-parameter-preset', presetId),
      createParameterPreset: (name, values) => ipcRenderer.invoke('ataraxia:models:create-parameter-preset', name, values),
      saveParameterPreset: (presetId, values) => ipcRenderer.invoke('ataraxia:models:save-parameter-preset', presetId, values),
      renameParameterPreset: (presetId, name) => ipcRenderer.invoke('ataraxia:models:rename-parameter-preset', presetId, name),
      deleteParameterPreset: (presetId) => ipcRenderer.invoke('ataraxia:models:delete-parameter-preset', presetId),
      previewParameterPresetImport: () => ipcRenderer.invoke('ataraxia:models:preview-parameter-preset-import'),
      previewLibraryPresetImport: (entries) => ipcRenderer.invoke('ataraxia:models:preview-library-preset-import', entries),
      saveParameterPresetImport: (reviewId, presets) => ipcRenderer.invoke('ataraxia:models:save-parameter-preset-import', reviewId, presets),
      cancelParameterPresetImport: (reviewId) => ipcRenderer.invoke('ataraxia:models:cancel-parameter-preset-import', reviewId),
    }),
    mcpServers: Object.freeze({
      list: () => ipcRenderer.invoke('ataraxia:mcp:list-servers'),
      update: (servers) => ipcRenderer.invoke('ataraxia:mcp:update-servers', servers),
      setCredential: (serverId, token) => ipcRenderer.invoke('ataraxia:mcp:set-credential', serverId, token),
      getCredentialStatus: (serverId) => ipcRenderer.invoke('ataraxia:mcp:get-credential-status', serverId),
      deleteCredential: (serverId) => ipcRenderer.invoke('ataraxia:mcp:delete-credential', serverId),
      beginOAuth: (serverId, clientId, scopes) => ipcRenderer.invoke('ataraxia:mcp:oauth-begin', serverId, clientId, scopes),
      completeOAuth: (operationId) => ipcRenderer.invoke('ataraxia:mcp:oauth-complete', operationId),
      cancelOAuth: (operationId) => ipcRenderer.invoke('ataraxia:mcp:oauth-cancel', operationId),
      getOAuthStatus: (serverId) => ipcRenderer.invoke('ataraxia:mcp:oauth-status', serverId),
      disconnectOAuth: (serverId) => ipcRenderer.invoke('ataraxia:mcp:oauth-disconnect', serverId),
      discoverTools: (serverId) => ipcRenderer.invoke('ataraxia:mcp:discover-tools', serverId),
      discoverResources: (operationId, serverId) => ipcRenderer.invoke(
        'ataraxia:mcp:discover-resources', operationId, serverId,
      ),
      readResource: (operationId, serverId, resource) => ipcRenderer.invoke(
        'ataraxia:mcp:read-resource', operationId, serverId, resource,
      ),
      discoverPrompts: (operationId, serverId) => ipcRenderer.invoke(
        'ataraxia:mcp:discover-prompts', operationId, serverId,
      ),
      getPrompt: (operationId, serverId, promptName, args) => ipcRenderer.invoke(
        'ataraxia:mcp:get-prompt', operationId, serverId, promptName, args,
      ),
      callTool: (operationId, serverId, toolName, args) => ipcRenderer.invoke(
        'ataraxia:mcp:call-tool', operationId, serverId, toolName, args,
      ),
      cancelToolCall: (operationId) => ipcRenderer.invoke('ataraxia:mcp:cancel-tool-call', operationId),
    }),
    openApi: Object.freeze({
      listServers: () => ipcRenderer.invoke('ataraxia:openapi:list-servers'),
      updateServers: (servers) => ipcRenderer.invoke('ataraxia:openapi:update-servers', servers),
      discover: (serverId) => ipcRenderer.invoke('ataraxia:openapi:discover-operations', serverId),
      run: (serverId, operationId, argumentsValue) => ipcRenderer.invoke('ataraxia:openapi:run-operation', serverId, operationId, argumentsValue),
      setCredential: (serverId, schemeName, secret) => ipcRenderer.invoke('ataraxia:openapi:set-credential', serverId, schemeName, secret),
      getCredentialStatus: (serverId, schemeName) => ipcRenderer.invoke('ataraxia:openapi:get-credential-status', serverId, schemeName),
      deleteCredential: (serverId, schemeName) => ipcRenderer.invoke('ataraxia:openapi:delete-credential', serverId, schemeName),
    }),
    webResearch: Object.freeze({
      getSettings: () => ipcRenderer.invoke('ataraxia:web:get-settings'),
      updateSettings: (settings) => ipcRenderer.invoke('ataraxia:web:update-settings', settings),
      search: (query) => ipcRenderer.invoke('ataraxia:web:search', query),
      readPage: (url) => ipcRenderer.invoke('ataraxia:web:read-page', url),
    }),
    media: Object.freeze({
      useAttachmentAsReference: (projectName, sessionId, entryId, index) => invokeMedia(
        'ataraxia:conversation:image-reference', projectName, sessionId, entryId, index),
      previewAttachment: (projectName, sessionId, entryId, index) => ipcRenderer.invoke(
        'ataraxia:conversation:media-preview', projectName, sessionId, entryId, index,
      ),
      pickAttachments: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:conversation:pick-attachments', projectName, sessionId),
      processAttachment: (kind, media) => ipcRenderer.invoke('ataraxia:media:process-attachment', kind, media),
      pickWorkspaceFile: (projectName, sessionId, kind) => ipcRenderer.invoke(
        'ataraxia:media:pick-workspace-file', projectName, sessionId, kind,
      ),
      captionImage: (media, prompt) => ipcRenderer.invoke('ataraxia:media:caption-image', media, prompt),
      transcribeAudio: (media, language) => ipcRenderer.invoke('ataraxia:media:transcribe-audio', media, language),
    }),
    guiTheme: Object.freeze({
      get: () => ipcRenderer.invoke('ataraxia:gui-theme:get'),
      set: (selection) => ipcRenderer.invoke('ataraxia:gui-theme:set', selection),
      getDisplaySettings: () => ipcRenderer.invoke('ataraxia:gui-display:get'),
      setDisplaySettings: (settings) => ipcRenderer.invoke('ataraxia:gui-display:set', settings),
      onSystemChanged: (callback) => {
        if (typeof callback !== 'function') throw new TypeError('Theme callback must be a function.');
        const listener = (_event, theme) => callback(theme);
        ipcRenderer.on('ataraxia:gui-theme:system-changed', listener);
        return () => ipcRenderer.removeListener('ataraxia:gui-theme:system-changed', listener);
      },
    }),
    guiBackground: Object.freeze({
      get: () => ipcRenderer.invoke('ataraxia:gui-background:get'),
      getThumbnail: (id) => ipcRenderer.invoke('ataraxia:gui-background:getThumbnail', id),
      getMedia: (id) => ipcRenderer.invoke('ataraxia:gui-background:getMedia', id),
      importImages: () => ipcRenderer.invoke('ataraxia:gui-background:importImages'),
      addFolder: () => ipcRenderer.invoke('ataraxia:gui-background:addFolder'),
      removeFolder: (id) => ipcRenderer.invoke('ataraxia:gui-background:removeFolder', id),
      selectImage: (id) => ipcRenderer.invoke('ataraxia:gui-background:selectImage', id),
      getScoped: (context) => ipcRenderer.invoke('ataraxia:gui-background:getScoped', context),
      setScoped: (value) => ipcRenderer.invoke('ataraxia:gui-background:setScoped', value),
      getTags: () => ipcRenderer.invoke('ataraxia:gui-background:getTags'),
      saveTags: (value) => ipcRenderer.invoke('ataraxia:gui-background:saveTags', value),
      setAutoTag: (value) => ipcRenderer.invoke('ataraxia:gui-background:setAutoTag', value),
      proposeTags: (value) => ipcRenderer.invoke('ataraxia:gui-background:proposeTags', value),
      cancelTags: () => ipcRenderer.invoke('ataraxia:gui-background:cancelTags'),
      chooseTagged: (value) => ipcRenderer.invoke('ataraxia:gui-background:chooseTagged', value),
    }),
    configuration: Object.freeze({
      get: () => ipcRenderer.invoke('ataraxia:application-config:get'),
      getDefault: (path) => ipcRenderer.invoke('ataraxia:application-config:get-default', path),
      searchReferences: (query, limit) => ipcRenderer.invoke('ataraxia:application-config:search-references', query, limit),
      applyChanges: (changes, context) => ipcRenderer.invoke('ataraxia:configuration-change:apply', changes, context),
      applyExplicit: (instruction, context) => ipcRenderer.invoke('ataraxia:configuration-change:explicit', instruction, context),
      changeHistory: () => ipcRenderer.invoke('ataraxia:configuration-change:list'),
      restoreChanges: (id, context) => ipcRenderer.invoke('ataraxia:configuration-change:restore', id, context),
      set: (path, value) => ipcRenderer.invoke('ataraxia:application-config:set', path, value),
      setMany: (changes) => ipcRenderer.invoke('ataraxia:application-config:set-many', changes),
      chooseMediaModelDirectory: () => ipcRenderer.invoke('ataraxia:application-config:choose-media-model-directory'),
      getLocation: () => ipcRenderer.invoke('ataraxia:application-config:location'),
      reset: () => ipcRenderer.invoke('ataraxia:application-config:reset'),
      resetBackendExecution: (backend) => ipcRenderer.invoke('ataraxia:application-config:reset-backend-execution', backend),
      openDataDirectory: () => ipcRenderer.invoke('ataraxia:application-config:open-data-directory'),
      openRelatedDirectory: target => ipcRenderer.invoke('ataraxia:directory:open-related', target),
    }),
    ui: Object.freeze({
      getLocale: () => ipcRenderer.invoke('ataraxia:ui:get-locale'),
      copyStatus: (text) => ipcRenderer.invoke('ataraxia:ui:copy-status', text),
      exportLibraryJson: input => ipcRenderer.invoke('ataraxia:library:export-json', input),
      getCoreWorkflowEnabled: () => ipcRenderer.invoke('ataraxia:ui:core-workflow:get'),
      setCoreWorkflowEnabled: (enabled) => ipcRenderer.invoke('ataraxia:ui:core-workflow:set', enabled),
      onMenuKeyboardShortcuts: (callback) => {
        if (typeof callback !== 'function') throw new TypeError('Menu callback must be a function.');
        const listener = () => callback();
        ipcRenderer.on('ataraxia:menu:keyboard-shortcuts', listener);
        return () => ipcRenderer.removeListener('ataraxia:menu:keyboard-shortcuts', listener);
      },
    }),
    diagnostics: Object.freeze({
      openLogDirectory: () => ipcRenderer.invoke('ataraxia:diagnostics:open-log-directory'),
      getMediaCapacity: () => ipcRenderer.invoke('ataraxia:diagnostics:media-capacity'),
      getSessionMediaCapacity: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:diagnostics:media-capacity', { projectName, sessionId }),
    }),
    promptAutocomplete: Object.freeze({
      suggest: (operationId, draft) => ipcRenderer.invoke('ataraxia:conversation:suggest-prompt-autocomplete', operationId, draft),
      cancel: (operationId) => ipcRenderer.invoke('ataraxia:conversation:cancel-prompt-autocomplete', operationId),
    }),
    followUpSuggestions: Object.freeze({
      suggest: (operationId, projectName, sessionId, entryIndex, requestId, candidateId) => ipcRenderer.invoke(
        'ataraxia:conversation:suggest-follow-ups', operationId, projectName, sessionId, entryIndex, requestId, candidateId,
      ),
      cancel: (operationId) => ipcRenderer.invoke('ataraxia:conversation:cancel-follow-ups', operationId),
    }),
    responseRefinements: Object.freeze({
      get: (projectName) => ipcRenderer.invoke('ataraxia:response-refinements:get', projectName),
      set: (projectName, templates) => ipcRenderer.invoke('ataraxia:response-refinements:set', projectName, templates),
    }),
    quickRequests: Object.freeze({
      get: (projectName) => ipcRenderer.invoke('ataraxia:quick-requests:get', projectName),
      set: (projectName, templates) => ipcRenderer.invoke('ataraxia:quick-requests:set', projectName, templates),
      previewImport: (projectName, jsonText) => ipcRenderer.invoke('ataraxia:quick-requests:preview-import', projectName, jsonText),
      getVariables: (text) => ipcRenderer.invoke('ataraxia:quick-requests:get-variables', text),
      expand: (text, context, values) => ipcRenderer.invoke('ataraxia:quick-requests:expand', text, context, values),
    }),
    promptComponents: Object.freeze({
      prepareEdit: (input) => ipcRenderer.invoke('ataraxia:prompt-components:prepare-edit', input),
      previewImport: (scope, target) => ipcRenderer.invoke('ataraxia:prompt-components:preview-import', scope, target),
      saveImport: (input) => ipcRenderer.invoke('ataraxia:prompt-components:save-import', input),
    }),
    promptVersions: Object.freeze({
      getCommon: (input) => ipcRenderer.invoke('ataraxia:common-prompt:get', input),
      setCommon: (input) => ipcRenderer.invoke('ataraxia:common-prompt:set', input),
      list: (input) => ipcRenderer.invoke('ataraxia:prompt-versions:list', input),
      save: (input) => ipcRenderer.invoke('ataraxia:prompt-versions:save', input),
      importVersion: (input) => ipcRenderer.invoke('ataraxia:prompt-versions:import', input),
      restore: (input) => ipcRenderer.invoke('ataraxia:prompt-versions:restore', input),
    }),
    mstyPrompts: Object.freeze({
      previewImport: (projectName) => ipcRenderer.invoke('ataraxia:msty-prompts:preview-import', projectName),
      saveImport: (input) => ipcRenderer.invoke('ataraxia:msty-prompts:save-import', input),
    }),
    knowledgeNotes: Object.freeze({
      prepareEdit: (projectName) => ipcRenderer.invoke('ataraxia:knowledge-notes:prepare-edit', projectName),
      previewImport: (projectName) => ipcRenderer.invoke('ataraxia:knowledge-notes:preview-import', projectName),
      saveImport: (input) => ipcRenderer.invoke('ataraxia:knowledge-notes:save-import', input),
    }),
    personalMemories: Object.freeze({
      preview: () => ipcRenderer.invoke('ataraxia:personal-memories:preview'),
      save: (input) => ipcRenderer.invoke('ataraxia:personal-memories:save', input),
      search: (filters) => ipcRenderer.invoke('ataraxia:personal-memories:search', filters),
      formatInsertion: (id) => ipcRenderer.invoke('ataraxia:personal-memories:format-insertion', id),
    }),
    ragSettings: Object.freeze({
      workspaceIndex: Object.freeze({
        status: (identity) => ipcRenderer.invoke('ataraxia:workspace-index:status', identity),
        rebuild: (identity) => ipcRenderer.invoke('ataraxia:workspace-index:rebuild', identity),
        cancel: (identity) => ipcRenderer.invoke('ataraxia:workspace-index:cancel', identity),
        search: (identity) => ipcRenderer.invoke('ataraxia:workspace-index:search', identity),
      }),
      get: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:rag-settings:get', projectName, sessionId),
      getIndexStatus: (projectName, sessionId, retry = false) =>
        ipcRenderer.invoke('ataraxia:rag-settings:index-status', projectName, sessionId, retry),
      setProject: (projectName, settings) => ipcRenderer.invoke('ataraxia:rag-settings:set-project', projectName, settings),
      setSession: (projectName, sessionId, settings) => ipcRenderer.invoke('ataraxia:rag-settings:set-session', projectName, sessionId, settings),
    }),
    agentProfiles: Object.freeze({
      list: () => ipcRenderer.invoke('ataraxia:agent-profiles:list'),
      preview: () => ipcRenderer.invoke('ataraxia:agent-profiles:preview'),
      save: (input) => ipcRenderer.invoke('ataraxia:agent-profiles:save', input),
      getSessionSelection: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:agent-profiles:get-session-selection', projectName, sessionId),
      previewSillyTavernImport: () => ipcRenderer.invoke('ataraxia:agent-profiles:preview-sillytavern'),
      previewOpenWebUiSkillsImport: () => ipcRenderer.invoke('ataraxia:agent-profiles:preview-openwebui'),
      saveImport: (input) => ipcRenderer.invoke('ataraxia:agent-profiles:save-import', input),
      setDefault: (id) => ipcRenderer.invoke('ataraxia:agent-profiles:set-default', id),
      setSession: (projectName, sessionId, id) => ipcRenderer.invoke('ataraxia:agent-profiles:set-session', projectName, sessionId, id),
      setProject: (projectName, id) => ipcRenderer.invoke('ataraxia:agent-profiles:set-project', projectName, id),
      resolve: (projectName, sessionId) => ipcRenderer.invoke('ataraxia:agent-profiles:resolve', projectName, sessionId),
    }),
    jsonRepair: Object.freeze({
      onRequest: (callback) => {
        if (typeof callback !== 'function') throw new TypeError('JSON repair callback must be a function.');
        const listener = (_event, request) => callback(request);
        ipcRenderer.on('ataraxia:json-repair:request', listener);
        return () => ipcRenderer.removeListener('ataraxia:json-repair:request', listener);
      },
      respond: (requestId, approved) => {
        if (typeof requestId !== 'string' || typeof approved !== 'boolean') {
          throw new TypeError('JSON repair response is invalid.');
        }
        ipcRenderer.send('ataraxia:json-repair:respond', requestId, approved);
      },
      onCompleted: (callback) => {
        if (typeof callback !== 'function') throw new TypeError('JSON repair completion callback must be a function.');
        const listener = (_event, result) => callback(result);
        ipcRenderer.on('ataraxia:json-repair:completed', listener);
        return () => ipcRenderer.removeListener('ataraxia:json-repair:completed', listener);
      },
    }),
  }),
);

if (process.argv.includes('--ataraxia-gui-smoke')) {
  const openedDialogObservations = [];
  const artifactPreviewReadFailures = [];
  contextBridge.exposeInMainWorld('ataraxiaGuiSmoke', Object.freeze({
    getTemporaryChatBoundary: (sessionId) => ipcRenderer.invoke('ataraxia:gui-smoke:temporary-chat-boundary', sessionId),
    recordOpenedDialog: (observation) => {
      if (openedDialogObservations.length < 512 && observation && typeof observation === 'object') {
        openedDialogObservations.push(observation);
      }
    },
    getOpenedDialogs: () => JSON.parse(JSON.stringify(openedDialogObservations)),
    clearOpenedDialogs: () => { openedDialogObservations.length = 0; },
    recordArtifactPreviewReadFailure: (failure) => {
      if (artifactPreviewReadFailures.length >= 8 || !failure || typeof failure !== 'object') return;
      artifactPreviewReadFailures.push({
        code: typeof failure.code === 'string' ? failure.code.slice(0, 80) : '',
        message: typeof failure.message === 'string' ? failure.message.slice(0, 300) : '',
      });
    },
    getArtifactPreviewReadFailures: () => JSON.parse(JSON.stringify(artifactPreviewReadFailures)),
  }));
}
