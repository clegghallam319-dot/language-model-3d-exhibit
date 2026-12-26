// Check the picking contract before handing an asset to the host application.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL('../' + path, import.meta.url))
const readJson = async (path) => JSON.parse(await readFile(file(path), 'utf8'))
const assets = await readJson('src/exhibit/assets.json')
const card = await readJson('src/data/demo/assets.json')
const lesson = await readJson('src/data/demo/lesson.json')
const models = []

for (const asset of [assets.language_model, assets.attention, card]) {
  const data = await readFile(file('public/' + asset.url))
  assert.equal(data.toString('ascii', 0, 4), 'glTF')
  assert.equal(data.readUInt32LE(4), 2)
  assert.equal(data.readUInt32LE(8), data.length)
  if (asset.bytes) assert.equal(data.length, asset.bytes)
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  assert(!gltf.buffers.some((b) => b.uri), '模型需要外部文件')
  const parts = []
  let triangles = 0
  function walk(i, parent) {
    const node = gltf.nodes[i]
    let faces = 0
    if (node.mesh != null) {
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        assert.equal(primitive.mode ?? 4, 4)
        faces += gltf.accessors[primitive.indices ?? primitive.attributes.POSITION].count / 3
      }
      assert(Number.isInteger(faces) && faces > 0)
    }
    triangles += faces
    parts.push({ id: i, name: node.name, parent, triangles: faces })
    for (const child of node.children ?? []) walk(child, i)
  }
  for (const start of gltf.scenes[gltf.scene ?? 0].nodes) walk(start, null)
  assert.equal(parts[0].name, asset.assetId)
  const required = (name) => {
    const matches = parts.filter((p) => p.name === name)
    assert.equal(matches.length, 1, asset.assetId + ' 需有唯一节点 ' + name)
    return gltf.nodes[matches[0].id]
  }
  if (asset === card) {
    for (const name of ['body', 'rim', 'face']) required(name)
  } else {
    const x = (node) => node.matrix?.[12] ?? node.translation?.[0] ?? 0
    const xs = lesson.attention.segments.map((s) => x(required(s.itemId)))
    assert(xs.every((value, i) => !i || value > xs[i - 1]))
    const qx = x(required('query'))
    assert(qx > xs[0] && qx < xs.at(-1))
    if (asset === assets.language_model) {
      for (const id of ['input', 'embedding', 'attention', 'ffn', 'output']) {
        for (const suffix of ['', '_base', '_surface', '_symbols']) required(id + suffix)
      }
      for (const t of lesson.tokens) {
        required(t.itemId)
        required('key_' + t.position)
        required('key_foot_' + t.position)
        assert.equal(required('row_' + t.position).children.length, lesson.embedding.rows[t.tokenId].length)
      }
      const { expand, project } = lesson.ffn
      ;[project.weights.length, expand.weights.length, expand.weights.length, project.weights.length].forEach(
        (n, i) => assert.equal(required('stage_' + i).children.length, n),
      )
      for (const f of lesson.output.frames) {
        assert.equal(f.candidates.length, 3)
        f.candidates.forEach((_, i) => required('candidate_' + i))
      }
      required('noodle_bowl')
      for (const name of ['tomato_plate','dish_porcelain','dish_curd','dish_skin','dish_onion',
        'noodle_broth','noodle_strands','noodle_yolk']) required(name)
      for (let i=0;i<4;i++) required('socket_bed_'+i)
    }
  }
  console.log('PASS', asset.assetId, parts.length, 'nodes,', triangles, 'triangles,', data.length, 'bytes')
  models.push({
    ...asset,
    bytes: data.length,
    triangles,
    nodeCount: parts.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    parts,
  })
}
const manifest = JSON.stringify(models, null, 2) + '\n'
const path = file('engineering/部件清单.json')
if (process.argv.includes('--write')) await writeFile(path, manifest)
else assert.equal((await readFile(path, 'utf8')).replaceAll('\r\n', '\n'), manifest, '请更新模型清单')
