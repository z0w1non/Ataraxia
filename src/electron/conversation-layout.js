const maximumConversationLineLengthCh = 72;

export function getConversationReadingLayout({ fontScalePercent = 100, conversationWidthPercent = 100 } = {}) {
  if (!Number.isInteger(fontScalePercent) || fontScalePercent < 80 || fontScalePercent > 140 || fontScalePercent % 10 !== 0
      || !Number.isInteger(conversationWidthPercent) || conversationWidthPercent < 25
      || conversationWidthPercent > 100 || conversationWidthPercent % 5 !== 0) {
    throw new TypeError('Conversation reading layout settings are invalid.');
  }
  return {
    fontSizePx: Math.round(fontScalePercent * 0.14 * 10) / 10,
    widthPercent: conversationWidthPercent,
    maxWidthCh: maximumConversationLineLengthCh * conversationWidthPercent / 100,
  };
}
