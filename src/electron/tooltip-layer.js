import { resolveTooltipPlacement } from './tooltip-placement.js';

export function formatShortcutTooltip(content, shortcuts = '') {
  if (!content) return '';
  const keys = shortcuts.trim().split(/\s+/u).filter(Boolean).map(key => key.replaceAll('Control+', 'Ctrl+'));
  const missing = keys.filter(key => !content.includes(key));
  return missing.length ? content + '（' + missing.join(' / ') + '）' : content;
}

export function createTooltipOwnership() {
  let current;
  return Object.freeze({
    claim(owner, dismiss) {
      if (current?.owner !== owner) {
        const previous = current;
        current = undefined;
        previous?.dismiss();
      }
      current = { owner, dismiss };
    },
    release(owner) { if (current?.owner === owner) current = undefined; },
  });
}

export function initializeTooltipLayer(document, window, ownership = createTooltipOwnership()) {
  const owner = {};
  const layer = document.querySelector('#tooltip-layer');
  if (!layer) throw new TypeError('The global tooltip layer is missing.');

  const sharedTooltip = document.createElement('div');
  sharedTooltip.id = 'shared-tooltip';
  sharedTooltip.className = 'help-tooltip';
  sharedTooltip.setAttribute('role', 'tooltip');
  sharedTooltip.setAttribute('popover', 'manual');
  sharedTooltip.hidden = true;
  const sharedTooltipContent = document.createElement('span');
  sharedTooltipContent.className = 'help-tooltip-content';
  sharedTooltip.append?.(sharedTooltipContent);
  layer.append(sharedTooltip);

  let activeTarget;
  let activeTooltip;
  let activePointerPoint;
  let pointerTarget;
  let focusedTarget;
  let pointerActivatedTarget;
  let dismissedTarget;
  let tooltipHost = layer;
  let displayGeneration = 0;
  const describedBy = new WeakMap();
  const initialDialogFocus = new WeakSet();
  const dialogAutofocusTargets = new WeakMap();

  function migrateNativeTitle(target) {
    const nativeTitle = target.getAttribute?.('title');
    if (!nativeTitle) return target.getAttribute?.('data-tooltip') ?? '';
    target.setAttribute('data-tooltip', nativeTitle);
    target.removeAttribute('title');
    return nativeTitle;
  }

  function tooltipContent(target) {
    const shortcuts = target.getAttribute?.('aria-keyshortcuts') ?? '';
    const content = migrateNativeTitle(target) || (shortcuts ? target.getAttribute?.('aria-label') || target.textContent?.trim() || '操作' : '');
    return formatShortcutTooltip(content, shortcuts);
  }

  for (const target of document.querySelectorAll('[title]')) migrateNativeTitle(target);

  function position(target, tooltip) {
    if (!target || !tooltip) return;
    const row = target.closest?.('.project-row, .session-row');
    const exclusion = row?.getBoundingClientRect ? row : target;
    const targetBounds = exclusion.getBoundingClientRect();
    const tooltipBounds = tooltip.getBoundingClientRect();
    const placement = resolveTooltipPlacement(targetBounds, tooltipBounds, { width: window.innerWidth, height: window.innerHeight });
    tooltip.style.visibility = placement ? 'visible' : 'hidden';
    if (!placement) return;
    tooltip.style.left = `${placement.left}px`;
    tooltip.style.top = `${placement.top}px`;
  }

  function positionAtPoint(x, y, tooltip) {
    position(activeTarget, tooltip);
  }

  function hide(target) {
    if (target && target !== activeTarget) return;
    displayGeneration += 1;
    if (activeTooltip) {
      if (activeTooltip.matches?.(':popover-open')) activeTooltip.hidePopover();
      activeTooltip.hidden = true;
      activeTooltip.style.display = 'none';
    }
    if (tooltipHost !== layer) {
      layer.append(sharedTooltip);
      tooltipHost = layer;
    }
    if (activeTarget && activeTooltip === sharedTooltip) {
      const previous = describedBy.get(activeTarget);
      if (previous) activeTarget.setAttribute('aria-describedby', previous);
      else activeTarget.removeAttribute('aria-describedby');
      describedBy.delete(activeTarget);
    }
    activeTarget = undefined;
    activeTooltip = undefined;
    activePointerPoint = undefined;
    ownership.release(owner);
  }

  function openTooltip(generation, retries = 0) {
    if (generation !== displayGeneration || !activeTarget || activeTooltip !== sharedTooltip) return;
    try {
      if (!sharedTooltip.matches?.(':popover-open')) sharedTooltip.showPopover?.();
    } catch (error) {
      if (error?.name !== 'InvalidStateError') throw error;
      // 別のPopoverの表示中はChromiumが再入を拒否する。次の描画で再試行する。
      if (retries < 3 && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => openTooltip(generation, retries + 1));
      } else {
        hide();
      }
      return;
    }
    if (activePointerPoint) positionAtPoint(activePointerPoint.x, activePointerPoint.y, sharedTooltip);
    else position(activeTarget, sharedTooltip);
  }

  function show(target, point) {
    if (!target || target.disabled || target.isConnected === false || target === dismissedTarget) return;
    if (target.tagName === 'TEXTAREA' && String(target.value ?? '').length > 0) {
      hide();
      return;
    }
    const content = tooltipContent(target);
    if (!content) return;
    if (activeTarget === target && activeTooltip) {
      if (activeTooltip === sharedTooltip) sharedTooltipContent.textContent = content;
      return;
    }
    hide();
    ownership.claim(owner, () => hide());
    const host = target.closest?.('dialog[open], [popover]:popover-open') ?? layer;
    if (host !== layer) {
      host.append(sharedTooltip);
      tooltipHost = host;
    }
    activeTarget = target;
    activeTooltip = sharedTooltip;
    activePointerPoint = Number.isFinite(point?.x) && Number.isFinite(point?.y)
      ? { x: point.x, y: point.y } : undefined;
    sharedTooltipContent.textContent = content;
    if (!describedBy.has(target)) describedBy.set(target, target.getAttribute?.('aria-describedby') ?? '');
    const existing = (target.getAttribute?.('aria-describedby') ?? '').split(/\s+/u).filter(Boolean);
    if (!existing.includes(sharedTooltip.id)) existing.push(sharedTooltip.id);
    target.setAttribute?.('aria-describedby', existing.join(' '));
    activeTooltip.hidden = false;
    activeTooltip.style.display = 'block';
    openTooltip(displayGeneration);
  }

  const resolveTarget = (event) => event.target?.closest?.('[data-tooltip], [title], [aria-keyshortcuts]');
  const showFocused = () => {
    if (!focusedTarget || focusedTarget === dismissedTarget) return hide();
    show(focusedTarget);
    if (activeTarget === focusedTarget) {
      activePointerPoint = undefined;
      position(activeTarget, activeTooltip);
    }
  };
  const onPointerOver = (event) => {
    pointerTarget = resolveTarget(event);
    if (pointerTarget && pointerTarget === dismissedTarget) {
      if (pointerTarget.contains?.(event.relatedTarget)) return;
      dismissedTarget = undefined;
    }
    if (pointerTarget) show(pointerTarget, { x: event.clientX, y: event.clientY });
  };
  const onPointerOut = (event) => {
    const target = resolveTarget(event);
    if (!target || target.contains?.(event.relatedTarget)) return;
    if (dismissedTarget === target) dismissedTarget = undefined;
    if (pointerTarget === target) pointerTarget = undefined;
    if (activeTarget === target) {
      if (focusedTarget && focusedTarget !== pointerActivatedTarget) showFocused();
      else hide();
    }
  };
  const onFocusIn = (event) => {
    focusedTarget = resolveTarget(event);
    const dialog = focusedTarget?.hasAttribute?.('autofocus') ? focusedTarget.closest?.('dialog[open]') : null;
    if (dialog && !initialDialogFocus.has(focusedTarget)) {
      initialDialogFocus.add(focusedTarget);
      dialogAutofocusTargets.set(dialog, focusedTarget);
      focusedTarget = undefined;
      hide();
      return;
    }
    if (focusedTarget && (pointerTarget !== focusedTarget || activeTarget !== focusedTarget)) showFocused();
  };
  const onFocusOut = (event) => {
    const target = resolveTarget(event);
    if (!target || target.contains?.(event.relatedTarget)) return;
    if (dismissedTarget === target) dismissedTarget = undefined;
    if (pointerActivatedTarget === target) pointerActivatedTarget = undefined;
    if (focusedTarget === target) focusedTarget = undefined;
    if (activeTarget === target && pointerTarget !== target) {
      hide(target);
      if (pointerTarget) show(pointerTarget);
    }
  };
  document.addEventListener('pointerover', onPointerOver);
  document.addEventListener('pointerout', onPointerOut);
  const dismissOnActivation = (event) => {
    const target = resolveTarget(event);
    if (!target) return;
    dismissedTarget = target;
    if (pointerTarget === target) pointerTarget = undefined;
    hide();
  };
  document.addEventListener('pointerdown', (event) => {
    if (event.target?.closest?.('.workspace-resize')) hide();
    pointerActivatedTarget = resolveTarget(event);
    dismissOnActivation(event);
  }, true);
  document.addEventListener('click', dismissOnActivation, true);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);
  document.addEventListener('close', (event) => {
    const target = dialogAutofocusTargets.get(event.target);
    if (target) initialDialogFocus.delete(target);
    dialogAutofocusTargets.delete(event.target);
    if (event.target === tooltipHost) hide();
  }, true);
  document.addEventListener('toggle', (event) => {
    if (event.target === tooltipHost && event.newState === 'closed') hide();
  }, true);
  document.addEventListener('input', (event) => {
    if (event.target === activeTarget && activeTarget?.tagName === 'TEXTAREA'
        && String(activeTarget.value ?? '').length > 0) hide(activeTarget);
  });
  const repositionActiveTooltip = () => {
    if (activePointerPoint) positionAtPoint(activePointerPoint.x, activePointerPoint.y, activeTooltip);
    else position(activeTarget, activeTooltip);
  };
  window.addEventListener('resize', repositionActiveTooltip);
  window.addEventListener('scroll', repositionActiveTooltip, true);
  window.addEventListener('blur', () => { focusedTarget = pointerTarget = pointerActivatedTarget = undefined; hide(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activeTarget) { dismissedTarget = activeTarget; hide(); }
  });

  const MutationObserver = window.MutationObserver;
  if (MutationObserver && document.body) {
    const observer = new MutationObserver((records) => {
      if (activeTarget?.isConnected === false) hide();
      for (const record of records) {
        if (record.attributeName === 'title' && record.target.hasAttribute('title')) migrateNativeTitle(record.target);
        if (record.attributeName === 'disabled' && record.target === activeTarget && activeTarget.disabled) hide();
        if (['data-tooltip', 'aria-keyshortcuts', 'aria-label'].includes(record.attributeName) && record.target === activeTarget && activeTooltip === sharedTooltip) {
          sharedTooltipContent.textContent = tooltipContent(activeTarget);
          if (!sharedTooltipContent.textContent) hide();
        }
      }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['title', 'disabled', 'data-tooltip', 'aria-keyshortcuts', 'aria-label'], childList: true, subtree: true });
  }

  hide();
  return Object.freeze({ show, hide, position: repositionActiveTooltip });
}
