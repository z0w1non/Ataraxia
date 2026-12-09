import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

test('Main composition injects the GPU selector, release installer, and KoboldCpp process application into trusted project IPC', async () => {
  const sourcePath = fileURLToPath(new URL('../../src/electron/main.js', import.meta.url));
  const source = await readFile(sourcePath, 'utf8');
  const registration = source.slice(source.indexOf('disposeProjectIpc = registerProjectIpc('), source.indexOf('\n  });', source.indexOf('disposeProjectIpc = registerProjectIpc(')));
  assert.ok(registration.includes('koboldcppBuildSelectionApplication,'), 'IPC registration must receive the composed build selector');
  assert.ok(registration.includes('koboldcppReleaseApplication,'), 'IPC registration must receive the composed release installer');
  assert.ok(registration.includes('koboldcppProcessApplication,'), 'IPC registration must receive the composed process lifecycle');
  assert.ok(registration.includes('getMainWindow:'), 'the registration block must be the Main composition call');
});
