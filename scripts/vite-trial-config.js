import path from 'node:path';

// 試験用HTMLだけを変換し、配布時の通信制限を保持する。
export function createViteTrialDocument(html) {
  if (typeof html !== 'string' || html.split('src="./project-ui.js"').length !== 2
      || html.split("connect-src 'none'").length !== 2) throw new TypeError('試験用HTMLの構造が不正です。');
  return html.replace('src="./project-ui.js"', 'src="./trial-renderer.js"');
}

export function createViteTrialConfig(root, port) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || !Number.isSafeInteger(port) || port < 1024 || port > 65535) {
    throw new TypeError('試験領域またはポートが不正です。');
  }
  const directory = path.resolve(root);
  return {
    configFile: false, root: directory, publicDir: false, base: './',
    envDir: directory, envPrefix: 'ATARAXIA_TRIAL_PUBLIC_',
    server: { host: '127.0.0.1', port, strictPort: true, cors: false,
      fs: { strict: true, allow: [directory] }, hmr: { host: '127.0.0.1', clientPort: port } },
    plugins: [{ name: 'ataraxia-trial-csp', apply: 'serve', transformIndexHtml(html) {
      if (!html.includes("connect-src 'none'")) throw new Error('試験用CSPがありません。');
      return html.replace("connect-src 'none'", "connect-src ws://127.0.0.1:" + port);
    } }],
  };
}
