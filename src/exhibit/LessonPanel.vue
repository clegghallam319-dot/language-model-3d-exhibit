<script setup>
import { computed, ref, watch } from 'vue'
import { asPercent } from '../hunyuan/session.js'
import Icon from './Icon.vue'

const props = defineProps({ session: Object, chapter: Number, focused: Number, canInspect: Boolean })
const emit = defineEmits(['inspect', 'pause'])
const session = props.session
const { sample, state, stepItems, selected, attentionSources, generation, transforms, dispatch } = session
const source = ref()
const panel = ref()
const pinned = ref(null)
function showSource() {
  emit('pause')
  source.value.showModal()
}
watch(() => props.chapter, () => {
  pinned.value = null
  if (panel.value) panel.value.scrollTop = 0
})
const stages = ['输入', '展开', '门控', '投影']
const stageCopy = [
  '刚读到的线索也写进了这张数字卡。现在，卡上有 1024 个数。',
  '就像用同一篮食材试做许多道菜，模型把 1024 个数搭配成 3584 个数。',
  '每个数都有个旋钮，能调大、调小，还能改变正负。',
  '把 3584 个数重新搭配，装回 1024 格的卡片，交给下一层。',
]
const readouts = computed(() => [
  ...attentionSources.value.map(part => ({ ...part, label: part.name })),
  { label: '对话标记', fraction: selected.value.control },
])
const fmt = session.formatVector
const selectedVector = computed(() => props.chapter === 1 ? selected.value.embedding : transforms.value[state.stageIndex])
const largest = computed(() => Math.max(...selectedVector.value.map(Math.abs), ...(pinned.value?.embedding ?? []).map(Math.abs), Number.EPSILON))
const ids = ['分词', '查向量', '看前文', '加工数字', '选词']
</script>

<template>
  <aside class="hy-panel" ref="panel" aria-live="polite">
    <div class="hy-label">
      <button class="hy-source" aria-label="混元实测数据说明" @click="showSource">混元实测 <Icon name="info" /></button>
      <span>{{ ['Hunyuan-0.5B-Instruct','词向量 · 前 4 维','第 1 层 · 16 个头的平均值','第 1 层 · 前馈网络','第 24 层之后 · 词表预测'][chapter] }}</span>
    </div>
    <template v-if="chapter === 0">
      <h2>「{{ selected.text }}」的学号是 <em>{{ selected.id }}</em></h2>
      <p>混元把这句话拆成 <b>{{ stepItems.length }} 个词元</b>。它的词表就像一本花名册，每个词元都有自己的编号。</p>
      <div class="hy-keygrid">
        <button v-for="item in stepItems" :key="item.id" :data-item-id="item.itemId" @click="session.select(item.itemId)"
          :aria-pressed="item.id === selected.id">{{ item.text }}<small>{{ item.id }}</small></button>
      </div>
      <div class="hy-id">
        <span>「{{ selected.text }}」</span>排第 {{ selected.position + 1 }}<Icon name="arrow" />词表编号 <b>{{ selected.id }}</b>
      </div>
    </template>
    <template v-else-if="chapter === 1 || chapter === 3">
      <h2 v-if="chapter === 1">「{{ selected.text }}」的<em>数字卡</em></h2>
      <h2 v-else>「{{ selected.text }}」的数字怎样变化？</h2>
      <p v-if="chapter === 1">用学号 <b>{{ selected.id }}</b> 找到一张卡。卡上 1024 个数合起来，叫作<b>向量</b>。</p>
      <p v-else>{{ stageCopy[state.stageIndex] }}</p>
      <button v-if="chapter === 1 && !state.vectorExpanded" class="hy-open"
        @click="dispatch('toggle-vector')">查找编号 {{ selected.id }} <Icon name="arrow" /></button>
      <template v-else>
        <div class="hy-label hy-scale">
          <b>{{ chapter === 1 ? '向量' : stages[state.stageIndex] }} · 前 {{ selectedVector.length }} 维</b>
          <button v-if="chapter === 1" class="hy-pin" :aria-pressed="!!pinned" @click="pinned = pinned ? null : selected">
            {{ pinned ? '取消对比 · ' + pinned.text : '固定对比' }}
          </button>
          <span v-else>负数向左，正数向右</span>
        </div>
        <div class="hy-bars">
          <button v-for="(n, i) in selectedVector" :key="i" class="hy-row" :class="{ inspecting: focused === i }"
            :aria-pressed="focused === i" :disabled="!canInspect || (chapter === 3 && ![1,2].includes(state.stageIndex))" @click="emit('inspect', i)">
            <span>第 {{ i + 1 }} 维</span>
            <div class="hy-axis">
              <i v-if="pinned" class="hy-reference" :title="pinned.text + ' · ' + fmt(pinned.embedding[i])" :style="{width:Math.abs(pinned.embedding[i])/largest*50+'%',left:Math.min(50,50+pinned.embedding[i]/largest*50)+'%'}" />
              <i :class="{negative:n<0}"
              :style="{width:Math.abs(n)/largest*50+'%',left: (n<0 ? 50+n/largest*50 : 50)+'%'}" /></div>
            <b>{{ fmt(n) }}</b>
          </button>
        </div>
      </template>
    </template>
    <template v-else-if="chapter === 2">
      <h2>读到「{{ selected.text }}」时</h2>
      <p>注意力就像一束<b>手电筒的光</b>。照得越亮，参考得越多。还没读到的地方暂时照不到。</p>
      <div class="hy-bars">
        <button class="hy-row" v-for="(part,i) in readouts" :key="part.label"
          :class="{unread:part.masked, inspecting: focused === i}" :aria-pressed="focused === i" :disabled="!canInspect || !part.itemId || part.masked" @click="emit('inspect', i)">
          <span>{{ part.label }}</span>
          <div class="hy-track"><i :style="{width:part.fraction*100+'%'}" /></div>
          <b>{{ part.masked ? '未读' : asPercent(part.fraction) }}</b>
        </button>
      </div>
      <p class="hy-note">对话标记像小标签，告诉 AI 现在轮到谁说话。</p>
    </template>
    <template v-else>
      <h2>{{ generation.finished ? '你接了三个词元！' : '词语接龙，谁最有可能出场？' }}</h2>
      <p v-if="generation.finished">最后接上的是<b>「{{ generation.next.selected }}」</b>。换一个开头，结果还一样吗？</p>
      <p v-else><b>蓝条越长</b>，接上的机会越大。{{ canInspect ? "点蓝条看特写，点模型下的词接龙。" : "点一个词接着说。" }}</p>
      <div class="hy-bars">
        <button class="hy-row" v-for="(item,i) in generation.next.candidates" :key="item.text" :class="{ inspecting: focused === i }"
          :disabled="generation.finished && !canInspect" :aria-pressed="focused === i"
          @click="canInspect ? emit('inspect', i) : session.pick(item.text)">
          <span>{{ item.text }}</span>
          <div class="hy-track"><i :style="{width:item.weight+'%'}" /></div>
          <b>{{ item.label }}</b>
        </button>
        <div class="hy-row hy-rest"><span>其他</span>
          <div class="hy-track"><i :style="{width:generation.remainder*100+'%'}" /></div>
          <b>{{ asPercent(generation.remainder) }}</b>
        </div>
      </div>
      <p class="hy-note" v-if="state.path && !state.generationIndex">只换一个字，接上“鸡蛋”的机会就变了！“一碗番茄”是 <b>{{ asPercent(sample.paths[1].choices[0].p) }}</b>，“一道番茄”是 <b>{{ asPercent(sample.paths[2].choices[0].p) }}</b>。</p>
    </template>
  </aside>
  <dialog ref="source" class="guide hy-about" @click.self="source.close()">
    <article>
      <button class="close" aria-label="关闭说明" @click="source.close()"><Icon name="close" /></button>
      <h2>这些数字从哪里来？</h2>
      <p>{{ sample.model }} 在本地 CPU 上运行。展页离线回放实测结果，无需联网。</p>
      <p><b>{{ ids.join(' → ') }}</b></p>
      <p>实际提问为“{{ sample.question }}{{ sample.answerInstruction }}”。键盘展示前 12 个词元，后面 {{ sample.instructionIds.length }} 个词元是回答要求，也参与了预测。</p>
      <p>开头“可以做一碗番茄”和“可以做一道番茄”由我们给出。接下来的词和概率来自混元。选“自由回答”可以从第一个词开始看。</p>
      <p>问句正文有 12 个词元。对话模板在正文前加入两个标记，分别表示对话开始和用户身份。注意力按第 1 层的 16 个头取平均，再按片段求和，保留对话标记的份额。</p>
      <p>每个位置各自经过注意力、残差相加和归一化，再进入前馈网络。门控采用 SiLU(gate) × up，维度从 1024 到 3584，再投影回 1024。图中只显示前 4 或 6 维。</p>
      <p>模型共 24 层。展示的是最后一个输入位置对下一词元的预测。每一步都对整个词表做 Softmax，展示前三项，其余合计。开头可自行指定，选词后按真实编号继续，最多演示三轮。</p>
    </article>
  </dialog>
</template>
