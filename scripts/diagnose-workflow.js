import { readFile } from 'node:fs/promises';
import os from 'node:os';
import { readWorkflowDiagnosis } from '../src/application/workflow-diagnosis-reader.js';
import { getWorkflowLogCandidates } from '../src/platform/workflow-log-path.js';

if (process.argv.length > 2) {
  process.stderr.write('ワークフロー診断はAtaraxiaの統合JSONLだけを読み取ります。追加引数は指定できません。\n');
  process.exitCode = 1;
} else {
try {
  const result = await readWorkflowDiagnosis({ logPaths: getWorkflowLogCandidates({
    platform: process.platform, env: process.env, homeDirectory: os.homedir() }),
  readText: (logPath) => readFile(logPath, 'utf8') });
  process.stdout.write(`${JSON.stringify(result.diagnosis, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`ワークフロー診断を実行できませんでした: ${error.message}\n`);
  process.exitCode = 1;
}
}
