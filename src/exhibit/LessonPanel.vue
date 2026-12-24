<script setup>
import { computed } from 'vue'
import '../scenes/scenes.css'
import VectorBars from '../scenes/VectorBars.vue'

const props = defineProps({ interaction: Object, done: Boolean })
const { state, selected, vector, transforms, generation, attentionSources } = props.interaction
const hidden = computed(() => attentionSources.value.filter(s => s.masked).length)
const values = computed(() => state.stepId === 'embedding' ? vector.value : transforms.value[state.stageIndex])
const stages = ['输入', '展开', '激活', '投影']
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
        <h3>为什么「{{ selected.text }}」的编号是 {{ selected.tokenId }}？</h3>
        <p>词元的编号就像同学的学号，是编词表时分配的。在这张词表里，「{{ selected.text }}」的编号是 <b>{{ selected.tokenId }}</b>。换一张词表，同一个词元的编号也可能不同。</p>
      </div>
      <p>下一步，我们就用这个编号去查一组数字。</p>
    </template>
    <template v-else-if="state.stepId === 'embedding'">
      <h2>为什么要查表？</h2>
      <p>编号像学号，能帮模型找到表里的一行。这一行数字叫作<b>向量</b>。</p>
      <div class="sample lm-scenes">{{ selected.text }}　→　编号 {{ selected.tokenId }}
        <VectorBars v-if="done" :values="values" :scale="Math.max(1,...values.map(Math.abs))" />
      </div>
      <p>{{ done ? '蓝色向上表示正数，橙色向下表示负数。模型怎样用这些数联系前文呢？' : '用上一步得到的编号，找出对应的数字。' }}</p>
    </template>
    <template v-else-if="state.stepId === 'attention'">
      <h2>{{ hidden ? '为什么有些线消失了？' : '哪些文字能连到这里？' }}</h2>
      <p>模型只能参考当前位置和前文。{{ hidden ? '后面的 ' + hidden + ' 段还没读到，所以占比为零。' : '这里把句子分成四段，线越粗，这一段占的比例越大。' }}</p>
      <div class="sample shares"><span v-for="(s,i) in attentionSources" :key="s.itemId" :class="{ muted:s.masked }">{{ ['家里有','食材','晚饭','提问'][i] }}<br>{{ s.weight }}%</span></div>
      <p>{{ done ? '按比例汇集信息后，模型会继续加工每个位置上的数字。' : '如果只读到「面条」，后面的「晚饭」还能连上吗？' }}</p>
    </template>
    <template v-else-if="state.stepId === 'ffn'">
      <h2>「{{ selected.text }}」的数字怎样变？</h2>
      <p>{{ ['上一步收集了前文信息。现在模型对每个位置分别计算。','把四个数按不同的方法组合，算出六个数。','本例把负数变为零，保留正数。','六个数重新组合成四个，数量和开始时一样，数值变了。'][state.stageIndex] }}</p>
      <div class="sample lm-scenes">{{ stages[state.stageIndex] }} · {{ values.length }} 个数
        <VectorBars :values="values" :scale="Math.max(1,...values.map(Math.abs))" />
      </div>
      <p v-if="done">加工前为 {{ transforms[0].join('，') }}。联系前文和加工数字会重复多次，最后才预测下一个词元。</p>
    </template>
    <template v-else>
      <h2>{{ done ? '一句话是怎样接出来的？' : '下一块文字会是什么？' }}</h2>
      <p v-if="done">刚才共接上了 {{ generation.total }} 个词元，连句号也是其中一个。</p>
      <template v-else>
        <p>模型给候选词元算出概率。柱子越高，这一轮接上它的可能性越大。</p>
        <div class="sample"><p v-for="item in generation.next.candidates" :key="item.text">{{ item.text }}　<progress :value="item.weight" max="100" />　{{ item.weight }}%</p></div>
      </template>
      <p>每接上一块，新文字也会参与下一轮预测。概率高不代表内容一定正确。</p>
    </template>
  </aside>
</template>
