import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('プロフィール取込GUI smokeはreview JSONを利用者の入力イベント経由で編集する', () => {
  assert.match(main, /__ataraxiaGuiSmokeSetValue\('#agent-profile-import-json', JSON\.stringify\(reviewedCardProfiles, null, 2\)\)/u);
  assert.match(main, /__ataraxiaGuiSmokeSetValue\('#agent-profile-import-json', JSON\.stringify\(reviewedSkillProfiles, null, 2\)\)/u);
  assert.doesNotMatch(main, /document\.querySelector\('#agent-profile-import-json'\)\.value\s*=\s*JSON\.stringify\(reviewed(?:Card|Skill)Profiles/u);
});
