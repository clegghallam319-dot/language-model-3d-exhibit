<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref } from 'vue'
import { createInteraction, steps } from './state/interaction.js'
import lesson from './data/demo/lesson.json'
import Icon from './exhibit/Icon.vue'
import ModelViewer from './exhibit/ModelViewer.vue'
import GuidedTour from './exhibit/GuidedTour.vue'
import LessonPanel from './exhibit/LessonPanel.vue'

const interaction = createInteraction(lesson, { interval: 1350 })
const { state, dispatch } = interaction
const names = ['词元输入', '词元嵌入', '注意力机制', '前馈网络', '输出预测']
const prompts = [
  '一句话能拆成多少个词元？',
  '怎样用编号找到一组数？',
  '读到这里，能参考哪些内容？',
  '数字为什么先变多，再变少？',
  '换一个词，回答会怎样变？',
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
const inDetail = computed(() => !!viewer.value?.detailMode)
const hasModel = computed(() => viewer.value?.status === 'ready')
const { selected, generation, questionParts, progress } = interaction
const done = computed(() => {
  if (chapter.value >= 3) return progress.value.index === progress.value.max
  return chapter.value === 1 ? state.vectorExpanded : false
})
const depth = computed(() => {
  if (overview.value) return expanded.value ? 100 : 0
  return [48, done.value ? 58 : 15, 56, [0, 28, 63, 100][state.stageIndex], 46][chapter.value]
})
const stageNames = ['输入', '展开', '激活', '投影']
const stageHints = [
  '点「展开」，看 4 个输入怎样连到 6 个节点。',
  '点「激活」，观察橙色小球的变化。',
  '点表格中间两行的数字，对比激活前后。',
  '点「输入」，对照第一排和最后一排的数字。',
]
const lastWord = computed(() => generation.value.generated.at(-1))
function act(id) {
  if (chapter.value === 3) dispatch('seek', id)
  else if (chapter.value === 4) dispatch('choose', id)
  else if (chapter.value === 1 && !state.vectorExpanded) dispatch('toggle-vector')
  else if (id) dispatch('select-item', id)
}
function startTour() {
  dispatch('set-step', 'intro')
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
  if (review) dispatch('review')
  else dispatch('set-step', id)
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
        <h1 ref="heading" tabindex="-1">
          <template v-if="recap">一块接一块，<br />回答就出来了</template
          ><template v-else><em>AI</em> 是怎样<br />生成回答的？</template>
        </h1>
        <div class="conversation">
          <div class="utterance">
            <span class="speaker"><Icon name="user" /></span>
            <p class="question-bubble">{{ lesson.question }}</p>
          </div>
          <div class="utterance response">
            <span class="speaker"><Icon name="sparkle" /></span>
            <p class="answer-bubble">{{ state.reviewAnswer || lesson.answer }}</p>
          </div>
        </div>
        <p class="route">
          {{
            expanded
              ? '拆成小块 → 查找数字 → 联系前文 → 加工数字 → 接出回答'
              : '展开右边的模型，看看一句话经历了什么。'
          }}
        </p>
        <div class="hero-actions">
          <button v-if="!expanded" class="start" @click="expanded = true">
            展开模型<Icon name="arrow" />
          </button>
          <button v-else class="start" @click="navigate('input')">
            {{ recap ? '再探索一次' : '开始探索' }}<Icon name="arrow" />
          </button>
          <button class="tour-entry" @click="startTour"><Icon name="play" />自动导览</button>
        </div>
      </section>
      <div id="assembly-slot" class="model-slot" />
    </main>
    <main v-else class="learning">
      <header class="chapter">
        <div>
          <span>0{{ chapter + 1 }}</span> / 05
        </div>
        <h1 tabindex="-1" ref="heading">{{ names[chapter] }}</h1>
        <p>{{ prompts[chapter] }}</p>
        <button
          v-if="hasModel"
          class="focus-toggle"
          :aria-pressed="inDetail"
          @click="viewer.toggleDetail()"
        >
          <Icon :name="inDetail ? 'shrink' : 'box'" />{{ inDetail ? '退出特写' : '拆解特写' }}
        </button>
      </header>
      <div class="sentence" role="group" :aria-label="chapter === 4 ? '原问题' : '点选原句中的片段'">
        <template v-for="(p, i) in questionParts" :key="i">
          <button
            v-if="p.itemId"
            :aria-pressed="p.active"
            :class="{ lit: p.active }"
            @click="dispatch('select-item', p.itemId)"
          >
            {{ p.text }}
          </button>
          <span v-else>{{ p.text }}</span>
        </template>
      </div>
      <section class="lab">
        <output v-if="chapter === 4" class="live-answer" aria-live="polite">
          <span>{{ done ? '你的回答' : '正在接句子' }}</span>
          <strong v-if="generation.text"
            >{{ generation.generated.slice(0, -1).join('')
            }}<mark :key="state.generationIndex">{{ lastWord }}</mark></strong
          >
          <strong v-else>选一个词元开头</strong>
          <button
            v-if="state.generationIndex"
            class="undo-word"
            @click="dispatch('step-back')"
            aria-label="退一个词元"
          >
            <Icon name="reset" />撤回
          </button>
        </output>
        <div id="detail-slot" class="model-slot"></div>
        <div v-if="chapter === 2" class="reading-stops" role="group" aria-label="选择读到哪一段">
          <button
            v-for="part in interaction.attentionSources.value"
            :key="part.itemId"
            :aria-pressed="part.selected"
            :data-source-id="part.itemId"
            :data-masked="part.masked"
            @click="act(part.itemId)"
          >
            {{ part.text }}
          </button>
        </div>
        <div
          v-if="chapter === 3"
          class="reading-stops network-stops"
          role="group"
          aria-label="选择前馈网络中的一排"
        >
          <button
            v-for="(name, i) in stageNames"
            :key="name"
            :data-stage="i"
            :aria-pressed="state.stageIndex === i"
            @click="act(i)"
          >
            {{ i + 1 }} · {{ name }}
          </button>
        </div>
        <div
          v-if="chapter === 4 && !done"
          class="reading-stops answer-options"
          role="group"
          aria-label="选择接下来的词元"
        >
          <button v-for="(item, i) in generation.next.candidates" :key="i" @click="act(item.text)">
            接「{{ item.text }}」
          </button>
        </div>
      </section>
      <LessonPanel
        :interaction="interaction"
        :done="done"
        :has-model="hasModel"
        :focused="inDetail ? viewer.activeIndex : null"
        @inspect="viewer.inspect($event)"
        @pause="viewer.pause()"
      />
      <div id="story-slot" :class="{ showing: inDetail }"></div>
      <template v-if="!inDetail">
        <section v-if="state.stepId === 'input'" class="task">
          <div>
            <b>找一找标点</b>
            <p>点选问号或顿号，看看它们有没有自己的编号。</p>
          </div>
        </section>
        <section v-else-if="state.stepId === 'embedding'" class="task" aria-live="polite">
          <div v-if="!state.vectorExpanded">
            <b>查找「{{ selected.text }}」</b>
            <p>点蓝色标签，取出编号 {{ selected.tokenId }} 对应的一行。</p>
          </div>
          <div v-else>
            <b>比较两组数</b>
            <p>点原句里的「番茄」和「鸡蛋」，看哪些数变了。</p>
          </div>
        </section>
        <section v-else-if="chapter === 2" class="task">
          <div>
            <b>试着往回读</b>
            <p>从提问退回到食材，观察哪些连线消失了。</p>
          </div>
        </section>
        <section v-else-if="chapter === 3" class="task" aria-live="polite">
          <div>
            <b>追踪「{{ selected.text }}」</b>
            <p>{{ stageHints[state.stageIndex] }}</p>
          </div>
        </section>
        <section v-else class="task">
          <div>
            <b>{{ done ? '换个接法' : '你来选下一个词元' }}</b>
            <p>
              {{ done ? '点击已生成的词元，退回那一步重新选。' : '点柱子自己选，或调节温度后按概率抽取。' }}
            </p>
          </div>
        </section>
      </template>
      <div class="pager">
        <button class="prev-step" @click="navigate(steps[chapter - 1]?.id ?? 'intro')">
          <Icon name="back" />{{ names[chapter - 1] ?? '模型总览' }}
        </button>
        <div class="page-dots" aria-hidden="true">
          <i v-for="(_, i) in steps" :key="i" :class="{ active: i === chapter }" />
        </div>
        <button
          class="next-step"
          :disabled="(chapter === 1 || chapter === 4) && !done"
          @click="chapter === 4 ? navigate('intro', true) : navigate(steps[chapter + 1].id)"
        >
          {{ chapter === 4 ? '回看全程' : '下一步 · ' + names[chapter + 1] }}<Icon name="arrow" />
        </button>
      </div>
    </main>
    <Teleport v-if="!touring" defer :to="overview ? '#assembly-slot' : '#detail-slot'">
      <ModelViewer
        ref="viewer"
        :depth="depth"
        :allow-pick="chapter === 3 || chapter === 0 || chapter === 2 || (chapter === 1 && done)"
        @pick="act"
        :motion="motion"
        :interaction="interaction"
        @navigate="navigate"
      />
    </Teleport>

    <dialog ref="guide" class="guide" @click.self="guide.close()">
      <article>
        <button class="close" aria-label="关闭指南" @click="guide.close()"><Icon name="close" /></button>
        <h2>怎样探索这个模型？</h2>
        <p>沿着五层结构，看看晚饭问题怎样引出一碗番茄鸡蛋面。</p>
        <ul>
          <li>
            <Icon name="stack" />
            <div>
              <b>拆开看</b>展开模型后任选一层，点“拆解特写”跟随镜头看三个部件。可暂停、重播，或按 Esc
              回到整层。
            </div>
          </li>
          <li>
            <Icon name="rotate" />
            <div>
              <b>亲手操作</b
              >拖动或用方向键旋转，双指缩放。点原句换词元，点图表看细节。最后可选词、调温度或回退重选。
            </div>
          </li>
          <li>
            <Icon name="play" />
            <div><b>跟着数据走</b>在总览选“自动导览”，跟着“鸡蛋”走过五步。点“自己试试”随时接手。</div>
          </li>
        </ul>
        <p class="credit">
          五层是教学示意，真实模型中注意力和前馈网络可以重复出现。分词、权重和候选均为示例，前馈用示例矩阵计算，自由探索时可选择不同接法，自动导览按预设顺序演示。
        </p>
        <p class="credit">第八组 · AI 创想记「解密·代码重生」</p>
      </article>
    </dialog>
  </div>
</template>
