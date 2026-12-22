<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { buildCards, disposeObject, loadRoot, simpleCard } from './model.js'
import reference from '../data/demo/assets.json'

const props = defineProps({
  tokens: { type: Array, required: true },
  suggestedId: String,
  item: { type: Object, required: true },
  asset: { type: Object, default: () => reference },
})
const emit = defineEmits(['select'])
const host = ref(null)
const status = ref('loading')
const messages = {
  loading: '正在摆好卡片…', loaded: '', failed: '立体卡片没打开，简易卡片也能玩。', flat: '这里用平面卡片，一样可以点。',
}
let renderer, observer, model, frame
let cards = []
let faces = []
let request = 0
let disposed = false
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 2000)
const raycaster = new THREE.Raycaster()
camera.position.z = 1000
const tilt = 1.17
const key = new THREE.DirectionalLight('#ffffff', 2.06)
key.position.set(-5, 7, 8)
const edge = new THREE.DirectionalLight('#b3daff', .9)
edge.position.set(6, -5, 3)
scene.add(new THREE.HemisphereLight('#ffffff', '#b9d8ff', 1.45), key, edge)
// One shared glaze. Swap the mesh's material, never recolor the shared GLB.
const selectedGlaze = new THREE.MeshPhysicalMaterial({
  color: '#125eed', roughness: .5, specularIntensity: .10,
})

function layout() {
  if (!renderer || !host.value || !cards.length) return
  const bounds = host.value.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  camera.right = bounds.width
  camera.top = bounds.height
  camera.updateProjectionMatrix()
  renderer.setSize(bounds.width, bounds.height, false)
  host.value.querySelectorAll('[data-item-id]').forEach((button, i) => {
    const card = cards[i]
    const rect = button.getBoundingClientRect()
    const size = card.userData.size
    card.rotation.x = tilt
    card.scale.set(rect.width / size.x, 10 / Math.max(0.001, size.y), (rect.height - 4) / (Math.sin(tilt) * size.z))
    card.position.x = rect.left - bounds.left + rect.width / 2
    card.userData.y = bounds.height - button.offsetTop - rect.height / 2
  })
  render(false)
}

function render(animate) {
  cancelAnimationFrame(frame)
  if (!renderer || disposed) return
  const start = performance.now()
  const previous = cards.map(c => c.position.y)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  function draw(now) {
    const t = animate && !reduced ? Math.min(1, (now - start) / 190) : 1
    cards.forEach((card, i) => {
      const active = card.userData.itemId === props.item.itemId
      const face = faces[i]
      if (face) face.mesh.material = active ? selectedGlaze : face.original
      const target = card.userData.y + (active ? 6 : 0)
      card.position.y = target + (previous[i] - target) * (1 - t) ** 3
      card.position.z = active ? 12 : 0
    })
    renderer.render(scene, camera)
    if (t < 1) frame = requestAnimationFrame(draw)
  }
  draw(start)
}

function install(root, owner) {
  const next = buildCards(root, props.tokens)
  cards.forEach(c => scene.remove(c))
  disposeObject(model)
  model = owner
  cards = next
  faces = cards.map(card => {
    const mesh = card.getObjectByName('face')
    return mesh?.isMesh && !Array.isArray(mesh.material) ? { mesh, original: mesh.material } : null
  })
  scene.add(...cards)
  layout()
}

async function load() {
  if (!renderer || disposed) return
  const ticket = ++request
  status.value = 'loading'
  const fallback = simpleCard()
  fallback.children[0].material.color.set('#87bcff')
  fallback.children[1].material.color.set('#f6fbff')
  fallback.children[1].name = 'face'
  install(fallback, fallback)
  let loaded
  try {
    loaded = await loadRoot(props.asset)
    if (ticket !== request || disposed) return disposeObject(loaded.scene)
    install(loaded.root, loaded.scene)
    status.value = 'loaded'
  } catch {
    disposeObject(loaded?.scene)
    if (!disposed && ticket === request) status.value = 'failed'
  }
}

function pick(event) {
  const button = event.target.closest('[data-item-id]')
  if (renderer && event.detail > 0) {
    const bounds = host.value.getBoundingClientRect()
    const x = 2 * (event.clientX - bounds.left) / bounds.width - 1
    const y = 1 - 2 * (event.clientY - bounds.top) / bounds.height
    raycaster.setFromCamera({ x, y }, camera)
    let hit = raycaster.intersectObjects(cards, true)[0]?.object
    while (hit && hit.parent !== scene) hit = hit.parent
    if (hit) return emit('select', hit.userData.itemId)
  }
  if (button) emit('select', button.dataset.itemId)
}

function loseContext(event) {
  event.preventDefault()
  cancelAnimationFrame(frame)
  request++
  status.value = 'flat'
}

onMounted(() => {
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  } catch {
    status.value = 'flat'
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.domElement.addEventListener('webglcontextlost', loseContext)
  renderer.domElement.addEventListener('webglcontextrestored', load)
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.value.prepend(renderer.domElement)
  observer = new ResizeObserver(layout)
  observer.observe(host.value)
  load()
})
watch(() => [props.asset.url, props.asset.assetId, props.tokens], load, { flush: 'post' })
watch(() => props.item.itemId, () => render(true), { flush: 'post' })
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(frame)
  observer?.disconnect()
  renderer?.domElement.removeEventListener('webglcontextlost', loseContext)
  renderer?.domElement.removeEventListener('webglcontextrestored', load)
  disposeObject(model)
  selectedGlaze.dispose()
  renderer?.dispose()
  renderer?.forceContextLoss()
})
</script>

<template>
  <figure class="token-figure" :data-asset-state="status">
    <div ref="host" class="model-host" role="group" aria-label="选择文字卡片" @click="pick">
      <button v-for="t in tokens" :key="t.itemId" type="button" class="token-card" :data-item-id="t.itemId"
        :aria-label="t.text + '，编号 ' + t.tokenId + '，位置 ' + t.position" :aria-pressed="t.itemId === item.itemId">
        <small>{{ t.position }}</small>
        <strong>{{ t.text }}</strong>
        <span>{{ t.tokenId }}</span>
        <i v-if="t.itemId === suggestedId" class="try-dot" aria-hidden="true"></i>
      </button>
    </div>
    <figcaption><span>左上角是位置，下方是词元编号。</span><span v-if="messages[status]" role="status">{{ messages[status] }}</span></figcaption>
  </figure>
</template>
