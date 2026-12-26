// 教学参数由 JSON 提供，矩阵的每一行对应一个输出维度。
const twoDecimals = new Intl.NumberFormat('zh-CN', {
  useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2,
})
// The lesson matrices have at most four significant decimal places in the
// output. Remove floating-point noise only when displaying a number.
export function formatValue(value) {
  return twoDecimals.format(Math.abs(value) < 0.005 ? 0 : Number(value.toFixed(10)))
}

function linear(input, layer) {
  return layer.weights.map((row, i) =>
    row.reduce((sum, weight, j) => sum + weight * input[j], layer.bias[i]))
}

export function feedForward(ffn, position) {
  const input = ffn.contextByPosition[position]
  const expanded = linear(input, ffn.expand)
  const activated = expanded.map(x => Math.max(0, x))
  return [input, expanded, activated, linear(activated, ffn.project)]
}

export function validateLesson(lesson) {
  const { question, tokens, attention, embedding, ffn, output } = lesson
  const check = (valid, field) => {
    if (!valid) throw new Error('教学数据不符合约定 · ' + field)
  }
  const idSet = new Set()
  const vector = (row, size) => Array.isArray(row) && row.length === size && row.every(Number.isFinite)
  const percentages = (entries, key) => {
    check(entries.length && entries.every(item => Number.isInteger(item.weight) && item.weight >= 0)
      && entries.reduce((sum, item) => sum + item.weight, 0) === 100, key + ' 百分比')
  }

  function checkRanges(items, full) {
    let end = 0
    for (const item of items) {
      check(typeof item.itemId === 'string' && item.itemId && !idSet.has(item.itemId), 'itemId ' + item.itemId)
      idSet.add(item.itemId)
      check(Number.isInteger(item.start) && Number.isInteger(item.end) && item.start < item.end
        && item.end <= question.length && (full ? item.start === end : item.start >= end)
        && item.text === question.slice(item.start, item.end), '原文区间 ' + item.itemId)
      end = item.end
    }
    if (full) check(end === question.length, '原文覆盖')
  }

  check(lesson.dataType === 'teaching-demo' && question && tokens.length, '教学类型或原问句')
  checkRanges(tokens, true)
  checkRanges(attention.segments, false)
  const width = ffn.project.weights.length
  const hidden = ffn.expand.weights.length
  check(hidden > width && width > 0 && ffn.stages.length === 4, '前馈结构')
  for (const [layer, size] of [[ffn.expand, width], [ffn.project, hidden]]) {
    check(layer.weights.every(row => vector(row, size)) && vector(layer.bias, layer.weights.length), '前馈矩阵或偏置')
  }
  for (const [i, token] of tokens.entries()) {
    check(token.dataType === lesson.dataType && token.position === i && Number.isInteger(token.tokenId), token.itemId)
    check(vector(embedding.rows[token.tokenId], width), '嵌入行 ' + token.tokenId)
    check(vector(ffn.contextByPosition[i], width), '前馈输入 ' + i)
  }
  for (const id of [lesson.input.defaultItemId, embedding.itemId, ffn.itemId]) {
    check(tokens.some(t => t.itemId === id), '默认词元 ' + id)
  }
  const segments = attention.segments
  check(segments.some(s => s.itemId === attention.defaultItemId), '默认观察片段')
  for (const [index, target] of segments.entries()) {
    const row = attention.examples[target.itemId]
    check(row?.length === segments.length, '来源数量 ' + target.itemId)
    percentages(row, target.itemId)
    segments.forEach(({ itemId }, i) => {
      const source = row.find(item => item.sourceId === itemId)
      check(source && (i <= index || source.weight === 0), '来源或后文遮罩 ' + itemId)
    })
  }
  output.frames.forEach(({ candidates, selected }, i) => {
    percentages(candidates, '输出 ' + i)
    check(selected && candidates.some(c => c.text === selected && c.weight > 0)
      && new Set(candidates.map(c => c.text)).size === candidates.length, '输出候选 ' + i)
  })
  check(output.frames.length && output.frames.map(f => f.selected).join('') === lesson.answer, '预设回答')
}
