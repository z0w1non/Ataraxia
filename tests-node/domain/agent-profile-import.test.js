import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import {
  convertSillyTavernCharacterCardJson, convertOpenWebUiSkillsJson, mergeReviewedAgentProfileImports,
  convertSillyTavernCharacterCardPngBytes,
} from '../../src/domain/agent-profile-import.js';

const convertCard = (text) => convertSillyTavernCharacterCardJson(text, hashUtf8Sha256);
const convertPng = (bytes) => convertSillyTavernCharacterCardPngBytes(bytes, hashUtf8Sha256);
const convertSkills = (text) => convertOpenWebUiSkillsJson(text, hashUtf8Sha256);

function pngCrc(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1; }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, payload) {
  const typeBytes = Buffer.from(type, 'ascii'); const body = Buffer.concat([typeBytes, payload]);
  const head = Buffer.alloc(4); head.writeUInt32BE(payload.length);
  const tail = Buffer.alloc(4); tail.writeUInt32BE(pngCrc(body));
  return Buffer.concat([head, body, tail]);
}

test('SillyTavern V1/V2/V3 JSONを安全な作業プロフィールへ写像し未対応フィールドを列挙する', () => {
  const v1Text = JSON.stringify({ name: 'Researcher', description: 'Evidence first.', personality: 'Curious', scenario: 'Research', system_prompt: 'Cite sources.', post_history_instructions: 'Keep scope.', mes_example: '<START>Example', first_mes: 'Do not import this', character_book: { entries: [] } });
  const v1 = convertCard(v1Text);
  assert.equal(v1.profile.id, `st-researcher-${hashUtf8Sha256(v1Text).slice(0, 8)}`);
  assert.equal(v1.source_format, 'v1-json');
  assert.match(v1.profile.instructions, /## Personality\n\nCurious/u);
  assert.match(v1.profile.instructions, /## Example dialogue/u);
  assert.ok(v1.ignored_fields.includes('first_mes'));
  assert.ok(v1.character_book);
  for (const [spec, version, expected] of [['chara_card_v2', '2.0', 'v2-json'], ['chara_card_v3', '3.1', 'v3-json']]) {
    const converted = convertCard(JSON.stringify({ spec, spec_version: version, data: { name: 'Card', personality: 'Calm' } }));
    assert.equal(converted.source_format, expected);
  }
  assert.throws(() => convertCard(JSON.stringify({ spec: 'chara_card_v2', spec_version: '2.1', data: { name: 'x' } })));
});

test('SillyTavern PNGからCRC検証済みccv3/charaメタデータだけを読み、壊れたPNGを拒否する', () => {
  const card = Buffer.from(JSON.stringify({ spec: 'chara_card_v3', spec_version: '3.0', data: { name: 'PNG Card', personality: 'Steady' } }));
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const text = pngChunk('tEXt', Buffer.from(`ccv3\0${card.toString('base64')}`, 'ascii'));
  const end = pngChunk('IEND', Buffer.alloc(0));
  const png = Buffer.concat([signature, pngChunk('IHDR', Buffer.alloc(13)), text, end]);
  assert.equal(convertPng(new Uint8Array(png)).source_format, 'v3-png');
  const corrupt = Buffer.from(png); corrupt[corrupt.indexOf(text) + text.length - 1] ^= 0xff;
  assert.throws(() => convertPng(new Uint8Array(corrupt)));
});

test('Open WebUI Skill array strips frontmatter and root-only imports while reporting ignored metadata and files', () => {
  const input = [{ id: 'skill-original-id', name: 'Local notes', description: 'Only local files', files: [
    { path: 'SKILL.md', content: '---\nname: ignored metadata\n---\nRead local notes.' },
    { path: 'examples/demo.md', content: 'Do not import attachment body.' },
  ], meta: { trusted: true }, is_active: true, access_grants: ['all'], tools: ['shell'] }];
  const converted = convertSkills(JSON.stringify(input));
  assert.equal(converted.profiles.length, 1);
  assert.match(converted.profiles[0].instructions, /Read local notes\./u);
  assert.doesNotMatch(converted.profiles[0].instructions, /ignored metadata|attachment body|shell/u);
  assert.deepEqual(converted.ignored_files, ['examples/demo.md']);
  assert.ok(converted.ignored_fields.includes('meta'));
  assert.ok(converted.ignored_fields.includes('tools'));
});

test('profile converters require the SHA-256 port and use Web byte APIs instead of Node crypto or Buffer', () => {
  const text = JSON.stringify({ name: 'Card' });
  assert.throws(() => convertSillyTavernCharacterCardJson(text), /SHA-256 port/i);
  assert.throws(() => convertOpenWebUiSkillsJson(JSON.stringify({ id: 'x', name: 'X', content: 'Work.' })), /SHA-256 port/i);
  const source = readFileSync(new URL('../../src/domain/agent-profile-import.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto|\bBuffer\b/u);
});

test('profile import enforces source identity, catalog ID collisions, and all-or-nothing reviewed merge', () => {
  const existing = { schema_version: 1, default_profile_id: 'keep', profiles: [
    { id: 'keep', name: 'Keep', description: '', instructions: 'Existing.' },
  ] };
  const candidate = { id: 'new', name: 'New', description: '', instructions: 'Imported.' };
  assert.deepEqual(mergeReviewedAgentProfileImports(existing, [candidate], [candidate]).profiles.map(({ id }) => id), ['keep', 'new']);
  assert.deepEqual(mergeReviewedAgentProfileImports(existing, [candidate], []).profiles.map(({ id }) => id), ['keep']);
  assert.throws(() => mergeReviewedAgentProfileImports(existing, [candidate], [{ ...candidate, id: 'other' }]));
  assert.throws(() => mergeReviewedAgentProfileImports(existing, [candidate], [candidate, candidate]));
  assert.throws(() => mergeReviewedAgentProfileImports(existing, [candidate], [{ ...candidate, id: 'keep' }]));
});
