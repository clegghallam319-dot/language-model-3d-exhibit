<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, provide, ref } from 'vue'
import { createInteraction, InteractionView, lesson, steps } from './scenes/index.js'
import Icon from './exhibit/Icon.vue'
import ModelViewer from './exhibit/ModelViewer.vue'
import GuidedTour from './exhibit/GuidedTour.vue'
import assets from './exhibit/assets.json'

const interaction = createInteraction(lesson, { interval: 2600 })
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
// The shared lesson still works without a WebGL viewer in a standalone host.
provide('exhibitInspector', viewer)
const currentCue = computed(() => {
  switch (state.stepId) {
    case 'input':
      return '点选卡片对照原文，拆开后看词元编号和下层的序列位置。'
    case 'embedding':
      return '点彩条看对应的向量分量。蓝色向上为正，橙色向下为负。'
    case 'attention':
      return '点选下方片段，白色光点沿着连线汇入当前位置。'
    case 'ffn':
      return '在“激活”阶段点任一彩条或节点，查看变化前后的数。'
    case 'output':
      return interaction.generation.value.next
        ? '点候选列表比较概率，点蓝色立柱接上本轮预设词元。'
        : '句号也占一个词元。拖动滑杆，拆开这碗面看看。'
  }
})
function startTour() {
  dispatch('set-step', 'input')
  touring.value = true
  window.scrollTo({ top: 0, behavior: 'instant' })
}
function replayLesson() {
  navigate('input', true)
}
async function navigate(id, restart = false) {
  if (!touring.value && id !== state.stepId) viewer.value?.prepare(id)
  if (restart) dispatch('set-step', 'intro')
  touring.value = false
  dispatch('set-step', id)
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
    <main v-else-if="overview" class="landing">
      <section class="hero">
        <div class="series">
          <span class="signal-bars"><i /><i /><i /><i /><i /></span>AI 创想记<span class="series-sep"></span
          >互动科普展
        </div>
        <h1 ref="heading" tabindex="-1"><em>AI</em> 是怎样<br />生成回答的？</h1>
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
        <div class="hero-actions">
          <button class="start" @click="navigate('input')">开始探索<Icon name="arrow" /></button>
          <button class="tour-entry" @click="startTour"><Icon name="play" />自动导览</button>
        </div>
      </section>
      <div id="assembly-slot" class="model-slot" />
    </main>
    <main v-else class="lesson">
      <InteractionView
        :interaction="interaction"
        :attention-asset="assets.attention"
        @navigate="navigate"
        @reset="viewer?.reset()"
      >
        <template #model>
          <section class="focus-stage">
            <header class="chapter">
              <div>
                <span>0{{ chapter + 1 }}</span> / 05
              </div>
              <h1 tabindex="-1" ref="heading">{{ names[chapter] }}</h1>
              <p>{{ prompts[chapter] }}</p>
            </header>
            <div id="detail-slot" class="model-slot" />
          </section>
        </template>
        <template #pager>
          <div class="pager">
            <button class="prev-step" @click="navigate(steps[chapter - 1]?.id ?? 'intro')">
              <Icon name="back" />{{ names[chapter - 1] ?? '模型总览' }}
            </button>
            <div class="page-dots" aria-hidden="true">
              <i v-for="(_, i) in steps" :key="i" :class="{ active: i === chapter }" />
            </div>
            <button
              class="next-step"
              @click="chapter === 4 ? replayLesson() : navigate(steps[chapter + 1].id)"
            >
              {{ chapter === 4 ? '从头回看' : '下一步 · ' + names[chapter + 1] }}<Icon name="arrow" />
            </button>
          </div>
        </template>
      </InteractionView>
    </main>
    <Teleport v-if="!touring" defer :to="overview ? '#assembly-slot' : '#detail-slot'">
      <ModelViewer ref="viewer" :motion="motion" :interaction="interaction" @navigate="navigate" />
    </Teleport>
    <footer class="foot">
      <button @click="showGuide"><Icon name="info" /> 教学示意，分词、数值与回答均为示例</button>
      <span v-if="touring"><Icon name="play" />自动导览<i />左右键切换画面，Esc 返回总览</span>
      <span v-else-if="overview"><Icon name="mouse" /> 拖动旋转 <i /> 点击模型或标注，逐层探索</span>
      <span v-else><Icon name="mouse" /> {{ currentCue }}</span>
    </footer>
    <dialog ref="guide" class="guide" @click.self="guide.close()">
      <article>
        <button class="close" aria-label="关闭指南" @click="guide.close()"><Icon name="close" /></button>
        <h2>怎样探索这个模型？</h2>
        <p>沿着五层结构，看看晚饭问题怎样引出一碗番茄鸡蛋面。</p>
        <ul>
          <li>
            <Icon name="stack" />
            <div><b>拆开看</b>点任意层进入特写。金色标记跟随讲解，点下方步骤可定格。顶部可开关运镜。</div>
          </li>
          <li>
            <Icon name="rotate" />
            <div><b>转个角度</b>拖动或按方向键旋转，双指或加减号缩放。圆箭头回看整层。</div>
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
          第八组 · AI 创想记「解密·代码重生」<br />本展项的三维建模、页面设计与代码由 AI 辅助创作。
        </p>
      </article>
    </dialog>
  </div>
</template>
