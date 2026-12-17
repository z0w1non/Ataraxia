export async function inspectOrphanCleanup(projectName, sessionId, expectedBytes) {
    const waitFor = async (predicate, description, timeout = 8000) => {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        const result = await predicate();
        if (result) return result;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    throw new Error('GUI smoke did not reach orphan cleanup state: ' + description + ' ' + JSON.stringify({
      dialogOpen: document.querySelector('#session-snapshot-dialog')?.open,
      cleanupDisabled: document.querySelector('#session-snapshot-cleanup')?.disabled,
      storageText: document.querySelector('#session-snapshot-storage')?.textContent,
      status: document.querySelector('#session-snapshot-status')?.textContent,
    }));
    };
    const select = '[data-session-select="' + sessionId + '"]';
    const rowButton = await waitFor(() => document.querySelector('#project-list ' + select), 'orphan cleanup Session row');
    const actions = rowButton.closest('li')?.querySelector('[data-session-actions]');
    if (!actions) throw new Error('Orphan cleanup Session actions disclosure is missing.');
    if (!actions.matches(':popover-open')) rowButton.closest('li')?.querySelector('[data-session-actions-trigger]')?.click();
    const openButton = rowButton.closest('li')?.querySelector('[data-manage-session-snapshots="' + sessionId + '"]');
    if (!openButton) throw new Error('Orphan cleanup management action is missing.');
    openButton.click();
    const dialog = document.querySelector('#session-snapshot-dialog');
    const cleanupButton = document.querySelector('#session-snapshot-cleanup');
    const confirmation = document.querySelector('#session-snapshot-confirm-dialog');
    await waitFor(async () => {
      if (!dialog?.open || !cleanupButton) return false;
      const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
      const displayed = dialog.querySelector('#session-snapshot-storage')?.textContent ?? '';
      return storage.orphan_blob_count === 1 && storage.orphan_blob_bytes === expectedBytes
        && !cleanupButton.disabled
        && displayed.includes('未参照 ' + expectedBytes.toLocaleString() + ' bytes / 1 blobs。');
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
      && document.querySelector('#session-snapshot-confirm-message').textContent.includes('1個のblob')
      && document.querySelector('#session-snapshot-confirm-message').textContent.includes(expectedBytes + ' bytes')
      && cleanupAction.textContent === '未参照blobを削除する'
      && document.activeElement === cleanupCancel;
    cleanupCancel.click();
    const orphanCleanupCancelPreserved = await waitFor(async () => {
      if (confirmation.open || document.activeElement !== cleanupButton) return false;
      const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
      return storage.orphan_blob_count === 1 && storage.orphan_blob_bytes === expectedBytes;
    }, 'cancel keeps the orphan blob and returns focus');
    for (let attempt = 0; attempt < 5 && !confirmation.open; attempt += 1) {
      const currentCleanupButton = dialog.querySelector('#session-snapshot-cleanup');
      if (!currentCleanupButton || currentCleanupButton.disabled) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        continue;
      }
      currentCleanupButton.focus();
      currentCleanupButton.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (!confirmation.open) {
      console.log('GUI smoke orphan cleanup reopen diagnosis: ' + JSON.stringify({ connected: cleanupButton.isConnected,
        disabled: cleanupButton.disabled, dialogOpen: dialog.open, activeId: document.activeElement?.id ?? '' }));
      throw new Error('Orphan cleanup click did not reopen confirmation.');
    }
    const orphanCleanupConfirmed = confirmation.open
      && document.querySelector('#session-snapshot-confirm-message').textContent.includes('1個のblob')
      && cleanupAction.textContent === '未参照blobを削除する';
    cleanupAction.click();
    let afterCleanup;
    try { afterCleanup = await waitFor(async () => {
      const storage = await window.ataraxia.sessions.getSnapshotStorage(projectName, sessionId);
      const displayed = dialog.querySelector('#session-snapshot-storage')?.textContent ?? '';
      const status = document.querySelector('#session-snapshot-status')?.textContent ?? '';
      return !confirmation.open && storage.orphan_blob_count === 0 && storage.orphan_blob_bytes === 0
        && displayed.includes('未参照 0 bytes / 0 blobs。')
        && status.includes('未参照データを1個（' + expectedBytes.toLocaleString() + ' bytes）削除しました。')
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
