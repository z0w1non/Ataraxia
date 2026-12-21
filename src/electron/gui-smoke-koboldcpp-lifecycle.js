export async function inspectKoboldCppProcessLifecycle(reportGuiSmokeStage = () => {}) {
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
  // 初期状態が接続済みの場合は合成プロセスを停止してから検査する。
  if (!processStop.disabled) {
    processStop.click();
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && (processIndicator.dataset.state !== 'disconnected' || processStart.disabled)) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  processStart.click();
  const processStartDeadline = Date.now() + 3000;
  while (Date.now() < processStartDeadline && processIndicator.dataset.state !== 'connected') await new Promise((resolve) => setTimeout(resolve, 25));
  const processStartedVisible = processStatus.textContent.includes('PID 4242') && processIndicator.dataset.state === 'connected' && !processStop.disabled;
  const snapshot = () => ({ text: processStatus.textContent, state: processIndicator.dataset.state,
    icon: toggle.dataset.icon, disabled: toggle.disabled });
  const diagnostics = { started: snapshot() };
  reportGuiSmokeStage('KoboldCpp合成起動');
  processStop.click();
  const processStopDeadline = Date.now() + 3000;
  while (Date.now() < processStopDeadline && processIndicator.dataset.state !== 'disconnected') await new Promise((resolve) => setTimeout(resolve, 25));
  const processStoppedVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled;
  diagnostics.stopped = snapshot();
  reportGuiSmokeStage('KoboldCpp合成停止');
  processStart.click();
  const processStartupDeadline = Date.now() + 3000;
  while (Date.now() < processStartupDeadline
      && (processIndicator.dataset.state !== 'starting' || processStop.disabled)) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processStartupStopEnabled = processIndicator.dataset.state === 'starting'
    && processStart.disabled && !processStop.disabled;
  diagnostics.starting = snapshot();
  processStop.click();
  const processStartupStopDeadline = Date.now() + 3000;
  while (Date.now() < processStartupStopDeadline
      && (processIndicator.dataset.state !== 'disconnected' || processStart.disabled || !processStop.disabled)) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processStartupStoppedVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled;
  reportGuiSmokeStage('KoboldCpp起動中の取消');
  processStart.click();
  const unexpectedExitDeadline = Date.now() + 3000;
  let sawConnectedBeforeExit = false;
  while (Date.now() < unexpectedExitDeadline) {
    if (processIndicator.dataset.state === 'connected') sawConnectedBeforeExit = true;
    if (sawConnectedBeforeExit && processIndicator.dataset.state === 'disconnected') break;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processUnexpectedExitVisible = sawConnectedBeforeExit && processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled;
  diagnostics.unexpectedExit = snapshot();
  processStart.click();
  const failureDeadline = Date.now() + 3000;
  while (Date.now() < failureDeadline && !notification.textContent.includes('終了コード: 17')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const memoryFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && notification.textContent.includes('終了コード: 17')
    && notification.textContent.includes('メモリが不足');
  processStart.click();
  const dependencyDeadline = Date.now() + 3000;
  while (Date.now() < dependencyDeadline && !notification.textContent.includes('終了コード: 3221225781')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processDependencyFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && notification.textContent.includes('必要なDLLが見つかりません')
    && notification.textContent.includes('終了コード: 3221225781');
  processStart.click();
  const timeoutDeadline = Date.now() + 3000;
  while (Date.now() < timeoutDeadline && !notification.textContent.includes('待機時間を超えました')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processTimeoutFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && notification.textContent.includes('待機時間を超えました');
  const crashFailuresVisible = [];
  for (const [message, code] of [['メモリアクセス違反', 3221225477], ['不正なCPU命令', 3221225501]]) {
    processStart.click();
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && !notification.textContent.includes('終了コード: ' + code)) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    crashFailuresVisible.push(processIndicator.dataset.state === 'disconnected' && !processStart.disabled
      && processStop.disabled && notification.textContent.includes(message)
      && notification.textContent.includes('終了コード: ' + code));
  }
  processStart.click();
  const signalDeadline = Date.now() + 3000;
  while (Date.now() < signalDeadline && !notification.textContent.includes('SIGSEGV')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const signalFailureVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled
    && processStop.disabled && notification.textContent.includes('SIGSEGV')
    && notification.textContent.includes('標準出力と標準エラー出力あり');
  processStart.click();
  const unknownDeadline = Date.now() + 3000;
  while (Date.now() < unknownDeadline && !notification.textContent.includes('0xC1234567')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const unknownFailureVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled
    && processStop.disabled && notification.textContent.includes('0xC1234567')
    && notification.textContent.includes('原因を特定できませんでした')
    && notification.textContent.includes('モデル読み込み');
  const processStartupFailureVisible = memoryFailureVisible && processDependencyFailureVisible && processTimeoutFailureVisible
    && crashFailuresVisible.every(Boolean) && signalFailureVisible && unknownFailureVisible;
  diagnostics.final = snapshot();
  if (!processStartedVisible || !processUnexpectedExitVisible || !processStartupFailureVisible)
    console.error('KoboldCpp lifecycle diagnostic: ' + JSON.stringify(diagnostics));
  return { processStartedVisible, processStoppedVisible, processStartupStopEnabled, processStartupStoppedVisible, processUnexpectedExitVisible, processStartupFailureVisible };
}

export async function inspectMissingModelSelection() {
  const transcriptionList = document.querySelector('#koboldcpp-transcription-model-list');
  const embeddingList = document.querySelector('#koboldcpp-embedding-model-list');
  const until = Date.now() + 5000;
  while ([transcriptionList, embeddingList].some(list => list.disabled || list.options.length < 2)
      && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 25));
  const clearMissingModel = async (list, field, missing, statusId) => {
    const status = document.getElementById(statusId);
    const none = [...list.options].find(option => !option.disabled && option.value === '');
    const before = await window.ataraxia.models.getSettings();
    if (!none || list.disabled || before[field] !== missing || !status.textContent.includes(missing)
        || list.selectedIndex === none.index) throw new Error('Cannot select none for ' + field);
    list.selectedIndex = none.index;
    list.dispatchEvent(new Event('change', { bubbles: true }));
    const deadline = Date.now() + 5000;
    while (list.disabled && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    const after = await window.ataraxia.models.getSettings();
    if (list.disabled || list.value !== '' || list.selectedIndex < 0 || status.textContent.includes(missing)
        || after[field] !== '' || ['model_file', 'transcription_model_file', 'embedding_model_file']
          .some(key => key !== field && before[key] !== after[key])) throw new Error('Failed to clear ' + field);
  };
  await clearMissingModel(transcriptionList, 'transcription_model_file', 'missing-whisper.bin', 'koboldcpp-transcription-model-current');
  await clearMissingModel(embeddingList, 'embedding_model_file', 'missing-embedding.gguf', 'koboldcpp-embedding-model-current');
}
