import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isAllowedMainDocument, isAllowedMicrophonePermission } from '../../src/electron/navigation-policy.js';

test('navigation permits only the packaged main document', () => {
  const documentPath = path.resolve('src/electron/index.html');
  const documentUrl = pathToFileURL(documentPath).href;

  assert.equal(isAllowedMainDocument(documentUrl, documentPath), true);
  assert.equal(isAllowedMainDocument('https://example.invalid/', documentPath), false);
  assert.equal(isAllowedMainDocument(`${documentUrl}?redirect=https://example.invalid`, documentPath), false);
  assert.equal(isAllowedMainDocument(pathToFileURL(path.resolve('src/electron/other.html')).href, documentPath), false);
});

test('permits microphone access only for audio requested by the packaged main document', () => {
  const documentPath = path.resolve('src/electron/index.html');
  const requestingUrl = pathToFileURL(documentPath).href;
  assert.equal(isAllowedMicrophonePermission({ permission: 'media', mediaTypes: ['audio'], requestingUrl, documentPath, isMainFrame: true }), true);
  assert.equal(isAllowedMicrophonePermission({ permission: 'media', mediaTypes: ['audio', 'video'], requestingUrl, documentPath, isMainFrame: true }), false);
  assert.equal(isAllowedMicrophonePermission({ permission: 'media', mediaTypes: ['video'], requestingUrl, documentPath, isMainFrame: true }), false);
  assert.equal(isAllowedMicrophonePermission({ permission: 'media', mediaTypes: ['audio'], requestingUrl: 'https://evil.test/', documentPath, isMainFrame: true }), false);
  assert.equal(isAllowedMicrophonePermission({ permission: 'media', mediaTypes: ['audio'], requestingUrl, documentPath, isMainFrame: false }), false);
  assert.equal(isAllowedMicrophonePermission({ permission: 'notifications', mediaTypes: ['audio'], requestingUrl, documentPath, isMainFrame: true }), false);
});
