import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSessionSearchApplication } from '../src/application/session-search-application.js';
import { createSessionApplication } from '../src/application/session-application.js';
import { getSessionBranchTree } from '../src/domain/session-branch-navigation.js';

// 一覧取得と親子順の構築を測る。Electron描画と実ストレージは含まない。
export async function measureSyntheticSessionList(count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 10000) throw new RangeError('合成件数が不正です。');
  const sessions = Array.from({ length: count }, (_, index) => ({ id: `session-${index}`, title: `Session ${index}`,
    ...(index % 10 ? { parent_session_id: `session-${index - index % 10}` } : {}) }));
  let reads = 0;
  const app = createSessionApplication({ async listSessions() { reads++; return sessions; },
    async createSession() {}, async createSessionBranch() {} }, { createBranchId: () => 'synthetic' });
  const memory = process.memoryUsage();
  const started = performance.now();
  const rows = getSessionBranchTree(await app.listSessions('Synthetic'));
  return { sessions: count, list_reads: reads, rows: rows.length,
    elapsed_ms: Math.round((performance.now() - started) * 1000) / 1000,
    heap_start_bytes: memory.heapUsed, heap_end_bytes: process.memoryUsage().heapUsed,
    rss_end_bytes: process.memoryUsage().rss, passed: reads === 1 && rows.length === count };
}

// 合成データだけを使い、検索の読取件数と実行資源を逐次測定する。
export async function measureSyntheticSessionSearch(count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 10000) throw new RangeError('合成件数が不正です。');
  const sessions = Array.from({ length: count }, (_, index) => ({
    id: 'session-' + index, title: 'Session ' + index, tags: [], pinned: false, archived: false,
  }));
  let reads = 0;
  const application = createSessionSearchApplication({
    projectApplication: { listProjects: async () => ['Synthetic'] },
    sessionApplication: { listSessions: async () => sessions },
    conversationApplication: { getConversation: async (_project, id) => {
      reads++;
      return { entries: [{ body: Number(id.slice(8)) % 2 === 0 ? 'needle' : 'other' }] };
    } },
  });
  const memory = process.memoryUsage();
  const started = performance.now();
  const results = await application.search('needle');
  return { sessions: count, conversation_reads: reads, matches: results.length,
    elapsed_ms: Math.round((performance.now() - started) * 1000) / 1000,
    heap_start_bytes: memory.heapUsed, heap_end_bytes: process.memoryUsage().heapUsed,
    rss_end_bytes: process.memoryUsage().rss,
    passed: reads === count && results.length === Math.ceil(count / 2) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const results = [];
  const list_results = [];
  for (const count of [10, 100, 1000]) {
    for (let trial = 0; trial < 3; trial++) {
      results.push({ trial: trial + 1, ...await measureSyntheticSessionSearch(count) });
      list_results.push({ trial: trial + 1, ...await measureSyntheticSessionList(count) });
    }
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch, results, list_results }));
  if ([...results, ...list_results].some(({ passed }) => !passed)) process.exitCode = 1;
}
