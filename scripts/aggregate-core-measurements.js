import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aggregateCoreMeasurements } from '../src/domain/core-measurement-aggregation.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const directory = path.join(repositoryRoot, 'runtime', 'koboldcpp', 'measurements');
try {
  const args = process.argv.slice(2);
  let reports;
  if (args.length === 1 && args[0] === '--stdin') {
    let input = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 16_777_216) throw new RangeError('Measurement input is too large.');
    }
    reports = JSON.parse(input);
  } else if (args.length === 0) {
    const names = (await readdir(directory, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && /^intent-measurements-[a-zA-Z0-9_.-]+\.json$/u.test(entry.name))
      .map((entry) => entry.name).sort();
    reports = [];
    for (const source of names) {
      let report;
      try { report = JSON.parse(await readFile(path.join(directory, source), 'utf8')); }
      catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        report = null;
      }
      reports.push({ source, report });
    }
  } else {
    throw new TypeError('Usage: node scripts/aggregate-core-measurements.js [--stdin]');
  }
  console.log(JSON.stringify(aggregateCoreMeasurements(reports), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
