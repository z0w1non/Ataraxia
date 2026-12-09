import { readFile } from 'node:fs/promises';
import os from 'node:os';
import { readWorkflowDiagnosis } from '../src/application/workflow-diagnosis-reader.js';
import { getWorkflowLogCandidates } from '../src/platform/workflow-log-path.js';

const index = process.argv.indexOf('--log-path');
const explicitPath = index < 0 ? undefined : process.argv[index + 1];
if (index >= 0 && (!explicitPath || explicitPath.startsWith('--'))) {
  process.stderr.write('ワークフロー診断を実行できませんでした: --log-pathにはファイルパスが必要です。\n');
  process.exitCode = 1;
} else {
try {
  const result = await readWorkflowDiagnosis({ logPaths: getWorkflowLogCandidates({ explicitPath,
    platform: process.platform, env: process.env, homeDirectory: os.homedir() }),
  readText: (logPath) => readFile(logPath, 'utf8') });
  process.stdout.write(`${JSON.stringify(result.diagnosis, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`ワークフロー診断を実行できませんでした: ${error.message}\n`);
  process.exitCode = 1;
}
}
