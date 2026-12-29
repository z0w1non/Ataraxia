import { getConversationReadingLayout } from './conversation-layout.js';

export function connectDisplaySettingsPreview({ document: doc, translate }) {
  const root = doc.querySelector('#display-settings-preview');
  if (!root) return { update() {} };
  const find = selector => doc.querySelector(selector);
  const local = selector => root.querySelector(selector);
  const value = selector => Number(find(selector).value);
  const checked = selector => find(selector).checked;
  const answer = local('.display-preview-answer'), conversation = local('.display-preview-conversation');
  const fullText = answer.textContent;
  for (const el of root.querySelectorAll('h4, strong, .display-preview-project > div, [data-kind="request"] > div, .display-preview-answer, .display-preview-workflow, .display-preview-duration, button')) {
    el.textContent = translate(el.textContent);
  }
  for (const el of [local('.display-preview-conversation'), ...root.querySelectorAll('.display-preview-message')]) {
    el.setAttribute('aria-label', translate(el.getAttribute('aria-label')));
  }
  let timer;
  function update() {
    const layout = getConversationReadingLayout({ fontScalePercent: value('#gui-font-scale'),
      conversationWidthPercent: value('#gui-conversation-width') });
    root.dataset.density = find('#gui-density').value;
    root.dataset.fontFamily = find('#gui-font-family').value;
    root.dataset.reduceMotion = String(checked('#gui-reduce-motion'));
    root.style.setProperty('--preview-font-size', layout.fontSizePx + 'px');
    root.style.setProperty('--preview-width', layout.widthPercent + '%');
    root.style.setProperty('--preview-max-width', layout.maxWidthCh + 'ch');
    root.style.setProperty('--roleplay-icon-size', value('#gui-roleplay-icon-size') + 'px');
    root.style.setProperty('--gui-panel-opacity', value('#gui-panel-opacity') + '%');
    root.style.setProperty('--gui-panel-blur', (checked('#gui-panel-blur-disabled') ? 0 : value('#gui-panel-blur')) + 'px');
    local('[data-kind="request"] .display-preview-time').hidden = !checked('#gui-show-request-time');
    local('[data-kind="answer"] .display-preview-time').hidden = !checked('#gui-show-answer-time');
    local('.display-preview-duration').hidden = !checked('#gui-show-generation-duration');
    local('.display-preview-workflow').hidden = !checked('#gui-show-workflow-details');
    root.dataset.timeOnHover = String(checked('#gui-time-on-hover'));
    local('.display-preview-project > div').hidden = value('#gui-recent-sessions-max') === 0;
  }
  function replay() {
    clearTimeout(timer); update();
    const reduce = checked('#gui-reduce-motion'), follow = checked('#gui-auto-scroll');
    const fade = checked('#config-stream-fade') && !reduce;
    root.style.setProperty('--preview-fade', (fade ? value('#config-stream-fade-duration') : 0) + 'ms');
    const chars = Array.from(fullText);
    answer.classList.remove('preview-fading');
    if (fade) { void answer.offsetWidth; answer.classList.add('preview-fading'); }
    let count = 0;
    answer.textContent = reduce ? chars.join('') : '';
    if (follow) conversation.scrollTop = conversation.scrollHeight;
    if (reduce) return;
    function next() {
      answer.textContent = chars.slice(0, ++count).join('');
      if (follow) conversation.scrollTop = conversation.scrollHeight;
      if (count < chars.length) timer = setTimeout(next, Math.max(10, Math.min(100, value('#config-stream-interval'))));
    }
    next();
  }
  const onChange = event => {
    if (event.target.matches('#gui-reduce-motion') && checked('#gui-reduce-motion')) {
      clearTimeout(timer); answer.textContent = fullText;
    }
    if (event.target.matches('#gui-density, #gui-font-family, #gui-font-scale, #gui-conversation-width, #gui-roleplay-icon-size, #gui-reduce-motion, #gui-auto-scroll, #gui-panel-opacity, #gui-panel-blur, #gui-panel-blur-disabled, #gui-show-request-time, #gui-show-answer-time, #gui-show-generation-duration, #gui-time-on-hover, #gui-show-workflow-details, #gui-recent-sessions-max')) update();
  };
  doc.addEventListener('input', onChange); doc.addEventListener('change', onChange);
  local('button').addEventListener('click', replay);
  update();
  return { update };
}
