export function connectConversationLatestAction({ button, list, panel, windowRef, reduceMotion }) {
  function refresh() {
    const hasEntries = Boolean(list.lastElementChild);
    button.hidden = panel.hidden || !hasEntries
      || list.getBoundingClientRect().bottom <= windowRef.innerHeight + 8;
  }
  function scrollToLatest() {
    list.lastElementChild?.scrollIntoView({ block: 'end', behavior: reduceMotion() ? 'instant' : 'smooth' });
  }
  button.addEventListener('click', scrollToLatest);
  windowRef.addEventListener('scroll', refresh, { passive: true });
  windowRef.addEventListener('resize', refresh);
  const observer = windowRef.ResizeObserver ? new windowRef.ResizeObserver(refresh) : null;
  observer?.observe(list);
  refresh();
  return Object.freeze({
    refresh,
    dispose() {
      observer?.disconnect();
      button.removeEventListener('click', scrollToLatest);
      windowRef.removeEventListener('scroll', refresh);
      windowRef.removeEventListener('resize', refresh);
    },
  });
}
