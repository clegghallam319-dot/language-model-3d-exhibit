import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export function disposeObject(root) {
  const resources = new Set()
  root?.traverse((object) => {
    if (object.isInstancedMesh) resources.add(object)
    if (object.geometry) resources.add(object.geometry)
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      if (!material) continue
      resources.add(material)
      for (const entry of Object.values(material)) {
        if (entry?.isTexture) resources.add(entry)
      }
    }
  })
  resources.forEach((resource) => resource.dispose())
}

export async function loadRoot(asset) {
  const inline = document.getElementById('inline-' + asset.assetId)
  const loader = new GLTFLoader()
  let scene
  if (inline?.dataset.url === asset.url) {
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(inline.textContent)
      : Uint8Array.from(atob(inline.textContent), (c) => c.charCodeAt(0))
    scene = (await loader.parseAsync(bytes.buffer, '')).scene
  } else {
    const url = new URL(asset.url, new URL(import.meta.env.BASE_URL, document.baseURI)).href
    scene = (await loader.loadAsync(url)).scene
  }
  const root = scene.getObjectByName(asset.assetId)
  if (!root) {
    disposeObject(scene)
    throw new Error('未找到根节点 ' + asset.assetId)
  }
  return { root, scene }
}

export function simpleCard() {
  const group = new THREE.Group()
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 0.25, 1.8),
    new THREE.MeshStandardMaterial({ color: '#215374' }),
  )
  const face = new THREE.Mesh(
    new THREE.BoxGeometry(2.54, 0.16, 1.66),
    new THREE.MeshStandardMaterial({ color: '#24647a' }),
  )
  face.position.y = 0.21
  group.add(base, face)
  return group
}

// 每个实例共用网格和材质，单独记录词元 ID 与投影尺寸。
export function buildCards(root, tokens) {
  root.updateWorldMatrix(true, true)
  const template = new THREE.Group()
  const copy = root.clone()
  root.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
  template.add(copy)
  const bounds = new THREE.Box3().setFromObject(template)
  const size = bounds.getSize(new THREE.Vector3())
  if (bounds.isEmpty() || size.x <= 0 || size.z <= 0) throw new Error('卡片尺寸无效')
  copy.position.sub(bounds.getCenter(new THREE.Vector3()))
  return tokens.map((item) => {
    const card = template.clone()
    card.userData.itemId = item.itemId
    card.userData.size = size
    return card
  })
}
