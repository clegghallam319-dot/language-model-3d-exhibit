<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { percent } from '../state/probability.js'
import { formatValue } from '../state/lesson.js'
import Icon from './Icon.vue'

const props = defineProps({ interaction: Object, done: Boolean, focused: Number, hasModel: Boolean })
const emit = defineEmits(['pause', 'inspect'])
const { lesson, dispatch, state, selected, vector, transforms, generation, attentionSources } =
  props.interaction
const { tokens, attention, embedding } = lesson
const details = ref()
const pin = ref(null)
const localIndex = ref(null)
const index = computed(() => (props.hasModel ? props.focused : localIndex.value))
const labels = ['家里有', '食材', '晚饭', '提问']
const shortStages = ['输入', '展开', '激活', '投影']
const matrix = attention.segments.map((target, i) => ({
  ...target,
  cells: attention.segments.map((source, j) =>
    j > i ? null : attention.examples[target.itemId].find((c) => c.sourceId === source.itemId).weight,
  ),
}))
const reading = computed(() => attentionSources.value.findIndex((s) => s.selected))
const strongest = computed(() => attentionSources.value.reduce((a, b) => (a.weight >= b.weight ? a : b)))
const observed = computed(() => attentionSources.value[index.value] ?? strongest.value)
async function inspectCell(row, column) {
  if (row.itemId !== state.selectedItemId) {
    dispatch('select-item', row.itemId)
    // Wait for the new row's masks and ports before asking the camera to aim.
    await nextTick()
  }
  if (state.selectedItemId === row.itemId && !attentionSources.value[column]?.masked) probe(column)
}
const node = computed(
  () =>
    index.value ??
    Math.max(
      0,
      transforms.value[1].findIndex((n) => n < 0),
    ),
)
const stageText = computed(
  () =>
    [
      '用一组新的示例数，表示「' + selected.value.text + '」在上下文中的信息。',
      '每个新节点把 4 个输入分别乘以权重，相加后再加上偏置。',
      'ReLU 保留正数，把负数变成零。橙色节点在下一排变成灰色。',
      '再做一次线性变换，把 6 个结果组合成 4 个数，方便传给下一层。',
    ][state.stageIndex],
)
const analogy = [
  '想象厨师收到一张口味卡，卡上分四格，写着酸、甜、咸、辣的偏好。',
  '厨师用同一张卡给六种酱汁打分。糖醋汁主要看酸和甜，香辣汁主要看咸和辣。',
  '只用得分大于零的酱汁。负分酱汁的用量记为零，正分照原样保留。',
  '按比例调好酱汁，再把酸、甜、咸、辣的程度写回一张四格卡。格子数相同，内容变了。',
]
const temperatures = computed(() =>
  state.temperature === 1 ? '原始分布' : state.temperature < 1 ? '更集中' : '更均匀',
)
const fmt = (n) => (Math.abs(n) < 0.005 ? '0' : formatValue(n))
const percentHeight = (n) => ({ '--number': Math.abs(n) * 50 + '%' })
const weightColor = (n) =>
  n == null ? {} : { '--strength': (n < 45 ? 12 + n * 0.86 : 81 + (n - 45) * 0.345) + '%' }
function probe(i) {
  if (props.hasModel) emit('inspect', i)
  else {
    if (state.stepId === 'ffn') dispatch('seek', 2)
    localIndex.value = i
  }
}
function togglePin() {
  pin.value = pin.value ? null : selected.value
}
function showMore() {
  emit('pause')
  dispatch('pause')
  details.value.showModal()
}
watch(
  () => [state.stepId, state.selectedItemId, state.generationIndex],
  () => {
    localIndex.value = null
  },
)
watch(
  () => state.stepId,
  () => {
    pin.value = null
  },
)
</script>

<template>
  <aside class="explanation" :data-topic="state.stepId" aria-label="原理与数据">
    <div class="lesson-head">
      <span><i></i>原理讲解<small>教学示例</small></span>
      <button class="learn-more" @click="showMore"><Icon name="info" />深入了解</button>
    </div>

    <template v-if="state.stepId === 'input'">
      <div class="intro-copy">
        <h2>一句话，拆成 {{ tokens.length }} 个词元</h2>
        <p>分词器把句子切成小块，每一块叫作<b>词元</b>。标点也能单独占一块。</p>
      </div>
      <section class="token-chart chart" aria-label="分词结果">
        <div class="chart-title">
          <strong>分词结果</strong><span>第 {{ selected.position + 1 }} / {{ tokens.length }} 块</span>
        </div>
        <div class="token-grid">
          <button
            v-for="token in tokens"
            :key="token.itemId"
            :data-item-id="token.itemId"
            @click="dispatch('select-item', token.itemId)"
            :aria-pressed="token.itemId === state.selectedItemId"
          >
            {{ token.text }}<small>{{ token.tokenId }}</small>
          </button>
        </div>
        <div class="identity" aria-live="polite">
          <strong>{{ selected.text }}</strong
          ><Icon name="arrow" />
          <span
            >词表编号<b>{{ selected.tokenId }}</b></span
          >
          <span
            >位置<b>{{ selected.position }}</b></span
          >
        </div>
      </section>
      <p class="insight">编号用来查词表，位置记录先后顺序。<b>位置从 0 开始数。</b></p>
    </template>

    <template v-else-if="state.stepId === 'embedding'">
      <div class="intro-copy">
        <h2>用一个编号，查出一组数</h2>
        <p>在<b>嵌入表</b>中，编号对应一行数，叫作<b>向量</b>。训练时，模型会不断调整这些数。</p>
      </div>
      <section class="lookup-example chart">
        <div class="chart-title">
          <strong>「{{ selected.text }}」 · 编号 {{ selected.tokenId }}</strong>
          <button v-if="done" class="pin" :aria-pressed="!!pin" @click="togglePin">
            {{ pin ? '取消对比' : '固定对比' }}
          </button>
          <span v-else>嵌入表</span>
        </div>
        <template v-if="done">
          <div class="vector-plot" role="group" aria-label="向量四个维度，点选看特写">
            <button
              v-for="(value, i) in vector"
              :key="i"
              @click="probe(i)"
              :aria-pressed="index === i"
              :aria-label="'第 ' + (i + 1) + ' 维 ' + fmt(value)"
              :class="{ minus: value < 0 }"
            >
              <span class="axis">
                <i
                  v-if="pin"
                  class="reference"
                  :class="{ down: embedding.rows[pin.tokenId][i] < 0 }"
                  :style="percentHeight(embedding.rows[pin.tokenId][i])"
                ></i>
                <i class="observed" :class="{ down: value < 0 }" :style="percentHeight(value)"></i>
              </span>
              <b>{{ fmt(value) }}</b>
              <small v-if="pin">{{ fmt(embedding.rows[pin.tokenId][i]) }}</small>
            </button>
          </div>
          <p class="key" v-if="pin"><i class="ref-dot"></i>灰色为「{{ pin.text }}」，点原句换词对比</p>
          <p class="key" v-else><i></i>正数<i class="orange"></i>负数<span>横线为零</span></p>
        </template>
        <template v-else>
          <div class="lookup-window">
            <span>编号 {{ selected.tokenId }}</span
            ><Icon name="arrow" /><i v-for="i in 4" :key="i">?</i>
          </div>
          <button class="do-it lookup-button" @click="dispatch('toggle-vector')">
            展开查看数值<Icon name="arrow" />
          </button>
        </template>
      </section>
      <p class="insight">
        {{
          done
            ? '点数值看对应立柱。固定一组数后，换个词元，比较它们在各个维度上的差异。'
            : '就像按书号找书，编号决定查哪一行。这里用 4 个数演示。'
        }}
      </p>
    </template>

    <template v-else-if="state.stepId === 'attention'">
      <div class="intro-copy">
        <h2>读到这里，重点看哪里？</h2>
        <p>每行合计 <b>100%</b>。点行名换阅读位置，点百分比查看对应的来源。</p>
      </div>
      <section class="heat chart" aria-label="四个阅读位置的示例注意力">
        <div class="chart-title">
          <strong>注意力分布</strong><span><i class="mask-swatch"></i>未读遮罩</span>
        </div>
        <div class="heat-grid">
          <div class="heat-row axes">
            <span>读到 ↓</span><span v-for="name in labels" :key="name">{{ name }}</span>
          </div>
          <div
            v-for="(row, i) in matrix"
            :key="row.itemId"
            class="heat-row"
            :class="{ current: reading === i }"
          >
            <button
              class="select-row"
              :aria-pressed="reading === i"
              @click="dispatch('select-item', row.itemId)"
            >
              {{ labels[i] }}
            </button>
            <template v-for="(cell, j) in row.cells" :key="j">
              <span v-if="cell == null" class="weight masked" :aria-label="labels[j] + '未读'">–</span>
              <button
                v-else
                class="weight"
                :class="{ deep: cell >= 45 }"
                :style="weightColor(cell)"
                :aria-pressed="reading === i && index === j"
                :aria-label="'读到' + labels[i] + '，参考' + labels[j] + ' ' + cell + '%'"
                @click="inspectCell(row, j)"
              >
                {{ cell }}%
              </button>
            </template>
          </div>
        </div>
      </section>
      <p class="insight" aria-live="polite">
        读到「{{ labels[reading] }}」，<b>「{{ observed.text }}」占 {{ observed.weight }}%</b>。{{
          reading === 3
            ? '连线越粗，参与汇集的比例越大。'
            : '后面 ' + (3 - reading) + ' 段尚不可见，权重为零。'
        }}
      </p>
    </template>

    <template v-else-if="state.stepId === 'ffn'">
      <div class="intro-copy">
        <h2>
          {{
            ['输入 4 个数', '从 4 个数展开到 6 个', '哪些数会变成零？', '把 6 个数投影回 4 个'][
              state.stageIndex
            ]
          }}
        </h2>
        <p>{{ stageText }}</p>
      </div>
      <section class="network-example chart" aria-label="前馈网络逐层计算">
        <div class="chart-title">
          <strong>「{{ selected.text }}」的计算过程</strong><span>4 → 6 → 6 → 4</span>
        </div>
        <div class="network-grid">
          <div v-for="(row, i) in transforms" :key="i" :class="{ chosen: state.stageIndex === i }">
            <button
              class="select-stage"
              :aria-pressed="state.stageIndex === i"
              @click="dispatch('seek', i)"
            >
              {{ shortStages[i] }}
            </button>
            <button
              v-for="(n, j) in row"
              :key="j"
              :class="{ minus: n < 0, nil: n === 0, inspected: (i === 1 || i === 2) && j === index }"
              :style="{ '--alpha': Math.min(32, Math.abs(n) * 24 + 7) + '%' }"
              :aria-label="shortStages[i] + '第 ' + (j + 1) + ' 个数 ' + fmt(n)"
              @click="i === 1 || i === 2 ? probe(j) : dispatch('seek', i)"
            >
              {{ fmt(n) }}
            </button>
          </div>
        </div>
        <p class="key"><i></i>正数<i class="orange"></i>负数<i class="ref-dot"></i>零</p>
      </section>
      <p class="insight" v-if="state.stageIndex === 2" aria-live="polite">
        第 {{ node + 1 }} 个节点 ·
        <b>ReLU({{ fmt(transforms[1][node]) }}) = {{ fmt(transforms[2][node]) }}</b>
      </p>
      <p v-else class="insight">点展开或激活行的任一数值，比较同一个节点在激活前后的变化。</p>
    </template>

    <template v-else-if="!done">
      <div class="intro-copy">
        <h2>{{ generation.text ? '下一个词元，怎么选？' : '回答会怎样开头？' }}</h2>
        <p v-if="generation.generated.at(-1) === '道'">
          接上「一道」，更可能出现菜名。试试「番茄」再接「炒蛋」。
        </p>
        <p v-else-if="generation.generated.at(-1) === '碗'">
          「一碗」让人想到面或汤。撤回换成「一道」，再看看候选。
        </p>
        <p v-else>每次根据问题和已生成的词元预测下一块。<b>温度越高</b>，三种接法的概率越接近。</p>
      </div>
      <section class="prediction-example chart">
        <div class="chart-title">
          <strong>候选概率</strong><span>示例 · 第 {{ state.generationIndex + 1 }} 步</span>
        </div>
        <div class="predictions">
          <button
            v-for="(item, i) in generation.next.candidates"
            :key="i"
            class="prediction-line"
            :aria-pressed="index === i"
            :aria-label="item.text + ' 概率 ' + percent(item)"
            @click="probe(i)"
          >
            <b>{{ item.text }}</b
            ><span><i :style="{ width: item.weight + '%' }"></i></span><strong>{{ percent(item) }}</strong>
          </button>
        </div>
        <div class="thermostat">
          <label for="temperature"
            >温度 <b>{{ state.temperature.toFixed(1) }}</b></label
          >
          <input
            type="range"
            id="temperature"
            min=".5"
            max="2"
            step=".1"
            :value="state.temperature"
            :aria-valuetext="state.temperature.toFixed(1) + '，' + temperatures"
            @input="dispatch('temperature', $event.target.valueAsNumber)"
          />
          <button class="reset-temp" @click="dispatch('temperature', 1)" aria-label="温度归一">重置</button>
        </div>
      </section>
      <div class="sample-controls">
        <span>{{ temperatures }}</span
        ><button class="do-it sample-one" @click="dispatch('sample')">
          <Icon name="sparkle" />按概率抽取
        </button>
      </div>
    </template>

    <template v-else>
      <div class="intro-copy">
        <h2>{{ generation.generated.length }} 块，拼出你的回答</h2>
        <p>每生成一个词元，它就进入下一轮的上下文。连最后的标点也占一块。</p>
      </div>
      <section class="chart history">
        <div class="chart-title"><strong>你的生成路径</strong><span>选中时的概率</span></div>
        <div class="token-grid">
          <button
            v-for="(frame, i) in generation.history"
            :key="i"
            :aria-label="'回到第 ' + (i + 1) + ' 步重选 ' + frame.selected"
            @click="dispatch('seek', i)"
          >
            {{ frame.selected
            }}<small>{{ percent(frame.candidates.find((c) => c.text === frame.selected)) }}</small>
          </button>
        </div>
        <p class="key">点任意词元，回到选它之前</p>
      </section>
      <div class="sample-controls">
        <span>换一条路径试试</span
        ><button class="do-it restart" @click="dispatch('seek', 0)"><Icon name="reset" />换个开头</button>
      </div>
    </template>

    <Teleport to="body">
      <dialog
        ref="details"
        class="guide principle"
        aria-labelledby="explain-title"
        @click.self="details.close()"
      >
        <article>
          <button class="close" aria-label="关闭原理" @click="details.close()">
            <Icon name="close" />
          </button>
          <template v-if="state.stepId === 'input'">
            <h2 id="explain-title">词表编号和位置</h2>
            <p>“番茄、鸡蛋”在这里被切成「番茄」「、」「鸡蛋」。换一个分词器，切法和编号都可能改变。</p>
            <p>
              当前词元「{{ selected.text }}」在示例词表里的编号是 {{ selected.tokenId }}，在句中排第
              {{ selected.position + 1 }}，所以位置是
              {{ selected.position }}。如果它再次出现，编号相同，位置会变。
            </p>
            <p>模型还需要知道先后顺序。有的模型把位置向量加到词向量上，有的在计算注意力时引入位置信息。</p>
          </template>
          <template v-else-if="state.stepId === 'embedding'">
            <h2 id="explain-title">向量里装着什么？</h2>
            <p>“番茄”和“鸡蛋”都可能和“炒”一起出现。模型训练时会从许多这样的上下文中学习如何表示词元。</p>
            <p>
              输入编号 {{ selected.tokenId }}，查表得到「{{ selected.text }}」的示例向量 [{{
                vector.map(fmt).join('，')
              }}]。一个维度通常没有固定、独立的含义，可以把整行看作这个词元的数字表示。
            </p>
            <p>点“固定对比”，再点问题中的另一个词元。蓝橙柱显示当前词元，灰色柱保留之前的数值。</p>
          </template>
          <template v-else-if="state.stepId === 'attention'">
            <h2 id="explain-title">为什么只能看左下半边？</h2>
            <p>
              看矩阵的第
              {{
                reading + 1
              }}
              行。横向是可供参考的片段，斜纹格是还没读到的内容。生成式模型用因果遮罩阻止当前位置读取未来的信息。
            </p>
            <p>
              在一个注意力头中，当前位置的查询向量 Q 与各位置的键向量 K 比较。分数经过缩放、遮罩和 Softmax
              归一化，得到一组和为 1 的权重。
            </p>
            <p>
              把各位置的值向量 V 乘以对应权重并相加。当前示例为
              <b>{{
                attentionSources
                  .filter((s) => !s.masked)
                  .map((s, i) => s.weight + '% × V' + (i + 1))
                  .join(' + ')
              }}</b
              >。
            </p>
            <p>这里为便于阅读，把原句概括成四段。实际计算通常按词元进行，还会同时有多个注意力头。</p>
          </template>
          <template v-else-if="state.stepId === 'ffn'">
            <h2 id="explain-title">前馈网络 · {{ shortStages[state.stageIndex] }}</h2>
            <p>{{ stageText }} 每个词元独立使用同一套权重。</p>
            <p>{{ analogy[state.stageIndex] }}</p>
            <p>以第 {{ node + 1 }} 个展开节点为例，把 4 个输入与对应权重相乘，再加上偏置。</p>
            <p class="calculation">
              {{
                transforms[0]
                  .map((v, i) => '(' + fmt(v) + ' × ' + fmt(lesson.ffn.expand.weights[node][i]) + ')')
                  .join(' + ')
              }}
              + ({{ fmt(lesson.ffn.expand.bias[node]) }}) = {{ Number(transforms[1][node].toFixed(6)) }}
            </p>
            <p>
              再经过 ReLU，只保留非负部分，得到 <b>{{ fmt(transforms[2][node]) }}</b
              >。图表显示值保留两位小数，计算使用原始精度。
            </p>
          </template>
          <template v-else>
            <h2 id="explain-title">概率最高的词一定会被选中吗？</h2>
            <p>
              总选最可能的词元叫作贪心解码。按概率抽取时，机会较小的接法也可能出现。把「一碗」换成「一道」，后面的候选就可能从面条变成炒蛋。
            </p>
            <p>
              这里将三个候选的原始概率分别取 1/T 次方，再除以它们的总和。温度 T 低于 1 时，概率更集中；高于
              1 时，分布更平缓。
            </p>
            <p v-if="!done">
              原始分布为
              {{ generation.base.candidates.map((c) => c.text + ' ' + percent(c)).join('、') }}。当前温度
              {{ state.temperature.toFixed(1) }}，显示
              {{ generation.next.candidates.map((c) => c.text + ' ' + percent(c)).join('、') }}。
            </p>
            <p>
              抽取使用未取整的概率。界面以整数百分比展示。这段演示遇到结束标点就停止，实际模型还会使用专门的结束词元。
            </p>
          </template>
          <p class="credit">
            本展项采用离线教学示例。前馈数值由示例矩阵计算，分词、向量、注意力和候选来自预设数据。
          </p>
        </article>
      </dialog>
    </Teleport>
  </aside>
</template>
