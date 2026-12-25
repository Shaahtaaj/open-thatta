/**
 * Bilingual English ('en') + Sindhi ('sd') localization for Open Thatta.
 * Uses user-provided custom Sindhi fonts:
 *   - AA Sarang (display headings, signpost titles, buttons & badges)
 *   - Awami (clean readable body, menus, tooltips, help text & cards)
 */
import type { TimeChoice } from './store.ts'
import type { Way } from './player.ts'

export type Lang = 'en' | 'sd'

const KEY = 'thatta.lang'
type Listener = (lang: Lang) => void
const listeners = new Set<Listener>()

function readInitial(): Lang {
  try {
    const asked = new URLSearchParams(location.search).get('lang')
    if (asked === 'sd' || asked === 'en') return asked
    const saved = localStorage.getItem(KEY)
    if (saved === 'sd' || saved === 'en') return saved
  } catch {
    // Ignore storage restrictions
  }
  return 'en'
}

let current: Lang = readInitial()

function applyDocAttrs(lang: Lang) {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'sd' ? 'rtl' : 'ltr'
  document.body?.classList.toggle('lang-sd', lang === 'sd')
  document.title = lang === 'sd'
    ? 'کليل ٺٽو: پنھنجي برائوزر ۾ ٺٽو، سنڌ جو سير ڪريو'
    : 'Open Thatta: explore Thatta, Sindh in your browser'
}

export function getLang(): Lang {
  return current
}

export function isSindhi(): boolean {
  return current === 'sd'
}

export function initLang() {
  applyDocAttrs(current)
}

export function setLang(lang: Lang) {
  if (lang === current) return
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // Ignore
  }
  applyDocAttrs(lang)
  for (const fn of listeners) fn(lang)
}

export function toggleLang() {
  setLang(current === 'en' ? 'sd' : 'en')
}

export function onLangChange(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Pick English or Sindhi inline. */
export const bi = (en: string, sd: string): string => (current === 'sd' ? sd : en)

/** Landmark & place names (exact authentic Sindhi spellings). */
export const PLACE_SD: Record<string, string> = {
  'Thatta': 'ٺٽو',
  'Makli Ridge': 'مڪلي ٽڪري',
  'Shah Jahan Mosque': 'شاھ جھان مسجد',
  'Makli Necropolis': 'مڪلي قبرستان',
  'Jam Nizamuddin II': 'ڄام نظام الدين ثاني',
  'Jam Mubarak Khan': 'ڄام مبارڪ خان',
  'Mirza Isa Khan Tarkhan': 'مرزا عيسيٰ خان ترخان',
  'Diwan Shurfa Khan': 'ديوان شرفاء خان',
  'Mirza Jani Tarkhan': 'مرزا جاني بيگ ترخان',
  'Qadam Gah Mola Ali': 'قدم گاھ مولا علي',
  'Makli Temple': 'مڪلي مندر',
  'Makli–Thatta Road': 'مڪلي–ٺٽو روڊ',
  'Sports Complex Thatta': 'اسپورٽس ڪامپليڪس ٺٽو',
  'City Museum Thatta': 'ٺٽو شھر عجائب گھر',
  'Cultural Complex Thatta': 'ثقافتي ڪامپليڪس ٺٽو',
  'Sindh University Thatta': 'سنڌ يونيورسٽي ٺٽو',
  'Degree College Thatta': 'ڊگري ڪاليج ٺٽو',
  'LUMHS University Thatta': 'لمس يونيورسٽي ٺٽو',
  'Haleji Lake': 'هاليجي ڍنڍ',
  'Kalan Kot Fort': 'ڪلان ڪوٽ قلعو',
  'Keenjhar Lake': 'ڪينجھر ڍنڍ',
  'Noori Jam Tamachi': 'نوري ڄام تماچي',
  'Keenjhar Bund': 'ڪينجھر بند',
  'Doolah Darya Khan Bridge': 'دولھ دريا خان پل',
  'Thatta–Sujawal Bridge': 'ٺٽو–سجاول پل',
  'Gujjo': 'گجو',
  'Makli': 'مڪلي',
  'Sujawal': 'سجاول',
  'Thatta City': 'ٺٽو شھر',
  'A spot on the map': 'نقشي تي هڪ جڳھ',
}

export function tPlace(name: string): string {
  if (current !== 'sd') return name
  if (PLACE_SD[name]) return PLACE_SD[name]
  if (name.startsWith('A spot in ')) {
    const inside = name.slice('A spot in '.length)
    return `${PLACE_SD[inside] ?? inside} ۾ هڪ جڳھ`
  }
  return name
}

/** Movement mode names. */
const WAY_EN: Record<Way, string> = {
  walk: 'Walk',
  drive: 'Drive',
  glide: 'Paraglide',
  drone: 'Drone',
  taxi: 'Drive a taxi',
  ride: 'Take a taxi',
  metro: 'Metro Bus',
  fly: 'Fly an F-16',
}
const WAY_SD: Record<Way, string> = {
  walk: 'پيادل',
  drive: 'گاڏي',
  glide: 'پيراگلائيڊ',
  drone: 'ڊرون',
  taxi: 'ٽيڪسي هلايو',
  ride: 'ٽيڪسي وٺو',
  metro: 'ميٽرو بس',
  fly: 'ايف-16 اُڏايو',
}
export const tWay = (way: Way): string => (current === 'sd' ? WAY_SD[way] : WAY_EN[way])

/** Concise control hints per mode. */
const HELP_EN: Record<Way, string> = {
  walk: 'Arrows to walk · WASD orbit · Shift run · Space jump · F talk · Click to look with the mouse',
  drive: 'Arrows to go, brake and steer · WASD orbit · Space handbrake · F get out · R back to the road',
  taxi: 'Arrows to go, brake and steer · Stop beside your passenger · F get out · R back to the road',
  ride: 'Drag or WASD to look about · C change seat · F get out · G go somewhere else',
  metro: 'Drag or WASD to look about · C change seat · F get off · G choose a stop',
  glide: '← / → turn · ↑ faster · ↓ slower · WASD orbit · Space come down · Circle under the kites, or fly along the hills, to climb',
  fly: '← / → roll · ↓ climb · ↑ dive · W / S faster, slower · Shift afterburner · Q / E barrel roll · R loop · V half a loop · Space smoke · C change view · F eject',
  drone: 'Drag to look · Arrows to fly · WASD orbit · E / Q up and down · Shift faster',
}
const HELP_SD: Record<Way, string> = {
  walk: 'تيرن سان هلو · WASD گھمايو · Shift ڊوڙو · Space ٽپو · F ڳالهايو · مائوس سان ڏسو',
  drive: 'تيرن سان هلايو ۽ موڙيو · WASD گھمايو · Space هينڊ بريڪ · F لهو · R روڊ تي واپس',
  taxi: 'تيرن سان هلايو · مسافر وٽ بيهو · F لهو · R روڊ تي واپس',
  ride: 'ڇڪي يا WASD سان ڏسو · C سيٽ بدلايو · F لهو · G ٻي جڳھ وڃو',
  metro: 'ڇڪي يا WASD سان ڏسو · C سيٽ بدلايو · F لهو · G اسٽاپ چونڊيو',
  glide: '← / → موڙيو · ↑ تيز · ↓ آهستي · WASD گھمايو · Space هيٺ لهو',
  fly: '← / → جھڪايو · ↓ مٿي · ↑ هيٺ · W / S رفتار · Shift بوسٽر · Space دونھون · C نظارو · F نڪرو',
  drone: 'ڇڪي ڏسو · تيرن سان اُڏايو · WASD گھمايو · E / Q مٿي ۽ هيٺ · Shift تيز',
}
export function tHelp(way: Way): string {
  if (current === 'sd') {
    const mapPart = way === 'drone' ? '' : ' · N نقشو'
    const goPart = way === 'ride' || way === 'metro' ? '' : ' · G جڳھ چونڊيو'
    return `${HELP_SD[way]}${mapPart}${goPart} · L نالا · M آواز · T وقت`
  }
  const mapPart = way === 'drone' ? '' : ' · N map'
  const goPart = way === 'ride' || way === 'metro' ? '' : ' · G go somewhere'
  return `${HELP_EN[way]}${mapPart}${goPart} · L labels · M sound · T time of day`
}

/** Time-of-day labels. */
const TIME_EN: Record<TimeChoice, string> = {
  live: 'Live',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
}
const TIME_SD: Record<TimeChoice, string> = {
  live: 'هاڻوڪو',
  morning: 'صبح',
  afternoon: 'منجھند',
  evening: 'شام',
  night: 'رات',
}
export const tTime = (c: TimeChoice): string => (current === 'sd' ? TIME_SD[c] : TIME_EN[c])

/** Weather descriptions mapped cleanly into Sindhi. */
const WEATHER_SD: Record<string, string> = {
  'Clear sky': 'صاف آسمان',
  'Mainly clear': 'اڪثر صاف',
  'Partly cloudy': 'کليل بادل',
  'Overcast': 'گھاٽا بادل',
  'Fog': 'ڌنڌ',
  'Depositing rime fog': 'گھاٽي ڌنڌ',
  'Light drizzle': 'هلڪي ڦڙ ڦڙ',
  'Moderate drizzle': 'وچولي ڦڙ ڦڙ',
  'Dense drizzle': 'گھاٽي ڦڙ ڦڙ',
  'Light freezing drizzle': 'ٿڌي ڦڙ ڦڙ',
  'Dense freezing drizzle': 'گھاٽي ٿڌي ڦڙ ڦڙ',
  'Slight rain': 'هلڪو مينھن',
  'Moderate rain': 'وچولو مينھن',
  'Heavy rain': 'تيز مينھن',
  'Light freezing rain': 'هلڪو ٿڌو مينھن',
  'Heavy freezing rain': 'تيز ٿڌو مينھن',
  'Slight snowfall': 'هلڪي برفباري',
  'Moderate snowfall': 'وچولي برفباري',
  'Heavy snowfall': 'تيز برفباري',
  'Snow grains': 'برف جا داڻا',
  'Slight rain showers': 'هلڪيون بوندون',
  'Moderate rain showers': 'وچوليون بوندون',
  'Violent rain showers': 'طوفاني مينھن',
  'Slight snow showers': 'هلڪي برفباري',
  'Heavy snow showers': 'تيز برفباري',
  'Thunderstorm': 'گجگوڙ سان مينھن',
  'Thunderstorm with slight hail': 'گجگوڙ ۽ ڳڙا',
  'Heavy thunderstorm': 'تيز طوفاني مينھن',
  'Thunderstorm with heavy hail': 'طوفاني مينھن ۽ ڳڙا',
}
export const tWeather = (kind: string): string => (current === 'sd' ? (WEATHER_SD[kind] ?? kind) : kind)

/** General UI strings. */
const UI_SD: Record<string, string> = {
  'Fly to': 'جڳھ چونڊيو',
  'Get around': 'سفر جو طريقو',
  'Show me the way…': 'رستو ڏيکاريو…',
  'Show me the way': 'رستو ڏيکاريو',
  'Where to?': 'ڪٿي وڃڻو آهي؟',
  'Take a taxi there': 'ٽيڪسي ذريعي وڃو',
  'Stop showing the way': 'رستو ڏيکارڻ بند ڪريو',
  'Cancel': 'رد ڪريو',
  'Close': 'بند ڪريو',
  'Search for a place or sector': 'جڳھ يا علائقو ڳوليو',
  'Nothing by that name. Tap the map instead.': 'هن نالي سان ڪا جڳھ ناهي. نقشي تي ٽيپ ڪريو.',
  'Choose from the list, or tap the map': 'لسٽ مان چونڊيو يا نقشي تي ٽيپ ڪريو',
  'Choose a stop from the list or the map': 'لسٽ يا نقشي مان اسٽاپ چونڊيو',
  'You have arrived': 'توهان پھچي ويا آهيو',
  'Too close': 'تمام ويجھو',
  'Back up to a safe height': 'محفوظ اوچائي تي واپس وڃو',
  'Loading the city…': 'شھر لوڊ ٿي رهيو آهي…',
  'Drag to turn': 'گھمائڻ لاءِ ڇڪيو',
  'Your name': 'توهان جو نالو',
  'Surprise me': 'اوچتو چونڊيو',
  'Start exploring': 'سير شروع ڪريو',
  'Continue': 'جاري رکو',
  'Done': 'ٺيڪ آهي',
  'Face': 'چهرو',
  'Hair': 'وار',
  'Clothes': 'ڪپڙا',
  'Body': 'جسم',
  'Skin': 'رنگ',
  'Beard': 'ڏاڙهي',
  'Glasses': 'عينڪ',
  'Hair colour': 'وارن جو رنگ',
  'Hair and beard colour': 'وارن ۽ ڏاڙهي جو رنگ',
  'On the head': 'مٿي تي',
  'Cap colour': 'ٽوپي جو رنگ',
  'Scarf colour': 'دوپٽي جو رنگ',
  'Kameez colour': 'قميص جو رنگ',
  'Shirt colour': 'شرٽ جو رنگ',
  'Shalwar colour': 'سلوار جو رنگ',
  'Trouser colour': 'پينٽ جو رنگ',
  'Worn over': 'مٿان پاتل',
  'Waistcoat colour': 'ويسڪوٽ جو رنگ',
  'Shawl colour': 'چادر جو رنگ',
  'Colour': 'رنگ',
  'Man': 'مرد',
  'Woman': 'عورت',
  'None': 'ڪو نه',
  'Sunglasses': 'ڪاري عينڪ',
  'Short': 'ننڍا',
  'Swept': 'پٺيان',
  'Curly': 'گھنگھرالا',
  'Bob': 'باب',
  'Long': 'ڊگھا',
  'Ponytail': 'چوٽي',
  'Bun': 'جوڙو',
  'Bald': 'گنجو',
  'Stubble': 'هلڪي ڏاڙهي',
  'Moustache': 'مڇون',
  'Short beard': 'ننڍي ڏاڙهي',
  'Full beard': 'پوري ڏاڙهي',
  'Topi': 'ٽوپي',
  'Pakol': 'پڪول',
  'Sindhi topi': 'سنڌي ٽوپي',
  'Dupatta': 'دوپٽو',
  'Hijab': 'حجاب',
  'Cap': 'ڪيپ',
  'Shalwar kameez': 'سلوار قميص',
  'Kurta and jeans': 'ڪرتو ۽ جينز',
  'Shirt and trousers': 'شرٽ ۽ پينٽ',
  'T-shirt and jeans': 'ٽي شرٽ ۽ جينز',
  'Waistcoat': 'ويسڪوٽ',
  'Shawl': 'شال',
  'level': 'سڌو',
  'Slower': 'آهستي',
  'Faster': 'تيز',
  'Afterburner': 'بوسٽر',
  'Barrel roll': 'گول ڦيرو',
  'Loop': 'لوپ',
  'Smoke': 'دونھون',
  'Change view': 'نظارو بدلايو',
}

export function t(key: string): string {
  return current === 'sd' ? (UI_SD[key] ?? key) : key
}

export function formatDistance(metres: number): string {
  if (current === 'sd') {
    if (metres < 1000) return `${Math.round(metres / 10) * 10} ميٽر`
    return `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} ڪلوميٽر`
  }
  return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km`
}

export function formatAltitude(metres: number, kind: 'sea' | 'ground'): string {
  const n = Math.round(metres)
  if (current === 'sd') {
    return kind === 'sea' ? `${n} ميٽر سمنڊ کان مٿي` : `${n} ميٽر زمين کان مٿي`
  }
  return kind === 'sea' ? `${n} m above the sea` : `${n} m above the ground`
}

export function formatSpeed(speedMs: number): string {
  const v = Math.round(Math.abs(speedMs) * 3.6)
  return current === 'sd' ? `${v} ڪلوميٽر/ڪلاڪ` : `${v} km/h`
}

export function formatClock(hour24: number, minute: number): string {
  const h12 = hour24 % 12 || 12
  const mm = String(minute).padStart(2, '0')
  if (current === 'sd') {
    const period = hour24 < 5 ? 'رات' : hour24 < 12 ? 'صبح' : hour24 < 17 ? 'منجھند' : hour24 < 20 ? 'شام' : 'رات'
    return `${h12}:${mm} ${period}`
  }
  return `${h12}:${mm} ${hour24 < 12 ? 'am' : 'pm'}`
}

const ACTION_SD: Record<string, string> = {
  'Talk': 'ڳالهايو',
  'Ask more': 'وڌيڪ پڇو',
  'Get in': 'گاڏي ۾ ويھو',
  'Get in the taxi': 'ٽيڪسي ۾ ويھو',
  'Get on the bus': 'بس تي چڙهو',
  'Get off': 'لهي پئو',
  'Get off at the next stop': 'اڳئين اسٽاپ تي لهو',
  'Get out': 'ٻاهر نڪرو',
  'Eject': 'ٻاهر نڪرو',
}

export function formatAction(action: string, touch: boolean): string {
  if (!action) return ''
  const label = current === 'sd' ? (ACTION_SD[action] ?? UI_SD[action] ?? action) : action
  return touch ? label : `${label} (F)`
}

/** Creates the circular language switcher button (`سنڌي` / `EN`) matching the frosted green HUD controls. */
export function mountLangButton(host: HTMLElement): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'sound lang-toggle'
  const paint = () => {
    const sd = current === 'sd'
    btn.textContent = sd ? 'EN' : 'سنڌي'
    btn.title = sd ? 'Switch to English (U)' : 'سنڌي ٻولي چونڊيو (U)'
    btn.setAttribute('aria-label', btn.title)
    btn.setAttribute('lang', sd ? 'en' : 'sd')
  }
  btn.onclick = () => {
    btn.blur()
    toggleLang()
  }
  onLangChange(paint)
  paint()
  host.append(btn)
  return btn
}
