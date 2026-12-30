import { pathToFileURL } from 'node:url';
import path from 'node:path';

const labels = { local: '差分検証', gui: 'GUI検証', all: '通常検証', links: 'リンク検証', package: '配布',
  documents: '資料棚卸し', ui: 'UI監査', workflow: 'ワークフロー診断', checkpoint: '再開確認' };

// 検証器の結果だけを整形する。成果の意味や完了判断は推定しない。
export function formatDevelopmentReport(report) {
  if (!report || !['passed', 'failed', 'review'].includes(report.status) || !Array.isArray(report.results) || !report.results.length) {
    throw new TypeError('報告形式が不正です。');
  }
  return report.results.map(result => {
    const name = labels[result.step ?? result.name];
    if (!name || !['passed', 'failed', 'review'].includes(result.status)) throw new TypeError('検証結果が不正です。');
    const state = { passed: '成功', failed: '失敗', review: '要確認' }[result.status];
    const suites = result.summary?.suites ?? [];
    const counts = suites.reduce((total, suite) => ({ pass: total.pass + (suite.pass ?? 0), fail: total.fail + (suite.fail ?? 0),
      skipped: total.skipped + (suite.skipped ?? 0) }), { pass: 0, fail: 0, skipped: 0 });
    const detail = suites.length ? `（成功${counts.pass}、失敗${counts.fail}、スキップ${counts.skipped}）` : '';
    const destinations = result.package?.directories?.filter(value => typeof value === 'string') ?? [];
    return `${name} ${state}${detail}` + (destinations.length ? '\n' + destinations.join('\n') : '');
  }).join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 2) throw new Error('JSONを標準入力で指定してください。');
    let input = '';
    for await (const chunk of process.stdin) { input += chunk; if (input.length > 1024 * 1024) throw new Error('入力が大きすぎます。'); }
    console.log(formatDevelopmentReport(JSON.parse(input)));
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
}
