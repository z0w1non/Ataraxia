import { randomUUID } from 'node:crypto';
import { readWorkflowDiagnosis } from '../application/workflow-diagnosis-reader.js';

export async function runWorkflowDiagnosisMode({ argv, logPaths, readText, writeReport, shell, app, paths,
  now = () => new Date(), createReportId = randomUUID, reveal = true } = {}) {
  if (!argv.includes('--diagnose-workflow')) return false;
  if (typeof paths?.pathApi?.isAbsolute !== 'function' || typeof paths?.pathApi?.join !== 'function'
      || typeof paths?.pathApi?.dirname !== 'function'
      || !Array.isArray(logPaths) || !logPaths.length || logPaths.some((logPath) => typeof logPath !== 'string' || !paths.pathApi.isAbsolute(logPath))
      || typeof readText !== 'function'
      || typeof writeReport !== 'function' || typeof shell?.showItemInFolder !== 'function'
      || typeof app?.exit !== 'function' || typeof now !== 'function' || typeof createReportId !== 'function') {
    throw new TypeError('Workflow diagnosis mode dependencies are incomplete.');
  }
  const { logPath, diagnosis } = await readWorkflowDiagnosis({ logPaths, readText });
  const generated = now();
  const date = generated instanceof Date ? generated : new Date(generated);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Workflow diagnosis clock returned an invalid time.');
  const id = createReportId();
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{16,64}$/u.test(id)) throw new TypeError('Workflow diagnosis report ID is invalid.');
  const reportPath = paths.pathApi.join(paths.pathApi.dirname(logPath), `ataraxia-workflow-diagnosis-${date.toISOString().replaceAll(/[-:.]/gu, '')}-${id}.json`);
  await writeReport(reportPath, { generated_utc: date.toISOString(), ...diagnosis });
  if (reveal) shell.showItemInFolder(reportPath);
  app.exit(0);
  return { reportPath, diagnosis };
}
