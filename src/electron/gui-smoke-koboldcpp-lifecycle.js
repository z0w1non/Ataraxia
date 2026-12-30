import { resolveUiTranslationKeys } from './ui-localization.js';

export function createKoboldSmokeMessages(locale, translations) {
  const keys = {
    code: '終了コード', memory: 'モデルの読み込みに必要なメモリが不足しています。',
    dependency: 'KoboldCppの起動に必要なDLLが見つかりません。',
    timeout: 'KoboldCppが準備完了を通知するまでの待機時間を超えました。',
    access: 'KoboldCppがメモリアクセス違反で終了しました。', instruction: 'KoboldCppが不正なCPU命令で終了しました。',
    output: '標準出力と標準エラー出力あり', unknown: '起動失敗の原因を特定できませんでした。実行ファイル、モデル、起動設定を確認してください。',
    stage: 'モデル読み込み段階',
  };
  const values = locale === 'ja' ? Object.values(keys) : resolveUiTranslationKeys(translations, Object.values(keys));
  return Object.fromEntries(Object.keys(keys).map((key, index) => [key, values[index]]));
}

export async function inspectKoboldCppProcessLifecycle(reportGuiSmokeStage = () => {}, waitForDom, messages) {
  const waitUntil = (predicate, deadline) => {
    const timeoutMs = deadline - Date.now();
    return timeoutMs > 0 ? waitForDom(predicate, { timeoutMs }) : Promise.resolve(Boolean(predicate()));
  };
  const settings = await window.ataraxia.models.getSettings();
  const originalId = settings.active_connection_profile_id;
  const kobold = settings.connection_profiles.find(profile => profile.protocol === 'koboldcpp');
  const selector = document.querySelector('#model-profile-select');
  const save = document.querySelector('#model-settings-save-connection');
  const panel = document.querySelector('[data-local-runtime-backend="koboldcpp"]');
  const runtimeSelector = document.querySelector('#local-runtime-backend');
  if (!kobold || !selector || !save || !panel || !runtimeSelector) throw new Error('KoboldCpp connection profile is unavailable.');
  const originalRuntime = runtimeSelector.value;
  const switchProfile = async id => {
    selector.value = id;
    selector.dispatchEvent(new Event('change', { bubbles: true }));
    if (!await waitUntil(() => !save.disabled, Date.now() + 5000)) throw new Error('Connection profile use is unavailable.');
    save.click();
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const active = (await window.ataraxia.models.getSettings()).active_connection_profile_id;
      if (active === id && await waitUntil(() => save.disabled, deadline)) return;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error('Connection profile switch did not complete: ' + JSON.stringify({ requested: id, selected: selector.value, disabled: save.disabled }));
  };
  try {
    if (!settings.model_file) {
      const models = await window.ataraxia.models.listKoboldCppModelFiles('main');
      const model = models.find(item => item.name === 'synthetic-model.gguf');
      if (!model) throw new Error('Synthetic generation model is unavailable.');
      await window.ataraxia.models.selectInstalledKoboldCppModelFile('main', model.path);
    }
    if (kobold.local_backend === 'unconfigured') {
      await window.ataraxia.initialSetup.select('koboldcpp', kobold.id);
      if (originalId !== kobold.id) {
        const configured = await window.ataraxia.models.getSettings();
        await window.ataraxia.models.updateSettings({ ...configured, active_connection_profile_id: originalId });
      }
    }
    if (originalId !== kobold.id || kobold.local_backend === 'unconfigured') await switchProfile(kobold.id);
    runtimeSelector.value = 'koboldcpp';
    runtimeSelector.dispatchEvent(new Event('change', { bubbles: true }));
    if (panel.hidden) throw new Error('KoboldCpp runtime panel is unavailable.');
  const notification = document.querySelector('#project-status');
  const processStatus = document.querySelector('#koboldcpp-process-status');
  const processIndicator = document.querySelector('#koboldcpp-connection-indicator');
  const toggle = document.querySelector('#koboldcpp-toggle');
  if (!toggle || !processStatus || !processIndicator) throw new Error('KoboldCpp process controls are unavailable.');
  const action = (icon) => ({ get disabled() { return toggle.disabled || toggle.dataset.icon !== icon; },
    click() { if (this.disabled) throw new Error('KoboldCpp action is unavailable: ' + JSON.stringify({
      expected: icon, actual: toggle.dataset.icon, disabled: toggle.disabled, state: processIndicator.dataset.state, status: processStatus.textContent })); toggle.click(); } });
  const processStart = action('kobold-start');
  const processStop = action('kobold-stop');
  await waitUntil(() => !processStart.disabled || !processStop.disabled, Date.now() + 5000);
  // 初期状態が接続済みの場合は合成プロセスを停止してから検査する。
  if (!processStop.disabled) {
    processStop.click();
    const deadline = Date.now() + 3000;
    await waitUntil(() => processIndicator.dataset.state === 'disconnected' && !processStart.disabled, deadline);
  }
  processStart.click();
  const processStartDeadline = Date.now() + 3000;
  if (!await waitUntil(() => processIndicator.dataset.state === 'connected', processStartDeadline)) {
    const current = await window.ataraxia.models.getSettings();
    const profile = current.connection_profiles.find(item => item.id === current.active_connection_profile_id);
    throw new Error('Synthetic KoboldCpp startup failed: ' + JSON.stringify({ backend: profile?.local_backend,
      runtime: runtimeSelector.value, status: processStatus.textContent, notice: notification.textContent }));
  }
  const processStartedVisible = processStatus.textContent.includes('PID 4242') && processIndicator.dataset.state === 'connected' && !processStop.disabled;
  const snapshot = () => ({ text: processStatus.textContent, state: processIndicator.dataset.state,
    icon: toggle.dataset.icon, disabled: toggle.disabled });
  const diagnostics = { started: snapshot() };
  reportGuiSmokeStage('KoboldCpp合成起動');
  processStop.click();
  const processStopDeadline = Date.now() + 3000;
  await waitUntil(() => processIndicator.dataset.state === 'disconnected', processStopDeadline);
  const processStoppedVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled;
  diagnostics.stopped = snapshot();
  reportGuiSmokeStage('KoboldCpp合成停止');
  processStart.click();
  const processStartupDeadline = Date.now() + 3000;
  await waitUntil(() => processIndicator.dataset.state === 'starting' && !processStop.disabled, processStartupDeadline);
  const processStartupStopEnabled = processIndicator.dataset.state === 'starting'
    && processStart.disabled && !processStop.disabled;
  diagnostics.starting = snapshot();
  processStop.click();
  const processStartupStopDeadline = Date.now() + 3000;
  await waitUntil(() => processIndicator.dataset.state === 'disconnected' && !processStart.disabled && processStop.disabled,
    processStartupStopDeadline);
  const processStartupStoppedVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled;
  reportGuiSmokeStage('KoboldCpp起動中の取消');
  processStart.click();
  const unexpectedExitDeadline = Date.now() + 3000;
  let sawConnectedBeforeExit = false;
  await waitUntil(() => {
    if (processIndicator.dataset.state === 'connected') sawConnectedBeforeExit = true;
    return sawConnectedBeforeExit && processIndicator.dataset.state === 'disconnected';
  }, unexpectedExitDeadline);
  const processUnexpectedExitVisible = sawConnectedBeforeExit && processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled;
  diagnostics.unexpectedExit = snapshot();
  processStart.click();
  const failureDeadline = Date.now() + 3000;
  await waitUntil(() => notification.textContent.includes(messages.code + ': 17'), failureDeadline);
  const memoryFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && notification.textContent.includes(messages.code + ': 17')
    && notification.textContent.includes(messages.memory);
  processStart.click();
  const dependencyDeadline = Date.now() + 3000;
  await waitUntil(() => notification.textContent.includes(messages.code + ': 3221225781'), dependencyDeadline);
  const processDependencyFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && notification.textContent.includes(messages.dependency)
    && notification.textContent.includes(messages.code + ': 3221225781');
  processStart.click();
  const timeoutDeadline = Date.now() + 3000;
  await waitUntil(() => notification.textContent.includes(messages.timeout), timeoutDeadline);
  const processTimeoutFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && notification.textContent.includes(messages.timeout);
  const crashFailuresVisible = [];
  for (const [message, code] of [[messages.access, 3221225477], [messages.instruction, 3221225501]]) {
    processStart.click();
    const deadline = Date.now() + 3000;
    await waitUntil(() => notification.textContent.includes(messages.code + ': ' + code), deadline);
    crashFailuresVisible.push(processIndicator.dataset.state === 'disconnected' && !processStart.disabled
      && processStop.disabled && notification.textContent.includes(message)
      && notification.textContent.includes(messages.code + ': ' + code));
  }
  processStart.click();
  const signalDeadline = Date.now() + 3000;
  await waitUntil(() => notification.textContent.includes('SIGSEGV'), signalDeadline);
  const signalFailureVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled
    && processStop.disabled && notification.textContent.includes('SIGSEGV')
    && notification.textContent.includes(messages.output);
  processStart.click();
  const unknownDeadline = Date.now() + 3000;
  await waitUntil(() => notification.textContent.includes('0xC1234567'), unknownDeadline);
  const unknownFailureVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled
    && processStop.disabled && notification.textContent.includes('0xC1234567')
    && notification.textContent.includes(messages.unknown)
    && notification.textContent.includes(messages.stage);
  const processStartupFailureVisible = memoryFailureVisible && processDependencyFailureVisible && processTimeoutFailureVisible
    && crashFailuresVisible.every(Boolean) && signalFailureVisible && unknownFailureVisible;
  diagnostics.final = snapshot();
  if (!processStartedVisible || !processUnexpectedExitVisible || !processStartupFailureVisible)
    console.error('KoboldCpp lifecycle diagnostic: ' + JSON.stringify(diagnostics));
  return { processStartedVisible, processStoppedVisible, processStartupStopEnabled, processStartupStoppedVisible, processUnexpectedExitVisible, processStartupFailureVisible };
  } finally {
    try {
      const original = settings.connection_profiles.find(profile => profile.id === originalId);
      if (original?.local_backend === 'unconfigured' && originalId !== kobold.id) {
        // 後続の合成会話は生成接続を必要とする。
        await window.ataraxia.models.updateProfile({ id: originalId, local_backend: original.protocol === 'koboldcpp' ? 'koboldcpp' : 'llama-cpp' });
      }
      if (originalId !== kobold.id) await switchProfile(originalId);
      if (kobold.local_backend === 'unconfigured' && originalId !== kobold.id) await window.ataraxia.models.updateProfile({ id: kobold.id, local_backend: 'unconfigured' });
    }
    finally { runtimeSelector.value = originalRuntime; runtimeSelector.dispatchEvent(new Event('change', { bubbles: true })); }
  }
}

export async function inspectMissingModelSelection(waitForDom) {
  const transcriptionList = document.querySelector('#koboldcpp-transcription-model-list');
  const embeddingList = document.querySelector('#koboldcpp-embedding-model-list');
  await waitForDom(() => [transcriptionList, embeddingList].every(list => !list.disabled && list.options.length >= 2),
    { timeoutMs: 5000, events: ['input', 'change'] });
  const clearMissingModel = async (list, field, missing, statusId) => {
    const status = document.getElementById(statusId);
    const none = [...list.options].find(option => !option.disabled && option.value === '');
    const before = await window.ataraxia.models.getSettings();
    if (!none || list.disabled || before[field] !== missing || !status.textContent.includes(missing)
        || list.selectedIndex === none.index) throw new Error('Cannot select none for ' + field);
    list.selectedIndex = none.index;
    list.dispatchEvent(new Event('change', { bubbles: true }));
    await waitForDom(() => !list.disabled, { timeoutMs: 5000, events: ['input', 'change'] });
    const after = await window.ataraxia.models.getSettings();
    if (list.disabled || list.value !== '' || list.selectedIndex < 0 || status.textContent.includes(missing)
        || after[field] !== '' || ['model_file', 'transcription_model_file', 'embedding_model_file']
          .some(key => key !== field && before[key] !== after[key])) throw new Error('Failed to clear ' + field);
  };
  await clearMissingModel(transcriptionList, 'transcription_model_file', 'missing-whisper.bin', 'koboldcpp-transcription-model-current');
  await clearMissingModel(embeddingList, 'embedding_model_file', 'missing-embedding.gguf', 'koboldcpp-embedding-model-current');
}
