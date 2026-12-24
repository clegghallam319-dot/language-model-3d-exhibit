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
  '怎样用编号找到一组数？',
  '读到这里，能参考哪些内容？',
  '为什么 4 个数要变成 6 个，再变回 4 个？',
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
const { selected, generation, questionParts, progress } = interaction
const done = computed(() => {
  if (chapter.value >= 3) return progress.value.index === progress.value.max
  return chapter.value === 1 ? state.vectorExpanded : false
})
const depth = computed(() => {
  if (overview.value) return expanded.value ? 100 : 0
  return [42, done.value ? 55 : 15, 46, [0, 28, 63, 100][state.stageIndex], 46][chapter.value]
})
const stageNames = ['输入', '展开', '激活', '投影']
const stageHints = [
  '点「展开」，看看 4 个小球怎样连到 6 个小球。',
  '点「激活」，看看哪些橙色小球变成了灰色。',
  '点「投影」，数一数最后一排有几个小球。',
  '再点「输入」，比一比第一排和最后一排的数字。',
]
const lastWord = computed(() => generation.value.generated.at(-1))
function act(id) {
  if (chapter.value === 3) dispatch('seek', id)
  else if (chapter.value === 4) dispatch('choose', id)
  else if (chapter.value === 1 && !state.vectorExpanded) dispatch('toggle-vector')
  else if (id) dispatch('select-item', id)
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
        <div v-if="chapter === 3" class="network-tip">点任意一排小球，看看这一排做了什么</div>
        <output v-if="chapter === 4" class="live-answer" aria-live="polite">
          <span>{{ done ? '你的回答' : '正在接句子' }}</span>
          <strong v-if="generation.text">{{ generation.generated.slice(0,-1).join('') }}<mark :key="state.generationIndex">{{ lastWord }}</mark></strong>
          <strong v-else>点一根柱子，选个开头</strong>
        </output>
        <div id="detail-slot" class="model-slot" :class="{ 'answer-review':chapter === 4 && done && !generation.text.includes('面') }">
          <div v-if="chapter === 4 && done && !generation.text.includes('面')" class="word-review">
            <h2>你用 {{ generation.generated.length }} 个词元拼出了这句话</h2>
            <span v-for="(word,i) in generation.generated" :key="i">{{ word }}</span>
          </div>
        </div>
        <div v-if="chapter === 2" class="reading-stops" role="group" aria-label="选择读到哪一段">
          <button v-for="part in interaction.attentionSources.value" :key="part.itemId"
            :aria-pressed="part.selected" @click="act(part.itemId)">{{ part.text }}</button>
        </div>
        <div v-if="chapter === 3" class="reading-stops network-stops" role="group" aria-label="选择前馈网络中的一排">
          <button v-for="(name,i) in stageNames" :key="name" :aria-pressed="state.stageIndex === i" @click="act(i)">{{ i+1 }} · {{ name }}</button>
        </div>
        <div v-if="chapter === 4 && !done" class="reading-stops answer-options" role="group" aria-label="选择接下来的词元">
          <button v-for="item in generation.next.candidates" :key="item.text" @click="act(item.text)">接「{{ item.text }}」</button>
        </div>
      </section>
      <LessonPanel :interaction="interaction" :done="done" />
      <section v-if="state.stepId === 'input'" class="task">
        <div>
          <b>按一按模型上的不同按键</b>
          <p>看看每个词元下面的数字，那就是它的编号。</p>
        </div>
      </section>
      <section v-else-if="state.stepId === 'embedding'" class="task" aria-live="polite">
        <div v-if="!state.vectorExpanded">
          <b>点开看一看</b>
          <p>点模型上的蓝色标签，看看编号 {{ selected.tokenId }} 对应哪一组数。</p>
        </div>
        <div v-else>
          <b>试试其他彩色方块</b>
          <p>每一列代表一个词元。点另一列里的任意方块，看看词元和数字怎么变。</p>
        </div>
      </section>
      <section v-else-if="chapter === 2" class="task">
        <div>
          <b>点一点不同的句子片段</b>
          <p>先点「番茄、鸡蛋和面条」，再点「可以做什么？」，看看多了哪几条线。</p>
        </div>
      </section>
      <section v-else-if="chapter === 3" class="task" aria-live="polite">
        <div><b>试一试</b><p>{{ stageHints[state.stageIndex] }}</p></div>
      </section>
      <section v-else class="task">
        <div><b>{{ done ? '换个接法' : '你来选下一个词元' }}</b>
          <p>{{ done ? '退回去换一个词，看看能拼出什么新回答。' : '三根柱子都能点。点哪个词，它就会接到上面的句子里。' }}</p></div>
        <button v-if="state.generationIndex" class="undo-word" @click="dispatch('step-back')">退一个词元</button>
        <button v-if="done" class="do-it" @click="dispatch('seek',0)">换个开头</button>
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
              :disabled="(chapter === 1 || chapter === 4) && !done"
              @click="chapter === 4 ? navigate('intro', true) : navigate(steps[chapter + 1].id)"
            >
              {{ chapter === 4 ? '回看全程' : '下一步 · ' + names[chapter + 1] }}<Icon name="arrow" />
            </button>
          </div>

    </main>
    <Teleport v-if="!touring" defer :to="overview ? '#assembly-slot' : '#detail-slot'">
      <ModelViewer ref="viewer" :depth="depth" :allow-pick="chapter === 3 || chapter === 0 || chapter === 2 || (chapter === 1 && done)" @pick="act" :motion="motion" :interaction="interaction" @navigate="navigate" />
    </Teleport>

    <dialog ref="guide" class="guide" @click.self="guide.close()">
      <article>
        <button class="close" aria-label="关闭指南" @click="guide.close()"><Icon name="close" /></button>
        <h2>怎样探索这个模型？</h2>
        <p>沿着五层结构，看看晚饭问题怎样引出一碗番茄鸡蛋面。</p>
        <ul>
          <li>
            <Icon name="stack" />
            <div><b>拆开看</b>点“展开模型”，从最底层开始。跟着左下方的提示，点击模型上的标签或方块。右侧看原理，右下角去下一步。</div>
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
          五层是教学示意，真实模型中注意力和前馈网络可以重复出现。分词、权重和候选均为示例，前馈用示例矩阵计算，自由探索时可选择不同接法，自动导览按预设顺序演示。
        </p>
        <p class="credit">
          第八组 · AI 创想记「解密·代码重生」
        </p>
      </article>
    </dialog>
  </div>
</template>
