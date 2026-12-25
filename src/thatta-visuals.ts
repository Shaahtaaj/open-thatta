/**
 * Shared visual realism upgrades for Open Thatta:
 *  - Animated GLSL Fresnel water shader (Keenjhar, Haleji, Indus, Makli & Kalan Kot)
 *  - Automatic PBR bump/roughness relief maps derived from existing procedural CanvasTextures
 *  - Alpha-mapped neem/babul foliage cards replacing low-poly sphere/dodecahedron tree puffs
 *  - Dynamic dusk/night architectural uplights, glowing windows & bridge streetlights synced to `air.dim`
 */
import * as THREE from 'three'

export interface SkyState {
  time: number
  sunDir: THREE.Vector3
  sunColor: THREE.Color
  skyColor: THREE.Color
  dim: number // 0 = bright day, 1 = night
}

export interface WaterOptions {
  shallow: string
  deep: string
  opacity?: number
  waveScale?: number
  speed?: number
  edgeFade?: number // 0 = hard edge, 0.25 = soft shore blend
  circular?: boolean // true for CircleGeometry lakes so fade is radial
}

const waterMaterials: THREE.ShaderMaterial[] = []

const WATER_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform float uOpacity;
  uniform float uWaveScale;
  uniform float uSpeed;
  uniform float uEdgeFade;
  uniform float uCircular;
  uniform float uDim;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float waveH(vec2 p, float t) {
    float h = 0.0;
    h += noise(p * 1.0 + vec2(t * 0.45, t * 0.22)) * 0.55;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    h += noise(rot * p * 2.1 - vec2(t * 0.35, -t * 0.5)) * 0.30;
    h += noise(rot * p * 4.3 + vec2(-t * 0.6, t * 0.4)) * 0.15;
    return h;
  }

  void main() {
    vec2 p = vWorldPos.xz * uWaveScale;
    float t = uTime * uSpeed;
    float eps = 0.08;
    float h0 = waveH(p, t);
    float hx = waveH(p + vec2(eps, 0.0), t);
    float hz = waveH(p + vec2(0.0, eps), t);

    vec3 N = normalize(vec3((h0 - hx) * 1.55, 1.0, (h0 - hz) * 1.55));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Schlick Fresnel reflection blending deep water into live sky color
    float cosTheta = max(dot(N, V), 0.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - cosTheta, 4.0);
    vec3 baseWater = mix(uDeep, uShallow, clamp(0.28 + h0 * 0.55, 0.0, 1.0));
    // Darken gently as night falls
    baseWater *= mix(1.0, 0.18, uDim);
    vec3 reflSky = mix(uSkyColor, uSunColor, pow(max(dot(reflect(-V, N), L), 0.0), 4.0) * 0.35);
    reflSky *= mix(1.0, 0.28, uDim);
    vec3 col = mix(baseWater, reflSky, clamp(fresnel * 0.72, 0.0, 0.85));

    // Crisp sun specular sparkle path across ripples
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 140.0);
    float specBroad = pow(max(dot(N, H), 0.0), 26.0);
    col += uSunColor * (spec * 1.15 + specBroad * 0.16) * (1.0 - uDim * 0.88);

    // Subtle sunlit ripple crest highlight
    col += vec3(0.04, 0.06, 0.06) * smoothstep(0.62, 0.88, h0) * (1.0 - uDim * 0.75);

    // Soft translucent shoreline edge fade so planes blend invisibly into terrain
    float alpha = uOpacity;
    if (uEdgeFade > 0.001) {
      float distEdge;
      if (uCircular > 0.5) {
        distEdge = 0.5 - length(vUv - vec2(0.5));
      } else {
        distEdge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      }
      alpha *= smoothstep(0.0, uEdgeFade, distEdge);
    }

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function makeWaterMaterial(opts: WaterOptions): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.55, 0.65).normalize() },
      uSunColor: { value: new THREE.Color('#fff0d8') },
      uSkyColor: { value: new THREE.Color('#8cb7d9') },
      uShallow: { value: new THREE.Color(opts.shallow) },
      uDeep: { value: new THREE.Color(opts.deep) },
      uOpacity: { value: opts.opacity ?? 0.84 },
      uWaveScale: { value: opts.waveScale ?? 0.095 },
      uSpeed: { value: opts.speed ?? 0.85 },
      uEdgeFade: { value: opts.edgeFade ?? 0.14 },
      uCircular: { value: opts.circular ? 1 : 0 },
      uDim: { value: 0 },
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
  })
  waterMaterials.push(mat)
  return mat
}

export function updateWaterShaders(state: SkyState) {
  for (const mat of waterMaterials) {
    mat.uniforms.uTime.value = state.time
    mat.uniforms.uSunDir.value.copy(state.sunDir)
    mat.uniforms.uSunColor.value.copy(state.sunColor)
    mat.uniforms.uSkyColor.value.copy(state.skyColor)
    mat.uniforms.uDim.value = state.dim
  }
}

/** Derives a crisp grayscale bump/relief texture directly from an existing procedural CanvasTexture. */
function makeBumpFromCanvas(src: THREE.CanvasTexture): THREE.CanvasTexture | null {
  const img = src.image as HTMLCanvasElement | undefined
  if (!img || !('getContext' in img) || img.width <= 0 || img.height <= 0) return null
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, c.width, c.height)
  const px = data.data
  for (let i = 0; i < px.length; i += 4) {
    // Perceived luminance -> tactile bump height (deep mortar/grooves drop dark)
    const lum = Math.round(px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114)
    px[i] = px[i + 1] = px[i + 2] = lum
    px[i + 3] = 255
  }
  ctx.putImageData(data, 0, 0)
  const bump = new THREE.CanvasTexture(c)
  bump.wrapS = src.wrapS
  bump.wrapT = src.wrapT
  bump.repeat.copy(src.repeat)
  bump.anisotropy = 4
  return bump
}

/** Post-process pass: adds derived PBR bump relief & tuned roughness to every procedural textured landmark surface. */
export function applyPbrDepth(root: THREE.Object3D) {
  const cache = new Map<THREE.Texture, THREE.CanvasTexture>()
  const seen = new Set<THREE.Material>()

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue
      seen.add(m)
      if (!m.map || m.transparent || m.bumpMap || m.normalMap) continue
      if (!(m.map instanceof THREE.CanvasTexture)) continue

      let bump = cache.get(m.map)
      if (!bump) {
        bump = makeBumpFromCanvas(m.map) ?? undefined
        if (bump) cache.set(m.map, bump)
      }
      if (!bump) continue

      m.bumpMap = bump
      // Smooth glazed tile/glass stays subtle; rough brick, sandstone, asphalt & concrete get stronger relief
      m.bumpScale = m.roughness < 0.45 ? 0.08 : m.roughness < 0.72 ? 0.16 : 0.28
      m.needsUpdate = true
    }
  })
}

/** Generates a crisp alpha-cutout Pakistani neem / babul leafy branch cluster texture. */
function makeLeafCardTexture(): THREE.CanvasTexture {
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, s, s)

  const tones = ['#2c5522', '#396928', '#467a30', '#548436', '#335c24', '#608c3b']
  // Central dark twigs
  ctx.strokeStyle = '#3b2d1f'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(s * 0.5, s * 0.92)
  ctx.lineTo(s * 0.5, s * 0.24)
  ctx.moveTo(s * 0.5, s * 0.65); ctx.lineTo(s * 0.24, s * 0.42)
  ctx.moveTo(s * 0.5, s * 0.6); ctx.lineTo(s * 0.78, s * 0.4)
  ctx.stroke()

  // Dense overlapping elliptical leaf clusters forming a natural airy crown silhouette
  let seed = 9187
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  for (let i = 0; i < 165; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.pow(rand(), 0.62) * (s * 0.41)
    const x = s * 0.5 + Math.cos(a) * r
    const y = s * 0.48 + Math.sin(a) * r * 0.92
    const lw = 11 + rand() * 11
    const lh = 5 + rand() * 6
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a + (rand() - 0.5) * 1.4)
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)]
    ctx.beginPath()
    ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Replaces low-poly sphere/dodecahedron green tree crown puffs with crossed alpha-cutout neem/babul foliage cards. */
export function upgradeFoliageCards(root: THREE.Object3D) {
  const cardTex = makeLeafCardTexture()
  const cardMat = new THREE.MeshStandardMaterial({
    map: cardTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.88,
  })
  const cardGeo = new THREE.PlaneGeometry(1, 1)
  const targets: THREE.Mesh[] = []

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return
    const g = obj.geometry
    if (!(g instanceof THREE.SphereGeometry || g instanceof THREE.DodecahedronGeometry)) return
    const mat = obj.material
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.map) return
    // Identify organic green foliage only (never touch domes, arches, or painted props!)
    const col = mat.color
    if (!(col.g > col.r + 0.08 && col.g > col.b + 0.08 && col.g > 0.14 && col.g < 0.55)) return
    g.computeBoundingSphere()
    const radius = g.boundingSphere?.radius ?? 0
    if (radius < 0.45 || radius > 3.8) return
    targets.push(obj)
  })

  for (const mesh of targets) {
    const g = mesh.geometry as THREE.BufferGeometry
    const r = (g.boundingSphere?.radius ?? 1.5) * 2.15
    const sx = Math.max(mesh.scale.x, 0.5)
    const sy = Math.max(mesh.scale.y, 0.5)
    const sz = Math.max(mesh.scale.z, 0.5)
    const parent = mesh.parent
    if (!parent) continue

    // Create 3 intersecting angled leafy planes giving natural volume from every angle
    const cluster = new THREE.Group()
    cluster.position.copy(mesh.position)
    for (let i = 0; i < 3; i++) {
      const card = new THREE.Mesh(cardGeo, cardMat)
      card.scale.set(r * sx, r * sy * 0.96, 1)
      card.rotation.y = (i * Math.PI) / 3 + (mesh.position.x * 0.17)
      card.rotation.x = (i - 1) * 0.22
      card.castShadow = true
      card.receiveShadow = true
      cluster.add(card)
    }
    // Slight horizontal cap card so aerial drone views look lush instead of X-shaped!
    const topCard = new THREE.Mesh(cardGeo, cardMat)
    topCard.scale.set(r * sx * 0.92, r * sz * 0.92, 1)
    topCard.rotation.x = -Math.PI / 2
    topCard.rotation.z = mesh.position.z * 0.23
    topCard.position.y = r * sy * 0.12
    cluster.add(topCard)

    parent.add(cluster)
    mesh.visible = false
  }
}

export interface NightLightRig {
  update: (dim: number) => void
}

/**
 * Adds warm dynamic dusk/night illumination across hero Thatta landmarks:
 *  - Glowing architectural uplights at Shah Jahan Mosque, Qadam Gah, Makli, Sports Complex, LUMHS, Museum, Library, Resorts & Bridge
 *  - Automatic warm emissive glow inside dark glass windows at dusk/night (`T` key)
 */
export function createNightLighting(root: THREE.Object3D): NightLightRig {
  const lamps: { light: THREE.PointLight; max: number }[] = []
  const glassMats: THREE.MeshStandardMaterial[] = []
  const bulbMats: THREE.MeshBasicMaterial[] = []
  const seenMats = new Set<THREE.Material>()

  const warmAdd = (parent: THREE.Object3D, x: number, y: number, z: number, color: string, max: number, dist: number) => {
    const l = new THREE.PointLight(color, 0, dist, 1.45)
    l.position.set(x, y, z)
    parent.add(l)
    lamps.push({ light: l, max })
  }

  // Locate hero landmark groups by name & attach budgeted warm uplights
  root.traverse((obj) => {
    if (obj instanceof THREE.Group) {
      switch (obj.name) {
        case 'Shah Jahan Mosque':
          warmAdd(obj, -22, 14, 0, '#ffbe6b', 95, 78)   // West pishtaq
          warmAdd(obj, 18, 12, 0, '#ffd490', 70, 68)    // Courtyard & East domes
          warmAdd(obj, 98, 10, 0, '#a8e2ff', 52, 56)    // Chaharbagh pools glow
          break
        case 'Qadam Gah Mola Ali':
          warmAdd(obj, 0, 14, 4, '#ffd275', 68, 46)     // Golden dome & blue tiles
          warmAdd(obj, 0, 5, 16, '#ffb862', 36, 28)     // Entry red doors & plaques
          break
        case 'Mirza Isa Khan Tarkhan':
          warmAdd(obj, 0, 16, 10, '#ffb464', 82, 72)    // Pillared gallery warm wash
          break
        case 'Diwan Shurfa Khan':
          warmAdd(obj, 0, 12, 8, '#ffae60', 56, 48)
          break
        case 'Sports Complex Thatta':
          warmAdd(obj, 0, 12, 6, '#ffe2a8', 85, 72)     // Front hall & signage
          warmAdd(obj, 0, 10, 18, '#ffd485', 45, 42)    // Flag roundabout
          break
        case 'Cultural Complex & City Museum Thatta':
          warmAdd(obj, 54, 10, -40, '#ffd088', 58, 52)  // City Museum & statue
          warmAdd(obj, 56, 10, -142, '#cfe5ff', 48, 48) // Public Library
          warmAdd(obj, -59, 14, -108, '#ffe0a4', 72, 68)// Cultural Complex
          break
        case 'LUMHS Medical University Thatta':
          warmAdd(obj, 0, 18, -28, '#ffd68c', 120, 96)  // Central portico & main dome
          warmAdd(obj, 0, 11, 78, '#ffe2a8', 68, 56)    // Grand twin-tower gate
          break
        case 'University of Sindh & Degree College Thatta':
          warmAdd(obj, -22, 8, -50, '#ffd68c', 55, 46)  // Sindh University blue portal
          warmAdd(obj, 14, 7, -64, '#ffe2aa', 42, 40)   // Degree College gate
          break
        case 'Doolah Darya Khan Bridge':
          for (const pz of [-540, -270, 0, 270, 540]) {
            warmAdd(obj, 0, 27.5, pz, '#ffd070', 110, 140)
          }
          break
        case 'Keenjhar Lake Resort & Beach':
          warmAdd(obj, 34, 9, 12, '#ffd88e', 75, 78)    // STDC cottages & pool
          warmAdd(obj, 8, 7, -96, '#ffcf7d', 52, 65)    // Picnic beach canopies
          break
        case 'Haleji Lake & Wildlife Sanctuary':
          warmAdd(obj, 0, 14, 16, '#ffd894', 72, 74)    // STDC villas
          warmAdd(obj, -62, 10, -9, '#ffe2a8', 52, 54)  // Glass stilt restaurant
          break
      }
    }

    if (!(obj instanceof THREE.Mesh)) return
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const m of mats) {
      if (seenMats.has(m)) continue
      seenMats.add(m)
      // Detect reflective dark-blue/slate building window glass -> glow warm amber at dusk/night!
      if (m instanceof THREE.MeshStandardMaterial && m.metalness >= 0.4 && m.roughness <= 0.35 && !m.transparent) {
        const c = m.color
        if (c.b > c.r && c.g < 0.48 && c.b < 0.78) {
          m.emissive.set('#ffbe64')
          m.emissiveIntensity = 0
          glassMats.push(m)
        }
      }
      // Bridge streetlight lamp bulbs
      if (m instanceof THREE.MeshBasicMaterial && m.color.getHexString() === 'fff3cf') {
        bulbMats.push(m)
      }
    }
  })

  const dayBulb = new THREE.Color('#d8d4c8')
  const nightBulb = new THREE.Color('#ffe89e')

  return {
    update(dim: number) {
      // Smooth ramp starting at golden dusk (dim > 0.18 -> full glow at dim >= 0.75)
      const k = THREE.MathUtils.smoothstep(dim, 0.18, 0.78)
      for (const l of lamps) l.light.intensity = l.max * k
      for (const gm of glassMats) gm.emissiveIntensity = k * 0.72
      for (const bm of bulbMats) bm.color.copy(dayBulb).lerp(nightBulb, Math.max(0.2, k))
    },
  }
}
