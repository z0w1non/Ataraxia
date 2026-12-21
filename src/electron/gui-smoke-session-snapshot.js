export async function inspectSessionSnapshotRoundTrip(projectName, sessionId) {
      if (!sessionId) throw new Error('Selected synthetic session for snapshot management is missing.');
      const waitFor = async (predicate, description, timeout = 8000) => {
        const deadline = Date.now() + timeout;
        while (Date.now() < deadline) {
          const result = await predicate();
          if (result) return result;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw new Error('GUI smoke did not reach snapshot state: ' + description);
      };
      const select = '[data-session-select="' + sessionId + '"]';
      const sessionButton = await waitFor(() => {
        const button = document.querySelector('#project-list ' + select);
        return button?.getAttribute('aria-pressed') === 'true' ? button : null;
      }, 'active Session row');
      const sessionRow = sessionButton.closest('li');
      const actions = sessionRow?.querySelector('[data-session-actions]');
      if (!actions) throw new Error('Imported session actions disclosure is missing.');
      if (!actions.matches(':popover-open')) sessionRow.querySelector('[data-session-actions-trigger]')?.click();
      const openButton = sessionRow.querySelector('[data-manage-session-snapshots="' + sessionId + '"]');
      if (!openButton) throw new Error('Checkpoint management action is missing from the Session menu.');
      openButton.click();
      const dialog = document.querySelector('#session-snapshot-dialog');
      await waitFor(() => dialog?.open && document.querySelector('#session-snapshot-storage')?.textContent, 'checkpoint dialog and storage');
      const name = 'GUI smoke checkpoint';
      const nameInput = document.querySelector('#session-snapshot-name');
      nameInput.value = name;
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#session-snapshot-create').click();
      await waitFor(() => {
        const statusElement = document.querySelector('#session-snapshot-status');
        if (statusElement?.dataset.operationState === 'failed') {
          throw new Error('Checkpoint create was rejected with code ' + statusElement.dataset.errorCode + '.');
        }
        return statusElement?.dataset.operationState === 'saved' ? true : null;
      }, 'checkpoint saved status');
      const checkpoints = await waitFor(async () => {
        const values = await window.ataraxia.sessions.listCheckpoints(projectName, sessionId);
        return values.some((item) => item.checkpoint_name === name) ? values : null;
      }, 'checkpoint creation');
      const checkpointItem = await waitFor(() => [...document.querySelectorAll('#session-snapshot-list li')]
        .find((item) => item.querySelector('strong')?.textContent === name), 'checkpoint rendered');
      if (!checkpointItem || checkpoints.length < 1) throw new Error('Created checkpoint was not rendered in the dialog.');
      const checkpointConversation = await window.ataraxia.conversation.get(projectName, sessionId);
      await window.ataraxia.conversation.addRequest(projectName, sessionId, 'Synthetic request after checkpoint');
      const beforeCancelConversation = await window.ataraxia.conversation.get(projectName, sessionId);
      const beforeCancel = JSON.stringify(beforeCancelConversation);
      checkpointItem.querySelector('[data-snapshot-action="restore"]').click();
      const confirmation = document.querySelector('#session-snapshot-confirm-dialog');
      const restoreConfirmationShown = confirmation.open
        && document.querySelector('#session-snapshot-confirm-message').textContent.includes(name)
        && document.activeElement === document.querySelector('#session-snapshot-confirm-cancel');
      document.querySelector('#session-snapshot-confirm-cancel').click();
      const afterCancel = JSON.stringify(await window.ataraxia.conversation.get(projectName, sessionId));
      const restoreCancelPreservedConversation = !confirmation.open && beforeCancel === afterCancel;
      checkpointItem.querySelector('[data-snapshot-action="restore"]').click();
      await waitFor(() => confirmation.open, 'checkpoint restore confirmation reopened');
      const restoreConfirmationReopened = confirmation.open
        && document.querySelector('#session-snapshot-confirm-message').textContent.includes(name)
        && document.querySelector('#session-snapshot-confirm-action').textContent === 'この復帰点を復元する';
      document.querySelector('#session-snapshot-confirm-action').click();
      const restoreDialogClosed = await waitFor(() => !confirmation.open, 'confirmed checkpoint restore dialog close');
      await waitFor(() => !dialog.open && dialog.querySelector('#session-snapshot-list').childElementCount === 0,
        'snapshot dialog close cleanup after restore');
      await waitFor(() => (document.querySelector('#project-status')?.textContent ?? '')
        .includes('復帰点「' + name + '」を復元しました。'), 'checkpoint restore status update');
      const restoreStatusMatches = (document.querySelector('#project-status')?.textContent ?? '')
        .includes('復帰点「' + name + '」を復元しました。');
      const restoredConversation = await window.ataraxia.conversation.get(projectName, sessionId);
      const restoreEntriesMatch = JSON.stringify(restoredConversation.entries) === JSON.stringify(checkpointConversation.entries)
        && beforeCancelConversation.entries.length > checkpointConversation.entries.length;
      const renderedEntries = [...document.querySelectorAll('#conversation-entries > li')];
      const visibleEntries = restoredConversation.entries.map((entry, index) => ({ entry, index })).filter(({ entry }) =>
        entry.kind !== 'user_query' || entry.body.trim() || entry.attachments?.length || entry.reference_attachments?.length);
      const restoreConversationRendered = renderedEntries.length === visibleEntries.length
        && visibleEntries.every(({ entry, index }) => {
          const item = renderedEntries.find((element) => element.dataset.entryIndex === String(index));
          if (item?.dataset.entryKind !== entry.kind) return false;
          if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
            const body = item.querySelector('.conversation-quote-source > .conversation-markdown-body[data-quote-primary-body="true"]');
            return Boolean(body) && (!entry.body || body.textContent.trim().length > 0);
          }
          return item.querySelector(':scope > p')?.textContent === entry.body;
        });
      const restoredAndRendered = restoreConfirmationReopened && restoreDialogClosed
        && restoreEntriesMatch && restoreConversationRendered && !dialog.open;
      const restoredSessionButton = await waitFor(() => document.querySelector('#project-list ' + select), 'restored Session row');
      const restoredActions = restoredSessionButton.closest('li')?.querySelector('[data-session-actions]');
      if (!restoredActions) throw new Error('Restored Session actions disclosure is missing.');
      if (!restoredActions.matches(':popover-open')) {
        restoredSessionButton.closest('li').querySelector('[data-session-actions-trigger]')?.click();
      }
      const restoredOpenButton = restoredSessionButton.closest('li')
        ?.querySelector('[data-manage-session-snapshots="' + sessionId + '"]');
      if (!restoredOpenButton) throw new Error('Checkpoint management action is missing after restore.');
      restoredOpenButton.click();
      await waitFor(() => dialog.open && [...dialog.querySelectorAll('#session-snapshot-list li')]
        .some((item) => item.querySelector('strong')?.textContent === name), 'snapshot dialog reopened after restore');
      const checkpointItemAfterRestore = await waitFor(() => [...dialog.querySelectorAll('#session-snapshot-list li')]
        .find((item) => item.querySelector('strong')?.textContent === name), 'checkpoint rendered after restore');
      checkpointItemAfterRestore.querySelector('[data-snapshot-action="delete"]').click();
      const deleteConfirmationShown = confirmation.open
        && document.querySelector('#session-snapshot-confirm-message').textContent.includes(name)
        && document.querySelector('#session-snapshot-confirm-action').textContent === 'この復帰点を削除する';
      document.querySelector('#session-snapshot-confirm-action').click();
      const removed = await waitFor(async () => {
        const values = await window.ataraxia.sessions.listCheckpoints(projectName, sessionId);
        return values.some((item) => item.checkpoint_name === name) ? null : values;
      }, 'confirmed checkpoint deletion');
      const deletedAndRendered = removed.length === 0
        && await waitFor(() => !dialog.querySelector('#session-snapshot-list strong'), 'deleted checkpoint removal from the dialog');
      const cleanupButton = dialog.querySelector('#session-snapshot-cleanup');
      const cleanupState = await waitFor(async () => {
        const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
        const displayed = dialog.querySelector('#session-snapshot-storage')?.textContent ?? '';
        const disabledMatchesStorage = cleanupButton.disabled === (storage.orphan_blob_count < 1)
          && displayed.includes('未参照 ' + Number(storage.orphan_blob_bytes).toLocaleString()
            + ' bytes / ' + Number(storage.orphan_blob_count).toLocaleString() + ' blobs。');
        return disabledMatchesStorage ? { orphanBlobCount: storage.orphan_blob_count,
          disabled: cleanupButton.disabled, disabledMatchesStorage } : null;
      }, 'cleanup disabled state matches current orphan storage');
      const cleanupDisabledWithoutOrphans = cleanupState.orphanBlobCount === 0 && cleanupState.disabled;
      const cleanupEnabledWithOrphans = cleanupState.orphanBlobCount > 0 ? !cleanupState.disabled : null;
      window.__ataraxiaGuiSmokeMarkInspected?.(cleanupButton, 'session-snapshot-cleanup-zero-orphans-disabled', cleanupDisabledWithoutOrphans);
      const closed = new Promise((resolve, reject) => {
        const onClose = () => { clearTimeout(timer); resolve(); };
        const timer = setTimeout(() => {
          dialog.removeEventListener('close', onClose);
          reject(new Error('Snapshot dialog close event was not received.'));
        }, 8000);
        dialog.addEventListener('close', onClose, { once: true });
      });
      dialog.querySelector('#session-snapshot-close').click();
      await closed;
      return { createdAndRendered: Boolean(checkpointItem), restoreConfirmationShown,
        restoreCancelPreservedConversation, restoreConfirmationReopened, restoreDialogClosed,
        restoreStatusMatches, restoreEntriesMatch, restoredEntryCount: restoredConversation.entries.length, restoredAndRendered,
        deleteConfirmationShown, deletedAndRendered,
        sessionSnapshotCleanup: { disabledWithoutOrphans: cleanupDisabledWithoutOrphans,
          enabledWithOrphans: cleanupEnabledWithOrphans, orphanBlobCount: cleanupState.orphanBlobCount,
          disabledMatchesStorage: cleanupState.disabledMatchesStorage },
        dialogClosed: !dialog.open };
    }
