import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readUiSourceFingerprint } from './audit-ui-design.js';
import { validateLegacyNamedControlReport, validateSavedLegacyNamedControlEvidence } from '../tests-node/test-infrastructure/legacy-named-control-evidence.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const [reportPath, option] = process.argv.slice(2);
if (!reportPath || (option !== undefined && !['--save', '--verify'].includes(option))) throw new TypeError('GUI報告または保存証拠のパスを指定してください。');
const bytes = await readFile(reportPath);
const report = JSON.parse(bytes);
const fingerprint = await readUiSourceFingerprint(root);
const inventoryBytes = await readFile(path.join(root, 'tests-node/fixtures/legacy-wpf-named-controls.json'));
const inventory = JSON.parse(inventoryBytes);
if (option === '--verify') {
  const assessment = validateSavedLegacyNamedControlEvidence(report, inventory, fingerprint, hash(inventoryBytes));
  console.log(JSON.stringify({ verified: true, counts: assessment.counts }));
  process.exit(0);
}
const samples = report.legacyControlOperationSamples;
const assessment = validateLegacyNamedControlReport(report, inventory, fingerprint);
const keys = new Set(assessment.entries.map((entry) => entry.key).filter(Boolean));
const evidence = { schemaVersion: 1, sourceFingerprint: fingerprint, inventorySha256: hash(inventoryBytes),
  reportSha256: hash(bytes), scope: '表示先候補の操作イベント照合。旧操作との意味的同等性は未判定。',
  displayChecks: report.legacyDisplayChecks, behaviorChecks: report.legacyBehaviorChecks,
  samples: Object.fromEntries(['main', 'english'].map((locale) => [locale,
    samples[locale].filter((sample) => keys.has(sample.stableKey))])), assessment };
if (option === '--save') {
  const runtime = path.join(root, 'runtime');
  const directory = path.join(runtime, 'legacy-control-audit');
  await mkdir(directory, { recursive: true });
  if ((await lstat(runtime)).isSymbolicLink() || (await lstat(directory)).isSymbolicLink()
      || await realpath(directory) !== path.join(await realpath(root), 'runtime', 'legacy-control-audit')) {
    throw new Error('証拠保存先が作業領域内の通常ディレクトリではありません。');
  }
  const destination = path.join(directory, randomUUID() + '.json');
  await writeFile(destination, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ counts: assessment.counts, saved: destination }));
} else console.log(JSON.stringify({ counts: assessment.counts }));
