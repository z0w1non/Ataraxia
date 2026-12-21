import { assessBackendComparison } from './backend-comparison-evidence.js';

// 合成比較記録だけを標準入力から受け取る。入力本文や例外詳細は出力しない。
try {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 4 * 1024 * 1024) throw new RangeError('Input exceeds limit.');
    chunks.push(chunk);
  }
  const report = assessBackendComparison(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  process.stdout.write(JSON.stringify(report) + '\n');
  process.exitCode = report.status === 'eligible_for_review' ? 0 : report.status === 'review_required' ? 1 : 2;
} catch {
  process.stderr.write('比較記録を読み取れませんでした。\n');
  process.exitCode = 2;
}
