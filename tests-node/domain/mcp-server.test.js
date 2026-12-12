import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMcpStdioEnvironment, validateMcpServer, validateMcpServerCatalog } from '../../src/domain/mcp-server.js';

const httpServer = (overrides = {}) => ({ id: 'local-tools', name: 'Local tools', endpoint: 'http://127.0.0.1:7443/mcp', enabled: true, ...overrides });
const stdioServer = (overrides = {}) => ({ id: 'stdio-tools', name: 'Stdio tools', endpoint: '', enabled: true,
  transport: 'stdio', command_id: 'mcp_worker', arguments: [], environment_variable_names: [], ...overrides });

test('validates the bounded Streamable HTTP server contract and applies defaults', () => {
  const server = validateMcpServer(httpServer());
  assert.deepEqual(server, { id: 'local-tools', name: 'Local tools', endpoint: 'http://127.0.0.1:7443/mcp',
    enabled: true, transport: 'streamable-http', command_id: '', arguments: [], oauth_client_id: '' });
  assert.equal(validateMcpServer(httpServer({ endpoint: 'https://tools.example.test/mcp', oauth_client_id: 'client-1' })).oauth_client_id, 'client-1');
  assert.deepEqual(validateMcpServerCatalog([httpServer(), httpServer({ id: 'remote', name: 'Remote', enabled: false,
    endpoint: 'https://tools.example.test/mcp' })]).map((entry) => entry.id), ['local-tools', 'remote']);
});

test('rejects malformed, unsafe, duplicate, or transport-confused MCP server settings', () => {
  for (const value of [
    null, httpServer({ id: 'bad id' }), httpServer({ name: ' ' }), httpServer({ enabled: 1 }),
    httpServer({ endpoint: 'http://tools.example.test/mcp' }), httpServer({ endpoint: 'https://user:secret@tools.example.test/mcp' }),
    httpServer({ endpoint: 'file:///tmp/mcp' }), httpServer({ endpoint: 'http://127.0.0.1/mcp?token=x' }),
    httpServer({ endpoint: 'http://127.0.0.1/mcp?' }), httpServer({ endpoint: 'http://127.0.0.1/mcp#' }),
    httpServer({ endpoint: 'http://[::ffff:127.0.0.1]/mcp' }), httpServer({ endpoint: 'http://127.0.0.1/mcp#fragment' }),
    httpServer({ unexpected: true }), httpServer({ arguments: ['not-http-only'] }),
    stdioServer({ endpoint: 'http://127.0.0.1:7443' }), stdioServer({ endpoint: 42 }), stdioServer({ command_id: 'bad id' }),
    stdioServer({ oauth_client_id: 'client' }), stdioServer({ arguments: ['bad\nargument'] }),
    stdioServer({ environment_variable_names: ['PATH'] }), stdioServer({ environment_variable_names: ['TOKEN', 'token'] }),
    httpServer({ oauth_client_id: 'bad\nclient' }),
  ]) assert.throws(() => validateMcpServer(value));
  assert.throws(() => validateMcpServerCatalog([httpServer(), httpServer({ id: 'LOCAL-TOOLS' })]), /duplicate/i);
  assert.throws(() => validateMcpServerCatalog({ servers: [] }));
  assert.throws(() => validateMcpServerCatalog(Array.from({ length: 33 }, (_, index) => httpServer({ id: `server-${index}` }))));
});

test('resolves only explicitly selected stdio environment variables with per-value and total limits', () => {
  const server = stdioServer({ environment_variable_names: ['MCP_TOKEN', 'API_KEY'] });
  const resolved = resolveMcpStdioEnvironment(server, (name) => ({ MCP_TOKEN: 'first', API_KEY: 'second' })[name]);
  assert.deepEqual({ ...resolved }, { MCP_TOKEN: 'first', API_KEY: 'second' });
  assert.throws(() => resolveMcpStdioEnvironment(server, () => undefined), /missing or invalid/i);
  assert.throws(() => resolveMcpStdioEnvironment(server, () => 'x'.repeat(4097)), /4 KiB/i);
  assert.throws(() => resolveMcpStdioEnvironment(server, () => '界'.repeat(1366)), /4 KiB/i);
  assert.throws(() => resolveMcpStdioEnvironment(stdioServer({ environment_variable_names: ['A', 'B', 'C', 'D', 'E'] }), () => 'x'.repeat(4096)), /16 KiB/i);
  assert.throws(() => resolveMcpStdioEnvironment(httpServer(), () => 'unexpected'), /stdio/i);
});
