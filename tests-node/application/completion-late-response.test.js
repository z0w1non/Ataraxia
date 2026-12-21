import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessageTranslationApplication } from '../../src/application/message-translation-application.js';
import { createPromptAutocompleteApplication } from '../../src/application/prompt-autocomplete-application.js';
import { createFollowUpSuggestionsApplication } from '../../src/application/follow-up-suggestions-application.js';
import { createSessionSummaryApplication } from '../../src/application/session-summary-application.js';

const config = { protocol: 'koboldcpp', api_server: 'http://localhost:5001', generate_path: '/api/v1/generate' };
const conversation = { entries: [{ kind: 'user_query', body: 'Question' }, { kind: 'assistant_report', body: 'Answer' }] };
const cases = [
  ['翻訳', createMessageTranslationApplication, (app, signal) => app.translate('Hello', 'Japanese', { signal })],
  ['文章補完', createPromptAutocompleteApplication, (app, signal) => app.suggest('draft', { signal })],
  ['追加候補', createFollowUpSuggestionsApplication, (app, signal) => app.suggest('質問', '回答', { signal })],
  ['要約', createSessionSummaryApplication, (app, signal) => app.generate('Project', 'session-id', { signal })],
];

for (const [name, create, invoke] of cases) {
  test(`${name}は取消後に届いた応答を返さず保存もしない`, async () => {
    let started, finish, receivedSignal, writes = 0;
    const sending = new Promise((resolve) => { started = resolve; });
    const app = create({
      now: () => 0,
      getCompletionConfig: async () => config,
      sendCompletion: async (_config, _request, { signal }) => {
        receivedSignal = signal;
        started();
        return await new Promise((resolve) => { finish = resolve; });
      },
      conversationApplication: { getConversation: async () => conversation },
      sessionApplication: { getSummary: async () => ({ summary: '' }),
        saveSummary: async () => { writes++; }, restorePreviousSummary: async () => { writes++; } },
    });
    const controller = new AbortController();
    const operation = invoke(app, controller.signal);
    await sending;
    controller.abort();
    assert.equal(receivedSignal.aborted, true);
    finish({ choices: [{ finish_reason: 'stop', message: { content: 'late response' } }] });
    await assert.rejects(operation, { name: 'AbortError' });
    assert.equal(writes, 0);
    app.dispose();
  });
}
