<script setup>
import { computed } from 'vue'
import VectorBars from './VectorBars.vue'
import GuidePrompt from './GuidePrompt.vue'

const props = defineProps({ interaction: { type: Object, required: true }, suggestion: Object })
const item = computed(() => props.interaction.selected.value)
const values = computed(() => props.interaction.vector.value)
const select = id => props.interaction.dispatch('select-item', id)
</script>
<template>
  <div class="module-grid">
    <section class="stage">
      <GuidePrompt :demo="!!suggestion" @demo="interaction.state.vectorExpanded ? select(suggestion.itemId) : interaction.dispatch('toggle-vector')">
        <template v-if="!interaction.state.vectorExpanded">点<b>“看彩条”</b>，展开这组数。</template>
        <template v-else-if="suggestion">换成<b>“{{ suggestion.text }}”</b>，哪些数变了？</template>
        <template v-else>对照编号和对应的一行数。</template>
      </GuidePrompt>
      <div class="lookup" role="group" aria-label="按词元编号查表">
        <button type="button" v-for="token in interaction.lesson.tokens" :key="token.itemId"
          :data-row="token.tokenId" :aria-pressed="item.itemId === token.itemId" @click="select(token.itemId)">
          <span>{{ token.text }}</span><b>{{ token.tokenId }}</b>
          <i v-if="token.itemId === suggestion?.itemId && interaction.state.vectorExpanded" class="try-dot" aria-hidden="true"></i>
        </button>
      </div>
      <div class="lookup-heading">
        <strong>“{{ item.text }}”对应的 {{ values.length }} 个数</strong>
        <button type="button" :aria-expanded="interaction.state.vectorExpanded" @click="interaction.dispatch('toggle-vector')">
          {{ interaction.state.vectorExpanded ? '收起彩条 −' : '看彩条 ＋' }}
        </button>
      </div>
      <VectorBars v-if="interaction.state.vectorExpanded" :values="values" />
      <p v-else class="vector-collapsed">彩条已收起，仍可点选其他词元查表。</p>
    </section>
    <aside class="detail-panel">
      <div class="lookup-path" aria-live="polite">
        <span>编号 {{ item.tokenId }}</span>
        <b data-testid="embedding-vector">[{{ values.map(n => n.toFixed(2)).join(', ') }}]</b>
      </div>
      <p>把嵌入表想成一排抽屉。用编号 {{ item.tokenId }} 打开对应的抽屉，就能取出一组表示“{{ item.text }}”的数，叫作<strong>向量</strong>。</p>
      <p class="note">示例向量有 {{ values.length }} 个数。以横线为零点，向上表示正数，向下表示负数。</p>
    </aside>
  </div>
</template>
