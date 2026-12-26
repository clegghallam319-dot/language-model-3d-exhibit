<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ModelViewer from './ModelViewer.vue'
import Icon from './Icon.vue'
import { steps } from '../state/interaction.js'
import { asPercent, exampleWords } from '../hunyuan/session.js'

const props = defineProps({ motion: Boolean, interaction: { type: Object, required: true } })
const emit = defineEmits(['explore', 'exit'])
const session = props.interaction
const { lesson, dispatch, state } = session
const egg = lesson.tokens.find((t) => t.text === '鸡蛋')
const parts = lesson.attention.segments
const food = parts[1]
const last = parts.at(-1)
const secondsPerWord = 3
// The tour picks the top measured token three times. Manual choices remain unrestricted.
const path = session.sample.paths[1]
const words = exampleWords
function showWords(count) {
  session.changePath(1)
  for (const item of words.slice(0, count)) session.pick(item.text)
}
const scenes = [
  {
    id: 'input',
    item: egg,
    split: 22,
    seconds: 5,
    title: '把一句话拆成小积木',
    text: '一句话可以拆成一块块小积木，每块叫一个词元。你找到那块小问号了吗？',
  },
  {
    id: 'input',
    item: egg,
    split: 100,
    seconds: 6,
    title: '鸡蛋也有学号吗？',
    text: '词表就像花名册。看「鸡蛋」卡上的学号，哪怕它排到队伍最前面，学号也不变。',
  },
  {
    id: 'embedding',
    item: egg,
    split: 100,
    seconds: 6,
    title: '凭学号领数字卡',
    text: '用学号打开抽屉，取出一张写有 1024 个数的卡片。这组数叫向量，我们先看前 4 个。',
  },
  {
    id: 'attention',
    item: last,
    split: 100,
    seconds: 7,
    title: '把注意力分给谁？',
    text: 'AI 把注意力分给读过的线索。问题前还有两张提示卡，写着“对话开始”和“你来提问”。',
  },
  {
    id: 'attention',
    item: food,
    split: 28,
    seconds: 6,
    title: '为什么少了两条线？',
    text: '书签退到食材这里。后面的晚饭和提问还没读到，所以只剩两条线。',
  },
  {
    id: 'ffn',
    item: egg,
    stage: 1,
    split: 28,
    seconds: 6,
    title: '厨师的口味卡',
    text: '就像用一篮食材试做许多道菜，前馈网络把 1024 个数搭配成 3584 个。这里放大看前 6 个。',
  },
  {
    id: 'ffn',
    item: egg,
    stage: 2,
    split: 63,
    seconds: 5,
    title: '给数字拧旋钮',
    text: '每个数都有自己的旋钮，叫作门控。拧一下，数能变大、变小，还能改变正负。',
  },
  {
    id: 'ffn',
    item: egg,
    stage: 3,
    split: 100,
    seconds: 5,
    title: '装回数字卡',
    text: '把 3584 个数重新搭配，装回 1024 格卡片。看前 4 格，里面的数已经变啦！',
  },
  {
    id: 'output',
    split: 62,
    seconds: (words.length + 1) * secondsPerWord,
    title: '来玩词语接龙',
    text: '从“' + path.prefix + '”开始，每次都接排第一的词。第一轮，“鸡蛋”的机会是 ' + asPercent(words[0].p) + '。',
  },
  {
    id: 'output',
    split: 100,
    seconds: 6,
    title: '开饭啦！',
    text: '我们请 AI 只推荐一种晚饭。接上“鸡蛋”和“面”后，句号排第一，这句话就说完啦！',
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
  if (cue.id === 'embedding' && !state.vectorExpanded) dispatch('toggle-vector')
  if (cue.id === 'output') showWords(i === scenes.length - 1 ? words.length : 0)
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
    const target = Math.floor(elapsed.value / secondsPerWord)
    if (state.generationIndex !== target) showWords(target)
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
            ><span>排第 {{ egg.position + 1 }} 个</span></template
          >
          <template v-else-if="index === 2"
            ><span class="chosen">{{ egg.tokenId }}</span
            ><Icon name="arrow" /><span
              v-for="(v, i) in session.vector.value"
              :key="i"
              :class="{ negative: v < 0 }"
              >{{ session.formatVector(v) }}</span
            ></template
          >
          <template v-else-if="scene.id === 'attention'">
            <div class="tour-sources">
              <div
                v-for="s in session.attentionSources.value"
                :key="s.itemId"
                :class="{ chosen: s.selected, muted: s.masked }"
              >
                <span>{{ s.name }}</span><b>{{ s.masked ? '未读' : s.label }}</b>
              </div>
              <div><span>开场提示</span><b>{{ asPercent(session.selected.value.control) }}</b></div>
            </div>
          </template>
          <template v-else-if="scene.id === 'ffn'"
            ><span
              v-for="(v, i) in session.transforms.value[state.stageIndex]"
              :key="i"
              :class="{ negative: v < 0, neutral: v === 0 }"
              >{{ session.formatVector(v) }}</span
            ></template
          >
          <template v-else
            ><span>{{ path.prefix }}</span><span
              v-for="(word, i) in session.generation.value.history"
              :key="i"
              :class="{ chosen: i === state.generationIndex - 1 }"
              >{{ word.text }}</span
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
