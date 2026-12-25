 /**
 * Real-world placed 3D landmarks for Thatta, Sindh mounted directly inside
 * the Open Islamabad engine at their exact OSM coordinates.
 *
 * Shah Jahan Mosque is rebuilt directly from real ground & aerial reference photos:
 * - Pale dusty pink-red thin Sindhi brickwork with white horizontal stripes
 * - East Entrance wing with TWO tandem large white domes + tall finials & flanking open mini-courtyards
 * - T-shaped bright sky-blue tiled fountain garden with dark-navy diamond tile medallions & fountain jets
 * - Lush flanking lawns, brick walkways, trimmed green hedges & date palms
 * - Open warm brick-paved main courtyard with pointed-arch arcades & raised mid-wing North/South domes
 * - Towering West pishtaq framed in golden-ochre + turquoise/cobalt kashi tilework & red/blue striped interior vault
 * - Dense weathered ivory saucer domes (93-dome rhythm) across the flat parapet-edged roof
 */
import * as THREE from 'three'
import type { World } from './world.ts'
import { applyPbrDepth, createNightLighting, makeWaterMaterial, updateWaterShaders, upgradeFoliageCards, type SkyState } from './thatta-visuals.ts'

function canvasTex(draw: (ctx: CanvasRenderingContext2D, s: number) => void, s = 256, rx = 1, ry = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = s
  draw(c.getContext('2d')!, s)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function insidePoly(x: number, z: number, poly: [number, number][]): boolean {
  let odd = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i]
    const [bx, bz] = poly[j]
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd
  }
  return odd
}

function addBulbousDome(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  r: number,
  mat: THREE.Material,
  drumMat?: THREE.Material,
  finialMat?: THREE.Material,
  finialHeight = 0
) {
  if (drumMat) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 1.0, r * 0.42, 24), drumMat)
    drum.position.set(x, y + r * 0.21, z)
    drum.castShadow = drum.receiveShadow = true
    parent.add(drum)
    y += r * 0.39
  }
  // Slightly pointed bulbous Mughal profile
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    const ang = t * Math.PI * 0.5
    const bulge = 1 + 0.08 * Math.sin(t * Math.PI)
    const rx = Math.max(0.01, Math.cos(ang) * r * bulge)
    const ry = Math.sin(ang) * r * 0.92 + (t > 0.72 ? (t - 0.72) * r * 0.42 : 0)
    pts.push(new THREE.Vector2(rx, ry))
  }
  const dome = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mat)
  dome.position.set(x, y, z)
  dome.castShadow = dome.receiveShadow = true
  parent.add(dome)

  if (finialMat && finialHeight > 0) {
    const topY = y + pts[pts.length - 1].y
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, finialHeight, 8), finialMat)
    pole.position.set(x, topY + finialHeight / 2, z)
    parent.add(pole)
    for (let b = 0; b < 3; b++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32 - b * 0.07, 10, 8), finialMat)
      orb.position.set(x, topY + finialHeight * (0.28 + b * 0.22), z)
      parent.add(orb)
    }
  }
}

/** Realistic curving date palm with radiating fronds (matches Photos 2, 3, 4, 5) */
function addDatePalm(parent: THREE.Group, x: number, y: number, z: number, height: number, seed: number) {
  const palm = new THREE.Group()
  palm.position.set(x, y, z)
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b533b', roughness: 0.94 })
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3b6428', roughness: 0.82, side: THREE.DoubleSide })

  const leanX = Math.sin(seed * 2.1) * 0.9
  const leanZ = Math.cos(seed * 1.7) * 0.9
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.4, height * 0.45, leanZ * 0.4),
    new THREE.Vector3(leanX, height, leanZ),
  ])
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.28, 7, false), trunkMat)
  trunk.castShadow = true
  palm.add(trunk)

  const top = new THREE.Vector3(leanX, height, leanZ)
  const fronds = 12
  for (let i = 0; i < fronds; i++) {
    const yaw = (i / fronds) * Math.PI * 2 + seed * 0.5
    const droop = i % 2 === 0 ? 0.25 : -0.18
    const frondGeo = new THREE.PlaneGeometry(0.85, 4.4, 1, 5)
    const pos = frondGeo.attributes.position as THREE.BufferAttribute
    for (let v = 0; v < pos.count; v++) {
      const py = pos.getY(v) + 2.2 // 0 at base -> 4.4 at tip
      const t = py / 4.4
      pos.setY(v, py * 0.92)
      pos.setZ(v, -t * t * (1.8 + droop))
      pos.setX(v, pos.getX(v) * (1 - t * 0.82))
    }
    frondGeo.computeVertexNormals()
    const frond = new THREE.Mesh(frondGeo, leafMat)
    frond.position.copy(top)
    frond.rotation.order = 'YXZ'
    frond.rotation.y = yaw
    frond.rotation.x = Math.PI * 0.46 - droop * 0.35
    frond.castShadow = true
    palm.add(frond)
  }
  parent.add(palm)
}

function buildAccurateShahJahanMosque(): THREE.Group {
  const mosque = new THREE.Group()
  mosque.name = 'Shah Jahan Mosque'

  // --- Photo-matched procedural textures ---
  // Thin dusty pink-red Sindhi brick with crisp white horizontal mortar stripes (Photos 2, 4, 5)
  const sindhiBrickTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#d6c8bc'
    ctx.fillRect(0, 0, s, s)
    for (let r = 0; r < 32; r++) {
      const y = r * 8
      const off = (r % 2) * 16
      for (let c = -1; c < 9; c++) {
        const d = ((r * 19 + c * 13) & 15) - 8
        ctx.fillStyle = `rgb(${164 + d}, ${106 + Math.round(d * 0.7)}, ${94 + Math.round(d * 0.6)})`
        ctx.fillRect(c * 32 + off + 1, y + 1, 30, 5.5)
      }
    }
  }, 256, 3, 2)

  // Deep turquoise & cobalt geometric kashi tilework (Photos 1, 2, 4, 5)
  const kashiTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#145f8c'
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = '#ece6d8'
    ctx.lineWidth = 2.5
    for (let y = 0; y < s; y += 32) {
      for (let x = 0; x < s; x += 32) {
        const cx = x + 16, cy = y + 16
        ctx.fillStyle = '#228eb2'
        ctx.beginPath()
        ctx.moveTo(cx, y + 2); ctx.lineTo(x + 30, cy); ctx.lineTo(cx, y + 30); ctx.lineTo(x + 2, cy)
        ctx.closePath(); ctx.fill(); ctx.stroke()
        ctx.fillStyle = '#f2ede0'
        ctx.beginPath(); ctx.arc(cx, cy, 4.2, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#0f396b'
        ctx.beginPath(); ctx.arc(cx, cy, 2.0, 0, Math.PI * 2); ctx.fill()
      }
    }
  }, 256, 2, 2)

  // Golden-ochre + cobalt border frame for the towering West pishtaq (Photos 4 & 5!)
  const westFrameTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#d49a45'
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = '#176696'
    ctx.fillRect(22, 22, s - 44, s - 44)
    ctx.strokeStyle = '#f2e8d4'
    ctx.lineWidth = 6
    ctx.strokeRect(18, 18, s - 36, s - 36)
    for (let i = 0; i < s; i += 24) {
      ctx.fillStyle = '#104970'
      ctx.fillRect(i, 4, 12, 12)
      ctx.fillRect(i, s - 16, 12, 12)
      ctx.fillRect(4, i, 12, 12)
      ctx.fillRect(s - 16, i, 12, 12)
    }
  }, 256, 1, 1)

  // Interior red-brick & blue-tile striped vault (Photo 1!)
  const interiorStripeTex = canvasTex((ctx, s) => {
    for (let r = 0; r < 16; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#a84732' : '#1b7da3'
      ctx.fillRect(0, r * 16, s, 14)
      ctx.fillStyle = '#efe6d6'
      ctx.fillRect(0, r * 16 + 14, s, 2)
    }
  }, 256, 2, 2)

  // Bright sky-blue tiled reflecting pool with dark-navy diamond medallions (Photos 2, 3, 4, 5!)
  const poolTileTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#38a3dc'
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'
    ctx.lineWidth = 1
    for (let i = 0; i < s; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke()
    }
  }, 256, 4, 8)

  // Warm buff-terracotta courtyard brick paving (Photos 4 & 5!)
  const courtBrickTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#c89b72'
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = 'rgba(130, 88, 56, 0.25)'
    ctx.lineWidth = 2
    for (let y = 0; y < s; y += 32) {
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = (x / 32 + y / 32) % 2 === 0 ? '#d2a47b' : '#c7976d'
        ctx.fillRect(x, y, 32, 32)
        ctx.strokeRect(x, y, 32, 32)
      }
    }
  }, 256, 12, 8)

  // Weathered creamy-ivory dome plaster (slightly mottled, like Photos 2, 4, 5!)
  const domePlasterTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#e7dfd1'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 400; i++) {
      const x = (i * 53) % s, y = (i * 97) % s
      ctx.fillStyle = i % 3 === 0 ? 'rgba(95,88,78,0.09)' : 'rgba(255,252,245,0.1)'
      ctx.beginPath(); ctx.arc(x, y, 6 + (i % 10), 0, Math.PI * 2); ctx.fill()
    }
  }, 256, 2, 2)

  // Materials
  const brickMat = new THREE.MeshStandardMaterial({ map: sindhiBrickTex, roughness: 0.86 })
  const kashiMat = new THREE.MeshStandardMaterial({ map: kashiTex, roughness: 0.28, metalness: 0.12 })
  const westFrameMat = new THREE.MeshStandardMaterial({ map: westFrameTex, roughness: 0.34, metalness: 0.08 })
  const stripeMat = new THREE.MeshStandardMaterial({ map: interiorStripeTex, roughness: 0.45 })
  const courtMat = new THREE.MeshStandardMaterial({ map: courtBrickTex, roughness: 0.9 })
  const roofMat = new THREE.MeshStandardMaterial({ color: '#ddd2c1', roughness: 0.88 })
  const domeMat = new THREE.MeshStandardMaterial({ map: domePlasterTex, roughness: 0.62 })
  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#ede6d8', roughness: 0.56 })
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d8b464', roughness: 0.32, metalness: 0.78 })
  const woodDoorMat = new THREE.MeshStandardMaterial({ color: '#4d2e1b', roughness: 0.82 })
  const darkVault = new THREE.MeshStandardMaterial({ color: '#1b1615', roughness: 1 })
  const navyTile = new THREE.MeshStandardMaterial({ color: '#1d2d5c', roughness: 0.25 })
  const lawnMat = new THREE.MeshStandardMaterial({ color: '#4c7330', roughness: 0.96 })
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#375c24', roughness: 0.92 })

  // Orientation: +X is EAST (main front garden + fountain pool + East Entrance), -X is WEST (prayer hall pishtaq)!
  // Exact courtyard footprint (~93 m E-W x 58 m N-S)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(96, 1.2, 60), courtMat)
  plinth.position.y = 0.6
  plinth.receiveShadow = true
  mosque.add(plinth)

  // --- EXACT SATELLITE-MATCHED CHAHARBAGH GARDEN (4 SEPARATE T-SHAPED SKY-BLUE POOLS!) ---
  const gardenCenterX = 96
  const gardenLen = 96
  const gardenWid = 100
  const pinkPathMat = new THREE.MeshStandardMaterial({ color: '#c89288', roughness: 0.9 })
  const creamPlazaMat = new THREE.MeshStandardMaterial({ color: '#e6decc', roughness: 0.9 })
  const gardenLawn = new THREE.Mesh(new THREE.BoxGeometry(gardenLen, 0.2, gardenWid), lawnMat)
  gardenLawn.position.set(gardenCenterX, 0.1, 0)
  gardenLawn.receiveShadow = true
  mosque.add(gardenLawn)

  // Warm sandstone forecourt terrace right outside the East Entrance facade
  const forecourt = new THREE.Mesh(new THREE.BoxGeometry(14, 0.3, 56), courtMat)
  forecourt.position.set(53, 0.15, 0)
  forecourt.receiveShadow = true
  mosque.add(forecourt)

  // Dusty pink-terracotta brick cross walkways dividing the 4 square green lawns (exact satellite look!)
  const ewPath = new THREE.Mesh(new THREE.BoxGeometry(gardenLen, 0.26, 15.5), pinkPathMat)
  ewPath.position.set(gardenCenterX, 0.13, 0); ewPath.receiveShadow = true; mosque.add(ewPath)
  const nsPath = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.26, gardenWid), pinkPathMat)
  nsPath.position.set(gardenCenterX, 0.13, 0); nsPath.receiveShadow = true; mosque.add(nsPath)

  // Central pale-cream square intersection plaza
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.32, 17.5), creamPlazaMat)
  plaza.position.set(gardenCenterX, 0.16, 0); plaza.receiveShadow = true; mosque.add(plaza)

  const poolMat = new THREE.MeshStandardMaterial({ map: poolTileTex, roughness: 0.14, metalness: 0.15 })
  const copingMat = new THREE.MeshStandardMaterial({ color: '#a85d4b', roughness: 0.86 })
  const jetMat = new THREE.MeshStandardMaterial({ color: '#5c5850', roughness: 0.5, metalness: 0.6 })

  // Helper: one separate T-shaped sky-blue tiled pool extending along local +X from the central plaza outward
  const addTPool = (angleY: number, stemLen: number, capW: number, capDepth: number) => {
    const pg = new THREE.Group()
    pg.position.set(gardenCenterX, 0, 0)
    pg.rotation.y = angleY
    const stemStart = 12.5
    const sCop = new THREE.Mesh(new THREE.BoxGeometry(stemLen, 0.68, 5.2), copingMat)
    sCop.position.set(stemStart + stemLen / 2, 0.36, 0); pg.add(sCop)
    const sWat = new THREE.Mesh(new THREE.PlaneGeometry(stemLen - 0.8, 4.0), poolMat)
    sWat.rotation.x = -Math.PI / 2; sWat.position.set(stemStart + stemLen / 2, 0.72, 0); pg.add(sWat)
    const capX = stemStart + stemLen + capDepth / 2 - 0.3
    const cCop = new THREE.Mesh(new THREE.BoxGeometry(capDepth, 0.68, capW), copingMat)
    cCop.position.set(capX, 0.36, 0); pg.add(cCop)
    const cWat = new THREE.Mesh(new THREE.PlaneGeometry(capDepth - 0.9, capW - 1.0), poolMat)
    cWat.rotation.x = -Math.PI / 2; cWat.position.set(capX, 0.72, 0); pg.add(cWat)
    const nDots = Math.max(3, Math.floor(stemLen / 5.5))
    for (let i = 0; i < nDots; i++) {
      const mx = stemStart + 3.0 + i * ((stemLen - 6.0) / Math.max(1, nDots - 1))
      const med = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 1.3), navyTile)
      med.rotation.y = Math.PI / 4; med.position.set(mx, 0.74, 0); pg.add(med)
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 6), jetMat)
      pipe.position.set(mx, 1.25, 0); pg.add(pipe)
    }
    for (const dz of [-capW * 0.28, 0, capW * 0.28]) {
      const med = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 1.3), navyTile)
      med.rotation.y = Math.PI / 4; med.position.set(capX, 0.74, dz); pg.add(med)
    }
    mosque.add(pg)
  }

  // Exact 4 separate T-shaped blue pools matching the satellite map!
  addTPool(0, 22, 13.5, 5.4)            // East arm -> Entry Gate
  addTPool(Math.PI, 24, 14.5, 5.8)      // West arm -> Mosque East Entrance
  addTPool(Math.PI / 2, 24, 12.5, 5.2)  // North arm
  addTPool(-Math.PI / 2, 24, 12.5, 5.2) // South arm

  // Rounded dark-green trimmed bushes bordering all 4 square lawns + date palm rows!
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const bx = gardenCenterX + sx * (12 + i * 8.5)
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(1.6 + (i % 2) * 0.3, 10, 8), hedgeMat)
        b1.position.set(bx, 1.35, sz * 11.2); b1.castShadow = true; mosque.add(b1)
        const bz = sz * (12 + i * 8.5)
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(1.6 + (i % 2) * 0.3, 10, 8), hedgeMat)
        b2.position.set(gardenCenterX + sx * 11.2, 1.35, bz); b2.castShadow = true; mosque.add(b2)
      }
      for (let p = 0; p < 4; p++) {
        addDatePalm(mosque, gardenCenterX + sx * (14 + p * 7.8), 0.2, sz * 14.5, 10.5 + (p % 3) * 1.4, p + sx * 3 + sz * 7)
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    addDatePalm(mosque, -18 + i * 13, 0.2, 36.5, 12 + (i % 2) * 1.8, 30 + i)
  }

  // Outer East TRIPLE-ARCHED open walk-through Mughal entrance gate (matched to entry gate photo!)
  const makeArchedWall = (totalW: number, totalH: number, archW: number, archH: number, depth: number, mat: THREE.Material) => {
    const s = new THREE.Shape()
    s.moveTo(-totalW / 2, 0)
    s.lineTo(totalW / 2, 0)
    s.lineTo(totalW / 2, totalH)
    s.lineTo(-totalW / 2, totalH)
    s.closePath()
    // True open pointed Mughal arch hole so players see & walk straight through!
    const hole = new THREE.Path()
    const springY = archH * 0.62
    hole.moveTo(-archW / 2, 0)
    hole.lineTo(-archW / 2, springY)
    hole.quadraticCurveTo(-archW * 0.42, archH * 0.88, 0, archH)
    hole.quadraticCurveTo(archW * 0.42, archH * 0.88, archW / 2, springY)
    hole.lineTo(archW / 2, 0)
    hole.closePath()
    s.holes.push(hole)
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 12 })
    geo.translate(0, 0, -depth / 2)
    geo.rotateY(Math.PI / 2) // Face East-West along X axis
    const mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }

  // Ornate wrought-iron gate panel (transparent PNG canvas texture)
  const gateBarsTex = canvasTex((ctx, s) => {
    ctx.clearRect(0, 0, s, s)
    ctx.strokeStyle = '#5c666e'
    ctx.lineWidth = 4
    // Horizontal rails
    for (const y of [20, 76, 178, 238]) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke()
    }
    // Vertical spears
    for (let x = 8; x < s; x += 16) {
      ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, s); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x - 4, 16); ctx.lineTo(x + 4, 16); ctx.closePath(); ctx.fillStyle = '#5c666e'; ctx.fill()
    }
    // Scrollwork top crest
    for (let x = 24; x < s - 16; x += 32) {
      ctx.beginPath(); ctx.arc(x, 36, 12, Math.PI, 0); ctx.stroke()
    }
  }, 256, 1, 1)
  const ironGateMat = new THREE.MeshStandardMaterial({
    map: gateBarsTex,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.65,
  })
  const tealTrimMat = new THREE.MeshStandardMaterial({ color: '#1b8ea8', roughness: 0.35 })

  const gateX = 144
  const entryGate = new THREE.Group()
  entryGate.position.set(gateX, 0, 0)

  // Sandstone paved entry apron connecting gate to outer street
  const apron = new THREE.Mesh(new THREE.BoxGeometry(22, 0.28, 36), courtMat)
  apron.position.set(8, 0.14, 0); apron.receiveShadow = true; entryGate.add(apron)

  // Central tall brick gate block with OPEN pointed arch (9.6 m tall x 9.8 m wide, arch 6.4 m x 6.5 m)
  entryGate.add(makeArchedWall(9.8, 9.6, 6.4, 6.5, 2.6, brickMat))
  // Upper blue kashi frieze panel + cornice turquoise stripe (both sides!)
  for (const fx of [-1.34, 1.34]) {
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 7.6), kashiMat)
    topBand.position.set(fx, 7.85, 0); entryGate.add(topBand)
    const archTrim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 7.8), kashiMat)
    archTrim.position.set(fx, 6.72, 0); entryGate.add(archTrim)
    const tealLine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 9.8), tealTrimMat)
    tealLine.position.set(fx, 9.15, 0); entryGate.add(tealLine)
  }
  // Openable central iron gates (swung slightly inward so players walk straight through!)
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 4.4), ironGateMat)
    door.position.set(-0.9, 2.2, s * 2.55)
    door.rotation.y = Math.PI / 2 + s * 0.42
    entryGate.add(door)
  }

  // Flanking side wings (each with its own open pointed arch + kashi frieze + iron gate!)
  for (const s of [-1, 1]) {
    const wing = makeArchedWall(7.4, 7.6, 4.2, 5.1, 2.1, brickMat)
    wing.position.set(0, 0, s * 8.6)
    entryGate.add(wing)
    for (const fx of [-1.1, 1.1]) {
      const wBand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 5.4), kashiMat)
      wBand.position.set(fx, 6.2, s * 8.6); entryGate.add(wBand)
      const wTeal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 7.4), tealTrimMat)
      wTeal.position.set(fx, 7.25, s * 8.6); entryGate.add(wTeal)
    }
    const sideGate = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 3.6), ironGateMat)
    sideGate.position.set(0, 1.8, s * 8.6)
    sideGate.rotation.y = Math.PI / 2
    entryGate.add(sideGate)
  }

  mosque.add(entryGate)

  // --- EAST ENTRANCE WING (Photos 2, 4, 5: TWO TANDEM BIG WHITE DOMES + FLANKING OPEN MINI-COURTYARDS!) ---
  // Outer East wall (with central grand portal + 2 side portal arches + 2 arched turquoise windows)
  const eastFront = new THREE.Mesh(new THREE.BoxGeometry(5.5, 7.6, 58), brickMat)
  eastFront.position.set(44.5, 5.0, 0)
  eastFront.castShadow = eastFront.receiveShadow = true
  mosque.add(eastFront)

  // Raised central East entrance portal block (Photo 2!)
  const eastPortal = new THREE.Mesh(new THREE.BoxGeometry(10.5, 11.4, 15.5), brickMat)
  eastPortal.position.set(42.5, 6.9, 0)
  eastPortal.castShadow = true
  mosque.add(eastPortal)
  const eastKashiPanel = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9.8, 12.6), kashiMat)
  eastKashiPanel.position.set(47.82, 6.7, 0)
  mosque.add(eastKashiPanel)
  const eastArchVoid = new THREE.Mesh(new THREE.BoxGeometry(1.6, 7.2, 7.2), darkVault)
  eastArchVoid.position.set(47.4, 5.0, 0)
  mosque.add(eastArchVoid)
  const eastWoodDoor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.6, 4.2), woodDoorMat)
  eastWoodDoor.position.set(47.2, 3.6, 0)
  mosque.add(eastWoodDoor)

  // Side portal arches & far turquoise-grilled windows on East facade (Photos 4 & 5!)
  for (const s of [-1, 1]) {
    const sideK = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.0, 7.2), kashiMat)
    sideK.position.set(47.35, 4.6, s * 13.8)
    mosque.add(sideK)
    const sideV = new THREE.Mesh(new THREE.BoxGeometry(1.0, 4.6, 4.2), darkVault)
    sideV.position.set(47.1, 3.7, s * 13.8)
    mosque.add(sideV)
    const winK = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.8, 2.8), kashiMat)
    winK.position.set(47.35, 3.6, s * 23.0)
    mosque.add(winK)
  }

  // East Wing INNER chamber (separating the two flanking open-air mini-courtyards!)
  const eastCore = new THREE.Mesh(new THREE.BoxGeometry(24, 7.8, 16), brickMat)
  eastCore.position.set(31, 5.1, 0)
  eastCore.castShadow = eastCore.receiveShadow = true
  mosque.add(eastCore)

  // TWO ICONIC TANDEM LARGE WHITE DOMES ON EAST WING (Photos 4 & 5!)
  addBulbousDome(mosque, 37.2, 9.0, 0, 5.8, domeMat, whiteTrimMat, brassMat, 3.2)
  addBulbousDome(mosque, 25.0, 9.0, 0, 5.5, domeMat, whiteTrimMat, brassMat, 3.0)

  // Flanking open-air sunken mini-courtyards (with green sun-shades inside, Photo 5!)
  const shadeMat = new THREE.MeshStandardMaterial({ color: '#1b6d54', roughness: 0.9 })
  for (const s of [-1, 1]) {
    const miniFloor = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.3, 14.5), courtMat)
    miniFloor.position.set(33.5, 1.35, s * 17.5)
    mosque.add(miniFloor)
    const miniShade = new THREE.Mesh(new THREE.BoxGeometry(10, 0.18, 9), shadeMat)
    miniShade.position.set(33.5, 4.9, s * 17.5)
    mosque.add(miniShade)
    // Turquoise trim arches facing inward
    const miniTrim = new THREE.Mesh(new THREE.BoxGeometry(17.8, 1.1, 0.35), kashiMat)
    miniTrim.position.set(33.5, 7.6, s * 9.9)
    mosque.add(miniTrim)
    // Outer low corner wing wall
    const outerWing = new THREE.Mesh(new THREE.BoxGeometry(24, 7.6, 4.8), brickMat)
    outerWing.position.set(33.5, 5.0, s * 26.8)
    outerWing.castShadow = true
    mosque.add(outerWing)
    // Inner courtyard-facing arcade separating mini-court from main courtyard
    const innerSep = new THREE.Mesh(new THREE.BoxGeometry(6.5, 7.6, 58), brickMat)
    innerSep.position.set(20.5, 5.0, 0)
    innerSep.castShadow = true
    mosque.add(innerSep)
  }

  // --- NORTH & SOUTH LONG CLOISTER ARCADES (Photos 4 & 5!) ---
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(58, 7.4, 10.5), brickMat)
    wing.position.set(-7, 4.9, s * 23.8)
    wing.castShadow = wing.receiveShadow = true
    mosque.add(wing)

    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(58.4, 0.55, 10.9), roofMat)
    roofParapet.position.set(-7, 8.75, s * 23.8)
    mosque.add(roofParapet)

    const kashiStrip = new THREE.Mesh(new THREE.BoxGeometry(52, 0.95, 0.32), kashiMat)
    kashiStrip.position.set(-7, 7.9, s * 18.45)
    mosque.add(kashiStrip)

    // Arched bays facing the open main courtyard
    for (let i = -3; i <= 3; i++) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.0, 0.45), darkVault)
      arch.position.set(-7 + i * 7.4, 3.8, s * 18.52)
      mosque.add(arch)
      const interiorAccent = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.4, 0.28), stripeMat)
      interiorAccent.position.set(-7 + i * 7.4, 6.4, s * 18.46)
      mosque.add(interiorAccent)
    }

    // Mid-wing raised larger dome on North & South sides (Photos 4 & 5!)
    addBulbousDome(mosque, -7, 8.9, s * 23.8, 3.8, domeMat, whiteTrimMat, brassMat, 1.6)
  }

  // --- WEST PRAYER HALL & TOWERING GOLDEN/BLUE PISHTAQ (Photos 1, 4, 5!) ---
  const westHall = new THREE.Mesh(new THREE.BoxGeometry(15.5, 7.8, 58), brickMat)
  westHall.position.set(-39.5, 5.1, 0)
  westHall.castShadow = westHall.receiveShadow = true
  mosque.add(westHall)

  const westPishtaq = new THREE.Mesh(new THREE.BoxGeometry(12.5, 16.5, 15.8), westFrameMat)
  westPishtaq.position.set(-38.0, 9.4, 0)
  westPishtaq.castShadow = true
  mosque.add(westPishtaq)

  // Deep recessed pointed interior vault with striped red/blue brick lining (Photo 1!)
  const westVault = new THREE.Mesh(new THREE.BoxGeometry(1.8, 11.4, 9.4), darkVault)
  westVault.position.set(-31.7, 7.0, 0)
  mosque.add(westVault)
  const westVaultFrame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 12.2, 10.6), stripeMat)
  westVaultFrame.position.set(-31.55, 7.2, 0)
  mosque.add(westVaultFrame)

  // Large white dome crowning the West Prayer Hall behind the pishtaq (Photo 5!)
  addBulbousDome(mosque, -40.5, 16.2, 0, 6.2, domeMat, whiteTrimMat, brassMat, 2.8)

  // --- DENSE WEATHEREAD IVORY SAUCER DOMES (93-dome rhythm, Photos 4 & 5!) ---
  const saucerGeo = new THREE.SphereGeometry(2.15, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.5)
  saucerGeo.scale(1, 0.56, 1)
  const domePts: THREE.Vector3[] = []

  // North & South cloisters (2 rows x 10 each, leaving space around mid-wing large domes)
  for (const s of [-1, 1]) {
    for (const zo of [21.0, 26.5]) {
      for (let i = 0; i < 10; i++) {
        const dx = -30 + i * 5.1
        if (Math.abs(dx - (-7)) < 4.2) continue
        domePts.push(new THREE.Vector3(dx, 8.85, s * zo))
      }
    }
  }
  // East wing outer corner bays (framing mini-courtyards, Photos 4 & 5!)
  for (const s of [-1, 1]) {
    for (const dx of [22.0, 27.5, 39.5, 44.5]) {
      domePts.push(new THREE.Vector3(dx, 8.9, s * 26.5))
    }
    domePts.push(new THREE.Vector3(21.0, 8.9, s * 17.5))
    domePts.push(new THREE.Vector3(21.0, 8.9, s * 12.2))
  }
  // West prayer hall flanking roofs (2 rows x 5 on each side of pishtaq)
  for (const s of [-1, 1]) {
    for (const dx of [-43.8, -37.2]) {
      for (let j = 0; j < 4; j++) {
        domePts.push(new THREE.Vector3(dx, 9.0, s * (11.8 + j * 4.8)))
      }
    }
  }
  const domesInst = new THREE.InstancedMesh(saucerGeo, domeMat, domePts.length)
  domesInst.castShadow = domesInst.receiveShadow = true
  const dummy = new THREE.Object3D()
  domePts.forEach((p, idx) => {
    dummy.position.copy(p)
    dummy.updateMatrix()
    domesInst.setMatrixAt(idx, dummy.matrix)
  })
  mosque.add(domesInst)

  // Low outer brick garden boundary wall
  const wallH = 1.6
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(96, wallH, 0.7), brickMat)
    sw.position.set(96, wallH / 2, s * 50)
    mosque.add(sw)
  }

  return mosque
}

export function buildThattaLandmarks(
  world: World,
  mosqueGlb?: THREE.Group,
  makliGlbs?: Partial<Record<string, THREE.Group>>,
  lumhsGlb?: THREE.Group,
  hubGlb?: THREE.Group,
  sportsGlb?: THREE.Group,
  extraGlbs?: {
    qadamGah?: THREE.Group
    kalanKot?: THREE.Group
    bridge?: THREE.Group
    keenjhar?: THREE.Group
    noori?: THREE.Group
    uniCollege?: THREE.Group
  },
): { group: THREE.Group; models: THREE.Object3D[]; update: (t: number, sky?: SkyState) => void } {
  const prepGlb = (glb: THREE.Group): THREE.Group => {
    const wrap = new THREE.Group()
    glb.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh
        m.castShadow = true
        m.receiveShadow = true
        const mat = m.material as THREE.MeshStandardMaterial
        if (mat && mat.map) mat.map.anisotropy = 8
      }
    })
    wrap.add(glb)
    return wrap
  }
  const group = new THREE.Group()
  const models: THREE.Object3D[] = []
  const animHooks: ((t: number) => void)[] = []

  const sandstoneTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#cfb182'
    ctx.fillRect(0, 0, s, s)
    for (let y = 0; y < s; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(92,66,34,0.14)' : 'rgba(255,244,218,0.1)'
      ctx.fillRect(0, y, s, 30)
      ctx.fillStyle = 'rgba(72,50,24,0.24)'
      ctx.fillRect(0, y + 30, s, 2)
      for (let x = ((y / 32) % 2) * 32; x < s; x += 64) ctx.fillRect(x, y, 2, 32)
    }
  }, 256, 2, 2)

  const carvedTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#caa66f'
    ctx.fillRect(0, 0, s, s)
    for (let b = 0; b < 8; b++) {
      const y = b * 32
      ctx.fillStyle = b % 2 === 0 ? '#a9814c' : '#d8ba87'
      ctx.fillRect(0, y, s, 12)
      ctx.fillStyle = '#7e5c31'
      for (let x = 0; x < s; x += 16) {
        ctx.beginPath()
        ctx.arc(x + 8, y + 22, 4.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }, 256, 3, 2)

  const stoneMat = new THREE.MeshStandardMaterial({ map: sandstoneTex, roughness: 0.88 })
  const carvedMat = new THREE.MeshStandardMaterial({ map: carvedTex, roughness: 0.84 })
  const darkVoid = new THREE.MeshStandardMaterial({ color: '#1e1815', roughness: 1 })

  // 1. ACCURATE SHAH JAHAN MOSQUE at exact OSM coordinate & 17.3 deg angle!
  const mPos = world.info.landmarks['Shah Jahan Mosque']?.centre
  if (mPos) {
    const [mx, mz] = mPos
    let mosque: THREE.Group
    if (mosqueGlb) {
      mosque = new THREE.Group()
      mosque.name = 'Shah Jahan Mosque'
      mosqueGlb.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh
          m.castShadow = true
          m.receiveShadow = true
          const mat = m.material as THREE.MeshStandardMaterial
          if (mat && mat.map) {
            mat.map.anisotropy = 8
          }
          // Make lamp_glow bulbs softly emissive at night
          if (mat && mat.name === 'lamp_glow') {
            mat.emissive = new THREE.Color('#ffda8c')
            mat.emissiveIntensity = 1.6
          }
        }
      })
      mosque.add(mosqueGlb)

      // Overlay animated GLSL Fresnel water inside the 4 recessed T-shaped sky-blue pools!
      const sjmPoolWater = makeWaterMaterial({
        shallow: '#56c2f0',
        deep: '#2489c4',
        opacity: 0.74,
        waveScale: 0.22,
        speed: 0.65,
        edgeFade: 0.0,
      })
      const addPoolSurface = (angleY: number, stemLen: number, capW: number, capDepth: number) => {
        const pg = new THREE.Group()
        pg.position.set(96, 0, 0)
        pg.rotation.y = angleY
        const stemStart = 12.5
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(stemLen - 1.0, 4.15), sjmPoolWater)
        sw.rotation.x = -Math.PI / 2
        sw.position.set(stemStart + stemLen / 2, 0.62, 0)
        pg.add(sw)
        const cw = new THREE.Mesh(new THREE.PlaneGeometry(capDepth - 0.95, capW - 1.05), sjmPoolWater)
        cw.rotation.x = -Math.PI / 2
        cw.position.set(stemStart + stemLen + capDepth / 2 - 0.3, 0.62, 0)
        pg.add(cw)
        mosque.add(pg)
      }
      addPoolSurface(0, 22, 13.5, 5.4)            // East arm -> Entry Gate
      addPoolSurface(Math.PI, 24, 14.5, 5.8)      // West arm -> Mosque East Entrance
      addPoolSurface(Math.PI / 2, 24, 12.5, 5.2)  // North arm
      addPoolSurface(-Math.PI / 2, 24, 12.5, 5.2) // South arm

      // Lush curving Chaharbagh date palms framing the 4 lawns & walkways
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          for (let p = 0; p < 4; p++) {
            addDatePalm(mosque, 96 + sx * (14 + p * 7.8), 0.22, sz * 14.5, 10.5 + (p % 3) * 1.4, p + sx * 3 + sz * 7)
          }
        }
      }
      for (let i = 0; i < 5; i++) {
        addDatePalm(mosque, -18 + i * 13, 0.2, 36.5, 12 + (i % 2) * 1.8, 30 + i)
      }
    } else {
      mosque = buildAccurateShahJahanMosque()
    }
    mosque.position.set(mx, world.ground(mx, mz), mz)
    mosque.rotation.y = 0.302 // Exact OSM orientation matching satellite map!
    group.add(mosque)
    models.push(mosque)
  }

  // 2. PHOTO-MATCHED REAL MAKLI MONUMENTS (Photos 1–12!)
  const honeyStoneTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#d3a966'
    ctx.fillRect(0, 0, s, s)
    for (let y = 0; y < s; y += 24) {
      ctx.fillStyle = y % 48 === 0 ? 'rgba(95,62,24,0.12)' : 'rgba(255,244,216,0.1)'
      ctx.fillRect(0, y, s, 22)
      ctx.fillStyle = 'rgba(72,46,18,0.2)'
      ctx.fillRect(0, y + 22, s, 2)
      for (let x = ((y / 24) % 2) * 32; x < s; x += 64) ctx.fillRect(x, y, 2, 24)
    }
  }, 256, 2, 2)

  // Jam Nizamuddin rosette + horizontal calligraphic carved frieze (Photos 10 & 11!)
  const rosetteCarvedTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#d3a862'
    ctx.fillRect(0, 0, s, s)
    for (let b = 0; b < 8; b++) {
      const y = b * 32
      ctx.fillStyle = b % 2 === 0 ? '#b98842' : '#ddb574'
      ctx.fillRect(0, y, s, 12)
      ctx.strokeStyle = '#7e5624'
      ctx.lineWidth = 2
      for (let x = 0; x < s; x += 24) {
        if (b % 3 === 1) {
          ctx.beginPath(); ctx.arc(x + 12, y + 22, 6, 0, Math.PI * 2); ctx.stroke()
          ctx.beginPath(); ctx.arc(x + 12, y + 22, 2.5, 0, Math.PI * 2); ctx.fillStyle = '#8b6128'; ctx.fill()
        } else {
          ctx.fillStyle = '#8b6128'
          ctx.fillRect(x + 3, y + 18, 18, 3)
          ctx.fillRect(x + 7, y + 24, 10, 3)
        }
      }
    }
  }, 256, 2, 2)

  // Photo 2 octagonal brick + alternating glazed blue brick stripes
  const makliBlueBrickTex = canvasTex((ctx, s) => {
    for (let r = 0; r < 24; r++) {
      const y = r * (s / 24)
      ctx.fillStyle = r % 3 === 0 ? '#2f7299' : '#b2684b'
      ctx.fillRect(0, y, s, s / 24 - 1.5)
      ctx.fillStyle = '#dfd3c4'
      ctx.fillRect(0, y + s / 24 - 1.5, s, 1.5)
    }
  }, 256, 2, 2)

  // Photo 1 temple red-white checkered spire
  const templeSpireTex = canvasTex((ctx, s) => {
    const cell = 32
    for (let y = 0; y < s; y += cell) {
      for (let x = 0; x < s; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) % 2 === 0) ? '#e35c4b' : '#f7f3eb'
        ctx.fillRect(x, y, cell, cell)
      }
    }
  }, 256, 2, 2)

  // Photo 8 Sports Complex Thatta sign banner
  const sportsSignTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#9e7068'
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = '#1b1d20'
    ctx.fillRect(8, s * 0.36, s - 16, s * 0.28)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 24px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('SPORTS COMPLEX THATTA', s / 2, s / 2)
  }, 512, 1, 1)

  const honeyMat = new THREE.MeshStandardMaterial({ map: honeyStoneTex, roughness: 0.88 })
  const rosetteMat = new THREE.MeshStandardMaterial({ map: rosetteCarvedTex, roughness: 0.82 })
  const blueBrickMat = new THREE.MeshStandardMaterial({ map: makliBlueBrickTex, roughness: 0.62 })
  const kashiArchMat = new THREE.MeshStandardMaterial({ color: '#1e6c9c', roughness: 0.34, metalness: 0.1 })
  const greyDomeMat = new THREE.MeshStandardMaterial({ color: '#aca498', roughness: 0.78 })
  const creamDomeMat = new THREE.MeshStandardMaterial({ color: '#ebe3d4', roughness: 0.62 })
  const redDomeMat = new THREE.MeshStandardMaterial({ color: '#b86852', roughness: 0.8 })
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e6b83e', roughness: 0.22, metalness: 0.85 })
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f2eee6', roughness: 0.6 })
  const blackMat = new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.4 })

  // Helper: carved open-pillar Makli chhatri pavilion (Photos 3, 7, 11!)
  const addChhatri = (parent: THREE.Group, x: number, y: number, z: number, pillars: number, r: number, domeM: THREE.Material) => {
    const c = new THREE.Group()
    c.position.set(x, y, z)
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(r + 1.1, r + 1.3, 1.1, pillars), honeyMat)
    plat.position.y = 0.55; plat.receiveShadow = true; c.add(plat)
    for (let i = 0; i < pillars; i++) {
      const a = (i / pillars) * Math.PI * 2
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, 4.2, 0.62), rosetteMat)
      col.position.set(Math.cos(a) * r, 3.1, Math.sin(a) * r)
      col.rotation.y = -a
      col.castShadow = true; c.add(col)
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.55, 1.05), honeyMat)
      cap.position.set(Math.cos(a) * r, 5.1, Math.sin(a) * r); c.add(cap)
    }
    const eaves = new THREE.Mesh(new THREE.CylinderGeometry(r + 1.25, r + 1.05, 0.55, pillars), honeyMat)
    eaves.position.y = 5.55; eaves.castShadow = true; c.add(eaves)
    addBulbousDome(c, 0, 5.8, 0, r * 0.92, domeM, honeyMat)
    // Inner stone cenotaph
    const grave = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 2.8), honeyMat)
    grave.position.y = 1.6; c.add(grave)
    parent.add(c)
  }

  // Helper: Photo 2 octagonal brick-and-blue-stripe tomb with cream dome + zigzag drum
  const buildOctagonalMakliTomb = (includeEnclosure = true): THREE.Group => {
    const t = new THREE.Group()
    if (includeEnclosure) {
      const wallH = 3.2
      for (const s of [-1, 1]) {
        const w1 = new THREE.Mesh(new THREE.BoxGeometry(30, wallH, 1.0), honeyMat)
        w1.position.set(0, wallH / 2, s * 15); w1.castShadow = w1.receiveShadow = true; t.add(w1)
        const w2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, wallH, 30), honeyMat)
        w2.position.set(s * 15, wallH / 2, 0); w2.castShadow = w2.receiveShadow = true; t.add(w2)
      }
    }
    // Octagonal blue/red striped brick body
    const body = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 9.8, 9.4, 8), blueBrickMat)
    body.position.y = 4.7; body.castShadow = body.receiveShadow = true; t.add(body)
    // Recessed pointed arches on all 4 cardinal faces with blue kashi frames
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      const frame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.8, 0.35), kashiArchMat)
      frame.position.set(Math.sin(a) * 9.1, 4.1, Math.cos(a) * 9.1)
      frame.rotation.y = a; t.add(frame)
      const archVoid = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 0.48), darkVoid)
      archVoid.position.set(Math.sin(a) * 9.12, 3.3, Math.cos(a) * 9.12)
      archVoid.rotation.y = a; t.add(archVoid)
    }
    // Zigzag sculpted white drum + weathered cream dome (Photo 2!)
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 2.2, 16), creamDomeMat)
    drum.position.y = 10.4; drum.castShadow = true; t.add(drum)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.8, 4), honeyMat)
      tooth.position.set(Math.cos(a) * 6.9, 10.2, Math.sin(a) * 6.9)
      t.add(tooth)
    }
    addBulbousDome(t, 0, 11.4, 0, 6.9, creamDomeMat)
    return t
  }

  const placeTomb = (key: string, builder: () => THREE.Group) => {
    const info = world.info.landmarks[key]
    if (!info) return
    const [x, z] = info.centre
    const tomb = builder()
    tomb.name = key
    tomb.position.set(x, world.ground(x, z), z)
    group.add(tomb)
    models.push(tomb)
  }

  // (A) SULTAN JAM NIZAMUDDIN II (Photos 10 & 11!) — rosette-carved honey cube + projecting jharoka + canopy + chhatri!
  placeTomb('Jam Nizamuddin II', () => {
    if (makliGlbs?.['Jam Nizamuddin II']) return prepGlb(makliGlbs['Jam Nizamuddin II'])
    const t = new THREE.Group()
    const base = new THREE.Mesh(new THREE.BoxGeometry(19, 1.0, 19), honeyMat); base.position.y = 0.5; t.add(base)
    const cube = new THREE.Mesh(new THREE.BoxGeometry(14.6, 12.8, 14.6), rosetteMat)
    cube.position.y = 7.4; cube.castShadow = cube.receiveShadow = true; t.add(cube)
    // Iconic projecting carved jharoka balcony with corbels & 3-arch rooftop canopy!
    const jhCorbel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 3.0), honeyMat)
    jhCorbel.position.set(-2.0, 10.4, 8.6); jhCorbel.castShadow = true; t.add(jhCorbel)
    const jhBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.8, 2.2), rosetteMat)
    jhBody.position.set(-2.0, 6.2, 8.2); jhBody.castShadow = true; t.add(jhBody)
    // 3-arch pierced stone crown projecting above roof
    const crownBase = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.7, 2.8), honeyMat)
    crownBase.position.set(-2.0, 14.1, 8.3); t.add(crownBase)
    for (const px of [-4.2, -2.9, -1.1, 0.2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 0.45), rosetteMat)
      p.position.set(px, 15.6, 8.3); t.add(p)
    }
    const crownTop = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.65, 2.4), honeyMat)
    crownTop.position.set(-2.0, 16.9, 8.3); t.add(crownTop)
    // Right-side doorway + two small arched upper windows (Photos 10 & 11)
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.4, 0.5), darkVoid)
    door.position.set(3.8, 3.2, 7.25); t.add(door)
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 0.5), darkVoid)
    w1.position.set(3.8, 10.5, 7.25); t.add(w1)
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 0.5), darkVoid)
    w2.position.set(5.4, 9.6, 7.25); t.add(w2)
    // Adjacent 8-pillar chhatri pavilion (Photo 11!)
    addChhatri(t, -13.5, 0, 1.5, 8, 4.4, greyDomeMat)
    return t
  })

  // (B) JAM MUBARAK KHAN + row of 3 tall grey-domed pillared tombs (Photo 6!)
  placeTomb('Jam Mubarak Khan', () => {
    if (makliGlbs?.['Jam Mubarak Khan']) return prepGlb(makliGlbs['Jam Mubarak Khan'])
    const t = new THREE.Group()
    const plat = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 9.5), honeyMat)
    plat.position.y = 0.6; plat.receiveShadow = true; t.add(plat)
    for (const dx of [-8.2, 0, 8.2]) {
      for (const px of [-3.4, 3.4]) for (const pz of [-3.2, 3.2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.2, 0.65), rosetteMat)
        col.position.set(dx + px, 3.8, pz); col.castShadow = true; t.add(col)
      }
      const capBeam = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.8, 7.6), honeyMat)
      capBeam.position.set(dx, 6.7, 0); t.add(capBeam)
      // Tall smooth rounded grey dome (Photo 6!)
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), greyDomeMat)
      dome.scale.y = 1.28; dome.position.set(dx, 7.0, 0); dome.castShadow = true; t.add(dome)
    }
    return t
  })

  // Helper: Recessed blind-arched yellow sandstone courtyard wall (exact Mirza Isa Khan & Mirza Jani photos!)
  const nicheWallTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#cfa866'
    ctx.fillRect(0, 0, s, s)
    const n = 4, cw = s / n
    for (let i = 0; i < n; i++) {
      const cx = i * cw + cw / 2
      ctx.fillStyle = '#b48b48'
      ctx.fillRect(i * cw + 8, s * 0.2, cw - 16, s * 0.68)
      ctx.fillStyle = '#a0793c'
      ctx.beginPath()
      ctx.moveTo(cx - cw * 0.34, s * 0.88)
      ctx.lineTo(cx - cw * 0.34, s * 0.36)
      ctx.quadraticCurveTo(cx - cw * 0.2, s * 0.2, cx, s * 0.16)
      ctx.quadraticCurveTo(cx + cw * 0.2, s * 0.2, cx + cw * 0.34, s * 0.36)
      ctx.lineTo(cx + cw * 0.34, s * 0.88)
      ctx.closePath()
      ctx.fill()
      // Decorative sandstone course band at bottom
      ctx.fillStyle = 'rgba(72,48,20,0.22)'
      ctx.fillRect(i * cw, s * 0.9, cw, 10)
    }
    ctx.strokeStyle = 'rgba(65,44,18,0.25)'
    ctx.lineWidth = 3
    ctx.strokeRect(0, 0, s, s)
  }, 256, 3, 1)

  const blueBrickArcadeTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#b8684e'
    ctx.fillRect(0, 0, s, s)
    const n = 4, cw = s / n
    for (let i = 0; i < n; i++) {
      const cx = i * cw + cw / 2
      // Bright turquoise/cobalt kashi tile spandrel framing each recessed arch (exact Photo 5!)
      ctx.fillStyle = '#1b7db2'
      ctx.fillRect(i * cw + 10, s * 0.18, cw - 20, s * 0.7)
      ctx.fillStyle = '#9c5a44'
      ctx.beginPath()
      ctx.moveTo(cx - cw * 0.3, s * 0.88)
      ctx.lineTo(cx - cw * 0.3, s * 0.42)
      ctx.quadraticCurveTo(cx, s * 0.18, cx + cw * 0.3, s * 0.42)
      ctx.lineTo(cx + cw * 0.3, s * 0.88)
      ctx.closePath()
      ctx.fill()
    }
  }, 256, 3, 1)

  const shurfaDrumTex = canvasTex((ctx, s) => {
    ctx.fillStyle = '#c45b3b'
    ctx.fillRect(0, 0, s, s)
    // Thin terracotta brick courses
    for (let y = 0; y < s; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(92,36,20,0.2)' : 'rgba(240,170,130,0.12)'
      ctx.fillRect(0, y, s, 4)
    }
    // Iconic horizontal turquoise glazed tile band wrapping drum (exact Photo 7: 83f0bc92.jpg!)
    ctx.fillStyle = '#1aa5b5'
    ctx.fillRect(0, s * 0.42, s, s * 0.22)
    ctx.fillStyle = '#e5e0d5'
    ctx.fillRect(0, s * 0.39, s, 6)
    ctx.fillRect(0, s * 0.64, s, 6)
    ctx.fillStyle = '#c45b3b'
    ctx.fillRect(0, s * 0.47, s, 7)
  }, 256, 3, 1)

  const darkWeatheredDomeTex = canvasTex((ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s)
    g.addColorStop(0, '#5a5f63')
    g.addColorStop(0.55, '#3b3e42')
    g.addColorStop(1, '#75726b')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
    // Subtle vertical weathering streaks (exact drone Photo 2!)
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(28,30,32,0.28)' : 'rgba(180,176,166,0.16)'
      ctx.fillRect((i * 19) % s, 0, 5 + (i % 5), s)
    }
  }, 256, 2, 1)

  const nicheWallMat = new THREE.MeshStandardMaterial({ map: nicheWallTex, roughness: 0.88 })
  const blueArcadeMat = new THREE.MeshStandardMaterial({ map: blueBrickArcadeTex, roughness: 0.8 })
  const shurfaBrickMat = new THREE.MeshStandardMaterial({ color: '#c46a4a', roughness: 0.88 })
  const shurfaDrumMat = new THREE.MeshStandardMaterial({ map: shurfaDrumTex, roughness: 0.7 })
  const charcoalDomeMat = new THREE.MeshStandardMaterial({ map: darkWeatheredDomeTex, roughness: 0.72 })

  // Helper: authentic sparse neem/olive shade tree for Makli courtyards & ridge
  const addMakliTree = (parent: THREE.Group, x: number, y: number, z: number, sc = 1) => {
    const tr = new THREE.Group()
    tr.position.set(x, y, z)
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.3 * sc, 3.2 * sc, 6), new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.94 }))
    trunk.position.y = 1.6 * sc; tr.add(trunk)
    const leafM = new THREE.MeshStandardMaterial({ color: '#395a29', roughness: 0.9 })
    for (const [px, py, pz, pr] of [[0, 4.0, 0, 2.5], [1.4, 3.5, 0.6, 1.9], [-1.3, 3.4, -0.7, 1.8]] as [number, number, number, number][]) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(pr * sc, 1), leafM)
      puff.position.set(px * sc, py * sc, pz * sc); puff.castShadow = true; tr.add(puff)
    }
    parent.add(tr)
  }

  // (C) DIWAN SHURFA KHAN (exact Photo 7: 83f0bc92.jpg!)
  // SQUARE terracotta-brick tomb + 4 deep pointed arches + blue calligraphy strip + HUGE turquoise-banded brick drum & dome + 8-pillar sandstone chhatri!
  placeTomb('Diwan Shurfa Khan', () => {
    if (makliGlbs?.['Diwan Shurfa Khan']) return prepGlb(makliGlbs['Diwan Shurfa Khan'])
    const t = new THREE.Group()
    const base = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.2, 17.5), honeyMat)
    base.position.y = 0.6; base.receiveShadow = true; t.add(base)
    const cube = new THREE.Mesh(new THREE.BoxGeometry(15.2, 8.8, 15.2), shurfaBrickMat)
    cube.position.y = 5.4; cube.castShadow = cube.receiveShadow = true; t.add(cube)
    // 4 deep recessed pointed arches framed in dark-blue inscription strips (Photo 7!)
    const stripMat = new THREE.MeshStandardMaterial({ color: '#1b3d75', roughness: 0.45 })
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      const recess = new THREE.Mesh(new THREE.BoxGeometry(5.8, 6.8, 0.45), darkVoid)
      recess.position.set(Math.sin(a) * 7.45, 4.6, Math.cos(a) * 7.45)
      recess.rotation.y = a; t.add(recess)
      const strip = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.85, 0.25), stripMat)
      strip.position.set(Math.sin(a) * 7.62, 7.6, Math.cos(a) * 7.62)
      strip.rotation.y = a; t.add(strip)
      const sideArch = new THREE.Mesh(new THREE.BoxGeometry(3.1, 4.6, 0.3), darkVoid)
      sideArch.position.set(Math.sin(a) * 7.52 + Math.cos(a) * 5.0, 3.8, Math.cos(a) * 7.52 - Math.sin(a) * 5.0)
      sideArch.rotation.y = a; t.add(sideArch)
    }
    // Tall cylindrical terracotta drum wrapped in vibrant turquoise glazed tile band (Photo 7 signature!)
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.1, 6.25, 4.2, 28), shurfaDrumMat)
    drum.position.y = 11.7; drum.castShadow = true; t.add(drum)
    // Smooth pointed terracotta-red brick dome
    addBulbousDome(t, 0, 13.7, 0, 6.15, shurfaBrickMat, undefined, creamDomeMat, 1.1)
    // Iconic weathered yellow-sandstone 8-pillar chhatri beside Shurfa Khan (left side of Photo 7!)
    addChhatri(t, -15.5, 0, 4.0, 8, 4.2, greyDomeMat)
    return t
  })

  // (D) MIRZA ISA KHAN TARKHAN II (exact Photos 1, 2, 3, 4, 5!)
  // Carved blind-arched yellow sandstone enclosure + corner gateway tower + 2-story open pillared palace + dramatic charcoal-grey streaked dome + courtyard neem trees!
  placeTomb('Mirza Isa Khan Tarkhan', () => {
    if (makliGlbs?.['Mirza Isa Khan Tarkhan']) {
      const t = prepGlb(makliGlbs['Mirza Isa Khan Tarkhan'])
      // Keep courtyard neem shade trees so alpha-cutout foliage cards sway inside the sandstone wall
      addMakliTree(t, -22, 0.4, 18, 1.2)
      addMakliTree(t, 18, 0.4, 19, 0.95)
      return t
    }
    const t = new THREE.Group()
    // Raised sandy-gold courtyard floor + carved blind-arched sandstone perimeter wall
    const court = new THREE.Mesh(new THREE.BoxGeometry(58, 0.45, 52), honeyMat)
    court.position.y = 0.22; court.receiveShadow = true; t.add(court)
    for (const s of [-1, 1]) {
      const ew1 = new THREE.Mesh(new THREE.BoxGeometry(58, 4.8, 1.5), nicheWallMat)
      ew1.position.set(0, 2.4, s * 25.5); ew1.castShadow = ew1.receiveShadow = true; t.add(ew1)
      const ew2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.8, 52), nicheWallMat)
      ew2.position.set(s * 28.5, 2.4, 0); ew2.castShadow = ew2.receiveShadow = true; t.add(ew2)
    }
    // Tall projecting carved sandstone corner gateway & western mihrab bastion tower (Photos 2 & 3!)
    const gateTower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 9.6, 8.2), nicheWallMat)
    gateTower.position.set(28.5, 4.8, 14.0); gateTower.castShadow = true; t.add(gateTower)
    const gateVoid = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.8, 3.6), darkVoid)
    gateVoid.position.set(31.8, 3.0, 14.0); t.add(gateVoid)
    const westMihrab = new THREE.Mesh(new THREE.BoxGeometry(7.6, 11.4, 12.2), nicheWallMat)
    westMihrab.position.set(-28.5, 5.7, -2.0); westMihrab.castShadow = true; t.add(westMihrab)
    const westCap = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.4, 8.6), honeyMat)
    westCap.position.set(-28.5, 12.4, -2.0); t.add(westCap)

    // Raised carved medallion plinth + steps
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(36, 1.5, 28), rosetteMat)
    plinth.position.y = 1.05; plinth.receiveShadow = true; t.add(plinth)
    const steps = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.1, 3.2), honeyMat)
    steps.position.set(0, 0.65, 15.2); t.add(steps)

    // Inner sanctum chamber
    const core = new THREE.Mesh(new THREE.BoxGeometry(16, 11.4, 15), honeyMat)
    core.position.set(0, 7.5, -1.5); core.castShadow = core.receiveShadow = true; t.add(core)
    const innerDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.6, 0.5), darkVoid)
    innerDoor.position.set(0, 4.1, 6.05); t.add(innerDoor)

    // OPEN two-story pillared galleries (6 bays across front, Photos 2 & 3!)
    const pillarXs = [-16.0, -10.8, -5.4, -1.8, 1.8, 5.4, 10.8, 16.0]
    for (const pz of [12.0, -12.0]) {
      for (const px of pillarXs) {
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.8, 0.95), rosetteMat)
        p1.position.set(px, 4.7, pz); p1.castShadow = true; t.add(p1)
        const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 5.0, 0.88), rosetteMat)
        p2.position.set(px, 10.3, pz); p2.castShadow = true; t.add(p2)
      }
      const midSlab = new THREE.Mesh(new THREE.BoxGeometry(34.5, 0.75, 4.2), honeyMat)
      midSlab.position.set(0, 7.8, pz - Math.sign(pz) * 1.4); t.add(midSlab)
      const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(35.2, 0.85, 4.8), honeyMat)
      roofSlab.position.set(0, 13.0, pz - Math.sign(pz) * 1.4); roofSlab.castShadow = true; t.add(roofSlab)
      for (const sx of [-13.4, -8.1, 8.1, 13.4]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 0.35), rosetteMat)
        rail.position.set(sx, 8.6, pz); t.add(rail)
      }
    }
    const attic = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.2, 2.2), rosetteMat)
    attic.position.set(0, 15.1, 11.4); attic.castShadow = true; t.add(attic)

    // Dramatic charcoal-grey streaked central dome + yellow stepped drum + perimeter saucer domes (Photo 2!)
    const midGreyDome = new THREE.MeshStandardMaterial({ color: '#7d8286', roughness: 0.72 })
    for (let step = 0; step < 3; step++) {
      const sz = 16.5 - step * 1.6
      const sBox = new THREE.Mesh(new THREE.BoxGeometry(sz, 0.9, sz), honeyMat)
      sBox.position.set(0, 13.7 + step * 0.85, -1.5)
      sBox.castShadow = true; t.add(sBox)
    }
    addBulbousDome(t, 0, 15.8, -1.5, 8.5, charcoalDomeMat, undefined, honeyMat, 1.45)
    for (const dx of [-13.5, -8.5, -3.5, 3.5, 8.5, 13.5]) {
      for (const dz of [-10.0, 7.2]) {
        const sd = new THREE.Mesh(new THREE.SphereGeometry(2.05, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52), midGreyDome)
        sd.scale.y = 0.68; sd.position.set(dx, 13.45, dz); sd.castShadow = true; t.add(sd)
      }
    }
    for (const dx of [-13.5, 13.5]) {
      for (const dz of [-5.2, -0.8, 3.4]) {
        const sd = new THREE.Mesh(new THREE.SphereGeometry(2.0, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52), midGreyDome)
        sd.scale.y = 0.68; sd.position.set(dx, 13.45, dz); sd.castShadow = true; t.add(sd)
      }
    }

    // Two courtyard neem shade trees + dark flat stone grave slabs outside wall (exact Photo 2!)
    addMakliTree(t, -22, 0.4, 18, 1.2)
    addMakliTree(t, 18, 0.4, 19, 0.95)
    for (const gx of [-18, -6]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 9.2), new THREE.MeshStandardMaterial({ color: '#45433f', roughness: 0.92 }))
      slab.position.set(gx, 0.45, -32); slab.receiveShadow = true; t.add(slab)
    }

    // Nearby burnt-brick courtyard enclosure with blue-kashi-tiled arched niches + Mirza Tughril Beg chhatri (Photos 5 & 11!)
    const annex = new THREE.Group()
    annex.position.set(44, 0, -2)
    for (const side of [-1, 1]) {
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(24, 3.8, 1.0), blueArcadeMat)
      w1.position.set(0, 1.9, sSide(side) * 14); w1.castShadow = w1.receiveShadow = true; annex.add(w1)
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 3.8, 28), blueArcadeMat)
      w2.position.set(side * 12, 1.9, 0); w2.castShadow = w2.receiveShadow = true; annex.add(w2)
    }
    const annexChamber = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.2, 7.2), blueBrickMat)
    annexChamber.position.set(-10.5, 3.1, 10.5); annexChamber.castShadow = true; annex.add(annexChamber)
    addBulbousDome(annex, -10.5, 6.2, 10.5, 3.1, charcoalDomeMat)
    // Iconic raised yellow sandstone 12-pillar chhatri beside the brick enclosure (Photos 5 & 11!)
    addChhatri(annex, 16.5, 0.4, 2.0, 12, 5.2, greyDomeMat)
    t.add(annex)

    // Iconic foreground Sultan Ibrahim style brick tomb with 4 massive corner rounded bastion towers (exact Photo 1 bottom!)
    const ibrahim = new THREE.Group()
    ibrahim.position.set(-22, 0, 56)
    const iWall = new THREE.Mesh(new THREE.BoxGeometry(30, 2.4, 28), nicheWallMat)
    iWall.position.y = 1.2; iWall.receiveShadow = true; ibrahim.add(iWall)
    const iPlat = new THREE.Mesh(new THREE.BoxGeometry(26, 2.55, 24), new THREE.MeshStandardMaterial({ color: '#7a756c', roughness: 0.94 }))
    iPlat.position.y = 1.25; ibrahim.add(iPlat)
    const iBody = new THREE.Mesh(new THREE.BoxGeometry(13.2, 8.2, 13.2), blueBrickMat)
    iBody.position.y = 6.2; iBody.castShadow = true; ibrahim.add(iBody)
    for (const cx of [-6.4, 6.4]) for (const cz of [-6.4, 6.4]) {
      const bt = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 8.6, 12), shurfaBrickMat)
      bt.position.set(cx, 6.4, cz); bt.castShadow = true; ibrahim.add(bt)
    }
    addBulbousDome(ibrahim, 0, 10.4, 0, 5.8, charcoalDomeMat, creamDomeMat)
    t.add(ibrahim)

    return t
  })

  // Helper tiny sign helper
  function sSide(v: number) { return v }

  // (E) MIRZA JANI TARKHAN (exact Photo 6: 0f6a9668.jpg!)
  // Octagonal striped blue/red brick tomb + bright blue kashi arches + white zigzag drum + weathered cream dome + 8-pillar red-brick domed chhatri!
  placeTomb('Mirza Jani Tarkhan', () => {
    if (makliGlbs?.['Mirza Jani Tarkhan']) return prepGlb(makliGlbs['Mirza Jani Tarkhan'])
    const t = buildOctagonalMakliTomb(true)
    // Add the iconic weathered red-brick-domed 8-pillar chhatri right outside the sandstone wall (Photo 6!)
    addChhatri(t, -22, 0, 14, 8, 5.2, redDomeMat)
    return t
  })

  // (F) EXTRA PHOTO-MATCHED REAL SITES:
  //   1. Qadam Gah Mola Ali, Makli (golden-domed white/sky-blue tiled shrine!)
  const shrineInfo = world.info.landmarks['Makli Necropolis']
  if (shrineInfo) {
    // 1. QADAM GAH MOLA ALI MAKLI THATTA at EXACT Google Earth GPS: 24°44'43.35"N 67°53'50.75"E
    // Rebuilt from all 5 uploaded photos (satellite map + courtyard + outer black-plaque wall + red door gate!)
    const [gx, gz] = world.fromLatLon(24.745375, 67.897431)
    const s = new THREE.Group()
    s.name = 'Qadam Gah Mola Ali'
    s.position.set(gx, world.ground(gx, gz), gz)
    s.rotation.y = -Math.PI / 2 // Local +Z front entrance faces West straight onto Mola Ali Kadam Rd!

    // Photo-matched procedural textures for Qadam Gah
    const plaqueWallTex = canvasTex((ctx, sz) => {
      ctx.fillStyle = '#f2efe8'
      ctx.fillRect(0, 0, sz, sz)
      // Draw 4 columns × 2 rows of black cusped arched plaques with white calligraphy cards on upper row!
      const cols = 4, cw = sz / cols
      for (let r = 0; r < 2; r++) {
        const baseY = r === 0 ? sz * 0.45 : sz * 0.94
        const topY = r === 0 ? sz * 0.06 : sz * 0.55
        for (let c = 0; c < cols; c++) {
          const cx = c * cw + cw / 2
          const pw = cw * 0.72
          ctx.fillStyle = '#141619'
          ctx.beginPath()
          ctx.moveTo(cx - pw / 2, baseY)
          ctx.lineTo(cx - pw / 2, topY + 26)
          ctx.quadraticCurveTo(cx - pw * 0.25, topY + 14, cx, topY)
          ctx.quadraticCurveTo(cx + pw * 0.25, topY + 14, cx + pw / 2, topY + 26)
          ctx.lineTo(cx + pw / 2, baseY)
          ctx.closePath()
          ctx.fill()
          // White marble Imam name plate centered inside upper row arches (Photos 3 & 5!)
          if (r === 0) {
            ctx.fillStyle = '#ece9e1'
            ctx.fillRect(cx - pw * 0.34, topY + 42, pw * 0.68, 28)
            ctx.fillStyle = '#202226'
            ctx.fillRect(cx - pw * 0.26, topY + 52, pw * 0.52, 3)
            ctx.fillRect(cx - pw * 0.22, topY + 59, pw * 0.44, 2.5)
          }
        }
      }
    }, 512, 1, 1)

    const gateHeaderTex = canvasTex((ctx, sz) => {
      ctx.fillStyle = '#121518'
      ctx.fillRect(0, 0, sz, sz)
      // Upper black-bordered calligraphy plaque
      ctx.fillStyle = '#eae6dc'
      ctx.fillRect(38, 18, sz - 76, 86)
      ctx.fillStyle = '#1b1d20'
      ctx.font = 'bold 28px serif'
      ctx.textAlign = 'center'
      ctx.fillText('لا إله إلا الله محمد رسول الله', sz / 2, 56)
      ctx.font = 'bold 22px serif'
      ctx.fillText('علی ولی الله', sz / 2, 88)
      // Main white signboard: Qadam Gah Mola Ali (Photos 3 & 5!)
      ctx.fillStyle = '#ece9e0'
      ctx.fillRect(28, 128, sz - 56, 138)
      ctx.fillStyle = '#1a1c1f'
      ctx.font = 'bold 42px serif'
      ctx.fillText('قدم گاہ مولا علی', sz / 2, 184)
      ctx.font = '24px serif'
      ctx.fillText('علیہ السلام · مکلی ٹھٹہ', sz / 2, 224)
      ctx.fillStyle = '#1e7e46'
      ctx.fillRect(38, 278, sz - 76, 28)
      ctx.fillStyle = '#e8f5ec'
      ctx.font = 'bold 18px sans-serif'
      ctx.fillText('QADAM GAH MOLA ALI', sz / 2, 298)
    }, 512, 1, 1)

    const creamMarbleTex = canvasTex((ctx, sz) => {
      ctx.fillStyle = '#e2dacb'
      ctx.fillRect(0, 0, sz, sz)
      ctx.strokeStyle = 'rgba(130,118,96,0.28)'
      ctx.lineWidth = 2
      for (let i = 0; i <= sz; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, sz); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(sz, i); ctx.stroke()
      }
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,244,0.18)' : 'rgba(155,142,120,0.14)'
        ctx.fillRect((i * 41) % sz, (i * 23) % sz, 36, 12)
      }
    }, 256, 5, 5)

    const kashiBlueTex = canvasTex((ctx, sz) => {
      ctx.fillStyle = '#dae7f0'
      ctx.fillRect(0, 0, sz, sz)
      for (let y = 0; y < sz; y += 24) {
        for (let x = 0; x < sz; x += 24) {
          ctx.fillStyle = '#6c98bc'
          ctx.fillRect(x + 2, y + 2, 20, 20)
          ctx.fillStyle = '#ecf3f8'
          ctx.beginPath()
          ctx.arc(x + 12, y + 12, 6, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#2d5c88'
          ctx.beginPath()
          ctx.arc(x + 12, y + 12, 2.5, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }, 256, 3, 2)

    const plaqueWallMat = new THREE.MeshStandardMaterial({ map: plaqueWallTex, roughness: 0.84 })
    const creamFloorMat = new THREE.MeshStandardMaterial({ map: creamMarbleTex, roughness: 0.56 })
    const qashiMat = new THREE.MeshStandardMaterial({ map: kashiBlueTex, roughness: 0.42 })
    const redDoorMat = new THREE.MeshStandardMaterial({ color: '#9c2d25', roughness: 0.65, metalness: 0.25 })
    const concPortalMat = new THREE.MeshStandardMaterial({ color: '#a89a84', roughness: 0.94 })
    const blackGraniteMat = new THREE.MeshStandardMaterial({ color: '#171a1d', roughness: 0.28, metalness: 0.25 })
    const greenTileMat = new THREE.MeshStandardMaterial({ color: '#68a678', roughness: 0.5 })
    const sandDirtMat = new THREE.MeshStandardMaterial({ color: '#cfa97b', roughness: 0.96 })
    const steelMat = new THREE.MeshStandardMaterial({ color: '#bfc5c9', roughness: 0.45, metalness: 0.55 })

    // Sandy dirt street apron outside front gate (Photo 5!)
    const forecourt = new THREE.Mesh(new THREE.BoxGeometry(42, 0.22, 16), sandDirtMat)
    forecourt.position.set(0, -0.04, 21.5)
    forecourt.receiveShadow = true
    s.add(forecourt)

    if (extraGlbs?.qadamGah) {
      s.add(prepGlb(extraGlbs.qadamGah))
      // Crisp bilingual calligraphy header signboard overlaid cleanly over black granite frame
      const gHeader = new THREE.Mesh(
        new THREE.BoxGeometry(6.45, 2.55, 0.14),
        new THREE.MeshBasicMaterial({ map: gateHeaderTex })
      )
      gHeader.position.set(0, 4.95, 14.48)
      s.add(gHeader)
      void plaqueWallMat; void creamFloorMat; void qashiMat; void redDoorMat
      void concPortalMat; void blackGraniteMat; void greenTileMat; void steelMat
    } else {
    // Polished cream/beige marble courtyard floor (Photo 2!)
    const courtFloor = new THREE.Mesh(new THREE.BoxGeometry(34, 0.34, 28), creamFloorMat)
    courtFloor.position.set(0, 0.08, 0)
    courtFloor.receiveShadow = true
    s.add(courtFloor)

    // --- OUTER COURTYARD WALLS (front double-row black arched plaques + turned white balustrade!) ---
    const wallH = 3.8
    // Left & right halves of the iconic front wall flanking the gateway (Photos 3 & 5!)
    for (const side of [-1, 1]) {
      const fWall = new THREE.Mesh(new THREE.BoxGeometry(13.8, wallH, 0.72), plaqueWallMat)
      fWall.position.set(side * 10.1, wallH / 2, 14.0)
      fWall.castShadow = fWall.receiveShadow = true
      s.add(fWall)
      // Balustrade rail top + turned white balusters (Photos 3 & 5!)
      const bTop = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.26, 0.52), whiteMat)
      bTop.position.set(side * 10.1, wallH + 1.15, 14.0)
      s.add(bTop)
      for (let bi = 0; bi < 16; bi++) {
        const bx = side * (3.6 + bi * 0.85)
        const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.05, 8), whiteMat)
        bal.position.set(bx, wallH + 0.55, 14.0)
        s.add(bal)
      }
      // Side walls + back wall with white scalloped crenellations along courtyard top (Photo 2!)
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.4, 28.6), whiteMat)
      sideW.position.set(side * 17.0, 2.2, 0)
      s.add(sideW)
      for (let ci = 0; ci < 18; ci++) {
        const merlon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.9, 6), whiteMat)
        merlon.position.set(side * 17.0, 4.8, -13.0 + ci * 1.52)
        s.add(merlon)
      }
    }
    const backW = new THREE.Mesh(new THREE.BoxGeometry(34.8, 4.4, 0.75), whiteMat)
    backW.position.set(0, 2.2, -14.0)
    s.add(backW)
    for (let ci = 0; ci < 22; ci++) {
      const merlon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.9, 6), whiteMat)
      merlon.position.set(-16.0 + ci * 1.52, 4.8, -14.0)
      s.add(merlon)
    }

    // Small white domed corner cupola (gumbadi) at left (NW) front wall corner (exact Photos 3 & 5!)
    const cupolaBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 1.4, 8), whiteMat)
    cupolaBase.position.set(-16.1, wallH + 0.65, 13.7)
    s.add(cupolaBase)
    addBulbousDome(s, -16.1, wallH + 1.32, 13.7, 1.35, whiteMat, undefined, whiteMat, 0.85)

    // --- ICONIC DOUBLE-LAYERED ENTRANCE GATEWAY (Photos 3, 4 & 5!) ---
    // Inner black-granite tiled rectangular gateway frame + calligraphy signboards
    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.35, 6.2, 0.9), blackGraniteMat)
      jamb.position.set(side * 2.55, 3.1, 14.0)
      s.add(jamb)
    }
    const gHeader = new THREE.Mesh(
      new THREE.BoxGeometry(6.45, 2.55, 0.92),
      new THREE.MeshBasicMaterial({ map: gateHeaderTex })
    )
    gHeader.position.set(0, 4.95, 14.05)
    s.add(gHeader)

    // Outer raw-concrete scalloped portal frame + open red double steel doors (Photos 4 & 5!)
    for (const side of [-1, 1]) {
      const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 1.15), concPortalMat)
      pCol.position.set(side * 2.45, 2.6, 15.85)
      pCol.castShadow = true
      s.add(pCol)
    }
    const pBeam = new THREE.Mesh(new THREE.BoxGeometry(5.85, 1.1, 1.2), concPortalMat)
    pBeam.position.set(0, 4.8, 15.85)
    s.add(pBeam)
    // Open red-painted steel doors swung outward invitingly (Photo 5!)
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.8, 0.14), redDoorMat)
    doorL.position.set(-1.35, 1.4, 16.55)
    doorL.rotation.y = 0.55
    s.add(doorL)
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.8, 0.14), redDoorMat)
    doorR.position.set(2.05, 1.4, 16.65)
    doorR.rotation.y = -1.2
    s.add(doorR)

    // Roadside solar streetlight pole & green-tiled grave in front of wall (exact Photo 5!)
    const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8.6, 6), steelMat)
    sPole.position.set(3.8, 4.3, 16.8)
    s.add(sPole)
    const sPanel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.65), blackGraniteMat)
    sPanel.position.set(3.8, 8.75, 16.8)
    sPanel.rotation.x = 0.35
    s.add(sPanel)
    const graveOuter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 3.6), greenTileMat)
    graveOuter.position.set(8.6, 0.42, 18.8)
    graveOuter.rotation.y = 0.25
    s.add(graveOuter)
    const graveTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 2.5), greenTileMat)
    graveTop.position.set(8.6, 1.0, 18.8)
    graveTop.rotation.y = 0.25
    s.add(graveTop)

    // Tall lattice steel ALAM mast tower with waving black banner (exact right side of Photo 5!)
    const mastH = 17.5
    for (const mxOff of [-0.32, 0.32]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, mastH, 6), steelMat)
      leg.position.set(12.2 + mxOff, mastH / 2, 12.2)
      s.add(leg)
    }
    for (let r = 1; r < 14; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.07), steelMat)
      rung.position.set(12.2, r * 1.2, 12.2)
      s.add(rung)
    }
    const blackBanner = new THREE.Mesh(new THREE.BoxGeometry(0.12, 6.2, 2.3), new THREE.MeshStandardMaterial({ color: '#141619', roughness: 0.9, side: THREE.DoubleSide }))
    blackBanner.position.set(12.2, 13.8, 13.4)
    s.add(blackBanner)

    // Standing black marble info board inside left courtyard corner (Photo 2!)
    const infoLeg = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 0.18), blackMat)
    infoLeg.position.set(-13.8, 0.5, 9.8)
    s.add(infoLeg)
    const infoBoard = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.85, 0.16), blackGraniteMat)
    infoBoard.position.set(-13.8, 1.8, 9.8)
    s.add(infoBoard)

    // --- MAIN SHRINE PLATFORM & BLUE-WHITE KASHI CHAMBER (Photo 2: 3548a9a1.jpg!) ---
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.22, 12.2), whiteMat)
    plinth.position.y = 0.68; plinth.receiveShadow = true; s.add(plinth)
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 0.48), whiteMat)
      step.position.set(0, 0.22 + st * 0.28, 7.2 - st * 0.38); s.add(step)
    }

    // Honey-yellow carved sandstone jaali balustrade fence ringing the marble platform
    const fenceH = 0.92
    for (const side of [-1, 1]) {
      const fFront = new THREE.Mesh(new THREE.BoxGeometry(4.9, fenceH, 0.28), rosetteMat)
      fFront.position.set(side * 4.1, 1.72, 5.95); s.add(fFront)
      const fSide = new THREE.Mesh(new THREE.BoxGeometry(0.28, fenceH, 12.0), rosetteMat)
      fSide.position.set(side * 6.65, 1.72, 0); s.add(fSide)
    }
    const fBack = new THREE.Mesh(new THREE.BoxGeometry(13.6, fenceH, 0.28), rosetteMat)
    fBack.position.set(0, 1.72, -5.95); s.add(fBack)

    // Ornamental white-and-black octagonal lantern kiosk beside front steps with gold mini-dome!
    const kiosk = new THREE.Group()
    kiosk.position.set(-2.55, 0.12, 7.55)
    const kBase = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.72, 2.05, 8), whiteMat)
    kBase.position.y = 1.02; kiosk.add(kBase)
    for (let p = 0; p < 4; p++) {
      const a = (p / 4) * Math.PI * 2 + Math.PI / 4
      const kp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.25, 8), blackMat)
      kp.position.set(Math.cos(a) * 0.42, 2.55, Math.sin(a) * 0.42); kiosk.add(kp)
    }
    addBulbousDome(kiosk, 0, 3.12, 0, 0.56, goldMat, whiteMat, goldMat, 0.62)
    s.add(kiosk)

    // Main sky-blue & white kashi tile shrine chamber
    const chamber = new THREE.Mesh(new THREE.BoxGeometry(9.0, 6.4, 9.0), qashiMat)
    chamber.position.y = 4.45; chamber.castShadow = true; s.add(chamber)

    // Scalloped front entrance void revealing golden/mirror interior
    const innerGold = new THREE.MeshStandardMaterial({ color: '#d6b45a', roughness: 0.24, metalness: 0.75 })
    const entranceVoid = new THREE.Mesh(new THREE.BoxGeometry(3.3, 4.3, 0.48), innerGold)
    entranceVoid.position.set(0, 3.45, 4.35); s.add(entranceVoid)
    const innerArch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.35, 0.22), darkVoid)
    innerArch.position.set(0, 3.05, 4.52); s.add(innerArch)

    // 2×2 stacked recessed blind arched niches flanking the front & sides (Photo 2!)
    const nicheMat = new THREE.MeshStandardMaterial({ color: '#9fc0d4', roughness: 0.46 })
    for (const sx of [-3.0, 3.0]) for (const ny of [2.75, 5.25]) {
      const niche = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.8, 0.18), nicheMat)
      niche.position.set(sx, ny, 4.5); s.add(niche)
    }
    for (let i = 1; i < 4; i++) {
      const a = (i * Math.PI) / 2
      const v = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.1, 0.32), darkVoid)
      v.position.set(Math.sin(a) * 4.48, 3.4, Math.cos(a) * 4.48); v.rotation.y = a; s.add(v)
    }

    // Stepped crenelated tile parapet + sawtooth trim + octagonal blue-white drum + 4 corner gold domes + main golden dome!
    const stepParapet = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.58, 9.4), qashiMat)
    stepParapet.position.y = 7.72; s.add(stepParapet)
    for (let t = -4; t <= 4; t++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.42), whiteMat)
      tooth.position.set(t * 0.98, 8.15, 4.52); s.add(tooth)
      const toothB = tooth.clone(); toothB.position.z = -4.52; s.add(toothB)
    }
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.05, 4.25, 2.7, 8), qashiMat)
    drum.position.y = 9.25; s.add(drum)
    const drumNiche = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.55, 0.18), nicheMat)
    drumNiche.position.set(0, 9.35, 3.88); s.add(drumNiche)
    addBulbousDome(s, 0, 10.55, 0, 3.8, goldMat, undefined, goldMat, 2.1)
    // Red shrine alam flag fluttering right beside the golden dome (Photo 3!)
    const domePole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 6), steelMat)
    domePole.position.set(1.6, 13.4, 0.5); s.add(domePole)
    const redFlag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 1.2), new THREE.MeshStandardMaterial({ color: '#cc2424', roughness: 0.85, side: THREE.DoubleSide }))
    redFlag.position.set(1.6, 14.5, 1.1); s.add(redFlag)
    for (const cx of [-2.95, 2.95]) for (const cz of [-2.95, 2.95]) {
      addBulbousDome(s, cx, 7.92, cz, 0.98, goldMat)
    }

    // Sloped corrugated steel sun canopy on right courtyard side with black-white poles (Photo 2!)
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.14, 8.6),
      new THREE.MeshStandardMaterial({ color: '#c4c7ca', roughness: 0.62, metalness: 0.35 })
    )
    canopy.position.set(8.2, 5.15, 2.2); canopy.rotation.z = -0.18; canopy.castShadow = true; s.add(canopy)
    for (const px of [5.4, 11.0]) for (const pz of [-1.4, 5.6]) {
      const poleB = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 6), blackMat)
      poleB.position.set(px, 1.2, pz); s.add(poleB)
      const poleW = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.7, 6), whiteMat)
      poleW.position.set(px, 3.7, pz); s.add(poleW)
    }

    // 3 pilgrim silhouettes standing on the steps (Photo 2 scale!)
    for (const [vx, vy, vz, col] of [[-0.5, 1.35, 5.1, '#ebe8e0'], [0.4, 1.35, 5.0, '#c8d0d6'], [1.1, 0.55, 6.9, '#8b929a']] as [number, number, number, string][]) {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.15, 7), new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }))
      body.position.set(vx, vy + 0.55, vz); s.add(body)
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshStandardMaterial({ color: '#9c6e4e', roughness: 0.85 }))
      hd.position.set(vx, vy + 1.3, vz); s.add(hd)
    }

    // Madarsa Imam Mehdi annex immediately south (left of entrance) matching satellite Image 1!
    const madarsa = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.2, 22.0), whiteMat)
    madarsa.position.set(22.5, 2.1, -1.5)
    madarsa.castShadow = madarsa.receiveShadow = true
    s.add(madarsa)

    animHooks.push((t: number) => {
      blackBanner.rotation.y = Math.sin(t * 2.1) * 0.16
      redFlag.rotation.y = Math.sin(t * 2.8 + 0.7) * 0.2
    })
    }

    group.add(s)
    models.push(s)

    //   2. Makli Temple with red-and-white checkered spire & waving orange/red/white flags (Photo 1!)
    const [tx, tz] = world.fromLatLon(24.75195, 67.90065)
    const temple = new THREE.Group()
    temple.name = 'Makli Temple'
    temple.position.set(tx, world.ground(tx, tz), tz)
    const tBody = new THREE.Mesh(new THREE.BoxGeometry(16, 4.6, 12), new THREE.MeshStandardMaterial({ color: '#d9ba93', roughness: 0.88 }))
    tBody.position.y = 2.3; tBody.castShadow = true; temple.add(tBody)
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.5, 13.2), new THREE.MeshStandardMaterial({ color: '#bdb5aa', roughness: 0.86 }))
    terrace.position.y = 4.85; temple.add(terrace)
    const spireBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 5.6), new THREE.MeshStandardMaterial({ color: '#d66152', roughness: 0.7 }))
    spireBase.position.y = 6.7; temple.add(spireBase)
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.0, 6.8, 4), new THREE.MeshStandardMaterial({ map: templeSpireTex, roughness: 0.6 }))
    spire.rotation.y = Math.PI / 4; spire.position.y = 11.7; spire.castShadow = true; temple.add(spire)
    // Roadside weathered beige plaster perimeter wall & lush green bushes (Photo 4: 84d9867d.jpg!)
    const roadWall = new THREE.Mesh(new THREE.BoxGeometry(22, 4.2, 0.8), new THREE.MeshStandardMaterial({ color: '#c4b193', roughness: 0.94 }))
    roadWall.position.set(1, 2.1, -7.2); roadWall.castShadow = true; temple.add(roadWall)
    for (const [bx, bz, bs] of [[-5.5, -8.2, 1.4], [0.5, -8.5, 1.2], [9.5, -8.0, 2.1]] as [number, number, number][]) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(bs, 1), new THREE.MeshStandardMaterial({ color: '#3b6a2c', roughness: 0.92 }))
      bush.position.set(bx, bs * 0.72, bz); bush.scale.set(1.2, 0.9, 1.1); temple.add(bush)
    }
    const flagColors = ['#f07124', '#d12626', '#f7f5f0', '#f07124']
    flagColors.forEach((col, i) => {
      const fx = -6.5 + i * 4.3
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 11, 6), whiteMat)
      pole.position.set(fx, 10.2, 5.2); temple.add(pole)
      const fl = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 0.08), new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }))
      fl.position.set(fx + 1.1, 14.2, 5.2); temple.add(fl)
    })
    group.add(temple)
    models.push(temple)
  }

  //   3. SPORTS COMPLEX THATTA — COMPLETE COMPLEX & SURROUNDINGS (all 7 drone photos!)
  // Includes: 3-level hall + 5 barrel-vault arches w/ lunette windows + front Multipurpose Sport Hall terrace
  // + flagpole roundabout + white Hiace van + tree lines + painted compound wall + brick guardhouse
  // + adjacent 400 m dirt athletics track & football pitch + rear fish-pond grid + roadside pond + fuel station!
  {
    // EXACT user-circled location south of N-5 (west of side-road junction way 286259829), facing NORTH straight onto N-5!
    const [sx, sz] = world.fromLatLon(24.748261, 67.912529)
    const sports = new THREE.Group()
    sports.name = 'Sports Complex Thatta'
    sports.position.set(sx, world.ground(sx, sz), sz)
    sports.rotation.y = Math.PI - 0.08 // Front wall & open gate face North straight onto N-5 (~21 m south of centerline)!

    // --- Photo-matched procedural textures ---
    const frontBandTex = canvasTex((ctx, s) => {
      // Dusty mauve-rose stucco with cream/sage-green Sindhi geometric frieze bands (Photos 2, 3, 6!)
      ctx.fillStyle = '#9e7068'
      ctx.fillRect(0, 0, s, s)
      // Horizontal decorative bands
      for (const y of [s * 0.44, s * 0.62]) {
        ctx.fillStyle = '#d8d4c8'
        ctx.fillRect(0, y, s, 16)
        ctx.fillStyle = '#4c6654'
        ctx.fillRect(0, y + 4, s, 8)
        for (let x = 0; x < s; x += 12) {
          ctx.fillStyle = '#e6e2d4'
          ctx.fillRect(x + 2, y + 5, 5, 6)
        }
      }
      // Subtle stucco wear
      for (let i = 0; i < 180; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,225,0.06)' : 'rgba(40,25,22,0.08)'
        ctx.fillRect((i * 41) % s, (i * 29) % s, 18, 8)
      }
    }, 512, 1, 1)

    const multiSignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#2d4438'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#d8d4c8'
      ctx.lineWidth = 6
      ctx.strokeRect(6, 6, s - 12, s - 12)
      ctx.fillStyle = '#eef2ec'
      ctx.font = 'bold 30px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('MULTIPURPOSE SPORT HALL', s / 2, s / 2)
    }, 512, 1, 1)

    const paintedWallTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#e6e4dc'
      ctx.fillRect(0, 0, s, s)
      ctx.fillStyle = '#5c6670'
      ctx.fillRect(0, s * 0.78, s, s * 0.22)
      // Faint Urdu/Sindhi slogan banners & painted panels (Photos 1 & 2!)
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(45,62,74,0.38)' : 'rgba(32,90,52,0.28)'
        ctx.fillRect(i * 128 + 16, s * 0.34, 96, 18)
        ctx.fillRect(i * 128 + 28, s * 0.56, 72, 10)
      }
    }, 512, 4, 1)

    const pakFlagTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, s * 0.28, s)
      ctx.fillStyle = '#0f5c2d'
      ctx.fillRect(s * 0.28, 0, s * 0.72, s)
      // Crescent
      ctx.fillStyle = '#ffffff'
      ctx.beginPath(); ctx.arc(s * 0.63, s * 0.5, s * 0.22, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#0f5c2d'
      ctx.beginPath(); ctx.arc(s * 0.69, s * 0.46, s * 0.19, 0, Math.PI * 2); ctx.fill()
      // Star
      ctx.fillStyle = '#ffffff'
      ctx.beginPath(); ctx.arc(s * 0.74, s * 0.36, s * 0.05, 0, Math.PI * 2); ctx.fill()
    }, 256, 1, 1)

    const mauveMat = new THREE.MeshStandardMaterial({ map: frontBandTex, roughness: 0.84 })
    const orangeSideMat = new THREE.MeshStandardMaterial({ color: '#d47c4a', roughness: 0.84 }) // Photo 3 & 5!
    const darkGreenTrim = new THREE.MeshStandardMaterial({ color: '#335240', roughness: 0.86 })
    const blueWinMat = new THREE.MeshStandardMaterial({ color: '#1b508c', roughness: 0.16, metalness: 0.65 })
    const vaultMat = new THREE.MeshStandardMaterial({ color: '#cbc2b2', roughness: 0.84 })
    const sageTrimMat = new THREE.MeshStandardMaterial({ color: '#aeb5a0', roughness: 0.82 })
    const maroonDoorMat = new THREE.MeshStandardMaterial({ color: '#5c2628', roughness: 0.72 })
    const apronMat = new THREE.MeshStandardMaterial({ color: '#b4b1a9', roughness: 0.92 })
    const wallMat = new THREE.MeshStandardMaterial({ map: paintedWallTex, roughness: 0.88 })
    const plainWallMat = new THREE.MeshStandardMaterial({ color: '#d8d6ce', roughness: 0.9 })
    const trackClayMat = new THREE.MeshStandardMaterial({ color: '#cf8e48', roughness: 0.96 })
    const pitchClayMat = new THREE.MeshStandardMaterial({ color: '#dfc5a2', roughness: 0.97 })
    const pondMat = new THREE.MeshStandardMaterial({ color: '#4c5f63', roughness: 0.2, metalness: 0.22, transparent: true, opacity: 0.88 })
    const steelMat = new THREE.MeshStandardMaterial({ color: '#697278', roughness: 0.5, metalness: 0.45 })
    const pakFlagMat = new THREE.MeshStandardMaterial({ map: pakFlagTex, roughness: 0.8, side: THREE.DoubleSide })

    // --- 1. PAVED COURTYARD APRON & CENTRAL FLAGPOLE ROUNDABOUT (Photos 1, 2, 3, 5, 6!) ---
    if (sportsGlb) {
      sports.add(prepGlb(sportsGlb))
      // Crisp Canvas2D signage + fluttering Pakistani flags
      const mainFlag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.0), pakFlagMat)
      mainFlag.position.set(1.62, 9.8, 16.5); sports.add(mainFlag)
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.2), new THREE.MeshBasicMaterial({ map: sportsSignTex }))
      sign.position.set(0, 9.35, -18 + 14.34); sports.add(sign)
      const multiSign = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 1.05), new THREE.MeshBasicMaterial({ map: multiSignTex }))
      multiSign.position.set(0, 4.2, -18 + 18.6 + 9.6 / 2 + 0.16); sports.add(multiSign)
      const miniFlags: THREE.Object3D[] = []
      for (const fx of [-22, -14, -6, 6, 14, 22]) {
        const mf = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.52), pakFlagMat)
        mf.position.set(fx + 0.4, 6.55, -18 + 18.6 + 9.6 / 2 + 0.15); sports.add(mf)
        miniFlags.push(mf)
      }
      // Alpha-cutout lush yard trees flanking left driveway & right front corner
      const addSCtreeGlb = (tx: number, tz: number, sc = 1) => {
        const tr = new THREE.Group()
        tr.position.set(tx, 0.2, tz)
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.3 * sc, 3.2 * sc, 6), new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.94 }))
        trunk.position.y = 1.6 * sc; tr.add(trunk)
        const lm = new THREE.MeshStandardMaterial({ color: '#3b6629', roughness: 0.9 })
        for (const [px, py, pz, pr] of [[0, 4.4, 0, 2.5], [1.4, 3.7, 0.7, 1.9], [-1.3, 3.6, -0.6, 1.8]] as [number, number, number, number][]) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(pr * sc, 9, 7), lm)
          puff.position.set(px * sc, py * sc, pz * sc); puff.castShadow = true; tr.add(puff)
        }
        sports.add(tr)
      }
      for (let i = 0; i < 6; i++) addSCtreeGlb(-35.5, -18 + i * 7.2, 0.92 + (i % 2) * 0.16)
      for (const [tx, tz, ts] of [[24, 12, 1.35], [29, 14, 1.25], [33, 18, 1.15], [20, 16, 1.05]] as [number, number, number][]) {
        addSCtreeGlb(tx, tz, ts)
      }
      // Animated GLSL Fresnel water shader inside the rear 2x4 fish-pond grid & roadside green pond!
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const pond = new THREE.Mesh(new THREE.PlaneGeometry(38, 24), pondMat)
          pond.rotation.x = -Math.PI / 2
          pond.position.set(-100 + c * 46, 0.08, -68 - r * 32)
          sports.add(pond)
        }
      }
      const frontPond = new THREE.Mesh(new THREE.PlaneGeometry(42, 22), makeWaterMaterial({ shallow: '#5c7258', deep: '#3b4a37', opacity: 0.86, waveScale: 0.14, speed: 0.5, edgeFade: 0.12 }))
      frontPond.rotation.x = -Math.PI / 2
      frontPond.position.set(60, 0.07, 14)
      sports.add(frontPond)
      animHooks.push((t: number) => {
        mainFlag.rotation.y = Math.sin(t * 2.5) * 0.16
        miniFlags.forEach((f, i) => { f.rotation.y = Math.sin(t * 3.0 + i * 0.7) * 0.2 })
      })
      void mauveMat; void orangeSideMat; void darkGreenTrim; void blueWinMat; void vaultMat; void sageTrimMat; void maroonDoorMat; void apronMat; void wallMat; void plainWallMat; void trackClayMat; void pitchClayMat; void steelMat
      group.add(sports)
      models.push(sports)
    } else {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(68, 0.24, 58), apronMat)
    apron.position.set(-2, 0.08, 2)
    apron.receiveShadow = true; sports.add(apron)

    // Circular brick-curbed roundabout planter with tall Pakistani flagpole
    const rbCurb = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.55, 24), new THREE.MeshStandardMaterial({ color: '#8f5e4d', roughness: 0.9 }))
    rbCurb.position.set(0, 0.35, 16.5); sports.add(rbCurb)
    const rbDirt = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.58, 24), new THREE.MeshStandardMaterial({ color: '#8a7a5c', roughness: 0.95 }))
    rbDirt.position.set(0, 0.36, 16.5); sports.add(rbDirt)
    const flagBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 1.1), plainWallMat)
    flagBase.position.set(0, 0.82, 16.5); sports.add(flagBase)
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 10.5, 6), whiteMat)
    flagPole.position.set(0, 5.8, 16.5); sports.add(flagPole)
    const mainFlag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.0), pakFlagMat)
    mainFlag.position.set(1.62, 9.8, 16.5); sports.add(mainFlag)

    // --- 2. MAIN 3-LEVEL HALL (dusty mauve front + warm orange-terracotta sides + 5 barrel-vault arches!) ---
    const hallZ = -18
    const hallMats = [orangeSideMat, orangeSideMat, vaultMat, apronMat, mauveMat, mauveMat]
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(48, 13.4, 28), hallMats)
    mainHall.position.set(0, 6.7, hallZ); mainHall.castShadow = mainHall.receiveShadow = true; sports.add(mainHall)

    // Orange concrete structural pilasters down side walls (Photos 3 & 5!)
    for (const sx of [-24.15, 24.15]) {
      for (const pz of [-11, -3, 5, 12]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 13.4, 0.9), orangeSideMat)
        pil.position.set(sx, 6.7, hallZ + pz); sports.add(pil)
      }
      // Small high side windows
      for (const pz of [-7, 1, 8.5]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.5, 4.6), darkVoid)
        sw.position.set(sx, 11.4, hallZ + pz); sports.add(sw)
      }
    }

    // Two wide rows of dark-navy horizontal ribbon windows across front facade (Photos 2 & 6!)
    for (const wy of [7.1, 11.4]) {
      for (let wi = -2; wi <= 2; wi++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.75, 0.28), blueWinMat)
        win.position.set(wi * 9.0, wy, hallZ + 14.05); sports.add(win)
      }
    }
    // Large centered signboard: SPORTS COMPLEX THATTA + gold sports emblem below!
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.2), new THREE.MeshBasicMaterial({ map: sportsSignTex }))
    sign.position.set(0, 9.35, hallZ + 14.18); sports.add(sign)
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.6, 0.2, 8), goldMat)
    emblem.rotation.x = Math.PI / 2; emblem.position.set(0, 8.05, hallZ + 14.2); sports.add(emblem)

    // 5 iconic curved barrel-vault roof arches with sage trim & blue lunette clerestory windows!
    for (let i = -2; i <= 2; i++) {
      const vx = i * 9.4
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(4.7, 4.7, 28.6, 18, 1, false, 0, Math.PI), vaultMat)
      vault.rotation.z = Math.PI / 2; vault.rotation.y = Math.PI / 2
      vault.position.set(vx, 13.4, hallZ); vault.castShadow = true; sports.add(vault)
      // Front arched sage-green trim border + recessed blue lunette window
      const trim = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.34, 6, 18, Math.PI), sageTrimMat)
      trim.position.set(vx, 13.4, hallZ + 14.3); sports.add(trim)
      const lunette = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 0.28), blueWinMat)
      lunette.position.set(vx, 14.8, hallZ + 14.15); sports.add(lunette)
    }

    // --- 3. WIDER PROTRUDING GROUND-FLOOR PODIUM & ROOFTOP TERRACE (Photos 2, 3, 5, 6!) ---
    const podW = 56, podD = 9.6, podZ = hallZ + 18.6
    const podium = new THREE.Mesh(new THREE.BoxGeometry(podW, 4.9, podD), new THREE.MeshStandardMaterial({ color: '#9c6e66', roughness: 0.86 }))
    podium.position.set(0, 2.45, podZ); podium.castShadow = podium.receiveShadow = true; sports.add(podium)
    // Dark-green horizontal base plinth stripe
    const plinthStripe = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.16, 0.72, podD + 0.16), darkGreenTrim)
    plinthStripe.position.set(0, 0.45, podZ); sports.add(plinthStripe)
    // Rooftop terrace slab + steel railing + miniature Pakistani flags!
    const tSlab = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.6, 0.35, podD + 0.6), apronMat)
    tSlab.position.set(0, 5.0, podZ); tSlab.receiveShadow = true; sports.add(tSlab)
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.4, 0.12, 0.12), steelMat)
    railTop.position.set(0, 6.05, podZ + podD / 2 + 0.1); sports.add(railTop)
    for (let rx = -podW / 2; rx <= podW / 2; rx += 4.0) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.05, 5), steelMat)
      rp.position.set(rx, 5.52, podZ + podD / 2 + 0.1); sports.add(rp)
    }
    const miniFlags: THREE.Object3D[] = []
    for (const fx of [-22, -14, -6, 6, 14, 22]) {
      const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.8, 5), whiteMat)
      mp.position.set(fx, 5.95, podZ + podD / 2 + 0.1); sports.add(mp)
      const mf = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.52), pakFlagMat)
      mf.position.set(fx + 0.4, 6.55, podZ + podD / 2 + 0.1); sports.add(mf)
      miniFlags.push(mf)
    }
    // Deep recessed central maroon double doors + MULTIPURPOSE SPORT HALL fascia sign + flanking AC units!
    const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.6, 0.5), maroonDoorMat)
    entryDoor.position.set(0, 1.85, podZ + podD / 2 - 0.12); sports.add(entryDoor)
    const multiSign = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 1.05), new THREE.MeshBasicMaterial({ map: multiSignTex }))
    multiSign.position.set(0, 4.2, podZ + podD / 2 + 0.18); sports.add(multiSign)
    for (const wx of [-22, -16, -11, 11, 16, 22]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.25, 0.2), blueWinMat)
      sw.position.set(wx, 2.75, podZ + podD / 2 + 0.06); sports.add(sw)
    }
    for (const acX of [-6.8, 6.8]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.42), plainWallMat)
      ac.position.set(acX, 3.65, podZ + podD / 2 + 0.24); sports.add(ac)
    }

    // --- 4. PARKED WHITE HIACE VAN, GUARDHOUSE & LUSH TREES (Photos 1, 2, 3, 5, 6!) ---
    const van = new THREE.Group()
    van.position.set(-29.5, 0.22, 6.5)
    van.rotation.y = 0.08
    const vBody = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.05, 5.1), new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.38 }))
    vBody.position.y = 1.38; vBody.castShadow = true; van.add(vBody)
    const vWin = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.72, 3.4), blueWinMat)
    vWin.position.set(0, 1.82, 0.2); van.add(vWin)
    sports.add(van)

    // Small brick guardhouse right beside main highway entrance gate (Photo 1!)
    const guard = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 5.6), new THREE.MeshStandardMaterial({ color: '#a87d6d', roughness: 0.92 }))
    guard.position.set(-34, 1.9, 27); guard.castShadow = true; sports.add(guard)

    // Row of lush green leafy trees along left side + dense cluster at right front corner (Photos 2, 3, 6!)
    const addSCtree = (tx: number, tz: number, sc = 1) => {
      const tr = new THREE.Group()
      tr.position.set(tx, 0.2, tz)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.3 * sc, 3.2 * sc, 6), new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.94 }))
      trunk.position.y = 1.6 * sc; tr.add(trunk)
      const lm = new THREE.MeshStandardMaterial({ color: '#3b6629', roughness: 0.9 })
      for (const [px, py, pz, pr] of [[0, 4.4, 0, 2.5], [1.4, 3.7, 0.7, 1.9], [-1.3, 3.6, -0.6, 1.8]] as [number, number, number, number][]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(pr * sc, 9, 7), lm)
        puff.position.set(px * sc, py * sc, pz * sc); puff.castShadow = true; tr.add(puff)
      }
      sports.add(tr)
    }
    for (let i = 0; i < 6; i++) addSCtree(-35.5, -18 + i * 7.2, 0.92 + (i % 2) * 0.16)
    for (const [tx, tz, ts] of [[24, 12, 1.35], [29, 14, 1.25], [33, 18, 1.15], [20, 16, 1.05]] as [number, number, number][]) {
      addSCtree(tx, tz, ts)
    }

    // --- 5. WHITEWASHED PAINTED COMPOUND PERIMETER WALL (Photos 1, 2, 4!) ---
    const frontWallL = new THREE.Mesh(new THREE.BoxGeometry(108, 3.2, 0.65), wallMat)
    frontWallL.position.set(-86, 1.6, 30.5); sports.add(frontWallL)
    const frontWallR = new THREE.Mesh(new THREE.BoxGeometry(44, 3.2, 0.65), wallMat)
    frontWallR.position.set(16, 1.6, 30.5); sports.add(frontWallR)
    const backWallSC = new THREE.Mesh(new THREE.BoxGeometry(188, 3.0, 0.65), plainWallMat)
    backWallSC.position.set(-46, 1.5, -44); sports.add(backWallSC)
    const westWallSC = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.0, 75), plainWallMat)
    westWallSC.position.set(-140, 1.5, -6.5); sports.add(westWallSC)
    const eastWallSC = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.0, 75), plainWallMat)
    eastWallSC.position.set(38, 1.5, -6.5); sports.add(eastWallSC)

    // Open entrance gate columns along front wall
    for (const gx of [-32, -6]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.2, 1.4), plainWallMat)
      col.position.set(gx, 2.1, 30.5); sports.add(col)
    }

    // --- 6. HUGE ADJACENT 400m DIRT ATHLETICS TRACK & FOOTBALL PITCH (Photo 7: fc552d66.jpg!) ---
    const stadium = new THREE.Group()
    stadium.position.set(-88, 0.06, -6)
    // Outer terracotta-ochre oval running track
    const outerTrack = new THREE.Mesh(new THREE.CylinderGeometry(31, 31, 0.14, 40), trackClayMat)
    outerTrack.scale.set(1.58, 1, 1.0); outerTrack.receiveShadow = true; stadium.add(outerTrack)
    // White stone inner curb border + dusty pale clay football infield
    const curbRing = new THREE.Mesh(new THREE.RingGeometry(24.2, 24.8, 40), plainWallMat)
    curbRing.rotation.x = -Math.PI / 2; curbRing.scale.set(1.62, 1.0, 1); curbRing.position.y = 0.09; stadium.add(curbRing)
    const infield = new THREE.Mesh(new THREE.CylinderGeometry(24.2, 24.2, 0.16, 40), pitchClayMat)
    infield.scale.set(1.62, 1, 1.0); infield.receiveShadow = true; stadium.add(infield)
    // Two white-and-black painted steel football goalposts facing each other down the pitch!
    for (const gx of [-28, 28]) {
      const g = new THREE.Group()
      g.position.set(gx, 0.1, 0)
      g.rotation.y = Math.PI / 2
      for (const px of [-3.6, 3.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.5, 6), whiteMat)
        post.position.set(px, 1.25, 0); g.add(post)
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 7.3, 6), whiteMat)
      bar.rotation.z = Math.PI / 2; bar.position.set(0, 2.5, 0); g.add(bar)
      stadium.add(g)
    }
    sports.add(stadium)

    // --- 7. REAR REFLECTIVE FISH/MARSH POND GRID + ROADSIDE GREEN POND + FUEL STATION (Photos 1, 3, 5!) ---
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const pond = new THREE.Mesh(new THREE.PlaneGeometry(38, 24), pondMat)
        pond.rotation.x = -Math.PI / 2
        pond.position.set(-100 + c * 46, 0.08, -68 - r * 32)
        sports.add(pond)
      }
    }
    // Shallow green-brown roadside pond inside right front corner (Photo 1!)
    const frontPond = new THREE.Mesh(new THREE.PlaneGeometry(42, 22), new THREE.MeshStandardMaterial({ color: '#4c5f48', roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.86 }))
    frontPond.rotation.x = -Math.PI / 2
    frontPond.position.set(60, 0.07, 14)
    sports.add(frontPond)

    // Roadside orange-and-red petrol/fuel station canopy east of Sports Complex (Photos 3 & 5!)
    const fuel = new THREE.Group()
    fuel.position.set(66, 0.1, -18)
    const fCanopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.9, 11), new THREE.MeshStandardMaterial({ color: '#f06e24', roughness: 0.45 }))
    fCanopy.position.y = 5.2; fCanopy.castShadow = true; fuel.add(fCanopy)
    const fTrim = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.45, 11.2), plainWallMat)
    fTrim.position.y = 4.65; fuel.add(fTrim)
    for (const px of [-5.8, 5.8]) for (const pz of [-3.6, 3.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 5.0, 8), plainWallMat)
      p.position.set(px, 2.5, pz); fuel.add(p)
    }
    sports.add(fuel)

    animHooks.push((t: number) => {
      mainFlag.rotation.y = Math.sin(t * 2.5) * 0.16
      miniFlags.forEach((f, i) => { f.rotation.y = Math.sin(t * 3.0 + i * 0.7) * 0.2 })
    })

    group.add(sports)
    models.push(sports)
    }
  }

  // 3. EXACT UNESCO MAKLI NECROPOLIS GRAVE FIELD
  const makliInfo = world.info.landmarks['Makli Necropolis']
  if (makliInfo && makliInfo.rect.length > 3) {
    const poly = makliInfo.rect
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const [px, pz] of poly) {
      if (px < minX) minX = px; if (px > maxX) maxX = px
      if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz
    }
    const gPositions: THREE.Vector3[] = []
    const cPositions: THREE.Vector3[] = []
    let seed = 4219
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
    for (let attempt = 0; attempt < 3600 && gPositions.length < 950; attempt++) {
      const x = minX + rand() * (maxX - minX)
      const z = minZ + rand() * (maxZ - minZ)
      if (!insidePoly(x, z, poly)) continue
      const tooClose = ['Jam Nizamuddin II', 'Jam Mubarak Khan', 'Diwan Shurfa Khan', 'Mirza Isa Khan Tarkhan', 'Mirza Jani Tarkhan']
        .some((k) => {
          const t = world.info.landmarks[k]?.centre
          return t && Math.hypot(x - t[0], z - t[1]) < (k === 'Mirza Isa Khan Tarkhan' ? 68 : 34)
        })
      if (tooClose) continue
      gPositions.push(new THREE.Vector3(x, world.ground(x, z), z))
      if (cPositions.length < 48 && rand() < 0.06) cPositions.push(new THREE.Vector3(x, world.ground(x, z), z))
    }
    // Stepped carved sandstone Makli cenotaphs (exact Photo 8: lower plinth + stepped middle + rounded top!)
    const gBase = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, 0.55, 3.8), honeyMat, gPositions.length)
    const gMid = new THREE.InstancedMesh(new THREE.BoxGeometry(1.45, 0.65, 3.1), rosetteMat, gPositions.length)
    const gTop = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.5, 2.55), stoneMat, gPositions.length)
    gBase.castShadow = gBase.receiveShadow = true
    gMid.castShadow = true
    const dummy = new THREE.Object3D()
    gPositions.forEach((p, idx) => {
      const s = 0.78 + (idx % 5) * 0.14
      const yaw = ((idx * 17) % 10 - 5) * 0.03
      dummy.position.set(p.x, p.y + 0.27 * s, p.z); dummy.rotation.set(0, yaw, 0); dummy.scale.set(s, s, s); dummy.updateMatrix()
      gBase.setMatrixAt(idx, dummy.matrix)
      dummy.position.set(p.x, p.y + 0.85 * s, p.z); dummy.updateMatrix()
      gMid.setMatrixAt(idx, dummy.matrix)
      dummy.position.set(p.x, p.y + 1.42 * s, p.z); dummy.updateMatrix()
      gTop.setMatrixAt(idx, dummy.matrix)
    })
    group.add(gBase, gMid, gTop)

    // Shallow gleaming Makli escarpment salt-marsh lakes seen in aerial drone Photos 1, 4 & 6!
    const edgeLakeMat = makeWaterMaterial({ shallow: '#6f9aa3', deep: '#3c5d69', opacity: 0.86, waveScale: 0.08, speed: 0.7, edgeFade: 0.16, circular: true })
    const isaPos = world.info.landmarks['Mirza Isa Khan Tarkhan']?.centre
    if (isaPos) {
      const eastLake = new THREE.Mesh(new THREE.CircleGeometry(145, 36), edgeLakeMat)
      eastLake.rotation.x = -Math.PI / 2
      eastLake.scale.set(1.1, 2.2, 1)
      eastLake.position.set(isaPos[0] + 210, Math.min(world.ground(isaPos[0] + 210, isaPos[1]), 11.5), isaPos[1] + 15)
      group.add(eastLake)
      // Iconic shallow pink salt-pan pond beside the dark marsh (exact Photo 4: d5efec5a.webp!)
      const pinkPan = new THREE.Mesh(new THREE.CircleGeometry(64, 28), makeWaterMaterial({ shallow: '#c4837c', deep: '#8a524e', opacity: 0.82, waveScale: 0.1, speed: 0.5, edgeFade: 0.18, circular: true }))
      pinkPan.rotation.x = -Math.PI / 2
      pinkPan.scale.set(1.3, 0.85, 1)
      pinkPan.position.set(isaPos[0] + 225, Math.min(world.ground(isaPos[0] + 225, isaPos[1] - 190), 11.2), isaPos[1] - 190)
      group.add(pinkPan)
    }
    if (cPositions.length) {
      const chPillar = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.6, 2.8, 4.4, 6), stoneMat, cPositions.length)
      const chCap = new THREE.InstancedMesh(new THREE.SphereGeometry(2.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), carvedMat, cPositions.length)
      cPositions.forEach((p, idx) => {
        dummy.position.set(p.x, p.y + 2.2, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix()
        chPillar.setMatrixAt(idx, dummy.matrix)
        dummy.position.set(p.x, p.y + 4.4, p.z); dummy.updateMatrix()
        chCap.setMatrixAt(idx, dummy.matrix)
      })
      group.add(chPillar, chCap)
    }
  }

  // 4. DOOLAH DARYA KHAN BRIDGE (Thatta–Sujawal Bridge over the Indus River)
  // Rebuilt from user photos: haunched concrete box-girder spans, massive tapered river piers
  // with flared caps & pile-cap plinths, 4-lane divided asphalt deck, yellow-black striped Jersey
  // barriers, double-arm streetlights, entrance gantries, sandy shoals & moving traffic.
  const bInfo = world.info.landmarks['Thatta–Sujawal Bridge']
  if (bInfo) {
    const [bx0, bz0] = bInfo.centre
    // Center directly over the real 3.0 m Indus River channel (dx=+400..+1300 from original marker!)
    const bx = bx0 + 480
    const bz = bz0
    const riverY = 3.05
    const deckY = 17.8 // Clean highway height above Indus floodwaters
    const spanLen = 1440 // 24 × 60 m haunched main spans across river + banks
    const rampLen = 200  // Sloped paved approach ramps at west & east embankments
    const width = 20.4   // Full 4-lane divided highway deck

    const bridge = new THREE.Group()
    bridge.name = 'Doolah Darya Khan Bridge'
    bridge.position.set(bx, 0, bz)
    bridge.rotation.y = Math.PI / 2 // Align bridge local +Z straight east (+X world) across Indus!

    // --- Photo-matched procedural textures ---
    const roadTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#383d42'
      ctx.fillRect(0, 0, s, s)
      // Subtle tire-wear tracks & aggregate grain
      for (let i = 0; i < 600; i++) {
        const g = 50 + (i % 18)
        ctx.fillStyle = `rgba(${g},${g + 2},${g + 4},0.28)`
        ctx.fillRect((i * 37) % s, (i * 53) % s, 3, 6)
      }
      // Solid outer white shoulder stripes
      ctx.fillStyle = '#eceef0'
      ctx.fillRect(10, 0, 5, s)
      ctx.fillRect(s - 15, 0, 5, s)
      // Solid inner yellow median shoulders
      ctx.fillStyle = '#e8b92e'
      ctx.fillRect(s / 2 - 14, 0, 4, s)
      ctx.fillRect(s / 2 + 10, 0, 4, s)
      // Dashed white lane dividers (2 lanes each side!)
      ctx.fillStyle = '#f0f2f4'
      for (let y = 0; y < s; y += 64) {
        ctx.fillRect(s * 0.25 - 2, y + 6, 4, 30)
        ctx.fillRect(s * 0.75 - 2, y + 6, 4, 30)
      }
    }, 256, 1, 24)

    const hazardBarrierTex = canvasTex((ctx, s) => {
      const stripes = 8
      const w = s / stripes
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#f0b81c' : '#202326'
        ctx.fillRect(i * w, 0, w, s)
      }
      // Concrete cap wear tint
      const g = ctx.createLinearGradient(0, 0, 0, s)
      g.addColorStop(0, 'rgba(255,255,255,0.14)')
      g.addColorStop(1, 'rgba(0,0,0,0.22)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, s, s)
    }, 256, 52, 1)

    const concPierTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#c4beb2'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 160; i++) {
        const shade = 165 + (i % 35)
        ctx.fillStyle = `rgba(${shade},${shade - 4},${shade - 12},0.25)`
        ctx.fillRect((i * 41) % s, (i * 19) % s, 14, 28)
      }
      // Darkened wet waterline base
      const wg = ctx.createLinearGradient(0, s * 0.7, 0, s)
      wg.addColorStop(0, 'rgba(70,66,54,0)')
      wg.addColorStop(1, 'rgba(58,56,46,0.58)')
      ctx.fillStyle = wg
      ctx.fillRect(0, 0, s, s)
    }, 256, 2, 1)

    const riverWaterTex = canvasTex((ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, 0)
      grad.addColorStop(0, '#3a8f9a')
      grad.addColorStop(0.5, '#257c8f')
      grad.addColorStop(1, '#3a8f9a')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 360; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(210,245,248,0.18)' : 'rgba(14,62,74,0.18)'
        ctx.fillRect((i * 71) % s, (i * 29) % s, 26, 2)
      }
    }, 256, 6, 6)

    const gantrySignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#0e4c8a'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 10
      ctx.strokeRect(10, 10, s - 20, s - 20)
      ctx.fillStyle = '#ffd147'
      ctx.font = 'bold 34px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('DOOLAH DARYA KHAN', s / 2, s * 0.43)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 28px system-ui, sans-serif'
      ctx.fillText('BRIDGE · THATTA — SUJAWAL', s / 2, s * 0.74)
    }, 512, 1, 1)

    const concMat = new THREE.MeshStandardMaterial({ map: concPierTex, roughness: 0.88 })
    const lightConcMat = new THREE.MeshStandardMaterial({ color: '#d8d2c7', roughness: 0.84 })
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88 })
    const barrierMat = new THREE.MeshStandardMaterial({ map: hazardBarrierTex, roughness: 0.78 })
    const galvMat = new THREE.MeshStandardMaterial({ color: '#8f9aa3', roughness: 0.38, metalness: 0.62 })
    const riverMat = makeWaterMaterial({ shallow: '#3996a1', deep: '#175a6b', opacity: 0.84, waveScale: 0.06, speed: 1.05, edgeFade: 0.12 })

    // --- 1. Shimmering Indus River water channel & sandy braided shoals (Photos 1 & 4!) ---
    const riverSheet = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1060), riverMat)
    riverSheet.rotation.x = -Math.PI / 2
    riverSheet.position.set(0, riverY + 0.06, 20)
    riverSheet.receiveShadow = true
    bridge.add(riverSheet)

    const shoalMat = new THREE.MeshStandardMaterial({ color: '#d2be96', roughness: 0.96 })
    const scrubMat = new THREE.MeshStandardMaterial({ color: '#4d6f32', roughness: 0.92 })
    const shoals: [number, number, number, number][] = [
      [-140, -340, 120, 48],
      [190, -280, 95, 40],
      [-210, 460, 110, 56],
      [160, 510, 88, 36],
    ]
    shoals.forEach(([sx, sz, rx, rz], idx) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(rx * 0.65, rx, 1.4, 18), shoalMat)
      bar.scale.set(1, 1, rz / rx)
      bar.position.set(sx, riverY - 0.1, sz)
      bar.receiveShadow = true
      bridge.add(bar)
      for (let b = 0; b < 8; b++) {
        const ang = (b / 8) * Math.PI * 2 + idx
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6 + (b % 3) * 0.9, 0), scrubMat)
        bush.position.set(sx + Math.cos(ang) * rx * 0.35, riverY + 1.0, sz + Math.sin(ang) * rz * 0.35)
        bush.scale.set(1.2, 0.7, 1.1)
        bridge.add(bush)
      }
    })

    // --- 2–6. Main deck, barriers, haunched girders, piers, streetlights & approach ramps ---
    if (extraGlbs?.bridge) {
      bridge.add(prepGlb(extraGlbs.bridge))
      void concMat; void lightConcMat; void roadMat; void barrierMat
    } else {
    // --- 2. Main 4-lane divided deck + yellow-black Jersey median & outer parapets ---
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 1.35, spanLen), roadMat)
    deck.position.y = deckY
    deck.castShadow = deck.receiveShadow = true
    bridge.add(deck)

    // Side concrete overhanging cornices (crisp edge line seen in Photo 4!)
    for (const s of [-1, 1]) {
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, spanLen), lightConcMat)
      cornice.position.set(s * (width / 2 + 0.25), deckY - 0.3, 0)
      bridge.add(cornice)
      // Yellow-black striped Jersey parapet wall (Photo 2!)
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.15, spanLen), barrierMat)
      parapet.position.set(s * (width / 2 + 0.05), deckY + 1.15, 0)
      parapet.castShadow = true
      bridge.add(parapet)
      // Top white concrete railing bar
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, spanLen), lightConcMat)
      rail.position.set(s * (width / 2 + 0.05), deckY + 1.98, 0)
      bridge.add(rail)
    }

    // Slotted vertical balustrade posts along both edges (Photo 1 signature look!)
    const postCountPerSide = Math.floor(spanLen / 6)
    const railPosts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.75, 0.28), lightConcMat, postCountPerSide * 2)
    const dummy = new THREE.Object3D()
    for (let i = 0; i < postCountPerSide; i++) {
      const pz = -spanLen / 2 + 3 + i * 6
      dummy.position.set(-(width / 2 + 0.05), deckY + 1.72, pz); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix()
      railPosts.setMatrixAt(i * 2, dummy.matrix)
      dummy.position.set(width / 2 + 0.05, deckY + 1.72, pz); dummy.updateMatrix()
      railPosts.setMatrixAt(i * 2 + 1, dummy.matrix)
    }
    bridge.add(railPosts)

    // Central yellow-black striped median Jersey barrier (Photo 2!)
    const median = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.25, spanLen), barrierMat)
    median.position.set(0, deckY + 1.15, 0)
    median.castShadow = true
    bridge.add(median)

    // --- 3. Haunched concrete box-girder underside (smooth arch between every 60 m pier — Photos 1 & 4!) ---
    const spanStep = 60
    const spanCount = Math.round(spanLen / spanStep)
    const archShape = new THREE.Shape()
    archShape.moveTo(-spanStep / 2, 0)
    archShape.lineTo(spanStep / 2, 0)
    archShape.lineTo(spanStep / 2, -5.6)
    // Parabolic arch underside rising cleanly to -1.7 m at mid-span
    archShape.quadraticCurveTo(0, 1.8, -spanStep / 2, -5.6)
    archShape.closePath()
    const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: width - 3.6, bevelEnabled: false })
    archGeo.rotateY(Math.PI / 2)
    archGeo.translate(-(width - 3.6) / 2, deckY - 0.68, 0)
    const girders = new THREE.InstancedMesh(archGeo, concMat, spanCount)
    girders.castShadow = girders.receiveShadow = true
    for (let i = 0; i < spanCount; i++) {
      const sz = -spanLen / 2 + spanStep / 2 + i * spanStep
      dummy.position.set(0, 0, sz)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      girders.setMatrixAt(i, dummy.matrix)
    }
    bridge.add(girders)

    // --- 4. Massive tapered concrete piers, flared hammerhead caps & pile-cap plinths in water ---
    const pierCount = spanCount + 1
    const pierShaftH = deckY - 3.4
    const pierShafts = new THREE.InstancedMesh(new THREE.BoxGeometry(10.8, pierShaftH, 3.1), concMat, pierCount)
    const pierCaps = new THREE.InstancedMesh(new THREE.BoxGeometry(15.2, 1.65, 4.4), lightConcMat, pierCount)
    const pileCaps = new THREE.InstancedMesh(new THREE.BoxGeometry(13.6, 2.2, 6.2), concMat, pierCount)
    const foamGeo = new THREE.RingGeometry(6.8, 8.6, 18)
    const foamMat = new THREE.MeshBasicMaterial({ color: '#ebf6f6', transparent: true, opacity: 0.34, side: THREE.DoubleSide })
    const foams = new THREE.InstancedMesh(foamGeo, foamMat, pierCount)
    pierShafts.castShadow = pierShafts.receiveShadow = true
    pierCaps.castShadow = true
    for (let i = 0; i < pierCount; i++) {
      const pz = -spanLen / 2 + i * spanStep
      dummy.position.set(0, riverY + pierShaftH / 2 - 1.2, pz); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix()
      pierShafts.setMatrixAt(i, dummy.matrix)
      dummy.position.set(0, deckY - 6.4, pz); dummy.updateMatrix()
      pierCaps.setMatrixAt(i, dummy.matrix)
      dummy.position.set(0, riverY + 0.35, pz); dummy.updateMatrix()
      pileCaps.setMatrixAt(i, dummy.matrix)
      dummy.position.set(0, riverY + 0.1, pz); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.set(1.15, 0.65, 1); dummy.updateMatrix()
      foams.setMatrixAt(i, dummy.matrix)
    }
    bridge.add(pierShafts, pierCaps, pileCaps, foams)

    // --- 5. Double-arm galvanized median streetlights (Photo 2 & Photo 4!) ---
    const lightStep = 48
    const lightCount = Math.floor(spanLen / lightStep)
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fff3cf' })
    for (let i = 0; i < lightCount; i++) {
      const lz = -spanLen / 2 + 24 + i * lightStep
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 8.8, 6), galvMat)
      pole.position.set(0, deckY + 5.1, lz)
      bridge.add(pole)
      const arm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.14), galvMat)
      arm.position.set(0, deckY + 9.45, lz)
      bridge.add(arm)
      for (const s of [-1, 1]) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.36), lampMat)
        bulb.position.set(s * 2.55, deckY + 9.32, lz)
        bridge.add(bulb)
      }
    }

    // --- 6. Sloped paved approach ramps linking cleanly down to West (Thatta) & East (Sujawal) banks ---
    const westGroundY = 9.4
    const eastGroundY = 5.2
    const addApproachRamp = (dir: -1 | 1, bankY: number) => {
      const rise = deckY - bankY
      const slopeLen = Math.hypot(rampLen, rise)
      const pitch = Math.atan2(rise, rampLen) * dir
      const ramp = new THREE.Group()
      ramp.position.set(0, (deckY + bankY) / 2, dir * (spanLen / 2 + rampLen / 2))
      ramp.rotation.x = pitch
      const rDeck = new THREE.Mesh(new THREE.BoxGeometry(width, 1.4, slopeLen + 2), roadMat)
      rDeck.castShadow = rDeck.receiveShadow = true
      ramp.add(rDeck)
      const rMed = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.25, slopeLen), barrierMat)
      rMed.position.y = 1.15
      ramp.add(rMed)
      for (const s of [-1, 1]) {
        const rPar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.15, slopeLen), barrierMat)
        rPar.position.set(s * (width / 2 + 0.05), 1.15, 0)
        ramp.add(rPar)
      }
      // Solid concrete/earth embankment fill underneath ramp
      const fill = new THREE.Mesh(new THREE.BoxGeometry(width + 3, rise + 4, slopeLen * 0.92), concMat)
      fill.position.y = -(rise / 2 + 2.1)
      ramp.add(fill)
      bridge.add(ramp)
    }
    addApproachRamp(-1, westGroundY)
    addApproachRamp(1, eastGroundY)
    }

    // --- 7. Overhead blue/white highway entrance gantry signboards on both ends ---
    for (const dir of [-1, 1]) {
      const gz = dir * (spanLen / 2 - 4)
      for (const s of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 9.6, 8), galvMat)
        col.position.set(s * (width / 2 + 0.8), deckY + 4.8, gz)
        bridge.add(col)
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(width + 2.2, 0.75, 0.75), galvMat)
      truss.position.set(0, deckY + 9.2, gz)
      bridge.add(truss)
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(15.2, 3.0, 0.28),
        new THREE.MeshBasicMaterial({ map: gantrySignTex })
      )
      board.position.set(0, deckY + 9.2, gz + dir * 0.35)
      if (dir === -1) board.rotation.y = Math.PI
      bridge.add(board)
    }

    // --- 8. Animated highway vehicles crossing both carriageways (cars, white vans, Sindhi trucks!) ---
    const trafficUnits: { mesh: THREE.Group; laneX: number; speed: number; offset: number; dir: 1 | -1 }[] = []
    const vehColors = ['#f0f2f5', '#2a78c2', '#d94545', '#f2b824', '#1d9e8f', '#dfe3e8', '#c45b2d']
    for (let i = 0; i < 16; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1
      const inner = i % 4 < 2
      const laneX = dir * (inner ? 2.8 : 6.6)
      const isTruck = i % 5 === 0
      const v = new THREE.Group()
      const l = isTruck ? 8.8 : 4.4
      const w = isTruck ? 2.4 : 1.85
      const h = isTruck ? 3.0 : 1.55
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, l),
        new THREE.MeshStandardMaterial({ color: isTruck ? '#1e8c78' : vehColors[i % vehColors.length], roughness: 0.42 })
      )
      body.position.y = h / 2 + 0.35
      body.castShadow = true
      v.add(body)
      if (isTruck) {
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.94, 0.75, 1.9),
          new THREE.MeshStandardMaterial({ color: '#f29f1f', roughness: 0.5 })
        )
        crown.position.set(0, h + 0.55, l / 2 - 1.1)
        v.add(crown)
      }
      v.position.set(laneX, deckY + 0.68, 0)
      if (dir === -1) v.rotation.y = Math.PI
      bridge.add(v)
      trafficUnits.push({
        mesh: v,
        laneX,
        speed: (isTruck ? 14 : 24 + (i % 3) * 5) * dir,
        offset: (i / 16) * spanLen - spanLen / 2,
        dir,
      })
    }

    animHooks.push((t: number) => {
      riverWaterTex.offset.x = (t * 0.014) % 1
      riverWaterTex.offset.y = (t * 0.008) % 1
      const half = spanLen / 2
      for (const u of trafficUnits) {
        let z = ((u.offset + u.speed * t + half) % spanLen)
        if (z < 0) z += spanLen
        u.mesh.position.z = z - half
      }
    })

    group.add(bridge)
    models.push(bridge)
  }

  // 5. KEENJHAR LAKE — STDC Resort, Picnic Beach, Bund, Reed Islets & Noori Jam Tamachi Mazhaar
  // Built directly from the 7 reference photos & Season 2025 aerial/shoreline video frames.
  {
    // Shared photo-matched procedural textures for Keenjhar
    const waterRipplesTex = canvasTex((ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, 0)
      grad.addColorStop(0, '#49c7b5')
      grad.addColorStop(0.35, '#1ea2a6')
      grad.addColorStop(0.7, '#157690')
      grad.addColorStop(1, '#125a7a')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 420; i++) {
        const y = ((i * 37) % s)
        const x = ((i * 73) % s)
        const w = 18 + (i % 5) * 9
        ctx.fillStyle = i % 3 === 0 ? 'rgba(220,255,250,0.22)' : 'rgba(8,70,86,0.18)'
        ctx.fillRect(x, y, w, 1.8)
      }
    }, 256, 4, 4)

    const seafoamWallTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#55b5a8'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 180; i++) {
        const x = (i * 53) % s
        const y = (i * 29) % s
        const w = 10 + (i % 7) * 8
        const h = 4 + (i % 5) * 5
        ctx.fillStyle = i % 5 === 0 ? 'rgba(228,236,225,0.42)' : i % 4 === 0 ? 'rgba(72,188,62,0.28)' : 'rgba(26,95,90,0.14)'
        ctx.fillRect(x, y, w, h)
      }
      // Subtle weathered bottom band
      const bg = ctx.createLinearGradient(0, s * 0.72, 0, s)
      bg.addColorStop(0, 'rgba(130,115,92,0)')
      bg.addColorStop(1, 'rgba(130,115,92,0.45)')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, s, s)
    }, 256, 3, 1)

    const weatheredStoneTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#c8bca6'
      ctx.fillRect(0, 0, s, s)
      for (let r = 0; r < 16; r++) {
        const y = r * 16
        const off = (r % 2) * 18
        for (let c = -1; c < 10; c++) {
          const d = ((r * 13 + c * 17) & 15) - 8
          ctx.fillStyle = `rgb(${182 + d}, ${166 + d}, ${140 + d})`
          ctx.fillRect(c * 32 + off + 1, y + 1, 30, 14)
        }
      }
      const wg = ctx.createLinearGradient(0, s * 0.65, 0, s)
      wg.addColorStop(0, 'rgba(72,62,40,0)')
      wg.addColorStop(1, 'rgba(65,58,36,0.58)')
      ctx.fillStyle = wg
      ctx.fillRect(0, 0, s, s)
    }, 256, 3, 1)

    const chadarTex = (base: string, stripe: string) =>
      canvasTex((ctx, s) => {
        ctx.fillStyle = base
        ctx.fillRect(0, 0, s, s)
        ctx.strokeStyle = stripe
        ctx.lineWidth = 10
        ctx.strokeRect(18, 18, s - 36, s - 36)
        ctx.lineWidth = 4
        ctx.strokeRect(36, 36, s - 72, s - 72)
        ctx.fillStyle = stripe
        ctx.beginPath()
        ctx.arc(s / 2, s / 2, 22, 0, Math.PI * 2)
        ctx.fill()
      }, 128, 1, 1)

    const sandMat = new THREE.MeshStandardMaterial({ color: '#dbc497', roughness: 0.96 })
    const wetSandMat = new THREE.MeshStandardMaterial({ color: '#ab946c', roughness: 0.72 })
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#4d9236', roughness: 0.92 })
    const concDeckMat = new THREE.MeshStandardMaterial({ color: '#ddd8ce', roughness: 0.85 })
    const riprapMat = new THREE.MeshStandardMaterial({ color: '#cbb996', roughness: 0.95 })
    const woodPostMat = new THREE.MeshStandardMaterial({ color: '#7a5837', roughness: 0.92 })
    const reedMat = new THREE.MeshStandardMaterial({ color: '#bca062', roughness: 0.96 })
    const bushMat = new THREE.MeshStandardMaterial({ color: '#4f7a32', roughness: 0.9 })
    const darkTreeMat = new THREE.MeshStandardMaterial({ color: '#336b2c', roughness: 0.88 })
    const oliveTreeMat = new THREE.MeshStandardMaterial({ color: '#587842', roughness: 0.9 })
    const whitePaintMat = new THREE.MeshStandardMaterial({ color: '#f3f1eb', roughness: 0.75 })
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: '#213540', roughness: 0.25, metalness: 0.35 })
    const poolWaterMat = new THREE.MeshStandardMaterial({ color: '#25b5e8', roughness: 0.14, metalness: 0.18 })
    const blackRubberMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.82 })
    const aquaShallowMat = makeWaterMaterial({ shallow: '#42cbb8', deep: '#126d85', opacity: 0.84, waveScale: 0.09, speed: 0.92, edgeFade: 0.14 })

    /** Builds a realistic painted Sindhi wooden motorized boat (matches Noori drone shot & video frames!) */
    const addKeenjharBoat = (
      parent: THREE.Group,
      x: number,
      y: number,
      z: number,
      yaw: number,
      hullColor: string,
      seatColor: string,
      length = 8.4,
      width = 2.05,
      motorized = true
    ): THREE.Group => {
      const boat = new THREE.Group()
      boat.position.set(x, y, z)
      boat.rotation.y = yaw

      const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.48 })
      const innerMat = new THREE.MeshStandardMaterial({ color: '#e9f6f4', roughness: 0.7 })
      const seatMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.55 })

      // Pointed wooden boat shape extruded vertically
      const shape = new THREE.Shape()
      const hl = length / 2
      const hw = width / 2
      shape.moveTo(0, hl) // bow
      shape.quadraticCurveTo(hw * 1.05, hl * 0.45, hw, -hl * 0.15)
      shape.lineTo(hw * 0.82, -hl) // stern right
      shape.lineTo(-hw * 0.82, -hl) // stern left
      shape.lineTo(-hw, -hl * 0.15)
      shape.quadraticCurveTo(-hw * 1.05, hl * 0.45, 0, hl)

      const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.62, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2 })
      hullGeo.rotateX(Math.PI / 2)
      const hull = new THREE.Mesh(hullGeo, hullMat)
      hull.position.y = 0.56
      hull.castShadow = hull.receiveShadow = true
      boat.add(hull)

      // Recessed inner deck floor
      const deck = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.1, length * 0.68), innerMat)
      deck.position.set(0, 0.34, -length * 0.05)
      boat.add(deck)

      // Gunwale side rails
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, length * 0.76), hullMat)
        rail.position.set(s * hw * 0.82, 0.68, -length * 0.06)
        boat.add(rail)
      }

      // Row of curved bench seats across the hull
      const seatCount = Math.max(3, Math.floor(length / 2.0))
      for (let i = 0; i < seatCount; i++) {
        const sz = -hl * 0.58 + (i / (seatCount - 1)) * length * 0.58
        const bench = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 0.12, 0.48), seatMat)
        bench.position.set(0, 0.54, sz)
        boat.add(bench)
        // Small backrest lip on outer sides
        for (const s of [-1, 1]) {
          const back = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.08), seatMat)
          back.position.set(s * hw * 0.44, 0.68, sz - 0.18)
          boat.add(back)
        }
      }

      // Outboard motor & orange fuel jerrycan at stern
      if (motorized) {
        const motorHead = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.55, 0.68),
          new THREE.MeshStandardMaterial({ color: '#272f40', roughness: 0.4, metalness: 0.3 })
        )
        motorHead.position.set(0, 0.78, -hl - 0.12)
        boat.add(motorHead)
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.22), blackRubberMat)
        shaft.position.set(0, 0.22, -hl - 0.18)
        boat.add(shaft)
        const can = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.42, 0.28),
          new THREE.MeshStandardMaterial({ color: '#d85b2c', roughness: 0.65 })
        )
        can.position.set(0.38, 0.52, -hl + 0.48)
        boat.add(can)
      }

      parent.add(boat)
      return boat
    }

    /** Shade tree (lush eucalyptus / neem canopy matching Keenjhar photos & video) */
    const addShadeTree = (parent: THREE.Group, x: number, y: number, z: number, scale = 1, olive = false) => {
      const tree = new THREE.Group()
      tree.position.set(x, y, z)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.36 * scale, 4.4 * scale, 7), woodPostMat)
      trunk.position.y = 2.2 * scale
      trunk.castShadow = true
      tree.add(trunk)
      const foliage = olive ? oliveTreeMat : darkTreeMat
      const puffs: [number, number, number, number][] = [
        [0, 5.2, 0, 2.8],
        [1.5, 4.7, 0.8, 2.1],
        [-1.4, 4.6, -0.9, 2.0],
        [0.4, 6.2, -0.5, 2.1],
      ]
      for (const [px, py, pz, pr] of puffs) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(pr * scale, 1), foliage)
        crown.position.set(px * scale, py * scale, pz * scale)
        crown.castShadow = true
        tree.add(crown)
      }
      parent.add(tree)
    }

    /** Low sandy islet ringed with golden marsh reeds & rounded bushes (Photo 43fcf21c.jpg) */
    const addReedIslet = (parent: THREE.Group, x: number, y: number, z: number, rx: number, rz: number, seed: number) => {
      const islet = new THREE.Group()
      islet.position.set(x, y, z)
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(rx * 0.72, rx, 1.5, 16), sandMat)
      mound.scale.set(1, 1, rz / rx)
      mound.position.y = 0.25
      mound.receiveShadow = true
      islet.add(mound)
      // Golden dry marsh grass / reed clumps around perimeter
      const reedCount = Math.floor((rx + rz) * 1.4)
      const reedGeo = new THREE.ConeGeometry(0.55, 2.1, 5)
      const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedCount)
      const dm = new THREE.Object3D()
      for (let i = 0; i < reedCount; i++) {
        const ang = (i / reedCount) * Math.PI * 2 + seed
        const r = 0.62 + ((i * 37) % 10) * 0.032
        dm.position.set(Math.cos(ang) * rx * r, 0.85 + (i % 3) * 0.22, Math.sin(ang) * rz * r)
        dm.scale.set(0.8 + (i % 4) * 0.25, 0.75 + (i % 5) * 0.2, 0.8 + (i % 3) * 0.2)
        dm.rotation.set(((i % 5) - 2) * 0.08, ang, ((i % 7) - 3) * 0.06)
        dm.updateMatrix()
        reeds.setMatrixAt(i, dm.matrix)
      }
      islet.add(reeds)
      // Rounded bushes on top edge
      for (let b = 0; b < 4; b++) {
        const ba = seed + b * 1.5
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + (b % 2) * 0.55, 1), bushMat)
        bush.position.set(Math.cos(ba) * rx * 0.34, 1.25, Math.sin(ba) * rz * 0.34)
        bush.scale.set(1.15, 0.78, 1.1)
        bush.castShadow = true
        islet.add(bush)
      }
      parent.add(islet)
    }

    /** Paired curved-barrel-vault STDC cottage unit (exact match to Photo 7f208a5e.jpg) */
    const addArchedCottagePair = (parent: THREE.Group, x: number, y: number, z: number, color: string) => {
      const pair = new THREE.Group()
      pair.position.set(x, y, z)
      pair.rotation.y = -Math.PI / 2 // face west toward lake
      const roofMat = new THREE.MeshStandardMaterial({ color, roughness: 0.58 })
      for (const side of [-1, 1]) {
        const unit = new THREE.Group()
        unit.position.x = side * 4.5
        // Side/back cream walls
        const body = new THREE.Mesh(new THREE.BoxGeometry(7.8, 4.8, 9.6), whitePaintMat)
        body.position.set(0, 2.4, -0.5)
        body.castShadow = body.receiveShadow = true
        unit.add(body)
        // Curved barrel-vault shell overhanging front veranda
        const vault = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.35, 11.4, 18, 1, false, 0, Math.PI), roofMat)
        vault.rotation.x = Math.PI / 2
        vault.rotation.z = Math.PI / 2
        vault.position.set(0, 4.8, 0.1)
        vault.castShadow = vault.receiveShadow = true
        unit.add(vault)
        // Front colored arched parapet fascia
        const frontBand = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.36, 8, 18, Math.PI), roofMat)
        frontBand.position.set(0, 4.8, 5.75)
        unit.add(frontBand)
        // Recessed balcony opening + dark windows + white divider railing
        const win = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.9, 0.2), darkGlassMat)
        win.position.set(0, 2.7, 4.32)
        unit.add(win)
        const upperWin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 0.2), darkGlassMat)
        upperWin.position.set(0, 5.5, 4.32)
        unit.add(upperWin)
        const balc = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.28, 1.8), whitePaintMat)
        balc.position.set(0, 4.0, 4.95)
        unit.add(balc)
        const balcRail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 0.16), whitePaintMat)
        balcRail.position.set(0, 4.55, 5.72)
        unit.add(balcRail)
        // Side cheek walls of balcony
        for (const ws of [-1, 1]) {
          const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.8, 2.2), roofMat)
          cheek.position.set(ws * 3.85, 2.4, 4.7)
          unit.add(cheek)
        }
        // Small entry steps
        const step = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 1.4), concDeckMat)
        step.position.set(0, 0.2, 5.2)
        unit.add(step)
        pair.add(unit)
      }
      parent.add(pair)
    }

    /** Colorful flat fabric picnic canopy (shamiyana) on bamboo poles (matches video frames!) */
    const addBeachCanopy = (parent: THREE.Group, x: number, y: number, z: number, w: number, d: number, color: string, yaw = 0) => {
      const c = new THREE.Group()
      c.position.set(x, y, z)
      c.rotation.y = yaw
      const tarpMat = new THREE.MeshStandardMaterial({ color, roughness: 0.92, side: THREE.DoubleSide })
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tarpMat)
      roof.rotation.x = -Math.PI / 2 + 0.04
      roof.position.y = 2.65
      roof.castShadow = true
      c.add(roof)
      for (const px of [-w / 2 + 0.2, w / 2 - 0.2]) {
        for (const pz of [-d / 2 + 0.2, d / 2 - 0.2]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.75, 5), woodPostMat)
          pole.position.set(px, 1.35, pz)
          c.add(pole)
        }
      }
      parent.add(c)
    }

    /** Simple stylized beachgoer / visitor silhouette */
    const addVisitor = (parent: THREE.Group, x: number, y: number, z: number, outfitColor: string) => {
      const p = new THREE.Group()
      p.position.set(x, y, z)
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.05, 7), new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.85 }))
      body.position.y = 0.85
      p.add(body)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), new THREE.MeshStandardMaterial({ color: '#9c6e4e', roughness: 0.85 }))
      head.position.y = 1.56
      p.add(head)
      parent.add(p)
    }

    // --- ZONE A: KEENJHAR LAKE RESORT (STDC), PICNIC BEACH & KEENJHAR BUND ---
    // Exact eastern/SE shoreline at 24.9038° N, 68.0558° E (water level = 15.0 m in Copernicus DEM)
    const [rx, rz] = world.fromLatLon(24.9038, 68.0558)
    const waterY = 15.04
    const resortGroup = new THREE.Group()
    resortGroup.name = 'Keenjhar Lake Resort & Beach'
    resortGroup.position.set(rx, waterY, rz)

    // Wide shallow emerald-to-turquoise water sheen fading out westward over the lakebed
    const shallows = new THREE.Mesh(new THREE.PlaneGeometry(520, 620), aquaShallowMat)
    shallows.rotation.x = -Math.PI / 2
    shallows.position.set(-220, 0.06, -90)
    shallows.receiveShadow = true
    resortGroup.add(shallows)

    if (extraGlbs?.keenjhar) {
      resortGroup.add(prepGlb(extraGlbs.keenjhar))
      void sandMat; void wetSandMat; void lawnMat; void concDeckMat; void poolWaterMat; void reedMat
      void addArchedCottagePair; void addBeachCanopy
    } else {
    // Gentle sandy beach curving north-south along shore
    const beachStrip = new THREE.Mesh(new THREE.BoxGeometry(46, 0.55, 290), sandMat)
    beachStrip.position.set(16, 0.14, -108)
    beachStrip.receiveShadow = true
    resortGroup.add(beachStrip)
    const wetEdge = new THREE.Mesh(new THREE.BoxGeometry(16, 0.16, 300), wetSandMat)
    wetEdge.position.set(-10, 0.04, -108)
    resortGroup.add(wetEdge)

    // STDC Resort manicured green lawn terrace overlooking the lake (south half of Zone A)
    const lawnBase = new THREE.Mesh(new THREE.BoxGeometry(66, 0.85, 132), riprapMat)
    lawnBase.position.set(42, 0.25, 12)
    lawnBase.receiveShadow = true
    resortGroup.add(lawnBase)
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(62, 0.2, 126), lawnMat)
    lawn.position.set(42, 0.72, 12)
    lawn.receiveShadow = true
    resortGroup.add(lawn)

    // Paved resort walkway running along front of the 4 colorful cottage pairs
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 118), concDeckMat)
    walkway.position.set(34, 0.84, 12)
    walkway.receiveShadow = true
    resortGroup.add(walkway)

    // 4 iconic colorful paired arched-vault cottages (exact Photo 7f208a5e.jpg palette!)
    const cottageColors = ['#a8cf38', '#f2b2b8', '#2a86c8', '#bf5749']
    cottageColors.forEach((col, i) => {
      addArchedCottagePair(resortGroup, 50, 0.82, -32 + i * 28, col)
    })

    // Kidney/oval bright sky-blue swimming pool on lakeside concrete deck (Photo 7f208a5e.jpg!)
    const poolDeck = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 12.8, 0.26, 28), concDeckMat)
    poolDeck.scale.set(0.82, 1, 1.32)
    poolDeck.position.set(22, 0.82, 16)
    poolDeck.receiveShadow = true
    resortGroup.add(poolDeck)
    const poolRim = new THREE.Mesh(new THREE.TorusGeometry(8.8, 0.45, 8, 28), whitePaintMat)
    poolRim.rotation.x = Math.PI / 2
    poolRim.scale.set(0.78, 1.28, 1)
    poolRim.position.set(22, 0.96, 16)
    resortGroup.add(poolRim)
    const poolFill = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 0.12, 28), poolWaterMat)
    poolFill.scale.set(0.78, 1, 1.28)
    poolFill.position.set(22, 0.94, 16)
    resortGroup.add(poolFill)

    // Low white resort border wall facing north/west edge
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 122), whitePaintMat)
    lowWall.position.set(11.5, 1.22, 12)
    resortGroup.add(lowWall)
    }

    // Lush green shade trees around the STDC lawn & cottages
    const resortTrees: [number, number, number][] = [
      [16, -42, 1.25], [16, -12, 0.95], [16, 48, 1.3], [16, 68, 1.4],
      [68, -46, 1.3], [68, -14, 1.15], [68, 26, 1.2], [68, 60, 1.35],
      [34, -50, 1.1], [34, 72, 1.25],
    ]
    for (const [tx, tz, ts] of resortTrees) addShadeTree(resortGroup, tx, 0.82, tz, ts, false)

    // Date palms standing right at & inside the shallow shoreline edge (Photo 3dd861d.jpg!)
    const shorePalms: [number, number, number][] = [
      [-8, -58, 10.5], [-4, -68, 9.6], [-11, -80, 11.2], [-2, -94, 8.8],
      [-7, -112, 10.2], [4, -138, 10.8], [6, -162, 9.4], [12, 2, 9.2],
      [12, 34, 8.8], [18, -22, 9.6],
    ]
    shorePalms.forEach(([px, pz, ph], idx) => addDatePalm(resortGroup, px, 0.12, pz, ph, idx + 3.2))

    // Rustic woven reed/bamboo beach huts (jhugis) along the sandy shore (Photo 3dd861d.jpg)
    for (let i = 0; i < 4; i++) {
      const hz = -72 - i * 24
      const hut = new THREE.Group()
      hut.position.set(22, 0.35, hz)
      const walls = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.7, 6.2), reedMat)
      walls.position.y = 1.35
      walls.castShadow = true
      hut.add(walls)
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.25, 7.2), new THREE.MeshStandardMaterial({ color: '#9c7d48', roughness: 0.96 }))
      roof.position.y = 2.8
      roof.rotation.z = 0.08
      hut.add(roof)
      resortGroup.add(hut)
    }

    // Row of colorful flat fabric picnic canopies (shamiyanas) along beach (Video frames 1, 7, 9, 10!)
    const canopyCols = ['#4ec4dc', '#f5f2eb', '#c97c63', '#f1b6c1', '#69c2e6', '#d8b489', '#ffffff', '#e08989', '#52b8c6', '#f4ede1']
    canopyCols.forEach((col, i) => {
      addBeachCanopy(resortGroup, 7 + (i % 2) * 3.5, 0.35, -62 - i * 14.5, 8.2, 6.4, col, ((i % 3) - 1) * 0.08)
    })

    // Stacks of black rubber swimming tubes piled on the sandy shore (Video frame 2!)
    for (let s = 0; s < 3; s++) {
      const sx = 1.5 + (s % 2) * 3.2
      const sz = -78 - s * 30
      for (let h = 0; h < 4; h++) {
        const tube = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.22, 8, 16), blackRubberMat)
        tube.rotation.x = Math.PI / 2
        tube.position.set(sx, 0.45 + h * 0.34, sz)
        resortGroup.add(tube)
      }
    }

    // Floating rubber tubes in shallow emerald water (Video frame 6!)
    const floaters: { mesh: THREE.Object3D; baseY: number; phase: number }[] = []
    for (let f = 0; f < 6; f++) {
      const tube = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.22, 8, 16), blackRubberMat)
      tube.rotation.x = Math.PI / 2
      tube.position.set(-22 - (f % 3) * 14, 0.14, -75 - f * 18)
      resortGroup.add(tube)
      floaters.push({ mesh: tube, baseY: 0.14, phase: f * 1.1 })
    }

    // Parked white vans + colorful painted mini-bus behind picnic beach (Video frames 1, 2, 5!)
    const addVan = (vx: number, vz: number, col: string, yaw: number, bus = false) => {
      const v = new THREE.Group()
      v.position.set(vx, 0.4, vz)
      v.rotation.y = yaw
      const l = bus ? 7.6 : 4.6
      const w = bus ? 2.3 : 1.9
      const h = bus ? 2.4 : 1.85
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }))
      body.position.y = h / 2 + 0.35
      body.castShadow = true
      v.add(body)
      const ws = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, h * 0.34, 0.1), darkGlassMat)
      ws.position.set(0, h * 0.72 + 0.2, l / 2 + 0.02)
      v.add(ws)
      for (const wx of [-w / 2 + 0.1, w / 2 - 0.1]) {
        for (const wz of [-l * 0.32, l * 0.32]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 10), blackRubberMat)
          wh.rotation.z = Math.PI / 2
          wh.position.set(wx, 0.36, wz)
          v.add(wh)
        }
      }
      resortGroup.add(v)
    }
    addVan(32, -88, '#f1f3f5', 0.25)
    addVan(34, -102, '#1f9cb5', 0.05, true)
    addVan(31, -118, '#e8e8e4', -0.2)
    addVan(33, -138, '#d4ebe7', 0.18)

    // Colorful wading beachgoers & visitors in shalwar kameez silhouettes (Video frames 2–6!)
    const outfitCols = ['#e63946', '#f4a261', '#2a9d8f', '#f7f7f2', '#e9c46a', '#457b9d', '#c94f7c', '#1d3557']
    for (let i = 0; i < 20; i++) {
      const inWater = i < 12
      const vx = inWater ? -14 - (i % 4) * 9 : 4 + (i % 3) * 4.5
      const vz = -58 - i * 6.8
      const vy = inWater ? -0.45 : 0.35
      addVisitor(resortGroup, vx, vy, vz, outfitCols[i % outfitCols.length])
    }

    // Cluster of colorful painted wooden Sindhi motorboats moored along resort & beach shoreline!
    const bobbingBoats: { mesh: THREE.Object3D; baseY: number; phase: number }[] = []
    const boatSpecs: [number, number, number, string, string][] = [
      [-16, -24, 1.38, '#28b8d6', '#e04f47'],
      [-20, -4, 1.52, '#f0f5f7', '#2579b8'],
      [-17, 16, 1.24, '#e04250', '#f4f0e8'],
      [-18, 38, 1.66, '#d93848', '#22b3a6'],
      [-16, 56, 1.48, '#0fb89c', '#f4f4f0'],
      // Picnic beach boat cluster (Video frames 1, 7, 8, 9, 10!)
      [-12, -84, 1.28, '#1ec4d6', '#d64545'],
      [-15, -92, 1.46, '#28b8e0', '#f2e8dc'],
      [-13, -100, 1.35, '#19c2a6', '#d9483b'],
      [-16, -110, 1.62, '#1ea8d4', '#f4be37'],
      [-14, -120, 1.42, '#f0f4f5', '#e0503e'],
    ]
    boatSpecs.forEach(([bx, bz, byaw, hull, seat], i) => {
      const b = addKeenjharBoat(resortGroup, bx, 0.04, bz, byaw, hull, seat, 8.2 + (i % 3) * 0.7, 2.05)
      bobbingBoats.push({ mesh: b, baseY: 0.04, phase: i * 0.85 })
    })

    // Keenjhar Bund riprap boulder-armored embankment curving north (Photo 872245a3.jpg!)
    const bundLen = 280
    const bund = new THREE.Mesh(new THREE.BoxGeometry(24, 3.2, bundLen), riprapMat)
    bund.position.set(18, 0.4, -365)
    bund.rotation.y = 0.06
    bund.receiveShadow = true
    resortGroup.add(bund)
    // Angular pale-tan limestone riprap boulders armoring the lake-facing slope
    const boulderCount = 260
    const boulderGeo = new THREE.DodecahedronGeometry(1.15, 0)
    const boulders = new THREE.InstancedMesh(boulderGeo, riprapMat, boulderCount)
    const dmB = new THREE.Object3D()
    for (let i = 0; i < boulderCount; i++) {
      const t = i / boulderCount
      const bz = -225 - t * bundLen
      const bx = 5 + (i % 3) * 1.9 + t * 16
      const s = 0.7 + ((i * 19) % 10) * 0.14
      dmB.position.set(bx, 0.15 + (i % 3) * 0.65, bz)
      dmB.scale.set(s * 1.2, s * 0.75, s)
      dmB.rotation.set(i * 0.4, i * 0.9, i * 0.3)
      dmB.updateMatrix()
      boulders.setMatrixAt(i, dmB.matrix)
    }
    resortGroup.add(boulders)
    // Scrub bushes & occasional leaning date palms along the top of Keenjhar Bund
    for (let i = 0; i < 24; i++) {
      const t = i / 24
      const bz = -232 - t * (bundLen - 18)
      const bx = 13 + t * 16 + (i % 2) * 3.5
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + (i % 3) * 0.45, 1), bushMat)
      bush.position.set(bx, 2.35, bz)
      bush.scale.set(1.25, 0.72, 1.1)
      resortGroup.add(bush)
      if (i % 5 === 1) addDatePalm(resortGroup, bx - 2.2, 1.85, bz + 4, 9.5 + (i % 3), i * 1.7)
    }

    // Background eucalyptus/neem trees framing the sandy beach road
    for (let i = 0; i < 10; i++) {
      addShadeTree(resortGroup, 38 + (i % 2) * 8, 0.45, -72 - i * 16, 1.15 + (i % 3) * 0.18, i % 3 === 0)
    }

    // 4 low sandy reed-covered islets offshore (Photo 43fcf21c.jpg!)
    addReedIslet(resortGroup, -155, -0.1, -60, 22, 13, 0.7)
    addReedIslet(resortGroup, -240, -0.1, -175, 30, 14, 1.9)
    addReedIslet(resortGroup, -135, -0.1, -295, 18, 11, 2.8)
    addReedIslet(resortGroup, -290, -0.1, 45, 25, 12, 4.1)

    group.add(resortGroup)
    models.push(resortGroup)

    // --- ZONE B: NOORI JAM TAMACHI MAZHAAR (exact coordinates 24.9362° N, 68.0449° E) ---
    // Authentic open-air circular tiered concrete/seafoam/white/pink shrine rising from lake (Photos c396c735 & 38078bd2!)
    const [nx, nz] = world.fromLatLon(24.9362, 68.0449)
    const noori = new THREE.Group()
    noori.name = 'Noori Jam Tamachi Mazhaar'
    noori.position.set(nx, waterY, nz)

    // Bright turquoise-teal water disc surrounding the island shrine
    const nooriWater = new THREE.Mesh(
      new THREE.CircleGeometry(140, 48),
      makeWaterMaterial({ shallow: '#32bfb0', deep: '#0f5c78', opacity: 0.86, waveScale: 0.1, speed: 0.9, edgeFade: 0.18, circular: true })
    )
    nooriWater.rotation.x = -Math.PI / 2
    nooriWater.position.y = 0.05
    noori.add(nooriWater)

    // White foam ring hugging the base in the water
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(10.6, 12.1, 36),
      new THREE.MeshBasicMaterial({ color: '#eef7f6', transparent: true, opacity: 0.42 })
    )
    foam.rotation.x = -Math.PI / 2
    foam.position.y = 0.08
    noori.add(foam)

    const stoneRingMat = new THREE.MeshStandardMaterial({ map: weatheredStoneTex, roughness: 0.94 })
    const seafoamMat = new THREE.MeshStandardMaterial({ map: seafoamWallTex, roughness: 0.85 })
    const pinkInnerMat = new THREE.MeshStandardMaterial({ color: '#e6586e', roughness: 0.8 })
    const pinkFloorMat = new THREE.MeshStandardMaterial({ color: '#f3d8d6', roughness: 0.88 })

    if (extraGlbs?.noori) {
      noori.add(prepGlb(extraGlbs.noori))
      void seafoamMat; void pinkInnerMat; void pinkFloorMat; void chadarTex
    } else {
    // Tier 1: Submerged/waterline rough weathered tan stone base ring
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(10.6, 11.1, 1.35, 36), stoneRingMat)
    baseRing.position.y = 0.35
    baseRing.castShadow = baseRing.receiveShadow = true
    noori.add(baseRing)

    // Tier 2: Weathered beige stepped concrete drum
    const midDrum = new THREE.Mesh(new THREE.CylinderGeometry(9.9, 10.05, 1.45, 36), stoneRingMat)
    midDrum.position.y = 1.65
    midDrum.castShadow = midDrum.receiveShadow = true
    noori.add(midDrum)

    // Tier 3: Painted seafoam/turquoise outer circular ring (weathered green-teal paint, Photo c396c735!)
    const turqBand = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.35, 1.4, 36), seafoamMat)
    turqBand.position.y = 3.05
    turqBand.castShadow = turqBand.receiveShadow = true
    noori.add(turqBand)

    // Tier 4: Open-air whitewashed outer circular ring wall + vibrant rose-pink inner wall (Photo 38078bd2!)
    const outerWallGeo = new THREE.CylinderGeometry(8.55, 8.65, 1.75, 36, 1, true)
    const outerWall = new THREE.Mesh(outerWallGeo, new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: 0.86, side: THREE.FrontSide }))
    outerWall.position.y = 4.6
    outerWall.castShadow = true
    noori.add(outerWall)

    const innerWallGeo = new THREE.CylinderGeometry(7.95, 7.95, 1.75, 36, 1, true)
    const innerWall = new THREE.Mesh(innerWallGeo, new THREE.MeshStandardMaterial({ color: '#e6586e', roughness: 0.82, side: THREE.BackSide }))
    innerWall.position.y = 4.6
    noori.add(innerWall)

    // Wall top rim cap linking outer & inner walls
    const rimCap = new THREE.Mesh(new THREE.RingGeometry(7.95, 8.58, 36), whitePaintMat)
    rimCap.rotation.x = -Math.PI / 2
    rimCap.position.y = 5.48
    noori.add(rimCap)

    // Open pink/cream paved circular inner floor
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(7.98, 7.98, 0.3, 36), pinkFloorMat)
    floor.position.y = 3.85
    floor.receiveShadow = true
    noori.add(floor)

    // 3 authentic cloth-draped graves (green, crimson & gold Sindhi chadars, Photo 38078bd2!)
    const graveSpecs: [number, number, number, string, string][] = [
      [-1.5, -1.8, 0.25, '#1b8a4e', '#e5b842'],
      [1.8, -0.4, 0.18, '#c82e3b', '#f2cf5b'],
      [0.4, 2.2, 0.3, '#1f7a44', '#f29f3d'],
    ]
    graveSpecs.forEach(([gx, gz, gyaw, baseCol, trimCol]) => {
      const g = new THREE.Group()
      g.position.set(gx, 4.0, gz)
      g.rotation.y = gyaw
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 2.8), whitePaintMat)
      plinth.position.y = 0.28
      g.add(plinth)
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(1.58, 0.58, 2.88),
        new THREE.MeshStandardMaterial({ map: chadarTex(baseCol, trimCol), roughness: 0.9 })
      )
      cloth.position.y = 0.42
      cloth.castShadow = true
      g.add(cloth)
      noori.add(g)
    })

    // Small lush green bush sprouting on top of the western rim (exact Photo c396c735.jpg!)
    const rimBush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), new THREE.MeshStandardMaterial({ color: '#398b2c', roughness: 0.9 }))
    rimBush.position.set(-6.8, 5.75, 4.2)
    rimBush.scale.set(1.25, 0.95, 1.1)
    rimBush.castShadow = true
    noori.add(rimBush)

    // Carved stone stairway curving down the eastern side directly into the lake water!
    for (let s = 0; s < 10; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 1.0), stoneRingMat)
      step.position.set(8.6 + (9 - s) * 0.22, 0.2 + s * 0.46, 3.0 + (s - 5) * 0.58)
      step.rotation.y = -0.35
      step.castShadow = step.receiveShadow = true
      noori.add(step)
    }
    // Small pink entry break in rim wall at top of stairs
    const stairEntry = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 2.2), pinkInnerMat)
    stairEntry.position.set(8.2, 4.4, 5.0)
    stairEntry.rotation.y = -0.45
    noori.add(stairEntry)
    }

    // Green & saffron-orange shrine flags mounted beside the water steps (Photo 38078bd2!)
    const flagMeshes: { mesh: THREE.Object3D; phase: number }[] = []
    const flagConfigs: [number, number, string, number][] = [
      [10.2, 1.4, '#1ea83d', 0.0],
      [10.4, 2.5, '#f26a1b', 1.4],
    ]
    flagConfigs.forEach(([fx, fz, col, phase]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 6.2, 6), woodPostMat)
      pole.position.set(fx, 3.1, fz)
      noori.add(pole)
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 1.2, 0.06),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, side: THREE.DoubleSide })
      )
      flag.position.set(fx + 0.92, 5.55, fz)
      noori.add(flag)
      flagMeshes.push({ mesh: flag, phase })
    })

    // Iconic bright mint-turquoise long motorized wooden boat moored beside the stone steps (Photo 38078bd2!)
    const nooriBoat = addKeenjharBoat(noori, 3.2, 0.08, 16.5, 2.45, '#19e6a8', '#14d49b', 12.2, 2.35, true)
    bobbingBoats.push({ mesh: nooriBoat, baseY: 0.08, phase: 2.2 })

    // Couple visitors standing inside & along the circular shrine wall for real scale
    addVisitor(noori, -5.2, 4.0, 2.0, '#7c1f2c')
    addVisitor(noori, -4.6, 4.0, -3.5, '#f5f2eb')
    addVisitor(noori, 1.6, 4.0, -0.8, '#e8e4dc')

    // 2 nearby low sandy reed islets offshore in the turquoise distance (Photo 43fcf21c.jpg)
    addReedIslet(noori, -65, -0.1, -55, 20, 12, 1.2)
    addReedIslet(noori, 78, -0.1, -72, 26, 14, 3.6)

    group.add(noori)
    models.push(noori)

    // Lightweight animation hook: gentle boat bobbing, flag flutter & subtle water ripple drift
    animHooks.push((t: number) => {
      waterRipplesTex.offset.x = (t * 0.012) % 1
      waterRipplesTex.offset.y = (t * 0.008) % 1
      for (const b of bobbingBoats) {
        b.mesh.position.y = b.baseY + Math.sin(t * 1.45 + b.phase) * 0.06
        b.mesh.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.025
        b.mesh.rotation.x = Math.cos(t * 0.9 + b.phase) * 0.012
      }
      for (const f of floaters) {
        f.mesh.position.y = f.baseY + Math.sin(t * 1.8 + f.phase) * 0.05
      }
      for (const fl of flagMeshes) {
        fl.mesh.rotation.y = Math.sin(t * 3.1 + fl.phase) * 0.22
      }
    })
  }

  // 6. KALAN KOT FORT (Tughlaqabad, 14th–16th c., south of Makli Hill)
  // Built directly from real photos (d233b953, b99d5046, f651c6b2, aa4acb03) & YouTube video Ik2XkFNqfqk:
  // - Ruined roofless burnt-brick 16th c. mosque with massive crumbling flanking piers & rubble mounds
  // - Pointed front pishtaq archway framing the recessed inner mihrab niche & scalloped hood
  // - Faint weathered blue kashi tile dado clinging to lower interior brick walls (video frame_09/10)
  // - Carved pale-yellow stepped sandstone minbar (pulpit) & fallen stone fragments (video frame_09/10)
  // - Sunken rectangular brick water tank (kund) overgrown with lush green scrub in front (photo aa4acb03)
  // - Ruined perimeter burnt-brick ramparts, rounded corner bastions & rubble piles ringing the ridge
  // - Natural brackish salt lake/moat curving around the low 6.6 m NW base below the 22.3 m fort spur (frame_05/06/12)
  const kkInfo = world.info.landmarks['Kalan Kot Fort']
  if (kkInfo) {
    const [kx0, kz0] = kkInfo.centre
    // Shift slightly east onto the flat 22.3 m limestone plateau (dx=+80, dz=0) so the ruins sit level & commanding!
    const kx = kx0 + 80
    const kz = kz0
    const plateauY = world.ground(kx, kz)
    const fort = new THREE.Group()
    fort.name = 'Kalan Kot Fort'
    fort.position.set(kx, plateauY, kz)

    // --- Photo- & video-matched procedural textures ---
    const thinOldBrickTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#c5ae8d'
      ctx.fillRect(0, 0, s, s)
      for (let r = 0; r < 36; r++) {
        const y = r * (s / 36)
        const off = (r % 2) * 16
        for (let c = -1; c < 10; c++) {
          const d = ((r * 23 + c * 17) & 31) - 16
          ctx.fillStyle = `rgb(${178 + d}, ${144 + Math.round(d * 0.85)}, ${108 + Math.round(d * 0.7)})`
          ctx.fillRect(c * 32 + off + 1, y + 0.8, 30, s / 36 - 1.4)
        }
      }
      // Subtle lime mortar dust streaks
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(218,204,180,0.22)' : 'rgba(96,70,44,0.16)'
        ctx.fillRect((i * 47) % s, (i * 29) % s, 14, 18)
      }
    }, 256, 3, 2)

    const roughRubbleBrickTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#9c7856'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 520; i++) {
        const x = (i * 37) % s
        const y = (i * 59) % s
        const d = ((i * 13) % 44) - 22
        ctx.fillStyle = `rgb(${156 + d}, ${120 + Math.round(d * 0.8)}, ${86 + Math.round(d * 0.7)})`
        ctx.fillRect(x, y, 7 + (i % 6), 4 + (i % 4))
      }
    }, 256, 2, 2)

    const fadedKashiDadoTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#bca486'
      ctx.fillRect(0, 0, s, s)
      // Blue-white floral kashi tile band mostly intact along lower half, flaking away at top (video frame_09!)
      for (let y = s * 0.35; y < s; y += 16) {
        for (let x = 0; x < s; x += 16) {
          const hash = (x * 7 + y * 13) % 19
          if (y < s * 0.52 && hash < 11) continue
          if (hash < 4) continue
          ctx.fillStyle = hash % 2 === 0 ? '#557299' : '#6c8ab0'
          ctx.fillRect(x + 1, y + 1, 14, 14)
          ctx.fillStyle = 'rgba(232,226,214,0.55)'
          ctx.beginPath()
          ctx.arc(x + 8, y + 8, 3.2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }, 256, 2, 1)

    const saltWaterTex = canvasTex((ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s)
      grad.addColorStop(0, '#8d9084')
      grad.addColorStop(0.5, '#7c8176')
      grad.addColorStop(1, '#9aa092')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(235,238,228,0.22)' : 'rgba(62,64,54,0.18)'
        ctx.fillRect((i * 53) % s, (i * 31) % s, 22, 1.8)
      }
    }, 256, 5, 5)

    const oldBrickMat = new THREE.MeshStandardMaterial({ map: thinOldBrickTex, roughness: 0.94 })
    const rubbleMat = new THREE.MeshStandardMaterial({ map: roughRubbleBrickTex, roughness: 0.98 })
    const dadoMat = new THREE.MeshStandardMaterial({ map: fadedKashiDadoTex, roughness: 0.9 })
    const minbarMat = new THREE.MeshStandardMaterial({ color: '#e2c99b', roughness: 0.86 })
    const dirtFloorMat = new THREE.MeshStandardMaterial({ color: '#c4ab86', roughness: 0.97 })
    const scrubGreenMat = new THREE.MeshStandardMaterial({ color: '#4d7a2d', roughness: 0.92 })
    const dryScrubMat = new THREE.MeshStandardMaterial({ color: '#8a7e4a', roughness: 0.96 })
    const darkArchMat = new THREE.MeshStandardMaterial({ color: '#463729', roughness: 0.98 })

    /** Builds a pointed Islamic arch opening wall panel using ExtrudeGeometry */
    const makePointedArchWall = (w: number, h: number, depth: number, archW: number, archH: number, mat: THREE.Material) => {
      const shape = new THREE.Shape()
      shape.moveTo(-w / 2, 0)
      shape.lineTo(w / 2, 0)
      shape.lineTo(w / 2, h)
      shape.lineTo(-w / 2, h)
      shape.closePath()

      const hole = new THREE.Path()
      const hw = archW / 2
      const springY = archH * 0.62
      hole.moveTo(-hw, 0)
      hole.lineTo(hw, 0)
      hole.lineTo(hw, springY)
      hole.quadraticCurveTo(hw * 0.85, archH * 0.88, 0, archH)
      hole.quadraticCurveTo(-hw * 0.85, archH * 0.88, -hw, springY)
      hole.closePath()
      shape.holes.push(hole)

      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
      geo.translate(0, 0, -depth / 2)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    }

    /** Irregular crumbling masonry pile/mound for authentic ruined silhouette */
    const addRubbleMound = (parent: THREE.Group, x: number, y: number, z: number, rx: number, ry: number, rz: number, seed: number) => {
      const geo = new THREE.DodecahedronGeometry(1, 1)
      const pos = geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i)
        const n = 0.8 + 0.35 * Math.sin(vx * 3.1 + seed) * Math.cos(vz * 2.7 - seed)
        pos.setXYZ(i, vx * rx * n, Math.max(0, vy * ry * n), vz * rz * n)
      }
      geo.computeVertexNormals()
      const mound = new THREE.Mesh(geo, rubbleMat)
      mound.position.set(x, y, z)
      mound.castShadow = mound.receiveShadow = true
      parent.add(mound)
    }

    if (extraGlbs?.kalanKot) {
      fort.add(prepGlb(extraGlbs.kalanKot))
      void dadoMat; void minbarMat; void dirtFloorMat; void darkArchMat
      void makePointedArchWall; void addRubbleMound
      // Organic lush green babul/acacia bushes filling sunken kund + archway scrub
      const archBush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), scrubGreenMat)
      archBush.position.set(-1.1, 0.65, 11.4)
      archBush.scale.set(1.6, 0.6, 1.2)
      fort.add(archBush)
      const bushGeo = new THREE.DodecahedronGeometry(2.1, 1)
      const tankBushes = new THREE.InstancedMesh(bushGeo, scrubGreenMat, 26)
      const dm = new THREE.Object3D()
      for (let i = 0; i < 26; i++) {
        const bx = 24 + (((i * 37) % 100) / 100 * 17 - 8.5)
        const bz = -1.5 + (((i * 59) % 100) / 100 * 13 - 6.5)
        const s = 0.72 + (i % 4) * 0.2
        dm.position.set(bx, -0.35 + (i % 3) * 0.3, bz)
        dm.scale.set(s * 1.3, s * 0.78, s * 1.1)
        dm.rotation.set(0, i * 0.8, 0)
        dm.updateMatrix()
        tankBushes.setMatrixAt(i, dm.matrix)
      }
      fort.add(tankBushes)
    } else {
    // --- 1. HERO RUINED 16th-CENTURY MOSQUE (exact Photos 2, 4, 5, 6 & video frames 4, 7–10!) ---
    const mosque = new THREE.Group()
    mosque.name = 'Kalan Kot Ruined Mosque'
    mosque.position.set(0, 0, 0)

    // Dusty brick-strewn floor courtyard
    const mFloor = new THREE.Mesh(new THREE.BoxGeometry(28, 0.3, 24), dirtFloorMat)
    mFloor.position.set(0, 0.1, 0)
    mFloor.receiveShadow = true
    mosque.add(mFloor)

    // Front East pointed pishtaq entrance wall (roofless, open sky through pointed arch!)
    const frontArch = makePointedArchWall(11.6, 9.6, 2.2, 6.2, 7.6, oldBrickMat)
    frontArch.position.set(0, 0, 9.0)
    mosque.add(frontArch)

    // Massive jagged crumbling left (west) & right (east) flanking masonry masses (exact Photo 2 silhouette!)
    const leftMass = new THREE.Mesh(new THREE.BoxGeometry(8.5, 11.2, 5.2), oldBrickMat)
    leftMass.position.set(-8.6, 5.6, 8.6)
    leftMass.castShadow = leftMass.receiveShadow = true
    mosque.add(leftMass)
    addRubbleMound(mosque, -8.8, 10.6, 8.6, 4.4, 2.8, 2.8, 1.3)
    addRubbleMound(mosque, -13.5, 0.0, 9.0, 5.4, 5.6, 4.8, 2.1) // huge crumbling west flank rubble slope!
    addRubbleMound(mosque, -15.5, 0.0, 5.0, 4.8, 3.2, 4.6, 3.4)

    const rightMass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 11.8, 5.4), oldBrickMat)
    rightMass.position.set(8.2, 5.9, 8.6)
    rightMass.castShadow = rightMass.receiveShadow = true
    mosque.add(rightMass)
    addRubbleMound(mosque, 8.2, 11.2, 8.6, 3.8, 2.4, 2.8, 4.2)
    addRubbleMound(mosque, 13.8, 0.0, 10.2, 6.2, 4.8, 5.6, 5.1) // huge fallen rubble heap right side (Photos 2, 5, 6)!
    addRubbleMound(mosque, 11.2, 0.0, 13.0, 4.2, 2.2, 3.6, 6.0)

    // Lower front side brick wing walls extending past flanks
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(7.0, 4.4, 1.6), oldBrickMat)
    wingL.position.set(-14.6, 2.2, 9.2)
    mosque.add(wingL)
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(7.5, 4.8, 1.6), oldBrickMat)
    wingR.position.set(14.8, 2.4, 9.2)
    mosque.add(wingR)

    // Inner side chamber ruined arched walls (video frame_07 & frame_10!)
    for (const s of [-1, 1]) {
      const sideArch = makePointedArchWall(15.5, 8.4, 1.8, 5.4, 6.2, oldBrickMat)
      sideArch.rotation.y = Math.PI / 2
      sideArch.position.set(s * 9.8, 0, 0.2)
      mosque.add(sideArch)
      // Faded blue kashi tile dado traces clinging to lower interior wall (video frame_09!)
      const dado = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 13.5), dadoMat)
      dado.position.set(s * 8.82, 1.35, 0.2)
      mosque.add(dado)
      // Broken upper jagged ruin ridge
      addRubbleMound(mosque, s * 9.8, 7.6, -2.5, 1.6, 2.2, 4.5, s + 2.4)
    }

    // Back Qibla / Mihrab wall seen framed right through the main front archway (exact Photo 2 & video frame_04/09!)
    const backWall = makePointedArchWall(19.6, 10.2, 2.1, 4.4, 6.4, oldBrickMat)
    backWall.position.set(0, 0, -7.8)
    mosque.add(backWall)
    // Solid recessed backing behind mihrab arch
    const mihrabBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.9, 0.8), darkArchMat)
    mihrabBack.position.set(0, 3.45, -8.95)
    mosque.add(mihrabBack)
    // Faint faded blue kashi tile dado across lower back wall (video frame_09!)
    const backDado = new THREE.Mesh(new THREE.BoxGeometry(17.8, 2.4, 0.16), dadoMat)
    backDado.position.set(0, 1.3, -6.68)
    mosque.add(backDado)
    // Subtle scalloped muqarnas-style arch lip inside mihrab hood (video frame_09!)
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.1, 1.1, 12, 1, false, 0, Math.PI), minbarMat)
    hood.rotation.z = Math.PI / 2
    hood.rotation.y = Math.PI / 2
    hood.position.set(0, 5.2, -7.95)
    mosque.add(hood)

    // Carved pale-yellow stepped sandstone MINBAR (pulpit) next to mihrab (exact video frame_09 detail!)
    const minbar = new THREE.Group()
    minbar.position.set(3.2, 0.25, -5.6)
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.36 * (st + 1), 0.72), minbarMat)
      step.position.set(0, 0.18 * (st + 1), -st * 0.7)
      step.castShadow = step.receiveShadow = true
      minbar.add(step)
    }
    const minbarTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.48, 1.25), minbarMat)
    minbarTop.position.set(0, 0.74, -3.2)
    minbarTop.castShadow = true
    minbar.add(minbarTop)
    mosque.add(minbar)

    // Scattered fallen carved sandstone blocks on floor (video frame_10!)
    for (const [fx, fz, ry] of [[-4.2, -3.8, 0.5], [-3.1, -4.5, -0.3], [5.8, -2.1, 0.9]]) {
      const frag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.65), minbarMat)
      frag.position.set(fx, 0.38, fz)
      frag.rotation.set(0.15, ry, 0.25)
      mosque.add(frag)
    }

    // Small wild green desert scrub growing right inside front ruined archway (Photos 2 & 6!)
    const archBush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), scrubGreenMat)
    archBush.position.set(-1.1, 0.65, 11.4)
    archBush.scale.set(1.6, 0.6, 1.2)
    mosque.add(archBush)
    fort.add(mosque)

    // --- 2. ANCIENT SUNKEN RECTANGULAR BRICK WATER TANK (Kund) filled with lush green scrub (Photo aa4acb03!) ---
    const tank = new THREE.Group()
    tank.position.set(0, 0, 32)
    const tankW = 28, tankD = 18
    // Brick retaining walls framing sunken basin
    for (const sz of [-tankD / 2, tankD / 2]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(tankW + 2.4, 2.2, 1.4), oldBrickMat)
      w.position.set(0, -0.55, sz)
      w.castShadow = w.receiveShadow = true
      tank.add(w)
    }
    for (const sx of [-tankW / 2, tankW / 2]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, tankD), oldBrickMat)
      w.position.set(sx, -0.55, 0)
      w.castShadow = w.receiveShadow = true
      tank.add(w)
    }
    // Lower damp green-filled floor inside tank
    const tankBed = new THREE.Mesh(new THREE.BoxGeometry(tankW - 1.2, 0.4, tankD - 1.2), new THREE.MeshStandardMaterial({ color: '#476831', roughness: 0.96 }))
    tankBed.position.y = -1.4
    tank.add(tankBed)
    // Dense bright green babul/acacia bushes filling the sunken basin (exact foreground of Photo 6!)
    const bushGeo = new THREE.DodecahedronGeometry(2.1, 1)
    const tankBushes = new THREE.InstancedMesh(bushGeo, scrubGreenMat, 26)
    const dm = new THREE.Object3D()
    for (let i = 0; i < 26; i++) {
      const bx = ((i * 37) % 100) / 100 * (tankW - 5) - (tankW - 5) / 2
      const bz = ((i * 59) % 100) / 100 * (tankD - 4) - (tankD - 4) / 2
      const s = 0.75 + (i % 4) * 0.22
      dm.position.set(bx, -0.35 + (i % 3) * 0.3, bz)
      dm.scale.set(s * 1.3, s * 0.78, s * 1.1)
      dm.rotation.set(0, i * 0.8, 0)
      dm.updateMatrix()
      tankBushes.setMatrixAt(i, dm.matrix)
    }
    tank.add(tankBushes)
    fort.add(tank)

    // --- 3. RUINED PERIMETER FORTIFICATION WALLS & SEMICIRCULAR BRICK BASTIONS ---
    // Ringing the Kalan Kot limestone plateau rim with crumbling uneven heights
    const wallPts: [number, number][] = [
      [-54, -46], [0, -56], [56, -42], [72, 10],
      [58, 58], [6, 72], [-48, 56], [-64, 6],
    ]
    for (let i = 0; i < wallPts.length; i++) {
      const [ax, az] = wallPts[i]
      const [bx, bz] = wallPts[(i + 1) % wallPts.length]
      const dx = bx - ax, dz = bz - az
      const len = Math.hypot(dx, dz)
      const h = 3.2 + (i % 3) * 1.4
      const yaw = Math.atan2(dx, dz)
      // Curtain wall segment
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, h, len), oldBrickMat)
      wall.position.set((ax + bx) / 2, h / 2 - 0.8, (az + bz) / 2)
      wall.rotation.y = yaw
      wall.castShadow = wall.receiveShadow = true
      fort.add(wall)
      // Crumbling semicircular bastion at each corner vertex
      const bh = 4.6 + (i % 2) * 1.8
      const bastion = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.1, bh, 12), oldBrickMat)
      bastion.position.set(ax, bh / 2 - 0.9, az)
      bastion.castShadow = bastion.receiveShadow = true
      fort.add(bastion)
      addRubbleMound(fort, ax, 0, az, 6.2, 1.4, 6.2, i * 1.9)
    }
    }

    // Scattered thorny desert babul/scrub bushes across the rocky ruins plateau
    const dm = new THREE.Object3D()
    const desertBushes = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.5, 1), dryScrubMat, 42)
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2 + 0.3
      const rad = 22 + ((i * 29) % 36)
      const s = 0.65 + (i % 4) * 0.25
      dm.position.set(Math.cos(ang) * rad, 0.35, Math.sin(ang) * rad)
      dm.scale.set(s * 1.35, s * 0.65, s * 1.15)
      dm.rotation.set(0, ang, 0)
      dm.updateMatrix()
      desertBushes.setMatrixAt(i, dm.matrix)
    }
    fort.add(desertBushes)

    // --- 4. ANCIENT BRACKISH SALT LAKE / NATURAL MOAT below the NW spur (video frame_05/06/12!) ---
    // At dx=-240..-80, dz=-320..0 from original marker (i.e. x=-320..-160 relative to shifted kx), ground drops to 6.5–7.1 m!
    const saltY = 6.9 - plateauY
    const saltMat = makeWaterMaterial({ shallow: '#9ba696', deep: '#5e665c', opacity: 0.86, waveScale: 0.085, speed: 0.65, edgeFade: 0.18, circular: true })
    const saltLake = new THREE.Mesh(new THREE.CircleGeometry(155, 36), saltMat)
    saltLake.rotation.x = -Math.PI / 2
    saltLake.scale.set(0.85, 1.45, 1)
    saltLake.position.set(-245, saltY, -165)
    fort.add(saltLake)

    // Sandy/pebble rim + green marsh bushes edging the salty water
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2
      const bx = -245 + Math.cos(ang) * 124
      const bz = -165 + Math.sin(ang) * 212
      const mb = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 0), scrubGreenMat)
      mb.position.set(bx, saltY + 0.8, bz)
      mb.scale.set(1.4, 0.55, 1.2)
      fort.add(mb)
    }

    animHooks.push((t: number) => {
      saltWaterTex.offset.x = (t * 0.008) % 1
      saltWaterTex.offset.y = (t * 0.005) % 1
    })

    group.add(fort)
    models.push(fort)
  }

  // 7. MAKLI–THATTA ROAD (N-5 National Highway iconic curve below Makli Hill)
  // Built directly from all 5 uploaded photos + EXACT real OSM trunk waypoints (way 715908543):
  // - Wide terrain-conforming dual carriageway with dashed white lane stripes
  // - Signature terracotta/pink-red & cream interlocking brick median bordered by yellow-black curb blocks (Photo 1!)
  // - Sweeping curve between twin reflective marsh lakes below the golden Makli cliff (Photos 2, 3 & 5!)
  // - Yellow-black chevron curve warning signs & Pakistani/Sindhi flags along median (Photo 2!)
  // - H-frame concrete utility poles along the eastern approach road (Photo 5!)
  // - Animated green-yellow auto-rickshaws, motorcycles, white mini-vans, cars & blue passenger bus!
  {
    const roadGroup = new THREE.Group()
    roadGroup.name = 'Makli–Thatta Road'

    // Exact OSM GPS waypoints along N-5 curving down past Makli Temple toward Thatta (Sports Complex)
    const n5LatLons: [number, number][] = [
      [24.75084, 67.89897],
      [24.75133, 67.89953],
      [24.75175, 67.90015],
      [24.75215, 67.90067], // right beside Makli Temple corner (Photo 4!)
      [24.75221, 67.90121],
      [24.75212, 67.90185], // outer curve apex overlooking marsh lakes (Photo 2!)
      [24.75174, 67.90251],
      [24.75094, 67.90402], // iconic straight looking up at Makli escarpment (Photos 1 & 3!)
      [24.74984, 67.90590],
      [24.74952, 67.90735],
      [24.74923, 67.90871], // Stop cleanly west of Cultural Complex so no road slab cuts under the wall!
    ]
    const curvePts = n5LatLons.map(([lat, lon]) => {
      const [x, z] = world.fromLatLon(lat, lon)
      return new THREE.Vector3(x, world.ground(x, z) + 0.38, z)
    })
    const n5Curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.4)
    const samples = 140
    const roadHalfW = 9.4 // Dual 2-lane highway (~18.8 m total width incl. brick median)
    const medHalfW = 1.75

    // Terrain-conforming tiled asphalt + terracotta interlocking brick median + yellow-black curb blocks!
    const highwayTex = canvasTex((ctx, s) => {
      // Base dark weathered asphalt
      ctx.fillStyle = '#40454a'
      ctx.fillRect(0, 0, s, s)
      // Subtle aggregate grain
      for (let i = 0; i < 420; i++) {
        const g = 58 + (i % 20)
        ctx.fillStyle = `rgba(${g},${g + 2},${g + 4},0.28)`
        ctx.fillRect((i * 37) % s, (i * 53) % s, 3, 6)
      }
      // Faint white lane divider dashes on left & right carriageways
      ctx.fillStyle = 'rgba(238,240,242,0.75)'
      for (let y = 0; y < s; y += 64) {
        ctx.fillRect(s * 0.21 - 2, y + 8, 4, 28)
        ctx.fillRect(s * 0.79 - 2, y + 8, 4, 28)
      }
      // Terracotta pink-red & pale cream interlocking brick median (exact Photo 1: 944d3921.jpg!)
      const ml = Math.round(s * (0.5 - medHalfW / roadHalfW * 0.5))
      const mr = Math.round(s * (0.5 + medHalfW / roadHalfW * 0.5))
      const mw = mr - ml
      ctx.fillStyle = '#c88376'
      ctx.fillRect(ml, 0, mw, s)
      // Pale cream inner center strip of tiled median
      ctx.fillStyle = '#d8cec4'
      ctx.fillRect(ml + mw * 0.28, 0, mw * 0.44, s)
      // Brick paver grid lines
      ctx.strokeStyle = 'rgba(110,65,55,0.34)'
      ctx.lineWidth = 1.5
      for (let y = 0; y < s; y += 16) {
        ctx.beginPath(); ctx.moveTo(ml, y); ctx.lineTo(mr, y); ctx.stroke()
      }
      for (let x = ml; x <= mr; x += 12) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke()
      }
      // Signature yellow-and-black painted curb blocks flanking BOTH sides of median (Photos 1 & 2!)
      const curbW = 9
      for (let y = 0; y < s; y += 32) {
        ctx.fillStyle = ((y / 32) % 2 === 0) ? '#f0be20' : '#24272a'
        ctx.fillRect(ml - curbW, y, curbW, 32)
        ctx.fillRect(mr, y, curbW, 32)
      }
    }, 512, 1, 32)

    const highwayMat = new THREE.MeshStandardMaterial({ map: highwayTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 })
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    const up = new THREE.Vector3(0, 1, 0)
    const tangents: THREE.Vector3[] = []
    const rights: THREE.Vector3[] = []
    const centers: THREE.Vector3[] = []

    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const pt = n5Curve.getPointAt(t)
      const tan = n5Curve.getTangentAt(t).normalize()
      const right = new THREE.Vector3().crossVectors(tan, up).normalize()
      // Gently lift road height slightly above immediate terrain edges so it sits clean on embankment
      const baseH = Math.max(world.ground(pt.x, pt.z), 8.2) + 0.42
      const c = new THREE.Vector3(pt.x, baseH, pt.z)
      centers.push(c); tangents.push(tan); rights.push(right)

      const pL = c.clone().addScaledVector(right, -roadHalfW)
      const pR = c.clone().addScaledVector(right, roadHalfW)
      positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z)
      uvs.push(0, t * 48, 1, t * 48)
      if (i < samples) {
        const a = i * 2, b = a + 1, cIdx = a + 2, d = a + 3
        indices.push(a, b, cIdx, b, d, cIdx)
      }
    }
    const ribbonGeo = new THREE.BufferGeometry()
    ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    ribbonGeo.setIndex(indices)
    ribbonGeo.computeVertexNormals()
    const roadMesh = new THREE.Mesh(ribbonGeo, highwayMat)
    roadMesh.receiveShadow = true
    roadGroup.add(roadMesh)

    // Roadside curve chevron signs, flags, utility poles & smooth low marsh scrub
    const chevronTex = canvasTex((ctx, sz) => {
      ctx.fillStyle = '#f2c41e'
      ctx.fillRect(0, 0, sz, sz)
      ctx.fillStyle = '#181a1d'
      ctx.beginPath()
      ctx.moveTo(sz * 0.25, 0); ctx.lineTo(sz * 0.58, 0)
      ctx.lineTo(sz * 0.85, sz * 0.5); ctx.lineTo(sz * 0.58, sz)
      ctx.lineTo(sz * 0.25, sz); ctx.lineTo(sz * 0.52, sz * 0.5)
      ctx.closePath(); ctx.fill()
    }, 128, 1, 1)
    const chevronMat = new THREE.MeshBasicMaterial({ map: chevronTex })
    const poleMat = new THREE.MeshStandardMaterial({ color: '#8f8c84', roughness: 0.88 })
    const flagGreenMat = new THREE.MeshStandardMaterial({ color: '#1b7a3d', roughness: 0.85, side: THREE.DoubleSide })
    const flagBlueMat = new THREE.MeshStandardMaterial({ color: '#1c7ca6', roughness: 0.85, side: THREE.DoubleSide })
    const marshBushMat = new THREE.MeshStandardMaterial({ color: '#3f6e2d', roughness: 0.92 })

    const n5Flags: { mesh: THREE.Object3D; phase: number }[] = []

    for (let i = 0; i <= samples; i += 4) {
      const c = centers[i], r = rights[i], tan = tangents[i]
      const yaw = Math.atan2(tan.x, tan.z)
      // Yellow-black chevron curve warning signs along the sweeping bend (Photo 2!)
      if (i >= 24 && i <= 76 && i % 12 === 0) {
        const signG = new THREE.Group()
        signG.position.copy(c).addScaledVector(r, roadHalfW + 2.6)
        signG.rotation.y = yaw + Math.PI
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.8, 5), poleMat)
        sp.position.y = 1.4; signG.add(sp)
        const sb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.08), chevronMat)
        sb.position.y = 2.6; signG.add(sb)
        roadGroup.add(signG)
      }
      // Pakistani green & Sindhi flags mounted along the median curve (Photo 2!)
      if (i >= 28 && i <= 92 && i % 16 === 0) {
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 4.4, 5), poleMat)
        fp.position.copy(c).add(new THREE.Vector3(0, 2.2, 0)); roadGroup.add(fp)
        const fl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.04), i % 32 === 0 ? flagGreenMat : flagBlueMat)
        fl.position.copy(c).add(new THREE.Vector3(0.58, 3.9, 0))
        roadGroup.add(fl)
        n5Flags.push({ mesh: fl, phase: i * 0.4 })
      }
      // H-frame concrete utility poles lining the eastern Thatta approach (Photo 5!)
      if (i >= 72 && i % 20 === 0) {
        const hp = new THREE.Group()
        hp.position.copy(c).addScaledVector(r, roadHalfW + 6.4)
        hp.rotation.y = yaw
        for (const ox of [-0.65, 0.65]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 9.2, 6), poleMat)
          leg.position.set(ox, 4.6, 0); hp.add(leg)
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.22), poleMat)
        bar.position.set(0, 8.6, 0); hp.add(bar)
        roadGroup.add(hp)
      }
      // Natural low smooth marsh scrub clusters set well back off the road shoulders (no blocky crystals!)
      if (i >= 24 && i % 12 === 0) {
        for (const side of [-1, 1]) {
          const off = roadHalfW + 7.5 + (i % 7)
          const gx = c.x + r.x * side * off
          const gz = c.z + r.z * side * off
          const gy = world.ground(gx, gz)
          const clump = new THREE.Mesh(new THREE.SphereGeometry(1.45 + (i % 3) * 0.35, 10, 7), marshBushMat)
          clump.position.set(gx, gy + 0.32, gz)
          clump.scale.set(1.6, 0.42, 1.35)
          roadGroup.add(clump)
        }
      }
    }

    // Twin reflective shallow marsh lakes flanking the sweeping curve (Photos 2, 3 & 5!)
    const marshWaterMat = makeWaterMaterial({ shallow: '#6b9496', deep: '#395a63', opacity: 0.84, waveScale: 0.09, speed: 0.72, edgeFade: 0.16, circular: true })
    const [nLakeX, nLakeZ] = world.fromLatLon(24.75235, 67.90315)
    const nLake = new THREE.Mesh(new THREE.CircleGeometry(135, 36), marshWaterMat)
    nLake.rotation.x = -Math.PI / 2; nLake.scale.set(1.5, 0.9, 1)
    nLake.position.set(nLakeX, Math.min(world.ground(nLakeX, nLakeZ), 7.8), nLakeZ)
    roadGroup.add(nLake)
    const [sLakeX, sLakeZ] = world.fromLatLon(24.75010, 67.90365)
    const sLake = new THREE.Mesh(new THREE.CircleGeometry(95, 28), marshWaterMat)
    sLake.rotation.x = -Math.PI / 2; sLake.scale.set(1.4, 0.75, 1)
    sLake.position.set(sLakeX, Math.min(world.ground(sLakeX, sLakeZ), 8.2), sLakeZ)
    roadGroup.add(sLake)

    // Animated authentic Makli–Thatta traffic: green-yellow rickshaws, motorcycles, white mini-vans & blue passenger bus!
    const n5Vehicles: { mesh: THREE.Group; t0: number; speed: number; dir: 1 | -1; offset: number }[] = []
    const vehDefs: [string, number, number, number, string][] = [
      ['rickshaw', 1, 0.045, 0.12, '#1f7a38'],
      ['rickshaw', -1, 0.042, 0.58, '#1f7a38'],
      ['rickshaw', 1, 0.048, 0.76, '#1d6f32'],
      ['moto', 1, 0.068, 0.24, '#1b1d20'],
      ['moto', -1, 0.065, 0.34, '#24272a'],
      ['moto', 1, 0.072, 0.65, '#8c2824'],
      ['moto', -1, 0.062, 0.88, '#1f4e82'],
      ['van', 1, 0.056, 0.44, '#f2f4f5'],
      ['van', -1, 0.054, 0.19, '#eaedea'],
      ['bus', -1, 0.038, 0.72, '#1f5c9c'],
    ]
    vehDefs.forEach(([kind, dir, spd, t0, col]) => {
      const vg = new THREE.Group()
      if (kind === 'rickshaw') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.35, 2.55), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }))
        body.position.y = 0.88; body.castShadow = true; vg.add(body)
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.25, 2.45), new THREE.MeshStandardMaterial({ color: '#f2c422', roughness: 0.65 }))
        roof.position.y = 1.62; vg.add(roof)
      } else if (kind === 'moto') {
        const bike = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 1.65), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }))
        bike.position.y = 0.52; vg.add(bike)
        const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.88, 6), new THREE.MeshStandardMaterial({ color: '#2b6cb0', roughness: 0.85 }))
        rider.position.set(0, 1.15, -0.05); vg.add(rider)
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshStandardMaterial({ color: '#9c6e4e', roughness: 0.85 }))
        head.position.set(0, 1.72, -0.05); vg.add(head)
      } else if (kind === 'van') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.9, 4.4), new THREE.MeshStandardMaterial({ color: col, roughness: 0.42 }))
        body.position.y = 1.25; body.castShadow = true; vg.add(body)
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.75, 8.2), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }))
        body.position.y = 1.7; body.castShadow = true; vg.add(body)
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 7.8), new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.5 }))
        top.position.y = 3.15; vg.add(top)
      }
      roadGroup.add(vg)
      n5Vehicles.push({ mesh: vg, t0, speed: spd * dir, dir: dir as 1 | -1, offset: dir * (kind === 'moto' ? 3.5 : 5.4) })
    })

    animHooks.push((t: number) => {
      for (const fl of n5Flags) fl.mesh.rotation.y = Math.sin(t * 2.9 + fl.phase) * 0.22
      for (const u of n5Vehicles) {
        let uT = (u.t0 + u.speed * t) % 1
        if (uT < 0) uT += 1
        const pt = n5Curve.getPointAt(uT)
        const tan = n5Curve.getTangentAt(uT).normalize()
        const right = new THREE.Vector3().crossVectors(tan, up).normalize()
        const baseH = Math.max(world.ground(pt.x, pt.z), 8.2) + 0.44
        u.mesh.position.set(pt.x + right.x * u.offset, baseH, pt.z + right.z * u.offset)
        u.mesh.rotation.y = Math.atan2(tan.x * u.dir, tan.z * u.dir)
      }
    })

    group.add(roadGroup)
    models.push(roadGroup)
  }

  // 8. CULTURAL COMPLEX, CITY MUSEUM THATTA & PIR HISSAMUDDIN SHAH RASHDI PUBLIC LIBRARY
  // Directly across N-5 (NORTH side) opposite Sports Complex Thatta (matching satellite Photos 6 & 7,
  // all 5 ground photos, and walk-through video frames!)
  {
    const [cx, cz] = world.fromLatLon(24.748685, 67.912925)
    const hub = new THREE.Group()
    hub.name = 'Cultural Complex & City Museum Thatta'
    hub.position.set(cx, world.ground(cx, cz), cz)
    hub.rotation.y = -0.08 // Local +Z faces South straight across N-5 toward Sports Complex!

    // --- Photo- & video-matched procedural textures ---
    const museumSideSignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#e4bc96'
      ctx.fillRect(0, 0, s, s)
      ctx.fillStyle = '#2d2926'
      ctx.font = 'bold 46px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('City Museum Thatta', s / 2, s * 0.34)
      ctx.font = 'bold 44px serif'
      ctx.fillText('ٺٽو شهر عجائب گهر', s / 2, s * 0.68)
    }, 512, 1, 1)

    const museumMuralTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#ece9e2'
      ctx.fillRect(0, 0, s, s)
      // Border frame of small sandstone brick tiles (Video frame_06!)
      ctx.fillStyle = '#9c6e44'
      ctx.fillRect(0, 0, 18, s); ctx.fillRect(s - 18, 0, 18, s)
      ctx.fillRect(0, 0, s, 18); ctx.fillRect(0, s - 18, s, 18)
      // Sindhi welcome header + Sindh emblem + bold title + diamond artifact tiles
      ctx.fillStyle = '#28362a'
      ctx.font = 'bold 34px serif'
      ctx.textAlign = 'center'
      ctx.fillText('ڀلي ڪري آيا', s / 2, s * 0.2)
      ctx.fillStyle = '#235c3a'
      ctx.beginPath(); ctx.arc(s / 2, s * 0.35, 34, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#252628'
      ctx.font = 'bold 48px serif'
      ctx.fillText('ٺٽو عجائب گهر', s / 2, s * 0.56)
      // 3 tilted ornamental diamond / medallion heritage motifs along bottom
      for (const [mx, col] of [[s * 0.3, '#4c6654'], [s * 0.5, '#1d4f6e'], [s * 0.7, '#c49d62']] as [number, string][]) {
        ctx.fillStyle = col
        ctx.beginPath(); ctx.arc(mx, s * 0.78, 28, 0, Math.PI * 2); ctx.fill()
      }
    }, 512, 1, 1)

    const librarySignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#0c68a8'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 8
      ctx.strokeRect(8, 8, s - 16, s - 16)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 26px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('PIR HISSAMUDDIN SHAH RASHDI', s / 2, s * 0.32)
      ctx.font = 'bold 28px sans-serif'
      ctx.fillText('PUBLIC LIBRARY THATTA', s / 2, s * 0.58)
      ctx.font = '18px sans-serif'
      ctx.fillText('CULTURE, TOURISM & ARCHIVES · GOVT OF SINDH', s / 2, s * 0.82)
    }, 512, 1, 1)

    const jaaliTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#2a2c30'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#dcd7cc'
      ctx.lineWidth = 5
      for (let i = -s; i < s * 2; i += 24) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + s, s); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(i + s, 0); ctx.lineTo(i, s); ctx.stroke()
      }
    }, 128, 2, 1)

    const paverTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#c8b698'
      ctx.fillRect(0, 0, s, s)
      for (let r = 0; r < 16; r++) {
        const y = r * 16
        const off = (r % 2) * 16
        for (let c = -1; c < 10; c++) {
          const isBand = r === 0 || r === 15
          ctx.fillStyle = isBand ? '#9c685e' : ((r + c) % 3 === 0 ? '#bea987' : '#d2c0a2')
          ctx.fillRect(c * 32 + off + 1, y + 1, 30, 14)
        }
      }
    }, 256, 4, 8)

    const medallionTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#dfcaa0'
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.48, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = '#9c7d48'
      ctx.lineWidth = 8
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2); ctx.stroke()
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(s / 2, s / 2)
        ctx.lineTo(s / 2 + Math.cos(a) * s * 0.4, s / 2 + Math.sin(a) * s * 0.4)
        ctx.stroke()
      }
      ctx.fillStyle = '#b49256'
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.14, 0, Math.PI * 2); ctx.fill()
    }, 256, 1, 1)

    const pakFlagTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, s * 0.28, s)
      ctx.fillStyle = '#0f5c2d'; ctx.fillRect(s * 0.28, 0, s * 0.72, s)
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(s * 0.63, s * 0.5, s * 0.22, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#0f5c2d'; ctx.beginPath(); ctx.arc(s * 0.69, s * 0.46, s * 0.19, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(s * 0.74, s * 0.36, s * 0.05, 0, Math.PI * 2); ctx.fill()
    }, 256, 1, 1)

    const peachMat = new THREE.MeshStandardMaterial({ color: '#e4bc96', roughness: 0.86 })
    const creamLibMat = new THREE.MeshStandardMaterial({ color: '#ebe6d4', roughness: 0.88 })
    const ccMat = new THREE.MeshStandardMaterial({ color: '#e3e0d8', roughness: 0.86 })
    const ccRoofMat = new THREE.MeshStandardMaterial({ color: '#b9b6ae', roughness: 0.88 })
    const driveMat = new THREE.MeshStandardMaterial({ color: '#aba79e', roughness: 0.94 })
    const paverMat = new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.9 })
    const boundaryMat = new THREE.MeshStandardMaterial({ color: '#cfc8ba', roughness: 0.92 })
    const jaaliMat = new THREE.MeshStandardMaterial({ map: jaaliTex, roughness: 0.75 })
    const blueAwningMat = new THREE.MeshStandardMaterial({ color: '#1b5f9e', roughness: 0.48 })
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#6b5a42', roughness: 0.35, metalness: 0.72 })
    const blackMarbleMat = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.18, metalness: 0.28 })
    const kashiDoorMat = new THREE.MeshStandardMaterial({ color: '#1a689e', roughness: 0.38 })
    const flagMat = new THREE.MeshStandardMaterial({ map: pakFlagTex, roughness: 0.8, side: THREE.DoubleSide })
    const leafMat = new THREE.MeshStandardMaterial({ color: '#396828', roughness: 0.9 })
    const barkMat = new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.94 })

    const addYardTree = (tx: number, tz: number, sc = 1) => {
      const tr = new THREE.Group()
      tr.position.set(tx, 0.1, tz)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.22 * sc, 2.6 * sc, 6), barkMat)
      trunk.position.y = 1.3 * sc; tr.add(trunk)
      for (const [px, py, pz, pr] of [[0, 3.4, 0, 1.9], [1.1, 2.9, 0.5, 1.4], [-1.0, 2.9, -0.5, 1.35]] as [number, number, number, number][]) {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(pr * sc, 9, 7), leafMat)
        crown.position.set(px * sc, py * sc, pz * sc); crown.castShadow = true; tr.add(crown)
      }
      hub.add(tr)
    }

    // --- TWIN WALLED COMPOUNDS (satellite Photos 6 & 7: left Cultural Complex, right Museum + Library!) ---
    if (hubGlb) {
      hub.add(prepGlb(hubGlb))
      // Mount crisp Canvas2D signage & fluttering Pakistani flags onto the Blender buildings!
      const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 3.4), new THREE.MeshBasicMaterial({ map: museumSideSignTex }))
      sideSign.rotation.y = -Math.PI / 2; sideSign.position.set(62 - 8.10, 2.92, -52 + 7.6); hub.add(sideSign)
      const mural = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 7.2), new THREE.MeshBasicMaterial({ map: museumMuralTex }))
      mural.position.set(62, 3.82, -52 + 16.08); hub.add(mural)
      const mFlagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 5.2, 6), new THREE.MeshStandardMaterial({ color: '#d0d5d8', metalness: 0.5 }))
      mFlagPole.position.set(62 - 2.5, 10.32, -52 + 15.2); hub.add(mFlagPole)
      const mFlag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), flagMat)
      mFlag.position.set(62 - 1.5, 12.22, -52 + 15.2); hub.add(mFlag)
      const libSign = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 2.5), new THREE.MeshBasicMaterial({ map: librarySignTex }))
      libSign.position.set(56, 5.22, -155 + 9.10); hub.add(libSign)
      const libPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.8, 6), new THREE.MeshStandardMaterial({ color: '#d0d5d8', metalness: 0.5 }))
      libPole.position.set(56 - 10, 12.12, -155 + 6.0); hub.add(libPole)
      const libFlag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), flagMat)
      libFlag.position.set(56 - 9.0, 13.82, -155 + 6.0); hub.add(libFlag)
      // Roadside neem shade trees (rendered via alpha-cutout foliage cards!)
      for (const [tx, tz, sc] of [[42, -46, 0.9], [42, -56, 1.0], [42, -68, 0.85], [76, -138, 1.1], [82, -148, 1.0]] as [number, number, number][]) {
        addYardTree(tx, tz, sc)
      }
      animHooks.push((t: number) => {
        mFlag.rotation.y = Math.sin(t * 2.7) * 0.2
        libFlag.rotation.y = Math.sin(t * 2.3 + 0.9) * 0.18
      })
      void boundaryMat; void driveMat; void ccMat; void ccRoofMat; void paverMat; void peachMat; void kashiDoorMat; void jaaliMat; void medallionTex; void blackMarbleMat; void bronzeMat; void creamLibMat; void blueAwningMat
      group.add(hub)
      models.push(hub)
    } else {
    const wallH = 2.6
    // Outer north/west/east walls + center dividing wall between the 2 compounds
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(212, wallH, 0.65), boundaryMat)
    northWall.position.set(-14, wallH / 2, -176); hub.add(northWall)
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.65, wallH, 160), boundaryMat)
    westWall.position.set(-120, wallH / 2, -96); hub.add(westWall)
    const midWall = new THREE.Mesh(new THREE.BoxGeometry(0.7, wallH, 160), boundaryMat)
    midWall.position.set(-2, wallH / 2, -96); hub.add(midWall)
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.65, wallH, 160), boundaryMat)
    eastWall.position.set(92, wallH / 2, -96); hub.add(eastWall)
    // Low front walls facing N-5 with open driveway entrances!
    const fwCC1 = new THREE.Mesh(new THREE.BoxGeometry(50, wallH, 0.65), boundaryMat)
    fwCC1.position.set(-95, wallH / 2, -16); hub.add(fwCC1)
    const fwCC2 = new THREE.Mesh(new THREE.BoxGeometry(46, wallH, 0.65), boundaryMat)
    fwCC2.position.set(-25, wallH / 2, -16); hub.add(fwCC2)
    const fwM1 = new THREE.Mesh(new THREE.BoxGeometry(50, wallH, 0.65), boundaryMat)
    fwM1.position.set(23, wallH / 2, -16); hub.add(fwM1)
    const fwM2 = new THREE.Mesh(new THREE.BoxGeometry(24, wallH, 0.65), boundaryMat)
    fwM2.position.set(80, wallH / 2, -16); hub.add(fwM2)

    // --- 1. CULTURAL COMPLEX THATTA (west compound, symmetrical cruciform heritage building!) ---
    const ccDrive = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.2, 92), driveMat)
    ccDrive.position.set(-59, 0.08, -62); ccDrive.receiveShadow = true; hub.add(ccDrive)

    const cc = new THREE.Group()
    cc.position.set(-59, 0.1, -124)
    // Wide symmetrical stepped main hall & flanking wings (satellite Photos 6 & 7!)
    const ccMain = new THREE.Mesh(new THREE.BoxGeometry(62, 10.5, 28), ccMat)
    ccMain.position.y = 5.25; ccMain.castShadow = ccMain.receiveShadow = true; cc.add(ccMain)
    const ccWingL = new THREE.Mesh(new THREE.BoxGeometry(16, 8.6, 40), ccMat)
    ccWingL.position.set(-24, 4.3, -2); ccWingL.castShadow = true; cc.add(ccWingL)
    const ccWingR = new THREE.Mesh(new THREE.BoxGeometry(24, 9.2, 34), ccMat)
    ccWingR.position.set(28, 4.6, 2); ccWingR.castShadow = true; cc.add(ccWingR)
    // Projecting south grand entry portico facing N-5 driveway
    const ccPortico = new THREE.Mesh(new THREE.BoxGeometry(14, 9.8, 12), ccMat)
    ccPortico.position.set(0, 4.9, 17); ccPortico.castShadow = true; cc.add(ccPortico)
    const ccDoor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.4, 0.4), darkVoid)
    ccDoor.position.set(0, 2.7, 23.05); cc.add(ccDoor)
    // Roof parapet trim & auditorium clerestory
    const ccRoof = new THREE.Mesh(new THREE.BoxGeometry(63.5, 0.7, 29.5), ccRoofMat)
    ccRoof.position.y = 10.75; cc.add(ccRoof)
    const ccAudit = new THREE.Mesh(new THREE.BoxGeometry(22, 2.2, 16), ccRoofMat)
    ccAudit.position.set(14, 11.8, -2); cc.add(ccAudit)
    hub.add(cc)

    // --- 2. EAST COMPOUND DRIVEWAY & BRICK PLAZA ---
    const libDrive = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.2, 144), driveMat)
    libDrive.position.set(58, 0.08, -88); libDrive.receiveShadow = true; hub.add(libDrive)
    const museumPlaza = new THREE.Mesh(new THREE.BoxGeometry(36, 0.24, 44), paverMat)
    museumPlaza.position.set(54, 0.1, -38); museumPlaza.receiveShadow = true; hub.add(museumPlaza)

    // --- 3. CITY MUSEUM THATTA (exact Photos 1, 2, 4, 5 & video frames 1 & 6!) ---
    const mus = new THREE.Group()
    mus.position.set(62, 0.12, -52)
    // Main warm peach-sandstone gallery hall (long axis north-south)
    const mHall = new THREE.Mesh(new THREE.BoxGeometry(16, 7.6, 32), peachMat)
    mHall.position.set(0, 3.8, 0); mHall.castShadow = mHall.receiveShadow = true; mus.add(mHall)
    // High front entry block facing west onto plaza (Photo 2!)
    const mEntryBlock = new THREE.Mesh(new THREE.BoxGeometry(11, 10.2, 12), peachMat)
    mEntryBlock.position.set(-10.5, 5.1, -5.5); mEntryBlock.castShadow = true; mus.add(mEntryBlock)
    // Carved yellow Makli-style trabeated portico frame + cobalt blue kashi inner door + steps (Photo 2!)
    for (const pz of [-2.8, 2.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, 5.6, 1.15), rosetteMat)
      col.position.set(-16.2, 2.8, -5.5 + pz); mus.add(col)
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 6.8), rosetteMat)
    lintel.position.set(-16.2, 5.8, -5.5); mus.add(lintel)
    const blueFrame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, 4.4), kashiDoorMat)
    blueFrame.position.set(-15.9, 2.2, -5.5); mus.add(blueFrame)
    const doorVoid = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 2.5), darkVoid)
    doorVoid.position.set(-15.92, 1.8, -5.5); mus.add(doorVoid)
    for (let st = 0; st < 3; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 9.6), ccMat)
      step.position.set(-17.4 + st * 0.55, 0.12 + st * 0.22, -5.5); mus.add(step)
    }
    // 3 upper diamond-jaali windows + 3 angled rooftop solar panels (Photo 2!)
    for (const wz of [-9.0, -5.5, -2.0]) {
      const jw = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.4, 2.6), jaaliMat)
      jw.position.set(-16.05, 8.2, wz); mus.add(jw)
      const sol = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 2.1), new THREE.MeshStandardMaterial({ color: '#1f2d45', roughness: 0.2, metalness: 0.6 }))
      sol.position.set(-11.5, 10.65, wz); sol.rotation.z = -0.5; mus.add(sol)
    }
    // Iconic West facade facing driveway: "City Museum Thatta / ٺٽو شهر عجائب گهر" + 2 stone medallions + clerestory jaali awning (Photos 4 & 5, video frame_01!)
    const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 3.4), new THREE.MeshBasicMaterial({ map: museumSideSignTex }))
    sideSign.rotation.y = -Math.PI / 2; sideSign.position.set(-8.08, 2.8, 7.6); mus.add(sideSign)
    for (const mz of [0.8, -1.6]) {
      const med = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.22, 24), new THREE.MeshStandardMaterial({ map: medallionTex, roughness: 0.85 }))
      med.rotation.z = Math.PI / 2; med.position.set(-8.12, 2.9, mz); mus.add(med)
    }
    const clerestory = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 18.0), jaaliMat)
    clerestory.position.set(-8.05, 5.8, 4.8); mus.add(clerestory)
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 19.0), new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.65 }))
    awning.position.set(-8.55, 6.45, 4.8); awning.rotation.z = 0.28; mus.add(awning)
    // South gable mural signboard ("ٺٽو عجائب گهر" + Pakistani flag above! — Photo 1 & video frame_06!)
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 7.2), new THREE.MeshBasicMaterial({ map: museumMuralTex }))
    mural.position.set(0, 3.7, 16.08); mus.add(mural)
    const mFlagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 5.2, 6), new THREE.MeshStandardMaterial({ color: '#d0d5d8', metalness: 0.5 }))
    mFlagPole.position.set(-2.5, 10.2, 15.2); mus.add(mFlagPole)
    const mFlag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), flagMat)
    mFlag.position.set(-1.5, 12.1, 15.2); mus.add(mFlag)
    hub.add(mus)

    // --- 4. ICONIC BRONZE HORSEMAN STATUE ON GLOSSY BLACK-MARBLE PLINTH (Photo 1: ffad1cee.jpg!) ---
    const statue = new THREE.Group()
    statue.position.set(52, 0.22, -32)
    statue.rotation.y = -0.35
    const baseRim = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.14, 4.4), new THREE.MeshStandardMaterial({ color: '#9c685e', roughness: 0.9 }))
    statue.add(baseRim)
    const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.35, 2.8), blackMarbleMat)
    plinth1.position.y = 0.72; plinth1.castShadow = true; statue.add(plinth1)
    const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.45, 2.1), blackMarbleMat)
    plinth2.position.y = 2.08; plinth2.castShadow = true; statue.add(plinth2)
    // Stylized rearing bronze horse & heroic rider silhouette
    const horseBody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 2.6), bronzeMat)
    horseBody.position.set(0, 3.85, 0); horseBody.rotation.x = -0.45; horseBody.castShadow = true; statue.add(horseBody)
    const horseNeck = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.4, 0.72), bronzeMat)
    horseNeck.position.set(0, 4.75, 0.95); horseNeck.rotation.x = 0.25; statue.add(horseNeck)
    const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 1.0), bronzeMat)
    horseHead.position.set(0, 5.2, 1.35); statue.add(horseHead)
    for (const [lx, ly, lz, rx] of [[-0.36, 3.1, -0.9, 0.15], [0.36, 3.1, -0.9, 0.15], [-0.36, 3.65, 0.85, -0.7], [0.36, 3.85, 1.0, -0.9]] as [number, number, number, number][]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.5, 6), bronzeMat)
      leg.position.set(lx, ly, lz); leg.rotation.x = rx; statue.add(leg)
    }
    const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.35, 7), bronzeMat)
    rider.position.set(0, 4.85, -0.1); statue.add(rider)
    const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), bronzeMat)
    riderHead.position.set(0, 5.75, -0.12); statue.add(riderHead)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 1.15, 6), bronzeMat)
    arm.position.set(0.55, 5.4, 0.2); arm.rotation.z = -1.0; statue.add(arm)
    hub.add(statue)

    // Green-yellow cylindrical trash bin, wooden bench & roadside trees (Photo 5!)
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.88, 10), new THREE.MeshStandardMaterial({ color: '#1b6d3a', roughness: 0.6 }))
    bin.position.set(45, 0.65, -36); hub.add(bin)
    const binLid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.16, 10), new THREE.MeshStandardMaterial({ color: '#e6b828', roughness: 0.5 }))
    binLid.position.set(45, 1.15, -36); hub.add(binLid)
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.52, 0.62), new THREE.MeshStandardMaterial({ color: '#8f4f32', roughness: 0.85 }))
    bench.position.set(46, 0.45, -24); bench.rotation.y = 0.25; hub.add(bench)
    for (const [tx, tz, sc] of [[42, -46, 0.9], [42, -56, 1.0], [42, -68, 0.85], [76, -138, 1.1], [82, -148, 1.0]] as [number, number, number][]) {
      addYardTree(tx, tz, sc)
    }

    // --- 5. ADJACENT 4-LEAF COURTYARD PAVILION (satellite Photos 6 & 7!) ---
    const clover = new THREE.Group()
    clover.position.set(22, 0.1, -68)
    for (const [ox, oz] of [[0, -10], [0, 10], [-10, 0], [10, 0]] as [number, number][]) {
      const lobe = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.2, 5.2, 16), ccMat)
      lobe.position.set(ox, 2.6, oz); lobe.castShadow = true; clover.add(lobe)
    }
    const cVoid = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.6, 10.5), new THREE.MeshStandardMaterial({ color: '#9c8c72', roughness: 0.95 }))
    cVoid.position.y = 2.65; clover.add(cVoid)
    hub.add(clover)

    // --- 6. PIR HISSAMUDDIN SHAH RASHDI PUBLIC LIBRARY THATTA (Photo 3: c273b333.jpg!) ---
    const lib = new THREE.Group()
    lib.position.set(56, 0.12, -155)
    const libBody = new THREE.Mesh(new THREE.BoxGeometry(30, 9.6, 18), creamLibMat)
    libBody.position.y = 4.8; libBody.castShadow = libBody.receiveShadow = true; lib.add(libBody)
    // Yellow-and-black painted curb lip around base
    const libCurb = new THREE.Mesh(new THREE.BoxGeometry(30.6, 0.48, 18.6), new THREE.MeshStandardMaterial({ color: '#e5b522', roughness: 0.85 }))
    libCurb.position.y = 0.24; lib.add(libCurb)
    // Two rows of tall rectangular brown mesh-grille windows topped with BLUE curved corrugated awnings!
    for (const wy of [2.9, 6.9]) {
      for (const wx of [-10.5, -5.5, 5.5, 10.5]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 0.22), jaaliMat)
        w.position.set(wx, wy, 9.05); lib.add(w)
        const aw = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.35, 1.05), blueAwningMat)
        aw.position.set(wx, wy + 1.55, 9.5); aw.rotation.x = 0.32; lib.add(aw)
      }
    }
    // Royal-blue Government of Sindh signboard across front facade (Photo 3!)
    const libSign = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 2.5), new THREE.MeshBasicMaterial({ map: librarySignTex }))
    libSign.position.set(0, 5.1, 9.12); lib.add(libSign)
    const libPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.8, 6), new THREE.MeshStandardMaterial({ color: '#d0d5d8', metalness: 0.5 }))
    libPole.position.set(-10, 12.0, 6.0); lib.add(libPole)
    const libFlag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), flagMat)
    libFlag.position.set(-9.0, 13.7, 6.0); lib.add(libFlag)
    hub.add(lib)

    animHooks.push((t: number) => {
      mFlag.rotation.y = Math.sin(t * 2.7) * 0.2
      libFlag.rotation.y = Math.sin(t * 2.3 + 0.9) * 0.18
    })

    group.add(hub)
    models.push(hub)
    }
  }

  // 9. SINDH UNIVERSITY CAMPUS, THATTA & GOVERNMENT BOYS DEGREE COLLEGE THATTO
  // Exact user GPS pins: Uni (24.747616, 67.895727), College (24.747599, 67.895720)
  // Connected twin-wing campus along the SE side of N-5 (matching all 8 photos & black-circled map!)
  {
    const [ax, az] = world.fromLatLon(24.747407, 67.896121)
    const campus = new THREE.Group()
    campus.name = 'University of Sindh & Degree College Thatta'
    campus.position.set(ax, world.ground(ax, az), az)
    campus.rotation.y = 0.758 // Local -Z faces NW straight onto N-5 highway (+14 m SE of centerline!)

    // --- Photo-matched procedural textures ---
    const uniKashiTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#dce7f2'
      ctx.fillRect(0, 0, s, s)
      for (let y = 0; y < s; y += 24) {
        for (let x = 0; x < s; x += 24) {
          ctx.fillStyle = '#3b649c'
          ctx.fillRect(x + 2, y + 2, 20, 20)
          ctx.fillStyle = '#f0f4fa'
          ctx.beginPath(); ctx.arc(x + 12, y + 12, 6.2, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = '#1e3e6e'
          ctx.beginPath(); ctx.arc(x + 12, y + 12, 2.6, 0, Math.PI * 2); ctx.fill()
        }
      }
    }, 256, 3, 2)

    const uniSignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#184e8e'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 6
      ctx.strokeRect(5, 5, s - 10, s - 10)
      // Circular Sindh University crest emblems on both sides
      for (const cx of [44, s - 44]) {
        ctx.fillStyle = '#e8f1fa'
        ctx.beginPath(); ctx.arc(cx, s / 2, 30, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#2d804c'
        ctx.beginPath(); ctx.arc(cx, s / 2, 22, 0, Math.PI * 2); ctx.fill()
      }
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 28px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('SINDH UNIVERSITY CAMPUS, THATTA', s / 2, s * 0.4)
      ctx.font = 'bold 28px serif'
      ctx.fillText('سنڌ يونيورسٽي ڪئمپيس ٺٽو', s / 2, s * 0.76)
    }, 512, 1, 1)

    const collegeSignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#193b6b'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#f2f4f8'
      ctx.lineWidth = 6
      ctx.strokeRect(5, 5, s - 10, s - 10)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 31px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('GOVERNMENT DEGREE COLLEGE THATTO', s / 2, s / 2)
    }, 512, 1, 1)

    const stoneBlockTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#c8beaa'
      ctx.fillRect(0, 0, s, s)
      for (let r = 0; r < 16; r++) {
        const y = r * 16
        const off = (r % 2) * 16
        for (let c = -1; c < 10; c++) {
          const d = ((r * 13 + c * 17) & 15) - 8
          ctx.fillStyle = `rgb(${184 + d}, ${156 + d}, ${112 + d})`
          ctx.fillRect(c * 32 + off + 1, y + 1, 30, 14)
        }
      }
    }, 256, 3, 2)

    const pakFlagTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, s * 0.28, s)
      ctx.fillStyle = '#0f5c2d'; ctx.fillRect(s * 0.28, 0, s * 0.72, s)
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(s * 0.63, s * 0.5, s * 0.22, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#0f5c2d'; ctx.beginPath(); ctx.arc(s * 0.69, s * 0.46, s * 0.19, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(s * 0.74, s * 0.36, s * 0.05, 0, Math.PI * 2); ctx.fill()
    }, 256, 1, 1)

    const uniKashiMat = new THREE.MeshStandardMaterial({ map: uniKashiTex, roughness: 0.42 })
    const stoneWallMat = new THREE.MeshStandardMaterial({ map: stoneBlockTex, roughness: 0.9 })
    const acadMat = new THREE.MeshStandardMaterial({ color: '#ddd5c4', roughness: 0.88 })
    const roofMat = new THREE.MeshStandardMaterial({ color: '#b9b4a8', roughness: 0.9 })
    const greenPanelMat = new THREE.MeshStandardMaterial({ color: '#0d6e43', roughness: 0.78 })
    const woodWinMat = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.82 })
    const whiteBoundMat = new THREE.MeshStandardMaterial({ color: '#e6e1d4', roughness: 0.9 })
    const yardDirtMat = new THREE.MeshStandardMaterial({ color: '#cdb895', roughness: 0.96 })
    const lawnGreenMat = new THREE.MeshStandardMaterial({ color: '#3b6d2e', roughness: 0.92 })
    const pathMat = new THREE.MeshStandardMaterial({ color: '#c4bfb2', roughness: 0.92 })
    const steelMat = new THREE.MeshStandardMaterial({ color: '#8f98a0', roughness: 0.45, metalness: 0.5 })
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3c6e2c', roughness: 0.9 })
    const barkMat = new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.94 })
    const flagMat = new THREE.MeshStandardMaterial({ map: pakFlagTex, roughness: 0.8, side: THREE.DoubleSide })

    const addCampusTree = (tx: number, tz: number, sc = 1) => {
      const tr = new THREE.Group()
      tr.position.set(tx, 0.1, tz)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sc, 0.26 * sc, 2.9 * sc, 6), barkMat)
      trunk.position.y = 1.45 * sc; tr.add(trunk)
      for (const [px, py, pz, pr] of [[0, 3.8, 0, 2.1], [1.2, 3.3, 0.6, 1.5], [-1.1, 3.2, -0.6, 1.45]] as [number, number, number, number][]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(pr * sc, 9, 7), leafMat)
        puff.position.set(px * sc, py * sc, pz * sc); puff.castShadow = true; tr.add(puff)
      }
      campus.add(tr)
    }

    let uFlag: THREE.Mesh | undefined
    if (extraGlbs?.uniCollege) {
      campus.add(prepGlb(extraGlbs.uniCollege))
      void uniKashiMat; void stoneWallMat; void acadMat; void roofMat; void greenPanelMat
      void woodWinMat; void whiteBoundMat; void yardDirtMat; void lawnGreenMat; void pathMat
      // Crisp bilingual University signboard overlaid straight above the kashi portal!
      const uSign = new THREE.Mesh(
        new THREE.BoxGeometry(10.8, 1.75, 0.26),
        new THREE.MeshBasicMaterial({ map: uniSignTex })
      )
      uSign.position.set(-22, 6.55, -52.45); uSign.rotation.y = Math.PI; campus.add(uSign)
      // Crisp navy Government Degree College signboard above NE gate pillars!
      const colSign = new THREE.Mesh(
        new THREE.BoxGeometry(11.0, 1.35, 0.25),
        new THREE.MeshBasicMaterial({ map: collegeSignTex })
      )
      colSign.position.set(14, 4.35, -67.55); colSign.rotation.y = Math.PI; campus.add(colSign)
      // Fluttering Pakistani flag rising beside University signboard
      const uFlagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 6), steelMat)
      uFlagPole.position.set(-20.4, 7.85, -50.5); campus.add(uFlagPole)
      uFlag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), flagMat)
      uFlag.position.set(-19.4, 9.45, -50.5); campus.add(uFlag)
      // Parked red motorcycle beside gate
      const bike = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 1.65), new THREE.MeshStandardMaterial({ color: '#a82d2d', roughness: 0.45 }))
      bike.position.set(-16.6, 0.65, -53.2); bike.rotation.y = 1.2; campus.add(bike)
    } else {
    // --- SHARED GROUND, COURTYARD WALKWAYS & PERIMETER WALL ---
    const groundPad = new THREE.Mesh(new THREE.BoxGeometry(156, 0.18, 122), yardDirtMat)
    groundPad.position.set(0, 0.04, -8); groundPad.receiveShadow = true; campus.add(groundPad)

    // Front N-5 perimeter wall (leaving open gates for both University SW & College NE!)
    for (const [wx, ww] of [[-54, 44], [-4, 24], [52, 48]] as [number, number][]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.6, 0.65), whiteBoundMat)
      w.position.set(wx, 1.3, -67.5); campus.add(w)
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(156, 2.6, 0.65), whiteBoundMat)
    backWall.position.set(0, 1.3, 52.5); campus.add(backWall)
    const sideWallW = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.6, 120), whiteBoundMat)
    sideWallW.position.set(-78, 1.3, -7.5); campus.add(sideWallW)
    const sideWallE = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.6, 120), whiteBoundMat)
    sideWallE.position.set(78, 1.3, -7.5); campus.add(sideWallE)

    // Shared internal dividing hedge/low wall separating University (SW) & College (NE) portions!
    const divWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 62), whiteBoundMat)
    divWall.position.set(-2, 1.1, -36); campus.add(divWall)

    // --- CONNECTED TWIN LONG ACADEMIC WINGS (shared institutional architecture — satellite deb7c0bf & d85c862b!) ---
    // Front Academic Wing (continuous connected across University SW & College NE!)
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(132, 6.8, 13.5), acadMat)
    frontWing.position.set(2, 3.4, 8); frontWing.castShadow = frontWing.receiveShadow = true; campus.add(frontWing)
    const frontRoof = new THREE.Mesh(new THREE.BoxGeometry(133, 0.55, 14.4), roofMat)
    frontRoof.position.set(2, 7.0, 8); campus.add(frontRoof)

    // Back Academic Wing (continuous parallel wing behind inner courtyard!)
    const backWing = new THREE.Mesh(new THREE.BoxGeometry(136, 6.8, 12.8), acadMat)
    backWing.position.set(0, 3.4, 34); backWing.castShadow = backWing.receiveShadow = true; campus.add(backWing)
    const backRoof = new THREE.Mesh(new THREE.BoxGeometry(137, 0.55, 13.6), roofMat)
    backRoof.position.set(0, 7.0, 34); campus.add(backRoof)

    // Central cross-connector corridor linking front & back wings between University & College
    const crossHall = new THREE.Mesh(new THREE.BoxGeometry(12.5, 7.2, 26), acadMat)
    crossHall.position.set(-2, 3.6, 21); crossHall.castShadow = true; campus.add(crossHall)

    // Recessed dark classroom window rhythm down both wings
    for (let wx = -58; wx <= 62; wx += 8.5) {
      const wF = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 0.2), woodWinMat)
      wF.position.set(wx, 3.4, 1.18); campus.add(wF)
      const wB = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 0.2), woodWinMat)
      wB.position.set(wx, 3.4, 27.55); campus.add(wB)
    }

    // Lush green inner courtyard garden between the connected wings (visible in satellite deb7c0bf & d85c862b!)
    const uniLawn = new THREE.Mesh(new THREE.BoxGeometry(34, 0.2, 11), lawnGreenMat)
    uniLawn.position.set(-34, 0.14, 21); campus.add(uniLawn)
    const colLawn = new THREE.Mesh(new THREE.BoxGeometry(38, 0.2, 11), lawnGreenMat)
    colLawn.position.set(32, 0.14, 21); campus.add(colLawn)

    // --- PART A: UNIVERSITY OF SINDH, THATTA CAMPUS (SW / black-circled portion — exact Photos 1, 7 & 8!) ---
    const uniDrive = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.18, 36), pathMat)
    uniDrive.position.set(-22, 0.12, -50); campus.add(uniDrive)

    // Iconic tiled entrance building facade facing NW straight onto N-5 (exact Photos 1, 7 & 8!)
    const uniGate = new THREE.Group()
    uniGate.position.set(-22, 0.12, -48)
    // Weathered stone-block outer side walls + green painted lower panels
    const uBody = new THREE.Mesh(new THREE.BoxGeometry(19.5, 5.4, 8.6), stoneWallMat)
    uBody.position.set(0, 2.7, 0); uBody.castShadow = uBody.receiveShadow = true; uniGate.add(uBody)
    for (const sx of [-6.8, 6.8]) {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 0.22), greenPanelMat)
      gp.position.set(sx, 1.5, -4.38); uniGate.add(gp)
      const ww = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.1, 0.24), woodWinMat)
      ww.position.set(sx + (sx > 0 ? 1.5 : -1.5), 1.9, -4.42); uniGate.add(ww)
    }
    // Central bright BLUE-AND-WHITE kashi tiled entrance portal + dark wrought-iron gateway void!
    const uTileCenter = new THREE.Mesh(new THREE.BoxGeometry(7.6, 5.45, 0.3), uniKashiMat)
    uTileCenter.position.set(0, 2.72, -4.38); uniGate.add(uTileCenter)
    const uTileBand = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.72, 0.28), uniKashiMat)
    uTileBand.position.set(0, 5.05, -4.38); uniGate.add(uTileBand)
    const uDoorVoid = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.3, 0.45), darkVoid)
    uDoorVoid.position.set(0, 1.65, -4.4); uniGate.add(uDoorVoid)
    // Iconic royal-blue rooftop signboard: SINDH UNIVERSITY CAMPUS, THATTA
    const uSign = new THREE.Mesh(
      new THREE.BoxGeometry(10.8, 1.75, 0.26),
      new THREE.MeshBasicMaterial({ map: uniSignTex })
    )
    uSign.position.set(0, 6.3, -4.38); uSign.rotation.y = Math.PI; uniGate.add(uSign)
    // Black-and-white painted curb ramp + stainless water cooler + potted palms + Pakistan flag!
    for (let i = -3; i <= 3; i++) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.32, 0.45),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#1b1d20' : '#f0f0ec', roughness: 0.8 })
      )
      curb.position.set(i * 1.15, 0.16, -5.8); uniGate.add(curb)
    }
    const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.45, 0.7), steelMat)
    cooler.position.set(-4.9, 0.72, -4.85); uniGate.add(cooler)
    for (const px of [-2.9, 2.9]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.55, 8), new THREE.MeshStandardMaterial({ color: '#9c4e32', roughness: 0.9 }))
      pot.position.set(px, 0.28, -4.9); uniGate.add(pot)
      const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), leafMat)
      shrub.position.set(px, 0.92, -4.9); uniGate.add(shrub)
    }
    // Waving Pakistani flag rising behind the University signboard
    const uFlagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 6), steelMat)
    uFlagPole.position.set(-1.6, 7.6, -2.5); uniGate.add(uFlagPole)
    uFlag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), flagMat)
    uFlag.position.set(-0.6, 9.2, -2.5); uniGate.add(uFlag)
    // Parked red motorcycle beside gate (Photo 8!)
    const bike = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 1.65), new THREE.MeshStandardMaterial({ color: '#a82d2d', roughness: 0.45 }))
    bike.position.set(5.4, 0.55, -5.2); bike.rotation.y = 1.2; uniGate.add(bike)
    campus.add(uniGate)

    // Front University white-curbed green hedge lawn + tall lattice electricity pole (Photo 5!)
    const uniFrontHedge = new THREE.Mesh(new THREE.BoxGeometry(28, 1.35, 1.8), lawnGreenMat)
    uniFrontHedge.position.set(-48, 0.7, -54); campus.add(uniFrontHedge)
    const elecTower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 13.5, 4), steelMat)
    elecTower.position.set(-44, 6.75, -58); campus.add(elecTower)

    // --- PART B: GOVERNMENT BOYS DEGREE COLLEGE THATTO (NE connected portion — Photos 2, 4 & 6!) ---
    const colDrive = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.18, 66), pathMat)
    colDrive.position.set(14, 0.12, -35); campus.add(colDrive)

    // Iconic yellow-sandstone gate pillars topped with "GOVERNMENT DEGREE COLLEGE THATTO" navy sign (Photo 4!)
    for (const gx of [9.5, 18.5]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.6, 1.6), stoneWallMat)
      pil.position.set(gx, 1.8, -67.5); pil.castShadow = true; campus.add(pil)
    }
    const colSign = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 1.35, 0.25),
      new THREE.MeshBasicMaterial({ map: collegeSignTex })
    )
    colSign.position.set(14, 4.35, -67.5); colSign.rotation.y = Math.PI; campus.add(colSign)

    // Open dusty front lawn with square brick-edged monument pad (visible in satellite Photo 6!)
    const sqPad = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.32, 11.5), whiteBoundMat)
    sqPad.position.set(42, 0.2, -38); campus.add(sqPad)
    const sqInner = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.38, 7.2), new THREE.MeshStandardMaterial({ color: '#6b7e8c', roughness: 0.7 }))
    sqInner.position.set(42, 0.22, -38); campus.add(sqInner)

    // Rear NE white-stone annex block (satellite Photo 6!)
    const colAnnex = new THREE.Mesh(new THREE.BoxGeometry(14, 6.2, 22), acadMat)
    colAnnex.position.set(62, 3.1, -18); colAnnex.castShadow = true; campus.add(colAnnex)

    // Karachi Bus Stop shelter on N-5 edge right outside front wall (satellite Photo 2!)
    const busStop = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.2, 3.8), pathMat)
    busStop.position.set(38, 1.6, -71.5); campus.add(busStop)
    }

    // Lush neem shade trees framing N-5 frontage & inner courtyards (Photos 2, 4, 5 & 6!)
    const treePts: [number, number, number][] = [
      [-64, -60, 1.1], [-56, -62, 1.2], [-34, -58, 1.05], [-10, -56, 1.0],
      [2, -58, 1.15], [26, -60, 1.2], [44, -62, 1.1], [62, -60, 1.15],
      [-50, -24, 1.0], [-14, -22, 0.95], [30, -22, 1.0], [54, -46, 0.95],
    ]
    for (const [tx, tz, sc] of treePts) addCampusTree(tx, tz, sc)

    animHooks.push((t: number) => {
      if (uFlag) uFlag.rotation.y = Math.sin(t * 2.5 + 0.4) * 0.2
    })

    group.add(campus)
    models.push(campus)
  }

  // 10. LUMHS INTERNATIONAL MEDICAL & TECHNOLOGICAL UNIVERSITY, THATTA
  // Exact user GPS pin: 24.660578173451487, 67.84573110962071
  // Built directly from all 6 uploaded photos: grand twin-tower white-domed gate, sweeping divided brick
  // boulevard, oval grass roundabout, and the symmetrical 116 m 3-domed sandstone & terracotta main palace!
  {
    const [lx, lz] = world.fromLatLon(24.660578173451487, 67.84573110962071)
    const lumhs = new THREE.Group()
    lumhs.name = 'LUMHS Medical University Thatta'
    lumhs.position.set(lx, world.ground(lx, lz), lz)

    // --- Photo-matched procedural textures ---
    const ochreBlockTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#cfa05a'
      ctx.fillRect(0, 0, s, s)
      for (let r = 0; r < 20; r++) {
        const y = r * (s / 20)
        const off = (r % 2) * 16
        for (let c = -1; c < 10; c++) {
          const d = ((r * 17 + c * 13) & 15) - 8
          ctx.fillStyle = `rgb(${208 + d}, ${156 + Math.round(d * 0.8)}, ${84 + Math.round(d * 0.6)})`
          ctx.fillRect(c * 32 + off + 1, y + 1, 30, s / 20 - 1.8)
        }
      }
    }, 256, 4, 2)

    const gateBannerTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#f2ede2'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#9c3228'
      ctx.lineWidth = 6
      ctx.strokeRect(4, 4, s - 8, s - 8)
      ctx.fillStyle = '#1b1d20'
      ctx.font = 'bold 21px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('LIAQUAT UNIVERSITY OF MEDICAL & HEALTH SCIENCES', s / 2, s / 2)
    }, 512, 1, 1)

    const logoCrestTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#f2ede2'
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.48, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = '#cfa45e'
      ctx.lineWidth = 10
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2); ctx.stroke()
      ctx.fillStyle = '#1d758c'
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.34, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#f5f2ea'
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.25, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#1b7a48'
      ctx.beginPath(); ctx.arc(s / 2, s * 0.56, s * 0.14, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#e69f28'
      ctx.beginPath(); ctx.arc(s / 2, s * 0.36, s * 0.08, 0, Math.PI * 2); ctx.fill()
    }, 256, 1, 1)

    const dirSignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#0e6b6b'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 8
      ctx.strokeRect(8, 8, s - 16, s - 16)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 42px serif'
      ctx.textAlign = 'center'
      ctx.fillText('مين ڪيمپس', s / 2, s * 0.38)
      ctx.font = 'bold 34px sans-serif'
      ctx.fillText('↑ MAIN CAMPUS', s / 2, s * 0.74)
    }, 256, 1, 1)

    const brickPlazaTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#c5baaa'
      ctx.fillRect(0, 0, s, s)
      for (let r = 0; r < 16; r++) {
        const y = r * 16
        const off = (r % 2) * 16
        for (let c = -1; c < 10; c++) {
          const d = ((r * 19 + c * 7) & 15) - 8
          ctx.fillStyle = `rgb(${182 + d}, ${170 + d}, ${152 + d})`
          ctx.fillRect(c * 32 + off + 1, y + 1, 30, 14)
        }
      }
    }, 256, 8, 8)

    const winGridTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#25323d'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#ece8df'
      ctx.lineWidth = 8
      for (let x = 0; x <= s; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke()
      }
      for (let y = 0; y <= s; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke()
      }
    }, 256, 1, 2)

    const ochreMat = new THREE.MeshStandardMaterial({ map: ochreBlockTex, roughness: 0.82 })
    const terracottaMat = new THREE.MeshStandardMaterial({ color: '#9c362e', roughness: 0.78 })
    const creamTrimMat = new THREE.MeshStandardMaterial({ color: '#f2ece0', roughness: 0.68 })
    const domeCreamMat = new THREE.MeshStandardMaterial({ color: '#f4dfaf', roughness: 0.56 })
    const whiteColMat = new THREE.MeshStandardMaterial({ color: '#f3f1eb', roughness: 0.55 })
    const darkGlassMat = new THREE.MeshStandardMaterial({ map: winGridTex, roughness: 0.18, metalness: 0.52 })
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#3b802c', roughness: 0.92 })
    const plazaMat = new THREE.MeshStandardMaterial({ map: brickPlazaTex, roughness: 0.9 })
    const ironMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.5, metalness: 0.6 })
    const stepMat = new THREE.MeshStandardMaterial({ color: '#45484c', roughness: 0.86 })
    const woodBenchMat = new THREE.MeshStandardMaterial({ color: '#8f4828', roughness: 0.84 })

    /** Helper: classical cream/gold dome with stepped square clerestory drum & tiered beehive finial (Photos 3, 4, 5, 6!) */
    const addLumhsDome = (parent: THREE.Group, x: number, y: number, z: number, r: number, drumW: number) => {
      // Stepped yellow-sandstone drum with tiny dark arched clerestory windows
      const drum1 = new THREE.Mesh(new THREE.BoxGeometry(drumW, r * 0.48, drumW), ochreMat)
      drum1.position.set(x, y + r * 0.24, z); drum1.castShadow = true; parent.add(drum1)
      const cap1 = new THREE.Mesh(new THREE.BoxGeometry(drumW + 1.0, 0.55, drumW + 1.0), creamTrimMat)
      cap1.position.set(x, y + r * 0.5, z); parent.add(cap1)
      // Row of tiny arched dark clerestory windows across front & sides of drum
      for (const side of [-1, 1]) {
        for (let wi = -2; wi <= 2; wi++) {
          const w = new THREE.Mesh(new THREE.BoxGeometry(0.65, r * 0.24, 0.22), ironMat)
          w.position.set(x + wi * (drumW * 0.17), y + r * 0.26, z + side * (drumW / 2 + 0.04))
          parent.add(w)
        }
      }
      // Smooth golden-cream hemispherical dome
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), domeCreamMat)
      dome.scale.y = 0.96; dome.position.set(x, y + r * 0.52, z); dome.castShadow = true; parent.add(dome)
      // Iconic stepped tiered lotus/beehive finial
      for (let t = 0; t < 4; t++) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * (0.28 - t * 0.05), r * (0.32 - t * 0.05), 0.42, 16), domeCreamMat)
        ring.position.set(x, y + r * 1.44 + t * 0.4, z); parent.add(ring)
      }
      const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.14, 1.4, 12), domeCreamMat)
      tip.position.set(x, y + r * 1.44 + 2.1, z); parent.add(tip)
    }

    /** Helper: tall fluted white classical column with red-striped plinth */
    const addWhiteColumn = (parent: THREE.Group, x: number, y: number, z: number, h: number, r = 0.58) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r, h, 14), whiteColMat)
      col.position.set(x, y + h / 2, z); col.castShadow = true; parent.add(col)
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 0.92, 0.72, 14), whiteColMat)
      cap.position.set(x, y + h - 0.15, z); parent.add(cap)
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.35, 14), terracottaMat)
      band.position.set(x, y + 0.55, z); parent.add(band)
      const base = new THREE.Mesh(new THREE.BoxGeometry(r * 2.3, 0.5, r * 2.3), creamTrimMat)
      base.position.set(x, y + 0.25, z); parent.add(base)
    }

    const gateZ = 78
    if (lumhsGlb) {
      lumhs.add(prepGlb(lumhsGlb))
      // Crisp Canvas2D signboard banner + circular LUMHS emblem mounted onto Blender gate beam & medallion
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(29.8, 1.65), new THREE.MeshBasicMaterial({ map: gateBannerTex }))
      banner.position.set(0, 6.9, gateZ + 0.88); lumhs.add(banner)
      const bannerBack = banner.clone(); bannerBack.position.z = gateZ - 0.88; bannerBack.rotation.y = Math.PI; lumhs.add(bannerBack)
      const crestDisc = new THREE.Mesh(new THREE.CircleGeometry(2.95, 28), new THREE.MeshBasicMaterial({ map: logoCrestTex }))
      crestDisc.position.set(0, 9.85, gateZ + 0.88); lumhs.add(crestDisc)
      const crestDiscB = crestDisc.clone(); crestDiscB.position.z = gateZ - 0.88; crestDiscB.rotation.y = Math.PI; lumhs.add(crestDiscB)
      // Swaying median date palms + teal directional signs
      for (const pz of [40, 52, 64]) addDatePalm(lumhs, 0, 0.30, pz, 5.2, pz * 0.2)
      for (const [sx, sz] of [[15, 74], [-14, 10]] as [number, number][]) {
        const sBoard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.14), new THREE.MeshBasicMaterial({ map: dirSignTex }))
        sBoard.position.set(sx, 2.1, sz); lumhs.add(sBoard)
        for (const ox of [-1.2, 1.2]) {
          const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 6), whiteColMat)
          sp.position.set(sx + ox, 1.05, sz); lumhs.add(sp)
        }
      }
      // Campus vans, cars & visitors
      const addParkedCar = (vx: number, vz: number, col: string, van = false) => {
        const v = new THREE.Group()
        v.position.set(vx, 0.18, vz); v.rotation.y = Math.PI / 2
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(van ? 2.0 : 1.85, van ? 2.05 : 1.45, van ? 5.2 : 4.2),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.36 })
        )
        body.position.y = (van ? 2.05 : 1.45) / 2 + 0.3; body.castShadow = true; v.add(body)
        lumhs.add(v)
      }
      addParkedCar(9, -24, '#f3f4f6', true)
      addParkedCar(18, -23, '#3b424c')
      addParkedCar(25, -23, '#d0d6dc')
      const outfitCols = ['#1f5c8c', '#c84b52', '#e8e4dc', '#3b7548', '#b88642', '#703848']
      for (let i = 0; i < 16; i++) {
        const vx = -14 + i * 1.9
        const vz = -24 + (i % 3) * 3.2
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.15, 7), new THREE.MeshStandardMaterial({ color: outfitCols[i % outfitCols.length], roughness: 0.85 }))
        body.position.set(vx, 0.72, vz); lumhs.add(body)
        const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshStandardMaterial({ color: '#9c6e4e', roughness: 0.85 }))
        hd.position.set(vx, 1.48, vz); lumhs.add(hd)
      }
      // Keep procedural fallback helpers referenced cleanly when GLB is active
      void addLumhsDome; void addWhiteColumn; void plazaMat; void lawnMat; void woodBenchMat; void stepMat; void darkGlassMat; void ironMat; void ochreMat; void terracottaMat; void creamTrimMat
      group.add(lumhs)
      models.push(lumhs)
    } else {
    // Twin tall square sandstone & terracotta gate towers topped with white domes!
    for (const tx of [-17.5, 17.5]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 9.6, 5.2), ochreMat)
      tower.position.set(tx, 4.8, gateZ); tower.castShadow = true; lumhs.add(tower)
      const facePanel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 7.6, 5.32), terracottaMat)
      facePanel.position.set(tx, 4.4, gateZ); lumhs.add(facePanel)
      const tCornice = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.65, 6.1), creamTrimMat)
      tCornice.position.set(tx, 9.6, gateZ); lumhs.add(tCornice)
      const tWin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 5.42), ironMat)
      tWin.position.set(tx, 7.6, gateZ); lumhs.add(tWin)
      const tDome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), whiteColMat)
      tDome.position.set(tx, 9.9, gateZ); tDome.castShadow = true; lumhs.add(tDome)
    }

    // Main horizontal signboard beam + sweeping terracotta curved arch crown + circular LUMHS emblem!
    const beam = new THREE.Mesh(new THREE.BoxGeometry(30.4, 2.2, 1.4), terracottaMat)
    beam.position.set(0, 6.9, gateZ); beam.castShadow = true; lumhs.add(beam)
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(29.8, 1.65), new THREE.MeshBasicMaterial({ map: gateBannerTex }))
    banner.position.set(0, 6.85, gateZ + 0.72); lumhs.add(banner)
    const bannerBack = banner.clone(); bannerBack.position.z = gateZ - 0.72; bannerBack.rotation.y = Math.PI; lumhs.add(bannerBack)
    // Curved upper arch crown rising gracefully to central circular crest medallion
    const archCrown = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 12.2, 1.2, 24, 1, false, 0, Math.PI), terracottaMat)
    archCrown.rotation.z = Math.PI / 2; archCrown.rotation.y = Math.PI / 2
    archCrown.scale.set(0.12, 0.35, 1.18); archCrown.position.set(0, 8.0, gateZ); lumhs.add(archCrown)
    const crestRing = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 1.65, 24), creamTrimMat)
    crestRing.rotation.x = Math.PI / 2; crestRing.position.set(0, 9.6, gateZ); lumhs.add(crestRing)
    const crestDisc = new THREE.Mesh(new THREE.CircleGeometry(2.9, 24), new THREE.MeshBasicMaterial({ map: logoCrestTex }))
    crestDisc.position.set(0, 9.6, gateZ + 0.85); lumhs.add(crestDisc)
    const crestDiscB = crestDisc.clone(); crestDiscB.position.z = gateZ - 0.85; crestDiscB.rotation.y = Math.PI; lumhs.add(crestDiscB)

    // Central cream security guard booth + dark wrought-iron sliding gates
    const booth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 3.4), creamTrimMat)
    booth.position.set(0, 1.9, gateZ - 3.6); lumhs.add(booth)
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.75, 4.4), ochreMat)
    boothRoof.position.set(0, 4.1, gateZ - 3.6); lumhs.add(boothRoof)
    for (const gx of [-9.4, 9.4]) {
      const gateIron = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.8, 0.25), ironMat)
      gateIron.position.set(gx, 1.5, gateZ - 1.2); lumhs.add(gateIron)
    }

    // Ornamental perimeter fence: sandstone pillars + wrought-iron picket panels left & right (Photo 1!)
    for (let px = -76; px <= 76; px += 9.5) {
      if (Math.abs(px) < 19) continue
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.6, 1.3), ochreMat)
      pil.position.set(px, 1.8, gateZ); lumhs.add(pil)
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.35, 1.65), creamTrimMat)
      cap.position.set(px, 3.7, gateZ); lumhs.add(cap)
      if (px + 9.5 <= 76 && Math.abs(px + 9.5) >= 19) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.4, 0.2), ironMat)
        panel.position.set(px + 4.75, 1.6, gateZ); lumhs.add(panel)
      }
    }

    // Teal directional signboards ("MAIN CAMPUS") & wooden park benches (Photos 2 & 4!)
    for (const [sx, sz] of [[15, 74], [-14, 10]] as [number, number][]) {
      const sBoard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.14), new THREE.MeshBasicMaterial({ map: dirSignTex }))
      sBoard.position.set(sx, 2.1, sz); lumhs.add(sBoard)
      for (const ox of [-1.2, 1.2]) {
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 6), whiteColMat)
        sp.position.set(sx + ox, 1.05, sz); lumhs.add(sp)
      }
    }
    for (const [bx, bz] of [[11, 70], [-9, 2], [9, 2]] as [number, number][]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.58, 0.72), woodBenchMat)
      bench.position.set(bx, 0.48, bz); lumhs.add(bench)
    }

    // --- 3. PALATIAL 116 m WIDE 3-DOMED MAIN CAMPUS BUILDING (Photos 3, 4, 5 & 6!) ---
    const bldgZ = -48
    // Wide sandstone plinth & dark-grey granite grand entrance steps
    const bPlinth = new THREE.Mesh(new THREE.BoxGeometry(118, 1.4, 34), creamTrimMat)
    bPlinth.position.set(0, 0.7, bldgZ); bPlinth.receiveShadow = true; lumhs.add(bPlinth)
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(24, 0.34, 4.2 - st * 0.7), stepMat)
      step.position.set(0, 0.17 + st * 0.32, bldgZ + 19.2 - st * 0.35); lumhs.add(step)
    }

    // Main long golden-ochre sandstone palace facade (116 m × 12.6 m × 26 m!)
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(116, 12.6, 26), ochreMat)
    mainBody.position.set(0, 7.6, bldgZ); mainBody.castShadow = mainBody.receiveShadow = true; lumhs.add(mainBody)
    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(118, 0.9, 27.6), creamTrimMat)
    roofParapet.position.set(0, 14.1, bldgZ); lumhs.add(roofParapet)

    // Recessed terracotta-red vertical window bays + reflective glass grid + tall white pilasters across 116 m!
    for (let wx = -54; wx <= 54; wx += 6.0) {
      // Tall white pilaster between every bay
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.68, 12.6, 0.7), whiteColMat)
      pil.position.set(wx - 3.0, 7.6, bldgZ + 13.15); lumhs.add(pil)
      if (Math.abs(wx) < 11) continue
      const bay = new THREE.Mesh(new THREE.BoxGeometry(3.8, 10.6, 0.35), terracottaMat)
      bay.position.set(wx, 7.4, bldgZ + 13.02); lumhs.add(bay)
      const glass = new THREE.Mesh(new THREE.BoxGeometry(3.0, 9.4, 0.4), darkGlassMat)
      glass.position.set(wx, 7.4, bldgZ + 13.05); lumhs.add(glass)
    }

    // Sweeping semicircular central projecting portico + 6 colossal white classical columns (Photos 3, 4 & 5!)
    const porticoDeck = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 1.4, 24, 1, false, -Math.PI / 2, Math.PI), ochreMat)
    porticoDeck.position.set(0, 13.2, bldgZ + 11.5); porticoDeck.castShadow = true; lumhs.add(porticoDeck)
    const porticoLip = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 15.0, 0.65, 24, 1, false, -Math.PI / 2, Math.PI), creamTrimMat)
    porticoLip.position.set(0, 14.1, bldgZ + 11.5); lumhs.add(porticoLip)
    // Large central glazed entrance curtain wall
    const mainGlass = new THREE.Mesh(new THREE.BoxGeometry(10.5, 10.8, 0.5), darkGlassMat)
    mainGlass.position.set(0, 6.9, bldgZ + 13.1); lumhs.add(mainGlass)
    const mainDoor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 0.55), ironMat)
    mainDoor.position.set(0, 3.2, bldgZ + 13.12); lumhs.add(mainDoor)
    for (const [cx, cz] of [[-12.2, 15.2], [-9.2, 19.6], [-5.2, 22.8], [5.2, 22.8], [9.2, 19.6], [12.2, 15.2]] as [number, number][]) {
      addWhiteColumn(lumhs, cx, 1.4, bldgZ + cz, 11.4, 0.68)
    }

    // Two matching projecting end-wing columned entrance pavilions (Photo 6!)
    for (const ex of [-48, 48]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 13.4, 30), ochreMat)
      wing.position.set(ex, 8.0, bldgZ + 2); wing.castShadow = true; lumhs.add(wing)
      const wCap = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.85, 31.2), creamTrimMat)
      wCap.position.set(ex, 14.9, bldgZ + 2); lumhs.add(wCap)
      for (const ox of [-5.8, -2.8, 2.8, 5.8]) {
        addWhiteColumn(lumhs, ex + ox, 1.4, bldgZ + 17.6, 9.8, 0.48)
      }
      addLumhsDome(lumhs, ex, 15.2, bldgZ + 2, 5.2, 12.2)
    }

    // HUGE CENTRAL ICONIC CREAM/GOLD DOME on stepped clerestory drum!
    addLumhsDome(lumhs, 0, 14.4, bldgZ, 9.6, 22.5)

    // --- 4. CAMPUS VANS, CARS & VISITORS (Photos 4, 5 & 6!) ---
    const addParkedCar = (vx: number, vz: number, col: string, van = false) => {
      const v = new THREE.Group()
      v.position.set(vx, 0.18, vz); v.rotation.y = Math.PI / 2
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(van ? 2.0 : 1.85, van ? 2.05 : 1.45, van ? 5.2 : 4.2),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.36 })
      )
      body.position.y = (van ? 2.05 : 1.45) / 2 + 0.3; body.castShadow = true; v.add(body)
      lumhs.add(v)
    }
    addParkedCar(9, -24, '#f3f4f6', true) // White campus Hiace van (Photo 6!)
    addParkedCar(18, -23, '#3b424c')
    addParkedCar(25, -23, '#d0d6dc')

    const outfitCols = ['#1f5c8c', '#c84b52', '#e8e4dc', '#3b7548', '#b88642', '#703848']
    for (let i = 0; i < 16; i++) {
      const vx = -14 + i * 1.9
      const vz = -24 + (i % 3) * 3.2
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.15, 7), new THREE.MeshStandardMaterial({ color: outfitCols[i % outfitCols.length], roughness: 0.85 }))
      body.position.set(vx, 0.72, vz); lumhs.add(body)
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshStandardMaterial({ color: '#9c6e4e', roughness: 0.85 }))
      hd.position.set(vx, 1.48, vz); lumhs.add(hd)
    }

    group.add(lumhs)
    models.push(lumhs)
    }
  }

  // 11. HALEJI LAKE & WILDLIFE SANCTUARY (Ramsar Site, Thatta)
  // Exact user GPS pin: 24.787016392446343, 67.77029071231794 (flat 6.5 m water inside t_1_13.bin!)
  // Built directly from all 11 uploaded photos + YouTube video ScOAl2uw7I0 keyframes:
  // - 3 modern 2-story STDC Haleji Lake Resort villas + solar-topped reception wing overlooking water & marsh
  // - Shaded tree-lined concrete-curbed bund promenade + 4 dark-green steel thatched gazebos w/ concrete benches
  // - Iconic glass-walled waterside restaurant pavilion on concrete stilts + pink curved boat landing steps
  // - Bright-blue "HALEJI LAKE MOTEL" signboard & teal Wildlife Sanctuary watchtower signboard
  // - Dark-green & maroon wooden birdwatching motorboats + circling flock of white migratory waterbirds!
  // - Expansive golden-yellow Typha reed beds & calm olive-silver wetland water sheets front & rear!
  {
    const [hx, hz] = world.fromLatLon(24.787016392446343, 67.77029071231794)
    const waterY = 6.45
    const bundY = waterY + 2.35 // Elevated bund embankment above the calm lake water!
    const haleji = new THREE.Group()
    haleji.name = 'Haleji Lake & Wildlife Sanctuary'
    haleji.position.set(hx, waterY, hz)

    // --- Photo- & video-matched procedural textures ---
    const halejiWaterTex = canvasTex((ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s)
      grad.addColorStop(0, '#6a7a6e')
      grad.addColorStop(0.45, '#596b64')
      grad.addColorStop(1, '#788475')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 380; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(232,238,228,0.18)' : 'rgba(42,50,42,0.16)'
        ctx.fillRect((i * 61) % s, (i * 29) % s, 28, 1.8)
      }
    }, 256, 6, 6)

    const motelSignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#0c88c4'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 8
      ctx.strokeRect(8, 8, s - 16, s - 16)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 40px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('HALEJI LAKE', s / 2, s * 0.34)
      ctx.font = 'bold 36px sans-serif'
      ctx.fillText('MOTEL →', s / 2, s * 0.64)
      ctx.fillStyle = '#f2d04e'
      ctx.fillRect(36, s * 0.78, s - 72, 10)
    }, 256, 1, 1)

    const sancSignTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#1b5e3a'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#ece9df'
      ctx.lineWidth = 8
      ctx.strokeRect(8, 8, s - 16, s - 16)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 28px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('HALEJI LAKE', s / 2, s * 0.32)
      ctx.font = 'bold 22px sans-serif'
      ctx.fillText('WILDLIFE SANCTUARY', s / 2, s * 0.56)
      ctx.fillStyle = '#e6d068'
      ctx.font = '18px sans-serif'
      ctx.fillText('RAMSAR WETLAND SITE · THATTA', s / 2, s * 0.78)
    }, 512, 1, 1)

    const glassWallTex = canvasTex((ctx, s) => {
      ctx.fillStyle = '#2d454c'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = '#e8e4dc'
      ctx.lineWidth = 6
      for (let x = 0; x <= s; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke()
      }
      ctx.fillStyle = 'rgba(220,235,235,0.18)'
      ctx.fillRect(0, 0, s, s * 0.38)
    }, 256, 4, 1)

    const villaWhiteMat = new THREE.MeshStandardMaterial({ color: '#f1ede3', roughness: 0.8 })
    const villaBeigeMat = new THREE.MeshStandardMaterial({ color: '#cbb99a', roughness: 0.84 })
    const winDarkMat = new THREE.MeshStandardMaterial({ color: '#263038', roughness: 0.24, metalness: 0.45 })
    const glassPavMat = new THREE.MeshStandardMaterial({ map: glassWallTex, roughness: 0.16, metalness: 0.55 })
    const bundDirtMat = new THREE.MeshStandardMaterial({ color: '#c4b192', roughness: 0.96 })
    const curbMat = new THREE.MeshStandardMaterial({ color: '#ded9ce', roughness: 0.88 })
    const thatchMat = new THREE.MeshStandardMaterial({ color: '#9c7d50', roughness: 0.96 })
    const darkGreenSteel = new THREE.MeshStandardMaterial({ color: '#1b472f', roughness: 0.6, metalness: 0.35 })
    const goldReedMat = new THREE.MeshStandardMaterial({ color: '#c29f46', roughness: 0.96 })
    const greenReedMat = new THREE.MeshStandardMaterial({ color: '#6b7e34', roughness: 0.94 })
    const treeLeafMat = new THREE.MeshStandardMaterial({ color: '#39622a', roughness: 0.9 })
    const treeBarkMat = new THREE.MeshStandardMaterial({ color: '#564332', roughness: 0.94 })
    const pinkJettyMat = new THREE.MeshStandardMaterial({ color: '#d8aaa2', roughness: 0.86 })
    const waterMat = makeWaterMaterial({ shallow: '#6c877b', deep: '#354f4b', opacity: 0.88, waveScale: 0.075, speed: 0.68, edgeFade: 0.12 })
    const rearMarshMat = makeWaterMaterial({ shallow: '#819488', deep: '#4d6056', opacity: 0.82, waveScale: 0.085, speed: 0.55, edgeFade: 0.15 })

    const addHalejiTree = (tx: number, ty: number, tz: number, sc = 1) => {
      const tr = new THREE.Group()
      tr.position.set(tx, ty, tz)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * sc, 0.32 * sc, 4.2 * sc, 7), treeBarkMat)
      trunk.position.y = 2.1 * sc; trunk.castShadow = true; tr.add(trunk)
      for (const [px, py, pz, pr] of [[0, 5.2, 0, 2.9], [1.6, 4.5, 0.8, 2.2], [-1.5, 4.4, -0.7, 2.1], [0.3, 6.2, -0.4, 2.0]] as [number, number, number, number][]) {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(pr * sc, 10, 8), treeLeafMat)
        crown.position.set(px * sc, py * sc, pz * sc); crown.castShadow = true; tr.add(crown)
      }
      haleji.add(tr)
    }

    /** Golden-yellow Typha reed bed clump island (exact Photos 4, 9 & 11!) */
    const addGoldenReeds = (rx: number, rz: number, wx: number, wz: number, count: number, greenMix = false) => {
      const geo = new THREE.ConeGeometry(0.65, 2.2, 5)
      const inst = new THREE.InstancedMesh(geo, greenMix ? greenReedMat : goldReedMat, count)
      const dm = new THREE.Object3D()
      for (let i = 0; i < count; i++) {
        const px = rx + (((i * 73) % 100) / 100 - 0.5) * wx
        const pz = rz + (((i * 41) % 100) / 100 - 0.5) * wz
        const s = 0.75 + (i % 5) * 0.22
        dm.position.set(px, 0.6 + (i % 3) * 0.16, pz)
        dm.scale.set(s * 1.1, s * 1.1, s * 1.1)
        dm.rotation.set(((i % 5) - 2) * 0.08, i * 0.7, ((i % 7) - 3) * 0.06)
        dm.updateMatrix()
        inst.setMatrixAt(i, dm.matrix)
      }
      haleji.add(inst)
    }

    /** Rustic dark-green steel gable thatched gazebo w/ curved white concrete benches (Photo 7 & video f_05/f_07!) */
    const addGazebo = (gx: number, gz: number) => {
      const g = new THREE.Group()
      g.position.set(gx, bundY - waterY + 0.06, gz)
      const pad = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 4.6), curbMat)
      pad.receiveShadow = true; g.add(pad)
      for (const px of [-2.3, 2.3]) for (const pz of [-1.8, 1.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.0, 6), darkGreenSteel)
        post.position.set(px, 1.5, pz); g.add(post)
      }
      // Pitched gable thatch roof
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.26, 3.1), thatchMat)
        slope.position.set(0, 3.45, side * 1.18)
        slope.rotation.x = side * 0.52
        slope.castShadow = true; g.add(slope)
      }
      // Two curved white concrete picnic benches + table
      for (const bz of [-0.95, 0.95]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.52, 0.56), curbMat)
        bench.position.set(0, 0.38, bz); g.add(bench)
      }
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.72, 0.8), curbMat)
      tbl.position.set(0, 0.48, 0); g.add(tbl)
      haleji.add(g)
    }

    /** Traditional painted wooden birdwatching motorboat (Photo 6!) */
    const addHalejiBoat = (bx: number, bz: number, yaw: number, hullCol: string) => {
      const b = new THREE.Group()
      b.position.set(bx, 0.08, bz); b.rotation.y = yaw
      const shape = new THREE.Shape()
      shape.moveTo(0, 4.2); shape.quadraticCurveTo(1.1, 1.8, 1.0, -0.8)
      shape.lineTo(0.8, -4.0); shape.lineTo(-0.8, -4.0); shape.lineTo(-1.0, -0.8)
      shape.quadraticCurveTo(-1.1, 1.8, 0, 4.2)
      const hGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.56, bevelEnabled: false })
      hGeo.rotateX(Math.PI / 2)
      const hull = new THREE.Mesh(hGeo, new THREE.MeshStandardMaterial({ color: hullCol, roughness: 0.52 }))
      hull.position.y = 0.52; hull.castShadow = true; b.add(hull)
      for (let i = 0; i < 3; i++) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.45), curbMat)
        seat.position.set(0, 0.48, -2.0 + i * 1.8); b.add(seat)
      }
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, 0.58), new THREE.MeshStandardMaterial({ color: '#1c2026', roughness: 0.4 }))
      motor.position.set(0, 0.72, -4.15); b.add(motor)
      haleji.add(b)
      return b
    }

    // --- 1. EXPANSIVE GLASSY LAKE WATER & REAR MARSH WETLAND (Photos 1, 4, 9 & 11!) ---
    const mainLake = new THREE.Mesh(new THREE.PlaneGeometry(540, 320), waterMat)
    mainLake.rotation.x = -Math.PI / 2
    mainLake.position.set(0, 0.06, -155) // North expanse of Haleji Lake!
    mainLake.receiveShadow = true; haleji.add(mainLake)

    const rearMarsh = new THREE.Mesh(new THREE.PlaneGeometry(460, 175), rearMarshMat)
    rearMarsh.rotation.x = -Math.PI / 2
    rearMarsh.position.set(0, 0.08, 128) // Rear wetland plain seen behind the 3 villas (Photos 1 & 9!)
    haleji.add(rearMarsh)

    // --- 2. SHADED TREE-LINED BUND PROMENADE EMBANKMENT (Photos 8 & video f_06/f_08!) ---
    const relBundY = bundY - waterY
    const bund = new THREE.Mesh(new THREE.BoxGeometry(310, relBundY + 0.6, 36), bundDirtMat)
    bund.position.set(0, (relBundY - 0.6) / 2, 18)
    bund.receiveShadow = true; haleji.add(bund)
    // Clean pale concrete curbs lining both edges of the promenade road!
    for (const cz of [1.2, 11.2]) {
      const cLip = new THREE.Mesh(new THREE.BoxGeometry(285, 0.42, 0.75), curbMat)
      cLip.position.set(0, relBundY + 0.16, cz); haleji.add(cLip)
    }
    // Low white border curb separating promenade from rear marshland (video f_08!)
    const rearCurb = new THREE.Mesh(new THREE.BoxGeometry(270, 0.85, 0.55), villaWhiteMat)
    rearCurb.position.set(0, relBundY + 0.4, 35.2); haleji.add(rearCurb)

    // 4 thatched gazebos overlooking the glassy lake along the promenade!
    for (const gx of [-110, -78, 72, 108]) addGazebo(gx, 4.6)

    // Bright-blue "HALEJI LAKE MOTEL →" signboard at bund road edge (video f_02!)
    const mSign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.14), new THREE.MeshBasicMaterial({ map: motelSignTex }))
    mSign.position.set(-54, relBundY + 2.4, 12.2); haleji.add(mSign)
    for (const ox of [-1.2, 1.2]) {
      const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5), darkGreenSteel)
      mp.position.set(-54 + ox, relBundY + 1.3, 12.2); haleji.add(mp)
    }

    // --- 3. STDC HALEJI LAKE RESORT: 3 MODERN 2-STORY VILLAS + SOLAR RECEPTION WING (Photos 1, 2 & 9!) ---
    for (let i = 0; i < 3; i++) {
      const vx = -28 + i * 28
      const villa = new THREE.Group()
      villa.position.set(vx, relBundY, 24)
      // Lower & upper white-and-beige villa blocks
      const body = new THREE.Mesh(new THREE.BoxGeometry(22.5, 9.2, 14.2), villaWhiteMat)
      body.position.y = 4.6; body.castShadow = body.receiveShadow = true; villa.add(body)
      // Beige sandstone parapet & horizontal band trim
      const trimMid = new THREE.Mesh(new THREE.BoxGeometry(23.1, 0.55, 14.8), villaBeigeMat)
      trimMid.position.y = 4.7; villa.add(trimMid)
      const trimTop = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.85, 14.9), villaBeigeMat)
      trimTop.position.y = 9.3; villa.add(trimTop)
      // Raised rooftop stair-head tower (distinctive skyline in Photos 1 & 9!)
      const stairHead = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 5.2), villaWhiteMat)
      stairHead.position.set(-2.2, 11.2, -1.8); stairHead.castShadow = true; villa.add(stairHead)
      const shCap = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.45, 5.6), villaBeigeMat)
      shCap.position.set(-2.2, 12.9, -1.8); villa.add(shCap)
      // Wide dark-framed glass sliding windows + cantilevered balconies overlooking the lake (-Z!)
      for (const wx of [-6.8, 0, 6.8]) {
        for (const wy of [2.4, 6.9]) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.7, 0.24), winDarkMat)
          win.position.set(wx, wy, -7.14); villa.add(win)
        }
        const balc = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, 1.8), villaBeigeMat)
        balc.position.set(wx, 5.1, -7.9); villa.add(balc)
        const rail = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.95, 0.14), winDarkMat)
        rail.position.set(wx, 5.7, -8.72); villa.add(rail)
      }
      haleji.add(villa)
    }
    // Single-story flanking reception/staff wing topped with angled solar panels (Photos 1 & 9 left side!)
    const wing = new THREE.Mesh(new THREE.BoxGeometry(26, 4.4, 11.5), villaBeigeMat)
    wing.position.set(-54, relBundY + 2.2, 24.5); wing.castShadow = true; haleji.add(wing)
    for (let sp = 0; sp < 4; sp++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 2.8), new THREE.MeshStandardMaterial({ color: '#1b2636', roughness: 0.22, metalness: 0.6 }))
      panel.position.set(-62 + sp * 5.2, relBundY + 4.95, 24.5); panel.rotation.x = -0.35; haleji.add(panel)
    }

    // --- 4. WATERSIDE GLASS-WALLED RESTAURANT PAVILION ON STILTS & PINK JETTY (Photos 5 & 10!) ---
    const pav = new THREE.Group()
    pav.position.set(-62, 0.1, -9)
    // Concrete stilt piers rising straight out of the calm water!
    for (let px = -19; px <= 19; px += 4.75) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, relBundY + 1.1, 1.1), curbMat)
      pier.position.set(px, (relBundY - 0.1) / 2, -3.2); pav.add(pier)
    }
    // Platform deck + full glass-walled restaurant hall + white railing
    const pDeck = new THREE.Mesh(new THREE.BoxGeometry(42, 0.45, 11.5), curbMat)
    pDeck.position.set(0, relBundY + 0.1, 0); pav.add(pDeck)
    const pGlass = new THREE.Mesh(new THREE.BoxGeometry(39, 3.8, 9.2), glassPavMat)
    pGlass.position.set(0, relBundY + 2.1, 0.4); pGlass.castShadow = true; pav.add(pGlass)
    const pRoof = new THREE.Mesh(new THREE.BoxGeometry(41, 0.55, 10.6), curbMat)
    pRoof.position.set(0, relBundY + 4.2, 0.2); pav.add(pRoof)
    const pRail = new THREE.Mesh(new THREE.BoxGeometry(42, 0.9, 0.18), villaWhiteMat)
    pRail.position.set(0, relBundY + 0.72, -5.65); pav.add(pRail)
    haleji.add(pav)

    // Adjacent pink/cream curved concrete boat jetty steps descending to water (Photo 10!)
    const jetty = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.2, 12.0), pinkJettyMat)
    jetty.position.set(-96, 0.65, -4.5); jetty.receiveShadow = true; haleji.add(jetty)

    // --- 5. WILDLIFE SANCTUARY BIRDWATCHING TOWER & SIGNBOARD ---
    const wt = new THREE.Group()
    wt.position.set(58, relBundY, 4)
    for (const px of [-2.2, 2.2]) for (const pz of [-2.2, 2.2]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.6, 0.45), villaBeigeMat)
      leg.position.set(px, 4.8, pz); leg.castShadow = true; wt.add(leg)
    }
    const wtDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 6.8), curbMat)
    wtDeck.position.y = 9.6; wt.add(wtDeck)
    const wtRail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.0, 0.22), darkGreenSteel)
    wtRail.position.set(0, 10.35, -3.28); wt.add(wtRail)
    const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.2, 4), thatchMat)
    wtRoof.rotation.y = Math.PI / 4; wtRoof.position.y = 13.4; wt.add(wtRoof)
    for (const px of [-2.8, 2.8]) for (const pz of [-2.8, 2.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 6), darkGreenSteel)
      post.position.set(px, 11.1, pz); wt.add(post)
    }
    const sancBoard = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.2, 0.16), new THREE.MeshBasicMaterial({ map: sancSignTex }))
    sancBoard.position.set(0, 3.2, 2.5); wt.add(sancBoard)
    haleji.add(wt)

    // --- 6. SHADE TREES, GOLDEN REED BEDS, BOATS & MIGRATORY BIRDS ---
    const bundTreeXs = [-138, -118, -94, -44, -22, 0, 22, 44, 68, 92, 118, 138]
    bundTreeXs.forEach((tx, idx) => {
      addHalejiTree(tx, relBundY, 13.5 + (idx % 2) * 1.8, 1.05 + (idx % 3) * 0.18)
      if (idx % 2 === 0) addHalejiTree(tx + 9, relBundY, 0.8, 1.15)
    })

    // Dense sweeping golden-yellow reed beds around lake edges & rear marsh (Photos 4, 9 & 11!)
    addGoldenReeds(-120, -28, 70, 20, 65, false)
    addGoldenReeds(24, -36, 95, 24, 80, false)
    addGoldenReeds(118, -22, 72, 22, 60, true)
    addGoldenReeds(-20, -142, 120, 22, 75, false)
    addGoldenReeds(95, -165, 95, 26, 60, true)
    // Rear marsh scattered reed islands (exact Photo 1 & Photo 9 background!)
    addGoldenReeds(-65, 76, 130, 30, 75, true)
    addGoldenReeds(58, 86, 140, 32, 75, false)
    addGoldenReeds(0, 142, 220, 28, 85, true)

    // 4 painted wooden birdwatching motorboats gently bobbing (Photo 6!)
    const hBoats: { mesh: THREE.Object3D; phase: number }[] = [
      { mesh: addHalejiBoat(-96, -16, 1.35, '#1b6346'), phase: 0.0 },
      { mesh: addHalejiBoat(-86, -24, 1.58, '#8c3138'), phase: 1.4 },
      { mesh: addHalejiBoat(-106, -22, 1.18, '#2d5c4c'), phase: 2.7 },
      { mesh: addHalejiBoat(22, -18, 1.75, '#7c342f'), phase: 3.9 },
    ]

    // Flock of 18 white migratory waterbirds (egrets/pelicans) circling gently above Haleji Lake!
    const birds: { mesh: THREE.Group; radius: number; speed: number; y: number; phase: number }[] = []
    const birdMat = new THREE.MeshBasicMaterial({ color: '#f5f6f4', side: THREE.DoubleSide })
    for (let i = 0; i < 18; i++) {
      const b = new THREE.Group()
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.42), birdMat)
      wingL.position.x = -0.65; b.add(wingL)
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.42), birdMat)
      wingR.position.x = 0.65; b.add(wingR)
      haleji.add(b)
      birds.push({
        mesh: b,
        radius: 58 + (i % 5) * 28,
        speed: 0.14 + (i % 4) * 0.04,
        y: 26 + (i % 6) * 6,
        phase: (i / 18) * Math.PI * 2,
      })
    }

    animHooks.push((t: number) => {
      halejiWaterTex.offset.x = (t * 0.008) % 1
      halejiWaterTex.offset.y = (t * 0.005) % 1
      for (const hb of hBoats) {
        hb.mesh.position.y = 0.08 + Math.sin(t * 1.4 + hb.phase) * 0.05
        hb.mesh.rotation.z = Math.sin(t * 1.0 + hb.phase) * 0.02
      }
      for (const br of birds) {
        const a = t * br.speed + br.phase
        const x = Math.cos(a) * br.radius
        const z = -92 + Math.sin(a) * (br.radius * 0.62)
        br.mesh.position.set(x, br.y + Math.sin(t * 1.8 + br.phase) * 1.2, z)
        br.mesh.rotation.y = -a
        br.mesh.rotation.z = Math.sin(t * 5.2 + br.phase) * 0.25
      }
    })

    group.add(haleji)
    models.push(haleji)
  }

  // Post-process passes: tactile PBR bump relief, alpha-cutout neem/babul foliage cards & dynamic night/dusk lighting!
  applyPbrDepth(group)
  upgradeFoliageCards(group)
  const nightLights = createNightLighting(group)

  return {
    group,
    models,
    update: (t: number, sky?: SkyState) => {
      for (const fn of animHooks) fn(t)
      if (sky) {
        updateWaterShaders(sky)
        nightLights.update(sky.dim)
      }
    },
  }
}
