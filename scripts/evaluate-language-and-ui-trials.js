import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider, Button, TextInput, Checkbox } from '@mantine/core';
import { rolldown } from 'rolldown';

const compiler = 'node_modules/typescript/bin/tsc';
const args = [compiler, '--project', 'tsconfig.json'];
const timings = [];
for (let index = 0; index < 4; index++) {
  const start = performance.now();
  const result = spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) throw new Error(result.stdout || result.stderr || 'Type check failed.');
  timings.push(Math.round(performance.now() - start));
}
const controls = createElement('div', null, createElement(Button, null, '保存'),
  createElement(TextInput, { label: '名前' }), createElement(Checkbox, { label: '有効' }));
const markup = renderToStaticMarkup(createElement(MantineProvider,
  { withGlobalClasses: false, withCssVariables: false }, controls));
const bundles = {};
for (const variant of ['native', 'mantine']) {
  const start = performance.now();
  const bundle = await rolldown({ input: 'scripts/trials/ui-' + variant + '.js', platform: 'browser',
    onwarn(warning, handler) { if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') handler(warning); },
    external: ['react', 'react-dom'], transform: { define: { 'process.env.NODE_ENV': "'production'" } } });
  try {
    const output = await bundle.generate({ format: 'esm', minify: true });
    bundles[variant] = { bytes: output.output.reduce((sum, item) => sum + Buffer.byteLength(item.code ?? item.source), 0),
      build_ms: Math.round(performance.now() - start) };
  } finally { await bundle.close(); }
}
console.log(JSON.stringify({ typecheck_ms: timings, warm_median_ms: timings.slice(1).sort((a, b) => a - b)[1],
  bundles,
  mantine: { markup_bytes: Buffer.byteLength(markup), inline_style: /\sstyle=/.test(markup),
    style_element: /<style\b/.test(markup), button: markup.includes('<button'),
    inputs: (markup.match(/<input\b/g) ?? []).length } }, null, 2));
