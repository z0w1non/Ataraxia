const maximumCapturedSmokeOutput = 16 * 1024 * 1024;

export function appendElectronSmokeOutput(current, chunk) {
  if (typeof current !== 'string' || typeof chunk !== 'string') {
    throw new TypeError('Electron smoke output must be text.');
  }
  return (current + chunk).slice(0, maximumCapturedSmokeOutput);
}

export function summarizeGuiSmokeFailure(stderr) {
  if (typeof stderr !== 'string') throw new TypeError('Electron GUI smoke diagnostics must be text.');
  const lines = stderr.split(/\r?\n/u);
  const failedChecks = lines.find((line) => line.includes('GUI smoke failed checks:'));
  if (failedChecks) return failedChecks.slice(failedChecks.indexOf('GUI smoke failed checks:'), 1200);
  const applicationFailure = lines.find((line) => line.includes('Error: Visible project operations did not reach'));
  if (applicationFailure) return applicationFailure.slice(applicationFailure.indexOf('Error: Visible project operations did not reach'), 1200);
  const nestedError = lines.find((line) => line.startsWith('Error: ') && !line.includes('Electron GUI smoke exited'));
  if (nestedError) return nestedError.slice(0, 600);
  const firstDiagnostic = lines.find((line) => line.trim().length > 0);
  return firstDiagnostic?.slice(0, 600) ?? '';
}

export function buildElectronRuntimeSmokeArguments(appPath, { noSandbox = false, disableGpu = false, jitless = false } = {}) {
  return [
    '--enable-logging=stderr',
    ...(noSandbox ? ['--no-sandbox'] : []),
    ...(disableGpu ? ['--disable-gpu'] : []),
    ...(jitless ? ['--js-flags=--jitless'] : []),
    appPath,
  ];
}

export function buildElectronSmokeArguments(argumentsList, platform = process.platform, noSandbox = false) {
  if (!Array.isArray(argumentsList) || argumentsList.some((argument) => typeof argument !== 'string')) {
    throw new TypeError('Electron smoke arguments must be strings.');
  }
  return platform === 'win32' && noSandbox ? ['--no-sandbox', ...argumentsList] : [...argumentsList];
}

export function formatElectronSmokeFailure({ code, signal, stdout = '', stderr = '', startupLog = '', chromiumLog = '' }) {
  const exit = code ?? signal ?? 'unknown';
  const sections = [`Electron GUI smoke exited with ${exit}.`];
  const reporterContinuationDiagnostic = startupLog.split(/\r?\n/u).find((line) => {
    try { return JSON.parse(line)?.event === 'gui-smoke-reporter-continuation-result'; }
    catch { return false; }
  });
  if (reporterContinuationDiagnostic) sections.push(`Reporter continuation diagnostic: ${reporterContinuationDiagnostic}`);
  if (stdout) sections.push(`Child stdout:\n${stdout}`);
  if (stderr) sections.push(`Child stderr:\n${stderr}`);
  if (startupLog) sections.push(`Application startup log:\n${startupLog}`);
  if (chromiumLog) sections.push(`Chromium log:\n${chromiumLog}`);
  return sections.join('\n');
}
