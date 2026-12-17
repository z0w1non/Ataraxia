export function createTokenizerHttpBody(input) {
  if (typeof input === 'string') return { prompt: input };
  if (Array.isArray(input)) return { messages: input };
  throw new TypeError('Tokenizer input must be text or messages.');
}
