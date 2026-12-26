// Parametric source for the five teaching layers. All labels, masks and data
// highlights belong to the viewer. Coordinates are in metres, +Y up, +Z front.
import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { readFile, writeFile } from 'node:fs/promises'
import { makeBowl } from './noodle.mjs'

const lesson = JSON.parse(await readFile(new URL('../src/data/demo/lesson.json', import.meta.url)))
const v = (x, y, z) => new T.Vector3(x, y, z)
function add(parent, child, name, x = 0, y = 0, z = 0) {
  child.name = name
  child.position.set(x, y, z)
  parent?.add(child)
  return child
}
function group(parent, name, ...position) {
  return add(parent, new T.Group(), name, ...position)
}
function metal(name, color, metalness = 0.22, roughness = 0.29, opacity = 1, glow = 0) {
  const m = new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    opacity,
    transparent: opacity < 1,
    depthWrite: opacity === 1,
    emissive: color,
    emissiveIntensity: glow,
  })
  m.name = name
  return m
}
const pearl = metal('porcelain', 0xf3faff, 0.16, 0.25)
const mist = metal('ice', 0xb3d5fe, 0.35, 0.26)
const silver = metal('titanium', 0xbbcfe7, 0.78, 0.25)
const rim = metal('mirror', 0xf5fbff, 0.82, 0.17)
const blue = metal('cobalt', 0x1353e4, 0.27, 0.21)
const navy = metal('indigo', 0x122c77, 0.53, 0.22)
const sky = metal('azure', 0x3799ff, 0.35, 0.19)
const glass = metal('lens', 0x50b6ff, 0.16, 0.16, 0.52)
const clear = metal('clear_lens', 0xb0eeff, 0.14, 0.15, 0.39)
const light = metal('signal', 0x76f6ff, 0.2, 0.18, 1, 0.67)
const white = metal('light', 0xf9ffff, 0.05, 0.2, 1, 0.5)
const warm = metal('amber', 0xff7116, 0.22, 0.23, 1, 0.09)
const honey = metal('copper', 0xffac44, 0.46, 0.21)

const cache = new Map()
function geometry(id, create) {
  if (!cache.has(id)) {
    let g = create()
    g.deleteAttribute('uv')
    if (!g.index) g = mergeVertices(g)
    cache.set(id, g)
  }
  return cache.get(id)
}
function mesh(p, geo, mat, name, ...pos) {
  return add(p, new T.Mesh(geo, mat), name, ...pos)
}
// Independent plan radius and edge bevel let even thin glass plates catch a highlight.
function plate(p, name, mat, w, d, h, r, y, x = 0, z = 0, edge = 0.025) {
  const b = Math.min(edge, h * 0.42, r * 0.8)
  const geo = geometry(['rect', w, d, h, r, b].join(), () => {
    const a = w / 2 - b,
      c = d / 2 - b,
      q = r - b
    const s = new T.Shape()
    s.moveTo(-a + q, -c)
    s.lineTo(a - q, -c)
    s.absarc(a - q, -c + q, q, -Math.PI / 2, 0, false)
    s.lineTo(a, c - q)
    s.absarc(a - q, c - q, q, 0, Math.PI / 2, false)
    s.lineTo(-a + q, c)
    s.absarc(-a + q, c - q, q, Math.PI / 2, Math.PI, false)
    s.lineTo(-a, -c + q)
    s.absarc(-a + q, -c + q, q, Math.PI, Math.PI * 1.5, false)
    s.closePath()
    return new T.ExtrudeGeometry(s, {
      depth: h - 2 * b,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 2,
      curveSegments: w > 3 ? 5 : 3,
    })
      .rotateX(-Math.PI / 2)
      .center()
  })
  return mesh(p, geo, mat, name, x, y, z)
}
function block(p, mat, w, h, d, x, y, z) {
  const obj = mesh(
    p,
    geometry('box', () => new T.BoxGeometry()),
    mat,
    'inlay',
    x,
    y,
    z,
  )
  obj.scale.set(w, h, d)
  return obj
}
function ring(p, mat, r, t, x, y, z, arc = 2 * Math.PI, spin = 0) {
  const geo = geometry(['ring', r, t, arc].join(), () =>
    new T.TorusGeometry(r, t, 6, Math.max(16, Math.round(arc * r * 11)), arc).rotateX(-Math.PI / 2),
  )
  const obj = mesh(p, geo, mat, 'ring', x, y, z)
  obj.rotation.y = spin
  return obj
}
function disc(p, mat, r, h, x, y, z) {
  const obj = mesh(
    p,
    geometry('disc', () => new T.CylinderGeometry(1, 1, 1, 32)),
    mat,
    'disc',
    x,
    y,
    z,
  )
  obj.scale.set(r, h, r)
  return obj
}
function ball(p, mat, r, x, y, z, name = 'sphere') {
  const obj = mesh(
    p,
    geometry('orb', () => new T.SphereGeometry(1, 20, 14)),
    mat,
    name,
    x,
    y,
    z,
  )
  obj.scale.setScalar(r)
  return obj
}
function wire(p, mat, a, b, r) {
  const len = a.distanceTo(b)
  const obj = mesh(
    p,
    geometry('link', () => new T.CylinderGeometry(1, 1, 1, 6)),
    mat,
    'link',
    ...a.clone().lerp(b, 0.5).toArray(),
  )
  obj.scale.set(r, len, r)
  obj.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize())
}
// Coalesce only immutable parts within a named subassembly. Interactive objects stay separate.
function batch(p) {
  const sets = new Map()
  for (const obj of [...p.children]) {
    if (!obj.isMesh) continue
    obj.updateMatrix()
    const m = obj.material
    if (!sets.has(m)) sets.set(m, [])
    const g = obj.geometry.clone().applyMatrix4(obj.matrix)
    sets.get(m).push(g)
    p.remove(obj)
  }
  for (const [m, geos] of sets) mesh(p, mergeGeometries(geos), m, p.name + '_' + m.name)
  return p
}
const root = group(null, 'language_model')
const ids = ['input', 'embedding', 'attention', 'ffn', 'output']
const parts = {}
function layer(id, i) {
  const base = group(root, id, 0, (i - 2) * 1.62, 0)
  const body = group(base, id + '_base')
  const deck = group(base, id + '_surface')
  const symbols = group(base, id + '_symbols')
  const dark = i === 2
  const band = [blue, sky, navy, blue, sky][i]
  const face = [mist, pearl, blue, mist, pearl][i]
  const w = 6.2,
    d = 3.68
  // Machined roundovers, optical edge, mirror slip and an inset face.
  plate(body, 'back', dark ? navy : silver, w - 0.32, d - 0.32, 0.095, 0.32, -0.33)
  plate(body, 'core', band, w - 0.12, d - 0.12, 0.12, 0.36, -0.25)
  plate(body, 'seam', dark ? light : rim, w - 0.03, d - 0.03, 0.043, 0.37, -0.2)
  plate(body, 'main', dark ? blue : i % 2 ? mist : pearl, w, d, 0.145, 0.39, -0.122, 0, 0, 0.042)
  plate(deck, 'glass', dark ? glass : clear, w - 0.04, d - 0.04, 0.11, 0.37, -0.03)
  plate(deck, 'frame', dark ? light : rim, w - 0.19, d - 0.19, 0.038, 0.33, 0.017)
  plate(deck, 'field', face, w - 0.27, d - 0.27, 0.042, 0.3, 0.042)
  for (const sign of [-1, 1]) {
    for (let k = 0; k < 9; k++)
      block(body, dark ? light : band, 0.02, 0.05, 0.052, sign * (w / 2 - 0.004), -0.12, 0.5 + k * 0.088)
    for (let k = 0; k < 3; k++)
      block(body, k === 0 ? warm : navy, 0.115, 0.047, 0.024, sign * 2.25 + k * 0.16, -0.124, d / 2 - 0.003)
    for (let k = 0; k < 5; k++)
      block(
        deck,
        dark ? white : blue,
        0.032,
        0.01,
        k === 0 ? 0.19 : 0.105,
        sign * 2.24 + k * 0.093,
        0.065,
        -1.42,
      )
    for (let k = 0; k < 2; k++) {
      const z = (k === 0 ? -1 : 1) * 1.36
      ring(deck, dark ? light : silver, 0.085, 0.012, sign * 2.74, 0.07, z)
      disc(deck, dark ? white : rim, 0.06, 0.018, sign * 2.74, 0.072, z)
      block(deck, navy, 0.077, 0.004, 0.014, sign * 2.74, 0.082, z).rotation.y =
        ((sign + 0.5 * k) * Math.PI) / 4
      block(deck, dark ? sky : silver, 0.012, 0.006, 0.32, sign * 2.841, 0.065, z - Math.sign(z) * 0.24)
    }
    // Recessed side grille along the exposed edge, with two power contacts.
    block(body, navy, 0.021, 0.071, 0.81, sign * 3.096, -0.124, -0.61)
    for (let k = 0; k < 8; k++)
      block(
        body,
        k === 0 || k === 7 ? honey : silver,
        0.024,
        0.049,
        0.03,
        sign * 3.1,
        -0.124,
        -0.943 + k * 0.094,
      )
    for (let k = 0; k < 2; k++)
      block(deck, dark ? sky : silver, 0.012, 0.005, 1.65, sign * (2.799 + k * 0.044), 0.065, 0)
  }
  // A small five-position marker on the exposed long edge also identifies the layer from the side.
  for (let k = 0; k < 5; k++)
    block(body, i === k ? warm : dark ? sky : silver, 0.21, 0.061, 0.023, (k - 2) * 0.253, -0.126, 1.84)
  for (let k = 0; k < 22; k++)
    block(body, k % 5 === 0 ? light : sky, 0.04, 0.025, 0.02, -2.4 + k * 0.09, -0.245, 1.78)
  batch(body)
  batch(deck)
  parts[id] = { base, deck, symbols }
  return symbols
}
const [input, embed, attention, ffn, output] = ids.map(layer)
for (const [i, token] of lesson.tokens.entries()) {
  const row = i < 7 ? 0 : 1
  const card = group(input, token.itemId, (i - (row ? 9.5 : 3)) * 0.785, 0.07, row ? 0.67 : -0.62)
  plate(card, 'key_foot_' + i, blue, 0.717, 1.125, 0.07, 0.113, 0.047)
  plate(card, 'key_' + i, i === 2 ? blue : pearl, 0.71, 1.11, 0.174, 0.103, 0.145)
  block(card, i === 2 ? warm : sky, 0.32, 0.014, 0.014, 0, 0.142, 0.557)
}
// Each column is one teaching vector. Below-zero entries point down from a raised plane.
const plane = group(embed, 'zero_plane', 0, 0.52, 0)
plate(plane, 'zero', glass, 5.45, 2.88, 0.045, 0.19, 0)
for (let i = 0; i < lesson.tokens.length; i++)
  block(plane, white, 0.009, 0.008, 2.57, (i - 6) * 0.406, 0.024, 0)
for (const sign of [-1, 1]) {
  block(plane, silver, 0.042, 0.039, 2.49, sign * 2.673, 0, 0)
  for (let j = 0; j < 4; j++) {
    const z = (j - 1.5) * 0.654
    for (let k = 0; k <= j; k++)
      block(plane, blue, 0.083, 0.01, 0.018, sign * 2.606, 0.027, z + (k - j / 2) * 0.045)
  }
}
batch(plane)
for (const [i, token] of lesson.tokens.entries()) {
  const col = group(embed, 'row_' + token.position, (i - 6) * 0.406, 0.52, 0)
  for (const [j, n] of lesson.embedding.rows[token.tokenId].entries()) {
    const h = Math.abs(n) * 0.52 + 0.04,
      z = (j - 1.5) * 0.654
    plate(
      col,
      'entry_' + i + '_' + j,
      n < 0 ? warm : [blue, sky, navy, blue][j],
      0.31,
      0.49,
      h,
      0.065,
      (Math.sign(n) * h) / 2,
      0,
      z,
    )
  }
}
for (const [i, s] of lesson.attention.segments.entries()) {
  const port = group(attention, s.itemId, (i - 1.5) * 1.39, 0.072, 0.78)
  ring(port, light, 0.467, 0.015, 0, 0.009, 0)
  disc(port, navy, 0.391, 0.086, 0, 0.054, 0)
  ring(port, rim, 0.353, 0.04, 0, 0.105, 0)
  disc(port, light, 0.308, 0.09, 0, 0.113, 0)
  ball(port, i === 3 ? warm : sky, 0.247, 0, 0.236, 0, 'source_' + i)
  ring(port, white, 0.243, 0.014, 0, 0.275, 0)
}
const query = group(attention, 'query', 0, 0.48, -0.59)
// Reference marks at ten degree intervals on the fixed collector sleeve.
for (let j = 0; j < 36; j++) {
  const a = (j * Math.PI) / 18
  block(
    query,
    j % 3 === 0 ? honey : silver,
    j % 3 === 0 ? 0.083 : 0.04,
    0.02,
    0.017,
    0.79 * Math.cos(a),
    -0.291,
    -0.79 * Math.sin(a),
  ).rotation.y = a
}
disc(query, navy, 0.69, 0.072, 0, -0.37, 0)
for (let k = 0; k < 3; k++) {
  ring(query, [light, white, sky][k], 0.44 + k * 0.15, 0.025, 0, -0.308 + k * 0.04, 0)
  ring(query, k === 1 ? warm : light, 0.87, 0.022, 0, -0.386, 0, 1.53, k * 2.094)
}
ball(query, clear, 0.445, 0, 0.078, 0)
ball(query, warm, 0.314, 0, 0.078, 0)
ring(query, white, 0.448, 0.016, 0, 0.078, 0)
for (let i = 0; i < 2; i++) {
  const ringObj = ring(query, i ? light : white, 0.59, 0.017, 0, 0.08, 0)
  ringObj.rotation.z = i ? -0.59 : 0.59
}
batch(query)
const traces = group(attention, 'trace')
for (const sign of [-1, 1])
  for (let k = 0; k < 4; k++) {
    const x = sign * (1.21 + k * 0.28),
      z = -1.31 + k * 0.217
    wire(traces, sky, v(x, 0.073, z), v(x + sign * 0.43, 0.073, z + 0.43), 0.014)
    wire(traces, sky, v(x, 0.073, z), v(x - sign * 0.68, 0.073, z), 0.014)
    disc(traces, light, 0.046, 0.02, x + sign * 0.43, 0.076, z + 0.43)
  }
batch(traces)
const sets = [4, 6, 6, 4]
const paths = group(ffn, 'connections')
let prev = []
for (const [i, n] of sets.entries()) {
  const bank = group(ffn, 'stage_' + i, (i - 1.5) * 1.4, 0.076, 0)
  // The fixed socket bed records the channel order under the lifted banks.
  const bed = group(parts.ffn.deck, 'socket_bed_' + i, bank.position.x, 0.068, 0)
  block(bed, silver, 0.466, 0.009, n * 0.508, 0, 0, 0)
  block(bed, navy, 0.422, 0.011, n * 0.508 - 0.042, 0, 0.003, 0)
  for (let j = 0; j < n; j++) {
    const z = (j - (n - 1) / 2) * 0.508
    for (const sign of [-1, 1]) {
      block(bed, sign > 0 ? honey : light, 0.077, 0.012, 0.04, sign * 0.23, 0.007, z)
      block(bed, sky, 0.011, 0.009, 0.19, sign * 0.24, 0.003, z + 0.126)
    }
  }
  batch(bed)
  const points = []
  for (let j = 0; j < n; j++) {
    const z = (j - (n - 1) / 2) * 0.508,
      y = 0.34
    const base = group(bank, 'value_' + i + '_' + j, 0, 0, z)
    disc(base, silver, 0.179, 0.052, 0, 0.035, 0)
    ring(base, white, 0.192, 0.018, 0, 0.068, 0)
    disc(base, clear, 0.103, y, 0, y / 2, 0)
    ball(base, [blue, sky, blue, warm][i], 0.17, 0, y, 0, 'unit_' + i + '_' + j)
    const point = v(bank.position.x, y + bank.position.y, z)
    points.push(point)
    for (const [k, from] of prev.entries()) {
      if (i === 2 && j !== k) continue
      wire(paths, i === 2 ? honey : (k + j) % 3 ? sky : blue, from, point, i === 2 ? 0.026 : 0.011)
    }
  }
  prev = points
}
batch(paths)
const halo = group(output, 'output_orbit')
disc(halo, mist, 1.42, 0.043, 0, 0.083, 0)
disc(halo, pearl, 1.31, 0.06, 0, 0.109, 0)
for (let k = 0; k < 3; k++) {
  ring(halo, [blue, sky, silver][k], 1.19 + k * 0.13, 0.017, 0, 0.146, 0, 5.31, k * 2.095)
  ball(
    halo,
    k === 0 ? warm : blue,
    0.056,
    Math.cos(k * 2.095) * (1.19 + k * 0.13),
    0.153,
    -Math.sin(k * 2.095) * (1.19 + k * 0.13),
  )
}
for (const sign of [-1, 1]) {
  for (let k = 0; k < 4; k++) {
    plate(
      halo,
      k === 0 ? 'accent' : 'tick',
      k === 0 ? warm : k % 2 ? blue : mist,
      0.109,
      0.67 + k * 0.35,
      0.035,
      0.051,
      0.085,
      (1.79 + k * 0.246) * sign,
      0,
    )
  }
}
batch(halo)
const bowl = add(output, makeBowl(), 'noodle_bowl', 0, 0.145, 0)
bowl.scale.setScalar(1.18)
const dish = add(output, makeBowl(true), 'tomato_plate', 0, -0.14, 0)
dish.scale.setScalar(0.001)
for (let i = 0; i < 3; i++) {
  const pad = group(output, 'candidate_' + i, (i - 1) * 1.74, 0.078, 0.75)
  plate(pad, 'bar_' + i, i ? sky : blue, 1.45, 0.97, 0.63, 0.14, 0.325)
  plate(pad, 'lid_' + i, pearl, 1.45, 0.97, 0.092, 0.14, 0.666)
  // Stow the candidate pieces inside the plate for third-party GLB viewers.
  pad.position.y = -0.14
  pad.scale.setScalar(0.001)
}
// GLTFExporter reads Blob asynchronously using the browser's FileReader.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend?.()
  }
}
const exporter = new GLTFExporter()
const folder = new URL('../public/models/', import.meta.url)
const manifest = {}
for (const [id, model, url] of [
  ['language_model', root, 'language-model.glb'],
  ['attention', parts.attention.base.clone(), 'attention.glb'],
]) {
  if (id === 'attention') model.position.set(0, 0, 0)
  const bytes = await exporter.parseAsync(model, { binary: true, onlyVisible: false })
  await writeFile(new URL(url, folder), new Uint8Array(bytes))
  const size = new T.Box3()
    .setFromObject(model)
    .getSize(v())
    .toArray()
    .map((n) => +n.toFixed(3))
  manifest[id] = {
    assetId: id,
    url: 'models/' + url,
    bytes: bytes.byteLength,
    unit: 'm',
    up: '+Y',
    front: '+Z',
    size,
  }
  console.log(id, bytes.byteLength, size)
}
await writeFile(
  new URL('../src/exhibit/assets.json', import.meta.url),
  JSON.stringify(manifest, null, 2) + '\n',
)
