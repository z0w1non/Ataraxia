import { replayWorkflowDecisions } from '../src/domain/workflow-decision-replay.js';

// 合成記録のみを標準入力から受け取り、本文を出力しない。
try {
  if (process.argv.slice(2).join(' ') !== '--stdin') throw new TypeError('引数には --stdin を指定してください。');
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 1_048_576) throw new RangeError('合成記録が入力上限を超えました。');
  }
  const result = replayWorkflowDecisions(JSON.parse(input));
  console.log(JSON.stringify(result));
  if (!result.matched) process.exitCode = 1;
  else if (!result.verified) process.exitCode = 2;
} catch (error) {
  console.error(error instanceof SyntaxError ? '合成記録のJSONが不正です。' : error.message);
  process.exitCode = 1;
}
