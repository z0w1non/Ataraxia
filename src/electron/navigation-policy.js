import { pathToFileURL } from 'node:url';

export function isAllowedMainDocument(destination, documentPath) {
  return destination === pathToFileURL(documentPath).href;
}

export function isAllowedMicrophonePermission({ permission, mediaTypes, requestingUrl, documentPath, isMainFrame } = {}) {
  return permission === 'media' && Array.isArray(mediaTypes) && mediaTypes.length === 1
    && mediaTypes[0] === 'audio' && isMainFrame === true && isAllowedMainDocument(requestingUrl, documentPath);
}
