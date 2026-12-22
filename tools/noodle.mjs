import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// 半径 1 的瓷碗。底面中心为原点，Y 向上，配料朝主视角摆放。
export function makeBowl() {
  const group = new THREE.Group()
  group.name = 'noodle_bowl'
  const { sin, cos, PI } = Math
  const palette = {
    porcelain: [0xf9fbff, .25], cobalt: [0x124ac5, .24], sky: [0x279cf1, .25],
    broth: [0xf77716, .22], gold: [0xffb836, .31], oil: [0xffb836, .22], strands: [0xffdb79, .37],
    white: [0xfff8df, .39], yolk: [0xff9705, .25], glint: [0xfff5b0, .24],
    skin: [0xd91f12, .22], flesh: [0xff4424, .32], pith: [0xff9262, .33],
    seeds: [0xffcf72, .34], onion: [0x169349, .36], lime: [0x92d842, .33],
    bamboo: [0xf7a242, .35], lacquer: [0xa1371c, .28],
  }
  const batches = new Map()
  function add(name, geometry, frame) {
    if (frame) geometry.applyMatrix4(frame)
    geometry.deleteAttribute('uv')
    if (!batches.has(name)) batches.set(name, [])
    batches.get(name).push(geometry)
  }
  function lathe(points, n = 56, half = false) {
    return new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)),
      n, half ? PI / 2 : 0, half ? PI : 2 * PI)
  }
  function oval(name, x, y, z, w, h, d, turn = 0, frame) {
    add(name, new THREE.SphereGeometry(1, 8, 5).scale(w, h, d).rotateY(turn).translate(x, y, z), frame)
  }
  function place(x, y, z, tilt, turn) {
    return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ'))
      .setPosition(x, y, z)
  }

  // 外壁、内沿、圈足连成一个回转截面，青花饰纹贴合外壁。
  const wall = [[.45, .1], [.54, .136], [.65, .2], [.74, .273], [.82, .37],
    [.89, .49], [.941, .62], [.98, .756], [.997, .799]]
  add('porcelain', lathe([[0, .047], [.32, .047], [.34, 0], [.41, 0], [.421, .078],
    ...wall, [1, .816], [.994, .831], [.981, .838], [.966, .833], [.956, .817],
    [.932, .754], [.85, .54], [.67, .32], [.44, .197], [0, .17]]))
  function at(y) {
    const i = wall.findIndex(point => point[1] >= y)
    const [r, h] = wall[i - 1]
    return r + (wall[i][0] - r) * (y - h) / (wall[i][1] - h) + .002
  }
  for (const [y, height, glaze] of [[.705, .048, 'cobalt'], [.661, .017, 'sky'],
    [.168, .021, 'cobalt'], [.118, .012, 'sky']]) {
    add(glaze, lathe([[at(y), y], [at(y + height), y + height]]))
  }
  add('cobalt', lathe([[.413, .02], [.417, .046]]))
  // 双层水波纹。两条窄带共用每个采样点的壁面法向。
  function wave(count, base, crest, width, phase, name) {
    const vertices = [], indices = []
    for (let i = 0; i <= 18 * count; i++) {
      const a = PI * 2 * i / (18 * count) + phase
      const y = base + Math.sqrt(Math.max(0, 1 - (i % 18 / 9 - 1) ** 2)) * crest
      for (const h of [y, y + width]) {
        const r = at(h) + .003
        vertices.push(r * sin(a), h, r * cos(a))
      }
      const j = 2 * i
      if (j) indices.push(j - 2, j, j - 1, j - 1, j, j + 1)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    add(name, geo)
  }
  wave(10, .32, .22, .043, PI / 10, 'cobalt')
  wave(10, .29, .18, .022, PI / 10, 'sky')
  wave(10, .237, .135, .04, 0, 'cobalt')

  add('broth', lathe([[.938, .77], [.936, .783], [.86, .782], [0, .783]]))
  for (let i = 0; i < 21; i++) {
    const a = 2 * PI * i / 21, r = .82 + .042 * sin(i * 5)
    oval('oil', r * sin(a), .782, r * cos(a), .03 + .025 * (i % 3), .006, .021, a)
  }

  // 两束弯曲的面，末端沉入汤里。各股起伏错开，避免看起来像平面的平行线。
  function bundle(n, frame, span, amplitude, offset, bow = 0) {
    for (let i = 0; i < n; i++) {
      const points = []
      for (let j = 0; j <= 13; j++) {
        const t = j / 13
        const x = (t * 2 - 1) * span
        const y = .746 + sin(t * PI) ** .4 * (.12 + .034 * cos(t * PI * 5 + i * .8))
        const z = (i - (n - 1) / 2) * .076 + amplitude * sin(4 * PI * t + offset + i * .38)
          + bow * (t * 2 - 1) ** 2
        points.push(new THREE.Vector3(x, y, z))
      }
      add('strands', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 29, .036, 7), frame)
    }
  }
  bundle(4, place(.005, 0, .6, 0, -.18), .633, .056, .26, -.218)
  bundle(5, place(-.088, 0, -.32, 0, .04), .662, .065, 1.1, .089)
  bundle(3, place(.603, 0, .03, 0, -1.42), .479, .049, .68, .185)
  bundle(3, place(.069, .017, -.081, 0, -1.38), .567, .039, .94)

  const egg = place(-.373, .919, .147, .53, .38)
  add('white', lathe([[0, -.29], [.17, -.252], [.26, -.171], [.315, -.08],
    [.326, -.018], [.315, .003], [.27, .011], [.17, .014], [0, .014]], 32).scale(1, 1, 1.23), egg)
  add('yolk', lathe([[.218, .01], [.21, .039], [.19, .069], [.154, .093],
    [.099, .109], [0, .114]], 28).translate(0, 0, .05), egg)
  oval('glint', -.093, .101, .013, .042, .009, .016, .97, egg)
  oval('glint', -.042, .112, -.018, .015, .008, .012, 0, egg)

  // 番茄切面是半圆，籽沿外皮排布。切片的弧面都朝碗外。
  function tomato(x, y, z, size, turn, tilt) {
    const frame = place(x, y, z, tilt, turn).scale(new THREE.Vector3(size, size, size))
    add('skin', lathe([[0, -.29], [.55, -.244], [.82, -.158], [.99, -.038], [1, .059],
      [.968, .113], [.90, .127], [.784, .13], [0, .126]], 20, true), frame)
    add('flesh', lathe([[.916, .127], [.848, .157], [0, .164]], 20, true), frame)
    add('pith', lathe([[.41, .162], [.351, .183], [0, .185]], 12, true), frame)
    add('skin', new THREE.BoxGeometry(1.89, .338, .024).translate(0, -.045, -.009), frame)
    for (const a of [-1.12, -.81, -.49, .49, .81, 1.12]) {
      oval('seeds', -.674 * sin(a), .168, -.674 * cos(a), .06, .032, .123, a, frame)
    }
    oval('pith', 0, .161, -.55, .085, .026, .371, 0, frame)
  }
  tomato(.403, .877, -.155, .399, -.57, .7)
  tomato(.34, .884, .374, .33, -1.19, .38)
  tomato(-.353, .893, -.42, .307, .47, .53)

  // 葱圈的浅色切面和内壁单独赋色，保留中空结构。
  const onions = [[-.099, .905, .536], [.052, .898, .466], [.14, .89, .617],
    [-.668, .8, .433], [-.773, .832, -.166], [.01, .91, -.501], [.705, .807, .421],
    [.278, .809, -.737], [-.064, .92, -.209], [-.077, .895, .21], [.091, .913, .111]]
  onions.forEach(([x, y, z], i) => {
    const frame = place(x, y, z, .41 + .48 * sin(7 * i), Math.cos(i) * 1.9)
    add('onion', lathe([[.052, -.052], [.054, .041]], 10).scale(1.25, 1, 1), frame)
    add('lime', lathe([[.054, .041], [.032, .041], [.031, -.052]], 10).scale(1.25, 1, 1), frame)
  })

  // 一对渐细的竹筷，窄金环和深色漆柄。
  for (const side of [-1, 1]) {
    const tip = new THREE.Vector3(-.32, .69, -.691 - side * .041)
    const end = new THREE.Vector3(1.31, 1.334 + side * .071, -.708 - side * .085)
    const dir = end.clone().sub(tip)
    const length = dir.length()
    const frame = new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    ).setPosition(tip)
    add('bamboo', lathe([[.02, 0], [.038, length - .394], [.038, length - .27]], 12), frame)
    add('lacquer', lathe([[.039, length - .397], [.041, length - .022],
      [.037, length - .005], [.026, length], [0, length]], 12), frame)
    for (const t of [.345, .293, .057]) add('gold', lathe([[.042, length - t], [.042, length - t + .019]], 12), frame)
  }

  // 相同材质合批并去除纹理接缝上的重复顶点，减少导出体积和绘制次数。
  for (const [name, parts] of batches) {
    const [color, roughness] = palette[name]
    const geometry = mergeVertices(mergeGeometries(parts), 1e-5)
    geometry.rotateY(Math.atan2(4, 8))
    const material = new THREE.MeshStandardMaterial({ color, roughness })
    const mesh = new THREE.Mesh(geometry, material)
    material.name = mesh.name = 'noodle_' + name
    group.add(mesh)
  }
  return group
}
