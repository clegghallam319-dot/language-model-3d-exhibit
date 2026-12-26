// Slider stops and narration use the same coordinate, including when scrubbing backwards.
export const stops = [28, 63, 100]
export const beat = 3100
export const duration = stops.length * beat
export const phaseAt = (percent) => (percent <= stops[0] ? 0 : percent <= stops[1] ? 1 : 2)
export function amountAt(ms) {
  const i = Math.min(2, Math.floor(ms / beat))
  const x = Math.min(1, (ms - i * beat) / 1420)
  const start = i ? stops[i - 1] : 0
  return start + (stops[i] - start) * x * x * (3 - 2 * x)
}

// Use the same index in the lesson chart, narration, focus ring and camera.
export function focusIndex(session, phase, chosen) {
  const { stepId, vectorExpanded } = session.state
  if (stepId === 'attention' && phase === 1 && chosen != null) return chosen
  if (stepId === 'embedding' && vectorExpanded && phase === 2) {
    const row = session.vector.value
    return chosen ?? row.reduce((best, n, i) => (Math.abs(n) > Math.abs(row[best]) ? i : best), 0)
  }
  if (stepId === 'ffn' && phase === 1)
    return (
      chosen ??
      Math.max(
        0,
        session.transforms.value[1].findIndex((n) => n < 0),
      )
    )
  if (stepId === 'output' && phase === 1) {
    const frame = session.generation.value.next
    if (frame) return chosen ?? frame.candidates.findIndex((c) => c.text === frame.selected)
  }
  return null
}

export function narration(session, inspectWeight = false, index = null) {
  const item = session.selected.value
  switch (session.state.stepId) {
    case 'input':
      return [
        ['分词', '分词器把提问拆成 ' + session.lesson.tokens.length + ' 块，连问号也单独占一块。'],
        ['查编号', '词表像一本花名册，「' + item.text + '」的学号是 ' + item.tokenId + '。'],
        [
          '排排队',
          '「' + item.text + '」排第 ' + (item.position + 1) + ' 个。换个位置，学号还是 ' + item.tokenId + '。',
        ],
      ]
    case 'embedding': {
      const numbers = session.vector.value
      if (!session.state.vectorExpanded)
        return [
          ['定位', '编号 ' + item.tokenId + ' 对应「' + item.text + '」。'],
          ['取向量', '数值暂时收起。点“查找编号”或重播拆解，就能重新看到这组数。'],
          ['读数值', '展开后，蓝柱表示正数，橙柱表示负数。'],
        ]
      return [
        ['定位', '拿「' + item.text + '」的编号 ' + item.tokenId + ' 去查嵌入表，找到对应的一行。'],
        ['取向量', '数字卡上有 1024 个数，这里放大看前 4 个。蓝柱是正数，橙柱是负数。'],
        [
          '读数值',
          index == null
            ? '按从左到右读数。透明板表示零，柱子越长，绝对值越大。'
            : '第 ' +
              (index + 1) +
              ' 个数是 ' +
              session.formatVector(numbers[index]) +
              '，' +
              (numbers[index] < 0
                ? '从零面向下延伸。'
                : numbers[index] > 0
                  ? '从零面向上延伸。'
                  : '落在零面上。') +
              '点另一根彩条，看看数字怎么变。',
        ],
      ]
    }
    case 'attention': {
      const sources = session.attentionSources.value
      const count = sources.filter(s => s.masked).length
      const strongest = sources.reduce((a, b) => a.weight >= b.weight ? a : b)
      const part = sources[index] ?? (inspectWeight ? sources.find(s => s.selected) : strongest)
      return [
        ['看范围', count ? session.reading.value.title + '，后面 ' + count + ' 段还不能看。' : '这四段都已经读到了。点前面的词，试试遮住后文。'],
        ['分权重', session.reading.value.title + '时，分给「' + part.name + '」这一段的注意力是 ' + part.label + '。'],
        ['汇集', '把读过的线索合在一起。问题前的“对话开始”和“你来提问”两张小纸条也分到了一份。'],
      ]
    }
    case 'ffn': {
      const [, up, gated] = session.transforms.value
      return [
        ['展开', '处理「' + item.text + '」这张数字卡，把 1024 个数搭配成 3584 个。画面里选取了前 6 个。'],
        ['门控', index == null ? '每个数都乘上自己的门控值，可以变大、变小，也可能变号。' :
          '看第 ' + (index + 1) + ' 个数，门控把 ' + session.formatVector(up[index]) + ' 变成了 ' + session.formatVector(gated[index]) + '。'],
        ['投影', '数字卡又变回 1024 格。后面的层接着加工，下一步去看 AI 怎么猜词。'],
      ]
    }
    case 'output': {
      const { next, finished } = session.generation.value
      const candidate = next.candidates[index ?? 0]
      return [
        ['列候选', '根据提问和已有的回答，混元给整个词表算出概率。这里展示排在前三的词元。'],
        ['比概率', '这一轮接上「' + (candidate.name ?? candidate.text) + '」的概率是 ' + candidate.label + '。其他词元的概率也算在总数里。'],
        ['接回去', finished ? '最后选了「' + (next.chosen?.name ?? next.selected) + '」。点撤回，换个词再试试。' :
          '排第一的是「' + (next.chosen?.name ?? next.selected) + '」。你也能选另外两块，看看下一轮有什么变化。'],
      ]
    }
    default:
      return []
  }
}
