// GUI のバックグラウンド処理ではコンソールと親の端末入出力を使用しない。
export function createBackgroundProcessOptions({ platform, cwd, env, stdio } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)
      || (stdio !== 'ignore' && !(Array.isArray(stdio) && stdio.length === 3
        && stdio.every((stream) => stream === 'ignore' || stream === 'pipe')))) {
    throw new TypeError('Background processes require a supported platform and isolated standard streams.');
  }
  return { ...(cwd === undefined ? {} : { cwd }), ...(env === undefined ? {} : { env }),
    shell: false, windowsHide: true, detached: platform !== 'win32', stdio };
}
