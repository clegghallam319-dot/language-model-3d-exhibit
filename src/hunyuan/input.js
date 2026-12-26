import sample from './sample.json' with { type: 'json' }

// The physical key uses a zero-based position. The embedding table uses the
// tokenizer's vocabulary ID. Neither depends on the legacy 13-key lesson.
export const tokens = sample.tokens.map((item, position) => ({
  ...item,
  position,
  itemId: 'token-' + String(position).padStart(2, '0'),
  tokenId: item.id,
}))
export const rows = Object.fromEntries(tokens.map(t => [t.tokenId, t.embedding]))
export const initialPosition = tokens.findIndex(t => t.text === '番茄')
export { sample }

if (tokens.length !== 12 || initialPosition < 0 || tokens.map(t => t.text).join('') !== sample.question) {
  throw new Error('混元实测记录和十二键问句不一致，请核对分词结果与模型版本。')
}
