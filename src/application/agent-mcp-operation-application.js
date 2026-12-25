import { createAgentExternalOperationApplication } from './agent-external-operation-application.js';

// This adapter is for agent calls. Trusted settings and manual MCP controls retain their own entry points.
export function createAgentMcpOperationApplication({ permissions, hashText, mcp } = {}) {
  if (['listServers', 'callTool'].some(key => typeof mcp?.[key] !== 'function')) throw new TypeError('MCP service is required.');
  const gateway = createAgentExternalOperationApplication({ permissions, hashText,
    async resolve({ server }) {
      const entry = (await mcp.listServers()).find(item => item.id === server && item.enabled);
      if (!entry || !['stdio', 'streamable-http'].includes(entry.transport)) throw new TypeError('MCP server is unavailable.');
      // The current stdio transport cannot confine a child process to the task boundary.
      if (entry.transport === 'stdio') throw Object.assign(new Error('MCP process isolation is required.'),
        { code: 'AGENT_PERMISSION_ISOLATION_REQUIRED' });
      return { transport: entry.transport === 'stdio' ? 'stdio' : 'http',
        ...(entry.transport === 'stdio' ? {} : { endpoint: entry.endpoint }), dataType: 'tool_arguments',
        revision: hashText(JSON.stringify(entry)), serverSnapshot: structuredClone(entry) };
    },
    dispatch: ({ server, tool, payload, signal, route }) => mcp.callTool(server, tool, payload,
      { signal, expectedServer: route.serverSnapshot }),
  });
  return Object.freeze({ execute: (context, { server, tool, payload }, options) =>
    gateway.execute(context, { kind: 'mcp', server, tool, payload }, options) });
}
