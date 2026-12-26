import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// 半径 1 的瓷碗。底面中心为原点，Y 向上，配料朝主视角摆放。
export function makeBowl(plated = false) {
  const group = new THREE.Group()
  group.name = plated ? 'tomato_plate' : 'noodle_bowl'
  const { sin, cos, PI } = Math
  const palette = {
    porcelain: [0xf9fbff, 0.25],
    cobalt: [0x124ac5, 0.24],
    sky: [0x279cf1, 0.25],
    broth: [0xf77716, 0.22],
    gold: [0xffb836, 0.31],
    oil: [0xffb836, 0.22],
    strands: [0xffdb79, 0.37],
    white: [0xfff8df, 0.39],
    yolk: [0xff9705, 0.25],
    glint: [0xfff5b0, 0.24],
    skin: [0xd91f12, 0.22],
    flesh: [0xff4424, 0.32],
    pith: [0xff9262, 0.33],
    seeds: [0xffcf72, 0.34],
    onion: [0x169349, 0.36],
    lime: [0x92d842, 0.33],
    bamboo: [0xf7a242, 0.35],
    lacquer: [0xa1371c, 0.28],
    curd: [0xffc023, 0.37],
    folds: [0xffdb55, 0.39],
    sauce: [0xe8500f, 0.24],
  }
  const batches = new Map()
  function add(name, geometry, frame) {
    if (frame) geometry.applyMatrix4(frame)
    geometry.deleteAttribute('uv')
    if (!batches.has(name)) batches.set(name, [])
    batches.get(name).push(geometry)
  }
  function lathe(points, n = 56, half = false) {
    return new THREE.LatheGeometry(
      points.map(([r, h]) => new THREE.Vector2(r, h)),
      n,
      half ? PI / 2 : 0,
      half ? PI : 2 * PI,
    )
  }
  function oval(name, x, y, z, w, h, d, turn = 0, frame) {
    add(name, new THREE.SphereGeometry(1, 8, 5).scale(w, h, d).rotateY(turn).translate(x, y, z), frame)
  }
  function place(x, y, z, tilt, turn) {
    return new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ'))
      .setPosition(x, y, z)
  }
  // Both meals use the same cut tomatoes. Finish each as a separate set
  // of material batches so individual ingredients can lift independently.
  function finish(prefix) {
    for (const [name, parts] of batches) {
      const [color, roughness] = palette[name]
      const geometry = mergeVertices(mergeGeometries(parts), 1e-5)
      geometry.rotateY(Math.atan2(4, 8))
      const material = new THREE.MeshStandardMaterial({ color, roughness })
      const mesh = new THREE.Mesh(geometry, material)
      material.name = mesh.name = prefix + name
      group.add(mesh)
    }
    return group
  }
  if (plated) {
    // Raised foot, glazed well and rolled lip. Use the upper surface for the
    // cobalt and gilt rings, so the decoration follows the plate at any angle.
    add(
      'porcelain',
      lathe(
        [
          [0, 0.04],
          [0.51, 0.04],
          [0.54, 0.005],
          [0.61, 0.005],
          [0.64, 0.05],
          [0.86, 0.076],
          [1.12, 0.18],
          [1.25, 0.24],
          [1.27, 0.268],
          [1.267, 0.29],
          [1.25, 0.305],
          [1.21, 0.307],
          [1.02, 0.232],
          [0.86, 0.16],
          [0.65, 0.127],
          [0, 0.12],
        ],
        72,
      ),
    )
    for (const [name, r, y, t] of [
      ['cobalt', 1.235, 0.309, 0.018],
      ['gold', 1.19, 0.302, 0.009],
      ['sky', 1.02, 0.233, 0.009],
      ['cobalt', 0.62, 0.027, 0.012],
    ]) {
      add(name, new THREE.TorusGeometry(r, t, 6, 72).rotateX(PI / 2).translate(0, y, 0))
    }
    for (let j = 0; j < 28; j++) {
      const a = (j * PI) / 14
      oval('cobalt', 1.104 * sin(a), 0.267, 1.104 * cos(a), 0.054, 0.012, 0.024, a)
    }
    add(
      'sauce',
      lathe([
        [0.83, 0.15],
        [0.865, 0.17],
        [0.78, 0.194],
        [0.5, 0.21],
        [0, 0.21],
      ]),
    )
    for (let j = 0; j < 15; j++) {
      const a = (j * 2 * PI) / 15
      oval('oil', 0.815 * sin(a), 0.186, 0.815 * cos(a), 0.048, 0.006, 0.016, a)
    }
    // Wrinkle each curd in its own tangent frame. The top folds and the
    // underlying egg have different roughness and meet along the same ridge.
    function curd(x, y, z, w, turn, phase) {
      const frame = place(x, y, z, 0.17 * sin(phase), turn)
      for (let k = 0; k < 2; k++) {
        const geo = new THREE.SphereGeometry(1, 16, 9)
        const p = geo.attributes.position
        for (let j = 0; j < p.count; j++) {
          const u = p.getX(j),
            v = p.getY(j),
            t = p.getZ(j)
          const f = 1 + 0.09 * sin(u * 7 + phase) * cos(t * 9 - phase) + 0.08 * sin(t * 6 + 1.3)
          const ridge = 0.1 * sin(6 * u + phase + k) + 0.055 * cos(t * 7 + u * 4 + phase)
          p.setXYZ(
            j,
            w * (u * f * (1 - k * 0.25) + k * 0.08),
            w * (0.43 * v * f * (1 - k * 0.47) + ridge + k * 0.3),
            w * (t * 0.74 * f * (1 - k * 0.26) - k * 0.12),
          )
        }
        geo.computeVertexNormals()
        add(k ? 'folds' : 'curd', geo, frame)
      }
    }
    for (const [i, args] of [
      [-0.57, 0.292, 0.19, 0.273, 0.94],
      [0.02, 0.278, 0.56, 0.31, 0.19],
      [0.56, 0.301, 0.08, 0.295, 1.24],
      [0.06, 0.29, -0.54, 0.31, -0.2],
      [-0.1, 0.32, 0.02, 0.38, 0.27],
      [0.24, 0.471, 0.1, 0.249, 1.31],
      [-0.29, 0.493, -0.16, 0.241, -0.1],
    ].entries())
      curd(...args, i * 1.9)
    for (const args of [
      [0.39, 0.31, 0.42, 0.347, -2.42, 0.49],
      [-0.4, 0.322, 0.427, 0.33, 2.46, 0.47],
      [-0.466, 0.3, -0.32, 0.369, 0.91, 0.52],
      [0.404, 0.33, -0.329, 0.374, -0.72, 0.6],
      [0.056, 0.493, -0.137, 0.317, -0.1, 0.74],
      [-0.128, 0.479, 0.201, 0.296, 2.19, 0.37],
    ])
      tomato(...args)
    for (const [i, [x, y, z]] of [
      [0.07, 0.451, 0.51],
      [0.21, 0.483, 0.38],
      [-0.6, 0.431, 0.13],
      [-0.515, 0.431, 0.027],
      [0.5, 0.478, -0.115],
      [0.145, 0.645, 0.051],
      [-0.316, 0.632, -0.237],
      [-0.17, 0.464, -0.5],
      [0.36, 0.626, 0.133],
      [-0.059, 0.622, 0.205],
      [0.74, 0.364, 0.17],
    ].entries()) {
      const frame = place(x, y, z, 0.2 + sin(i) * 0.6, i * 2.23)
      add(
        'onion',
        lathe(
          [
            [0.046, -0.05],
            [0.047, 0.038],
          ],
          10,
        ).scale(1.45, 1, 1),
        frame,
      )
      add(
        'lime',
        lathe(
          [
            [0.047, 0.038],
            [0.029, 0.038],
            [0.028, -0.05],
          ],
          10,
        ).scale(1.45, 1, 1),
        frame,
      )
    }
    return finish('dish_')
  }

  // 外壁、内沿、圈足连成一个回转截面，青花饰纹贴合外壁。
  const wall = [
    [0.45, 0.1],
    [0.54, 0.136],
    [0.65, 0.2],
    [0.74, 0.273],
    [0.82, 0.37],
    [0.89, 0.49],
    [0.941, 0.62],
    [0.98, 0.756],
    [0.997, 0.799],
  ]
  add(
    'porcelain',
    lathe([
      [0, 0.047],
      [0.32, 0.047],
      [0.34, 0],
      [0.41, 0],
      [0.421, 0.078],
      ...wall,
      [1, 0.816],
      [0.994, 0.831],
      [0.981, 0.838],
      [0.966, 0.833],
      [0.956, 0.817],
      [0.932, 0.754],
      [0.85, 0.54],
      [0.67, 0.32],
      [0.44, 0.197],
      [0, 0.17],
    ]),
  )
  function at(y) {
    const i = wall.findIndex((point) => point[1] >= y)
    const [r, h] = wall[i - 1]
    return r + ((wall[i][0] - r) * (y - h)) / (wall[i][1] - h) + 0.002
  }
  for (const [y, height, glaze] of [
    [0.705, 0.048, 'cobalt'],
    [0.661, 0.017, 'sky'],
    [0.168, 0.021, 'cobalt'],
    [0.118, 0.012, 'sky'],
  ]) {
    add(
      glaze,
      lathe([
        [at(y), y],
        [at(y + height), y + height],
      ]),
    )
  }
  add(
    'cobalt',
    lathe([
      [0.413, 0.02],
      [0.417, 0.046],
    ]),
  )
  // 双层水波纹。两条窄带共用每个采样点的壁面法向。
  function wave(count, base, crest, width, phase, name) {
    const vertices = [],
      indices = []
    for (let i = 0; i <= 18 * count; i++) {
      const a = (PI * 2 * i) / (18 * count) + phase
      const y = base + Math.sqrt(Math.max(0, 1 - ((i % 18) / 9 - 1) ** 2)) * crest
      for (const h of [y, y + width]) {
        const r = at(h) + 0.003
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
  wave(10, 0.32, 0.22, 0.043, PI / 10, 'cobalt')
  wave(10, 0.29, 0.18, 0.022, PI / 10, 'sky')
  wave(10, 0.237, 0.135, 0.04, 0, 'cobalt')

  add(
    'broth',
    lathe([
      [0.938, 0.77],
      [0.936, 0.783],
      [0.86, 0.782],
      [0, 0.783],
    ]),
  )
  for (let i = 0; i < 21; i++) {
    const a = (2 * PI * i) / 21,
      r = 0.82 + 0.042 * sin(i * 5)
    oval('oil', r * sin(a), 0.782, r * cos(a), 0.03 + 0.025 * (i % 3), 0.006, 0.021, a)
  }

  // 两束弯曲的面，末端沉入汤里。各股起伏错开，避免看起来像平面的平行线。
  function bundle(n, frame, span, amplitude, offset, bow = 0) {
    for (let i = 0; i < n; i++) {
      const points = []
      for (let j = 0; j <= 13; j++) {
        const t = j / 13
        const x = (t * 2 - 1) * span
        const y = 0.746 + sin(t * PI) ** 0.4 * (0.12 + 0.034 * cos(t * PI * 5 + i * 0.8))
        const z =
          (i - (n - 1) / 2) * 0.076 +
          amplitude * sin(4 * PI * t + offset + i * 0.38) +
          bow * (t * 2 - 1) ** 2
        points.push(new THREE.Vector3(x, y, z))
      }
      add('strands', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 29, 0.036, 7), frame)
    }
  }
  bundle(4, place(0.005, 0, 0.6, 0, -0.18), 0.633, 0.056, 0.26, -0.218)
  bundle(5, place(-0.088, 0, -0.32, 0, 0.04), 0.662, 0.065, 1.1, 0.089)
  bundle(3, place(0.603, 0, 0.03, 0, -1.42), 0.479, 0.049, 0.68, 0.185)
  bundle(3, place(0.069, 0.017, -0.081, 0, -1.38), 0.567, 0.039, 0.94)

  const egg = place(-0.373, 0.919, 0.147, 0.53, 0.38)
  add(
    'white',
    lathe(
      [
        [0, -0.29],
        [0.17, -0.252],
        [0.26, -0.171],
        [0.315, -0.08],
        [0.326, -0.018],
        [0.315, 0.003],
        [0.27, 0.011],
        [0.17, 0.014],
        [0, 0.014],
      ],
      32,
    ).scale(1, 1, 1.23),
    egg,
  )
  add(
    'yolk',
    lathe(
      [
        [0.218, 0.01],
        [0.21, 0.039],
        [0.19, 0.069],
        [0.154, 0.093],
        [0.099, 0.109],
        [0, 0.114],
      ],
      28,
    ).translate(0, 0, 0.05),
    egg,
  )
  oval('glint', -0.093, 0.101, 0.013, 0.042, 0.009, 0.016, 0.97, egg)
  oval('glint', -0.042, 0.112, -0.018, 0.015, 0.008, 0.012, 0, egg)

  // 番茄切面是半圆，籽沿外皮排布。切片的弧面都朝碗外。
  function tomato(x, y, z, size, turn, tilt) {
    const frame = place(x, y, z, tilt, turn).scale(new THREE.Vector3(size, size, size))
    add(
      'skin',
      lathe(
        [
          [0, -0.29],
          [0.55, -0.244],
          [0.82, -0.158],
          [0.99, -0.038],
          [1, 0.059],
          [0.968, 0.113],
          [0.9, 0.127],
          [0.784, 0.13],
          [0, 0.126],
        ],
        20,
        true,
      ),
      frame,
    )
    add(
      'flesh',
      lathe(
        [
          [0.916, 0.127],
          [0.848, 0.157],
          [0, 0.164],
        ],
        20,
        true,
      ),
      frame,
    )
    add(
      'pith',
      lathe(
        [
          [0.41, 0.162],
          [0.351, 0.183],
          [0, 0.185],
        ],
        12,
        true,
      ),
      frame,
    )
    add('skin', new THREE.BoxGeometry(1.89, 0.338, 0.024).translate(0, -0.045, -0.009), frame)
    for (const a of [-1.12, -0.81, -0.49, 0.49, 0.81, 1.12]) {
      oval('seeds', -0.674 * sin(a), 0.168, -0.674 * cos(a), 0.06, 0.032, 0.123, a, frame)
    }
    oval('pith', 0, 0.161, -0.55, 0.085, 0.026, 0.371, 0, frame)
  }
  tomato(0.403, 0.877, -0.155, 0.399, -0.57, 0.7)
  tomato(0.34, 0.884, 0.374, 0.33, -1.19, 0.38)
  tomato(-0.353, 0.893, -0.42, 0.307, 0.47, 0.53)

  // 葱圈的浅色切面和内壁单独赋色，保留中空结构。
  const onions = [
    [-0.099, 0.905, 0.536],
    [0.052, 0.898, 0.466],
    [0.14, 0.89, 0.617],
    [-0.668, 0.8, 0.433],
    [-0.773, 0.832, -0.166],
    [0.01, 0.91, -0.501],
    [0.705, 0.807, 0.421],
    [0.278, 0.809, -0.737],
    [-0.064, 0.92, -0.209],
    [-0.077, 0.895, 0.21],
    [0.091, 0.913, 0.111],
  ]
  onions.forEach(([x, y, z], i) => {
    const frame = place(x, y, z, 0.41 + 0.48 * sin(7 * i), Math.cos(i) * 1.9)
    add(
      'onion',
      lathe(
        [
          [0.052, -0.052],
          [0.054, 0.041],
        ],
        10,
      ).scale(1.25, 1, 1),
      frame,
    )
    add(
      'lime',
      lathe(
        [
          [0.054, 0.041],
          [0.032, 0.041],
          [0.031, -0.052],
        ],
        10,
      ).scale(1.25, 1, 1),
      frame,
    )
  })

  // 一对渐细的竹筷，窄金环和深色漆柄。
  for (const side of [-1, 1]) {
    const tip = new THREE.Vector3(-0.32, 0.69, -0.691 - side * 0.041)
    const end = new THREE.Vector3(1.31, 1.334 + side * 0.071, -0.708 - side * 0.085)
    const dir = end.clone().sub(tip)
    const length = dir.length()
    const frame = new THREE.Matrix4()
      .makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()),
      )
      .setPosition(tip)
    add(
      'bamboo',
      lathe(
        [
          [0.02, 0],
          [0.038, length - 0.394],
          [0.038, length - 0.27],
        ],
        12,
      ),
      frame,
    )
    add(
      'lacquer',
      lathe(
        [
          [0.039, length - 0.397],
          [0.041, length - 0.022],
          [0.037, length - 0.005],
          [0.026, length],
          [0, length],
        ],
        12,
      ),
      frame,
    )
    for (const t of [0.345, 0.293, 0.057])
      add(
        'gold',
        lathe(
          [
            [0.042, length - t],
            [0.042, length - t + 0.019],
          ],
          12,
        ),
        frame,
      )
  }

  // 相同材质合批并去除纹理接缝上的重复顶点，减少导出体积和绘制次数。
  return finish('noodle_')
}
