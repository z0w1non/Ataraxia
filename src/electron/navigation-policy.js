import { pathToFileURL } from 'node:url';

export function isAllowedMainDocument(destination, documentPath) {
  return destination === pathToFileURL(documentPath).href;
}

export function isAllowedMicrophonePermission({ permission, mediaTypes, requestingUrl, documentPath, isMainFrame } = {}) {
  return permission === 'media' && Array.isArray(mediaTypes) && mediaTypes.length === 1
    && mediaTypes[0] === 'audio' && isMainFrame === true && isAllowedMainDocument(requestingUrl, documentPath);
}

export function registerMainFrameMicrophonePermissionHandlers({ session, getMainWindow, documentPath } = {}) {
  if (!session || typeof getMainWindow !== 'function' || typeof documentPath !== 'string') {
    throw new TypeError('Microphone permission registration requires a session, main-window accessor, and document path.');
  }
  session.setPermissionCheckHandler((webContents, permission, details = {}) => (
    webContents === getMainWindow()?.webContents
      && permission === 'media'
      && details.mediaType === 'audio'
      && isAllowedMainDocument(details.requestingUrl, documentPath)
  ));
  session.setPermissionRequestHandler((webContents, permission, callback, details = {}) => {
    const allowed = webContents === getMainWindow()?.webContents
      && isAllowedMicrophonePermission({ permission, mediaTypes: details.mediaTypes,
        requestingUrl: details.requestingUrl, documentPath, isMainFrame: details.isMainFrame });
    callback(allowed);
  });
}
