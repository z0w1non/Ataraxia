import { randomBytes } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWebResearchApplication } from '../src/application/web-research-application.js';
import { createWebResearchHttpPort } from '../src/platform/web-research-http-port.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const requests = [];
let server;
let listenerClosed = false;
let result;
let failure;
let observedQuery;

try {
  server = http.createServer((request, response) => {
    requests.push({ method: request.method, pathname: new URL(request.url, 'http://127.0.0.1').pathname,
      hasCookie: Boolean(request.headers.cookie), hasAuthorization: Boolean(request.headers.authorization),
      hasReferrer: Boolean(request.headers.referer), accept: request.headers.accept ?? '' });
    if (request.url.startsWith('/redirect')) {
      response.writeHead(302, { location: '/redirect-target' }).end(); return;
    }
    if (request.method !== 'GET' || !new URL(request.url, 'http://127.0.0.1').pathname.endsWith('/search')) {
      response.writeHead(404).end(); return;
    }
    const query = new URL(request.url, 'http://127.0.0.1').searchParams.get('q');
    observedQuery = query;
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ results: [{ title: 'Loopback fixture', url: 'https://news.example.test/item',
      content: `Synthetic result for ${query}`, publishedDate: '2026-12-07' }] }));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string' || server.address().address !== '127.0.0.1') {
    throw new Error('Web loopback fixture did not bind only to IPv4 loopback.');
  }

  const endpoint = `http://127.0.0.1:${address.port}`;
  const httpPort = createWebResearchHttpPort();
  const application = createWebResearchApplication({
    getSettings: async () => ({ enabled: true, endpoint, maximum_results: 5 }),
    saveSettings: async () => {},
    searchJson: (url, options) => httpPort.searchJson(url, options),
    readPage: (url, options) => httpPort.readPage(url, options),
  });
  const items = await application.search('loopback 日本語 & safety');
  const beforeRedirect = requests.length;
  const redirectResponse = await httpPort.searchJson(`${endpoint}/redirect?format=json&q=synthetic&categories=general`);
  const redirectRejected = redirectResponse.status === 302;
  const redirectDidNotFollow = requests.length === beforeRedirect + 1;
  let externalHttpRejected = false;
  try { await application.updateSettings({ enabled: true, endpoint: 'http://192.0.2.10', maximum_results: 5 }); }
  catch { externalHttpRejected = true; }
  result = { bindAddress: server.address().address, searchResultCount: items.length, resultTitle: items[0]?.title,
    resultUrl: items[0]?.url, encodedQueryReachedServer: observedQuery === 'loopback 日本語 & safety',
    responseWasNormalized: items[0]?.snippet === 'Synthetic result for loopback 日本語 & safety',
    requestHadNoCookie: requests[0]?.hasCookie === false, requestHadNoAuthorization: requests[0]?.hasAuthorization === false,
    requestHadNoReferrer: requests[0]?.hasReferrer === false, redirectRejected,
    redirectDidNotFollow, redirectStatus: redirectResponse.status,
    externalPlainHttpRejected: externalHttpRejected, requestCount: requests.length };
  if (result.bindAddress !== '127.0.0.1' || result.searchResultCount !== 1 || result.resultTitle !== 'Loopback fixture'
      || !result.encodedQueryReachedServer || !result.responseWasNormalized || !result.requestHadNoCookie || !result.requestHadNoAuthorization
      || !result.requestHadNoReferrer || !redirectRejected || !redirectDidNotFollow || !externalHttpRejected) {
    throw new Error('Web loopback search contract did not match the expected HTTP boundary.');
  }
} catch (error) {
  failure = error;
} finally {
  if (server?.listening) {
    await new Promise((resolve) => server.close(() => resolve()));
    listenerClosed = true;
  }
}

await mkdir(evidenceDirectory, { recursive: true });
const evidencePath = path.join(evidenceDirectory,
  `web-research-loopback-smoke-${new Date().toISOString().replaceAll(':', '-')}-${randomBytes(6).toString('hex')}.json`);
const evidence = { schemaVersion: 1, generatedAt: new Date().toISOString(), passed: !failure && listenerClosed,
  runtime: { platform: process.platform, node: process.versions.node },
  transport: 'SearXNG形式のHTTP検索要求をIPv4 loopback限定の実Node HTTP listenerへ送信',
  observed: { ...result, listenerClosed }, failure: failure ? { name: failure.name, message: failure.message } : null };
await appendFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
if (failure || !evidence.passed) {
  console.error(failure ?? new Error('Web loopback smoke failed.'));
  process.exitCode = 1;
} else console.log(`PASS: ${JSON.stringify(evidence)}\nEvidence: ${evidencePath}`);
