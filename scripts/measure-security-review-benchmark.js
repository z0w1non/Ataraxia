import { readFile } from 'node:fs/promises';
import { measureSecurityReviewBenchmark } from '../src/domain/security-review-benchmark.js';

try {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--review-only') || args.length > 1) throw new Error('Use only --review-only or supply no arguments.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw new Error('Security benchmark input exceeds 2 MiB.');
    chunks.push(chunk);
  }
  const results = JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/u, ''));
  const dataset = JSON.parse((await readFile(new URL('../tests/data/security-review-benchmark-2026-12.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const contracts = JSON.parse((await readFile(new URL('../configs/role-contracts.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const role = contracts.generic_agent.roles.find(({ id }) => id === 'security_reviewer');
  const outputSchema = contracts.schemas[role?.output_schema_ref];
  if (!outputSchema) throw new Error('Security Reviewer output schema is unavailable.');
  const report = measureSecurityReviewBenchmark(dataset, results, { outputSchema, requireFinalAnswer: !args.includes('--review-only') });
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exitCode = 1;
} catch (error) {
  console.error('Security benchmark could not be evaluated:', error instanceof SyntaxError ? 'Invalid JSON or pattern.' : error.message);
  process.exitCode = 1;
}
