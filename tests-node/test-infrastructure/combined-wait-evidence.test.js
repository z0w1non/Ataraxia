import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeCombinedWaitEvidence, summarizeGuiWaitTrace, validateGuiWaitTraceReports } from '../../scripts/gui-wait-trace-manifest.js';
import { parseWaitEvidenceArguments, readWaitEvidenceFile } from '../../scripts/summarize-wait-evidence.js';

const sha = 'a'.repeat(64);
const guiKey = 'src/electron/main.js:9', nodeKey = 'tests-node/example.test.js:5';
const manifest = { populationSha256: sha, filesSha256: sha, sites: [{ key: guiKey }] };
const guiReport = { populationSha256: sha, filesSha256: sha, smokePassed: true, dropped: false,
  platform: 'win32', node: 'v22.15.0', recordedAt: '2026-12-25T00:00:00.000Z',
  observedKeys: [guiKey], unobservedLocations: 0 };

test('GUI記録は現行指紋と成功状態、候補の一意性を要求する', () => {
  assert.deepEqual(validateGuiWaitTraceReports(guiReport, manifest).observedKeys, [guiKey]);
  for (const change of [{ smokePassed: false }, { dropped: true }, { platform: 'linux' },
    { populationSha256: 'b'.repeat(64) }, { filesSha256: 'b'.repeat(64) }, { recordedAt: 'invalid' },
    { observedKeys: ['src/electron/main.js:10'] }, { observedKeys: [guiKey, guiKey], unobservedLocations: -1 },
    { unobservedLocations: 1 }]) {
    assert.throws(() => validateGuiWaitTraceReports({ ...guiReport, ...change }, manifest), TypeError);
  }
  assert.throws(() => validateGuiWaitTraceReports([], manifest), TypeError);
  assert.throws(() => validateGuiWaitTraceReports(guiReport, { ...manifest, sites: [...manifest.sites, ...manifest.sites] }), TypeError);
});

test('GUIとNodeで重なる位置は一度だけ数え、未観測を保持する', () => {
  const population = [{ file: 'src/electron/main.js', line: 9 }, { file: 'tests-node/example.test.js', line: 5 },
    { file: 'tests-node/other.test.js', line: 1 }];
  const nodeSummary = { populationSha256: sha, reports: 1, locations: 3, observedLocations: 2,
    unobservedLocations: 1, observedKeys: [guiKey, nodeKey] };
  const reviews = [{ entries: [{ file: 'src/electron/main.js', line: 9 }] }];
  const input = { population, nodeSummary, guiReports: [guiReport, guiReport], guiManifest: manifest,
    reviews, reviewed: { staticallyReviewed: 1, stale: [] } };
  const result = summarizeCombinedWaitEvidence(input);
  assert.equal(result.observedLocations, 2);
  assert.equal(result.unobservedLocations, 1);
  assert.equal(result.review.reviewedAndObserved, 1);
  assert.equal(result.review.reviewRequired, true);
  assert.throws(() => summarizeCombinedWaitEvidence({ ...input, nodeSummary: { ...nodeSummary, observedLocations: 3 } }), TypeError);
  assert.throws(() => summarizeCombinedWaitEvidence({ ...input, guiManifest: { ...manifest, sites: [] } }), TypeError);
});

test('GUI待機結果は候補と種別を検証し、初回不成立だけでは完了証拠にしない', () => {
  const hit = (phase) => 'GUI_WAIT_TRACE_HIT:' + JSON.stringify({ keys: [], dropped: false,
    outcomes: [{ key: guiKey, phase }] });
  const trace = summarizeGuiWaitTrace([hit('initial-miss'), hit('initial-miss')].join('\n'), manifest);
  assert.deepEqual(trace.outcomes, [{ key: guiKey, phase: 'initial-miss' }]);
  const input = { population: [{ file: 'src/electron/main.js', line: 9 }, { file: 'tests-node/example.test.js', line: 5 }],
    nodeSummary: { populationSha256: sha, reports: 1, locations: 2, observedLocations: 1,
      unobservedLocations: 1, observedKeys: [nodeKey] }, guiManifest: manifest, reviews: [],
    reviewed: { staticallyReviewed: 0, stale: [] } };
  const summarize = (outcomes) => summarizeCombinedWaitEvidence({ ...input,
    guiReports: { ...guiReport, observedKeys: [], unobservedLocations: 1, outcomes } });
  assert.equal(summarize(trace.outcomes).observedLocations, 1);
  assert.equal(summarize([{ key: guiKey, phase: 'initial-match' }]).observedLocations, 2);
  assert.throws(() => summarizeGuiWaitTrace(hit('unknown'), manifest), TypeError);
  assert.throws(() => validateGuiWaitTraceReports({ ...guiReport,
    outcomes: [{ key: guiKey, phase: 'initial-match' }, { key: guiKey, phase: 'initial-match' }] }, manifest), TypeError);
  const report = { ...guiReport, observedKeys: [guiKey], unobservedLocations: 0 };
  assert.equal(validateGuiWaitTraceReports({ ...report, outcomes: trace.outcomes }, manifest).outcomes.length, 1);
});

test('診断引数と読み取り先は専用領域に限定する', async () => {
  assert.deepEqual(parseWaitEvidenceArguments(['--node', 'node', '--gui', 'gui', '--details']),
    { node: ['node'], gui: ['gui'], details: true });
  for (const args of [[], ['--node', 'x'], ['--node', '--gui'], ['--node', 'a', '--node', 'a', '--gui', 'b']]) {
    assert.throws(() => parseWaitEvidenceArguments(args), TypeError);
  }
  await assert.rejects(readWaitEvidenceFile('gui', '../trace.json'), TypeError);
});
