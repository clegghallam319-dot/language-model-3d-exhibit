import * as T from 'three'
import { buildInternals } from './internals.js'
import { contact, texture } from './studio.js'
import { separation, carrier, vectorSlice, weightDial } from './exploded.js'
import { percent } from '../state/probability.js'
import { mealFor } from '../state/continuations.js'
const ease = T.MathUtils.smoothstep
import { disposeObject } from '../scenes/model.js'
import { steps } from '../state/interaction.js'

const vec = (x, y, z) => new T.Vector3(x, y, z)
const format = (n) => n.toFixed(2)
const action = (object, type, value) => {
  object.userData.action = { type, value }
}
function color(mesh, hex) {
  if (!mesh.userData.tinted) {
    mesh.material = mesh.material.clone()
    mesh.userData.tinted = true
  }
  mesh.material.color.set(hex)
}

// Variable text is drawn on disposable planes or camera-facing labels.
// No Chinese text, probabilities or selected states are stored as GLB textures.
function label(parent, text, x, y, z, w, h, options = {}) {
  const { flat = false, background = '#ffffff', ink = '#163461', small = '', border } = options
  const W = Math.round((192 * w) / h),
    H = 192
  const paint = (ctx, subline = small) => {
    ctx.clearRect(0, 0, W, H)
    if (background) {
      ctx.fillStyle = background
      ctx.beginPath()
      ctx.roundRect(3, 3, W - 6, H - 6, 42)
      ctx.fill()
      if (border) {
        ctx.lineWidth = 6
        ctx.strokeStyle = border
        ctx.stroke()
      }
    }
    const line = (s, sz, cy, fitDigits = false) => {
      const font = size => '700 ' + size + 'px "Microsoft YaHei UI", "PingFang SC", sans-serif'
      ctx.font = font(sz)
      // Keep the entire vocabulary ID on the key. Only shrink digits that need it.
      if (fitDigits) {
        const ratio = W * 0.91 / ctx.measureText(s).width
        if (ratio < 1) ctx.font = font(Math.floor(sz * ratio))
      }
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText(s, W / 2, cy, W * (fitDigits ? 0.92 : 0.89))
    }
    ctx.fillStyle = ink
    line(text, subline ? 72 : 102, subline ? 70 : 100)
    if (subline) line(subline, 49, 145, options.keyId)
  }
  const map = texture(W, H, paint)
  const params = { map, transparent: true, depthWrite: false }
  const obj = flat
    ? new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial(params))
    : new T.Sprite(new T.SpriteMaterial({ ...params, depthTest: false }))
  if (flat) obj.rotation.x = -Math.PI / 2
  else {
    obj.scale.set(w, h, 1)
    obj.renderOrder = 8
  }
  obj.position.set(x, y, z)
  if (options.live) {
    obj.userData.setSubline = (value) => {
      paint(map.image.getContext('2d'), value)
      map.needsUpdate = true
    }
  }
  parent.add(obj)
  return obj
}

export function assemble(root, session, interactiveLabels = false) {
  const lesson = session.lesson
  const measured = session.measured === true
  const columns = Math.ceil(lesson.tokens.length / 2)
  const node = (name) => root.getObjectByName(name)
  const layers = steps.map(({ id }) => {
    const base = node(id),
      info = node(id + '_symbols')
    action(base, 'step', id)
    return { id, base, info, deck: node(id + '_surface'), shell: node(id + '_base') }
  })
  const glass = node('zero_plane_lens')
  glass.material = glass.material.clone()
  glass.material.opacity = 0.2
  // The GLB has 13 keys. Adapt its instances to the actual tokenizer without
  // modifying any of the model author's meshes or the original lesson.
  if (measured) {
    node('token-12').visible = false
    node('row_12').visible = false
  }
  const cards = lesson.tokens.map((token, i) => {
    const object = node(token.itemId)
    if (measured) {
      object.position.x = ((i % columns) - (columns - 1) / 2) * 0.785
      object.position.z = i < columns ? -0.62 : 0.67
    }
    action(object, 'select-item', token.itemId)
    const column = node('row_' + token.position)
    const values = lesson.embedding.rows[token.tokenId]
    // Geometry is reusable if an example number changes without a new export.
    column.children.forEach((entry, j) => {
      // Scale geometry only. Raw embeddings and all displayed values stay unchanged.
      const value = values[j] * (measured ? 14 : 1)
      entry.geometry.computeBoundingBox()
      const original = entry.geometry.boundingBox.getSize(vec()).y
      entry.position.y = value * 0.285
      entry.scale.y = Math.max(0.003, Math.abs(value) * 0.57) / original
    })
    action(column, 'select-item', token.itemId)
    contact(layers[0].deck, 1.22, 1.59, object.position.x, 0.068, object.position.z, 0.54)
    return { object, column, token, face: node('key_' + i) }
  })
  const ports = lesson.attention.segments.map(({ itemId }) => {
    const object = node(itemId)
    action(object, 'select-item', itemId)
    return object
  })
  for (let i = 0; i < 4; i++) action(node('stage_' + i), 'seek', i)
  const bowl = node('noodle_bowl')
  const plate = node('tomato_plate')
  const bowlShadow = contact(layers[4].info, 2.92, 2.64, 0, 0.148, 0, 0.49)
  contact(layers[1].deck, 6.1, 3.6, 0, 0.07, 0, 0.39)
  contact(layers[2].deck, 5.1, 2.8, 0, 0.07, 0, 0.46)
  contact(layers[3].deck, 5.9, 3.4, 0, 0.07, 0, 0.39)
  const traces = node('trace')
  layers[2].deck.add(traces)
  // A new selection should never change the original assembly on return.
  const home = []
  root.traverse((obj) =>
    home.push({
      obj,
      position: obj.position.clone(),
      scale: obj.scale.clone(),
      quaternion: obj.quaternion.clone(),
      visible: obj.visible,
      tint: obj.material?.color?.getHex(),
    }),
  )
  function restoreHome() {
    for (const { obj, position, scale, quaternion, visible, tint } of home) {
      obj.quaternion.copy(quaternion)
      obj.position.copy(position)
      obj.scale.copy(scale)
      obj.visible = visible
      if (obj.userData.tinted) obj.material.color.set(tint)
    }
  }
  const extra = []
  let pulses = []
  let detail = []
  let annotations = []
  const readouts = []
  function tune() {
    const candidates = session.generation.value.next?.candidates
    if (candidates) readouts.forEach((update, i) => update(candidates[i]))
  }

  // Hide floating annotations when rotation puts adjacent captions on top of each other.
  const annotate = (sprite) => {
    annotations.push(sprite)
    return sprite
  }
  function dynamic(parent) {
    const overlay = new T.Group()
    parent.add(overlay)
    extra.push(overlay)
    return overlay
  }
  function showInput(focus) {
    const current = focus ? session.selected.value.itemId : lesson.input.defaultItemId
    for (const { object, token, face } of cards) {
      const on = token.itemId === current
      color(face, on ? 0x0841d5 : 0xf6fbff)
      object.position.y = 0.073
      if (focus) {
        const x = (token.position % columns - (token.position < columns
          ? (columns - 1) / 2 : (cards.length - columns - 1) / 2)) * 0.785
        const side = Math.sign(token.position - session.selected.value.position)
        const drift = (token.position % columns) * 0.022
        detail.push((split) => {
          object.position.y = 0.073 + (on ? 0.32 : 0.21) * ease(split, drift, 0.3 + drift)
        })
        const foot = node('key_foot_' + token.position)
        const base = dynamic(foot)
        const pins = new T.Group()
        if (on) {
          const pinMaterial = new T.MeshStandardMaterial({
            color: 0xffbb57,
            roughness: 0.24,
            metalness: 0.68,
          })
          const geometry = new T.CylinderGeometry(0.024, 0.024, 1, 10)
          for (const x of [-0.25, 0.25]) {
            const pin = new T.Mesh(geometry, pinMaterial)
            pin.position.set(x, 0.5, -0.37)
            pins.add(pin)
          }
          base.add(pins)
        }
        const position = label(base, '第 ' + (token.position + 1) + ' 个', 0, 0.041, 0.25, 0.628, 0.4, {
          flat: true,
          background: null,
          ink: '#ffffff',
        })
        detail.push((split) => {
          const open = ease(split, 0.63, 0.97)
          const rear = token.position < columns
          const isolate = ease(split, 0.28, 0.61)
          object.position.x = x + side * 0.28 * isolate
          object.position.z = rear ? -0.62 - open * 0.49 : 0.67 + open * 0.63
          position.material.opacity = on ? 1 : 0.33
          object.position.y += (on ? 0.22 : 0.1) * ease(split, 0.28, 0.61)
          foot.position.y = 0.047 - open * (on ? 0.94 : 0.8)
          position.visible = open > 0.52
          pins.scale.y = 0.94 * open + 0.015
        })
      }
      const group = dynamic(object)
      const caption = label(group, token.text, 0, 0.239, 0, 0.675, 0.88, {
        flat: true,
        background: null,
        ink: on ? '#ffffff' : '#153d78',
        small: focus ? String(token.tokenId) : '',
        keyId: measured,
      })
      // Unlike the narrated teaching animation, the measured keyboard has no
      // word-only phase. All twelve IDs are readable from the first frame.
      if (focus && !measured) {
        const literal = label(group, token.text, 0, 0.239, 0, 0.675, 0.88, {
          flat: true,
          background: null,
          ink: on ? '#ffffff' : '#153d78',
        })
        detail.push((split) => {
          const blend = ease(split, 0.28, 0.42)
          const ink = on ? 1 : 1 - 0.29 * ease(split, 0.28, 0.52)
          caption.material.opacity = blend * ink
          literal.material.opacity = (1 - blend) * ink
        })
      }
    }
  }
  function showEmbedding() {
    const current = session.selected.value
    const expanded = session.state.vectorExpanded
    for (const { column, token } of cards) {
      const on = current.itemId === token.itemId
      column.position.x = (token.position - (cards.length - 1) / 2) * 0.406
      column.rotation.y = 0
      column.scale.set(1, 1, 1)
      column.position.y = on && expanded ? 1.11 : 0.52
      column.scale.y = expanded ? 1 : 0.085
      for (const [j, entry] of column.children.entries()) {
        entry.userData.inspectIndex = on ? j : null
        const positive = entry.position.y > 0
        color(entry, positive ? (on ? 0x0a4dff : 0x62aeff) : on ? 0xff6200 : 0xffb062)
      }
      if (on) {
        // The manual view uses a keyboard-accessible button above the selected column.
        if (interactiveLabels && !expanded) continue
        const overlay = dynamic(layers[1].info)
        const title = expanded
          ? measured ? '前 4 维 / 共 1024 维' : session.vector.value.map(format).join('    ')
          : '展开查看数值'
        const caption = label(
          overlay,
          token.text + '  ·  ' + token.tokenId,
          column.position.x,
          2.3,
          0,
          2.5,
          0.66,
          { small: title, ink: '#fff', background: '#134fd9' },
        )
        action(caption, 'select-item', token.itemId)
        if (expanded) {
          const slice = vectorSlice()
          overlay.add(slice)
          action(slice, 'select-item', token.itemId)
          const sourceX = column.position.x
          const tether = new T.BufferGeometry().setFromPoints([vec(), vec(), vec(), vec()])
          const distances = new T.Float32BufferAttribute([0, 0, 0, 0], 1)
          tether.setAttribute('lineDistance', distances)
          const lines = new T.LineSegments(
            tether,
            new T.LineDashedMaterial({ color: 0x1e7bc9, dashSize: 0.07, gapSize: 0.05 }),
          )
          lines.raycast = () => {}
          lines.frustumCulled = false
          overlay.add(lines)
          const tip = vec()
          // Lift the actual cells from the selected row, then pivot around the
          // zero plane. Their left-to-right order now matches the four values.
          detail.push((split) => {
            const pivot = ease(split, 0.63, 0.98)
            column.position.y = 0.54 + 1.14 * ease(split, 0.12, 0.63) + 0.16 * pivot
            column.position.x = sourceX * (1 - pivot)
            column.rotation.y = pivot * (Math.PI / 2 + 0.35)
            column.scale.set(1 + 0.53 * pivot, 1 + 1.15 * pivot, 1 + 0.38 * pivot)
            slice.position.copy(column.position)
            slice.quaternion.copy(column.quaternion)
            slice.scale.copy(column.scale)
            for (let k = 0; k < 2; k++) {
              const z = (2 * k - 1) * 1.31
              tip
                .set(0, 0, z)
                .multiply(column.scale)
                .applyQuaternion(column.quaternion)
                .add(column.position)
              tether.attributes.position.setXYZ(2 * k, sourceX, 0.52, z)
              tether.attributes.position.setXYZ(2 * k + 1, tip.x, tip.y, tip.z)
              distances.setX(2 * k + 1, Math.hypot(tip.x - sourceX, tip.y - 0.52, tip.z - z))
            }
            tether.attributes.position.needsUpdate = true
            distances.needsUpdate = true
            caption.position.x = T.MathUtils.clamp(column.position.x, -2.1, 2.1)
            caption.position.y = column.position.y + 1.36 + 0.29 * pivot
            caption.material.opacity = ease(split, 0, 0.17)
          })
        } else {
          caption.position.y = 1.61
          caption.position.x = T.MathUtils.clamp(column.position.x, -2.1, 2.1)
        }
      }
    }
  }
  function showAttention(focus) {
    const overlay = dynamic(layers[2].info)
    const sources = session.attentionSources.value
    const center = node('query')
    center.position.y = focus ? 1.3 : 0.49
    center.position.z = focus ? -0.59 : -0.17
    if (focus)
      detail.push((split) => {
        center.position.y = 0.57 + 0.7 * ease(split, 0, 0.36) + 0.67 * ease(split, 0.63, 0.98)
      })
    const end = center.position.clone().add(vec(0, 0.08, 0))
    for (const [i, s] of sources.entries()) {
      const port = ports[i]
      const start = port.position.clone().add(vec(0, 0.24, 0))
      port.scale.y = s.masked ? 0.37 : 1
      for (const part of port.children) {
        if (!part.userData.original) part.userData.original = part.material.color.getHex()
        color(
          part,
          s.masked
            ? 0x667894
            : part.name === 'source_' + i
              ? s.selected
                ? 0x0d39c3
                : 0x40afff
              : part.userData.original,
        )
        part.material.emissiveIntensity = s.masked || part.name.startsWith('source_') ? 0 : 0.14
      }
      if (focus) {
        const text = s.masked ? '还没读到' : s.label
        const caption = label(overlay, text, start.x, 0.29, 1.75, 1.24, 0.61, {
          small: s.text,
          ink: s.masked ? '#495a74' : s.selected ? '#fff' : '#093f93',
          background: s.masked ? '#dee6ee' : s.selected ? '#1247dc' : '#ffffff',
          border: s.selected ? '#8ad9ff' : null,
        })
        action(annotate(caption), 'select-item', s.itemId)
        weightDial(overlay, port, s, detail)
        detail.push((split) => {
          caption.material.opacity = ease(split, 0.06 + i * 0.025, 0.19 + i * 0.025)
        })
      }
      if (s.masked || !s.weight) continue
      const curve = new T.CubicBezierCurve3(
        start,
        vec(start.x, focus ? 1.66 : 0.97, start.z - 0.4),
        vec(start.x * 0.39, focus ? 1.22 : 0.82, end.z),
        end,
      )
      const line = new T.Mesh(
        new T.TubeGeometry(curve, 30, 0.019 + s.weight * 0.0011, 8, false),
        new T.MeshStandardMaterial({
          color: s.selected ? 0xffab40 : 0x109cff,
          emissive: s.selected ? 0xfb5605 : 0x047aff,
          emissiveIntensity: 0.7,
        }),
      )
      action(line, 'select-item', s.itemId)
      const flow = new T.Group()
      overlay.add(flow)
      flow.add(line)
      const point = new T.Mesh(
        new T.SphereGeometry(0.063 + s.weight * 0.0009, 12, 8),
        new T.MeshBasicMaterial({ color: 0xffffff }),
      )
      point.raycast = () => {}
      flow.add(point)
      if (focus)
        detail.push((split) => {
          flow.scale.y = (center.position.y + 0.08 - start.y) / (end.y - start.y)
          flow.position.y = start.y * (1 - flow.scale.y)
          const extent = ease(split, 0.095, 0.28)
          line.geometry.setDrawRange(0, Math.ceil(extent * 30) * 48)
          point.visible = extent >= 1
        })
      pulses.push({ point, curve, offset: i * 0.18 })
    }
    if (focus) {
      const badge = annotate(
        label(overlay, session.reading.value.title, 0, 2.16, -0.6, 2.73, 0.43, {
          ink: '#113e81',
          border: '#98c6fb',
        }),
      )
      detail.push((split) => {
        badge.position.y = center.position.y + 0.86
        badge.material.opacity = ease(split, 0.31, 0.42)
      })
    }
  }
  function showNetwork() {
    const current = session.state.stageIndex
    session.transforms.value.forEach((values, i) => {
      const group = node('stage_' + i)
      group.position.y = i === current ? 0.39 : 0.076
      const overlay = dynamic(group)
      const badge = label(
        overlay,
        measured ? ['输入', '展开', '门控', '投影'][i] : ['输入', '展开', '激活', '投影'][i] + '  ' + values.length,
        0,
        0.14,
        1.84,
        1.11,
        0.39,
        {
          background: i === current ? '#1454ee' : '#f7fcff',
          ink: i === current ? '#fff' : '#173667',
          border: '#95b8ff',
        },
      )
      action(annotate(badge), 'seek', i)
      for (const [j, n] of values.entries()) {
        const unit = node('unit_' + i + '_' + j)
        if (i === 1 || i === 2) {
          unit.parent.userData.inspectIndex = j
          action(unit.parent, 'seek', i)
        }
        color(unit, n < 0 ? 0xff7516 : n === 0 ? 0x96a6c2 : i === current ? 0x0e45ff : 0x4eaffb)
        unit.scale.setScalar(0.096 + Math.min(0.078, Math.abs(n) * 0.103))
      }
    })
    // Keep the original links attached while a bank is lifted by recreating
    // them between the live socket positions. Gating is element-wise.
    node('connections').visible = false
    const links = dynamic(layers[3].info)
    const banks = Array.from({ length: 4 }, (_, i) => node('stage_' + i))
    const levels = [0, 0.28, 0.63, 1]
    detail.push((split) => {
      const spread = 1 + Math.max(0, split - 0.42) * 0.4
      banks.forEach((bank, i) => {
        const arrive = i === 0 ? 1 : ease(split, levels[i - 1], levels[i])
        const depart = i === 3 ? 0 : ease(split, levels[i], levels[i + 1])
        bank.position.y = 0.076 + 0.314 * (arrive - depart)
        bank.position.x = (i - 1.5) * 1.4 * spread
      })
      links.scale.x = spread
    })
    const groups = session.transforms.value
    for (let i = 0; i < 4; i++) node('stage_' + i).position.x = (i - 1.5) * 1.4
    const point = (i, j) =>
      vec(
        node('stage_' + i).position.x,
        node('stage_' + i).position.y + 0.34,
        node('value_' + i + '_' + j).position.z,
      )
    for (let i = 1; i < groups.length; i++) {
      const vertices = []
      groups[i].forEach((_, j) =>
        groups[i - 1].forEach((_, k) => {
          if (i !== 2 || k === j) vertices.push(point(i - 1, k), point(i, j))
        }),
      )
      const connection = new T.LineSegments(
        new T.BufferGeometry().setFromPoints(vertices),
        new T.LineBasicMaterial({ transparent: true }),
      )
      links.add(connection)
      const lights = new T.InstancedMesh(
        new T.SphereGeometry(0.038, 10, 8),
        new T.MeshBasicMaterial({ color: i === 2 ? 0xff9d25 : 0x00e1ff }),
        vertices.length / 2,
      )
      lights.raycast = () => {}
      lights.frustumCulled = false
      links.add(lights)
      const start = levels[i - 1],
        end = levels[i]
      const tracer = vec(),
        matrix = new T.Matrix4()
      detail.push((split, t) => {
        const positions = connection.geometry.attributes.position
        for (let k = 0; k < vertices.length; k++) {
          vertices[k].y = banks[i - 1 + (k % 2)].position.y + 0.34
          positions.setY(k, vertices[k].y)
        }
        positions.needsUpdate = true
        const active = split > start && split <= end
        const extent = ease(split, start, end - 0.012)
        connection.material.color.set(i === current || active ? 0x004dff : 0x397cb3)
        connection.material.opacity = active || i === current ? 0.96 : 0.48
        connection.geometry.setDrawRange(0, 2 * Math.ceil((vertices.length / 2) * extent))
        lights.visible = active
        if (!active) return
        const progress = extent < 1 ? extent : (t * 1.45) % 1
        for (let n = 0; n < vertices.length; n += 2) {
          tracer.lerpVectors(vertices[n], vertices[n + 1], progress)
          lights.setMatrixAt(n / 2, matrix.makeTranslation(tracer.x, tracer.y, tracer.z))
        }
        lights.instanceMatrix.needsUpdate = true
      })
    }
  }
  function showOutput(focus) {
    const frame = session.generation.value.next
    const hasChoices = focus && frame
    const text = focus ? session.generation.value.text : session.state.reviewAnswer
    const meal = mealFor(text)
    const plated = meal === 'plate'
    const custard = meal === 'custard'
    bowlShadow.visible = node('output_orbit').visible = !hasChoices
    bowl.visible = !hasChoices && !plated
    plate.visible = !hasChoices && plated
    plate.position.y = 0.145
    plate.scale.setScalar(1.13)
    node('noodle_strands').visible = meal === 'noodles'
    for (const part of ['white', 'yolk', 'glint'])
      node('noodle_' + part).visible = !custard && (!text || text.includes('蛋') || !text.includes('番茄'))
    for (const part of ['bamboo', 'gold', 'lacquer']) node('noodle_' + part).visible = meal === 'noodles'
    node('noodle_oil').visible = !custard
    for (const part of ['skin', 'flesh', 'seeds', 'pith'])
      node('noodle_' + part).visible = !custard && (!text || text.includes('番茄'))
    color(node('noodle_broth'), custard ? 0xffd46e : 0xf77716)
    for (let i = 0; i < 3; i++) {
      const pad = node('candidate_' + i)
      pad.visible = !!hasChoices
      pad.scale.setScalar(1)
      pad.position.y = 0.078
      if (!hasChoices) continue
      const candidate = frame.candidates[i]
      const chosen = candidate.text === frame.selected
      const caption = candidate.name ?? candidate.text
      let h = Math.max(0.008, candidate.weight * 0.025)
      const bar = node('bar_' + i)
      bar.scale.y = h / 0.63
      bar.position.y = 0.01 + h / 2
      color(bar, chosen ? 0x1656ef : 0x77bdfa)
      const lid = node('lid_' + i)

      const overlay = dynamic(pad)
      const title = annotate(
        label(overlay, caption, 0, h + 0.48, 0, 1.25, 0.71, {
          small: candidate.label ?? percent(candidate),
          live: true,
          background: chosen ? '#1454ed' : '#fff',
          ink: chosen ? '#fff' : '#153767',
        }),
      )
      // Keep the same meshes, label texture, gauge and ray targets while dragging.
      readouts.push((next) => {
        h = Math.max(0.008, next.weight * 0.025)
        title.userData.setSubline(next.label ?? percent(next))
      })
      detail.push((split, t, reveal) => {
        const rise = ease(split, 0.01 + i * 0.043, 0.19 + i * 0.043) * reveal
        const size = 0.09 + (h - 0.09) * rise
        bar.scale.y = size / 0.63
        bar.position.y = 0.01 + size / 2
        lid.position.y = size + 0.055 + 0.21 * ease(split, 0.27, 0.63)
        title.position.y = lid.position.y + 0.48
        title.material.opacity = ease(rise, 0.35, 0.9)
        pad.position.y = 0.078 + (chosen ? 0.37 * ease(split, 0.63, 0.94) : 0)
        pad.position.z = 0.75 + (chosen ? 0.36 * ease(split, 0.63, 0.94) : 0)
      })
      pad.userData.inspectIndex = chosen ? null : i
      if (measured && session.generation.value.finished) delete pad.userData.action
      else if (interactiveLabels) action(pad, 'choose', candidate.text)
      else if (chosen) action(pad, 'step-forward')
      else delete pad.userData.action
    }
    if (focus && !frame) {
      // The finished answer unlocks a separate exploded view of the food.
      const offsets = {
        broth: 0.09,
        oil: plated ? 0.12 : 0.09,
        strands: 0.51,
        white: 1.21,
        yolk: 1.21,
        glint: 1.21,
        skin: 0.97,
        seeds: 0.97,
        pith: 0.97,
        flesh: 0.97,
        onion: 1.49,
        lime: 1.49,
        bamboo: 1.57,
        gold: 1.57,
        lacquer: 1.57,
        sauce: 0.12,
        curd: 0.74,
        folds: 0.74,
      }
      detail.push((split) => {
        const amount = ease(split, 0.46, 1)
        for (const part of (plated ? plate : bowl).children) {
          const name = part.name.slice(plated ? 5 : 7)
          // The plate's gold trim is fixed to its rim. The bowl's belongs to the chopsticks.
          const offset = plated && name === 'gold' ? 0 : (offsets[name] ?? 0)
          const garnish = custard && (name === 'onion' || name === 'lime')
          part.position.y = offset * amount - (garnish ? 0.068 : 0)
        }
      })
    }
  }
  let currentId
  function refresh(id = session.state.stepId) {
    for (const obj of extra) {
      obj.removeFromParent()
      disposeObject(obj)
    }
    extra.length = 0
    readouts.length = 0
    pulses = []
    detail = []
    annotations = []
    currentId = id
    const overview = currentId === 'intro'
    if (overview) restoreHome()
    else carrier(dynamic(layers.find((layer) => layer.id === currentId).base), detail)
    for (const { id, base } of layers) base.visible = overview || currentId === id
    if (overview || currentId === 'input') showInput(!overview)
    if (currentId === 'embedding') showEmbedding()
    if (overview || currentId === 'attention') showAttention(!overview)
    if (currentId === 'ffn') showNetwork()
    if (overview || currentId === 'output') showOutput(!overview)
    if (!overview) buildInternals(currentId, session, node, dynamic, detail)
  }
  function pose(split, hot, t, yaw, reveal = 1) {
    for (const [i, { base, info, shell, deck, id }] of layers.entries()) {
      if (!base.visible && currentId !== 'intro') continue
      const overview = currentId === 'intro'
      info.visible = true
      base.position.y = overview ? (i - 2) * (0.5 + 1.12 * split) : 0
      if (overview) base.position.y += (i > 2 ? 0.17 : -0.17) * split
      base.position.x = overview && hot === id ? -0.24 : 0
      info.scale.y = overview && i !== 4 ? 0.055 + 0.945 * split : 1
      info.position.y = overview
        ? 0
        : split * (currentId === 'output' && (bowl.visible || plate.visible) ? 0.12 : 0.62)
      shell.position.y = overview ? 0 : -split * 0.6
      deck.position.y = 0
    }
    for (const place of detail) place(split, t, reveal)
    for (const tag of annotations) tag.visible = Math.cos(yaw) > 0.86
    for (const { curve, point, offset } of pulses) point.position.copy(curve.getPoint((offset + t) % 1))
  }
  function fold(id, amount) {
    if (id === 'input') return
    const { info } = layers.find((layer) => layer.id === id)
    info.scale.y *= Math.max(0.0001, amount)
    info.visible = amount > 0.012
    // Sprite size is camera-facing. Fold its material independently of the mesh.
    info.traverse((child) => {
      if (!child.isSprite) return
      if (child.userData.fullOpacity == null) child.userData.fullOpacity = child.material.opacity
      child.material.opacity = child.userData.fullOpacity * amount
      if (amount >= 0.999) delete child.userData.fullOpacity
    })
  }
  function fitLabels(camera) {
    // Suppress incomplete neighbouring tags along the edge of a macro shot.
    const p = vec()
    for (const tag of annotations) {
      if (!tag.visible) continue
      tag.getWorldPosition(p).project(camera)
      if (
        Math.abs(p.x) + tag.scale.x / (camera.right * 2) > 0.975 ||
        Math.abs(p.y) + tag.scale.y / (camera.top * 2) > 0.965
      )
        tag.visible = false
    }
  }
  return { layers, refresh, tune, pose, fold, fitLabels, ...separation(layers) }
}
