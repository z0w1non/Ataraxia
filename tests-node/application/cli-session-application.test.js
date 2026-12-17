import test from 'node:test';
import assert from 'node:assert/strict';
import { createCliSessionApplication } from '../../src/application/cli-session-application.js';

function setup(existing = [], projectFailure = null, sessionFailure = null, cleanupFailure = null) {
  const calls = [];
  const projectStore = {
    async listProjectNames() { calls.push(['list']); return [...existing]; },
    async createProject(name) {
      calls.push(['project', name]);
      if (projectFailure) throw projectFailure;
      return { name, path: `/projects/${name}` };
    },
    async removeEmptyProject(name) {
      calls.push(['cleanup', name]);
      if (cleanupFailure) throw cleanupFailure;
    },
  };
  const sessionApplication = {
    async createSession(projectName, title) {
      calls.push(['session', projectName, title]);
      if (sessionFailure) throw sessionFailure;
      return { id: 'session-cli-1', title };
    },
  };
  return { application: createCliSessionApplication({ projectStore, sessionApplication }), calls };
}

test('Node CLI session creation initializes a missing project then creates a named session', async () => {
  const { application, calls } = setup();
  assert.deepEqual(await application.createSession({ projectName: 'Research', title: 'CLI task' }), {
    projectName: 'Research', session: { id: 'session-cli-1', title: 'CLI task' },
  });
  assert.deepEqual(calls, [['list'], ['project', 'Research'], ['session', 'Research', 'CLI task']]);
});

test('CLI session creation cleans up only a newly created empty project on failure', async () => {
  const failure = new Error('session creation failed');
  const created = setup([], null, failure);
  await assert.rejects(created.application.createSession({ projectName: 'Research', title: 'CLI task' }), failure);
  assert.deepEqual(created.calls, [['list'], ['project', 'Research'], ['session', 'Research', 'CLI task'], ['cleanup', 'Research']]);
  const existing = setup(['Research'], null, failure);
  await assert.rejects(existing.application.createSession({ projectName: 'research', title: 'CLI task' }), failure);
  assert.deepEqual(existing.calls, [['list'], ['session', 'Research', 'CLI task']]);
});

test('CLI session creation reports both the original failure and a failed cleanup', async () => {
  const failure = new Error('session creation failed');
  const cleanup = new Error('directory not empty');
  const { application } = setup([], null, failure, cleanup);
  await assert.rejects(application.createSession({ projectName: 'Research', title: 'CLI task' }), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.code, 'CLI_PROJECT_CLEANUP_FAILED');
    assert.deepEqual(error.errors, [failure, cleanup]);
    return true;
  });
});

test('Node CLI session creation reuses a case-insensitive existing project', async () => {
  const { application, calls } = setup(['Research']);
  await application.createSession({ projectName: 'research', title: 'CLI task' });
  assert.deepEqual(calls, [['list'], ['session', 'Research', 'CLI task']]);
});

test('Node CLI session creation rejects blank input before project or session side effects', async () => {
  const { application, calls } = setup();
  await assert.rejects(application.createSession({ projectName: 'Research', title: '  ' }), {
    code: 'CLI_SESSION_TITLE_INVALID',
  });
  assert.deepEqual(calls, []);
});

test('Node CLI session creation does not create a session when project initialization fails', async () => {
  const failure = Object.assign(new Error('project creation failed'), { code: 'PROJECT_CREATE_FAILED' });
  const { application, calls } = setup([], failure);
  await assert.rejects(application.createSession({ projectName: 'Research', title: 'CLI task' }), failure);
  assert.deepEqual(calls, [['list'], ['project', 'Research']]);
});
