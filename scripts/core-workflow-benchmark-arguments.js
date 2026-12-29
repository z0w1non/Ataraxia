import path from 'node:path';

export function parseCoreBenchmarkArguments(args) {
  let json = false;
  let minimum = 100;
  let benchmarkFile = 'core-workflow-benchmark.json';
  let all = false;
  let explicitFile = false;
  let decisionsStdin = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--json') json = true;
    else if (args[index] === '--decisions-stdin') decisionsStdin = true;
    else if (args[index] === '--all') all = true;
    else if (args[index] === '--benchmark-file') { benchmarkFile = args[++index]; explicitFile = true; }
    else if (args[index] === '--minimum-accuracy-percent') {
      const value = Number(args[++index]);
      if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error('--minimum-accuracy-percent は0から100の整数を指定してください。');
      minimum = value;
    } else throw new Error(`不明な引数です: ${args[index]}`);
  }
  if (all && explicitFile) throw new Error('--all と --benchmark-file は同時に指定できません。');
  return { json, minimum, benchmarkFile, all, ...(decisionsStdin ? { decisionsStdin } : {}) };
}

export function resolveBenchmarkFilePath(repositoryRoot, fileName) {
  if (typeof repositoryRoot !== 'string' || !repositoryRoot.trim()
      || typeof fileName !== 'string' || !fileName.trim()
      || /[\\/\0]/u.test(fileName) || path.basename(fileName) !== fileName || path.extname(fileName).toLowerCase() !== '.json') {
    throw new TypeError('--benchmark-file は tests/data 直下にあるJSONファイル名を指定してください。');
  }
  const dataDirectory = path.resolve(repositoryRoot, 'tests', 'data');
  const benchmarkPath = path.resolve(dataDirectory, fileName);
  const relative = path.relative(dataDirectory, benchmarkPath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new TypeError('benchmark file path escaped tests/data.');
  }
  return benchmarkPath;
}

