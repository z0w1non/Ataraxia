const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;

function invalid(code, message) { return Object.assign(new TypeError(message), { code }); }

function parseOptions(args, start, { allowSteps = false, allowContinueReporter = false } = {}) {
  let projectName;
  let configPath;
  let maxSteps;
  let continueReporter = false;
  const words = [];
  const seen = new Set();
  for (let index = start; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--continue-reporter') {
      if (!allowContinueReporter) throw invalid('CLI_OPTION_INVALID', '--continue-reporter is available only for run.');
      if (continueReporter) throw invalid('CLI_OPTION_DUPLICATE', '--continue-reporter may be specified once.');
      continueReporter = true;
      continue;
    }
    if (['--project', '--config', ...(allowSteps ? ['--steps'] : [])].includes(argument)) {
      if (seen.has(argument)) throw invalid('CLI_OPTION_DUPLICATE', `${argument} may be specified once.`);
      seen.add(argument);
      const value = args[++index];
      if (!value || value.startsWith('--')) throw invalid('CLI_OPTION_VALUE_REQUIRED', `${argument} requires a value.`);
      if (argument === '--project') projectName = value;
      else if (argument === '--config') configPath = value;
      else {
        if (!/^[1-9]\d{0,3}$/u.test(value)) throw invalid('CLI_STEPS_INVALID', '--steps must be an integer from 1 to 9999.');
        maxSteps = Number(value);
      }
      continue;
    }
    if (argument.startsWith('--')) throw invalid('CLI_OPTION_UNKNOWN', `Unknown CLI option: ${argument}`);
    words.push(argument);
  }
  return { projectName, configPath, maxSteps, continueReporter, words };
}

export function parseCliCommand(args) {
  if (!Array.isArray(args) || args.some((argument) => typeof argument !== 'string')) {
    throw new TypeError('CLI arguments must be strings.');
  }
  const commandName = args[0];
  if (commandName === 'new') {
    const options = parseOptions(args, 1);
    const title = options.words.join(' ').trim();
    if (!title) throw invalid('CLI_SESSION_TITLE_INVALID', 'A session title is required.');
    return Object.freeze({ command: 'new', title,
      ...(options.projectName ? { projectName: options.projectName } : {}),
      ...(options.configPath ? { configPath: options.configPath } : {}) });
  }
  if (!['run', 'resume', 'step'].includes(commandName)) {
    throw invalid('CLI_COMMAND_INVALID', 'Usage: ataraxia new <title> | run <session-id> <request> | resume <session-id> | step <session-id>');
  }
  const sessionId = args[1];
  if (!sessionIdPattern.test(sessionId ?? '')) throw invalid('CLI_SESSION_ID_INVALID', 'A valid session ID is required.');
  const options = parseOptions(args, 2, { allowSteps: commandName !== 'step', allowContinueReporter: commandName === 'run' });
  const request = options.words.join(' ').trim();
  if (commandName === 'run' && !request) throw invalid('CLI_REQUEST_REQUIRED', 'A request is required for run.');
  if (commandName !== 'run' && request) throw invalid('CLI_ARGUMENT_UNKNOWN', `${commandName} does not accept a request argument.`);
  return Object.freeze({ command: commandName, sessionId,
    ...(request ? { request } : {}),
    ...(options.projectName ? { projectName: options.projectName } : {}),
    ...(options.configPath ? { configPath: options.configPath } : {}),
    ...(options.continueReporter ? { continueReporter: true } : {}),
    ...(commandName === 'step' ? { maxSteps: 1 } : options.maxSteps !== undefined ? { maxSteps: options.maxSteps } : {}) });
}

export async function runCliCommand({ args, defaultProjectName, sessionApplication, executionStore,
  workflowApplication, getCompletionConfig = () => ({}), writeOutput = () => {} } = {}) {
  if (typeof writeOutput !== 'function') throw new TypeError('CLI command requires an output port.');
  const command = parseCliCommand(args);
  const projectName = command.projectName ?? defaultProjectName;
  if (typeof projectName !== 'string' || !projectName.trim()) {
    throw invalid('CLI_PROJECT_REQUIRED', 'Set project_name in the application config or pass --project.');
  }
  if (command.command === 'new') {
    if (typeof sessionApplication?.createSession !== 'function') throw new TypeError('CLI new command requires a session application.');
    const result = await sessionApplication.createSession({ projectName, title: command.title });
    const output = { project: result.projectName, session_id: result.session.id, title: result.session.title };
    writeOutput(`${JSON.stringify(output)}\n`);
    return output;
  }
  if (typeof executionStore?.getExecutionData !== 'function' || typeof workflowApplication !== 'function'
      || typeof getCompletionConfig !== 'function') {
    throw new TypeError('CLI workflow command requires execution store and workflow application ports.');
  }
  const current = await executionStore.getExecutionData(projectName, command.sessionId);
  const request = command.request ?? current.task?.goal;
  if (typeof request !== 'string' || !request.trim()) throw invalid('CLI_REQUEST_REQUIRED', 'The Session has no saved request to resume.');
  const resume = command.command === 'resume'
    || command.command === 'step' && current.state.history.some((entry) => entry.status === 'complete');
  const result = await workflowApplication({ projectName, sessionId: command.sessionId, request,
    config: getCompletionConfig(), ...(resume ? { resume: true } : {}),
    ...(command.continueReporter ? { continueReporter: true } : {}),
    ...(command.maxSteps === undefined ? {} : { maxSteps: command.maxSteps }) });
  const output = { project: projectName, session_id: command.sessionId,
    complete: result.complete === true, steps_completed: result.steps_completed ?? 0,
    ...(result.complete === true ? { response_text: result.response_text } : { next_phase: result.state.phase }) };
  writeOutput(`${JSON.stringify(output)}\n`);
  return output;
}
