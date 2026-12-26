import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const ease = T.MathUtils.smoothstep
const box = (x, y, z) => new T.BoxGeometry(x, y, z)
const disc = (r, h) => new T.CylinderGeometry(r, r, h, 32)
const ring = (r, d) => new T.TorusGeometry(r, d, 8, 48).rotateX(Math.PI / 2)
const metal = (color, metalness = 0.56) => new T.MeshStandardMaterial({ color, roughness: 0.27, metalness })
const lit = (color) => new T.MeshBasicMaterial({ color })
const lens = () =>
  new T.MeshStandardMaterial({
    color: 0x57c5fc,
    metalness: 0.21,
    roughness: 0.16,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  })
const positions = (n, fn) => Array.from({ length: n }, (_, j) => fn(j))
const group = (parent) => {
  const part = new T.Group()
  parent.add(part)
  return part
}
function mount(parent, geo, material, locations = [[0, 0, 0]]) {
  // Repeated contacts are a single draw call per profile and material.
  const mesh = new T.InstancedMesh(geo, material, locations.length)
  const m = new T.Matrix4()
  locations.forEach(([x, y, z, a = 0], i) => mesh.setMatrixAt(i, m.makeRotationY(a).setPosition(x, y, z)))
  mesh.raycast = () => {}
  parent.add(mesh)
  return mesh
}

function keySwitch(parent, detail) {
  const brass = metal(0xffac38, 0.36),
    steel = metal(0xe4f2ff)
  mount(
    parent,
    box(0.049, 0.012, 0.093),
    brass,
    positions(9, (j) => [(j - 4) * 0.063, 0.041, 0.483]),
  )
  mount(
    parent,
    box(0.016, 0.013, 0.72),
    steel,
    [-0.309, 0.309].map((x) => [x, 0.041, -0.042]),
  )
  const stem = group(parent)
  stem.position.set(0, 0.04, -0.177)
  mount(stem, disc(0.161, 0.083), metal(0x103a72), [
    [0, 0.043, 0],
    [0, 0.909, 0],
  ])
  mount(stem, ring(0.142, 0.019), steel, [
    [0, 0.083, 0],
    [0, 0.868, 0],
  ])
  mount(stem, disc(0.067, 0.8), lens(), [[0, 0.48, 0]])
  const turns = positions(129, (j) => {
    const a = (j / 128) * Math.PI * 12
    return new T.Vector3(Math.cos(a) * 0.109, 0.09 + (0.774 * j) / 128, Math.sin(a) * 0.109)
  })
  mount(stem, new T.TubeGeometry(new T.CatmullRomCurve3(turns), 160, 0.014, 8), brass)
  detail.push((split) => {
    stem.scale.y = Math.max(0.001, ease(split, 0.63, 0.97))
    stem.visible = split > 0.65
  })
}

function socketRow(parent, position, detail, count) {
  parent.position.set((position - (count - 1) / 2) * 0.406, 0.546, 0)
  const cells = positions(4, (j) => [0, 0, (j - 1.5) * 0.654])
  mount(parent, new RoundedBoxGeometry(0.316, 0.026, 0.49, 2, 0.012), metal(0x123d74, 0.3), cells)
  mount(
    parent,
    ring(0.098, 0.017),
    metal(0xbadfff),
    cells.map(([x, , z]) => [x, 0.017, z]),
  )
  mount(parent, disc(0.063, 0.032), lit(0x1fc3ff), cells)
  mount(
    parent,
    box(0.044, 0.016, 0.053),
    metal(0xffb036, 0.31),
    cells.flatMap(([x, , z]) => positions(4, (j) => [(j - 1.5) * 0.068, 0.021, z + 0.18])),
  )
  detail.push((split) => {
    parent.visible = split > 0.19
  })
}

function collector(parent, detail) {
  const steel = metal(0xc1e5ff),
    blue = metal(0x0b3476),
    gold = metal(0xffad3d, 0.37)
  const stack = group(parent)
  stack.position.y = -0.412
  mount(stack, disc(0.551, 0.066), steel, [[0, -0.045, 0]])
  mount(stack, disc(0.474, 0.6), lens(), [[0, -0.36, 0]])
  mount(stack, disc(0.248, 0.59), blue, [[0, -0.36, 0]])
  mount(
    stack,
    ring(0.262, 0.018),
    lit(0x29dfff),
    positions(5, (j) => [0, -0.153 - j * 0.106, 0]),
  )
  mount(stack, ring(0.487, 0.018), gold, [
    [0, -0.122, 0],
    [0, -0.611, 0],
  ])
  mount(stack, disc(0.586, 0.084), blue, [[0, -0.698, 0]])
  mount(stack, ring(0.591, 0.022), steel, [[0, -0.704, 0]])
  const radial = (n, r, y) =>
    positions(n, (j) => {
      const a = (j * Math.PI * 2) / n
      return [Math.sin(a) * r, y, Math.cos(a) * r, a]
    })
  mount(stack, box(0.027, 0.068, 0.05), lit(0xbef4ff), radial(36, 0.581, -0.692))
  mount(stack, disc(0.023, 0.593), steel, radial(8, 0.513, -0.359))
  mount(parent, box(0.016, 0.017, 0.059), lit(0x69d3ff), radial(60, 0.807, -0.38))
  detail.push((split) => {
    const amount = ease(split, 0.63, 0.97)
    stack.visible = amount > 0.01
    stack.scale.y = Math.max(0.001, amount)
  })
}

function gates(parent, values, active) {
  const n = values.length
  const sockets = (y) => positions(n, (j) => [0, y, (j - (n - 1) / 2) * 0.508])
  mount(
    parent,
    new RoundedBoxGeometry(0.454, 0.042, n * 0.508 - 0.014, 2, 0.02),
    metal(active ? 0x164899 : 0x82a6ce, 0.29),
    [[0, 0.003, 0]],
  )
  mount(parent, ring(0.146, 0.022), metal(0x143d72), sockets(0.081))
  mount(parent, ring(0.113, 0.015), metal(0xffb648, 0.4), sockets(0.119))
  mount(parent, disc(0.087, 0.115), lit(active ? 0x5debff : 0xb2e4ff), sockets(0.14))
  mount(
    parent,
    box(0.025, 0.008, 0.036),
    lit(0xf0fbff),
    sockets(0.028).flatMap(([, y, z]) => [-0.19, 0.19].map((x) => [x, y, z + 0.18])),
  )
}

function gauge(parent, bar, detail) {
  const brass = metal(0xffb451, 0.35)
  // A height of 0.025 is one percentage point. Show a minor graduation
  // every 5 points and a long one every 10 as the bar rises.
  const marks = []
  for (const interval of [5, 10]) {
    const places = []
    for (let percent = interval; percent <= 100; percent += 10)
      places.push([interval === 5 ? -0.488 : -0.445, 0.01 + percent * 0.025, 0.489])
    if (places.length)
      marks.push([
        mount(parent, box(interval === 5 ? 0.105 : 0.191, 0.014, 0.007), lit(0xf5ffff), places),
        places,
      ])
  }
  // Keep a full bound even when the first draw has zero visible ticks.
  for (const [mesh] of marks) mesh.computeBoundingSphere()
  const lift = group(parent)
  const corners = [-0.56, 0.56].flatMap((x) => [-0.34, 0.34].map((z) => [x, 0, z]))
  mount(lift, disc(0.049, 0.218), metal(0x8ebce3), corners)
  mount(
    lift,
    ring(0.063, 0.016),
    brass,
    corners.map(([x, , z]) => [x, -0.074, z]),
  )
  mount(lift, new RoundedBoxGeometry(1.269, 0.059, 0.814, 2, 0.026), metal(0x103872, 0.36))
  mount(
    lift,
    box(0.043, 0.051, 0.046),
    brass,
    positions(14, (k) => [(k - 6.5) * 0.078, 0, 0.412]),
  )
  detail.push((split) => {
    const top = bar.position.y * 2 - 0.01
    const open = ease(split, 0.27, 0.63)
    lift.position.y = top + 0.104 * open
    lift.visible = open > 0.02
    lift.scale.y = Math.max(0.001, open)
    for (const [mesh, places] of marks) mesh.count = places.filter(([, y]) => y <= top + 1e-5).length
  })
}

// Attach to the moving GLB parts. The refresh lifecycle disposes the extra
// meshes with their parent overlays on a chapter or selection change.
export function buildInternals(id, session, node, dynamic, detail) {
  const attach = (name) => dynamic(node(name))
  switch (id) {
    case 'input':
      keySwitch(attach('key_foot_' + session.selected.value.position), detail)
      break
    case 'embedding':
      if (session.state.vectorExpanded)
        socketRow(attach('embedding_symbols'), session.selected.value.position, detail, session.lesson.tokens.length)
      break
    case 'attention':
      collector(attach('query'), detail)
      break
    case 'ffn':
      session.transforms.value.forEach((values, i) =>
        gates(attach('stage_' + i), values, i === session.state.stageIndex),
      )
      break
    case 'output':
      session.generation.value.next?.candidates.forEach((_, i) =>
        gauge(attach('candidate_' + i), node('bar_' + i), detail),
      )
      break
  }
}
