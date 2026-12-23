import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createNodeWorkflowPreflight } from '../src/platform/node-workflow-preflight-adapter.js';
import { createTaskCommandPermissionObserver } from '../src/application/workflow-preflight-application.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';

// 明示指定された領域の容量だけを観測し、パスや入力本文を出力しない。
export async function runWorkflowPreflightCommand(args, { createPreflight = createNodeWorkflowPreflight, permissionContext } = {}) {
  if (!Array.isArray(args) || !(args.length === 2 || (args.length === 3 && args[2] === '-'))
      || typeof args[0] !== 'string' || !isAbsolute(args[0])
      || typeof args[1] !== 'string' || !/^(0|[1-9]\d*)$/u.test(args[1]) || !Number.isSafeInteger(Number(args[1]))) {
    throw new TypeError('Invalid arguments.');
  }
  if (args.length === 3 && (!permissionContext || typeof permissionContext !== 'object' || Array.isArray(permissionContext)
      || (!Object.hasOwn(permissionContext, 'command_id') && !Object.hasOwn(permissionContext, 'tool_path')))) {
    throw new TypeError('Invalid observation context.');
  }
  const includePermission = args.length === 3 && Object.hasOwn(permissionContext, 'command_id');
  const includeTool = args.length === 3 && Object.hasOwn(permissionContext, 'tool_path');
  const observePermission = includePermission ? createTaskCommandPermissionObserver({
    getSettings: () => permissionContext?.settings, task: permissionContext?.task,
    commandId: permissionContext?.command_id, hashText: hashUtf8Sha256,
  }) : undefined;
  const preflight = createPreflight({ workspacePath: args[0], requiredBytes: Number(args[1]),
    ...(includeTool ? { toolPath: permissionContext.tool_path } : {}),
    ...(observePermission ? { observePermission } : {}) });
  const checked = ['workspace_capacity'];
  const checks = [{ id: checked[0], kind: 'capacity', required: true }];
  if (includePermission) {
    checked.push('command_permission');
    checks.push({ id: 'command_permission', kind: 'permission', required: true });
  }
  if (includeTool) {
    checked.push('tool_file');
    checks.push({ id: 'tool_file', kind: 'tool', required: true });
  }
  const result = await preflight(checks);
  return { report: { ...result, checked }, exitCode: result.status === 'ready' ? 0 : result.status === 'blocked' ? 1 : 2 };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    let permissionContext;
    if (args.length === 3 && args[2] === '-') {
      const chunks = [];
      let size = 0;
      for await (const chunk of process.stdin) {
        size += chunk.length;
        if (size > 65_536) throw new RangeError('Permission input is too large.');
        chunks.push(chunk);
      }
      permissionContext = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
    const { report, exitCode } = await runWorkflowPreflightCommand(args, { permissionContext });
    process.stdout.write(JSON.stringify(report) + '\n');
    process.exitCode = exitCode;
  } catch {
    process.stderr.write('使用法: <絶対パス> <必要バイト数> [ - ]\n');
    process.exitCode = 2;
  }
}
