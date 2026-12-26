import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

export function mountTrial(Controls) {
  const violations = [];
  document.addEventListener('securitypolicyviolation', (event) => violations.push(event.effectiveDirective));
  const root = createRoot(document.getElementById('root'));
  globalThis.renderTrial = ({ english, dark }) => {
    document.documentElement.lang = english ? 'en' : 'ja';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const start = performance.now();
    flushSync(() => root.render(createElement(Controls, { english, dark })));
    const inputs = [...document.querySelectorAll('input')];
    inputs[0]?.focus();
    const focused = document.activeElement === inputs[0];
    inputs[1]?.click();
    return { render_ms: performance.now() - start, focused, checked: inputs[1]?.checked === true,
      button: document.querySelector('button')?.textContent, input_count: inputs.length,
      labels: inputs.map((input) => input.getAttribute('aria-label') || input.labels?.[0]?.textContent || ''),
      violations: [...violations] };
  };
}
