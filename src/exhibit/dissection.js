import { percent } from '../state/probability.js'
import { formatValue } from '../state/lesson.js'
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
        ['查编号', '查词表得到「' + item.text + '」的编号 ' + item.tokenId + '。相同词元共用一个编号。'],
        [
          '标位置',
          '下层记录顺序。从 0 数起，「' +
            item.text +
            '」在位置 ' +
            item.position +
            '，排第 ' +
            (item.position + 1) +
            '。',
        ],
      ]
    case 'embedding': {
      const numbers = session.vector.value
      if (!session.state.vectorExpanded)
        return [
          ['定位', '编号 ' + item.tokenId + ' 对应「' + item.text + '」。'],
          ['取向量', '数值暂时收起。点“看彩条”或重播拆解，就能重新看到这组数。'],
          ['读数值', '展开后，蓝柱表示正数，橙柱表示负数。'],
        ]
      return [
        ['定位', '拿「' + item.text + '」的编号 ' + item.tokenId + ' 去查嵌入表，找到对应的一行。'],
        ['取向量', '升起的一列展示这一行的 ' + numbers.length + ' 个数。蓝柱为正，橙柱为负。'],
        [
          '读数值',
          index == null
            ? '按从左到右读数。透明板表示零，柱子越长，绝对值越大。'
            : '第 ' +
              (index + 1) +
              ' 个数是 ' +
              formatValue(numbers[index]) +
              '，' +
              (numbers[index] < 0
                ? '从零面向下延伸。'
                : numbers[index] > 0
                  ? '从零面向上延伸。'
                  : '落在零面上。') +
              '点其他彩条试试。',
        ],
      ]
    }
    case 'attention': {
      const sources = session.attentionSources.value
      const count = sources.filter((s) => s.masked).length
      const strongest = sources.reduce((a, b) => (a.weight >= b.weight ? a : b))
      return [
        [
          '看范围',
          count
            ? '只看当前位置和前文。后面 ' + count + ' 段被遮住，权重为零。'
            : '已读到最后一段，四段都能参考。点前面的片段试试遮罩。',
        ],
        [
          '分权重',
          index != null
            ? '读到「' +
              item.text +
              '」，给「' +
              sources[index].text +
              '」分配了 ' +
              sources[index].weight +
              '% 的注意力。'
            : inspectWeight
              ? '读到「' +
                item.text +
                '」时，它自身占 ' +
                sources.find((s) => s.selected).weight +
                '%。仅当前位置和前文参与计算。'
              : '亮弧越长、连线越粗，权重越大。「' + strongest.text + '」占 ' + strongest.weight + '%。',
        ],
        ['汇集', '把可见片段的值向量分别乘以权重，再相加，得到当前位置的结果。'],
      ]
    }
    case 'ffn': {
      const [, expanded] = session.transforms.value
      const negative = expanded.filter((n) => n < 0).length
      return [
        ['展开', '只处理「' + item.text + '」所在的位置。第一组线把 4 个输入变成 6 个数。'],
        [
          '激活',
          index != null
            ? '第 ' +
              (index + 1) +
              ' 个数是 ' +
              formatValue(expanded[index]) +
              '。' +
              (expanded[index] < 0 ? 'ReLU 把负数变成 0。' : 'ReLU 保留非负数，数值不变。') +
              '点表格比较其他数。'
            : negative
              ? '沿平行线逐项比较，ReLU 把 ' + negative + ' 个负数变为零，保留正数。'
              : 'ReLU 把负数变为零。这一组没有负数，所以数值保持不变。',
        ],
        ['投影', '最后一组线重新组合这 6 个数，输出 4 个数，维度和输入相同。'],
      ]
    }
    case 'output': {
      const frame = session.generation.value.next
      if (!frame)
        return [
          ['结束', '生成了 ' + session.generation.value.generated.length + ' 个词元，最后一个是结束标点。'],
          ['回看', '每一步都把已生成的文字接回上下文，再预测下一块。'],
          ['看整句', '菜品是回答的视觉示意。点生成路径中的词元，回到那一步重新选。'],
        ]
      return [
        ['列候选', '根据提问和已生成的文字，预测接下来可能出现的词元。'],
        [
          '比概率',
          index == null
            ? '长刻度间隔 10 个百分点。柱越高，示例概率越大。'
            : '「' +
              frame.candidates[index].text +
              '」的示例概率为 ' +
              percent(frame.candidates[index]) +
              '。长刻度间隔 10 个百分点。',
        ],
        ['接回去', '本轮「' + frame.selected + '」概率最高。任选一个词元接回原句，再预测下一块。'],
      ]
    }
    default:
      return []
  }
}
