<script setup>
import { computed } from 'vue'
import '../scenes/scenes.css'
import VectorBars from '../scenes/VectorBars.vue'

const props = defineProps({ interaction: Object, done: Boolean })
const { state, selected, vector, transforms, generation, attentionSources } = props.interaction
const reading = computed(() => attentionSources.value.findIndex(s => s.selected))
const observations = [
  '只读到“家里有”，还不知道有什么。现在只有这一段能连上，所以它占了全部的注意力。',
  '现在知道家里有哪些食材了。“晚饭”和“可以做什么？”还没读到，所以这两段没有连线。',
  '读到“晚饭”，前面的食材就派上用场了。最后的提问还没读到，所以只有三条线。',
  '读完整句话，四段都能参考。食材这条线最粗，因为要想出一道菜，得先知道家里有什么。',
]
const values = computed(() => state.stepId === 'embedding' ? vector.value : transforms.value[state.stageIndex])
const stages = ['输入', '展开', '激活', '投影']
const negative = computed(() => transforms.value[1].findIndex(n => n < -0.005))
const numberText = n => Math.abs(n) < .005 ? '0' : n.toFixed(2)
const lastChoice = computed(() => generation.value.generated.at(-1))
</script>

<template>
  <aside class="explanation" aria-live="polite">
    <b>原理讲解</b>
    <template v-if="state.stepId === 'input'">
      <h2>每一小块叫什么？</h2>
      <p>模型先把句子拆成小片段，每个片段叫作<b>词元</b>。标点也可以单独占一块。</p>
      <div class="sample token-split">
        <span>番茄、鸡蛋</span><span aria-hidden="true">→</span>
        <span class="pieces"><strong>番茄</strong><strong>、</strong><strong>鸡蛋</strong></span>
      </div>
      <div class="token-id">
        <h3>词元的编号从哪儿来？</h3>
        <p>不同的语言模型可能用不同的<b>词表</b>。编词表时，会把模型能用的词元列出来，给每个词元编一个号。换一张词表，同一个词元的编号也可能不同。</p>
      </div>
      <p>选一个词元，下一步我们就用它的编号去查一组数字。</p>
    </template>
    <template v-else-if="state.stepId === 'embedding'">
      <h2>有了编号，为什么还要一组数？</h2>
      <p>编号能告诉模型这是哪个词元，却看不出这个词元通常怎么用。</p>
      <p>模型读过很多句子后，会发现“番茄”和“鸡蛋”都常和“炒”一起出现。它用一组数记录每个词元的用法特点，这组数叫作<b>向量</b>。把向量按编号排好，就有了<b>嵌入表</b>。</p>
      <div class="lookup-example">
        <strong>「{{ selected.text }}」 → 编号 {{ selected.tokenId }} → 查嵌入表</strong>
        <template v-if="done">
          <div class="lm-scenes"><VectorBars :values="values" :scale="Math.max(1,...values.map(Math.abs))" /></div>
          <p>横线表示零。蓝色向上是正数，橙色向下是负数。</p>
        </template>
        <p v-else>找到编号 {{ selected.tokenId }}，就能取出「{{ selected.text }}」的向量。这里用四个数来演示。</p>
      </div>
      <p v-if="!done">这就像按书号找书。编号告诉模型去哪儿找，向量早就存在表里了。</p>
      <p v-else>下一步，模型会用这些数来比较词元，看看读到这里时，应该多参考哪些内容。</p>
    </template>
    <template v-else-if="state.stepId === 'attention'">
      <h2>想一想，晚饭能做什么？</h2>
      <p>你会先看家里有哪些食材。模型也会从读过的话里找线索，用上一步的向量算出每段话要参考多少。这就是<b>注意力</b>。</p>
      <div class="reading-example">
        <h3>读到「{{ selected.text }}」</h3>
        <p>{{ observations[reading] }}</p>
        <div v-for="part in attentionSources" :key="part.itemId" class="reading-bar" :class="{ unread: part.masked }">
          <span>{{ part.text }}</span>
          <span class="weight-track"><i :style="{width:part.weight+'%'}"></i></span>
          <strong>{{ part.masked ? '未读' : part.weight + '%' }}</strong>
        </div>
      </div>
      <p>把这次的注意力想成 <b>100 份</b>。线越粗，分到的份数越多。{{ reading === 0 ? '还没读到的部分，一份也分不到。' : '这次，食材这一段分到了 ' + attentionSources[1].weight + ' 份。' }}</p>
      <p>模型按这些份数把信息合在一起，再交给下一步加工。</p>
    </template>
    <template v-else-if="state.stepId === 'ffn'">
      <h2>收集到线索后，模型怎么用？</h2>
      <p>上一步，注意力机制汇集了句子里的线索。现在，<b>前馈网络</b>会分别加工每个词元的那组数。</p>
      <div class="network-note sauce-note" aria-live="polite">
        <h3>{{ ['输入：这 4 个数从哪儿来？','展开：怎么从 4 个数算出 6 个？','激活：哪些数会变成 0？','投影：为什么又变回 4 个数？'][state.stageIndex] }}</h3>
        <p v-if="state.stageIndex === 0">第一排的 4 个小球代表 4 个数。它们一起记录了上一步为「{{ selected.text }}」收集到的信息。</p>
        <p v-else-if="state.stageIndex === 1">顺着连线看，第二排的每个球都连着第一排的 4 个球。每个球用一种方法组合这 4 个数，6 个球就能算出 6 个结果。</p>
        <p v-else-if="state.stageIndex === 2">这里用的规则是保留正数，把负数变成 0。对比中间两排，第 {{ negative + 1 }} 个数从 <b>{{ numberText(transforms[1][negative]) }} 变成了 0</b>，对应的小球也从橙色变成了灰色。</p>
        <p v-else>下一层要接收 4 个数，所以模型把 6 个结果重新组合成 4 个。看第一列，<b>{{ numberText(transforms[0][0]) }} 变成了 {{ numberText(values[0]) }}</b>。</p>
      </div>
      <div class="network-example">
        <div v-for="(row,i) in transforms" :key="i" :class="{ chosen: state.stageIndex === i }">
          <strong>{{ stages[i] }}</strong>
          <span v-for="(n,j) in row" :key="j" :class="{ minus: n < -.005, nil: Math.abs(n) < .005 }">{{ numberText(n) }}</span>
        </div>
        <p>一个球代表一个数。蓝色是正数，橙色是负数，灰色是 0。</p>
      </div>
      <div class="network-analogy">
        <p v-if="state.stageIndex === 0"><b>打个比方，</b>我们可以把这组数比作厨师做番茄鸡蛋面前收到的口味卡。卡上有 4 格，分别写着你喜欢多酸、多甜、多咸、多辣。</p>
        <p v-else-if="state.stageIndex === 1"><b>打个比方，</b>这就像厨师根据同一张口味卡，给 6 种酱汁配方打分。糖醋汁主要看酸和甜，香辣汁主要看咸和辣。</p>
        <p v-else-if="state.stageIndex === 2"><b>打个比方，</b>这就像厨师给酱汁配方打完分，只用得分大于 0 的配方。得了负分的配方，用量就记为 0。</p>
        <p v-else><b>打个比方，</b>这就像厨师按比例调好酱汁，再把酸、甜、咸、辣的程度写回一张新卡。卡片还是 4 格，记录的是调好后的味道。</p>
      </div>
    </template>
    <template v-else>
      <template v-if="!done">
        <h2>{{ generation.text ? '接下来，哪个词更可能出现？' : '一句回答是怎么接出来的？' }}</h2>
        <p v-if="!generation.text">模型拿到上一步算出的数字，先猜回答会怎样开头。比如，回答晚饭能做什么，可以用「可以」开头，也可以用「建议」。</p>
        <p v-else>刚才你选了<b>「{{ generation.previous.selected }}」</b>。这次，模型会把原来的问题和「{{ generation.text }}」一起读，再猜后面会接什么。</p>
        <div class="prediction-example">
          <h3>三种接法 · 示例概率</h3>
          <div v-for="item in generation.next.candidates" :key="item.text" class="prediction-line">
            <span>{{ generation.text || '开头' }} → <b>{{ item.text }}</b></span>
            <span class="probability"><i :style="{width:item.weight+'%'}" /></span>
            <strong>{{ item.weight }}%</strong>
          </div>
        </div>
        <div class="network-note">
          <h3>一定要选最高的柱子吗？</h3>
          <p>柱子越高，模型觉得这个词越可能出现。比如「{{ generation.next.candidates[0].text }}」有 {{ generation.next.candidates[0].weight }}% 的机会，你也可以选「{{ generation.next.candidates[2].text }}」。</p>
          <p v-if="lastChoice === '道'">「一道」常用来介绍一道菜。接上「番茄」，就可以继续说「炒蛋」。</p>
          <p v-else-if="lastChoice === '碗'">「一碗」让人想到面或汤。换成「一道」，后面还可以接菜名。</p>
        </div>
      </template>
      <template v-else>
        <h2>同一个问题，能有几种回答？</h2>
        <p>你刚才每选一个词元，下一轮就多了一条线索。连最后的标点也算一个词元。</p>
        <div class="prediction-example">
          <h3>只换一个字，后面就能接出不同的菜名</h3>
          <p>可以做一<b>碗</b>番茄鸡蛋面。</p>
          <p>可以做一<b>道</b>番茄炒蛋。</p>
        </div>
        <p>这里由你来选。模型自己回答时，也会一次选一个词元，接回句子里，再预测下一个，直到遇到结束信号。</p>
      </template>
    </template>
  </aside>
</template>
