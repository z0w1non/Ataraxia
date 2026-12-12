import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsonRepairApplication } from '../../src/application/json-repair-application.js';
import { readFileSync } from 'node:fs';
import { hashBytesSha256 } from '../../src/platform/node-sha256.js';

function setup({ approve = async () => true, mutateDuringApproval = false, linked = false } = {}) {
  const files = new Map([['/user/config.json', Buffer.from('{\n  "enabled": true,\n  "label": "preserved",\n')]]);
  const calls = [];
  const fileSystem = {
    async inspectPath(filePath) {
      calls.push(['inspect', filePath]);
      return files.has(filePath) ? { isFile: true, isSymbolicLink: linked, size: files.get(filePath).length } : null;
    },
    async readBytes(filePath, maximumBytes) {
      calls.push(['read', filePath, maximumBytes]);
      const data = files.get(filePath);
      if (!data) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return Buffer.from(data);
    },
    async writeBytesExclusive(filePath, bytes) {
      calls.push(['exclusive', filePath]);
      if (files.has(filePath)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      files.set(filePath, Buffer.from(bytes));
    },
    async replaceFileAtomically(temporaryPath, targetPath) {
      calls.push(['replace', temporaryPath, targetPath]);
      files.set(targetPath, Buffer.from(files.get(temporaryPath)));
      files.delete(temporaryPath);
    },
    async removeFile(filePath) { calls.push(['remove', filePath]); files.delete(filePath); },
  };
  const application = createJsonRepairApplication({
    hashBytes: hashBytesSha256,
    fileSystem,
    createId: () => 'a'.repeat(32),
    now: () => new Date('2026-12-07T00:00:00.000Z'),
    requestApproval: async (proposal) => {
      calls.push(['approve', proposal]);
      if (mutateDuringApproval) files.set('/user/config.json', Buffer.from('{"enabled":false}'));
      return approve(proposal);
    },
    maximumBytes: 4096,
    seedFor: () => ({ enabled: false, label: '', retries: 0 }),
    validateDocument: (_kind, value) => {
      if (typeof value.enabled !== 'boolean' || typeof value.label !== 'string' || !Number.isInteger(value.retries)) throw new TypeError('invalid config');
    },
  });
  return { application, calls, files };
}

test('JSON repair Application requires injected hashing and contains no Node crypto or Buffer dependency', () => {
  const source = readFileSync(new URL('../../src/application/json-repair-application.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto|\bBuffer\b/u);
  assert.throws(() => createJsonRepairApplication({ fileSystem: { inspectPath() {}, readBytes() {}, writeBytesExclusive() {},
    replaceFileAtomically() {}, removeFile() {} }, requestApproval() {}, seedFor() {}, validateDocument() {}, createId() {}, now() {} }), /SHA-256 port/u);
});

test('requires explicit approval, verifies exact backup, and atomically applies validated repair bytes', async () => {
  const { application, files, calls } = setup();
  const result = await application.repairFile('/user/config.json', { kind: 'object' });
  assert.equal(result.applied, true);
  assert.equal(JSON.parse(files.get('/user/config.json').toString()).label, 'preserved');
  const backup = [...files.entries()].find(([filePath]) => filePath.endsWith('.bak'));
  assert.ok(backup);
  assert.equal(backup[1].toString(), '{\n  "enabled": true,\n  "label": "preserved",\n');
  assert.ok(calls.some(([kind]) => kind === 'approve'));
  assert.ok(calls.some(([kind]) => kind === 'replace'));
});

test('decline and stale source changes never replace the original', async () => {
  const declined = setup({ approve: async () => false });
  const original = Buffer.from(declined.files.get('/user/config.json'));
  assert.equal((await declined.application.repairFile('/user/config.json', { kind: 'object' })).reason, 'declined');
  assert.deepEqual(declined.files.get('/user/config.json'), original);
  assert.equal([...declined.files.keys()].some((filePath) => filePath.endsWith('.bak')), false);

  const changed = setup({ mutateDuringApproval: true });
  await assert.rejects(changed.application.repairFile('/user/config.json', { kind: 'object' }), { code: 'JSON_REPAIR_SOURCE_CHANGED' });
  assert.equal(changed.files.get('/user/config.json').toString(), '{"enabled":false}');
  assert.equal([...changed.files.keys()].some((filePath) => filePath.endsWith('.bak')), false);
});

test('refuses symbolic links and unsafe file kinds before requesting approval', async () => {
  const linked = setup({ linked: true });
  await assert.rejects(linked.application.repairFile('/user/config.json', { kind: 'object' }), { code: 'JSON_REPAIR_UNSAFE_FILE' });
  assert.equal(linked.calls.some(([kind]) => kind === 'approve'), false);
  const journal = setup();
  await assert.rejects(journal.application.repairFile('/user/run-changes.json', { kind: 'journal' }), { code: 'JSON_REPAIR_UNSAFE_KIND' });
  assert.equal(journal.calls.some(([kind]) => kind === 'approve'), false);
});

test('allows repair for the explicitly registered user profile, memory, and harness documents', async () => {
  for (const kind of ['agent_profiles', 'personal_memories', 'harness']) {
    const { application, calls } = setup();
    await application.repairFile('/user/config.json', { kind });
    assert.ok(calls.some(([call]) => call === 'approve'), `${kind} should reach explicit approval`);
  }
});

test('includes a classified decoding or syntax issue in the approval proposal without original content', async () => {
  const { application, calls } = setup();
  await application.repairFile('/user/config.json', { kind: 'object', problemCode: 'JSON_UTF8_INVALID' });
  const proposal = calls.find(([kind]) => kind === 'approve')[1];
  assert.equal(proposal.problem, 'invalid_utf8');
  assert.equal(Object.hasOwn(proposal, 'original_bytes'), false);
});
