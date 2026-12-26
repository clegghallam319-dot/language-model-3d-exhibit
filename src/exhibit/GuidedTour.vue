<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ModelViewer from './ModelViewer.vue'
import Icon from './Icon.vue'
import { steps } from '../state/interaction.js'
import { formatValue } from '../state/lesson.js'

const props = defineProps({ motion: Boolean, interaction: { type: Object, required: true } })
const emit = defineEmits(['explore', 'exit'])
const session = props.interaction
const { lesson, dispatch, state } = session
const egg = lesson.tokens.find((t) => t.itemId === lesson.guide.input[0])
const parts = lesson.attention.segments
const food = parts[1]
const last = parts.at(-1)
const frames = lesson.output.frames
const scenes = [
  {
    id: 'input',
    item: egg,
    split: 22,
    seconds: 5,
    title: '先把问题拆小',
    text: '模型先把句子切成一串词元。看看卡片上的字，连问号也可以单独占一张。',
  },
  {
    id: 'input',
    item: egg,
    split: 100,
    seconds: 6,
    title: '编号和位置有何不同？',
    text: '上层卡片的编号用来认出词元。下层记录它在句子里的位置，从 0 开始数。',
  },
  {
    id: 'embedding',
    item: egg,
    split: 100,
    seconds: 6,
    title: '用编号查一行数',
    text: '嵌入表给每个编号配了一组数，这组数叫向量。蓝柱向上是正数，橙柱向下是负数。',
  },
  {
    id: 'attention',
    item: last,
    split: 100,
    seconds: 7,
    title: '哪些内容能帮上忙？',
    text: '读到最后一段时，四段都能参与。沿连线把各段的信息乘以对应比例，再加起来。这里用四个片段简化演示。',
  },
  {
    id: 'attention',
    item: food,
    split: 28,
    seconds: 6,
    title: '为什么少了两条线？',
    text: '把观察位置移回食材这一段。后面的两段此时不可见，权重降到零。这叫因果遮罩。',
  },
  {
    id: 'ffn',
    item: egg,
    stage: 1,
    split: 28,
    seconds: 6,
    title: '把向量展开',
    text: '前馈网络在每个位置使用同一套规则。用一组新示例看，第一次线性变换把 4 个数重新组合成 6 个数。',
  },
  {
    id: 'ffn',
    item: egg,
    stage: 2,
    split: 63,
    seconds: 5,
    title: '负数变成了零',
    text: '这一步用 ReLU 激活函数。顺着橙色节点的连线看，负数变成了灰色的零，正数保持不变。',
  },
  {
    id: 'ffn',
    item: egg,
    stage: 3,
    split: 100,
    seconds: 5,
    title: '回到原来的维度',
    text: '第二次线性变换把 6 个数投影回 4 个数。数的个数和开始时一样，表示的内容已经更新。',
  },
  {
    id: 'output',
    split: 62,
    seconds: frames.length * 1.5,
    title: '一次只接一个词元',
    text: '每轮把蓝色的候选接到回答末尾。下一轮会把问题和刚生成的内容一起考虑。概率表示接续的可能性。',
  },
  {
    id: 'output',
    split: 100,
    seconds: 6,
    title: '一碗面就这样出现了',
    text: '连最后的句号也是一个词元。模型生成的是文字，拆开的这碗面展示了文字描述的内容。',
  },
]
const duration = scenes.reduce((n, s) => n + s.seconds, 0)
const index = ref(0)
const scene = computed(() => scenes[index.value])
const stageNumber = computed(() => steps.findIndex((s) => s.id === scene.value.id) + 1)
const playing = ref(true)
const ready = ref(false)
const elapsed = ref(0)
const complete = computed(() => index.value === scenes.length - 1 && elapsed.value >= scene.value.seconds)
const clock = computed(() =>
  Math.floor(scenes.slice(0, index.value).reduce((n, s) => n + s.seconds, elapsed.value)),
)
const format = (seconds) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
const title = ref()
const model = ref()
let timer = 0
let previous = 0

function enter(i) {
  index.value = i
  elapsed.value = 0
  const cue = scenes[i]
  if (state.stepId !== cue.id) model.value?.prepare(cue.id)
  dispatch('set-step', cue.id)
  if (cue.item) dispatch('select-item', cue.item.itemId)
  if (cue.stage !== undefined) dispatch('seek', cue.stage)
  if (cue.id === 'output') dispatch('seek', i === scenes.length - 1 ? frames.length : 0)
  previous = performance.now()
}
function tick() {
  if (!playing.value || !ready.value) return
  const now = performance.now()
  elapsed.value = Math.min(scene.value.seconds, elapsed.value + (now - previous) / 1000)
  previous = now
  if (complete.value) return pause()
  if (elapsed.value >= scene.value.seconds) return enter(index.value + 1)
  if (scene.value.id === 'output' && index.value < scenes.length - 1) {
    const target = Math.floor(elapsed.value / 1.5)
    if (state.generationIndex !== target) dispatch('seek', target)
  }
}
function loaded() {
  ready.value = true
  previous = performance.now()
}
function pause() {
  playing.value = false
}
function go(i) {
  pause()
  enter(Math.max(0, Math.min(scenes.length - 1, i)))
}
function toggle() {
  if (complete.value) enter(0)
  previous = performance.now()
  playing.value = !playing.value
}
function visibility() {
  if (document.hidden) pause()
}
function keydown(e) {
  if (document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.key === 'Escape') emit('exit')
  if (e.defaultPrevented) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    go(index.value + (e.key === 'ArrowLeft' ? -1 : 1))
  } else if (e.code === 'Space' && !e.target.closest('button')) {
    e.preventDefault()
    toggle()
  }
}
onMounted(() => {
  title.value.focus({ preventScroll: true })
  timer = window.setInterval(tick, 80)
  document.addEventListener('visibilitychange', visibility)
  document.addEventListener('keydown', keydown)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', visibility)
  document.removeEventListener('keydown', keydown)
})
enter(0)
defineExpose({ pause })
</script>

<template>
  <main class="tour" :data-cue="index" :data-playing="playing">
    <div class="tour-stage">
      <section class="tour-script" aria-live="polite">
        <p class="tour-step">
          <span>0{{ stageNumber }}</span> {{ steps[stageNumber - 1].name }}
        </p>
        <h1 tabindex="-1" ref="title">{{ scene.title }}</h1>
        <p class="tour-line">{{ scene.text }}</p>
        <div class="tour-example">
          <template v-if="index === 0"
            ><span v-for="t in lesson.tokens" :key="t.itemId" :class="{ chosen: t === egg }">{{
              t.text
            }}</span></template
          >
          <template v-else-if="index === 1"
            ><span class="chosen">{{ egg.text }}</span
            ><span>编号 {{ egg.tokenId }}</span
            ><span>位置 {{ egg.position }}</span></template
          >
          <template v-else-if="index === 2"
            ><span class="chosen">{{ egg.tokenId }}</span
            ><Icon name="arrow" /><span
              v-for="(v, i) in session.vector.value"
              :key="i"
              :class="{ negative: v < 0 }"
              >{{ formatValue(v) }}</span
            ></template
          >
          <template v-else-if="scene.id === 'attention'">
            <div class="tour-sources">
              <div
                v-for="s in session.attentionSources.value"
                :key="s.itemId"
                :class="{ chosen: s.selected, muted: s.masked }"
              >
                <span>{{ s.text }}</span><b>{{ s.weight }}%</b>
              </div>
            </div>
          </template>
          <template v-else-if="scene.id === 'ffn'"
            ><span
              v-for="(v, i) in session.transforms.value[state.stageIndex]"
              :key="i"
              :class="{ negative: v < 0, neutral: v === 0 }"
              >{{ formatValue(v) }}</span
            ></template
          >
          <template v-else
            ><span v-if="!state.generationIndex">第一个词元会是什么？</span
            ><span
              v-for="(word, i) in session.generation.value.generated"
              :key="i"
              :class="{ chosen: i === state.generationIndex - 1 }"
              >{{ word }}</span
            ></template
          >
        </div>
      </section>
      <ModelViewer
        ref="model"
        :motion="motion"
        :interaction="interaction"
        :tour-split="scene.split"
        @available="loaded"
        @manipulate="pause"
      />
    </div>
    <div class="tour-tools">
      <button class="tour-play" @click="toggle">
        <Icon :name="complete ? 'reset' : playing ? 'pause' : 'play'" />{{
          complete ? '重播' : playing ? '暂停' : '继续'
        }}
      </button>
      <button aria-label="上一幕" :disabled="index === 0" @click="go(index - 1)"><Icon name="back" /></button>
      <div class="ruler" role="group" aria-label="跳转到导览片段">
        <button
          v-for="(cue, i) in scenes"
          :key="i"
          @click="go(i)"
          :title="cue.title"
          :aria-label="cue.title"
          :aria-current="index === i ? 'step' : undefined"
        >
          <i
            :style="{
              '--percent': (i < index ? 100 : i === index ? (elapsed / cue.seconds) * 100 : 0) + '%',
            }"
          />
        </button>
      </div>
      <button aria-label="下一幕" :disabled="index === scenes.length - 1" @click="go(index + 1)">
        <Icon name="arrow" />
      </button>
      <span class="tour-time">{{ format(clock) }} / {{ format(duration) }}</span>
      <button class="tour-takeover" @click="emit('explore')">自己试试 <Icon name="chevron" /></button>
    </div>
  </main>
</template>

<style>
.hero-actions,
.tour-tools,
.tour-tools button,
.tour-entry,
.tour-step,
.tour-example,
.ruler {
  display: flex;
  align-items: center;
}
.hero-actions {
  gap: clamp(15px, 2.1vw, 42px);
  margin-top: clamp(31px, 5vh, 64px);
}
.hero-actions .start {
  margin: 0;
}
.tour-entry {
  gap: 0.58em;
  color: #284675;
  font-size: clamp(15px, 1.1vw, 20px);
  font-weight: 600;
  min-height: 45px;
  white-space: nowrap;
}
.tour-entry .icon {
  width: 1.6em;
  height: 1.6em;
  border: 1.5px solid #6b89ba;
  border-radius: 50%;
  padding: 4px 3px 4px 5px;
}
.tour-entry:hover {
  color: #145af6;
}
.tour-entry:hover .icon {
  border-color: currentColor;
  background: #e3edff;
}
.tour {
  width: min(91vw, 1550px);
  margin: auto;
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-top: 2vh;
}
.tour-stage {
  display: grid;
  grid-template-columns: minmax(350px, 37%) 1fr;
  gap: 3vw;
  flex: 1;
}
.tour-stage .viewer {
  min-height: 420px;
}
.tour-script {
  padding-left: 2vw;
  align-self: center;
}
.tour-step {
  color: #1657ce;
  font-size: clamp(16px, 1.3vw, 23px);
  font-weight: 600;
  gap: 13px;
}
.tour-step span {
  font-weight: 750;
  font-size: 1.4em;
}
.tour-script h1 {
  font-size: clamp(35px, 3.45vw, 62px);
  letter-spacing: -0.035em;
  line-height: 1.26;
  margin: 20px 0;
  text-wrap: balance;
}
.tour-line {
  font-size: clamp(17px, 1.4vw, 24px);
  line-height: 1.85;
  color: #405b80;
}
.tour-example {
  min-height: 56px;
  margin-top: 28px;
  flex-wrap: wrap;
  gap: 6px;
  font-size: clamp(15px, 1.14vw, 21px);
  font-variant-numeric: tabular-nums;
}
.tour-example > span {
  padding: 0.56em 0.6em;
  border-radius: 9px;
  color: #154498;
  background: #fff;
  font-weight: 650;
  box-shadow: 0 3px 10px #3668ac12;
}
.tour-example .negative {
  color: #b34706;
  background: #ffebd9;
}
.tour-example .neutral,
.tour-example .muted {
  color: #4f617c;
  background: #dce5f0;
}
.tour-sources {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  width: 100%;
}
.tour-sources > div {
  border-radius: 10px;
  background: white;
  padding: 11px 13px;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: #234477;
  font-size: 0.94em;
}
.tour-example .chosen {
  background: #155dfb;
  color: white;
}
.tour-tools {
  border: 1px solid white;
  background: #fff;
  box-shadow: 0 8px 30px #29549f0e;
  padding: 12px 17px;
  border-radius: 20px;
  gap: 15px;
}
.tour-tools button {
  font-weight: 600;
  gap: 7px;
  justify-content: center;
  min-height: 42px;
  min-width: 40px;
  white-space: nowrap;
  border-radius: 12px;
}
.tour-tools button:hover:enabled {
  color: #155dfb;
  background: #edf4ff;
}
.tour-tools .tour-play {
  background: #155dfb;
  color: white;
  padding: 0 17px;
}
.tour-tools .tour-takeover {
  color: #1659dc;
  padding: 0 10px;
}
.tour-tools .icon {
  width: 19px;
  height: 19px;
}
.tour-time {
  color: #455e84;
  font-size: 14px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.ruler {
  flex: 1;
}
.ruler button {
  min-width: 0;
  flex: 1;
  padding: 0 2px;
}
.ruler i {
  height: 6px;
  border-radius: 7px;
  display: block;
  width: 100%;
  background: linear-gradient(to right, #155dfb var(--percent), #e1e9f6 var(--percent));
}
.ruler button:hover i {
  background: #6da3ff;
}
.ruler button[aria-current] i {
  box-shadow: 0 0 0 2px #aac6fe;
}
@media (max-width: 760px), (max-width: 1024px) and (orientation: portrait) {
  .hero-actions {
    grid-column: 2;
    grid-row: 1;
    margin: 0;
    gap: 6px;
    flex-direction: column;
  }
  .hero-actions .start {
    height: 41px;
  }
  .tour-entry {
    font-size: 13px;
    min-height: 32px;
  }
  .tour-stage {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .tour-script {
    width: 100%;
    padding: 0 1vw;
  }
  .tour-step {
    font-size: 14px;
  }
  .tour-script h1 {
    font-size: clamp(24px, 5vw, 36px);
    margin: 8px 0;
  }
  .tour-line {
    font-size: clamp(14px, 3.7vw, 18px);
    line-height: 1.55;
  }
  .tour-example {
    margin-top: 12px;
    min-height: 40px;
    font-size: 14px;
    gap: 4px;
  }
  .tour-example > span {
    padding: 0.45em;
  }
  .tour-sources > div {
    padding: 8px 6px;
    align-items: center;
    font-size: 12px;
  }
  .tour-stage .viewer {
    flex: 1;
    min-height: clamp(220px, 62vw, 440px);
  }
  .tour-tools {
    gap: 4px;
    flex-wrap: wrap;
    padding: 6px 9px;
    font-size: 13px;
    justify-content: space-between;
  }
  .tour-tools button {
    min-width: 32px;
    min-height: 37px;
  }
  .tour-tools .tour-play,
  .tour-tools .tour-takeover {
    padding: 0 8px;
  }
  .tour-time {
    font-size: 12px;
  }
  .ruler {
    order: -1;
    flex-basis: 100%;
  }
  .ruler button {
    min-height: 28px;
    min-width: 0;
  }
}
@media (min-width: 620px) and (max-width: 1024px) and (orientation: portrait) {
  .hero-actions {
    grid-column: 1;
    grid-row: 2;
    justify-self: start;
    flex-direction: row;
    gap: 18px;
  }
}
@media (max-width: 380px) {
  .tour-time {
    display: none;
  }
}
@media (max-width: 1024px) and (orientation: landscape) {
  .tour-tools {
    gap: 5px;
  }
  .tour-script {
    padding: 0;
  }
  .tour-sources > div {
    font-size: 13px;
    padding: 10px 7px;
  }
}
</style>
