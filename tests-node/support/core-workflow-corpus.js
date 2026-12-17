import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { validateCoreWorkflowCorpus, validateCoreWorkflowReviewEvidence } from '../../src/domain/core-workflow-benchmark.js';

export async function loadCoreWorkflowCorpus(directory = new URL('../../tests/data/', import.meta.url), io = { readFile, readdir }) {
  const entries = await io.readdir(directory, { withFileTypes: true });
  const names = entries.filter((entry) => entry.isFile() && /^core-workflow-[\w-]+\.json$/u.test(entry.name))
    .map((entry) => entry.name).sort();
  if (!names.length) throw new TypeError('Core benchmark corpus is empty.');
  const corpus = await Promise.all(names.map(async (name) => ({
    name,
    benchmark: JSON.parse((await io.readFile(new URL(name, directory), 'utf8')).replace(/^\uFEFF/u, '')),
  })));
  validateCoreWorkflowCorpus(corpus);
  if (corpus.some(({ benchmark }) => benchmark.cases.some(({ split }) => split === 'held_out'))) {
    const index = JSON.parse((await io.readFile(new URL('core-reviews/index.json', directory), 'utf8')).replace(/^\uFEFF/u, ''));
    if (index.schema_version !== 1) throw new TypeError('Invalid Core review index.');
    validateCoreWorkflowReviewEvidence(corpus, index.reviews, (value) => createHash('sha256').update(value).digest('hex'));
  }
  return corpus;
}
