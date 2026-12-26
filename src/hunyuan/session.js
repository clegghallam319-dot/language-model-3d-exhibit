import { computed, reactive, readonly } from 'vue'
import { initialPosition, rows, sample, tokens } from './input.js'

// Every question token belongs to exactly one of the four physical ports.
// The first two template tokens keep their own share in the readout.
const segments = [
  ['开头', 0, 1],
  ['食材', 2, 7],
  ['时间', 8, 8],
  ['提问', 9, 11],
].map(([name, first, last], i) => ({
  name, first, last, itemId: 'segment-' + i,
  text: tokens.slice(first, last + 1).map(t => t.text).join(''),
}))

const lesson = {
  tokens,
  input: { defaultItemId: tokens[initialPosition].itemId },
  embedding: { rows },
  attention: { segments },
}

// At each step follow the most likely measured token for the given prefix.
const first = sample.paths[1].choices[0]
const second = first.next[0]
export const exampleWords = [first, second, second.next[0]]

export function asPercent(p) {
  if (p > 0.99995 && p < 1) return '>99.99%'
  if (p < 0.00005 && p > 0) return '<0.01%'
  return (100 * p).toFixed(2) + '%'
}

export function createMeasuredSession(firstStep = 'input') {
  const ui = reactive({
    stepId: firstStep, position: initialPosition, vectorExpanded: false, stageIndex: 0,
    path: 1, selectedRanks: [], reviewAnswer: '',
    get selectedItemId() {
      return this.stepId === 'output' ? 'prefix-' + this.path : tokens[this.position].itemId
    },
    get generationIndex() { return this.selectedRanks.length },
  })
  const selected = computed(() => tokens[ui.position])
  const vector = computed(() => rows[selected.value.tokenId])
  const transforms = computed(() => {
    const { input, up, gated, output } = selected.value
    return [input, up, gated, output]
  })
  const attentionSources = computed(() => {
    const { weights, position } = selected.value
    return segments.map(part => {
      const sum = weights.slice(part.first, part.last + 1).reduce((a, b) => a + b, 0)
      return {
        ...part,
        selected: position >= part.first && position <= part.last,
        masked: part.first > position,
        weight: 100 * sum, label: asPercent(sum),
        fraction: sum,
      }
    })
  })
  const generation = computed(() => {
    const path = sample.paths[ui.path]
    let choices = path.choices
    const history = []
    for (const rank of ui.selectedRanks) {
      const choice = choices[rank]
      history.push(choice)
      if (choice.next) choices = choice.next
    }
    // On the last pick retain the actual final three bars. A model of a meal
    // would imply a complete answer even for a truncated or unrelated prefix.
    const finished = history.length > 0 && !history.at(-1).next
    const candidates = choices.map(item => ({
      text: item.text.replaceAll('\n', '↵'), weight: item.p * 100, label: asPercent(item.p),
    }))
    const marked = finished ? ui.selectedRanks.at(-1) : 0
    return {
      text: path.prefix + history.map(item => item.text).join(''),
      prefix: path.prefix, history, finished,
      next: { candidates, selected: candidates[marked].text },
      remainder: Math.max(0, 1 - choices.reduce((sum, v) => sum + v.p, 0)),
    }
  })

  function select(id) {
    const i = tokens.findIndex(t => t.itemId === id)
    const segment = segments.find(part => part.itemId === id)
    if (i < 0 && !segment) return false
    ui.position = segment ? segment.last : i
    return true
  }
  function pick(value) {
    if (ui.stepId === 'ffn') {
      if (!Number.isInteger(value) || value < 0 || value > 3) return false
      ui.stageIndex = value
    } else if (ui.stepId === 'output') {
      const current = generation.value
      if (current.finished) return false
      const rank = current.next.candidates.findIndex(c => c.text === value)
      if (rank < 0) return false
      ui.selectedRanks.push(rank)
    } else {
      if (!select(value)) return false
      if (ui.stepId === 'embedding') ui.vectorExpanded = true
    }
    return true
  }
  function changePath(index) {
    if (!Number.isInteger(index) || !sample.paths[index]) return false
    ui.selectedRanks = []
    ui.path = index
    return true
  }
  function reset(review = false) {
    ui.reviewAnswer = review ? generation.value.text : ''
    ui.stepId = 'intro'
    ui.position = initialPosition
    ui.vectorExpanded = false
    ui.stageIndex = 0
    changePath(1)
  }
  function dispatch(type, value) {
    if (type === 'set-step') {
      if (ui.stepId === value) return
      if (value === 'attention' && ui.stepId === 'intro') ui.position = tokens.length - 1
      ui.stepId = value
      if (value === 'embedding') ui.vectorExpanded = false
      if (value === 'ffn') ui.stageIndex = 0
      if (value === 'output') changePath(1)
    }
    if (type === 'select-item') return select(value)
    if (type === 'seek') return pick(value)
    if (type === 'toggle-vector') ui.vectorExpanded = !ui.vectorExpanded
    if (type === 'step-back') ui.selectedRanks.pop()
  }
  return {
    measured: true, lesson, sample, state: readonly(ui),
    formatVector: n => n !== 0 && Math.abs(n) < 0.000005 ? n.toExponential(1) : n.toFixed(5),
    stepItems: computed(() => tokens), selected, vector, transforms, attentionSources, generation,
    dispatch, pick, select, changePath, reset,
  }
}
