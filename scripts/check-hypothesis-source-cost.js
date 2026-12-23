import { readFile } from 'node:fs/promises';
import { evaluateHypothesisSourceCost } from './evaluate-hypothesis-source-cost.js';

const root = new URL('../', import.meta.url);
const result = await evaluateHypothesisSourceCost({ readSource: (name) => readFile(new URL(name, root), 'utf8') });
process.stdout.write(JSON.stringify(result) + '\n');
