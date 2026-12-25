// メニューの表示と実行で対象を共有し、古い画面からの実行を防ぐ。
export function createMenuOperation({ id, label, icon, target, available = true, shortcut = null,
  confirmation = 'none', attributes = {}, run, ...presentation }) {
  if (typeof id !== 'string' || !id || typeof label !== 'string' || !label || !target
      || typeof target !== 'object' || !['none', 'dialog'].includes(confirmation)) {
    throw new TypeError('メニュー操作の定義が不正です。');
  }
  return { ...presentation, id, label, icon, target: Object.freeze({ ...target }), available, shortcut,
    confirmation, attributes, run };
}

export function isMenuOperationAvailable(operation, isCurrent) {
  return Boolean(operation && typeof isCurrent === 'function' && isCurrent(operation.target)
    && (typeof operation.available === 'function' ? operation.available() : operation.available) && !operation.disabled);
}

export function executeMenuOperation(operation, { isCurrent, ...args }) {
  if (!isMenuOperationAvailable(operation, isCurrent) || typeof operation.run !== 'function') return false;
  return operation.run(args.button, args.trigger);
}

// 選択要素や入力欄の矢印キーはネイティブ操作に任せる。
export function resolveMenuNavigation(key, index, count) {
  if (!Number.isInteger(count) || count < 1) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return (index + 1 + count) % count;
  if (key === 'ArrowUp') return index < 0 ? count - 1 : (index - 1 + count) % count;
  return null;
}
