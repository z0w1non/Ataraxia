// 変異評価の引数を検証する。未知の指定を全件実行へ広げない。
export function parseTestDetectionArguments(args, mutationIds) {
  let compare = false, compareGraph = false, selectedMutation, rounds = 1;
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (flag === '--compare-stages' && !compare) compare = true;
    else if (flag === '--compare-graph' && !compareGraph) compareGraph = true;
    else if (flag === '--mutation' && selectedMutation === undefined) {
      selectedMutation = args[++index];
      if (!selectedMutation || selectedMutation.startsWith('--')) throw new TypeError('変異IDが必要です。');
    } else if (flag === '--rounds' && rounds === 1) {
      const value = args[++index];
      if (value !== '3') throw new TypeError('反復数には3を指定してください。');
      rounds = 3;
    } else throw new TypeError('評価引数が不正です。');
  }
  if ((!compare && (selectedMutation !== undefined || rounds !== 1 || compareGraph))
      || (compareGraph && !selectedMutation)
      || (selectedMutation !== undefined && !mutationIds.includes(selectedMutation))) {
    throw new TypeError('比較対象の変異が不正です。');
  }
  return { compare, compareGraph, selectedMutation, rounds };
}
