import assert from 'node:assert/strict'
import { test } from 'node:test'
import lesson from '../src/data/demo/lesson.json' with { type: 'json' }
import { createInteraction, highlightRange, steps } from '../src/state/interaction.js'
import { validateLesson } from '../src/state/lesson.js'
import { effectScope } from 'vue'
import { setTimeout as wait } from 'node:timers/promises'

test('teaching tokens cover the entire question, with matching ranges and positions', () => {
  let end = 0
  const ids = new Set()
  lesson.tokens.forEach((token, position) => {
    assert.equal(token.start, end)
    assert.equal(token.position, position)
    assert.equal(token.dataType, 'teaching-demo')
    assert.equal(lesson.question.slice(token.start, token.end), token.text)
    assert.ok(!ids.has(token.itemId))
    ids.add(token.itemId)
    end = token.end
  })
  assert.equal(end, lesson.question.length)
})

test('selection synchronizes all token fields, carries to embedding and resets', () => {
  const interaction = createInteraction(lesson)
  const { state, dispatch, selected } = interaction
  dispatch('set-step', 'input')
  assert.equal(selected.value.text, '番茄')
  assert.equal(dispatch('select-item', 'token-04'), true)
  assert.deepEqual([selected.value.text, selected.value.tokenId, selected.value.position], ['鸡蛋', 109, 4])
  assert.equal(highlightRange(lesson.question, selected.value).find(part => part.active).text, '鸡蛋')
  assert.equal(dispatch('select-item', 'segment-1'), false)
  dispatch('set-step', 'embedding')
  assert.equal(state.selectedItemId, 'token-04')
  dispatch('set-step', 'input')
  dispatch('reset')
  assert.equal(state.selectedItemId, 'token-02')
})

test('attention reproduces both proposal examples and maintains the mask for every example', () => {
  const { dispatch, attentionSources, selected } = createInteraction(lesson)
  dispatch('set-step', 'attention')
  assert.equal(selected.value.itemId, 'segment-3')
  assert.deepEqual(attentionSources.value.map(item => item.weight), [15, 45, 20, 20])
  assert.ok(attentionSources.value.every(item => !item.masked))
  dispatch('select-item', 'segment-1')
  assert.deepEqual(attentionSources.value.map(item => item.weight), [40, 60, 0, 0])
  assert.deepEqual(attentionSources.value.map(item => item.masked), [false, false, true, true])
  assert.equal(highlightRange(lesson.question, selected.value).find(part => part.active).text, '番茄、鸡蛋和面条')
  for (const [index, segment] of lesson.attention.segments.entries()) {
    dispatch('select-item', segment.itemId)
    assert.equal(attentionSources.value.reduce((sum, item) => sum + item.weight, 0), 100)
    assert.ok(attentionSources.value.slice(index + 1).every(item => item.masked && item.weight === 0))
    assert.ok(attentionSources.value.slice(0, index + 1).every(item => !item.masked))
    assert.equal(attentionSources.value.filter(item => item.selected).length, 1)
  }
  dispatch('reset')
  assert.equal(selected.value.itemId, 'segment-3')
})

test('navigation validates the step and only allows playback on FFN or output', () => {
  const { dispatch, state } = createInteraction(lesson)
  assert.equal(state.stepId, 'intro')
  for (const step of steps) {
    assert.equal(dispatch('set-step', step.id), true)
    assert.equal(state.stepId, step.id)
    assert.equal(state.isPlaying, false)
  }
  assert.equal(dispatch('set-step', 'wrong'), false)
  assert.equal(state.stepId, 'output')
  assert.equal(state.selectedItemId, null)
  assert.equal(state.generationIndex, 0)
  assert.equal(dispatch('set-step', 'intro'), true)
  assert.equal(dispatch('play'), false)
  assert.equal(dispatch('step-forward'), false)
})

test('all 13 positions use the selected ID for lookup and remain traceable across steps', () => {
  const { dispatch, state, vector, questionParts, selected } = createInteraction(lesson)
  for (const token of lesson.tokens) {
    dispatch('set-step', 'input')
    dispatch('select-item', token.itemId)
    dispatch('set-step', 'embedding')
    assert.equal(state.selectedItemId, token.itemId)
    assert.deepEqual(vector.value, lesson.embedding.rows[token.tokenId])
    assert.equal(questionParts.value.find(p => p.active).text, token.text)
    dispatch('toggle-vector')
    assert.equal(state.vectorExpanded, false)
    dispatch('set-step', 'attention')
    assert.equal(questionParts.value.map(p => p.text).join(''), lesson.question)
    assert.equal(selected.value.itemId, 'segment-3')
    dispatch('set-step', 'ffn')
    assert.equal(selected.value.position, token.position)
  }
})

test('FFN computes both projections and ReLU using the selected position', () => {
  const { dispatch, transforms, state } = createInteraction(lesson)
  dispatch('set-step', 'ffn')
  assert.deepEqual(transforms.value.map(row => row.length), [4,6,6,4])
  assert.deepEqual(transforms.value[2].map(x => +x.toFixed(3)), [0.125,0,0.84,0.915,0,0])
  assert.deepEqual(transforms.value[3].map(x => +x.toFixed(4)), [0.169,-0.4325,1.0165,0.4435])
  for (let i = 1; i < 4; i++) {
    assert.equal(dispatch('step-forward'), true)
    assert.equal(state.stageIndex, i)
  }
  assert.equal(dispatch('step-forward'), false)
  dispatch('select-item', 'token-06')
  assert.equal(state.stageIndex, 0)
  assert.deepEqual(transforms.value[0], lesson.ffn.contextByPosition[6])
})

test('each generation action appends one token and switches the next set of candidates', () => {
  const { dispatch, generation, state } = createInteraction(lesson)
  dispatch('set-step', 'output')
  let expected = ''
  for (const [i, frame] of lesson.output.frames.entries()) {
    assert.equal(generation.value.next.selected, frame.selected)
    assert.equal(dispatch('step-forward'), true)
    expected += frame.selected
    assert.equal(generation.value.previous, frame)
    assert.equal(generation.value.context, lesson.question + expected)
    assert.equal(state.generationIndex, i + 1)
  }
  assert.equal(generation.value.text, lesson.answer)
  assert.equal(generation.value.next, null)
  assert.equal(dispatch('step-forward'), false)
  assert.equal(dispatch('seek', -1), false)
  assert.equal(dispatch('seek', 1.5), false)
  assert.equal(dispatch('seek', 9), false)
  dispatch('seek', 3)
  assert.equal(generation.value.text, '可以做一')
  dispatch('step-back')
  assert.equal(generation.value.next.selected, '一')
  dispatch('reset')
  assert.equal(state.generationIndex, 0)
})

test('pause, navigation, reset and scope disposal stop the pending tick', async () => {
  const scope = effectScope()
  const { dispatch, state } = scope.run(() => createInteraction(lesson, { interval: 5 }))
  dispatch('set-step', 'output')
  dispatch('step-forward')
  assert.equal(dispatch('play'), true)
  assert.equal(dispatch('play'), false)
  dispatch('pause')
  await wait(20)
  assert.equal(state.generationIndex, 1)
  dispatch('play')
  dispatch('set-step', 'input')
  await wait(20)
  assert.equal(state.isPlaying, false)
  assert.equal(state.generationIndex, 1)
  dispatch('set-step', 'output')
  dispatch('play')
  dispatch('reset')
  await wait(20)
  assert.equal(state.generationIndex, 0)
  dispatch('play')
  scope.stop()
  await wait(20)
  assert.equal(state.isPlaying, false)
  assert.equal(state.generationIndex, 0)
})

test('complete playback stops at both endpoints and can be replayed', async () => {
  const { dispatch, state, progress } = createInteraction(lesson, { interval: 2 })
  for (const id of ['ffn', 'output']) {
    dispatch('set-step', id)
    dispatch('play')
    for (let i = 0; i < 100 && state.isPlaying; i++) await wait(5)
    assert.equal(state.isPlaying, false)
    assert.equal(progress.value.index, progress.value.max)
    assert.equal(dispatch('replay'), true)
    assert.equal(progress.value.index, 0)
    dispatch('pause')
  }
})

test('invalid ranges, masked weights, missing rows, bad dimensions and wrong ending are rejected', () => {
  for (const mutate of [
    d => d.tokens[4].start++,
    d => d.attention.segments[0].itemId = 'token-00',
    d => { const row = d.attention.examples['segment-1']; row[1].weight--; row[2].weight++ },
    d => delete d.embedding.rows[109],
    d => d.ffn.expand.weights[0].pop(),
    d => d.output.frames[2].candidates[0].weight++,
    d => d.answer += '。',
  ]) {
    const invalid = structuredClone(lesson)
    mutate(invalid)
    assert.throws(() => validateLesson(invalid), /教学数据/)
  }
})

test('manual choices change the next frame, undo restores alternatives and playback stays independent', () => {
  const {dispatch, generation} = createInteraction(lesson)
  dispatch('set-step','output')
  const pick = word => assert.equal(dispatch('choose',word),true)
  for (const word of ['可以','做','一','道']) pick(word)
  assert.equal(generation.value.text, '可以做一道')
  assert.equal(dispatch('choose','碗'),false)
  const options = () => generation.value.next.candidates.map(c => c.text)
  const dish = options()
  dispatch('step-back')
  pick('碗')
  assert.notDeepEqual(options(),dish)
  dispatch('step-back')
  for (const word of ['道','番茄','炒蛋','。']) pick(word)
  assert.equal(generation.value.text,'可以做一道番茄炒蛋。')
  assert.equal(generation.value.next,null)
  dispatch('seek',0)
  dispatch('seek',lesson.output.frames.length)
  assert.equal(generation.value.text,lesson.answer)
})
