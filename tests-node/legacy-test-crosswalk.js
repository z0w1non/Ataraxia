import { readFile } from 'node:fs/promises';
import path from 'node:path';

const states = new Set(['unreviewed', 'partial', 'covered', 'retired']);

export function readLegacyCases(source) {
  if (typeof source !== 'string') throw new TypeError('Legacy test source must be text.');
  const cases = [];
  const lines = source.split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^\s*Test-Case\s+'((?:[^']|'')*)'\s*\{/iu.exec(lines[index]);
    if (match) cases.push({ line: index + 1, title: match[1].replaceAll("''", "'") });
  }
  return cases;
}

export async function validateLegacyTestCrosswalk(cases, crosswalk, repositoryRoot) {
  if (!Array.isArray(cases) || !crosswalk || crosswalk.schema_version !== 1 || !Array.isArray(crosswalk.cases)) {
    throw new TypeError('Legacy test crosswalk is malformed.');
  }
  if (cases.length !== crosswalk.cases.length) throw new TypeError('Legacy test crosswalk does not cover the current source inventory.');
  const counts = { total: cases.length, unreviewed: 0, partial: 0, covered: 0, retired: 0 };
  const resolvedRoot = path.resolve(repositoryRoot);
  for (let index = 0; index < cases.length; index += 1) {
    const actual = cases[index];
    const entry = crosswalk.cases[index];
    const expectedId = `LTC-${String(index + 1).padStart(4, '0')}`;
    if (!entry || entry.id !== expectedId || entry.source_line !== actual.line || entry.legacy_title !== actual.title
        || !states.has(entry.audit_state)) {
      throw new TypeError(`Legacy test crosswalk entry is missing, out of order, or stale: ${expectedId}`);
    }
    counts[entry.audit_state] += 1;
    const testReferences = entry.test_refs ?? [];
    const smokeReferences = entry.smoke_refs ?? [];
    if (!Array.isArray(testReferences) || !Array.isArray(smokeReferences)) {
      throw new TypeError(`${expectedId} test or smoke references must be arrays.`);
    }
    if (entry.audit_state === 'unreviewed') {
      if (testReferences.length || smokeReferences.length || entry.gap) {
        throw new TypeError(`${expectedId} must not imply an unreviewed mapping.`);
      }
      continue;
    }
    if (entry.audit_state !== 'retired' && testReferences.length + smokeReferences.length === 0) {
      throw new TypeError(`${expectedId} requires at least one reviewed test or smoke reference.`);
    }
    if ((entry.audit_state === 'partial' || entry.audit_state === 'retired')
        && (typeof entry.gap !== 'string' || entry.gap.trim().length === 0)) {
      throw new TypeError(`${expectedId} requires an explicit gap or retirement reason.`);
    }
    if (entry.audit_state === 'covered' && entry.gap !== undefined) {
      throw new TypeError(`${expectedId} cannot be marked covered while retaining a gap.`);
    }
    for (const reference of testReferences) {
      if (!reference || typeof reference.path !== 'string' || !reference.path.startsWith('tests-node/')) {
        throw new TypeError(`${expectedId} has an invalid target test path.`);
      }
      const absolutePath = path.resolve(resolvedRoot, reference.path);
      if (!absolutePath.startsWith(`${resolvedRoot}${path.sep}`)) {
        throw new TypeError(`${expectedId} target test path escapes the repository.`);
      }
      const testSource = await readFile(absolutePath, 'utf8');
      const escapedTitle = String(reference.title).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
      if (!new RegExp(`\\btest\\(\\s*['\"]${escapedTitle}['\"]`, 'u').test(testSource)) {
        throw new TypeError(`${expectedId} target test title is absent: ${reference.title}`);
      }
    }
    for (const reference of smokeReferences) {
      const command = typeof reference?.command === 'string'
        ? /^npm run (smoke:[a-z0-9-]+|integration:native-(?:picker|confirmation))$/u.exec(reference.command) : null;
      if (!command || typeof reference.path !== 'string' || reference.path.startsWith('/')
          || reference.path.includes('\\') || typeof reference.gate !== 'string' || !reference.gate.trim()) {
        throw new TypeError(`${expectedId} has an invalid integration smoke reference.`);
      }
      const absolutePath = path.resolve(resolvedRoot, reference.path);
      if (!absolutePath.startsWith(`${resolvedRoot}${path.sep}`)) {
        throw new TypeError(`${expectedId} smoke reference escapes the repository.`);
      }
      const [packageText, smokeSource] = await Promise.all([
        readFile(path.join(resolvedRoot, 'package.json'), 'utf8'), readFile(absolutePath, 'utf8'),
      ]);
      const packageJson = JSON.parse(packageText);
      if (typeof packageJson.scripts?.[command[1]] !== 'string' || !smokeSource.includes(reference.gate)) {
        throw new TypeError(`${expectedId} smoke command or gate is not registered in the current source.`);
      }
    }
  }
  return counts;
}
