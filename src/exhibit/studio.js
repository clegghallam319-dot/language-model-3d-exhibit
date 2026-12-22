import * as T from 'three'

// A small procedural studio panorama. The broad windows reflect in the curved
// edge of each layer, even when the user turns the model away from the key.
export function lightStudio(scene) {
  const width = 256,
    height = 128
  const pixels = new Float32Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height
      const window =
        v > 0.47 && v < 0.8 && ((u > 0.11 && u < 0.22) || (u > 0.55 && u < 0.59) || (u > 0.87 && u < 0.97))
      const strip = v > 0.18 && v < 0.32 && u > 0.38 && u < 0.87
      const intensity = window ? 4 : strip ? 2.3 : v > 0.83 ? 1.7 : v > 0.58 ? 0.63 : v > 0.38 ? 0.075 : 0.38
      pixels.set([intensity * (window ? 0.95 : 0.76), intensity * 0.9, intensity, 1], 4 * (y * width + x))
    }
  const map = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.FloatType)
  map.mapping = T.EquirectangularReflectionMapping
  map.needsUpdate = true
  scene.environment = map
  scene.environmentIntensity = 0.39
  const key = new T.DirectionalLight(0xfff6eb, 1.9)
  const fill = new T.DirectionalLight(0xc7e2ff, 0.72)
  key.position.set(-5, 8, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -5.6, right: 5.6, top: 5.6, bottom: -5.6, near: 1, far: 26 })
  key.shadow.normalBias = 0.018
  key.shadow.bias = -0.00025
  key.shadow.radius = 4
  key.shadow.intensity = 0.58
  fill.position.set(5, 3, -5)
  scene.add(new T.HemisphereLight(0xf7fcff, 0x96b6eb, 0.45), key, fill)
}

export function texture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function contact(parent, w, d, x, y, z, opacity = 0.4) {
  const map = texture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, '#0e3277')
    gradient.addColorStop(0.46, '#123377a0')
    gradient.addColorStop(1, '#12337700')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
  const shade = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      map,
      opacity,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.set(x, y, z)
  shade.raycast = () => {}
  parent.add(shade)
  return shade
}
