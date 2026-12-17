export function verifyNativePickerEvidence(events, expectedContent) {
  return Array.isArray(events) && events.length === 4
    && events[0]?.event === 'selected' && events[0].format === 'json'
    && events[0].content === expectedContent && events[1]?.event === 'canceled'
    && events[1].value === null && events[2]?.event === 'directory-selected'
    && Array.isArray(events[2].files) && events[2].files.length === 1
    && events[2].files[0]?.relative_path === 'sample/system.md'
    && events[2].files[0]?.content === 'Synthetic prompt'
    && events[3]?.event === 'directory-canceled' && events[3].value === null;
}

export function verifyNativeConfirmationEvidence(events) {
  return Array.isArray(events) && events.length === 10
    && ['ja', 'en'].every((locale, index) => ['cancel', 'close', 'escape', 'default', 'discard'].every((action, position) => {
      const event = events[index * 5 + position];
      return event?.event === 'confirmation' && event.locale === locale && event.action === action
        && event.discarded === (action === 'discard');
    }));
}
