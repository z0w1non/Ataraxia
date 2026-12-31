// Electron の画像コーデックを非表示で使用し、終了後に所有領域を清掃する。
const electron = require('electron');
if (process.versions.electron) {
  const { app } = electron;
  if (!process.env.ATARAXIA_VERIFY_ELECTRON_DATA || process.argv[2] !== 'background' || process.argv[3] !== '--run') {
    app.exit(1);
  } else {
    app.setPath('userData', process.env.ATARAXIA_VERIFY_ELECTRON_DATA);
    app.setPath('sessionData', process.env.ATARAXIA_VERIFY_ELECTRON_DATA);
    app.whenReady().then(() => import('./verify-redeployed-media.js'))
      .then(() => app.exit(process.exitCode || 0), error => { console.error(error); app.exit(1); });
  }
} else {
  (async () => {
    if (process.platform !== 'win32' || process.argv[2] !== '--run' || process.argv.length !== 3) {
      throw new Error('Windows で --run を指定してください。');
    }
    const { createTestUserDataEnvironment } = await import('../tests-node/test-infrastructure/test-user-data-environment.js');
    const isolated = createTestUserDataEnvironment(process.cwd());
    try {
      const { spawn } = require('node:child_process');
      const child = spawn(electron, [__filename, 'background', '--run'], {
        windowsHide: true, stdio: 'inherit', env: { ...process.env, ATARAXIA_VERIFY_ELECTRON_DATA: isolated.root }
      });
      process.exitCode = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', code => resolve(code ?? 1));
      });
    } finally { isolated.cleanup(); }
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
