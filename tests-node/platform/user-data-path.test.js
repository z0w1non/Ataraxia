import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveUserDataRoot } from '../../src/platform/user-data-path.js';

test('stores Windows app data and logs under LOCALAPPDATA', () => {
  assert.equal(resolveUserDataRoot({
    platform: 'win32',
    localAppData: 'C:\\Users\\sample\\AppData\\Local',
    fallbackUserData: 'C:\\Users\\sample\\AppData\\Roaming\\ataraxia',
  }), path.join('C:\\Users\\sample\\AppData\\Local', 'Ataraxia'));
});

test('uses the runtime supplied user-data location on other platforms', () => {
  assert.equal(resolveUserDataRoot({
    platform: 'linux',
    localAppData: '/unused',
    fallbackUserData: '/home/sample/.config/ataraxia',
  }), '/home/sample/.config/ataraxia');
});

test('requires a fallback when a Windows local data path is unavailable', () => {
  assert.throws(() => resolveUserDataRoot({ platform: 'win32', localAppData: '', fallbackUserData: '' }),
    /fallback path/i);
});
