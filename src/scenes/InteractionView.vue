<script setup>
import { computed, onBeforeUnmount } from 'vue'
import TokenModel from './TokenModel.vue'
import AttentionGraph from './AttentionGraph.vue'
import EmbeddingScene from './EmbeddingScene.vue'
import FeedForwardScene from './FeedForwardScene.vue'
import OutputScene from './OutputScene.vue'
import IntroScene from './IntroScene.vue'
import PlaybackBar from './PlaybackBar.vue'
import GuidePrompt from './GuidePrompt.vue'

const props = defineProps({
  interaction: { type: Object, required: true },
  lesson: Object,
  asset: Object,
  attentionAsset: Object,
  showQuestion: { type: Boolean, default: true },
  showControls: { type: Boolean, default: true },
})
defineEmits(['navigate','reset'])
const state = computed(() => props.interaction.state)
const data = computed(() => props.interaction.lesson ?? props.lesson)
const selected = computed(() => props.interaction.selected.value)
const sources = computed(() => props.interaction.attentionSources.value)
const hiddenCount = computed(() => sources.value.filter(source => source.masked).length)
const strongest = computed(() => sources.value.reduce((best, s) => s.weight > best.weight ? s : best))
const suggestion = computed(() => {
  const items = props.interaction.stepItems.value
  const ids = data.value.guide?.[state.value.stepId] ?? []
  return ids.filter(id => id !== state.value.selectedItemId)
    .map(id => items.find(item => item.itemId === id)).find(Boolean)
    ?? items.find(item => item.itemId !== state.value.selectedItemId)
})
const select = id => props.interaction.dispatch('select-item', id)
onBeforeUnmount(() => props.interaction.dispatch('pause'))
</script>

<template>
  <div class="lm-scenes" :class="{ 'lm-standalone': !$slots.model }" :data-scene="state.stepId">
    <IntroScene v-if="state.stepId === 'intro'" :lesson="data" @start="$emit('navigate', 'input')" />
    <template v-else>
      <div v-if="showQuestion || showControls" class="question-strip">
        <template v-if="showQuestion">
          <span class="question-tag">原提问</span>
          <p data-testid="question" aria-label="原提问">
            <template v-for="(part, i) in interaction.questionParts.value" :key="i">
              <button v-if="part.itemId" type="button" :data-range="part.itemId" :aria-pressed="part.active" @click="select(part.itemId)">
                <mark v-if="part.active">{{ part.text }}</mark><template v-else>{{ part.text }}</template>
              </button><span v-else>{{ part.text }}</span>
            </template>
          </p>
        </template>
        <button v-if="showControls" type="button" class="reset" @click="interaction.dispatch('reset'); $emit('reset')">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 3v5h5M3.3 8a7 7 0 1 1 .5 5"/>
          </svg>重来
        </button>
      </div>

      <div class="lesson-layout">
        <slot name="model" />
        <div class="lesson-panel">
          <div v-if="state.stepId === 'input'" class="module-grid">
            <section class="stage">
              <GuidePrompt :demo="!!suggestion" @demo="select(suggestion.itemId)">
                <template v-if="suggestion">点选<b>“{{ suggestion.text }}”</b>，看原句哪里亮起。</template>
                <template v-else>对照词元和它在原句中的位置。</template>
              </GuidePrompt>
              <TokenModel :tokens="data.tokens" :asset="asset" :item="selected" :suggested-id="suggestion?.itemId" @select="select" />
            </section>
            <aside class="detail-panel">
              <div class="token-detail" aria-live="polite" aria-atomic="true">
                <div>当前词元<strong data-testid="token-text">{{ selected.text }}</strong></div>
                <div>示意编号<b data-testid="token-id">{{ selected.tokenId }}</b></div>
                <div>序列位置<b data-testid="token-position">{{ selected.position }}</b></div>
              </div>
              <p>编号用来识别词元，位置用来记录顺序。从 0 开始计数，位置 {{ selected.position }} 对应第 {{ selected.position + 1 }} 张卡。</p>
              <p class="note">本例把原句拆成 {{ data.tokens.length }} 个<strong>词元（Token）</strong>，标点也可以单独成块。换一种分词器，拆法可能不同。</p>
            </aside>
          </div>

          <EmbeddingScene v-else-if="state.stepId === 'embedding'" :interaction="interaction" :suggestion="suggestion" />

          <div v-else-if="state.stepId === 'attention'" class="module-grid">
            <section class="stage">
              <GuidePrompt :demo="!!suggestion" @demo="select(suggestion.itemId)">
                <template v-if="hiddenCount">后面 {{ hiddenCount }} 段变灰了。再点<b>“{{ suggestion?.text }}”</b>。</template>
                <template v-else-if="suggestion">点<b>“{{ suggestion.text }}”</b>，哪些线会消失？</template>
                <template v-else>观察连线的粗细和参考比例。</template>
              </GuidePrompt>
              <AttentionGraph :sources="sources" :selected="selected" :asset="attentionAsset" :suggested-id="suggestion?.itemId" @select="select" />
            </section>
            <aside class="detail-panel">
              <h2>怎样按比例汇集信息？</h2>
              <p aria-live="polite">把各个来源的向量乘以对应的权重，再相加。线越粗，权重越大。这次<strong>“{{ strongest.text }}”占 {{ strongest.weight }}%</strong>。</p>
              <p class="note"><strong>因果遮罩</strong>让后文的权重为 0，只保留当前位置和前文。这里合并为 {{ sources.length }} 个教学片段，比例为预设值。</p>
            </aside>
          </div>

          <FeedForwardScene v-else-if="state.stepId === 'ffn'" :interaction="interaction" :show-controls="showControls">
            <PlaybackBar v-if="showControls" :interaction="interaction" />
          </FeedForwardScene>
          <OutputScene v-else-if="state.stepId === 'output'" :interaction="interaction" :show-controls="showControls">
            <PlaybackBar v-if="showControls" :interaction="interaction" />
          </OutputScene>
        </div>
      </div>
      <slot name="pager" />
    </template>
  </div>
</template>

<style src="./scenes.css"></style>
