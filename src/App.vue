<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref } from 'vue'
import { steps } from './state/interaction.js'
import { createMeasuredSession, exampleWords } from './hunyuan/session.js'
import Icon from './exhibit/Icon.vue'
import ModelViewer from './exhibit/ModelViewer.vue'
import GuidedTour from './exhibit/GuidedTour.vue'
import LessonPanel from './exhibit/LessonPanel.vue'
import PlayPrompt from './exhibit/PlayPrompt.vue'
import './hunyuan/measured.css'

// The overview, tour, model and readouts share a single offline inference trace.
const session = createMeasuredSession('intro')
const { sample, state, stepItems, selected, attentionSources, generation, dispatch, reading } = session
const names = ['词元输入', '词元嵌入', '注意力机制', '前馈网络', '输出预测']
const chapter = computed(() => steps.findIndex(s => s.id === state.stepId))
const overview = computed(() => state.stepId === 'intro')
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
const inDetail = computed(() => !!viewer.value?.detailMode)
const hasModel = computed(() => viewer.value?.status === 'ready')
const depth = computed(() => overview.value ? (expanded.value ? 100 : 0)
  : [46, state.vectorExpanded ? 58 : 16, 56, [0, 28, 63, 100][state.stageIndex], 42][chapter.value])
const stages = ['输入', '展开', '门控', '投影']
const inputs = ['自由回答', '一碗番茄', '一道番茄']
const example = sample.paths[1]
const exampleAnswer = example.prefix + exampleWords.map(item => item.text).join('')
const atProjection = computed(() => chapter.value === 3 && state.stageIndex === 3)
const nudge = computed(() => !inDetail.value && (atProjection.value || (chapter.value === 2 && state.readingStep === 4)))

function startTour() {
  session.reset()
  dispatch('set-step', 'input')
  touring.value = true
  window.scrollTo({ top: 0, behavior: 'instant' })
}

async function navigate(id, review = false) {
  if (!touring.value && id === state.stepId && id !== 'intro') return
  const takeover = touring.value && state.stepId === id
  if (!touring.value && id !== state.stepId) viewer.value?.prepare(id)
  touring.value = false
  recap.value = review
  expanded.value = review || id === 'intro'
  if (id === 'intro') session.reset(review)
  else if (!takeover) dispatch('set-step', id)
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
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
  if (inDetail.value) viewer.value.toggleDetail(false)
  else wide.value = false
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
      :interaction="session"
      @explore="navigate(state.stepId)"
      @exit="navigate('intro')"
    />
    <main v-else-if="overview" class="landing" :class="{ folded: !expanded }">
      <section class="hero">
        <div class="series">
          <span class="signal-bars"><i /><i /><i /><i /><i /></span>AI 创想记<span class="series-sep"></span
          >互动科普展
        </div>
        <h1 ref="heading" tabindex="-1">
          <template v-if="recap">接了三块，<br />看看你的回答</template
          ><template v-else>晚饭吃什么<span class="pop-question">？</span><br />看 <em>AI</em> 怎么答<span class="pop-bang">！</span></template>
        </h1>
        <div class="conversation">
          <div class="utterance">
            <span class="speaker"><Icon name="user" /></span>
            <p class="question-bubble">{{ sample.question }}</p>
          </div>
          <div class="utterance response">
            <span class="speaker"><Icon name="sparkle" /></span>
            <p class="answer-bubble">{{ state.reviewAnswer || exampleAnswer }}</p>
          </div>
        </div>
        <div class="route hy-origin">
          <p v-if="expanded">点一层，看看这碗面是怎么“想”出来的！</p>
          <p v-else>从一个问号，到一碗面，中间发生了什么？</p>
          <small>实测数据来自腾讯混元 Hunyuan-0.5B-Instruct</small>
        </div>
        <div class="hero-actions">
          <button v-if="!expanded" class="start" @click="expanded = true">
            展开模型<Icon name="arrow" />
          </button>
          <button v-else class="start" @click="navigate('input')">
            {{ recap ? '再探索一次' : '从第一步开始' }}<Icon name="arrow" />
          </button>
          <button class="tour-entry" @click="startTour"><Icon name="play" />自动导览</button>
        </div>
      </section>
      <div id="assembly-slot" class="model-slot" />
    </main>
    <main v-else class="learning hy" :data-experiment="state.stepId">
      <header class="chapter">
        <div>
          <span>0{{ chapter + 1 }}</span> / 05
        </div>
        <h1 tabindex="-1" ref="heading">{{ names[chapter] }}</h1>
        <button
          v-if="hasModel"
          class="focus-toggle"
          :class="{ invited: viewer?.embeddingGuide?.invite }"
          :aria-pressed="inDetail"
          @click="viewer.toggleDetail()"
        >
          <Icon v-if="viewer?.embeddingGuide?.invite" class="focus-arrow" name="arrow" />
          <Icon :name="inDetail ? 'shrink' : 'box'" />{{ inDetail ? '退出特写' : '拆解特写' }}
        </button>
      </header>
      <PlayPrompt v-if="!inDetail" :step="state.stepId" :selected="selected.text" :token-id="selected.id" :expanded="state.vectorExpanded"
        :comparison="viewer?.embeddingGuide"
        :stage="state.stageIndex" :generation="generation" :reading-step="state.readingStep" :strongest="reading.strongest" />
      <div class="sentence" role="group" :aria-label="chapter === 4 ? '混元收到的回答要求' : '点选问题中的词元'">
        <template v-if="chapter !== 4">
          <button v-for="t in stepItems" :key="t.id" :aria-pressed="t.id === selected.id"
            :class="{ lit: t.id === selected.id, 'read-part': chapter === 2 && t.position >= reading.first && t.position < reading.last }" @click="session.select(t.itemId)">{{ t.text }}</button>
        </template>
        <span v-else class="answer-rule"><b>回答要求</b>{{ sample.answerInstruction }}</span>
      </div>
      <section class="lab">
        <template v-if="chapter === 4">
          <div class="hy-paths" role="group" aria-label="选择回答开头">
            <button v-for="(name, i) in inputs" :key="i" :aria-pressed="state.path === i"
              @click="session.changePath(i)">{{ name }}</button>
          </div>
          <output class="live-answer" aria-live="polite">
            <span>{{ generation.complete ? '接好的句子' : generation.finished ? '接了三块' : generation.hasPeriod ? '等你收尾' : '已有回答' }}</span>
            <strong>{{ generation.text }}
              <mark v-if="!generation.finished">…</mark>
            </strong>
            <button class="undo-word" aria-label="退一个词元" v-if="state.generationIndex"
              @click="dispatch('step-back')"><Icon name="reset" />撤回</button>
          </output>
        </template>
        <div id="detail-slot" class="model-slot"></div>
        <div v-if="chapter === 2" class="reading-stops" role="group" aria-label="选择读到哪一段">
          <button v-for="part in attentionSources" :key="part.itemId"
            :class="{ 'suggested-step': !inDetail && reading.target?.itemId === part.itemId }" :data-source-id="part.itemId" :data-masked="part.masked" :aria-pressed="part.selected"
            @click="session.pick(part.itemId)">{{ part.text.replace(/，$/, '') }}</button>
        </div>
        <div v-if="chapter === 3" class="reading-stops network-stops" role="group" aria-label="选择前馈阶段">
          <button v-for="(name,i) in stages" :key="i" :class="{ 'suggested-step': !inDetail && i === state.stageIndex + 1 }" :data-stage="i" :aria-pressed="state.stageIndex === i"
            @click="session.pick(i)">{{ i + 1 }} · {{ name }}</button>
        </div>
        <div v-if="chapter === 4 && !generation.finished" class="reading-stops answer-options">
          <button v-for="item in generation.next.candidates" :key="item.text"
            :class="{ 'suggested-step': !inDetail && generation.hasPeriod && item.text === '。' }" @click="session.pick(item.text)">
            {{ item.text === '。' ? '句号「。」' : item.text === '，' ? '逗号「，」' : item.name !== item.text ? item.name : '接「' + item.text + '」' }}
          </button>
        </div>
        <div v-else-if="chapter === 4" class="finish-actions">
          <button v-if="!generation.complete" class="finish-sentence" @click="session.finishSentence()">
            {{ generation.hasPeriod ? '换成句号「。」' : '看完整例句' }}
          </button>
          <button class="hy-restart" @click="session.changePath(state.path)">从这个开头重选</button>
        </div>
      </section>

      <LessonPanel :in-detail="inDetail" :session="session" :chapter="chapter" :focused="inDetail ? viewer.activeIndex : null"
        :can-inspect="!!viewer?.canInspect" @inspect="viewer.inspect($event)" @pause="viewer.pause()" />
      <div id="story-slot" :class="{ showing: inDetail }"></div>
      <div class="pager">
        <button class="prev-step" @click="navigate(steps[chapter-1]?.id ?? 'intro')">
          <Icon name="back" />{{ names[chapter-1] ?? '模型总览' }}
        </button>
        <div class="page-dots" aria-hidden="true"><i v-for="(_,i) in steps" :key="i" :class="{active:i===chapter}" /></div>
        <button class="next-step" :class="{ 'next-ready': nudge }" :disabled="chapter === 1 && !state.vectorExpanded"
          @click="navigate(steps[chapter+1]?.id ?? 'intro', chapter === 4 && generation.finished)">
          {{ chapter === 4 ? (generation.finished ? '回看全程' : '回到总览') : (atProjection ? '进入' : '下一步 · ') + names[chapter+1] }}<Icon name="arrow" />
        </button>
      </div>
    </main>
    <Teleport v-if="!touring" defer :to="overview ? '#assembly-slot' : '#detail-slot'">
      <ModelViewer
        ref="viewer"
        :depth="depth"
        :allow-pick="true"
        @pick="session.pick"
        :motion="motion"
        :interaction="session"
        @navigate="navigate"
      />
    </Teleport>

    <dialog ref="guide" class="guide" @click.self="guide.close()">
      <article>
        <button class="close" aria-label="关闭指南" @click="guide.close()"><Icon name="close" /></button>
        <h2>想从哪里开始？</h2>
        <ul>
          <li>
            <Icon name="stack" />
            <div><b>拆开看</b>展开模型，点一层，再点「拆解特写」。</div>
          </li>
          <li>
            <Icon name="rotate" />
            <div><b>动动手</b>拖动模型转一转，点句子里的词，看看数字怎么变。</div>
          </li>
          <li>
            <Icon name="play" />
            <div><b>跟着看</b>点「自动导览」，跟着“鸡蛋”走过五步。</div>
          </li>
        </ul>
        <p class="credit">五步数字都来自腾讯混元的同一次离线实验。点讲解区的「混元实测」可查看数据来源。</p>
        <p class="credit">第八组 · AI 创想记「解密·代码重生」</p>
      </article>
    </dialog>
  </div>
</template>
