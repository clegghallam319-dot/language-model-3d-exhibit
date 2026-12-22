<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { disposeObject, loadRoot } from './model.js'

const props = defineProps({
  sources: { type: Array, required: true },
  selected: { type: Object, required: true },
  suggestedId: String,
  asset: Object,
})
defineEmits(['select'])

const anchors = ref(null)
const status = ref('procedural')
let ticket = 0

// 读取正视图的横向锚点。纵向空间由响应式布局分配。
async function readAnchors() {
  const id = ++ticket
  anchors.value = null
  const asset = props.asset
  if (!asset) {
    status.value = 'procedural'
    return
  }
  status.value = 'loading'
  let loaded
  try {
    loaded = await loadRoot(asset)
    if (ticket !== id) return
    const { root } = loaded
    root.updateWorldMatrix(true, true)
    const points = props.sources.map(source => {
      const name = asset.nodes?.[source.itemId] ?? source.itemId
      return root.getObjectByName(name).matrixWorld.elements[12]
    })
    const query = root.getObjectByName(asset.query ?? 'query').matrixWorld.elements[12]
    const left = points[0]
    const width = points.at(-1) - left
    if (width <= 0 || points.some((v, i) => i && v <= points[i - 1])) throw new Error('来源锚点顺序错误')
    const project = x => 12.5 + (x - left) / width * 75
    if (project(query) < 25 || project(query) > 75) throw new Error('观察锚点超出范围')
    anchors.value = { xs: points.map(project), query: project(query) }
    status.value = 'loaded'
  } catch {
    if (ticket === id) status.value = 'failed'
  } finally {
    disposeObject(loaded?.scene)
  }
}
watch(() => props.asset, readAnchors, { immediate: true, deep: true })
onBeforeUnmount(() => ticket++)

const target = computed(() => anchors.value?.query ?? 50)
const lines = computed(() => props.sources.flatMap((s, i) => {
  if (s.masked || !s.weight) return []
  const x = (i + .5) / props.sources.length * 100
  const bend = anchors.value?.xs[i] ?? x
  return [{ ...s, x, path: 'M ' + x + ' 100 C ' + bend + ' 44 ' + target.value + ' 56 ' + target.value + ' 0' }]
}))
</script>

<template>
  <div class="attention-graph" :data-anchor-state="status">
    <div class="query-row">
      <div class="graph-query" :style="{left: target + '%'}">
        <small>读到</small><strong>{{ selected.text }}</strong>
      </div>
    </div>
    <div class="link-space">
    <svg class="links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"
      data-testid="attention-lines" :data-connections="lines.length">
      <g v-for="line in lines" :key="selected.itemId + line.itemId" :class="{own:line.selected}"
         :data-link="line.itemId" :stroke-width="1 + line.weight * 0.085">
        <path :d="line.path" vector-effect="non-scaling-stroke" />
        <path class="signal" :d="line.path" vector-effect="non-scaling-stroke" />
      </g>
    </svg>
    </div>
    <div class="graph-nodes" role="group" aria-label="选择观察片段" :style="{ '--count': sources.length }">
      <button v-for="s in sources" :key="s.itemId" :data-source-id="s.itemId" :data-masked="s.masked"
        :aria-pressed="s.selected" class="graph-node" type="button" @click="$emit('select', s.itemId)">
        <strong>{{ s.text }}</strong>
        <span :data-weight-for="s.itemId">{{ s.weight }}%</span>
        <i class="weight-track" aria-hidden="true"><i :style="{width:s.weight + '%'}"></i></i>
        <small>{{ s.masked ? '后文遮罩' : s.selected ? '当前位置' : '可以参考' }}</small>
        <i v-if="s.itemId === suggestedId" class="try-dot" aria-hidden="true"></i>
      </button>
    </div>
    <p v-if="status==='failed'" role="status">锚点未加载，已按等距位置显示连线。</p>
  </div>
</template>
