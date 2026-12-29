export const conversationMarkdownProbeText = '# **Synthetic heading**\n\n| Result | State |\n|:---:|---:|\n| safe | 2 |\n\n- [x] retained\n\n3. Third item\n7) Seventh item\n\n<script>synthetic()</script> [unsafe](javascript:synthetic())'
      + '\n\n```mermaid\nflowchart TD\nA[Start]\nB{Decision}\nC(Done)\nA -->|next| B\nB --> C\n```'
      + '\n\n```mermaid\nsequenceDiagram\nparticipant U as User\nparticipant A as Agent\nU->>A: Request\nA-->>U: Answer\n```'
      + '\n\n```mermaid\nclassDiagram\nclass Agent {\n+run()\n}\nclass Model\nAgent --> Model : calls\n```'
      + '\n\n```latex\n\\frac{x_1}{2}\n```'
      + '\n\n```latex\n\\begin{bmatrix}a & b \\\\ c & d\\end{bmatrix}\n```'
      + '\n\n```latex\n\\begin{matrix}a & b \\\\ c & d\\end{matrix}\n```'
      + '\n\n```latex\n\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}\n```';

export async function inspectConversationMarkdown(projectName, sessionId, source) {
  const before = await window.ataraxia.conversation.get(projectName, sessionId);
  const rendered = window.__ataraxiaGuiSmokeRenderMarkdown?.(source) ?? null;
  const body = [...document.querySelectorAll('#conversation-entries [data-entry-kind="assistant_report"] .conversation-markdown-body')]
    .findLast((node) => node.getClientRects().length && node.getBoundingClientRect().width > 0);
  let spacing = null;
  if (body && window.__ataraxiaGuiSmokeRenderMarkdown) {
    const fixture = document.createElement('div');
    fixture.className = 'conversation-markdown-body';
    Object.assign(fixture.style, { position: 'absolute', visibility: 'hidden', width: '180px', pointerEvents: 'none' });
    const text = '会話パネルの行の高さを比較するための折り返し確認用の文章です。'.repeat(4);
    try {
      body.append(fixture);
      window.__ataraxiaGuiSmokeRenderMarkdown(`${text}\n\n- ${text}\n\n1. ${text}\n\n- [x] ${text}`, fixture);
      const measure = (node) => {
        if (!node) return null;
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        const textNode = walker.nextNode();
        if (!textNode) return null;
        const range = document.createRange();
        range.selectNodeContents(textNode);
        const tops = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0).map((rect) => rect.top);
        const steps = tops.slice(1).map((top, index) => top - tops[index]);
        return { lineHeight: Number.parseFloat(getComputedStyle(node).lineHeight), steps };
      };
      const samples = ['p', 'ul.markdown-list-unordered > li', 'ol.markdown-list-ordered > li', 'ul.markdown-list-task > li']
        .map((selector) => measure(fixture.querySelector(selector)));
      const baseline = samples[0]?.lineHeight;
      spacing = { samples, passed: Number.isFinite(baseline) && samples.every((sample) => sample
        && Math.abs(sample.lineHeight - baseline) <= 1 && sample.steps.length >= 2
        && sample.steps.every((step) => Math.abs(step - baseline) <= 2)) };
    } finally { fixture.remove(); }
  }
  const after = await window.ataraxia.conversation.get(projectName, sessionId);
  return { rendered, spacing, unchanged: JSON.stringify(after) === JSON.stringify(before) };
}

export function assessConversationMarkdown(conversationMarkdownProbe) {
  const conversationMarkdownDom = conversationMarkdownProbe?.rendered;
    const conversationMarkdownPassed = conversationMarkdownProbe?.spacing?.passed === true && Boolean(conversationMarkdownDom)
      && conversationMarkdownDom.headingCount === 1 && conversationMarkdownDom.tableCount === 1
      && conversationMarkdownDom.taskCount === 1 && conversationMarkdownDom.svgCount === 3
      && conversationMarkdownDom.flowchartDiamondCount === 1 && conversationMarkdownDom.flowchartRoundNodeCount === 1
      && conversationMarkdownDom.flowchartEdgeCount === 2 && conversationMarkdownDom.flowchartArrowheadCount === 2
      && conversationMarkdownDom.sequenceLifelineCount === 2
      && conversationMarkdownDom.sequenceMessageCount === 2 && conversationMarkdownDom.sequenceDashedMessageCount === 1
      && conversationMarkdownDom.classMemberCount === 1 && conversationMarkdownDom.classRelationCount === 1
      && conversationMarkdownDom.diagramAlternativeCount === 3
      && conversationMarkdownDom.diagramAlternativesMatchSource === true
      && conversationMarkdownDom.diagramAlternativeTexts?.join('|')
        === 'Flowchart TD: A (rect): Start; B (diamond): Decision; C (round): Done. A --next--> B; B --> C|Sequence: U: User; A: Agent. U ->> A: Request; A -->> U: Answer|Class diagram: Agent: +run(); Model. Agent --> Model: calls'
      && conversationMarkdownDom.semanticListCount === 2 && conversationMarkdownDom.listItemCount === 3
      && conversationMarkdownDom.looseListItemCount === 0
      && conversationMarkdownDom.orderedListValues?.join(',') === '3,7'
      && conversationMarkdownDom.mathCount === 4
      && conversationMarkdownDom.matrixTableCount === 3 && conversationMarkdownDom.matrixRowCount === 6
      && conversationMarkdownDom.matrixCellCount === 12
      && conversationMarkdownDom.matrixTexts?.join('|') === '[abcd]|abcd|(abcd)'
      && conversationMarkdownDom.mathAlternativeCount === 4
      && conversationMarkdownDom.mathAlternativesMatchSource === true
      && conversationMarkdownDom.alternativeCount === 7
      && conversationMarkdownDom.scriptCount === 0 && conversationMarkdownDom.linkCount === 0
      && conversationMarkdownDom.text.includes('<script>synthetic()</script>')
      && conversationMarkdownDom.text.includes('unsafe (javascript:synthetic())')
      && conversationMarkdownProbe.unchanged === true;
  return conversationMarkdownPassed;
}
