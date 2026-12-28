import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAudioGalleryMetadata } from '../../src/domain/audio-gallery.js';

test('音素材の出所と派生元を検証し未知の設定を拒否する', () => {
  const parent = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const metadata = { kind: 'music', label: ' Sample ', source: 'mix', parents: [parent], settings: { gain: 1 } };
  assert.equal(validateAudioGalleryMetadata(metadata).label, 'Sample');
  assert.throws(() => validateAudioGalleryMetadata({ ...metadata, parents: [{ ...parent, kind: 'video' }] }));
  assert.throws(() => validateAudioGalleryMetadata({ ...metadata, settings: { nested: {} } }));
  assert.throws(() => validateAudioGalleryMetadata({ ...metadata, path: '../secret' }));
});
