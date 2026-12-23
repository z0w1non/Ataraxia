export async function inspectOrphanCleanup(projectName, sessionId, expectedBytes, waitForState, openSessionAction, messages) {
    const format = (key, values) => messages[key].replace(/\{(\d+)\}/gu, (_, index) => String(values[Number(index)]));
    const storageText = (storage) => format('復帰点 {0} 件、Snapshot {1} 件。合計 {2} bytes / {3} blobs、参照中 {4} bytes / {5} blobs、未参照 {6} bytes / {7} blobs。', [
      storage.checkpoint_count, storage.snapshot_count, ...['total_blob_bytes', 'blob_count', 'referenced_blob_bytes',
        'referenced_blob_count', 'orphan_blob_bytes', 'orphan_blob_count'].map((key) => Number(storage[key]).toLocaleString()),
    ]);
    const session = (await window.ataraxia.sessions.list(projectName)).find((item) => item.id === sessionId);
    if (!session) throw new Error('Synthetic session is missing.');
    const confirmationText = format('セッション「{0}」から、どのsnapshotも参照していない{1}個のblob（{2} bytes）を削除します。この操作は取り消せません。', [session.title, 1, expectedBytes]);
    const waitFor = async (predicate, description, timeout = 8000) => {
      const result = await waitForState(predicate, Boolean, { timeoutMs: timeout, intervalMs: 100,
        subscribe(notify) {
          const observer = new MutationObserver(notify);
          observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true,
            attributeFilter: ['open', 'disabled', 'aria-pressed', 'hidden', 'data-session-id'] });
          return () => observer.disconnect();
        } });
      if (result.matched) return result.state;
    throw new Error('GUI smoke did not reach orphan cleanup state: ' + description + ' ' + JSON.stringify({
      dialogOpen: document.querySelector('#session-snapshot-dialog')?.open,
      cleanupDisabled: document.querySelector('#session-snapshot-cleanup')?.disabled,
      storageText: document.querySelector('#session-snapshot-storage')?.textContent,
      status: document.querySelector('#session-snapshot-status')?.textContent,
    }));
    };
    const select = '[data-session-select="' + sessionId + '"]';
    const rowButton = await waitFor(() => document.querySelector('#project-list ' + select), 'orphan cleanup Session row');
    openSessionAction(rowButton, '[data-manage-session-snapshots="' + sessionId + '"]').click();
    const dialog = document.querySelector('#session-snapshot-dialog');
    const cleanupButton = document.querySelector('#session-snapshot-cleanup');
    const confirmation = document.querySelector('#session-snapshot-confirm-dialog');
    await waitFor(async () => {
      if (!dialog?.open || !cleanupButton) return false;
      const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
      const displayed = dialog.querySelector('#session-snapshot-storage')?.textContent ?? '';
      return storage.orphan_blob_count === 1 && storage.orphan_blob_bytes === expectedBytes
        && !cleanupButton.disabled
        && displayed === storageText(storage);
    }, 'one hash-verified orphan enabled for cleanup');
    const enabledWithOrphans = !cleanupButton.disabled;
    cleanupButton.click();
    if (!confirmation.open) {
      console.log('GUI smoke orphan cleanup click diagnosis: ' + JSON.stringify({ connected: cleanupButton.isConnected,
        disabled: cleanupButton.disabled, dialogOpen: dialog.open, activeId: document.activeElement?.id ?? '',
        statusPresent: Boolean(dialog.querySelector('#session-snapshot-status')?.textContent) }));
      throw new Error('Orphan cleanup click did not open confirmation.');
    }
    const cleanupCancel = document.querySelector('#session-snapshot-confirm-cancel');
    const cleanupAction = document.querySelector('#session-snapshot-confirm-action');
    const orphanCleanupConfirmationShown = confirmation.open
      && document.querySelector('#session-snapshot-confirm-message').textContent === confirmationText
      && cleanupAction.textContent === messages['未参照blobを削除する']
      && document.activeElement === cleanupCancel;
    cleanupCancel.click();
    const orphanCleanupCancelPreserved = await waitFor(async () => {
      if (confirmation.open || document.activeElement !== cleanupButton) return false;
      const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
      return storage.orphan_blob_count === 1 && storage.orphan_blob_bytes === expectedBytes;
    }, 'cancel keeps the orphan blob and returns focus');
    const currentCleanupButton = await waitFor(() => {
      const button = dialog.querySelector('#session-snapshot-cleanup');
      return button?.isConnected && !button.disabled ? button : null;
    }, 'cleanup button ready after cancellation');
    currentCleanupButton.focus();
    currentCleanupButton.click();
    await waitFor(() => confirmation.open, 'cleanup confirmation reopened');
    if (!confirmation.open) {
      console.log('GUI smoke orphan cleanup reopen diagnosis: ' + JSON.stringify({ connected: cleanupButton.isConnected,
        disabled: cleanupButton.disabled, dialogOpen: dialog.open, activeId: document.activeElement?.id ?? '' }));
      throw new Error('Orphan cleanup click did not reopen confirmation.');
    }
    const orphanCleanupConfirmed = confirmation.open
      && document.querySelector('#session-snapshot-confirm-message').textContent === confirmationText
      && cleanupAction.textContent === messages['未参照blobを削除する'];
    cleanupAction.click();
    let afterCleanup;
    try { afterCleanup = await waitFor(async () => {
      const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
      const displayed = dialog.querySelector('#session-snapshot-storage')?.textContent ?? '';
      const status = document.querySelector('#session-snapshot-status')?.textContent ?? '';
      return !confirmation.open && storage.orphan_blob_count === 0 && storage.orphan_blob_bytes === 0
        && displayed === storageText(storage)
        && status === format('未参照データを{0}個（{1} bytes）削除しました。', [1, expectedBytes])
        ? { storage, status } : null;
    }, 'confirmed orphan removal and capacity readback'); }
    catch (error) {
      const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
      console.log('GUI smoke orphan cleanup readback diagnosis: ' + JSON.stringify({
        orphanBlobCount: storage.orphan_blob_count, orphanBlobBytes: storage.orphan_blob_bytes,
        displayed: dialog.querySelector('#session-snapshot-storage')?.textContent ?? '',
        status: document.querySelector('#session-snapshot-status')?.textContent ?? '',
        confirmationOpen: confirmation.open,
        confirmationStatus: document.querySelector('#session-snapshot-confirm-status')?.textContent ?? '' }));
      throw error;
    }
    dialog.querySelector('#session-snapshot-close').click();
    await waitFor(() => !dialog.open && dialog.querySelector('#session-snapshot-list').childElementCount === 0,
      'snapshot dialog close cleanup after orphan removal');
    return { enabledWithOrphans, orphanCleanupConfirmationShown, orphanCleanupCancelPreserved,
      orphanCleanupConfirmed, orphanCleanupReadback: afterCleanup.storage.orphan_blob_count === 0
        && afterCleanup.storage.orphan_blob_bytes === 0,
      removedBlobCount: 1, removedBlobBytes: expectedBytes, dialogClosed: !dialog.open };

}
