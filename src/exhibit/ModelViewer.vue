<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import * as T from 'three'
import { disposeObject, loadRoot } from '../scenes/model.js'
import { steps } from '../state/interaction.js'
import { lightStudio, contact } from './studio.js'
import { assemble } from './display.js'
import { createDirector, frameSubject, interpolate, projectCue } from './director.js'
import { beat, duration, amountAt, stops, phaseAt, focusIndex, narration } from './dissection.js'
import assets from './assets.json'
import Icon from './Icon.vue'
import { useEmbeddingGuide } from './embeddingGuide.js'
import poster from './overview.webp?inline'

const props = defineProps({
  interaction: { type: Object, required: true },
  depth: Number,
  allowPick: Boolean,
  tourSplit: Number,
  motion: { type: Boolean, default: true },
})
const guided = computed(() => props.tourSplit !== undefined)
// Manual exploration and the three close-ups share a single WebGL context.
const detailMode = ref(false)
const story = ref()
const emit = defineEmits(['pick', 'navigate', 'available', 'manipulate'])
const { state, dispatch } = props.interaction
const overview = computed(() => state.stepId === 'intro')
const target = ref(null),
  status = ref('loading'),
  split = ref(props.depth ?? props.tourSplit ?? (overview.value ? 100 : 42))
const zoom = ref(1),
  hot = ref(''),
  grabbed = ref(false),
  spin = ref(false)
const anchors = ref([])
const inspectWeight = ref(false)
const picked = ref(null)
const activeIndex = computed(() =>
  focusIndex(
    props.interaction,
    phase.value,
    picked.value?.step === state.stepId ? picked.value.index : null,
  ),
)
const cues = computed(() => narration(props.interaction, inspectWeight.value, activeIndex.value))
const canInspect = computed(
  () =>
    status.value === 'ready' &&
    !guided.value &&
    ((state.stepId === 'embedding' && state.vectorExpanded) ||
      state.stepId === 'attention' ||
      state.stepId === 'ffn' ||
      (state.stepId === 'output' && !!props.interaction.generation.value.next)),
)
const phase = computed(() => phaseAt(split.value))
const flying = ref(false)
const running = ref(false)
const replayable = ref(true)
let pending,
  flight,
  elapsed = 0,
  time = 0,
  narratedStage = null
const lerp = T.MathUtils.lerp
const smooth = T.MathUtils.smoothstep
const cue = ref(null)
const tracking = ref(true)
let director, lastView, shot, manual, returning
function follow() {
  returning = null
  manual = null
  tracking.value = true
}
function freeView() {
  returning = null
  if (lastView) manual = { ...lastView, zoom: zoomShown }
  tracking.value = false
  shot = null
}
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
const ray = new T.Raycaster()
let renderer,
  observer,
  root,
  display,
  shadow,
  frame,
  disposed = false
let enterOnLoad = false
const fingers = new Map()
let pinch
let yaw,
  pitch,
  width,
  height,
  drag,
  splitShown = split.value / 100
let lastSplit,
  started = 0,
  roundStarted = -Infinity,
  lastTime = 0,
  animateUntil = 0,
  zoomShown = 1,
  autoSplit = false
const preset = {
  intro: [0.54, 0.31],
  input: [0.2, 0.81],
  embedding: [0.35, 0.56],
  attention: [0.14, 0.455],
  ffn: [0.12, 1.04],
  output: [0.29, 0.49],
}
const clamp = T.MathUtils.clamp
const title = (id) =>
  id === 'input' ? '词元输入' : id === 'output' ? '输出预测' : steps.find((s) => s.id === id).name
const labels = ['拆分文本', '查找向量', '汇集信息', '变换数值', '选出词元']
function resize() {
  if (!renderer || !target.value) return
  width = target.value.clientWidth
  height = target.value.clientHeight
  if (!width || !height) return
  if (flight) {
    flight.dest = target.value.getBoundingClientRect()
    const aspect = Math.max(width / height, flight.rect.width / flight.rect.height)
    flight.width = Math.round(height * aspect)
  }
  const drawWidth = flight?.width || width
  const previous = renderer.getSize(new T.Vector2())
  if (previous.x !== drawWidth || previous.y !== height) renderer.setSize(drawWidth, height, false)
  render()
}
function viewHeight(center) {
  const keyboard = props.interaction.measured && state.stepId === 'input'
  const span = overview.value ? 7.38 : keyboard ? 6.8 : state.stepId === 'output' ? 7.48 : 7.94
  const fit = overview.value
    ? 6.44 * (1 - splitShown) + 10.66 * splitShown
    : 4.28 + 1.4 * smooth(splitShown, 0, 0.42) + Math.max(0, splitShown - 0.5) * 0.65
  // Reserve the near corner even at full extension or on a diagonal view.
  const a = flight?.endYaw ?? yaw,
    b = flight?.endPitch ?? pitch
  const halfDepth = 2.77 * Math.abs(Math.sin(a)) + 1.51 * Math.abs(Math.cos(a)) + 0.33
  const lower = (center + 0.38 + 0.6 * splitShown) * Math.cos(b) + halfDepth * Math.sin(b)
  return Math.max(keyboard ? 4.65 : fit, (span * height) / width, overview.value ? 0 : lower * 2.14) / zoomShown
}
// Capture the actual on-screen projection before Vue moves the viewer to its other slot.
function prepare(id) {
  if (!display || !props.motion || status.value !== 'ready') return
  // A second tap can arrive mid-flight. Start from the live screen bounds
  // and separation, without snapping through the abandoned destination.
  const previous = flight
  if (previous) {
    display.restore()
    flight = null
  }
  const across = (!!previous || !overview.value) && id !== 'intro'
  pending = {
    rect: (previous ? renderer.domElement : target.value).getBoundingClientRect(),
    assembly: previous?.assembly ?? overview.value,
    startP: previous?.position ?? (overview.value ? 0 : 1),
    yaw,
    pitch,
    size: camera.top * 2,
    center: lastView?.y ?? 0.52,
    x: lastView?.x ?? 0,
    z: lastView?.z ?? 0,
    across,
    back: id === 'intro',
    focus: previous?.focus ?? (overview.value ? id : state.stepId),
    spread: previous?.spread ?? (overview.value ? splitShown : 1),
    detail: previous?.visibleDetail ?? (overview.value ? 0 : splitShown),
    hot: previous?.hot ?? hot.value,
  }
}
function beginFlight() {
  flight = pending
  pending = null
  flight.elapsed = 0
  flight.duration = guided.value ? 1270 : flight.across ? 1960 : flight.back ? 1220 : 1710
  shot = null
  follow()
  if (guided.value) splitShown = 0
  flight.endYaw = yaw
  flight.endPitch = pitch
  flight.yaw = yaw + Math.atan2(Math.sin(flight.yaw - yaw), Math.cos(flight.yaw - yaw))
  // Switch the internals only when folded into the deck. On the way back
  // we keep the actual selected token, mask or result until it retracts.
  if (flight.assembly) display.isolate(flight.focus)
  renderer.shadowMap.needsUpdate = true
  flying.value = true
  running.value = true
  replayable.value = false
  time = 0
  resize()
  requestDraw()
}
function finishFlight() {
  if (!flight) return
  display.restore()
  const crossed = flight.across && flight.focus !== state.stepId
  const flightScene = flight.assembly
  display.fold(flight.focus, 1)
  yaw = flight.endYaw
  pitch = flight.endPitch
  flight = null
  flying.value = false
  const style = renderer.domElement.style
  style.removeProperty('transform')
  style.removeProperty('width')
  style.removeProperty('left')
  if (overview.value || guided.value || props.depth != null) {
    running.value = false
    replayable.value = true
  }
  if (guided.value) {
    split.value = props.tourSplit
    autoSplit = true
  }
  if (props.depth != null) {
    split.value = props.depth
    splitShown = props.depth / 100
  }
  // The new framing must also be reached when a slow frame skipped the end of the transition.
  lastView = null
  if (flightScene !== overview.value || (crossed && !overview.value)) refresh()
  renderer.shadowMap.needsUpdate = true
  resize()
}
function frameFlight(view) {
  const f = flight
  const ratio = f.elapsed / f.duration
  const u = smooth(ratio, 0, 1)
  const leaving = f.across && ratio < 0.45
  const travel = f.across
    ? leaving
      ? 1 - smooth(ratio, 0, 0.39)
      : smooth(ratio, 0.51, 1)
    : f.back
      ? 1 - u
      : u
  const p = leaving || f.back ? travel * f.startP : travel
  f.position = p
  const dx = f.rect.left + f.rect.width / 2 - f.dest.left - f.dest.width / 2
  const dy = f.rect.top + f.rect.height / 2 - f.dest.top - f.dest.height / 2
  const scale = lerp(f.rect.height / f.dest.height, 1, u)
  // Move the same canvas. Keep a constant render buffer during the dolly so the GPU
  // does not reallocate the framebuffer on every animation frame.
  const style = renderer.domElement.style
  style.width = f.width + 'px'
  style.left = (width - f.width) / 2 + 'px'
  style.transform = 'translate3d(' + dx * (1 - u) + 'px,' + dy * (1 - u) + 'px,0) scale(' + scale + ')'
  yaw = lerp(f.yaw, f.endYaw, u) + 0.085 * Math.sin(Math.PI * u)
  pitch = lerp(f.pitch, f.endPitch, u)
  view.size = lerp(f.size, view.size, u)
  view.y = lerp(f.center, view.y, u)
  view.x = f.x * (1 - u)
  view.z = f.z * (1 - u)
  if (f.across) {
    // Move through the whole stack between chapters. Only the first part
    // contains the previous layer's disassembled pieces.
    view.size = lerp(Math.max(10.66, (7.38 * height) / width), view.size, travel)
    view.y = lerp(0.52, view.y, travel)
    view.x *= travel
    view.z *= travel
    pitch = lerp(preset.intro[1], pitch, travel)
    const turn = yaw - preset.intro[0]
    yaw = preset.intro[0] + Math.atan2(Math.sin(turn), Math.cos(turn)) * travel
  }
  view.yaw = yaw
  view.pitch = pitch
  const assembly = p < 0.83
  const focus = f.across && !leaving ? state.stepId : f.focus
  const changedLayer = f.across && focus !== f.focus
  if (assembly !== f.assembly || changedLayer) {
    display.restore()
    if (assembly !== f.assembly || !assembly) display.refresh(assembly ? 'intro' : state.stepId)
    if (assembly) display.isolate(focus)
    f.focus = focus
    f.assembly = assembly
    renderer.shadowMap.needsUpdate = true
  }
  const unfold = smooth(p, 0.83, 1)
  if (assembly) {
    display.pose(f.spread, f.hot, f.elapsed / 1500, yaw)
    display.depart(p)
  } else {
    f.visibleDetail = (leaving || f.back ? f.detail : (props.depth ?? props.tourSplit ?? 0) / 100) * unfold
    display.pose(f.visibleDetail, '', 0, yaw)
  }
  display.fold(f.focus, assembly ? 1 - smooth(p, 0.54, 0.83) : unfold)
  if (!assembly || p > 0.54) renderer.shadowMap.needsUpdate = true
}
function shotView(subject, view, now) {
  if (tracking.value && props.motion && !subject && running.value && !overview.value && lastView)
    return lastView
  if (!tracking.value || !props.motion || !subject || spin.value) {
    shot = null
    if (manual && !overview.value)
      return { ...manual, yaw, pitch, size: (manual.size * manual.zoom) / zoomShown }
    return view
  }
  const key = [
    state.stepId,
    subject.name,
    state.selectedItemId,
    state.generationIndex,
    state.vectorExpanded,
    inspectWeight.value,
    activeIndex.value,
  ].join('/')
  if (shot?.key !== key) {
    const narrative = running.value && !guided.value
    const span = narrative ? 1230 : 820
    const start = narrative ? elapsed - (elapsed % beat) : now
    shot = { key, from: lastView || view, start, span, narrative }
    requestDraw(span + 50)
  }
  const goal = frameSubject(subject, width / height, zoomShown)
  const position = ((shot.narrative ? elapsed : now) - shot.start) / shot.span
  if (position >= 1) return goal
  return interpolate(shot.from, goal, position)
}
function render(now = performance.now()) {
  if (!display || !width || !height || disposed || status.value !== 'ready') return
  const extra = Math.max(0, splitShown - 0.42)
  const bowl = state.stepId === 'output' && !props.interaction.generation.value.next
  const center = overview.value
    ? 0.52
    : {
        attention: 0.37 + 0.63 * smooth(splitShown, 0, 0.42) + extra * 0.6,
        embedding: 0.51 + 0.44 * smooth(splitShown, 0, 0.42) + extra * 0.27,
        ffn: 0.28,
        input: 0.15,
        output:
          (bowl ? 0.84 : 0.24 + 0.6 * smooth(splitShown, 0, 0.42)) + (bowl ? extra * 1.23 : extra * 0.35),
      }[state.stepId]
  let view = { x: 0, y: center, z: 0, size: viewHeight(center), yaw, pitch }
  const pulseTime = !props.motion
    ? 0.26
    : (replayable.value ? clamp(now - started, 0, 4200) : elapsed) / 1450
  let subject = null
  if (flight) frameFlight(view)
  else {
    const reveal = props.motion ? smooth(now - roundStarted, 0, 620) : 1
    display.pose(splitShown, hot.value, pulseTime, yaw, reveal)
    if (reveal < 1) renderer.shadowMap.needsUpdate = true
    const source = state.stepId === 'ffn' && split.value === 0 && replayable.value
    if (!overview.value && (source || splitShown > 0.012) && !spin.value) {
      subject = director.subject(
        source ? -1 : phase.value,
        splitShown,
        inspectWeight.value,
        activeIndex.value,
      )
    }
    // Keep all keys within reach when freely comparing token IDs.
    if (props.depth != null && !detailMode.value) subject = null
    if (returning && props.motion) {
      const fraction = (now - returning.start) / 680
      view = interpolate(
        returning.from,
        { ...view, yaw: preset[state.stepId][0], pitch: preset[state.stepId][1] },
        fraction,
      )
      if (fraction >= 1) returning = null
    } else view = shotView(subject, view, now)
  }
  lastView = view
  yaw = view.yaw
  pitch = view.pitch
  director.marker(subject, pulseTime)
  camera.top = view.size / 2
  camera.bottom = -view.size / 2
  camera.right = (view.size * (flight?.width ?? width)) / height / 2
  camera.left = -camera.right
  camera.updateProjectionMatrix()
  camera.position.set(
    view.x + 22 * Math.sin(yaw) * Math.cos(pitch),
    view.y + 22 * Math.sin(pitch),
    view.z + 22 * Math.cos(yaw) * Math.cos(pitch),
  )
  camera.lookAt(view.x, view.y, view.z)
  camera.updateMatrixWorld()
  cue.value = subject && !grabbed.value ? projectCue(subject, camera, width, height) : null
  if (!flight && !overview.value) display.fitLabels(camera)
  shadow.visible = !flight
  shadow.position.y = overview.value ? -1.48 - 2.44 * splitShown : -0.43 - splitShown * 0.6
  if (lastSplit !== splitShown) {
    renderer.shadowMap.needsUpdate = true
    lastSplit = splitShown
  }
  renderer.render(scene, camera)
  placeHint()
  if (overview.value && !flight) {
    // Project the right silhouette after rotating. Spread the names when
    // collapsed so their touch targets remain distinct.
    const axis = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    const extent = 2.72 * Math.abs(axis.x) + 1.46 * Math.abs(axis.z) + 0.2
    anchors.value = display.layers.map(({ id, base }, i) => {
      const point = base.position.clone().addScaledVector(axis, extent)
      point.y -= 0.13
      point.project(camera)
      const x = clamp(((point.x + 1) * width) / 2, 30, width - 8),
        y = clamp(((1 - point.y) * height) / 2, 10, height - 10)
      const gap = clamp(Math.min(height * 0.155, width * 0.257), Math.min(51, height * 0.17), height * 0.18)
      const labelY = height * 0.52 + (2 - i) * gap
      const bend = Math.max(x + 7, width * 0.94)
      const end = window.innerWidth <= 940 ? 12 : 30
      return {
        id,
        x,
        y,
        labelY,
        path:
          'M' + x + ' ' + y + ' H' + bend + ' L' + (width + end / 2) + ' ' + labelY + ' H' + (width + end),
      }
    })
  }
}
function requestDraw(ms = 0) {
  animateUntil = Math.max(animateUntil, performance.now() + ms)
  if (!frame && !disposed) frame = requestAnimationFrame(tick)
}
function tick(now) {
  frame = 0
  if (disposed || status.value !== 'ready') return
  const dt = Math.max(0, Math.min(60, now - (lastTime || now)))
  lastTime = now
  if (running.value) {
    const step = time ? Math.max(0, now - time) : 0
    time = now
    if (flight) {
      flight.elapsed += step
      if (flight.elapsed >= flight.duration) finishFlight()
    } else {
      elapsed += step
      const amount = !props.motion ? stops[Math.min(2, Math.floor(elapsed / beat))] : amountAt(elapsed)
      split.value = Math.ceil(amount)
      splitShown = amount / 100
      if (state.stepId === 'ffn') {
        const stage = stops.filter((stop) => amount >= stop).length
        if (state.stageIndex !== stage) {
          narratedStage = stage
          dispatch('seek', stage)
        }
      }
      if (elapsed >= duration) {
        running.value = false
        replayable.value = true
        started = now
        requestDraw(state.stepId === 'attention' ? 3800 : 0)
      }
    }
  }
  if (story.value) {
    const fraction = Math.min(1, elapsed / duration)
    story.value.style.setProperty('--story-progress', fraction)
  }
  const delta = replayable.value ? split.value / 100 - splitShown : 0
  const dz = zoom.value - zoomShown
  const ease = !props.motion ? 1 : 1 - Math.pow(0.79, Math.max(dt, 12) / 16)
  splitShown += Math.abs(delta) < 0.001 || !autoSplit ? delta : delta * ease
  zoomShown += Math.abs(dz) < 0.001 ? dz : dz * ease
  if (spin.value) yaw += dt * 0.0004
  render(now)
  if (
    spin.value ||
    running.value ||
    Math.abs(delta) > 0.001 ||
    Math.abs(dz) > 0.001 ||
    (props.motion && now < animateUntil)
  )
    requestDraw()
}
function pause() {
  // There is no resume button on the home screen.
  if (flight?.back || (flight && props.depth != null)) finishFlight()
  running.value = false
  time = 0
}
function takeOver() {
  if (flight) finishFlight()
  if (shot?.narrative) {
    shot.start = performance.now() - (elapsed - shot.start)
    shot.narrative = false
  }
  pause()
  if (!replayable.value) {
    replayable.value = true
    started = performance.now()
    requestDraw(state.stepId === 'attention' ? 3400 : 0)
  }
}
function explain() {
  if (running.value) return pause()
  dispatch('pause')
  if (replayable.value) {
    inspectWeight.value = false
    if (state.stepId === 'embedding' && !state.vectorExpanded) dispatch('toggle-vector')
    elapsed = 0
    if (state.stepId === 'ffn' && state.stageIndex) {
      narratedStage = 0
      dispatch('seek', 0)
    }
    reset()
    follow()
    shot = null
    split.value = splitShown = 0
  }
  replayable.value = false
  running.value = true
  time = 0
  requestDraw()
}
function showPart(i) {
  dispatch('pause')
  takeOver()
  separate(stops[i])
  elapsed = (i + 1) * beat
  if (state.stepId === 'ffn' && state.stageIndex !== i + 1) {
    narratedStage = i + 1
    dispatch('seek', i + 1)
  }
  if (state.stepId === 'embedding' && !state.vectorExpanded) dispatch('toggle-vector')
}
function scrub(event) {
  const amount = event.target.valueAsNumber
  dispatch('pause')
  separate(amount, false)
  if (state.stepId === 'ffn') {
    const stage = amount ? phaseAt(amount) + 1 : 0
    if (state.stageIndex !== stage) {
      narratedStage = stage
      dispatch('seek', stage)
    }
  }
}
function inspect(index) {
  if (!canInspect.value) return
  if (state.stepId === 'attention' && props.interaction.attentionSources.value[index]?.masked !== false)
    return
  if (props.depth != null) detailMode.value = true
  showPart(state.stepId === 'embedding' ? 2 : 1)
  picked.value = { step: state.stepId, index }
  started = performance.now()
  requestDraw(2050)
}
function toggleDetail(enabled = !detailMode.value) {
  if (overview.value || guided.value || status.value !== 'ready') return
  takeOver()
  detailMode.value = enabled
  if (enabled) {
    if (props.motion) explain()
    else showPart(0)
  } else {
    reset()
    if (lastView && props.motion) {
      returning = { start: performance.now(), from: lastView }
      requestDraw(740)
    }
  }
}
function restoreView() {
  if (detailMode.value) {
    zoom.value = 1
    const selection = picked.value
    showPart(phase.value)
    picked.value = selection
    shot = null
  } else toggleDetail(false)
}
function toggleSpin() {
  takeOver()
  freeView()
  spin.value = !spin.value
  requestDraw()
}
function reset() {
  returning = null
  picked.value = null
  inspectWeight.value = false
  takeOver()
  tracking.value = false
  manual = null
  shot = null
  const angles = preset[state.stepId]
  yaw = angles[0]
  pitch = angles[1]
  split.value = props.depth ?? props.tourSplit ?? (overview.value ? 100 : 42)
  zoom.value = 1
  hot.value = ''
  spin.value = false
  autoSplit = true
  requestDraw()
}
function separate(value, animated = true) {
  picked.value = null
  inspectWeight.value = false
  takeOver()
  follow()
  spin.value = false
  autoSplit = animated
  split.value = Number(value)
  requestDraw()
}
function magnify(delta) {
  takeOver()
  zoom.value = clamp(Math.round((zoom.value + delta) * 10) / 10, 0.7, 1.6)
  requestDraw()
}
function hover(value) {
  if (hot.value !== value) {
    hot.value = value
    if (renderer) renderer.shadowMap.needsUpdate = true
    requestDraw()
  }
}
function pick(e) {
  if (flight || guided.value || !display || !width || !height || status.value !== 'ready') return
  const rect = target.value.getBoundingClientRect()
  ray.setFromCamera(
    { x: (2 * (e.clientX - rect.left)) / width - 1, y: 1 - (2 * (e.clientY - rect.top)) / height },
    camera,
  )
  const pickable = []
  root.traverseVisible((obj) => {
    if ((obj.isMesh || obj.isSprite) && obj.material.opacity > 0.01) pickable.push(obj)
  })
  const hits = ray.intersectObjects(pickable, false)
  for (const hit of hits) {
    let obj = hit.object
    while (obj && obj !== root) {
      if (!obj.visible) break
      if (
        canInspect.value &&
        obj.userData.inspectIndex != null &&
        (props.depth == null ||
          (detailMode.value && state.stepId === 'embedding') ||
          (state.stepId === 'ffn' && state.stageIndex === 2 && obj.userData.action?.value === 2))
      )
        return { type: 'inspect', value: obj.userData.inspectIndex }
      const a = obj.userData.action
      if (a && overview.value === (a.type === 'step')) {
        if (props.depth == null) return a
        if (state.stepId === 'output' && a.type === 'choose') return a
        if (overview.value) return a
        if (props.allowPick && (a.type === 'select-item' || (state.stepId === 'ffn' && a.type === 'seek')))
          return a
      }
      obj = obj.parent
    }
    // A wrong choice in the output chart must not pick a correct one behind it.
    if (state.stepId === 'output') break
  }
}
function distance() {
  const [a, b] = fingers.values()
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
}
function down(e) {
  if (!display || e.button !== 0 || status.value !== 'ready') return
  takeOver()
  emit('manipulate')
  spin.value = false
  target.value.setPointerCapture(e.pointerId)
  if (e.pointerType === 'touch') {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size >= 2) {
      drag = null
      grabbed.value = true
      pinch = { distance: distance(), zoom: zoom.value }
      return
    }
  }
  drag = { x: e.clientX, y: e.clientY, yaw, pitch, id: e.pointerId }
}
function move(e) {
  if (pinch && fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (tracking.value) freeView()
    zoom.value = clamp((pinch.zoom * distance()) / pinch.distance, 0.7, 1.6)
    requestDraw()
    return
  }
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (!drag) {
    if (e.pointerType === 'mouse' && status.value === 'ready') {
      const a = pick(e)
      if (overview.value) hover(a?.value ?? '')
      target.value.style.cursor = a ? 'pointer' : 'grab'
    }
    return
  }
  if (e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (!grabbed.value && Math.hypot(dx, dy) < 5) return
  if (!grabbed.value) freeView()
  grabbed.value = true
  hot.value = ''
  yaw = drag.yaw - dx * 0.009
  pitch = clamp(drag.pitch + dy * 0.007, 0.075, 1.43)
  requestDraw()
}
function up(e) {
  if (fingers.delete(e.pointerId) && fingers.size < 2 && pinch) {
    pinch = null
    grabbed.value = false
  }
  if (!drag || drag.id !== e.pointerId) return
  if (!grabbed.value && e.type === 'pointerup') {
    const a = pick(e)
    if (a?.type === 'step') emit('navigate', a.value)
    else if (a?.type === 'inspect') inspect(a.value)
    else if (a && props.depth != null) emit('pick', a.value)
    else if (a) dispatch(a.type, a.value)
  }
  drag = null
  grabbed.value = false
  requestDraw()
}
function keyboard(e) {
  if (guided.value) return
  const turn = { ArrowRight: [-0.16, 0], ArrowLeft: [0.16, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[
    e.key
  ]
  if (!turn || !display) return
  e.preventDefault()
  takeOver()
  freeView()
  spin.value = false
  yaw += turn[0]
  pitch = clamp(pitch + turn[1], 0.075, 1.43)
  requestDraw()
}
function refresh() {
  if (!display) return
  display.refresh()
  renderer.shadowMap.needsUpdate = true
  started = performance.now()
  requestDraw(overview.value || state.stepId === 'attention' ? 3400 : 0)
}
watch(
  () => [
    state.stepId,
    state.selectedItemId,
    state.vectorExpanded,
    state.stageIndex,
    state.generationIndex,
    state.reviewAnswer,
    props.interaction.generation.value.text,
  ],
  ([id, selected, expanded, stage, index], [last, oldSelected, wasExpanded, oldStage, oldIndex]) => {
    const internal =
      (narratedStage === stage && id === 'ffn' && last === id && oldSelected === selected) ||
      (id === 'embedding' &&
        id === last &&
        oldSelected === selected &&
        !wasExpanded &&
        expanded &&
        (running.value || detailMode.value))
    narratedStage = null
    if (!display) {
      enterOnLoad = id !== last && !overview.value
      return
    }
    if (!internal) picked.value = null
    if (id !== last) {
      detailMode.value = false
      roundStarted = -Infinity
      elapsed = 0
      reset()
      zoomShown = 1
      if (
        props.depth == null &&
        !guided.value &&
        !overview.value &&
        props.motion &&
        status.value === 'ready'
      )
        explain()
      splitShown = split.value / 100
      if (pending) return beginFlight()
      if (guided.value) follow()
    } else if (props.depth != null && !detailMode.value) {
      if (flight) finishFlight()
      split.value = props.depth
      autoSplit = true
      inspectWeight.value = id === 'attention'
    } else if (!internal) {
      const interrupted = !replayable.value
      takeOver()
      follow()
      spin.value = false
      if (!guided.value && !overview.value) {
        if (id === 'attention' && selected !== oldSelected) {
          separate(63)
          inspectWeight.value = true
        } else if (id === 'embedding' && selected !== oldSelected) separate(63)
        else if (id === 'input' && selected !== oldSelected && split.value < 29) separate(63)
        else if (id === 'ffn' && (oldStage !== stage || selected !== oldSelected))
          separate(stage ? stops[stage - 1] : 0)
        else if (id === 'output' && oldIndex !== index)
          separate(props.interaction.generation.value.next ? 63 : 42)
        else if (interrupted) separate(Math.max(63, split.value))
      }
    }
    if (id === 'output' && last === id && oldIndex !== index && props.interaction.generation.value.next) {
      roundStarted = performance.now()
      requestDraw(680)
    }
    refresh()
    resize()
  },
  { flush: 'post' },
)
watch(
  () => state.temperature,
  () => {
    if (state.stepId !== 'output' || !display || pending) return
    if (flight) finishFlight()
    display.tune()
    renderer.shadowMap.needsUpdate = true
    requestDraw()
  },
  { flush: 'post' },
)
watch(
  () => props.tourSplit,
  (value) => {
    if (value !== undefined && !pending && !flight) separate(value)
  },
  { flush: 'post' },
)
watch(
  () => props.motion,
  (enabled) => {
    if (!enabled) {
      returning = null
      takeOver()
      spin.value = false
      manual = null
      shot = null
      tracking.value = false
      yaw = preset[state.stepId][0]
      pitch = preset[state.stepId][1]
    } else follow()
    requestDraw(1200)
  },
)
watch(
  () => state.isPlaying,
  (playing) => {
    if (playing) takeOver()
  },
)
function lost(event) {
  takeOver()
  event.preventDefault()
  detailMode.value = false
  status.value = 'flat'
  spin.value = false
}
function restore() {
  if (display) {
    status.value = 'ready'
    resize()
    refresh()
  }
}
onMounted(async () => {
  try {
    const canvas = target.value.querySelector('canvas')
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
    if (!context) {
      status.value = 'flat'
      return
    }
    renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
    renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 1.33, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restore)
    observer = new ResizeObserver(resize)
    observer.observe(target.value)
    const loaded = await loadRoot(assets.language_model)
    if (disposed) return disposeObject(loaded.scene)
    root = loaded.root
    scene.add(root)
    lightStudio(scene)
    root.traverse((obj) => {
      if (!obj.isMesh) return
      obj.receiveShadow = !obj.material.transparent
      obj.castShadow = obj.receiveShadow
    })
    shadow = contact(scene, 8.14, 5.6, 0, -3.6, 0, 0.46)
    display = assemble(root, props.interaction, props.depth != null)
    director = createDirector(scene, root, props.interaction)
    reset()
    if (!overview.value) follow()
    if (props.depth == null && overview.value && props.motion) splitShown = 0.4
    status.value = 'ready'
    if (props.depth == null && !guided.value && !overview.value && props.motion && enterOnLoad) explain()
    refresh()
    resize()
  } catch (error) {
    if (!disposed) {
      status.value = 'failed'
      console.warn('模型载入失败', error)
    }
  } finally {
    if (!disposed) emit('available')
  }
})
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(frame)
  observer?.disconnect()
  renderer?.domElement.removeEventListener('webglcontextlost', lost)
  renderer?.domElement.removeEventListener('webglcontextrestored', restore)
  display?.restore()
  disposeObject(scene)
  scene.environment?.dispose()
  renderer?.dispose()
  renderer?.forceContextLoss()
})
const hint = ref()
const embedding = computed(() => props.depth != null && state.stepId === 'embedding')
const embeddingGuide = useEmbeddingGuide(props.interaction, embedding, detailMode, status)
const suggested = computed(() =>
  state.vectorExpanded ? embeddingGuide.value?.target : props.interaction.selected.value,
)
const point = new T.Vector3()
function placeHint() {
  if (!hint.value || !embedding.value || !suggested.value) return
  const object = root?.getObjectByName('row_' + suggested.value.position)
  hint.value.hidden = !object || !!flight
  if (!object || flight) return
  point.set(0, 0, -0.95)
  object.localToWorld(point).project(camera)
  const inset = hint.value.offsetWidth / 2 + 4
  hint.value.style.left = clamp(((1 + point.x) * width) / 2, inset, width - inset) + 'px'
  hint.value.style.top =
    clamp(((1 - point.y) * height) / 2, hint.value.offsetHeight * 1.42 + 4, height - 14) + 'px'
}
watch(
  () => props.depth,
  () => {
    if (props.depth == null || detailMode.value || !display || pending || flight) return
    split.value = props.depth
    autoSplit = true
    requestDraw()
  },
  { flush: 'post' },
)
defineExpose({ reset, prepare, pause, canInspect, activeIndex, inspect, status, detailMode, toggleDetail, embeddingGuide })
</script>

<template>
  <div
    class="viewer"
    :class="{ atlas: overview, flying, tracking: tracking && !flying && !overview && motion }"
    :data-model-state="status"
    :data-split="split"
    :data-motion="flying ? 'focus' : running ? 'explain' : 'idle'"
  >
    <div class="model-area">
      <div
        class="viewport"
        ref="target"
        :class="{ grabbed }"
        tabindex="0"
        :aria-label="guided ? '三维模型，拖动可暂停导览并旋转' : '三维模型，拖动或按方向键旋转'"
        @keydown="keyboard"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @pointerleave="!drag && hover('')"
        @lostpointercapture="up"
      >
        <button
          v-if="embedding && suggested && !detailMode && status === 'ready'"
          ref="hint"
          type="button"
          :class="state.vectorExpanded ? 'pick-hint compare-row' : 'open-vector'"
          @pointerdown.stop
          @pointerup.stop
          @keydown.stop
          @click.stop="emit('pick', suggested.itemId)"
        >
          <template v-if="!state.vectorExpanded">
            <strong>{{ suggested.text }} · {{ suggested.tokenId }}</strong>
            <span>展开查看数值 ﹀</span>
          </template>
          <template v-else>点这里看「{{ suggested.text }}」</template>
        </button>
        <canvas aria-hidden="true" v-show="status === 'ready'" />
        <div
          v-if="(depth == null || detailMode) && cue && status === 'ready'"
          class="callout"
          :class="{ right: cue.right }"
          :data-part="cue.name"
          aria-hidden="true"
        >
          <svg>
            <path class="lead back" :d="cue.path" />
            <path class="lead" :d="cue.path" />
            <circle class="halo" :cx="cue.x" :cy="cue.y" r="8.5" />
            <circle :cx="cue.x" :cy="cue.y" r="4.8" />
          </svg>
          <span class="label">{{ cue.caption }}</span>
        </div>
        <template v-if="status !== 'ready'">
          <img
            v-if="overview"
            class="poster"
            :src="poster"
            alt="从底部的文字卡片到顶部的番茄鸡蛋面，五层教学模型预览"
          />
          <div v-if="interaction.measured && state.stepId === 'input'" class="hy-keygrid hy-flat"
            @pointerdown.stop @pointerup.stop>
            <button v-for="t in interaction.stepItems.value" :key="t.itemId"
              :aria-pressed="t.itemId === state.selectedItemId" @click="emit('pick', t.itemId)">
              {{ t.text }}<small>{{ t.tokenId }}</small>
            </button>
          </div>
          <div
            v-else-if="embedding && status !== 'loading'"
            class="flat-lookup"
            @pointerdown.stop
            @pointerup.stop
          >
            <button v-if="!state.vectorExpanded" class="do-it" @click="emit('pick', suggested.itemId)">
              展开查看数值
            </button>
            <button
              v-else
              v-for="t in interaction.stepItems.value"
              :key="t.itemId"
              @click="emit('pick', t.itemId)"
            >
              {{ t.text }}
            </button>
          </div>
          <p v-else class="model-status" role="status">
            {{
              status === 'loading'
                ? '正在载入模型…'
                : overview
                  ? '当前为静态预览，点击标注继续。'
                  : '当前使用平面模式，仍可点选和回看。'
            }}
          </p>
        </template>
        <svg v-if="overview && status === 'ready'" class="leaders" aria-hidden="true">
          <g v-for="a in anchors" :key="a.id" :class="{ hot: hot === a.id }">
            <path :d="a.path" />
            <circle :cx="a.x" :cy="a.y" r="4" />
          </g>
        </svg>
      </div>
      <div class="layer-index" v-if="overview" role="group" aria-label="逐层探索">
        <button
          v-for="(s, i) in steps"
          :key="s.id"
          type="button"
          :data-layer="s.id"
          :class="{ hot: hot === s.id }"
          :style="{ top: status === 'ready' && anchors[i] ? anchors[i].labelY + 'px' : 82 - i * 16 + '%' }"
          @pointerenter="hover(s.id)"
          @pointerleave="hover('')"
          @focus="hover(s.id)"
          @blur="hover('')"
          @click="emit('navigate', s.id)"
        >
          <span>0{{ i + 1 }}</span
          ><strong>{{ title(s.id) }}</strong
          ><Icon name="chevron" />
          <small>{{ labels[i] }}</small>
        </button>
      </div>
    </div>
    <div
      class="viewer-bar"
      v-if="(depth == null || (overview && depth > 0)) && status === 'ready' && !guided"
      role="group"
      aria-label="模型控制"
    >
      <button
        class="spin"
        type="button"
        :aria-pressed="spin"
        :aria-label="spin ? '停止旋转' : '自动旋转'"
        :title="spin ? '停止旋转' : '自动旋转'"
        @click="toggleSpin"
      >
        <Icon :name="spin ? 'pause' : 'rotate'" />
      </button>
      <i />
      <button
        type="button"
        class="split"
        :aria-label="split > 50 ? '合拢模型' : '拆开模型'"
        @click="separate(split > 50 ? 0 : 100)"
      >
        <Icon :name="split > 50 ? 'stack' : 'box'" />{{ split > 50 ? '合拢' : '拆开' }}
      </button>
      <input
        aria-label="模型拆解程度"
        type="range"
        min="0"
        max="100"
        :value="split"
        :style="{ '--fill': split + '%' }"
        @input="separate($event.target.value, false)"
      />
      <i />
      <button type="button" aria-label="缩小" title="缩小" :disabled="zoom <= 0.7" @click="magnify(-0.1)">
        <Icon name="minus" />
      </button>
      <button type="button" aria-label="放大" title="放大" :disabled="zoom >= 1.6" @click="magnify(0.1)">
        <Icon name="plus" />
      </button>
      <button type="button" aria-label="复位视角" title="复位视角" @click="reset">
        <Icon name="reset" />
      </button>
    </div>
    <div
      v-if="depth != null && !overview && status === 'ready'"
      class="view-tools"
      role="group"
      aria-label="模型控制"
    >
      <button aria-label="缩小" title="缩小" :disabled="zoom <= 0.7" @click="magnify(-0.1)">
        <Icon name="minus" />
      </button>
      <button aria-label="放大" title="放大" :disabled="zoom >= 1.6" @click="magnify(0.1)">
        <Icon name="plus" />
      </button>
      <button aria-label="复位视角" title="复位视角" @click="restoreView"><Icon name="reset" /></button>
    </div>
    <Teleport
      v-if="(depth == null || detailMode) && !overview && !guided && status === 'ready'"
      defer
      to="#story-slot"
      :disabled="depth == null"
    >
      <section ref="story" class="story" :class="{ 'in-progress': !replayable }" aria-label="分步拆解讲解">
        <div class="beats">
          <button
            class="story-play"
            @click="explain"
            :aria-label="running ? '暂停拆解' : replayable ? '重播拆解' : '继续拆解'"
          >
            <Icon :name="running ? 'pause' : replayable ? 'reset' : 'play'" />
            {{ running ? '暂停' : replayable ? '重播' : '继续' }}
          </button>
          <button v-for="([name], i) in cues" :key="name" :aria-pressed="phase === i" @click="showPart(i)">
            <span>0{{ i + 1 }}</span
            >{{ name }}
          </button>
          <input
            v-if="detailMode"
            class="scrub"
            type="range"
            min="0"
            max="100"
            aria-label="部件拆解程度"
            :aria-valuetext="split + '% · ' + cues[phase]?.[0]"
            :value="split"
            @input="scrub"
          />
        </div>
        <p aria-live="polite" :key="phase">{{ cues[phase]?.[1] }}</p>
      </section>
    </Teleport>
  </div>
</template>
