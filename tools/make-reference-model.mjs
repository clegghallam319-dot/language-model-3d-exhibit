import { mkdir, writeFile } from 'node:fs/promises'
import { Color } from 'three'

// The straight walls and two quarter-round bevels have independent radii.
// A single indexed mesh is reused by all six inset marks.
const output = new URL('../public/models/token-card.glb', import.meta.url)
const palette = [
  // name, sRGB albedo, metalness, roughness, optional emissive tint
  ['Ice shell', '#a9cdff', .17, .31],
  ['Glacier edge', '#489fff', .15, .25, '#165398'],
  ['Porcelain', '#f7fcff', .01, .49],
  ['Prism marks', '#489afb', .10, .38, '#153c75'],
]
const parts = [
  // name, width, depth, height, plan radius, edge bevel
  ['body', 2.70, 1.80, .222, .32, .069],
  ['rim', 2.672, 1.772, .068, .306, .025],
  ['face', 2.578, 1.678, .182, .263, .046],
  ['mark', .112, .034, .012, .015, .005],
]

function roundedLayer(width, depth, height, radius, bevel, segments = 8) {
  const pos = [], normals = [], tint = [], indices = []
  const stride = 4 * (segments + 1)
  const xCenter = width / 2 - radius
  const zCenter = depth / 2 - radius
  // A restrained cool gradient is baked into vertex colors, leaving all
  // lettering and selection state to the application.
  function vertex(x, y, z, nx, ny, nz) {
    pos.push(x, y, z)
    normals.push(nx, ny, nz)
    const f = .5 + .32 * z / depth + .51 * x / width
    tint.push(1 - .16 * f, 1 - .064 * f, 1)
  }
  let ring = 0
  for (const side of [-1, 1]) {
    for (let k = 0; k <= 3; k++, ring++) {
      const angle = (side < 0 ? k - 3 : k) * Math.PI / 6
      const cos = Math.cos(angle), sin = Math.sin(angle)
      const r = radius - bevel * (1 - cos)
      const y = (side < 0 ? bevel : height - bevel) + bevel * sin
      for (let corner = 0; corner < 4; corner++) {
        const cx = corner === 0 || corner === 3 ? xCenter : -xCenter
        const cz = corner < 2 ? zCenter : -zCenter
        for (let j = 0; j <= segments; j++) {
          const theta = (corner + j / segments) * Math.PI / 2
          const u = Math.cos(theta), v = Math.sin(theta)
          vertex(cx + r * u, y, cz + r * v, u * cos, sin, v * cos)
        }
      }
      if (ring === 0) continue
      for (let i = 0; i < stride; i++) {
        const a = (ring - 1) * stride + i
        const b = (ring - 1) * stride + (i + 1) % stride
        indices.push(a, a + stride, b, b, a + stride, b + stride)
      }
    }
  }
  const low = pos.length / 3
  const top = (ring - 1) * stride
  vertex(0, 0, 0, 0, -1, 0)
  vertex(0, height, 0, 0, 1, 0)
  for (let i = 0; i < stride; i++) {
    const j = (i + 1) % stride
    indices.push(low, i, j, low + 1, top + j, top + i)
  }
  return { pos, normals, tint, indices }
}

const bytes = [], bufferViews = [], accessors = []
let length = 0
function attribute(values, scalar = false) {
  const view = scalar ? new Uint16Array(values) : new Float32Array(values)
  const raw = Buffer.from(view.buffer)
  const bufferView = bufferViews.push({
    buffer: 0, byteOffset: length, byteLength: raw.length, target: scalar ? 34963 : 34962,
  }) - 1
  const pad = (4 - raw.length % 4) % 4
  bytes.push(raw, Buffer.alloc(pad))
  length += raw.length + pad
  return accessors.push({
    bufferView, componentType: scalar ? 5123 : 5126,
    count: scalar ? values.length : values.length / 3, type: scalar ? 'SCALAR' : 'VEC3',
  }) - 1
}
const meshes = parts.map(([name, w, d, h, r, bevel], material) => {
  const { pos, normals, tint, indices } = roundedLayer(w, d, h, r, bevel, name === 'mark' ? 3 : 8)
  const POSITION = attribute(pos)
  Object.assign(accessors[POSITION], { min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] })
  const attributes = { POSITION, NORMAL: attribute(normals), COLOR_0: attribute(tint) }
  return { name: name + '-surface', primitives: [{ attributes, indices: attribute(indices, true), material }] }
})
const nodes = [
  { name: 'body', mesh: 0 },
  { name: 'rim', mesh: 1, translation: [0, .222, 0] },
  { name: 'face', mesh: 2, translation: [0, .290, 0] },
  ...Array.from({ length: 6 }, (_, i) => ({
    name: 'contact-' + (i + 1), mesh: 3, translation: [(i - 2.5) * .169, .468, .728],
  })),
]
const gltf = {
  asset: { version: '2.0', generator: '探秘语言模型 · 段凯元 · 词元卡片' },
  scene: 0, scenes: [{ nodes: [0] }],
  nodes: [{ name: 'token_card', children: nodes.map((_, index) => index + 1) }, ...nodes],
  meshes, bufferViews, accessors, buffers: [{ byteLength: length }],
  materials: palette.map(([name, color, metallicFactor, roughnessFactor, tint]) => ({
    name, emissiveFactor: tint ? new Color(tint).toArray() : undefined,
    pbrMetallicRoughness: { baseColorFactor: [...new Color(color).toArray(), 1], metallicFactor, roughnessFactor },
  })),
}

function chunk(content, type, padByte) {
  const paddedLength = Math.ceil(content.length / 4) * 4
  const header = Buffer.alloc(8)
  header.writeUInt32LE(paddedLength)
  header.writeUInt32LE(type, 4)
  return Buffer.concat([header, content, Buffer.alloc(paddedLength - content.length, padByte)])
}

const jsonChunk = chunk(Buffer.from(JSON.stringify(gltf)), 0x4e4f534a, 0x20)
const binaryChunk = chunk(Buffer.concat(bytes), 0x004e4942, 0)
const header = Buffer.alloc(12)
header.write('glTF')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(header.length + jsonChunk.length + binaryChunk.length, 8)
await mkdir(new URL('.', output), { recursive: true })
await writeFile(output, Buffer.concat([header, jsonChunk, binaryChunk]))
