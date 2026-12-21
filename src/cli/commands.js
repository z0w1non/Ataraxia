const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;
const conversationExportFormats = new Set(['json', 'jsonl', 'training_jsonl', 'text', 'markdown', 'csv']);

function invalid(code, message) { return Object.assign(new TypeError(message), { code }); }

function parseOptions(args, start, { allowSteps = false, allowContinueReporter = false, allowPromptInspection = false,
  clarificationOption } = {}) {
  let projectName;
  let configPath;
  let maxSteps;
  let continueReporter = false;
  let capturePromptInspection = false;
  let clarificationData;
  const words = [];
  const seen = new Set();
  for (let index = start; index < args.length; index += 1) {
    const argument = args[index];
    if (clarificationOption && argument === clarificationOption) {
      if (seen.has(argument)) throw invalid('CLI_OPTION_DUPLICATE', 'Clarification option may be specified once.');
      seen.add(argument);
      const value = args[++index];
      if (!value || value.startsWith('--')) throw invalid('CLI_OPTION_VALUE_REQUIRED', 'Clarification option requires JSON.');
      if (value.length > 65536) throw invalid('CLI_CLARIFICATION_INVALID', 'Clarification JSON exceeds the limit.');
      try { clarificationData = JSON.parse(value); }
      catch { throw invalid('CLI_CLARIFICATION_INVALID', 'Clarification JSON is invalid.'); }
      if (!clarificationData || typeof clarificationData !== 'object' || Array.isArray(clarificationData)) {
        throw invalid('CLI_CLARIFICATION_INVALID', 'Clarification JSON must be an object.');
      }
      continue;
    }
    if (argument === '--continue-reporter') {
      if (!allowContinueReporter) throw invalid('CLI_OPTION_INVALID', '--continue-reporter is available only for run.');
      if (continueReporter) throw invalid('CLI_OPTION_DUPLICATE', '--continue-reporter may be specified once.');
      continueReporter = true;
      continue;
    }
    if (argument === '--capture-prompt-inspection') {
      if (!allowPromptInspection) throw invalid('CLI_OPTION_INVALID', '--capture-prompt-inspection is available only for workflow commands.');
      if (capturePromptInspection) throw invalid('CLI_OPTION_DUPLICATE', '--capture-prompt-inspection may be specified once.');
      capturePromptInspection = true;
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
  return { projectName, configPath, maxSteps, continueReporter, capturePromptInspection, clarificationData, words };
}

function parseCheckpointCommand(commandName, args) {
  const sessionId = args[1];
  if (!sessionIdPattern.test(sessionId ?? '')) throw invalid('CLI_SESSION_ID_INVALID', 'A valid session ID is required.');
  const destructive = commandName === 'checkpoint-restore' || commandName === 'checkpoint-delete';
  const options = { words: [], seen: new Set(), projectName: undefined, configPath: undefined, confirmed: false };
  for (let index = 2; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--confirm' && destructive) {
      if (options.confirmed) throw invalid('CLI_OPTION_DUPLICATE', '--confirm may be specified once.');
      options.confirmed = true;
    } else if (argument === '--project' || argument === '--config') {
      if (options.seen.has(argument)) throw invalid('CLI_OPTION_DUPLICATE', `${argument} may be specified once.`);
      options.seen.add(argument);
      const value = args[++index];
      if (!value || value.startsWith('--')) throw invalid('CLI_OPTION_VALUE_REQUIRED', `${argument} requires a value.`);
      if (argument === '--project') options.projectName = value;
      else options.configPath = value;
    } else if (argument.startsWith('--')) {
      throw invalid('CLI_OPTION_UNKNOWN', `Unknown CLI option: ${argument}`);
    } else options.words.push(argument);
  }
  if (destructive && !options.confirmed) throw invalid('CLI_CONFIRMATION_REQUIRED', `${commandName} requires --confirm.`);
  const needsName = commandName !== 'checkpoints';
  const checkpointName = options.words.join(' ').trim();
  if (needsName && !checkpointName) throw invalid('CLI_CHECKPOINT_NAME_REQUIRED', `${commandName} requires a checkpoint name.`);
  return Object.freeze({ command: commandName, sessionId,
    ...(needsName ? { checkpointName } : {}),
    ...(options.projectName ? { projectName: options.projectName } : {}),
    ...(options.configPath ? { configPath: options.configPath } : {}),
    ...(destructive ? { confirmed: true } : {}) });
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
  if (commandName === 'history') {
    const sessionId = args[1];
    if (!sessionIdPattern.test(sessionId ?? '')) throw invalid('CLI_SESSION_ID_INVALID', 'A valid session ID is required.');
    const options = parseOptions(args, 2);
    if (options.words.length) throw invalid('CLI_ARGUMENT_UNKNOWN', 'history does not accept a request argument.');
    return Object.freeze({ command: 'history', sessionId,
      ...(options.projectName ? { projectName: options.projectName } : {}),
      ...(options.configPath ? { configPath: options.configPath } : {}) });
  }
  if (commandName === 'rollback') {
    const sessionId = args[1];
    if (!sessionIdPattern.test(sessionId ?? '')) throw invalid('CLI_SESSION_ID_INVALID', 'A valid session ID is required.');
    const options = parseOptions(args, 2);
    if (options.words.length) throw invalid('CLI_ARGUMENT_UNKNOWN', 'rollback does not accept a request argument.');
    return Object.freeze({ command: 'rollback', sessionId,
      ...(options.projectName ? { projectName: options.projectName } : {}),
      ...(options.configPath ? { configPath: options.configPath } : {}) });
  }
  if (commandName === 'export') {
    const sessionId = args[1];
    if (!sessionIdPattern.test(sessionId ?? '')) throw invalid('CLI_SESSION_ID_INVALID', 'A valid session ID is required.');
    const format = args[2]?.toLowerCase();
    if (!format) throw invalid('CLI_EXPORT_FORMAT_REQUIRED', 'export requires a format: json, jsonl, training_jsonl, text, markdown, or csv.');
    if (!conversationExportFormats.has(format)) throw invalid('CLI_EXPORT_FORMAT_INVALID', 'Conversation export format is unsupported.');
    const options = parseOptions(args, 3);
    if (options.words.length) throw invalid('CLI_ARGUMENT_UNKNOWN', 'export accepts one session ID and one format.');
    return Object.freeze({ command: 'export', sessionId, format,
      ...(options.projectName ? { projectName: options.projectName } : {}),
      ...(options.configPath ? { configPath: options.configPath } : {}) });
  }
  if (commandName === 'import') {
    const filePath = args[1];
    if (!filePath || filePath.startsWith('--')) throw invalid('CLI_IMPORT_FILE_REQUIRED', 'import requires a JSON, JSONL, or ChatGPT ZIP path.');
    let conversationId = '';
    let projectName;
    let configPath;
    const seen = new Set();
    for (let index = 2; index < args.length; index += 1) {
      const option = args[index];
      if (!['--conversation', '--project', '--config'].includes(option)) {
        throw invalid(option.startsWith('--') ? 'CLI_OPTION_UNKNOWN' : 'CLI_ARGUMENT_UNKNOWN', `Unexpected import argument: ${option}`);
      }
      if (seen.has(option)) throw invalid('CLI_OPTION_DUPLICATE', `${option} may be specified once.`);
      seen.add(option);
      const value = args[++index];
      if (!value || value.startsWith('--')) throw invalid('CLI_OPTION_VALUE_REQUIRED', `${option} requires a value.`);
      if (option === '--conversation') conversationId = value;
      else if (option === '--project') projectName = value;
      else configPath = value;
    }
    return Object.freeze({ command: 'import', filePath, conversationId,
      ...(projectName ? { projectName } : {}), ...(configPath ? { configPath } : {}) });
  }
  if (['checkpoints', 'checkpoint-create', 'checkpoint-restore', 'checkpoint-delete'].includes(commandName)) {
    return parseCheckpointCommand(commandName, args);
  }
  if (!['run', 'resume', 'step'].includes(commandName)) {
    throw invalid('CLI_COMMAND_INVALID', 'Usage: ataraxia new <title> | history <session-id> | rollback <session-id> | export <session-id> <format> | import <file> [--conversation <id>] | checkpoints <session-id> | checkpoint-create <session-id> <name> | checkpoint-restore <session-id> <name> --confirm | checkpoint-delete <session-id> <name> --confirm | run <session-id> <request> | resume <session-id> | step <session-id>');
  }
  const sessionId = args[1];
  if (!sessionIdPattern.test(sessionId ?? '')) throw invalid('CLI_SESSION_ID_INVALID', 'A valid session ID is required.');
  const options = parseOptions(args, 2, { allowSteps: commandName !== 'step', allowContinueReporter: commandName === 'run',
    allowPromptInspection: true, allowWorkflowDebugLog: true,
    clarificationOption: commandName === 'run' ? '--clarification' : commandName === 'resume' ? '--clarification-response' : undefined });
  if (options.continueReporter && options.clarificationData !== undefined) {
    throw invalid('CLI_OPTION_INVALID', 'Clarification cannot be combined with reporter continuation.');
  }
  const request = options.words.join(' ').trim();
  if (commandName === 'run' && !request) throw invalid('CLI_REQUEST_REQUIRED', 'A request is required for run.');
  if (commandName !== 'run' && request) throw invalid('CLI_ARGUMENT_UNKNOWN', `${commandName} does not accept a request argument.`);
  return Object.freeze({ command: commandName, sessionId,
    ...(request ? { request } : {}),
    ...(options.projectName ? { projectName: options.projectName } : {}),
    ...(options.configPath ? { configPath: options.configPath } : {}),
    ...(options.continueReporter ? { continueReporter: true } : {}),
    ...(options.capturePromptInspection ? { capturePromptInspection: true } : {}),
    ...(options.clarificationData === undefined ? {} : commandName === 'run'
      ? { clarification: options.clarificationData } : { clarificationResponse: options.clarificationData }),
    ...(commandName === 'step' ? { maxSteps: 1 } : options.maxSteps !== undefined ? { maxSteps: options.maxSteps } : {}) });
}

export async function runCliCommand({ args, defaultProjectName, sessionApplication, executionStore,
  conversationApplication, conversationExportApplication, snapshotManagementApplication, workflowApplication,
  conversationImportApplication, conversationImportFileReader, sessionRecoveryApplication,
  getCompletionConfig = () => ({}), writeOutput = () => {}, signal } = {}) {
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
  if (command.command === 'history') {
    if (typeof conversationApplication?.getConversation !== 'function') throw new TypeError('CLI history command requires a conversation application.');
    const conversation = await conversationApplication.getConversation(projectName, command.sessionId);
    const output = { project: projectName, session_id: command.sessionId, conversation };
    writeOutput(`${JSON.stringify(output)}\n`);
    return output;
  }
  if (command.command === 'export') {
    if (typeof conversationExportApplication?.exportSession !== 'function') throw new TypeError('CLI export command requires a conversation export application.');
    const content = await conversationExportApplication.exportSession(projectName, command.sessionId, command.format);
    const output = { project: projectName, session_id: command.sessionId, format: command.format, content };
    writeOutput(`${JSON.stringify(output)}\n`);
    return output;
  }
  if (command.command === 'import') {
    if (typeof conversationImportApplication?.getImportChoices !== 'function'
        || typeof conversationImportApplication?.importIntoProject !== 'function'
        || typeof conversationImportFileReader?.readFile !== 'function') {
      throw new TypeError('CLI import command requires conversation import application and file reader ports.');
    }
    const selected = await conversationImportFileReader.readFile(command.filePath);
    const choices = conversationImportApplication.getImportChoices(selected.content, selected.format);
    if (!Array.isArray(choices) || choices.length === 0) throw invalid('CLI_IMPORT_NO_CHOICES', 'The selected file contains no importable conversations.');
    const choice = command.conversationId
      ? choices.find((item) => item.id === command.conversationId)
      : choices.length === 1 ? choices[0] : undefined;
    if (command.conversationId && !choice) throw invalid('CLI_IMPORT_CHOICE_INVALID', 'The requested conversation ID was not found in the selected file.');
    if (!choice) throw invalid('CLI_IMPORT_CHOICE_REQUIRED', `The file contains multiple conversations. Choose one with --conversation <id>. Available IDs: ${choices.map((item) => item.id).join(', ')}`);
    const imported = await conversationImportApplication.importIntoProject(projectName, selected.content, selected.format, choice.id);
    const output = { project: projectName, session_id: imported.session.id, title: imported.session.title,
      status: imported.status, source_format: imported.source_format, message_count: imported.message_count,
      skipped_empty_messages: imported.skipped_empty_messages };
    writeOutput(`${JSON.stringify(output)}\n`);
    return output;
  }
  if (command.command === 'rollback') {
    if (typeof sessionRecoveryApplication?.rollback !== 'function') throw new TypeError('CLI rollback command requires a session recovery application.');
    const recovered = await sessionRecoveryApplication.rollback({ projectName, sessionId: command.sessionId });
    const output = { project: projectName, session_id: command.sessionId, ...recovered };
    writeOutput(`${JSON.stringify(output)}\n`);
    return output;
  }
  if (['checkpoints', 'checkpoint-create', 'checkpoint-restore', 'checkpoint-delete'].includes(command.command)) {
    if (!snapshotManagementApplication) throw new TypeError('CLI checkpoint command requires a snapshot management application.');
    const method = { checkpoints: 'list', 'checkpoint-create': 'create', 'checkpoint-restore': 'restore', 'checkpoint-delete': 'remove' }[command.command];
    if (typeof snapshotManagementApplication[method] !== 'function') throw new TypeError('CLI snapshot management application is incomplete.');
    const value = await snapshotManagementApplication[method]({ projectName, sessionId: command.sessionId,
      ...(command.checkpointName ? { checkpointName: command.checkpointName } : {}) });
    const output = Array.isArray(value)
      ? { project: projectName, session_id: command.sessionId, checkpoints: value }
      : { project: projectName, session_id: command.sessionId, ...value };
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
    ...(signal ? { signal } : {}),
    ...(command.clarification === undefined ? {} : { clarification: command.clarification }),
    ...(command.clarificationResponse === undefined ? {} : { clarificationResponse: command.clarificationResponse }),
    ...(command.continueReporter ? { continueReporter: true } : {}),
    ...(command.capturePromptInspection ? { capturePromptInspection: true } : {}),
    ...(command.maxSteps === undefined ? {} : { maxSteps: command.maxSteps }) });
  const output = { project: projectName, session_id: command.sessionId,
    complete: result.complete === true, steps_completed: result.steps_completed ?? 0,
    ...(result.prompt_inspection ? { prompt_inspection: result.prompt_inspection } : {}),
    ...(result.pause_reason ? { pause_reason: result.pause_reason } : {}),
    ...(result.complete === true ? { response_text: result.response_text } : { next_phase: result.state.phase }),
    ...(result.state?.clarification?.status === 'waiting' ? { clarification: {
      request_id: result.state.clarification.request_id, questions: result.state.clarification.questions,
    } } : {}) };
  writeOutput(`${JSON.stringify(output)}\n`);
  return output;
}
