export async function inspectKoboldCppProcessLifecycle(reportGuiSmokeStage = () => {}) {
  const processStatus = document.querySelector('#koboldcpp-process-status');
  const processIndicator = document.querySelector('#koboldcpp-connection-indicator');
  const processStart = document.querySelector('#koboldcpp-start');
  const processStop = document.querySelector('#koboldcpp-stop');
  processStart.click();
  const processStartDeadline = Date.now() + 3000;
  while (Date.now() < processStartDeadline && processIndicator.dataset.state !== 'connected') await new Promise((resolve) => setTimeout(resolve, 25));
  const processStartedVisible = processStatus.textContent.includes('PID 4242') && processIndicator.dataset.state === 'connected' && !processStop.disabled;
  reportGuiSmokeStage('KoboldCpp合成起動');
  processStop.click();
  const processStopDeadline = Date.now() + 3000;
  while (Date.now() < processStopDeadline && processIndicator.dataset.state !== 'disconnected') await new Promise((resolve) => setTimeout(resolve, 25));
  const processStoppedVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled;
  reportGuiSmokeStage('KoboldCpp合成停止');
  processStart.click();
  const processStartupDeadline = Date.now() + 3000;
  while (Date.now() < processStartupDeadline
      && (processIndicator.dataset.state !== 'starting' || processStop.disabled)) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processStartupStopEnabled = processIndicator.dataset.state === 'starting'
    && processStart.disabled && !processStop.disabled;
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
  processStart.click();
  const failureDeadline = Date.now() + 3000;
  while (Date.now() < failureDeadline && !processStatus.textContent.includes('終了コード: 17')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const memoryFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && processStatus.textContent.includes('終了コード: 17')
    && processStatus.textContent.includes('メモリが不足');
  processStart.click();
  const dependencyDeadline = Date.now() + 3000;
  while (Date.now() < dependencyDeadline && !processStatus.textContent.includes('終了コード: 3221225781')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processDependencyFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && processStatus.textContent.includes('必要なDLLが見つかりません')
    && processStatus.textContent.includes('終了コード: 3221225781');
  processStart.click();
  const timeoutDeadline = Date.now() + 3000;
  while (Date.now() < timeoutDeadline && !processStatus.textContent.includes('待機時間を超えました')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const processTimeoutFailureVisible = processIndicator.dataset.state === 'disconnected'
    && !processStart.disabled && processStop.disabled && processStatus.textContent.includes('待機時間を超えました');
  const crashFailuresVisible = [];
  for (const [message, code] of [['メモリアクセス違反', 3221225477], ['不正なCPU命令', 3221225501]]) {
    processStart.click();
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && !processStatus.textContent.includes('終了コード: ' + code)) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    crashFailuresVisible.push(processIndicator.dataset.state === 'disconnected' && !processStart.disabled
      && processStop.disabled && processStatus.textContent.includes(message)
      && processStatus.textContent.includes('終了コード: ' + code));
  }
  processStart.click();
  const signalDeadline = Date.now() + 3000;
  while (Date.now() < signalDeadline && !processStatus.textContent.includes('SIGSEGV')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const signalFailureVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled
    && processStop.disabled && processStatus.textContent.includes('SIGSEGV')
    && processStatus.textContent.includes('標準出力と標準エラー出力あり');
  processStart.click();
  const unknownDeadline = Date.now() + 3000;
  while (Date.now() < unknownDeadline && !processStatus.textContent.includes('0xC1234567')) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const unknownFailureVisible = processIndicator.dataset.state === 'disconnected' && !processStart.disabled
    && processStop.disabled && processStatus.textContent.includes('0xC1234567')
    && processStatus.textContent.includes('原因を特定できませんでした')
    && processStatus.textContent.includes('モデル読み込み');
  const processStartupFailureVisible = memoryFailureVisible && processDependencyFailureVisible && processTimeoutFailureVisible
    && crashFailuresVisible.every(Boolean) && signalFailureVisible && unknownFailureVisible;
  return { processStartedVisible, processStoppedVisible, processStartupStopEnabled, processStartupStoppedVisible, processUnexpectedExitVisible, processStartupFailureVisible };
}
