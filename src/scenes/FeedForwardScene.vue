<script setup>
import { computed } from 'vue'
import { formatValue } from '../state/lesson.js'
import GuidePrompt from './GuidePrompt.vue'
import VectorBars from './VectorBars.vue'

const props = defineProps({ interaction: { type: Object, required: true }, showControls: Boolean })
const item = computed(() => props.interaction.selected.value)
const stage = computed(() => props.interaction.state.stageIndex)
const values = computed(() => props.interaction.transforms.value)
const scale = computed(() => Math.max(1, ...values.value.flat().map(Math.abs)))
const format = row => '[' + row.map(formatValue).join(', ') + ']'
const labels = ['输入', '展开', '激活', '投影']
const hints = computed(() => {
  const [input, expanded] = values.value
  const count = expanded.filter(n => n < 0).length
  return [
    props.showControls && !props.interaction.state.isPlaying
      ? '点“走一步”，看看 ' + input.length + ' 个数怎样变多。'
      : '看看这 ' + input.length + ' 个数怎样变多。',
    '展开为 ' + expanded.length + ' 个数。哪些彩条在零线下方？',
    '有 ' + count + ' 个负数变成了 0。其他数变了吗？',
    '又是 ' + input.length + ' 个数了。点“输入”对比最初的数值。',
  ]
})
const descriptions = [
  '这里用预设向量表示汇集上下文之后的信息。每个位置都单独使用同一套计算规则。',
  '给每个输入数乘上各自的权重，再相加并加上偏置。换几组权重和偏置，就能得到更多数。',
  '这里的激活函数叫 ReLU。它让负数变成 0，保留正数和 0，给网络加入非线性变化。',
  '再次按权重组合这些数并加上偏置，得到与输入维度相同的新向量，方便后续继续处理。',
]
</script>
<template>
  <div class="module-grid">
    <section class="stage ffn-stage">
      <GuidePrompt>{{ hints[stage] }}</GuidePrompt>
      <div class="stages" role="group" aria-label="切换前馈计算阶段">
        <button v-for="(label, i) in labels" :key="label" type="button"
          :data-stage="i" :aria-pressed="stage === i" @click="interaction.dispatch('seek', i)">
          {{ label }}<small>{{ values[i].length }} 个数</small>
        </button>
      </div>
      <VectorBars :values="values[stage]" :scale="scale" />
      <slot />
    </section>
    <aside class="detail-panel">
      <h2>“{{ item.text }}”的{{ interaction.lesson.ffn.stages[stage] }}</h2>
      <div class="compare">
        <small>输入</small><b>{{ format(values[0]) }}</b>
        <small>当前</small><b data-testid="ffn-vector">{{ format(values[stage]) }}</b>
      </div>
      <p aria-live="polite">{{ descriptions[stage] }}</p>
    </aside>
  </div>
</template>
