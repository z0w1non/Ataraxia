import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoEditApplication } from '../../src/application/video-edit-application.js';

const source = { kind: 'video', id: '12345678-1234-4123-8123-123456789abc', sha256: 'a'.repeat(64) };
const output = { kind: 'video', id: '12345678-1234-4123-8123-123456789abd', sha256: 'b'.repeat(64) };

test('非同期編集でも実際に指定した条件を保存記録に保持する', async () => {
  const settings = { speed: 2, crop: { x: 2, y: 4, width: 100, height: 80 } };
  let rendered, recorded;
  const edit = createVideoEditApplication({
    readAuthorized: async () => {
      settings.speed = 3; settings.crop.x = 8;
      return { path: 'source.mp4', sha256: source.sha256 };
    },
    editVideo: async (_path, options) => {
      rendered = structuredClone(options);
      options.crop.x = 10;
      return { operation: { file: 'output.mp4' }, metadata: {} };
    },
    save: async data => { recorded = data.edit; return output; }, release: async () => {}
  });
  await edit({ source, edit: settings });
  assert.deepEqual(rendered, { speed: 2, crop: { x: 2, y: 4, width: 100, height: 80 } });
  assert.deepEqual(recorded, rendered);
});

test('動画編集は権限と指紋を照合して派生元を保存し、一時出力を解放する', async () => {
  const calls = [], operation = { file: 'synthetic.mp4' };
  const edit = createVideoEditApplication({
    readAuthorized: async ref => { calls.push(['read', ref]); return { path: 'source.mp4', sha256: ref.sha256 }; },
    editVideo: async (file, settings) => { calls.push(['edit', file, settings]); return { operation, metadata: {} }; },
    save: async data => { calls.push(['save', data.parent]); return output; },
    release: async value => { calls.push(['release', value]); }
  });
  assert.deepEqual(await edit({ source, edit: { speed: 2 } }), output);
  assert.deepEqual(calls.map(call => call[0]), ['read', 'edit', 'read', 'save', 'release']);
  assert.deepEqual(calls[3][1], source);
  assert.equal(calls[4][1], operation);
});

test('動画編集中の参照取消と内容変更では保存せず一時出力を解放する', async () => {
  for (const revoked of [true, false]) {
    let edited = false, saved = 0, released = 0;
    const edit = createVideoEditApplication({
      readAuthorized: async () => {
        if (edited && revoked) throw new Error('reference revoked');
        return { path: 'source.mp4', sha256: edited ? 'c'.repeat(64) : source.sha256 };
      },
      editVideo: async () => { edited = true; return { operation: { file: 'output.mp4' }, metadata: {} }; },
      save: async () => { saved++; return output; }, release: async () => { released++; },
    });
    await assert.rejects(edit({ source, edit: {} }), /revoked|changed/u);
    assert.equal(saved, 0);
    assert.equal(released, 1);
  }
});

test('動画編集は参照拒否と保存失敗で後続の副作用を制限する', async () => {
  let edits = 0, releases = 0, authorized = false;
  const edit = createVideoEditApplication({ readAuthorized: async () => ({ path: 'source.mp4', sha256: authorized ? source.sha256 : 'wrong' }),
    editVideo: async () => { edits++; return { operation: { file: 'output.mp4' }, metadata: {} }; },
    save: async () => { throw new Error('save failed'); }, release: async () => { releases++; } });
  await assert.rejects(edit({ source, edit: {} }), /integrity/u);
  assert.equal(edits, 0); assert.equal(releases, 0);
  authorized = true;
  await assert.rejects(edit({ source, edit: {} }), /save failed/u);
  assert.equal(edits, 1); assert.equal(releases, 1);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(edit({ source, edit: {} }, { signal: controller.signal }));
  assert.equal(edits, 1);
});

test('編集結果のストリーム情報を画面の字幕時刻計算へ引き継ぐ', async () => {
  const streams = [{ codec_type: 'video', width: 640, height: 360, duration: '4' }];
  const edit = createVideoEditApplication({ readAuthorized: async () => ({ path: 'source.mp4', sha256: source.sha256 }),
    editVideo: async () => ({ operation: { file: 'output.mp4' }, metadata: { streams } }),
    save: async () => output, release: async () => {} });
  assert.deepEqual(await edit({ source, edit: {} }), { ...output, streams });
});
