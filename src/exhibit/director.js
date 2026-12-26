import * as T from 'three'
import { percent } from '../state/probability.js'
import { formatValue } from '../state/lesson.js'
import { mealFor } from '../state/continuations.js'

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp
const mix = T.MathUtils.lerp
const world = (object, x = 0, y = 0, z = 0) => object.localToWorld(vec(x, y, z))

// Amber registration lines belong to the 3D assembly. They follow rotation,
// perspective and occlusion, and never intercept a pointer intended for a part.
function outline(width, depth, radius) {
  const w = width / 2,
    d = depth / 2
  const path = new T.CurvePath()
  const corners = [
    [w - radius, d - radius],
    [-w + radius, d - radius],
    [-w + radius, -d + radius],
    [w - radius, -d + radius],
  ]
  const points = []
  for (const [i, [cx, cz]] of corners.entries()) {
    for (let j = 0; j <= 8; j++) {
      const a = ((i + j / 8) * Math.PI) / 2
      points.push(vec(cx + radius * Math.cos(a), 0, cz + radius * Math.sin(a)))
    }
  }
  points.forEach((p, i) => path.add(new T.LineCurve3(p, points[(i + 1) % points.length])))
  return new T.TubeGeometry(path, 160, 0.018, 8, true)
}

function highlighting(scene) {
  const mount = new T.Group()
  mount.name = 'exhibit_focus'
  scene.add(mount)
  const lit = new T.MeshBasicMaterial({ color: 0xff880b })
  const halo = new T.MeshBasicMaterial({
    color: 0xffb52f,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  })
  // ReLU acts on one pair at a time. The bridge follows both moving banks.
  const pair = new T.Group()
  const startRing = new T.Mesh(new T.TorusGeometry(0.225, 0.012, 10, 64).rotateX(Math.PI / 2), lit)
  const wire = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 1, 12), lit)
  const arrow = new T.Mesh(new T.ConeGeometry(0.059, 0.13, 16), lit)
  const light = new T.Mesh(
    new T.SphereGeometry(0.036, 12, 10),
    new T.MeshBasicMaterial({ color: 0xfff7bd }),
  )
  const up = vec(0, 1, 0)
  pair.add(startRing, wire, arrow, light)
  scene.add(pair)
  const styles = new Map()
  function make(kind) {
    const group = new T.Group()
    const dims = {
      cap: [0.723, 1.13, 0.12],
      id: [0.53, 0.308, 0.07],
      socket: [0.74, 1.13, 0.12],
      strip: [0.413, 2.76, 0.055],
      bank: [0.54, 3.06, 0.185],
      short: [0.54, 2.12, 0.185],
      plinth: [1.47, 1.015, 0.155],
    }[kind]
    const geo = dims ? outline(...dims) : new T.TorusGeometry(1, 0.041, 10, 80).rotateX(Math.PI / 2)
    const edge = new T.Mesh(geo, lit)
    const glow = new T.Mesh(geo, halo)
    if (dims) glow.scale.set(1 + 0.055 / dims[0], 1.35, 1 + 0.055 / dims[1])
    else glow.scale.setScalar(1.075)
    group.add(edge, glow)
    group.traverse((o) => {
      o.raycast = () => {}
    })
    styles.set(kind, group)
    mount.add(group)
    return group
  }
  return (spec, t) => {
    pair.visible = !!spec?.from
    if (pair.visible) {
      const { from, at } = spec
      const direction = at.clone().sub(from)
      startRing.position.copy(from)
      wire.scale.y = direction.length()
      wire.quaternion.setFromUnitVectors(up, direction.normalize())
      wire.position.lerpVectors(from, at, 0.5)
      arrow.quaternion.copy(wire.quaternion)
      arrow.position.lerpVectors(from, at, 0.78)
      light.position.lerpVectors(from, at, 0.15 + 0.55 * ((t * 1.35) % 1))
    }
    mount.visible = !!spec
    if (!spec) return
    const active = styles.get(spec.kind) ?? make(spec.kind)
    for (const shape of styles.values()) shape.visible = shape === active
    mount.position.copy(spec.at)
    mount.rotation.set(0, spec.angle || 0, 0)
    mount.scale.copy(spec.scale || vec(1, 1, 1))
    halo.opacity = 0.25 + 0.1 * Math.cos(4 * t)
  }
}

// A shot is sampled *after* pose() moves each part. The pin is an actual world
// point on a part. The optical centre includes enough room for related pieces.
export function createDirector(scene, root, session) {
  const objects = new Map()
  root.traverse((o) => {
    if (o.name) objects.set(o.name, o)
  })
  const node = (name) => objects.get(name)
  const marker = highlighting(scene)
  const { state } = session
  function subject(i, split, inspectWeight, index) {
    const item = session.selected.value
    const close = (name, label, at, kind, pin, center, span, height, yaw, pitch, scale, angle) => ({
      name,
      label,
      at,
      kind,
      pin,
      center,
      span,
      height,
      yaw,
      pitch,
      scale,
      angle,
    })
    const round = (r) => vec(r, r, r)
    switch (state.stepId) {
      case 'input': {
        const key = node(item.itemId)
        const foot = node('key_foot_' + item.position)
        const cap = world(key, 0, 0.24, 0)
        if (i === 0)
          return close(
            'token',
            '词元 · ' + item.text,
            cap,
            'cap',
            world(key, -0.345, 0.24, -0.2),
            vec(cap.x * 0.41, cap.y - 0.18, cap.z * 0.28),
            6.75,
            4.36,
            0.14,
            0.97,
          )
        if (i === 1)
          return close(
            'token-id',
            '词表编号 · ' + item.tokenId,
            world(key, 0, 0.248, 0.22),
            'id',
            world(key, 0.255, 0.248, 0.22),
            cap.clone().add(vec(0, -0.12, 0.08)),
            4.04,
            2.98,
            -0.13,
            1.12,
          )
        const at = world(foot, 0, 0.042, 0)
        return close(
          'position',
          '位置 ' + item.position + ' · 第 ' + (item.position + 1) + ' 个',
          at,
          'socket',
          world(foot, -0.346, 0.048, 0.12),
          cap
            .clone()
            .lerp(at, 0.55)
            .add(vec(0, 0.02, 0.18)),
          3.72,
          2.7,
          0.32,
          0.61,
        )
      }
      case 'embedding': {
        const col = node('row_' + item.position)
        const at = world(col)
        const opened = state.vectorExpanded
        const dim = vec(col.scale.x, 1, col.scale.z)
        if (!opened || i === 0)
          return close(
            'row',
            '查表 · ' + item.tokenId,
            at,
            'strip',
            world(col, -0.19, 0, 0.56),
            vec(at.x * 0.63, at.y + 0.23, 0),
            6.34,
            4.32,
            0.29,
            0.78,
            dim,
            col.rotation.y,
          )
        if (i === 1)
          return close(
            'vector',
            '取出 ' + session.vector.value.length + ' 个数',
            at,
            'strip',
            world(col, -0.19, 0, 0.52),
            at.clone().add(vec(0, 0.1, 0)),
            5.42,
            4.07,
            -0.36,
            0.44,
            dim,
            col.rotation.y,
          )
        const values = session.vector.value
        const k = index
        const bar = col.children[k]
        const tip = world(col, 0, bar.position.y * 2, bar.position.z)
        return close(
          'component',
          '第 ' + (k + 1) + ' 维 · ' + formatValue(values[k]),
          tip,
          'cap',
          world(col, 0, bar.position.y * 2, bar.position.z + (k > 1 ? 0.248 : -0.248)),
          at.clone().add(vec((k - 1.5) * 0.16, 0.41, 0)),
          5.22,
          3.48,
          0.35,
          0.26,
          vec(0.84, 1, 0.7),
          col.rotation.y,
        )
      }
      case 'attention': {
        const sources = session.attentionSources.value
        const strong = sources.reduce((a, b) => (a.weight >= b.weight ? a : b))
        const chosen =
          sources[index] ?? (i === 1 && !inspectWeight ? strong : sources.find((s) => s.selected))
        const port = node(chosen.itemId)
        const center = node('query')
        if (i === 0) {
          const at = world(port, 0, 0.105, 0)
          const n = sources.filter((s) => !s.masked).length
          return close(
            'context',
            '可参考 · ' + n + ' 段',
            at,
            'ring',
            world(port, at.x > 0 ? 0.46 : -0.46, 0.12, 0),
            vec(at.x * 0.2, at.y + 0.32, 0.42),
            7.05,
            4.1,
            0.04,
            0.75,
            round(0.485),
          )
        }
        if (i === 1) {
          const at = world(port, 0, 0.3, 0)
          return close(
            'weight',
            (index != null ? '来源权重' : inspectWeight ? '当前权重' : '最大权重') +
              ' · ' +
              chosen.weight +
              '%',
            at,
            'ring',
            world(port, at.x > 0 ? 0.48 : -0.48, 0.3, 0),
            vec(at.x * 0.65, at.y + 0.44, 0.18),
            5.67,
            4.14,
            at.x < 0 ? -0.23 : 0.22,
            0.55,
            round(0.498),
          )
        }
        const at = world(center, 0, 0.078, 0)
        return close(
          'query',
          '加权求和',
          at,
          'ring',
          world(center, 0.552, 0.078, 0.02),
          at.clone().add(vec(0, -0.54, 0.17)),
          5.23,
          4.11,
          0.32,
          0.34,
          round(0.6),
        )
      }
      case 'ffn': {
        const groups = session.transforms.value
        const stage = i + 1
        const bank = node('stage_' + stage)
        const at = world(bank, 0, 0.09, 0)
        if (i < 0)
          return close(
            'ffn-input',
            '输入 · 4 维',
            at,
            'short',
            world(bank, -0.27, 0.09, -0.49),
            vec(at.x + 0.6, at.y + 0.14, 0),
            5.46,
            4.3,
            0.25,
            0.86,
          )
        if (i === 1) {
          const j = index
          const unit = node('unit_2_' + j)
          const from = world(node('unit_1_' + j))
          const to = world(unit)
          const caption = formatValue(groups[1][j]) + ' → ' + formatValue(groups[2][j])
          const comparison = close(
            'relu',
            caption,
            to,
            'ring',
            to.clone().add(vec(0.219, 0.01, 0)),
            from
              .clone()
              .lerp(to, 0.52)
              .multiply(vec(1, 1, 0.76)),
            4.21,
            3.22,
            0.035,
            0.96,
            round(0.223),
          )
          return { ...comparison, from }
        }
        const short = stage === 3
        return close(
          short ? 'projection' : 'expanded',
          short ? '投影 · 4 维' : '展开 · 6 维',
          at,
          short ? 'short' : 'bank',
          world(bank, 0.27, 0.09, -0.49),
          vec(at.x - 0.53, at.y + 0.16, 0.1),
          5.52,
          4.22,
          short ? -0.25 : 0.24,
          0.88,
        )
      }
      case 'output': {
        const frame = session.generation.value.next
        if (!frame) {
          const meal = mealFor(session.generation.value.text)
          const plated = meal === 'plate'
          const bowl = node(plated ? 'tomato_plate' : 'noodle_bowl')
          const middle = meal === 'noodles' ? 'noodle_strands' : 'noodle_broth'
          const layer = node(
            plated
              ? ['dish_sauce', 'dish_curd', 'dish_skin'][i]
              : ['noodle_broth', middle, node('noodle_yolk').visible ? 'noodle_yolk' : 'noodle_onion'][i],
          )
          const at = world(bowl, 0, (plated ? 0.31 : 0.73) + layer.position.y, 0)
          const pin = at.clone().add(vec(0.86, 0, 0))
          return close(
            ['bowl', 'noodles', 'answer'][i],
            ['标点 · 生成结束', '重读上下文', '完整回答'][i],
            at,
            'ring',
            pin,
            vec(0, (plated ? 0.54 : 0.97) + split * 1.15, 0),
            5.77,
            4.87,
            [0.17, -0.24, 0.42][i],
            (plated ? [0.81, 0.52, 0.59] : [0.59, 0.32, 0.42])[i],
            round(i === 2 ? 0.89 : 1.14),
          )
        }
        const chosen = index ?? frame.candidates.findIndex((c) => c.text === frame.selected)
        const pad = node('candidate_' + chosen)
        const bar = node('bar_' + chosen)
        const top = node('lid_' + chosen)
        const at = world(pad, 0, 0.03, 0)
        const lid = world(top, 0, 0.054, 0)
        const tip = world(pad, 0, 0.016 + bar.position.y * 2, 0)
        if (i === 0)
          return close(
            'candidates',
            '本轮候选 · 3 个',
            at,
            'plinth',
            at.clone().add(vec(-0.67, 0, 0.426)),
            vec(0, at.y + 0.36, 0.5),
            6.88,
            4.26,
            0.26,
            0.6,
          )
        if (i === 1)
          return close(
            'probability',
            '示例概率 · ' + percent(frame.candidates[chosen]),
            tip,
            'plinth',
            tip.clone().add(vec(chosen === 0 ? -0.709 : 0.709, 0, 0.3)),
            vec(at.x * 0.09, at.y + 1.12, 0.73),
            5.96,
            4.48,
            (chosen - 1) * 0.135,
            0.33,
          )
        return close(
          'next',
          '接上「' + frame.selected + '」',
          lid,
          'plinth',
          lid.clone().add(vec(0.692, 0, 0.41)),
          lid.clone().add(vec(0.26, -0.46, 0)),
          4.56,
          3.72,
          0.22,
          0.4,
        )
      }
    }
  }
  return { subject, marker }
}

// Blend from the previous rendered pose, even if the viewer clicks another
// part before a shot has landed. Re-evaluate the destination as it unfolds.
export function frameSubject(s, ratio, zoom) {
  return {
    x: s.center.x,
    y: s.center.y,
    z: s.center.z,
    size: Math.max(s.height, s.span / ratio) / zoom,
    yaw: s.yaw,
    pitch: s.pitch,
  }
}
export function interpolate(start, end, t) {
  const turn = end.yaw - start.yaw
  const u = T.MathUtils.smootherstep(t, 0, 1)
  return {
    x: mix(start.x, end.x, u),
    y: mix(start.y, end.y, u),
    z: mix(start.z, end.z, u),
    size: mix(start.size, end.size, u),
    pitch: mix(start.pitch, end.pitch, u),
    yaw: start.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * u,
  }
}

export function projectCue(s, camera, width, height) {
  const p = s.pin.clone().project(camera)
  if (Math.abs(p.x) > 0.955 || Math.abs(p.y) > 0.94 || height < 112) return null
  // Route the leader from the part's exposed edge, keeping clear of its
  // number and any labels immediately above the assembly.
  const right = p.x > s.at.clone().project(camera).x
  const x = ((p.x + 1) * width) / 2,
    y = ((1 - p.y) * height) / 2
  const offset = clamp(width * 0.115, 43, 94)
  const sx = right ? width - offset : offset
  const sy = height * (window.innerWidth <= 760 ? 0.02 : 0.05) + (height < 225 ? 11 : 16)
  const dx = x - sx,
    dy = y - sy
  const bend = clamp(Math.abs(dx) * 0.39, 0, Math.abs(dy))
  const mid = sx + Math.sign(dx) * bend
  const end = y - Math.sign(dy) * bend
  // Keep the probability leader in the gap between candidates.
  const gap = (right ? 1 : -1) * Math.min(width * 0.036, (0.15 * height) / (2 * camera.top))
  const route = clamp(x + gap, 10, width - 10)
  const path =
    s.name === 'probability'
      ? 'M' + sx + ' ' + sy + ' H' + route + ' V' + (y - Math.abs(gap)) + ' L' + x + ' ' + y
      : 'M' + sx + ' ' + sy + ' V' + end + ' L' + mid + ' ' + y + ' H' + x
  return {
    name: s.name,
    caption: s.label,
    right,
    x,
    y,
    path,
  }
}
