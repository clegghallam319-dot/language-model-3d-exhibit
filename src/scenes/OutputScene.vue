<script setup>
import { computed, inject } from 'vue'
import GuidePrompt from './GuidePrompt.vue'
const inspector=inject('exhibitInspector',null)
const props = defineProps({ interaction: { type: Object, required: true }, showControls: Boolean })
const result = computed(() => props.interaction.generation.value)
const index = computed(() => props.interaction.state.generationIndex)
const hint = computed(() => {
  const { previous, next } = result.value
  if (!next) return '回答完成。点选下方词元，回到对应的一步。'
  if (props.interaction.state.isPlaying) return '高亮的是新接上的词元。下一轮候选也会更新。'
  if (!props.showControls) return '猜一猜，下一个词元会是什么？'
  if (!previous) return '点“接一块”，看回答怎样从第一个词元开始。'
  return '刚接上“' + previous.selected + '”。再点“接一块”，观察候选变化。'
})
</script>
<template>
  <div class="module-grid">
    <section class="stage output-stage">
      <GuidePrompt>{{ hint }}</GuidePrompt>
      <div class="output-text" aria-live="polite" :class="{finished: !result.next}">
        <span v-if="!index">等待第一个词元</span>
        <strong v-else data-testid="generated"><template v-for="(token,i) in result.generated" :key="i"><mark v-if="i === index-1">{{ token }}</mark><template v-else>{{ token }}</template></template></strong>
      </div>
      <div class="timeline" role="group" aria-label="回到已生成的某一步" :style="{'--count': result.total}">
        <button v-for="(frame,i) in interaction.lesson.output.frames" :key="i" type="button"
          :data-frame="i+1" :aria-current="i+1 === index ? 'step' : undefined" :disabled="i >= index"
          :aria-label="i < index ? '回到第 ' + (i + 1) + ' 步，' + frame.selected : '待生成'"
          @click="interaction.dispatch('seek', i+1)">{{ i < index ? frame.selected : '·' }}</button>
      </div>
      <p class="context" data-testid="context">上下文　<strong>原提问</strong>{{ index ? ' ＋ ' + result.text : '' }}</p>
      <slot />
    </section>
    <aside class="detail-panel" aria-live="polite">
      <template v-if="result.next">
        <h2>第 {{ index + 1 }} 个词元的候选</h2>
        <ul class="source-list">
          <li v-for="(candidate,i) in result.next.candidates" :key="candidate.text"
            :class="{ own: candidate.text === result.next.selected }" :data-candidate="candidate.text">
            <button v-if="inspector?.canInspect" class="probe" type="button"
              :aria-label="'查看候选「'+candidate.text+'」，概率 '+candidate.weight+'%'"
              :aria-pressed="inspector.activeIndex===i" @click="inspector.inspect(i)"></button>
            <span>{{ candidate.text }}</span>
            <div class="weight-track"><i :style="{width:candidate.weight + '%'}"></i></div>
            <b>{{ candidate.weight }}%</b>
          </li>
        </ul>
        <p>这一轮将接上<strong>“<span data-testid="next-token">{{ result.next.selected }}</span>”</strong>。它会加入上下文，参与下一轮预测。</p>
        <p class="note">这里按预设样例回放。生成概率代表接续的可能性，不能用来判断答案是否正确。</p>
      </template>
      <template v-else>
        <h2>从“{{ result.generated[0] }}”到最后的“{{ result.generated.at(-1) }}”</h2>
        <strong class="final-answer">{{ result.text }}</strong>
        <p>这句回答一共接了 {{ result.total }} 个词元，标点也算一个。每次都根据原提问和已经生成的内容继续预测。</p>
        <p class="note">想一想，如果把提问中的“面条”换成“米饭”，哪些候选可能跟着改变？</p>
      </template>
    </aside>
  </div>
</template>
