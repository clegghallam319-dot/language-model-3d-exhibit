<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref } from 'vue'
import { createInteraction, lesson, steps } from './scenes/index.js'
import Icon from './exhibit/Icon.vue'
import ModelViewer from './exhibit/ModelViewer.vue'
import GuidedTour from './exhibit/GuidedTour.vue'
import LessonPanel from './exhibit/LessonPanel.vue'
import './learning.css'

const interaction = createInteraction(lesson, { interval: 1350 })
const { state, dispatch } = interaction
const names = ['词元输入', '词元嵌入', '注意力机制', '前馈网络', '输出预测']
const prompts = [
  '一句话能拆成多少个词元？',
  '编号怎样变成一组数？',
  '读到这里，能参考哪些内容？',
  '同一个位置的数值怎样变化？',
  '怎样一次接上一个词元？',
]
const chapter = computed(() => steps.findIndex((s) => s.id === state.stepId))
const overview = computed(() => chapter.value === -1)
const touring = ref(false)
const tour = ref()
const motion = ref(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
const viewer = ref(),
  heading = ref(),
  guide = ref(),
  fullscreen = ref(false),
  wide = ref(false)
const expanded = ref(false)
const recap = ref(false)
const { selected, generation, questionParts, progress } = interaction
const completed = ref(false)
const done = computed(() => {
  if (chapter.value >= 3) return progress.value.index === progress.value.max
  return chapter.value === 1 ? state.vectorExpanded : completed.value
})
const target = computed(() => {
  if (done.value) return ''
  return state.stepId === 'attention' ? 'segment-1' : ''
})
const depth = computed(() => {
  if (overview.value) return expanded.value ? 100 : 0
  return [42, done.value ? 55 : 15, 46, [0, 28, 63, 100][state.stageIndex], 46][chapter.value]
})
const action = computed(() => [
  null, '查找编号 ' + selected.value?.tokenId, '读到「面条」',
  ['展开数字', '激活', '变回四个数'][state.stageIndex], '接一个词元',
][chapter.value])
const hint = computed(() => (done.value ? [
  null, '换个词元，比一比数字有什么变化。', '换到另一段，看看哪些连线会消失。',
  '加工完成。接下来预测回答。', '回答完成！回到总览看看整个过程。',
] : [
  null, '用刚才的编号，取出对应的一行数。', '把阅读位置移到食材这一段，看看哪两条线消失了。',
  ['先看输入的四个数。', '注意零线下方的橙色数字。', '把处理后的六个数重新组合。'][state.stageIndex],
  state.isPlaying ? '正在接出回答…' : '接上一块，观察下一轮的候选词。',
])[chapter.value])
function tryToken() {
  const next = (selected.value.position + 1) % lesson.tokens.length
  dispatch('select-item', lesson.tokens[next].itemId)
}
function act(id = target.value) {
  if (state.stepId === 'input') return dispatch('select-item', id)
  if (chapter.value >= 3) dispatch('step-forward')
  else if (chapter.value === 1 && !done.value) dispatch('toggle-vector')
  else if (id && (!target.value || target.value === id)) {
    completed.value = dispatch('select-item', id)
  }
}
function startTour() {
  dispatch('set-step', 'input')
  touring.value = true
  window.scrollTo({ top: 0, behavior: 'instant' })
}
async function navigate(id, review = false) {
  const takeover = touring.value && state.stepId === id
  if (!touring.value && id !== state.stepId) viewer.value?.prepare(id)
  touring.value = false
  recap.value = review
  expanded.value = review || id === 'intro'
  completed.value = takeover && id === 'attention'
  dispatch('set-step', id)
  if (!takeover) {
    if (id === 'attention') dispatch('select-item', 'segment-3')
    if (id === 'embedding' && state.vectorExpanded) dispatch('toggle-vector')
    if (id === 'ffn' || id === 'output') dispatch('seek', 0)
  }
  await nextTick()
  heading.value?.focus({ preventScroll: true })
  document.querySelector('.site-nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  window.scrollTo({ top: 0, behavior: 'instant' })
}
function showGuide() {
  tour.value?.pause()
  viewer.value?.pause()
  dispatch('pause')
  guide.value.showModal()
}
async function toggleScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (wide.value) wide.value = false
    else await document.documentElement.requestFullscreen()
  } catch {
    wide.value = !wide.value
  }
}
function syncScreen() {
  fullscreen.value = !!document.fullscreenElement
}
function escape(e) {
  if (e.key === 'Escape') wide.value = false
}
onMounted(() => {
  document.addEventListener('fullscreenchange', syncScreen)
  document.addEventListener('keydown', escape)
})
onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', syncScreen)
  document.removeEventListener('keydown', escape)
})
</script>

<template>
  <div class="exhibition" :class="{ wide, 'in-lesson': !overview && !touring }">
    <header class="mast">
      <button class="brand" aria-label="探秘语言模型，回到开头" @click="navigate('intro')">
        <svg width="42" height="44" viewBox="0 0 42 44" aria-hidden="true">
          <defs>
            <linearGradient id="mark-blue" x2=".8" y2=".8">
              <stop stop-color="#49c4ff" />
              <stop offset="1" stop-color="#0b52ee" />
            </linearGradient>
          </defs>
          <path d="m2 28 19 10 19-10v5L21 43 2 33Z" fill="#183ba7" />
          <path d="m2 19 19 10 19-10v5L21 34 2 24Z" fill="#1471fe" />
          <path d="M2 12 21 2l19 10-19 10Z" fill="url(#mark-blue)" />
          <path d="m2 12 19 10v4L2 16Z" fill="#2188ff" />
          <path d="M21 22 40 12v4L21 26Z" fill="#164fcd" />
        </svg>
        探秘语言模型
      </button>
      <nav class="site-nav" aria-label="探索步骤">
        <button
          class="home"
          data-step="intro"
          :aria-current="overview ? 'page' : undefined"
          @click="navigate('intro')"
        >
          模型总览
        </button>
        <button
          v-for="(s, i) in steps"
          :key="s.id"
          :data-step="s.id"
          :aria-current="state.stepId === s.id ? 'step' : undefined"
          @click="navigate(s.id)"
        >
          {{ names[i] }}
        </button>
      </nav>
      <div class="utility">
        <button
          class="motion-mode"
          aria-label="讲解运镜"
          :aria-pressed="motion"
          :title="motion ? '关闭镜头跟随' : '开启镜头跟随'"
          @click="motion = !motion"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path
              d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"
            />
            <circle cx="12" cy="12" r="4.3" />
            <path v-if="!motion" d="M3 3l18 18" />
          </svg>
          <span>{{ motion ? '运镜已开' : '开启运镜' }}</span>
        </button>
        <button class="help" aria-label="操作指南" @click="showGuide">
          <Icon name="help" /><span>操作指南</span>
        </button>
        <button
          class="screen"
          :aria-label="fullscreen || wide ? '退出全屏' : '全屏展示'"
          :title="fullscreen || wide ? '退出全屏' : '全屏展示'"
          @click="toggleScreen"
        >
          <Icon :name="fullscreen || wide ? 'shrink' : 'full'" />
        </button>
      </div>
    </header>
    <GuidedTour
      v-if="touring"
      ref="tour"
      :motion="motion"
      :interaction="interaction"
      @explore="navigate(state.stepId)"
      @exit="navigate('intro')"
    />
    <main v-else-if="overview" class="landing" :class="{ folded: !expanded }">
      <section class="hero">
        <div class="series">
          <span class="signal-bars"><i /><i /><i /><i /><i /></span>AI 创想记<span class="series-sep"></span
          >互动科普展
        </div>
        <h1 ref="heading" tabindex="-1"><template v-if="recap">一块接一块，<br />回答就出来了</template><template v-else><em>AI</em> 是怎样<br />生成回答的？</template></h1>
        <div class="conversation">
          <div class="utterance">
            <span class="speaker"><Icon name="user" /></span>
            <p class="question-bubble">{{ lesson.question }}</p>
          </div>
          <div class="utterance response">
            <span class="speaker"><Icon name="sparkle" /></span>
            <p class="answer-bubble">{{ lesson.answer }}</p>
          </div>
        </div>
        <p class="route">{{ expanded ? '拆成小块 → 查找数字 → 联系前文 → 加工数字 → 接出回答' : '展开右边的模型，看看一句话经历了什么。' }}</p>
        <div class="hero-actions">
          <button v-if="!expanded" class="start" @click="expanded = true">展开模型<Icon name="arrow" /></button>
          <button v-else class="start" @click="navigate('input')">{{ recap ? '再探索一次' : '开始探索' }}<Icon name="arrow" /></button>
          <button class="tour-entry" @click="startTour"><Icon name="play" />自动导览</button>
        </div>
      </section>
      <div id="assembly-slot" class="model-slot" />
    </main>
    <main v-else class="learning">
      <header class="chapter">
        <div><span>0{{ chapter + 1 }}</span> / 05</div>
        <h1 tabindex="-1" ref="heading">{{ names[chapter] }}</h1>
        <p>{{ prompts[chapter] }}</p>
      </header>
      <div class="sentence"><span v-for="(p,i) in questionParts" :key="i" :class="{ lit:p.active }">{{ p.text }}</span></div>
      <section class="lab">
        <div id="detail-slot" class="model-slot" />
        <output v-if="chapter === 4">{{ generation.text || '等待第一个词元…' }}</output>
      </section>
      <LessonPanel :interaction="interaction" :done="done" />
      <section v-if="state.stepId === 'input'" class="task">
        <div>
          <b>词元下面的数字就是它的编号。</b>
          <p>点一点键盘上的其他词元，看看它们的编号是多少。</p>
        </div>
        <button class="do-it" @click="tryToken">试一试</button>
      </section>
      <section v-else class="task">
        <div aria-live="polite"><b>{{ done ? '✓ 已完成' : '动手试一试' }}</b><p>{{ hint }}</p></div>
        <button @click="navigate(state.stepId)">重来</button>
        <button v-if="chapter === 4 && state.generationIndex && !done" @click="dispatch(state.isPlaying ? 'pause' : 'play')">{{ state.isPlaying ? '暂停' : '自动接完' }}</button>
        <button v-if="!done && !state.isPlaying" class="do-it" @click="act()">{{ action }}</button>
      </section>
      <div class="pager">
            <button class="prev-step" @click="navigate(steps[chapter - 1]?.id ?? 'intro')">
              <Icon name="back" />{{ names[chapter - 1] ?? '模型总览' }}
            </button>
            <div class="page-dots" aria-hidden="true">
              <i v-for="(_, i) in steps" :key="i" :class="{ active: i === chapter }" />
            </div>
            <button
              class="next-step"
              :disabled="chapter !== 0 && !done"
              @click="chapter === 4 ? navigate('intro', true) : navigate(steps[chapter + 1].id)"
            >
              {{ chapter === 4 ? '回看全程' : '下一步 · ' + names[chapter + 1] }}<Icon name="arrow" />
            </button>
          </div>

    </main>
    <Teleport v-if="!touring" defer :to="overview ? '#assembly-slot' : '#detail-slot'">
      <ModelViewer ref="viewer" :depth="depth" :target-id="target" :allow-pick="chapter === 0 || !!target || (done && chapter < 3)" @pick="act" :motion="motion" :interaction="interaction" @navigate="navigate" />
    </Teleport>

    <dialog ref="guide" class="guide" @click.self="guide.close()">
      <article>
        <button class="close" aria-label="关闭指南" @click="guide.close()"><Icon name="close" /></button>
        <h2>怎样探索这个模型？</h2>
        <p>沿着五层结构，看看晚饭问题怎样引出一碗番茄鸡蛋面。</p>
        <ul>
          <li>
            <Icon name="stack" />
            <div><b>拆开看</b>点“展开模型”，从最底层开始。按左下方的蓝色按钮，或点模型上的提示。右侧看原理，右下角去下一步。</div>
          </li>
          <li>
            <Icon name="rotate" />
            <div><b>转个角度</b>拖动模型旋转，双指缩放。在词元输入页，可以随时点选不同的词元。</div>
          </li>
          <li>
            <Icon name="play" />
            <div><b>跟着数据走</b>在总览选“自动导览”，跟着“鸡蛋”走过五步。点“自己试试”随时接手。</div>
          </li>
        </ul>
        <p class="credit">
          五层是教学示意，真实模型中注意力和前馈网络可以重复出现。分词、权重和候选均为示例，前馈用示例矩阵计算，回答按预设顺序生成。
        </p>
        <p class="credit">
          第八组 · AI 创想记「解密·代码重生」
        </p>
      </article>
    </dialog>
  </div>
</template>
