import { createInterface } from 'node:readline';

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  let request;
  try { request = JSON.parse(line); } catch { process.exitCode = 2; break; }
  if (!request || request.jsonrpc !== '2.0') { process.exitCode = 3; break; }
  if (request.method === 'notifications/initialized') continue;
  let result;
  if (request.method === 'initialize') {
    result = { protocolVersion: '2026-07-28', capabilities: { tools: {} }, serverInfo: { name: 'Synthetic MCP', version: '1.0' } };
  } else if (request.method === 'tools/list') {
    result = { tools: [{ name: 'echo', inputSchema: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'] } }] };
  } else if (request.method === 'tools/call' && request.params?.name === 'echo') {
    // 取消試験では応答を保留し、クライアントによる終了を待つ。
    if (request.params.arguments?.value === 'wait-for-cancel') continue;
    result = { content: [{ type: 'text', text: String(request.params.arguments?.value ?? '') }] };
  } else {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'method not found' } })}\n`);
    continue;
  }
  if (request.id !== undefined) process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: request.id, result })}\n`);
}
