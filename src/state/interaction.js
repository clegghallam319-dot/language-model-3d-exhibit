import { computed, getCurrentScope, onScopeDispose, reactive, readonly } from 'vue'
import { feedForward, validateLesson } from './lesson.js'

export const steps = Object.freeze([
  { id: 'input', name: 'Token 输入', label: '拆句子', detail: '一句话能拆成几张卡片？' },
  { id: 'embedding', name: '词元嵌入', label: '找数字', detail: 'AI 怎么把文字变成数字？' },
  { id: 'attention', name: '注意力机制', label: '找线索', detail: '读到这里，哪些话能帮上忙？' },
  { id: 'ffn', name: '前馈网络', label: '变数字', detail: '这些数字还会怎么变？' },
  { id: 'output', name: '输出预测与回看', label: '接着说', detail: 'AI 怎么一步步拼出回答？' },
])

export function createInteraction(lesson, { interval = 1550 } = {}) {
  validateLesson(lesson)
  const { tokens, attention, ffn, output } = lesson
  const items = { input: tokens, embedding: tokens, attention: attention.segments, ffn: tokens }
  const defaults = {
    input: lesson.input.defaultItemId,
    embedding: lesson.embedding.itemId,
    ffn: ffn.itemId,
    attention: attention.defaultItemId,
  }
  const current = reactive({
    stepId: 'intro', selectedItemId: null, isPlaying: false, generationIndex: 0,
    stageIndex: 0, vectorExpanded: true,
  })
  let timer = null
  let lastTokenId = null
  const stepItems = computed(() => items[current.stepId] ?? [])
  const selected = computed(() => stepItems.value.find(item => item.itemId === current.selectedItemId) ?? null)
  const questionParts = computed(() => splitQuestion(lesson.question, stepItems.value, current.selectedItemId))
  const vector = computed(() => current.stepId === 'embedding' ? lesson.embedding.rows[selected.value.tokenId] : [])
  const attentionSources = computed(() => {
    if (current.stepId !== 'attention') return []
    const example = attention.examples[current.selectedItemId]
    const target = attention.segments.findIndex(s => s.itemId === current.selectedItemId)
    return attention.segments.map((segment, index) => ({
      ...segment, selected: index === target, masked: index > target,
      weight: example.find(entry => entry.sourceId === segment.itemId).weight,
    }))
  })
  const transforms = computed(() => current.stepId === 'ffn' ? feedForward(ffn, selected.value.position) : [])
  const generation = computed(() => {
    const frames = output.frames
    const generated = frames.slice(0, current.generationIndex).map(frame => frame.selected)
    const text = generated.join('')
    return {
      generated, text, context: lesson.question + text,
      previous: frames[current.generationIndex - 1] ?? null,
      next: frames[current.generationIndex] ?? null, total: frames.length,
    }
  })
  const progress = computed(() => {
    if (current.stepId === 'ffn') return { index: current.stageIndex, max: ffn.stages.length - 1 }
    if (current.stepId === 'output') return { index: current.generationIndex, max: output.frames.length }
    return null
  })

  function pause() {
    clearTimeout(timer)
    timer = null
    current.isPlaying = false
    return true
  }

  function setStep(id) {
    if (id !== 'intro' && !steps.some(step => step.id === id)) return false
    pause()
    if (current.stepId === id) return true
    if (id === 'intro') {
      current.generationIndex = 0
      lastTokenId = null
    }
    current.stageIndex = 0
    current.vectorExpanded = true
    current.stepId = id
    current.selectedItemId = items[id] === tokens ? lastTokenId ?? defaults[id] : defaults[id] ?? null
    return true
  }

  function selectItem(itemId) {
    if (!stepItems.value.some(item => item.itemId === itemId)) return false
    pause()
    current.stageIndex = 0
    current.vectorExpanded = true
    current.selectedItemId = itemId
    if (stepItems.value === tokens) lastTokenId = itemId
    return true
  }

  function reset() {
    pause()
    current.generationIndex = 0
    current.stageIndex = 0
    current.vectorExpanded = true
    current.selectedItemId = defaults[current.stepId] ?? null
    if (stepItems.value === tokens || current.stepId === 'intro') lastTokenId = current.selectedItemId
    return true
  }

  function seek(index) {
    if (!progress.value || !Number.isInteger(index) || index < 0 || index > progress.value.max) return false
    if (current.stepId === 'ffn') current.stageIndex = index
    else current.generationIndex = index
    if (index === progress.value.max) pause()
    return true
  }

  function tick() {
    if (!current.isPlaying || !progress.value) return
    seek(progress.value.index + 1)
    if (current.isPlaying) timer = setTimeout(tick, interval)
  }

  function play(replay) {
    if (!progress.value) return false
    if (replay) {
      pause()
      seek(0)
    }
    if (current.isPlaying || progress.value.index >= progress.value.max) return false
    current.isPlaying = true
    timer = setTimeout(tick, interval)
    return true
  }

  function dispatch(type, payload) {
    switch (type) {
      case 'set-step': return setStep(payload)
      case 'select-item': return selectItem(payload)
      case 'reset': return reset()
      case 'toggle-vector':
        if (current.stepId !== 'embedding') return false
        current.vectorExpanded = !current.vectorExpanded
        return true
      case 'play': return play(false)
      case 'replay': return play(true)
      case 'pause': return pause()
      case 'step-forward':
      case 'step-back':
      case 'seek': {
        if (!progress.value) return false
        const index = type === 'seek' ? payload : progress.value.index + (type === 'step-forward' ? 1 : -1)
        if (!seek(index)) return false
        return pause()
      }
      default: return false
    }
  }

  if (getCurrentScope()) onScopeDispose(pause)
  return {
    lesson, state: readonly(current), dispatch, stepItems, selected, questionParts,
    attentionSources, vector, transforms, generation, progress, dispose: pause,
  }
}

export function splitQuestion(question, items, selectedId) {
  const parts = []
  let end = 0
  for (const item of items) {
    if (item.start > end) parts.push({ text: question.slice(end, item.start) })
    parts.push({ text: question.slice(item.start, item.end), itemId: item.itemId, active: item.itemId === selectedId })
    end = item.end
  }
  if (end < question.length) parts.push({ text: question.slice(end) })
  return parts
}

export function highlightRange(question, item) {
  if (!item) return [{ text: question, active: false }]
  return [
    { text: question.slice(0, item.start), active: false },
    { text: question.slice(item.start, item.end), active: true },
    { text: question.slice(item.end), active: false },
  ]
}
