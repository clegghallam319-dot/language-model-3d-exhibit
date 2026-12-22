import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const ease = T.MathUtils.smoothstep
// GLTF instances share materials across decks. Only the departing meshes get
// transient materials, so fading a deck cannot also fade the subject.
export function separation(layers) {
  const swaps = []
  const faded = new Map()
  let focus
  function isolate(id) {
    focus = layers.findIndex((layer) => layer.id === id)
    layers.forEach(({ base }, i) => {
      // An interrupted departure can leave a deck invisible. Restore it
      // before collecting its meshes so that the return also fades in.
      base.visible = true
      if (i === focus) return
      base.traverseVisible((mesh) => {
        if (!mesh.material) return
        const original = mesh.material
        if (!faded.has(original)) {
          const ghost = original.clone()
          ghost.transparent = true
          faded.set(original, ghost)
        }
        swaps.push([mesh, original, mesh.castShadow])
        mesh.material = faded.get(original)
        mesh.castShadow = false
      })
    })
  }
  function depart(p) {
    const fade = 1 - ease(p, 0.045, 0.68)
    for (const [original, ghost] of faded) ghost.opacity = original.opacity * fade
    const shift = layers[focus].base.position.y * p
    layers.forEach(({ base, info }, i) => {
      const distance = i - focus
      base.position.y -= shift
      base.position.x *= 1 - p
      if (!distance) {
        info.scale.y += (1 - info.scale.y) * p
        return
      }
      const wave = ease(p, 0.012 * Math.abs(distance), 0.96)
      const side = Math.sign(distance)
      base.position.y += side * (4.4 + Math.abs(distance) * 0.7) * wave
      base.position.x += side * 2.4 * wave
      base.position.z = -2.7 * wave
      base.rotation.y = side * 0.42 * wave
      base.visible = fade > 0.002
    })
  }
  function restore() {
    for (const [mesh, mat, shadow] of swaps) {
      mesh.material = mat
      mesh.castShadow = shadow
    }
    swaps.length = 0
    for (const ghost of faded.values()) ghost.dispose()
    faded.clear()
    for (const { base } of layers) {
      base.rotation.y = 0
      base.position.z = 0
    }
  }
  return { isolate, depart, restore }
}

// Physical separation cues. The four sleeved pins share the GLB's corner holes.
// An etched carrier and the gold contacts slide out from beneath the face.
export function carrier(parent, detail) {
  const blue = new T.MeshStandardMaterial({ color: 0x0d3d82, metalness: 0.62, roughness: 0.31 })
  const silver = new T.MeshStandardMaterial({ color: 0xb8d9fa, metalness: 0.82, roughness: 0.24 })
  const gold = new T.MeshStandardMaterial({ color: 0xffad42, metalness: 0.48, roughness: 0.33 })
  const cyan = new T.MeshBasicMaterial({ color: 0x64faff })
  const plate = new T.Mesh(new RoundedBoxGeometry(5.98, 0.058, 3.44, 2, 0.026), blue)
  parent.add(plate)
  const create = (geometry, material, points) => {
    const part = new T.InstancedMesh(geometry, material, points.length)
    points.forEach(([x, y, z], i) => part.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, z)))
    parent.add(part)
    return part
  }
  const positions = [-2.74, 2.74].flatMap((x) => [-1.36, 1.36].map((z) => [x, 0, z]))
  const rods = create(new T.CylinderGeometry(0.036, 0.036, 1, 16), silver, positions)
  const sockets = create(new T.CylinderGeometry(0.073, 0.073, 0.115, 20), gold, positions)
  const contacts = create(
    new T.BoxGeometry(0.081, 0.025, 0.18),
    gold,
    Array.from({ length: 32 }, (_, i) => [(i - 15.5) * 0.144, 0, 1.626]),
  )
  const traces = []
  for (let i = 0; i < 32; i++) {
    const x = (i - 15.5) * 0.144
    const z = 1.45 - Math.abs(x) * 0.18
    traces.push(x, 0, 1.62, x, 0, z, x, 0, z, x * 0.59, 0, z - 0.45, x * 0.59, 0, z - 0.45, x * 0.59, 0, -1.2)
  }
  const track = new T.BufferGeometry()
  track.setAttribute('position', new T.Float32BufferAttribute(traces, 3))
  const lines = new T.LineSegments(track, new T.LineBasicMaterial({ color: 0x3bc9f3 }))
  const edge = create(
    new T.BoxGeometry(0.64, 0.017, 0.013),
    cyan,
    [-2.2, -1.47, -0.74, 0, 0.74, 1.47, 2.2].map((x) => [x, 0, 1.721]),
  )
  parent.add(lines)
  parent.traverse((part) => {
    part.raycast = () => {}
  })
  detail.push((split) => {
    parent.visible = split > 0.22
    const mid = -0.07 - split * 0.3
    plate.position.y = edge.position.y = mid
    contacts.position.y = lines.position.y = mid + 0.032
    sockets.position.y = -split * 0.6
    rods.position.y = mid + 0.04
    rods.scale.y = split * 0.6
  })
}

// The pivoting zero plane travels with the four signed entries. A narrow rim
// keeps its horizontal axis readable against the bars on the lower deck.
export function vectorSlice() {
  const slice = new T.Group()
  const pane = new T.Mesh(
    new RoundedBoxGeometry(0.396, 0.036, 2.76, 2, 0.017),
    new T.MeshStandardMaterial({
      color: 0x2ed1ff,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      roughness: 0.16,
      metalness: 0.15,
    }),
  )
  slice.add(pane)
  const trim = new T.MeshBasicMaterial({ color: 0x9ef4ff })
  const rail = new T.BoxGeometry(0.013, 0.016, 2.71)
  for (const x of [-0.191, 0.191]) {
    const edge = new T.Mesh(rail, trim)
    edge.position.set(x, 0, 0)
    slice.add(edge)
  }
  const hash = new T.BoxGeometry(0.085, 0.022, 0.012)
  for (let j = -2; j <= 2; j++) {
    const tick = new T.Mesh(hash, trim)
    tick.position.set(-0.16, 0.008, j * 0.654)
    slice.add(tick)
  }
  return slice
}

// Each arc covers its source's actual fraction of a full turn. Masked sources
// have no arc, and the dial has no independent picking surface.
export function weightDial(parent, port, source, detail) {
  if (!source.weight || source.masked) return
  const angle = (Math.PI * 2 * source.weight) / 100
  const dial = new T.Group()
  const shape = new T.RingGeometry(0.386, 0.452, 80, 1, 0, angle)
  const arc = new T.Mesh(
    shape,
    new T.MeshBasicMaterial({
      color: source.selected ? 0xffad3d : 0x61faff,
      side: T.DoubleSide,
    }),
  )
  arc.rotation.x = -Math.PI / 2
  const tip = new T.Mesh(new T.SphereGeometry(0.037, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff }))
  dial.add(arc, tip)
  dial.position.copy(port.position)
  dial.traverse((part) => {
    part.raycast = () => {}
  })
  parent.add(dial)
  detail.push((split) => {
    const shown = ease(split, 0.28, 0.52)
    dial.visible = shown > 0
    dial.position.y = port.position.y + 0.14 + 0.16 * shown
    shape.setDrawRange(0, 6 * Math.ceil(80 * shown))
    tip.position.set(0.418 * Math.cos(angle * shown), 0, -0.418 * Math.sin(angle * shown))
  })
}
