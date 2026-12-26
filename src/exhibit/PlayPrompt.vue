<script setup>
import { computed } from 'vue'

const props = defineProps({
  step: String,
  selected: String,
  tokenId: Number,
  expanded: Boolean,
  stage: Number,
  done: Boolean,
  measured: Boolean,
  hasWords: Boolean,
  foodSelected: Boolean,
  comparison: Object,
})
const punctuation = { '、': '顿号', '，': '逗号', '？': '问号' }
const cue = computed(() => {
  if (props.step === 'input') {
    const name = punctuation[props.selected]
    if (name) return ['找到了', name + '「' + props.selected + '」的编号是 ' + props.tokenId + '！']
    return ['找一找', '点一个「标点符号」，它也有编号吗？']
  }
  if (props.step === 'embedding') {
    if (!props.expanded) return ['查一查', '点蓝色标签，取出「' + props.selected + '」的数字卡。']
    const guide = props.comparison
    if (guide?.free) {
      return ['自由探索', guide.invite
        ? '随便点点看，也可以打开「拆解特写」。'
        : '挑个喜欢的词，看看它的数字卡吧！']
    }
    const word = guide?.target?.text
    if (guide?.comparisons === 1) {
      return ['再比一次', word ? '换成「' + word + '」，哪根柱子变了？' : '再点一个不同的词试试。']
    }
    return ['比一比', word ? '点「' + word + '」，和「' + props.selected + '」比一比。' : '选另一个词，哪根柱子变了？']
  }
  if (props.step === 'attention') {
    if (props.foodSelected) return ['看一看', '再点最后的提问，消失的线回来了吗？']
    return ['看一看', '点「番茄、鸡蛋和面条」，哪几条线不见了？']
  }
  if (props.step === 'ffn') {
    return ['试一试', [
      '点「展开」，数一数小球变多了吗？',
      props.measured ? '点「门控」，看看哪些数变小了。' : '点「激活」，橙色的小球变成了什么颜色？',
      '点「投影」，数数最后一排有几颗球。', '再点「输入」，看看第一排和最后一排。'
    ][props.stage]]
  }
  if (props.done) return ['换一换', props.measured ? '点「撤回」，换个词再接一次。' : '点接龙记录里的一个词，从那里重选。']
  if (props.hasWords) return ['接一接', '再选一个词，看看下一个会是谁。']
  return ['猜一猜', '哪根柱子最高？点下面的词，接着说！']
})
const paths = {
  input: 'M14.8 14.8 21 21 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M7 9q.7-2 3-2.6',
  embedding: 'M4 6l8-3 8 3-8 3z M4 11l8 3 8-3 M4 16l8 3 8-3',
  attention: 'M2 12Q12-3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  ffn: 'M3 7h6m4 0h8M3 17h10m4 0h4 M9 4v6h4V4z M13 14v6h4v-6z',
  output: 'M4 4h16v13H10l-5 4v-4H4z M8 9h8M8 13h5',
}
</script>

<template>
  <section class="task play-prompt" :class="{ found: cue[0] === '找到了', exploring: comparison?.free }"
    aria-live="polite" aria-atomic="true">
    <span class="cue-lead">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"
        stroke-linejoin="round" stroke-width="2.4" aria-hidden="true">
        <path :d="cue[0] === '找到了' ? 'M4 12l5 5L20 6' : paths[step]" />
      </svg>
      <b :key="cue[0]">{{ cue[0] }}</b>
    </span>
    <p><template v-for="(part, i) in cue[1].split(/「|」/)" :key="i"><strong v-if="i % 2">「{{ part }}」</strong><template v-else>{{ part }}</template></template></p>
  </section>
</template>
