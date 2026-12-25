import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import './style.css'
import { Atlas } from './atlas.ts'
import { Atmosphere, TIME_CHOICES } from './atmosphere.ts'
import { Soundscape } from './audio.ts'
import { Benches } from './benches.ts'
import { Chat } from './chat.ts'
import { Crew } from './crew.ts'
import { HAZE } from './daylight.ts'
import { Detail } from './detail.ts'
import { Dressing } from './dressing.ts'
import { Drone } from './drone.ts'
import { Kites } from './glider.ts'
import { Grass } from './ground.ts'
import { Fade } from './fade.ts'
import { far, Guide, lasting } from './guide.ts'
import { Headlights } from './headlights.ts'
import { Hud, setStatus } from './hud.ts'
import { store } from './store.ts'
import { Input } from './input.ts'
import { Jobs } from './jobs.ts'
import { keptClear, type Plot } from './keepout.ts'
import { blow, loadKit } from './kit.ts'
import { Minimap } from './minimap.ts'
import { Pace } from './pace.ts'
import { Picture } from './picture.ts'
import { Pedestrians, type Vehicle } from './pedestrians.ts'
import { Physics } from './physics.ts'
import { Planting } from './planting.ts'
import { Player } from './player.ts'
import { Rides } from './rides.ts'
import { RoadNet } from './roads.ts'
import { Light, makeHorizon, makeSky, type Grounds } from './scenery.ts'
import { City } from './tiles.ts'
import { timed, timings } from './timing.ts'
import { served } from './served.ts'
import { loadShapes, Traffic } from './traffic.ts'
import { Trip, type Card } from './trip.ts'
import { buildThattaLandmarks } from './thatta-landmarks.ts'
import { Visor } from './visor.ts'
import { Welcome } from './welcome.ts'
import { World } from './world.ts'
import { initLang, mountLangButton, t, toggleLang, tPlace } from './i18n.ts'

async function start() {
  initLang()
  const welcome = new Welcome()
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!
  // Phones draw straight to the screen. Elsewhere picture.ts smooths the edges, so the canvas need not.
  const direct = matchMedia('(pointer: coarse)').matches
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: direct, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true

  const picture = direct ? null : new Picture()

  const world = await World.load()
  const scene = new THREE.Scene()
  const fog = scene.fog = new THREE.FogExp2(HAZE, 0.000038)
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 70000)
  const drone = new Drone(world, camera)
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const city = new City(world, anisotropy)
  const crew = Crew.start(world)
  city.upload = (texture) => renderer.initTexture(texture)
  city.onTile = (tile, map) => crew?.tell({ type: 'tile', tile: tile.index, map })
  if (renderer.extensions.has('EXT_texture_compression_bptc')) city.packer = crew
  const benches = new Benches(world, city)
  const detail = new Detail(city, anisotropy)
  const sky = makeSky()
  const light = new Light()
  const [physics, kit, jet] = await Promise.all([
    Physics.create(world, city), loadKit(), loadShapes('jet'),
  ])
  const grounds: Grounds = {
    contains: () => false,
    roofed: () => false,
    shoeless: () => false,
  }
  const noLanes = { x: new Float64Array(0), z: new Float64Array(0), near: new Map<number, number[]>() }
  const plots: Plot[] = []
  const addBoxPlot = (x: number, z: number, halfX: number, halfZ: number) => {
    plots.push({ x, z, facing: [0, 1], shape: { kind: 'box', halfX, halfZ } })
  }
  const addLatLonPlot = (lat: number, lon: number, halfX: number, halfZ: number) => {
    const [x, z] = world.fromLatLon(lat, lon)
    addBoxPlot(x, z, halfX, halfZ)
  }
  // Shah Jahan Mosque + rotated Chaharbagh east garden + triple-arched entry gate (exact 17.3 deg angle!)
  const mosqueMark = world.info.landmarks['Shah Jahan Mosque']?.centre
  if (mosqueMark) {
    const ang = 0.302
    const cx = mosqueMark[0] + Math.cos(ang) * 50
    const cz = mosqueMark[1] - Math.sin(ang) * 50
    plots.push({
      x: cx, z: cz,
      facing: [Math.sin(ang), Math.cos(ang)],
      shape: { kind: 'box', halfX: 112, halfZ: 60 },
    })
  }
  // Exact UNESCO Makli Necropolis polygon + safety boxes around every individual monument
  const makliRect = world.info.landmarks['Makli Necropolis']?.rect
  if (makliRect && makliRect.length > 3) {
    // facing [0, 1] maps local(x, z) -> [dz*0 - dx*1, dx*0 + dz*1] = [-dx, dz], so mirror x for polygon!
    plots.push({
      x: 0, z: 0, facing: [0, 1],
      shape: { kind: 'campus', edge: makliRect.map(([px, pz]) => [-px, pz]) },
    })
  }
  for (const key of ['Jam Nizamuddin II', 'Jam Mubarak Khan', 'Diwan Shurfa Khan', 'Mirza Isa Khan Tarkhan', 'Mirza Jani Tarkhan']) {
    const c = world.info.landmarks[key]?.centre
    if (c) addBoxPlot(c[0], c[1], 44, 44)
  }
  addLatLonPlot(24.745375, 67.897431, 34, 38) // Qadam Gah Mola Ali + Madarsa Imam Mehdi
  addLatLonPlot(24.75195, 67.90065, 24, 24) // Makli Temple
  for (const [rlat, rlon, hx, hz] of [
    [24.7520, 67.9012, 95, 70],
    [24.7514, 67.9030, 145, 95], // Clear road curve, marsh lakes & Makli cliff view of stray tall trees!
    [24.7501, 67.9056, 125, 65],
    [24.7492, 67.9092, 120, 48],
  ] as [number, number, number, number][]) {
    addLatLonPlot(rlat, rlon, hx, hz)
  }
  addLatLonPlot(24.7480, 67.9128, 155, 118)  // Sports Complex Thatta, 400m track & rear ponds (south of N-5!)
  addLatLonPlot(24.7496, 67.9129, 115, 95)   // Cultural Complex, City Museum & Public Library (north of N-5!)
  addLatLonPlot(24.747407, 67.896121, 96, 84) // Connected Sindh University & Degree College campus
  addLatLonPlot(24.660578, 67.845731, 108, 118) // LUMHS Medical University grand gate, lawns & 3-domed palace
  addLatLonPlot(24.787016, 67.770291, 175, 195) // Haleji Lake STDC Resort, bund promenade, watchtower & marsh
  addLatLonPlot(24.7060336, 67.87887, 92, 92) // Kalan Kot Fort plateau, mosque & sunken tank
  const bridgeMark = world.info.landmarks['Thatta–Sujawal Bridge']?.centre
  if (bridgeMark) addBoxPlot(bridgeMark[0] + 480, bridgeMark[1], 960, 220) // Doolah Darya Khan Bridge + Indus channel!
  addLatLonPlot(24.9046, 68.0558, 125, 310) // Keenjhar STDC Resort, picnic beach & bund
  addLatLonPlot(24.9362, 68.0449, 45, 45)   // Noori Jam Tamachi Mazhaar lake ring

  crew?.tell({ type: 'grounds', plots, lanes: noLanes, planted: [] })
  const planting = new Planting(world, city, keptClear(world, plots, noLanes), [])
  const dressing = new Dressing(world, city, kit.shapes, kit.material, kit.lamp, planting, crew)
  physics.dressing = detail.dressing = dressing
  const gltfLoader = new GLTFLoader()
  const loadGlb = (file: string) => gltfLoader.loadAsync(served(`models/${file}`)).then((g) => g.scene, () => undefined)
  const [mosqueGlb, isaGlb, shurfaGlb, janiGlb, jamNizGlb, jamMubGlb, lumhsGlb, hubGlb, sportsGlb, qadamGlb, kalanGlb, bridgeGlb, keenjharGlb, nooriGlb, uniCollegeGlb] = await Promise.all([
    loadGlb('shah-jahan-mosque.glb'),
    loadGlb('mirza-isa-khan.glb'),
    loadGlb('diwan-shurfa-khan.glb'),
    loadGlb('mirza-jani-tarkhan.glb'),
    loadGlb('jam-nizamuddin.glb'),
    loadGlb('jam-mubarak-khan.glb'),
    loadGlb('lumhs-campus.glb'),
    loadGlb('cultural-hub.glb'),
    loadGlb('sports-complex.glb'),
    loadGlb('qadam-gah.glb'),
    loadGlb('kalan-kot.glb'),
    loadGlb('doolah-bridge.glb'),
    loadGlb('keenjhar-resort.glb'),
    loadGlb('noori-mazhaar.glb'),
    loadGlb('uni-college.glb'),
  ])
  const thatta = buildThattaLandmarks(world, mosqueGlb, {
    'Mirza Isa Khan Tarkhan': isaGlb,
    'Diwan Shurfa Khan': shurfaGlb,
    'Mirza Jani Tarkhan': janiGlb,
    'Jam Nizamuddin II': jamNizGlb,
    'Jam Mubarak Khan': jamMubGlb,
  }, lumhsGlb, hubGlb, sportsGlb, {
    qadamGah: qadamGlb,
    kalanKot: kalanGlb,
    bridge: bridgeGlb,
    keenjhar: keenjharGlb,
    noori: nooriGlb,
    uniCollege: uniCollegeGlb,
  })
  for (const model of thatta.models) physics.addModel(model)
  const grass = new Grass(world)
  const traffic = await Traffic.create(world, city, physics, (x, z) => !grounds.contains(x, z))
  const people = await Pedestrians.load(world, city, physics, dressing, grounds, {})
  const player = new Player(world, city, physics, new Input(canvas), camera, drone, grounds, traffic.shapes, jet)
  welcome.attach({
    wear: (look) => player.wear(look),
    // Spawn on foot in Thatta looking toward Shah Jahan Mosque.
    begin: () => {
      if (player.mode !== 'drone') return
      const [x, z] = world.info.landmarks['Shah Jahan Mosque'].centre
      const view = drone.viewOf(x, z, 260, 48, 160)
      drone.jump(view)
      camera.rotation.set(view.pitch, view.yaw, 0, 'YXZ')
      player.go('walk')
    },
  })
  player.onCar = (at) => traffic.clear(at)
  const net = new RoadNet()
  let joining: Generator<void> | null = null
  let sent = false
  const guide = new Guide(world, player, net)
  const atlas = new Atlas(world, city, player, guide, [])
  const trip = new Trip()
  const fade: Fade = new Fade((): boolean => state.settled)
  const rides: Rides = new Rides(player, traffic, guide, net, atlas, trip, camera, fade)
  const jobs = new Jobs(world, city, physics, player, guide, net, trip)
  const chat = new Chat(people, player, world)
  guide.onArrive = (place) => trip.tell(t('You have arrived'), tPlace(place.name))
  const find = () => {
    if (player.taxi) rides.ask()
    else atlas.open({
      title: 'Where to?',
      choices: [
        { label: 'Show me the way', pick: (place) => guide.set(place) },
        { label: 'Take a taxi there', pick: (place) => {
          guide.set(place)
          rides.hail()
        } },
      ],
      other: guide.place && !jobs.busy ? { label: 'Stop showing the way', pick: () => guide.clear() } : undefined,
    })
  }
  const card = (): Card | null => chat.card ?? rides.card ?? jobs.card ?? (guide.place && {
    pointer: guide.pointer, title: guide.words, note: `${tPlace(guide.place.name)} · ${far(guide.left)} · ${lasting(guide.seconds)}`,
    choices: [{ label: t('Cancel'), key: 'X', pick: () => guide.clear() }],
  })
  const kites = new Kites(world)
  scene.add(sky, light.group, city.group, makeHorizon(world), thatta.group, player.group, kites.mesh, dressing.group, grass.mesh, traffic.group, people.group, guide.group, jobs.group)
  const saved = store.load()
  // ?time=night and ?weather=65 (a WMO weather code) show a particular sky.
  const asked = new URLSearchParams(location.search)
  const time = TIME_CHOICES.find((it) => it === asked.get('time')) ?? saved.prefs.time
  const air = new Atmosphere(fog, light, time, asked.has('weather') ? Number(asked.get('weather')) : null,
    (time) => store.savePrefs({ ...store.load().prefs, time }))
  air.finished = picture !== null
  const lights = new Headlights()
  scene.add(air.rain.mesh, lights.group)
  const sound = new Soundscape(saved.prefs.muted, (muted) => store.savePrefs({ ...store.load().prefs, muted }))
  player.jet.onFeat = (title, note) => trip.tell(title, note, 3.5)
  player.jet.onBoom = () => sound.boom()
  // Too close to a building: it goes dark, and they are back up in the sky.
  player.jet.onCrash = () => {
    trip.tell(t('Too close'), t('Back up to a safe height'), 5)
    const again = () => {
      if (player.mode === 'fly') player.relaunch()
    }
    if (fade.busy) again()
    else fade.through(again)
  }
  const visor = new Visor(player, camera)
  sound.mount(document.querySelector('#hud-right')!)
  air.mount(document.querySelector('#hud-right')!)
  mountLangButton(document.querySelector('#hud-right')!)
  const minimap: Minimap = new Minimap(world, city, player, traffic, guide, saved.prefs.map,
    (map) => store.savePrefs({ ...store.load().prefs, map }), find, (): { x: number; z: number } | null => rides.coming)
  addEventListener('keydown', (event) => {
    if (event.repeat || document.body.classList.contains('welcoming')) return
    if (event.code === 'KeyM') sound.setMuted(!sound.muted)
    if (event.code === 'KeyT') air.next()
    if (event.code === 'KeyN') minimap.toggle()
    if (event.code === 'KeyU') toggleLang()
    if (event.code === 'KeyG' && !event.metaKey && !event.ctrlKey) find()
  })
  const hud = new Hud(world, drone, player, saved.prefs, (prefs) => store.savePrefs({ ...store.load().prefs, labels: prefs.labels }), find)

  // Start overlooking Shah Jahan Mosque's east garden, fountain pool & twin domes.
  // ?at=x,z,height,yaw,pitch opens a particular view instead.
  // Otherwise resume the last visit.
  const at = new URLSearchParams(location.search).get('at')?.split(',').map(Number)
  if (at?.length === 5 && at.every(Number.isFinite)) {
    const [x, z, height, yaw, pitch] = at
    drone.jump({ position: new THREE.Vector3(x, world.ground(x, z) + height, z), yaw, pitch })
  } else if (saved.last) {
    player.restore(saved.last)
    physics.follow(player.position)
  } else {
    // Start overlooking the iconic East garden, T-shaped blue fountain pool & twin domes (matching Photos 4 & 5!)
    const [tx, tz] = world.info.landmarks['Shah Jahan Mosque'].centre
    drone.jump({ position: new THREE.Vector3(tx + 115, world.ground(tx + 115, tz) + 46, tz), yaw: Math.PI / 2, pitch: -0.34 })
  }

  const remember = () => {
    const { mode, position } = player
    const { yaw, pitch } = player.view()
    store.saveLast({ mode: mode === 'ride' ? 'walk' : mode, x: position.x, y: position.y, z: position.z, yaw, pitch })
  }
  addEventListener('pagehide', remember)
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') remember()
  })

  // Shapes are let go of once the graphics card has them, so if it is reset, start again from the same place.
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.setAnimationLoop(null)
    remember()
    location.reload()
  })

  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75) * pace.scale)
    renderer.setSize(innerWidth, innerHeight, false)
    picture?.resize(renderer.domElement.width, renderer.domElement.height)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  const pace = new Pace(resize)
  addEventListener('resize', resize)
  resize()

  let last = performance.now()
  let textDue = 0
  let ready = false
  const was = new THREE.Vector3()
  const ahead = new THREE.Vector3()
  const chassis = new THREE.Matrix4()
  const state = { settled: false, frames: 0, renderer, drone, city, player, physics, detail, dressing, planting, crew, grass, benches, traffic, people, sound, air, lights, minimap, pace, timings, net, guide, atlas, rides, jobs, trip, chat }
  if (import.meta.env.DEV) Object.assign(window, { game: state })
  renderer.setAnimationLoop((now) => {
    pace.frame((now - last) / 1000, ready && state.settled)
    const dt = Math.min(Math.max(now - last, 0) / 1000, 0.1)
    last = now
    was.copy(player.position)
    player.update(dt)
    sound.update(dt, player.listen(dt), { rain: air.wet, breeze: air.wind, hour: air.hour })
    kites.update(player.position, now / 1000)
    thatta.update(now / 1000, {
      time: now / 1000,
      sunDir: light.from,
      sunColor: light.sun.color,
      skyColor: light.sky.color,
      dim: air.dim,
    })
    state.settled = city.update(camera.position, ready ? 5 : 30)
    blow(dt, air.wind)
    if (ready) dressing.update(camera, dt)
    // Lead the player by a couple of seconds, unless they have just jumped somewhere.
    ahead.subVectors(player.position, was).multiplyScalar(2 / Math.max(dt, 0.001))
    if (ahead.length() > 70) ahead.setLength(ahead.length() > 2000 ? 0 : 70)
    detail.update(ahead.add(player.position), player.altitude, dt, 3)
    benches.update(camera.position)
    if (ready) {
      const cars: Vehicle[] = traffic.taxis.filter((it) => it.active).map(({ position, yaw, speed, kind }) => ({ position, yaw, speed, wide: kind.wide, long: kind.long }))
      const { wide, long } = player.car.model.make.kind
      const own = player.mode === 'drive' ? { position: player.car.position, yaw: player.car.yaw, speed: player.car.speed, wide, long } : null
      if (own) cars.push(own)
      people.update(camera, player.position, player.mode === 'walk', cars, own, air.hour, air.wet, dt)
      const inTheWay = [...player.inTheWay(), ...people.inTheWay()]
      traffic.update(camera.position, player.position, inTheWay, dt)
      player.ride(dt)
      rides.update(dt)
      jobs.update(dt)
      chat.update()
    }
    guide.update(dt)
    // Join the roads up once the whole city is here. Without a worker, a little each frame.
    if (!net.ready && city.loaded === city.tiles.length && crew && !crew.failed) {
      if (!sent) crew.ask({ type: 'roads', posts: [] }).then((built) => net.adopt(built), () => {})
      sent = true
    } else if (!net.ready && city.loaded === city.tiles.length) {
      joining ??= net.build(city.all.map(({ x, z, data }) => ({ x, z, data: data! })), city.tileSize, (x, z) => !grounds.contains(x, z), [])
      timed('roads', () => {
        const end = performance.now() + 3
        while (performance.now() < end && !joining!.next().done);
      })
    }
    grass.update(camera.position)
    if (!ready && city.loaded >= 40) {
      ready = true
      welcome.arrive()
      setStatus('')
    }
    if (city.failed) setStatus(city.failed.message)
    // No rain in the tunnels, or under the roofs of the landmarks when near the ground.
    const { x, y, z } = camera.position
    const under = y < world.bed(x, z) - 0.5 || (player.mode !== 'drone' && player.altitude < 12 && grounds.roofed(x, z))
    air.update(dt, camera.position, !under)
    lights.begin(air.dim)
    if (player.mode === 'drive') {
      const { group, make: { ride, kind } } = player.car.model
      group.updateMatrix()
      chassis.makeTranslation(0, -ride, 0).premultiply(group.matrix)
      lights.add(chassis, kind.head, chassis, kind.tail, camera.position)
      lights.drive(chassis, kind.head)
    } else if (player.taxi) lights.drive(traffic.standing(player.taxi, chassis), player.taxi.kind.head)
    if (ready) {
      traffic.light(lights, camera.position)
    }
    lights.end(fog.density, renderer.domElement.height)
    light.follow(camera, world.ground(camera.position.x, camera.position.z, camera.position.y))
    hud.update()
    visor.update()
    minimap.update(dt)
    trip.show(card())
    atlas.update()
    if (now > textDue) {
      textDue = now + 250
      hud.updateText(air.text)
      remember()
    }
    if (picture) picture.render(renderer, scene, camera, fog.density)
    else renderer.render(scene, camera)
    state.frames++
  })
}

start().catch((error: unknown) => {
  console.error(error)
  setStatus(error instanceof Error ? error.message : 'Could not start.')
})
