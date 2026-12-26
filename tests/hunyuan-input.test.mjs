import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialPosition, rows, sample, tokens } from '../src/hunyuan/input.js'
import demo from '../src/data/demo/lesson.json' with { type: 'json' }

test('混元正文按模型词表切成 12 个词元，完整保留标点和五位编号', () => {
  assert.equal(tokens[initialPosition].tokenId, 37508)
  assert.equal(sample.model, 'tencent/Hunyuan-0.5B-Instruct')
  assert.equal(sample.question, demo.question)
  assert.equal(tokens.map(t => t.text).join(''), demo.question)
  assert.deepEqual(tokens.map(t => [t.text, t.tokenId]), [
    ['家里', 17052], ['有', 388], ['番茄', 37508], ['、', 332], ['鸡蛋', 15450], ['和', 419],
    ['面条', 56924], ['，', 270], ['晚饭', 93565], ['可以', 822], ['做什么', 30124], ['？', 1443],
  ])
  assert.deepEqual(sample.before, [120000, 120006])
  assert.equal(demo.tokens.length, 13)
  assert.equal(demo.tokens[2].tokenId, 164)
})

test('键帽按位置排列，向量按真实词表编号查询', () => {
  for (const [i, t] of tokens.entries()) {
    assert.equal(t.position, i)
    assert.equal(t.itemId, 'token-' + String(i).padStart(2, '0'))
    assert.deepEqual(rows[t.tokenId], sample.tokens[i].embedding)
    assert.equal(rows[t.tokenId].length, 4)
    assert.ok(rows[t.tokenId].every(Number.isFinite))
  }
  assert.equal(rows[37508][0], 0.00042724609375)
  assert.equal(rows[15450][0], 0.00811767578125)
})
