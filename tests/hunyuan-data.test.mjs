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

test('四段指引按实际点选推进，跳段和重复点不会越级', () => {
  const s = createMeasuredSession('attention')
  s.pick('segment-3')
  assert.equal(s.state.readingStep, 0)
  for (const [i, part] of s.lesson.attention.segments.entries()) {
    assert.equal(s.reading.value.target, part)
    s.pick(part.itemId)
    s.pick(part.itemId)
    assert.equal(s.state.readingStep, i + 1)
    assert.equal(s.attentionSources.value.filter(a => !a.masked).length, i + 1)
  }
  assert.equal(s.reading.value.target, undefined)
  s.dispatch('set-step', 'ffn')
  s.dispatch('set-step', 'attention')
  assert.equal(s.state.readingStep, 0)
})

test('手选逗号后可改选同轮句号，保留实测概率和前两步', () => {
  const s = createMeasuredSession('output')
  for (const path of [1, 2]) {
    s.changePath(path)
    s.pick('鸡蛋')
    s.pick('面')
    const before = s.generation.value
    assert.deepEqual(before.next.candidates.map(c => c.text), ['。', '。\n', '，'])
    assert.deepEqual(before.next.candidates.map(c => c.name), ['句号', '句号换行', '逗号'])
    s.pick('，')
    assert.equal(s.generation.value.complete, false)
    s.finishSentence()
    assert.equal(s.generation.value.complete, true)
    assert.equal(s.generation.value.text, before.text + '。')
    assert.equal(asPercent(s.generation.value.history[2].p), path === 1 ? '36.44%' : '24.31%')
    s.dispatch('step-back')
    assert.deepEqual(s.generation.value, before)
  }
})

test('两种指定开头均按实际排名连续取第一项，句号和句号换行可分别选择', () => {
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
    assert.ok(s.generation.value.complete)
    s.dispatch('step-back')
    assert.ok(s.pick('。\n'))
    assert.ok(s.generation.value.complete)
    assert.equal(s.generation.value.next.chosen.label, path === 1 ? '27.23%' : '16.52%')
  }
})
