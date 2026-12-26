import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asPercent, createMeasuredSession } from '../src/hunyuan/session.js'

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, String(actual) + ' vs ' + expected)
}

test('点选后切换阶段，持续跟踪同一个词元', () => {
  const s = createMeasuredSession()
  assert.equal(s.selected.value.tokenId, 37508)
  assert.equal(s.pick('token-12'), false)
  for (const [position, t] of s.lesson.tokens.entries()) {
    s.dispatch('set-step', 'input')
    assert.equal(s.pick(t.itemId), true)
    for (const step of ['embedding', 'attention', 'ffn']) {
      s.dispatch('set-step', step)
      assert.equal(s.state.selectedItemId, t.itemId)
      assert.equal(s.selected.value.position, position)
      assert.deepEqual(s.vector.value, s.sample.tokens[position].embedding)
    }
  }
})

test('同一位置的注意力保留对话标记份额，未读词元权重为零', () => {
  const s = createMeasuredSession('attention')
  for (const t of s.lesson.tokens) {
    s.select(t.itemId)
    assert.equal(t.weights.length, s.lesson.tokens.length)
    assert.ok(t.weights.slice(t.position + 1).every(w => w === 0))
    assert.ok(t.weights.every(w => w >= 0))
    const parts = s.attentionSources.value
    assert.equal(parts.filter(a => a.selected).length, 1)
    assert.equal(parts.map(a => a.text).join(''), s.sample.question)
    close(parts.reduce((sum, a) => sum + a.fraction, t.control), 1)
    for (const part of parts) {
      assert.equal(part.masked, part.first > t.position)
      if (part.masked) assert.equal(part.fraction, 0)
    }
  }
})

test('前馈展示按原始词元逐行取值，门控和残差可从记录复核', () => {
  const s = createMeasuredSession('ffn')
  for (const t of s.lesson.tokens) {
    s.select(t.itemId)
    const rows = s.transforms.value
    assert.deepEqual(rows.map(r => r.length), [4, 6, 6, 4])
    for (const [i, gate] of t.gate.entries()) close(rows[2][i], gate / (1 + Math.exp(-gate)) * rows[1][i])
    for (const [i, x] of t.embedding.entries()) close(t.residual[i], x + t.attn[i] + rows[3][i])
  }
})

test('三个续写开头的前三项沿用全词表概率，81 条选词路径可逐步撤回', () => {
  const s = createMeasuredSession('output')
  let leaves = 0
  function walk(choices, text) {
    const g = s.generation.value
    assert.equal(g.text, text)
    if (!choices) {
      assert.equal(s.state.generationIndex, 3)
      assert.equal(g.finished, true)
      assert.equal(s.pick(g.next.candidates[0].text), false)
      leaves++
      return
    }
    assert.equal(choices.length, 3)
    assert.ok(g.remainder > 0)
    close(g.remainder + choices.reduce((sum, item) => sum + item.p, 0), 1)
    for (const [i, c] of g.next.candidates.entries()) {
      const word = choices[i]
      assert.equal(c.label, asPercent(word.p))
      assert.equal(s.pick(c.text), true)
      assert.equal(s.generation.value.history.at(-1).id, word.id)
      walk(word.next, text + word.text)
      s.dispatch('step-back')
      assert.deepEqual(s.generation.value, g)
    }
  }
  for (const [index, path] of s.sample.paths.entries()) {
    s.changePath(index)
    assert.equal(s.state.generationIndex, 0)
    assert.equal(s.generation.value.next.candidates[0].label, ['21.52%', '85.98%', '72.11%'][index])
    walk(path.choices, path.prefix)
    s.pick(s.generation.value.next.candidates[0].text)
  }
  assert.equal(leaves, 81)
})

test('两种指定开头均按实际排名连续取第一项，输出以句号结束', () => {
  const s = createMeasuredSession('output')
  assert.equal(s.sample.answerInstruction, '请用一句话回答，只推荐一种，不要解释。')
  assert.deepEqual(s.sample.instructionIds, [63914, 38359, 7361, 270, 1537, 8812, 2259, 270, 4426, 6465, 292])
  for (const path of [1, 2]) {
    s.changePath(path)
    for (const expected of ['鸡蛋', '面', '。']) {
      const top = s.generation.value.next.candidates[0]
      assert.equal(top.text, expected)
      assert.ok(s.generation.value.next.candidates.every(c => c.weight <= top.weight))
      assert.equal(s.pick(top.text), true)
    }
    assert.equal(s.generation.value.text, s.sample.paths[path].prefix + '鸡蛋面。')
    assert.equal(s.generation.value.finished, true)
  }
})
