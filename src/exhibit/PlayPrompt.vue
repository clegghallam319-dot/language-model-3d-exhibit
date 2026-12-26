<script setup>
import { computed } from 'vue'

const props = defineProps({
  step: String,
  selected: String,
  tokenId: Number,
  expanded: Boolean,
  stage: Number,
  readingStep: Number,
  strongest: Object,
  generation: Object,
  comparison: Object,
})
const punctuation = { '、': '顿号', '，': '逗号', '？': '问号' }
// Give one action and one thing to notice in the result panel.
const cue = computed(() => {
  if (props.step === 'input') {
    const name = punctuation[props.selected]
    if (name) return ['找到了', '', name + '「' + props.selected + '」的编号是 ' + props.tokenId + '！']
    return ['找一找', '点一个「标点符号」。', '它也有编号吗？']
  }
  if (props.step === 'embedding') {
    if (!props.expanded) return ['查一查', '点蓝色标签。', '「' + props.selected + '」的数字卡里有什么？']
    const guide = props.comparison
    if (guide?.free) return ['自由探索', guide.invite ? '也可以打开「拆解特写」。' : '再换个词试试。', '四个数里，哪一个变了？']
    const word = guide?.target?.text
    return [guide?.comparisons === 1 ? '再比一次' : '比一比',
      word ? '点「' + word + '」。' : '再点一个词。', '哪根彩条变长了？']
  }
  if (props.step === 'attention') {
    const next = ['先点「家里有」。', '再点「番茄、鸡蛋和面条」。', '点「晚饭」。', '点「可以做什么？」。']
    const i = props.readingStep
    if (!i) return ['第 1 段', next[0], '哪几段还没读到？']
    const { name, label } = props.strongest
    if (i === 4 && props.selected !== '？')
      return ['再看看', '', '读到「' + props.selected + '」时，橙条「' + name + '」占 ' + label + '。']
    if (i === 4) return ['读完啦', '',
      '四段里「' + name + '」分到的注意力最多，橙条占 ' + label + '。']
    return ['第 ' + (i + 1) + ' 段', next[i], '橙条「' + name + '」占 ' + label + '。']
  }
  if (props.step === 'ffn') {
    return [
      ['试一试', '点「展开」。', '数字从几个变成了几个？'],
      ['试一试', '点「门控」。', '哪几个数变小了？'],
      ['试一试', '点「投影」。', '数字卡变回了几格？'],
      ['投影完成', '接着点「进入输出预测」。', '数字卡又变回 1024 格了。'],
    ][props.stage]
  }
  const g = props.generation
  const top = g.next.candidates[0]
  if (g.complete) {
    const last = g.next.chosen
    return ['接好啦', '', '第三张卡上，「' + last.name + '」的概率是 ' + last.label + '。']
  }
  if (g.finished) return g.hasPeriod
    ? ['收个尾', '点「换成句号」。', '第三张卡会跟着变。']
    : ['看一看', '点「看完整例句」。', '这三步接了哪些词？']
  if (g.hasPeriod) return ['收个尾', '点「句号」说完这句话。',
    '「' + top.name + '」排第一，概率是 ' + top.label + '。']
  if (g.history.length) return ['接一接', '再选一个词。', '现在「' + top.name + '」排第一，概率是 ' + top.label + '。']
  return ['猜一猜', '点下面的词，接着说！', '红条对应哪个词？']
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
  <section class="task play-prompt" :class="{ found: ['找到了','读完啦','投影完成','接好啦'].includes(cue[0]), exploring: comparison?.free }"
    aria-live="polite" aria-atomic="true">
    <span class="cue-lead">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"
        stroke-linejoin="round" stroke-width="2.4" aria-hidden="true">
        <path :d="cue[0] === '找到了' ? 'M4 12l5 5L20 6' : paths[step]" />
      </svg>
      <b :key="cue[0]">{{ cue[0] }}</b>
    </span>
    <p>
      <span v-if="cue[1]" class="cue-action"><template v-for="(part,i) in cue[1].split(/「|」/)" :key="i"><strong v-if="i % 2">「{{ part }}」</strong><template v-else>{{ part }}</template></template></span>
      <span v-if="cue[2]" class="cue-result"><strong class="cue-direction">看<span class="cue-right">右边</span><span class="cue-below">下方</span></strong>，{{ cue[2] }}</span>
    </p>
  </section>
</template>
