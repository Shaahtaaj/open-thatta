/** Place names, the current sector, and buttons for getting around. */
import * as THREE from 'three'
import type { Drone } from './drone.ts'
import { WAYS, type Player, type Way } from './player.ts'
import { nameOf, QUARTER, SECTOR } from './sectors.ts'
import type { Prefs } from './store.ts'
import type { World } from './world.ts'
import { formatAction, formatAltitude, formatSpeed, onLangChange, t, tHelp, tPlace, tWay } from './i18n.ts'

/** name, latitude, longitude, viewing distance, height, compass bearing to view from */
export const DESTINATIONS: [string, number, number, number, number, number][] = [
  ['Shah Jahan Mosque', 24.74701, 67.92795, 130, 52, 90],
  ['Makli Necropolis', 24.76457, 67.90069, 680, 210, 145],
  ['Jam Nizamuddin II', 24.7759524, 67.9035219, 140, 50, 155],
  ['Mirza Isa Khan Tarkhan', 24.753681, 67.9000289, 132, 42, 148],
  ['Diwan Shurfa Khan', 24.7541841, 67.8997145, 72, 24, 155],
  ['Mirza Jani Tarkhan', 24.7524121, 67.8997659, 86, 28, 145],
  ['Qadam Gah Mola Ali', 24.745375, 67.897431, 44, 15, 252],
  ['Makli Temple', 24.75195, 67.90065, 95, 32, 165],
  ['Makli–Thatta Road', 24.7514, 67.9029, 185, 22, 118],
  ['Sports Complex Thatta', 24.748261, 67.912529, 155, 52, 342],
  ['City Museum Thatta', 24.749108, 67.913577, 68, 20, 225],
  ['Cultural Complex Thatta', 24.749735, 67.912441, 130, 46, 175],
  ['Sindh University Thatta', 24.747616, 67.895727, 46, 14, 315],
  ['Degree College Thatta', 24.747599, 67.895720, 128, 42, 318],
  ['LUMHS University Thatta', 24.660578, 67.845731, 148, 38, 178],
  ['Haleji Lake', 24.787016, 67.770291, 215, 62, 22],
  ['Kalan Kot Fort', 24.7060336, 67.87887, 92, 24, 158],
  ['Keenjhar Lake', 24.9044, 68.0554, 280, 78, 250],
  ['Noori Jam Tamachi', 24.9362, 68.0449, 48, 18, 210],
  ['Keenjhar Bund', 24.9082, 68.0566, 130, 34, 200],
  ['Doolah Darya Khan Bridge', 24.6891, 67.9818, 420, 88, 225],
  ['Gujjo', 24.7465, 67.8040, 820, 220, 180],
]

const NAMES: Record<Way, string> = { walk: 'Walk', drive: 'Drive', glide: 'Paraglide', drone: 'Drone', taxi: 'Drive a taxi', ride: 'Take a taxi', metro: 'Metro Bus', fly: 'Fly an F-16' }
const HELP: Record<Way, string> = {
  walk: 'Arrows to walk · WASD orbit · Shift run · Space jump · F talk · Click to look with the mouse',
  drive: 'Arrows to go, brake and steer · WASD orbit · Space handbrake · F get out · R back to the road',
  taxi: 'Arrows to go, brake and steer · Stop beside your passenger · F get out · R back to the road',
  ride: 'Drag or WASD to look about · C change seat · F get out · G go somewhere else',
  metro: 'Drag or WASD to look about · C change seat · F get off · G choose a stop',
  glide: '← / → turn · ↑ faster · ↓ slower · WASD orbit · Space come down · Circle under the kites, or fly along the hills, to climb',
  fly: '← / → roll · ↓ climb · ↑ dive · W / S faster, slower · Shift afterburner · Q / E barrel roll · R loop · V half a loop · Space smoke · C change view · F eject',
  drone: 'Drag to look · Arrows to fly · WASD orbit · E / Q up and down · Shift faster',
}

const TOUCH = matchMedia('(pointer: coarse)').matches
const $ = (id: string) => document.getElementById(id)!

export const DEST_ICONS: Record<string, string> = {
  'Shah Jahan Mosque': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M5 20V9l1.5-2L8 9v11"/><path d="M16 20V9l1.5-2L19 9v11"/><path d="M8 20v-6c0-3.2 1.8-5.5 4-5.5S16 10.8 16 14v6"/><path d="M12 8.5V6"/><path d="M10.5 20v-3.5h3V20"/></svg>',
  'Makli Necropolis': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19h18"/><path d="m3.5 19 6-10 3 4.5L16 8l4.5 11"/><path d="M14.2 11.2h3.2v2.2h-3.2z"/></svg>',
  'Jam Nizamuddin II': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M5 20V8h14v12"/><path d="M9 12h6v4H9z"/><path d="M10 20v-4h4v4"/></svg>',
  'Diwan Shurfa Khan': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M5 20V11h14v9"/><path d="M8 11c0-3 1.8-5 4-5s4 2 4 5"/><path d="M10 20v-4h4v4"/></svg>',
  'Mirza Isa Khan Tarkhan': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M5 20V10h14v10"/><path d="M7 10V6h10v4"/><path d="M9 14h2v2H9zM13 14h2v2h-2z"/></svg>',
  'Mirza Jani Tarkhan': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M6 20v-8l6-5 6 5v8"/><path d="M10 20v-4h4v4"/></svg>',
  'Qadam Gah Mola Ali': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16"/><path d="M6 20v-7h12v7"/><path d="M8 13c0-3 1.8-5 4-5s4 2 4 5"/><path d="M12 8V4"/><path d="M10.5 20v-3.5h3V20"/></svg>',
  'Makli Temple': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16"/><path d="M6 20v-7h12v7"/><path d="M8 13l4-9 4 9"/><path d="M12 4V2"/></svg>',
  'Makli–Thatta Road': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20L9 4M19 20L15 4"/><path d="M12 7v3M12 13v4"/></svg>',
  'Sports Complex Thatta': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M4 20v-9h16v9"/><path d="M4 11c2-3 4-3 6 0s4 3 6 0 4-3 4 0"/></svg>',
  'City Museum Thatta': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M5 20V10h14v10"/><path d="M3 10l9-6 9 6"/><path d="M9 14v6M15 14v6"/></svg>',
  'Cultural Complex Thatta': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M4 20V11h16v9"/><path d="M8 11V7h8v4"/><path d="M10 20v-5h4v5"/></svg>',
  'Sindh University Thatta': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/></svg>',
  'Degree College Thatta': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M5 20V10l7-4 7 4v10"/><path d="M9 14h2v2H9zM13 14h2v2h-2z"/></svg>',
  'LUMHS University Thatta': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M5 20V11h14v9"/><path d="M8 11c0-2.8 1.8-4.5 4-4.5s4 1.7 4 4.5"/><path d="M12 6.5V4M10.5 5.2h3"/></svg>',
  'Haleji Lake': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16c1.8 0 1.8-1.6 3.6-1.6S8.4 16 10.2 16s1.8-1.6 3.6-1.6 1.8 1.6 3.6 1.6 1.8-1.6 3.6-1.6"/><path d="M4 11c1.8-2 3.8-2 5.2 0M11 8.5c1.5-1.6 3.2-1.6 4.4 0"/><path d="M3 20c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4"/></svg>',
  'Kalan Kot Fort': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M4 20V9h3v3h3V9h4v3h3V9h3v11"/><path d="M10 20v-4h4v4"/></svg>',
  'Keenjhar Lake': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16c1.8 0 1.8-1.8 3.6-1.8S8.4 16 10.2 16s1.8-1.8 3.6-1.8 1.8 1.8 3.6 1.8 1.8-1.8 3.6-1.8"/><path d="M3 20c1.8 0 1.8-1.8 3.6-1.8S8.4 20 10.2 20s1.8-1.8 3.6-1.8 1.8 1.8 3.6 1.8 1.8-1.8 3.6-1.8"/><path d="M4 13c2.2-3.6 5-5.5 8-5.5S17.8 9.4 20 13"/></svg>',
  'Noori Jam Tamachi': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="11" r="6"/><path d="M3 19c2 0 2-1.6 4-1.6s2 1.6 4 1.6 2-1.6 4-1.6 2 1.6 4 1.6"/><path d="M12 5V2"/></svg>',
  'Keenjhar Bund': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h18"/><path d="M3 17l5-6h8l5 6"/><path d="M3 20c2 0 2-1.2 4-1.2s2 1.2 4 1.2 2-1.2 4-1.2 2 1.2 4 1.2"/></svg>',
  'Doolah Darya Khan Bridge': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 15h20"/><path d="M5 15V9M12 15V9M19 15V9"/><path d="M2 11c4-2 6 2 10 0s6 2 10 0"/><path d="M2 19c3-1.2 6 1.2 10 0s7 1.2 10 0"/></svg>',
  'Gujjo': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="m4 20 4.5-7 3.2 4.2L15 12l5 8"/></svg>',
}

export const MODE_ICONS: Record<Way, string> = {
  taxi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17h16v-3.4L17.8 9.6H6.2L4 13.6V17Z"/><path d="M9.5 9.6V6.4h5v3.2"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/><path d="M7 13.2h10"/></svg>',
  ride: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6.5" cy="5" r="2"/><path d="M6.5 21v-6l-2-2V9.5h3l4 2.5"/><path d="M13.5 21v-5.5l2-3.5H20"/><path d="M13.5 17.5H21"/></svg>',
  metro: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17.5V6.5C4 5.4 4.9 4.5 6 4.5h12c1.1 0 2 .9 2 2v11H4Z"/><path d="M4 12.5h16M12 4.5v8"/><circle cx="8" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/></svg>',
  walk: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="5" r="2"/><path d="M8 21l2.2-6.2L8 12.5 10.5 9H14l2 3.5 3 1.5"/><path d="m10.2 14.8 3.3 1.4L16 21"/></svg>',
  drive: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16h16v-3.2L17.5 9H6.5L4 12.8V16Z"/><path d="M7 16v2M17 16v2"/><circle cx="7.5" cy="16" r="1.4"/><circle cx="16.5" cy="16" r="1.4"/><path d="M7 12.2h10"/></svg>',
  glide: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9.5c4-5.2 15-5.2 19 0"/><path d="M4.5 10 12 14.2 19.5 10"/><circle cx="12" cy="16.6" r="1.5"/><path d="M12 18.1V21"/></svg>',
  fly: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 10.6 8v3L3.5 16v1.8l7.1-1.6.3 2.8-2.4 1.8v1.2L12 21l3.5 1v-1.2L13.1 19l.3-2.8 7.1 1.6V16l-7.1-5V8L12 2.5Z"/></svg>',
  drone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="6" height="6" rx="1.2"/><path d="M9 12H5M15 12h4M12 9V5M12 15v4"/><circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
}

const ICONS = {
  height: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5"/><path d="m7.5 9.5 4.5-4.5 4.5 4.5"/><path d="M5 20h14"/></svg>',
  sea: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5c1.8 0 1.8-1.8 3.6-1.8S8.4 9.5 10.2 9.5s1.8-1.8 3.6-1.8 1.8 1.8 3.6 1.8 1.8-1.8 3.6-1.8"/><path d="M3 15c1.8 0 1.8-1.8 3.6-1.8S8.4 15 10.2 15s1.8-1.8 3.6-1.8 1.8 1.8 3.6 1.8 1.8-1.8 3.6-1.8"/><path d="M3 20.5c1.8 0 1.8-1.8 3.6-1.8s1.8 1.8 3.6 1.8 1.8-1.8 3.6-1.8 1.8 1.8 3.6 1.8 1.8-1.8 3.6-1.8"/></svg>',
  speed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 16.8A8 8 0 1 1 18.8 16.8"/><path d="m12 13 4.2-4.2"/><circle class="fill" cx="12" cy="13" r="1.3"/></svg>',
  climb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6"/><path d="m7 11 5-5 5 5"/></svg>',
  drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v13"/><path d="m7 13 5 5 5-5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>',
  weather: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1.2 3.5 3.5 0 0 1-.4 6.8H7Z"/></svg>',
  level: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16"/><path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/></svg>',
} as const

/** For flying the jet without keys: what each button says, which key it stands for, and what it does. */
const PAD: [string, string, string][] = [
  ['−', 'KeyS', 'Slower'], ['+', 'KeyW', 'Faster'], ['Burner', 'ShiftLeft', 'Afterburner'], ['Roll', 'KeyE', 'Barrel roll'],
  ['Loop', 'KeyR', 'Loop'], ['Smoke', 'Space', 'Smoke'], ['View', 'KeyC', 'Change view'],
]

interface Label { name: string; element: HTMLElement; position: THREE.Vector3; landmark: boolean; reach: number }

function chip(icon: string, text: string) {
  const item = document.createElement('span')
  item.className = 'chip'
  item.innerHTML = icon
  const label = document.createElement('span')
  label.textContent = text
  item.append(label)
  return item
}

export class Hud {
  private labels: Label[] = []
  private world: World
  private camera: THREE.PerspectiveCamera
  private player: Player
  private shown = true
  private prefs: Prefs
  private onPrefs: (prefs: Prefs) => void

  constructor(world: World, drone: Drone, player: Player, prefs: Prefs, onPrefs: (prefs: Prefs) => void, onFind: () => void) {
    this.world = world
    this.camera = drone.camera
    this.player = player
    this.prefs = { ...prefs }
    this.onPrefs = onPrefs
    this.shown = prefs.labels
    const find = document.createElement('button')
    find.className = 'find'
    find.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V9.5C5 7 6.8 5.5 9 5.5h9"/><path d="m14.5 2 4 3.5-4 3.5"/></svg><span>${t('Show me the way…')}</span>`
    find.onclick = () => {
      find.blur()
      onFind()
    }
    $('destinations').querySelector('.hud-panel-body')!.append(find)
    const destLabels: [string, HTMLSpanElement][] = []
    for (const [name, lat, lon, distance, height, from] of DESTINATIONS) {
      const [x, z] = world.fromLatLon(lat, lon)
      const button = document.createElement('button')
      button.innerHTML = DEST_ICONS[name] ?? ''
      const label = document.createElement('span')
      label.textContent = tPlace(name)
      destLabels.push([name, label])
      button.append(label)
      button.onclick = () => {
        button.blur()
        player.visit(drone.viewOf(x, z, distance, height, from))
      }
      $('destinations').querySelector('.hud-panel-body')!.append(button)
      this.add(name, x, z, 60, true)
    }
    const labelled = new Set<string>()
    const mark = (name: string, x: number, z: number) => {
      if (labelled.has(name) || !(SECTOR.test(name) || QUARTER.test(name))) return
      labelled.add(name)
      this.add(name, x, z, 40, false, QUARTER.test(name) ? 2500 : 9000)
    }
    // The outlines place a quarter best, and the points a whole sector.
    for (const [name, [x, z]] of world.info.sectors) if (QUARTER.test(name)) mark(name, x, z)
    for (const [name, , x, z] of world.info.places) mark(name.replace(' ', '-'), x, z)
    for (const [name, [x, z]] of world.info.sectors) mark(name, x, z)
    const modeLabels: [Way, HTMLSpanElement][] = []
    for (const mode of Object.values(WAYS)) {
      const button = document.createElement('button')
      button.dataset.mode = mode
      button.innerHTML = MODE_ICONS[mode]
      const label = document.createElement('span')
      label.textContent = tWay(mode)
      modeLabels.push([mode, label])
      button.append(label)
      button.onclick = () => {
        button.blur()
        player.take(mode)
      }
      $('modes').querySelector('.hud-panel-body')!.append(button)
    }
    onLangChange(() => {
      find.querySelector('span')!.textContent = t('Show me the way…')
      const flyTitle = $('destinations').querySelector('.dest-title')
      if (flyTitle) flyTitle.textContent = t('Fly to')
      const modeTitle = $('modes').querySelector('.dest-title')
      if (modeTitle) modeTitle.textContent = t('Get around')
      for (const [n, el] of destLabels) el.textContent = tPlace(n)
      for (const [m, el] of modeLabels) el.textContent = tWay(m)
      for (const l of this.labels) l.element.textContent = tPlace(l.name)
      $('action').dataset.does = ''
      this.showMode(player.way)
    })
    void NAMES; void HELP
    $('action').onclick = () => {
      $('action').blur()
      player.act()
    }
    if (TOUCH) this.addPad()
    player.onMode = () => this.showMode(player.way)
    this.showMode(player.way)
    this.bindSheets()
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyL' && !e.repeat) {
        this.shown = !this.shown
        this.prefs.labels = this.shown
        this.onPrefs({ ...this.prefs })
      }
    })
  }

  private showMode(mode: Way) {
    document.body.dataset.mode = mode
    for (const button of $('modes').querySelectorAll('button[data-mode]')) {
      button.setAttribute('aria-pressed', String((button as HTMLButtonElement).dataset.mode === mode))
    }
    const fab = $('modes').querySelector('.hud-fab')
    if (fab) fab.innerHTML = MODE_ICONS[mode]
    $('help').textContent = tHelp(mode)
  }

  private addPad() {
    const pad = document.createElement('div')
    pad.id = 'pad'
    for (const [text, code, label] of PAD) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = text
      button.setAttribute('aria-label', label)
      const press = (type: 'keydown' | 'keyup') => dispatchEvent(new KeyboardEvent(type, { code }))
      button.onpointerdown = (event) => {
        button.setPointerCapture(event.pointerId)
        press('keydown')
      }
      button.onpointerup = button.onpointercancel = () => press('keyup')
      button.oncontextmenu = (event) => event.preventDefault()
      pad.append(button)
    }
    $('action').before(pad)
  }

  private bindSheets() {
    const sheets = [...document.querySelectorAll<HTMLElement>('.hud-sheet')]
    const setOpen = (sheet: HTMLElement, open: boolean) => {
      const fab = sheet.querySelector<HTMLButtonElement>('.hud-fab')!
      const body = sheet.querySelector<HTMLElement>('.hud-panel-body')!
      if (open) sheet.style.setProperty('--panel-h', `${body.offsetHeight}px`)
      sheet.classList.toggle('open', open)
      fab.setAttribute('aria-expanded', String(open))
      fab.toggleAttribute('inert', open)
      body.toggleAttribute('inert', !open)
    }
    const closeAll = (except?: HTMLElement) => {
      for (const sheet of sheets) if (sheet !== except && sheet.classList.contains('open')) setOpen(sheet, false)
    }
    for (const sheet of sheets) {
      const fab = sheet.querySelector<HTMLButtonElement>('.hud-fab')!
      const fold = sheet.querySelector<HTMLButtonElement>('.hud-fold')!
      fab.onclick = () => {
        fab.blur()
        const open = !sheet.classList.contains('open')
        if (open) closeAll(sheet)
        setOpen(sheet, open)
      }
      fold.onclick = () => {
        fold.blur()
        setOpen(sheet, false)
        fab.focus()
      }
    }
    // On a phone the ways of getting about would cover what to press next.
    for (const button of document.querySelectorAll<HTMLButtonElement>(`#destinations .hud-panel-body > button${TOUCH ? ', #modes .hud-panel-body > button' : ''}`)) {
      const visit = button.onclick
      button.onclick = (event) => {
        visit?.call(button, event)
        const sheet = button.closest<HTMLElement>('.hud-sheet')
        if (sheet) setOpen(sheet, false)
      }
    }
    addEventListener('pointerdown', (event) => {
      if (!(event.target instanceof Node) || $('hud-right').contains(event.target)) return
      closeAll()
    })
    addEventListener('keydown', (event) => {
      if (event.code === 'Escape') closeAll()
    })
    const remeasure = () => {
      for (const sheet of sheets) {
        if (!sheet.classList.contains('open')) continue
        const body = sheet.querySelector<HTMLElement>('.hud-panel-body')!
        sheet.style.setProperty('--panel-h', `${body.offsetHeight}px`)
      }
    }
    addEventListener('resize', remeasure)
    document.fonts?.ready.then(remeasure)
  }

  private add(name: string, x: number, z: number, lift: number, landmark: boolean, reach = 14000) {
    const element = document.createElement('span')
    element.textContent = tPlace(name)
    if (landmark) element.className = 'landmark'
    $('labels').append(element)
    this.labels.push({ name, element, position: new THREE.Vector3(x, this.world.ground(x, z) + lift, z), landmark, reach })
  }

  update() {
    const { camera } = this
    const { altitude, action } = this.player
    if ($('action').dataset.does !== action) {
      $('action').dataset.does = action
      $('action').textContent = formatAction(action, TOUCH)
    }
    const p = new THREE.Vector3()
    for (const { element, position, landmark, reach } of this.labels) {
      const distance = camera.position.distanceTo(position)
      p.copy(position).project(camera)
      const visible = this.shown && p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 &&
        distance < reach && (landmark || altitude > 60)
      element.style.display = visible ? '' : 'none'
      if (!visible) continue
      element.style.opacity = String(Math.min(1, (1 - distance / reach) * 2.5))
      element.style.transform =
        `translate(${((p.x + 1) / 2) * innerWidth}px, ${((1 - p.y) / 2) * innerHeight}px) translate(-50%, -100%)`
    }
  }

  /** Slower-changing text; no need to do this every frame. */
  updateText({ time, weather }: { time: string; weather: string }) {
    const { x, z } = this.player.position
    $('place').textContent = tPlace(nameOf(this.world.info, x, z) || (this.world.ground(x, z) > 35 ? 'Makli Ridge' : 'Thatta'))
    $('altitude').replaceChildren(...this.status())
    $('sky').replaceChildren(chip(ICONS.clock, time), ...(weather ? [chip(ICONS.weather, weather)] : []))
  }

  private status(): HTMLElement[] {
    const { mode, car, glider, altitude, position } = this.player
    const kmh = (speed: number) => formatSpeed(speed)
    if (mode === 'drive') return [chip(ICONS.speed, kmh(car.speed))]
    if (mode === 'ride') return [chip(ICONS.speed, kmh(this.player.course.pace))]
    if (mode === 'walk') return [chip(ICONS.sea, formatAltitude(this.world.ground(position.x, position.z), 'sea'))]
    const height = chip(ICONS.height, formatAltitude(altitude, 'ground'))
    if (mode === 'drone') return [height]
    if (mode === 'fly') return [height, chip(ICONS.speed, kmh(this.player.jet.speed))]
    const climb = Math.abs(glider.climb) < 0.3
      ? chip(ICONS.level, t('level'))
      : chip(glider.climb > 0 ? ICONS.climb : ICONS.drop, `${Math.abs(glider.climb).toFixed(1)} m/s`)
    return [height, chip(ICONS.speed, kmh(glider.speed)), climb]
  }
}

export function setStatus(text: string) {
  $('status').textContent = t(text)
}
