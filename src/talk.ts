/**
 * Bilingual (English + Sindhi) dialogue spoken by people around Thatta, Makli, Keenjhar Lake,
 * and the Indus River when you stop to talk (F key).
 * Grounded in the history of Thatta (Samma, Arghun, Tarkhan, Mughal eras), Makli UNESCO World Heritage
 * Site (1981), Shah Jahan Mosque (1644–1647), Qadam Gah Mola Ali, Kalan Kot Fort, and Keenjhar Lake.
 */
import { isSindhi } from './i18n.ts'

export type Who =
  | 'anyone'
  | 'taxi'
  | 'metro'
  | 'student'
  | 'office'
  | 'shop'
  | 'chai'
  | 'hiker'
  | 'uncle'
  | 'auntie'
  | 'kid'
  | 'driver'
  | 'visitor'

export type Topic =
  | 'greeting'
  | 'thatta'
  | 'mosque'
  | 'makli'
  | 'tombs'
  | 'shrine'
  | 'lake'
  | 'bridge'
  | 'weather'
  | 'sindh'
  | 'food'
  | 'cricket'
  | 'life'
  | 'directions'

export interface Line {
  say: string
  saySd: string
  who: Who
  topic: Topic
  place?: string
}

const line = (who: Who, topic: Topic, say: string, saySd: string, place?: string): Line =>
  place ? { say, saySd, who, topic, place } : { say, saySd, who, topic }

export const SPEAKERS: Record<Who, string> = {
  anyone: 'Someone',
  taxi: 'A taxi driver',
  metro: 'A guide',
  student: 'A student',
  office: 'A local',
  shop: 'A shopkeeper',
  chai: 'The chai wallah',
  hiker: 'A visitor on the ridge',
  uncle: 'An uncle',
  auntie: 'An auntie',
  kid: 'A kid',
  driver: 'A driver',
  visitor: 'A traveller',
}

export const SPEAKERS_SD: Record<Who, string> = {
  anyone: 'مقامي ماڻهو',
  taxi: 'ٽيڪسي ڊرائيور',
  metro: 'گائيڊ',
  student: 'شاگرد',
  office: 'شھري',
  shop: 'دڪاندار',
  chai: 'چانھ وارو',
  hiker: 'ٽڪري تي آيل مسافر',
  uncle: 'چاچو',
  auntie: 'ماسي',
  kid: 'ٻار',
  driver: 'ڊرائيور',
  visitor: 'سيريارو',
}

export const speakerName = (who: Who): string => (isSindhi() ? SPEAKERS_SD[who] : SPEAKERS[who])
export const lineText = (item: Line): string => (isSindhi() ? item.saySd : item.say)

export const TALK: Record<Who, readonly Line[]> = {
  anyone: [
    line(
      'anyone', 'greeting',
      'Assalam o alaikum. Welcome to Thatta—first time exploring the old capital?',
      'السلام عليڪم! ٺٽي ۾ ڀلي ڪري آيا. ڇا پھريون ڀيرو هن قديم گاديءَ جو سير پيا ڪريو؟'
    ),
    line(
      'anyone', 'greeting',
      'Haan ji, sab khairiyat? Take your time, there is seven hundred years of history on these hills.',
      'ها جي، سڀ خير آهي؟ آرام سان گھمو، هنن ٽڪرين تي ست سئو سالن جي تاريخ سمايل آهي.'
    ),
    line(
      'anyone', 'thatta',
      'Thatta was the medieval capital of Sindh—seat of power for three successive dynasties: the Sammas, Arghuns, and Tarkhans.',
      'ٺٽو قديم سنڌ جي گاديءَ جو هنڌ هو، جتي سما، ارغون ۽ ترخان گھراڻن حڪومت ڪئي.'
    ),
    line(
      'anyone', 'thatta',
      'Old caravans coming up from the Indus delta stopped right here in Thatta for silk, woodcarving, and poetry.',
      'سنڌو ڊيلٽا کان ايندڙ پراڻا قافلا ريشم، ڪاٺ جي نقاشي ۽ شاعريءَ لاءِ ٺٽي ۾ ترسندا هئا.'
    ),
    line(
      'anyone', 'mosque',
      'Emperor Shah Jahan ordered Shah Jahan Mosque between 1644 and 1647 as a gift to the people of Thatta who sheltered him.',
      'بادشاھ شاھ جھان 1644ع کان 1647ع تائين هيءَ مسجد ٺٽي جي ماڻهن لاءِ تحفي طور جوڙائي، جن کيس پناھ ڏني هئي.',
      'Shah Jahan Mosque'
    ),
    line(
      'anyone', 'mosque',
      'It has 93 domes across its flat roof—built so the Imam’s voice echoes across the entire courtyard without a microphone.',
      'هن مسجد جي ڇت تي 93 گنبذ آهن، جن جي ڪري امام جو آواز بنا مائيڪ جي پوري اڱڻ ۾ گونجندو آهي.',
      'Shah Jahan Mosque'
    ),
    line(
      'anyone', 'mosque',
      'Walk through the east garden first. That bright blue Chaharbagh pool reflects the twin white domes on a still morning.',
      'پھرين اوڀر واري باغ مان لنگھو. نيري چارباغ حوض جي پاڻيءَ ۾ صبح جو اڇن گنبذن جو عڪس ڏاڍو سهڻو لڳي ٿو.',
      'Shah Jahan Mosque'
    ),
    line(
      'anyone', 'mosque',
      'Unlike red-sandstone Mughal mosques in Lahore or Delhi, this one glows with blue and turquoise Sindhi kashi tilework.',
      'لاهور يا دهليءَ جي ڳاڙهي پٿر وارين مسجدن کان مختلف، هيءَ مسجد نيري ۽ فيروزي سنڌي ڪاشيءَ جي ڪم سان چمڪي ٿي.',
      'Shah Jahan Mosque'
    ),
    line(
      'anyone', 'makli',
      'Makli Necropolis became a UNESCO World Heritage Site in 1981. It covers about 10 square kilometres along the limestone ridge.',
      'مڪلي قبرستان کي 1981ع ۾ يونيسڪو عالمي ورثو قرار ڏنو ويو. هي تقريباً 10 چورس ڪلوميٽر ايراضيءَ تي پکڙيل آهي.',
      'Makli Necropolis'
    ),
    line(
      'anyone', 'makli',
      'Historians estimate between 500,000 and one million tombs lie across Makli—kings, scholars, poets, and Sufi saints.',
      'تاريخدانن موجب مڪليءَ ۾ پنج لک کان هڪ ملين تائين قبرون آهن، جن ۾ بادشاھ، عالم، شاعر ۽ صوفي بزرگ آرامي آهن.',
      'Makli Necropolis'
    ),
    line(
      'anyone', 'tombs',
      'Jam Nizamuddin II ruled Sindh for 48 peaceful years. His square sandstone tomb is carved with rosettes and a hanging jharoka balcony.',
      'ڄام نظام الدين ثاني 48 سال امن سان سنڌ تي حڪومت ڪئي. سندس مقبري تي گلن جي نقاشي ۽ جھروڪو ڏاڍو شاندار آهي.',
      'Jam Nizamuddin II'
    ),
    line(
      'anyone', 'tombs',
      'Isa Khan Tarkhan II built his open two-story carved sandstone palace tomb during his own lifetime. Look at the slate-grey dome from above.',
      'مرزا عيسيٰ خان ترخان ثاني پنھنجو ٻن ماڙن وارو نقشيل پٿر جو مقبرو پنھنجي زندگيءَ ۾ ٺھرايو هو.',
      'Mirza Isa Khan Tarkhan'
    ),
    line(
      'anyone', 'tombs',
      'Diwan Shurfa Khan’s square brick tomb features deep pointed arches and a tall drum wrapped in a bright turquoise glazed tile band.',
      'ديوان شرفاء خان جي چورس سرن واري مقبري جا گنبذ ۽ فيروزي ڪاشيءَ جي پٽي پري کان ڌيان ڇڪائين ٿا.',
      'Diwan Shurfa Khan'
    ),
    line(
      'anyone', 'tombs',
      'Mirza Jani Tarkhan’s octagonal brick tomb shows alternating blue glazed brick courses and a crisp white zigzag drum.',
      'مرزا جاني بيگ ترخان جو اٺ ڪنڊو مقبرو نيري ڪاشي سرن ۽ اڇي زگ زيگ ڊرم سان منفرد سڃاڻپ رکي ٿو.',
      'Mirza Jani Tarkhan'
    ),
    line(
      'anyone', 'shrine',
      'That golden-domed white and sky-blue shrine on Makli Hill is Qadam Gah Mola Ali. Stop by the sandstone jaali steps.',
      'مڪلي ٽڪريءَ تي هي سونھري گنبذ ۽ نيري ٽائيلن وارو مقام قدم گاھ مولا علي آهي.',
      'Qadam Gah Mola Ali'
    ),
    line(
      'anyone', 'lake',
      'Keenjhar Lake—also called Kalri Lake—is where Sindh tells the timeless love story of Noori and Jam Tamachi.',
      'ڪينجھر ڍنڍ—جنھن کي ڪلري ڍنڍ به چون ٿا—نوري ۽ ڄام تماچي جي لازوال داستان جي يادگار آهي.',
      'Keenjhar Lake'
    ),
    line(
      'anyone', 'bridge',
      'Thatta–Sujawal Bridge, officially Doolha Dariya Khan Bridge, carries traffic over the mighty Indus River east of town.',
      'دولھ دريا خان پل (ٺٽو–سجاول پل) شھر جي اوڀر ۾ درياھ سنڌ مٿان آمدورفت کي ڳنڍي ٿي.',
      'Doolah Darya Khan Bridge'
    ),
    line(
      'anyone', 'sindh',
      'You will see Sindhi topi and ajrak everywhere here. Dark indigo, deep crimson, white stars—every block is hand-printed.',
      'هتي هر پاسي سنڌي ٽوپي ۽ اجرڪ نظر ايندي. نيرو، ڳاڙهو ۽ اڇا تارا—هر ٺپو هٿ سان لڳايو ويندو آهي.'
    ),
    line(
      'anyone', 'directions',
      'Head west from Shah Jahan Mosque up the gentle ridge and you reach Makli Necropolis, Makli Temple, and all the royal tombs.',
      'شاھ جھان مسجد کان اولھ طرف مڪلي ٽڪريءَ ڏانھن وڃو ته مڪلي قبرستان، مندر ۽ سڀ شاھي مقبرا ملي ويندا.'
    ),
  ],
  taxi: [
    line(
      'taxi', 'greeting',
      'Salaam! Mosque, Makli tombs, or Keenjhar Lake? Just say where.',
      'سلام! شاھ جھان مسجد، مڪلي جا مقبرا، يا ڪينجھر ڍنڍ؟ بس ٻڌايو ڪٿي هلڻو آهي.'
    ),
    line(
      'taxi', 'bridge',
      'Crossing the Indus at Thatta–Sujawal Bridge at sunset—nothing in Lower Sindh beats that view.',
      'شام جو دولھ دريا خان پل تان درياھ سنڌ پار ڪرڻ جو نظارو لاجواب آهي.',
      'Doolah Darya Khan Bridge'
    ),
    line(
      'taxi', 'thatta',
      'N-5 runs straight past Makli. Keep an eye on the road near the bazaar, everyone stops for chai.',
      'اين-5 روڊ سڌو مڪلي وٽان لنگھي ٿو. بازار وٽ خيال سان هلائجو، سڀ چانھ پيئڻ لاءِ بيھن ٿا.'
    ),
  ],
  metro: [
    line(
      'metro', 'makli',
      'Start south at Diwan Shurfa Khan and Isa Khan Tarkhan, then drive north along the ridge to Jam Nizamuddin II.',
      'ڏکڻ کان ديوان شرفاء خان ۽ عيسيٰ خان ترخان کان شروع ڪري اتر طرف ڄام نظام الدين ثاني تائين سير ڪريو.',
      'Makli Necropolis'
    ),
    line(
      'metro', 'mosque',
      'Step inside the west pishtaq arch to see the alternating red-brick and blue-tile striped vault.',
      'اولھ واري وڏي محراب اندر وڃي ڳاڙهن سرن ۽ نيري ڪاشيءَ جي پٽين وارو خوبصورت گنبذ ڏسو.',
      'Shah Jahan Mosque'
    ),
  ],
  student: [
    line(
      'student', 'thatta',
      'My class came on a heritage trip from Hyderabad. Four dynasties built different styles side by side on one ridge.',
      'اسان جو ڪلاس حيدرآباد کان مطالعي جي دوري تي آيو آهي. هڪ ئي ٽڪريءَ تي چار مختلف دورن جا انداز نظر اچن ٿا.'
    ),
    line(
      'student', 'tombs',
      'Notice how Samma stonework uses indigenous motifs while Arghun and Tarkhan tombs bring Central Asian glazed blue tiles.',
      'ڏسو ته سما دور جي پٿر تي مقامي گلڪاري آهي، جڏهن ته ارغون ۽ ترخان دور ۾ نيري ڪاشي ٽائيلون آيون.',
      'Jam Nizamuddin II'
    ),
  ],
  office: [
    line(
      'office', 'life',
      'Thatta wakes up early and cools off when the sea breeze sweeps up from the coast in the afternoon.',
      'ٺٽو صبح جو سوير جاڳي ٿو ۽ منجھند کان پوءِ سامونڊي هوا موسم خوشگوار ڪري ڇڏي ٿي.'
    ),
    line(
      'office', 'weather',
      'Winter mornings are crisp and golden here—perfect weather to walk around Makli before noon.',
      'سياري جون صبحون هتي ڏاڍيون سهڻيون هونديون آهن—مڪليءَ جو پيادل سير ڪرڻ لاءِ بهترين وقت آهي.'
    ),
  ],
  shop: [
    line(
      'shop', 'greeting',
      'Welcome! Hand-printed ajrak, carved wood, or cold water for the walk up to Makli?',
      'ڀلي ڪري آيا! هٿ جي ٺھيل اجرڪ، ڪاٺ جو سامان، يا مڪلي وڃڻ لاءِ ٿڌو پاڻي کپي؟'
    ),
    line(
      'shop', 'food',
      'Try fresh fried Palla fish when the Indus season is good, and hot Sindhi biryani down the road.',
      'جڏهن سنڌو درياھ جي مند هجي ته تازو پلو مڇي ضرور چکجو، ۽ اڳتي سنڌي برياني به ڏاڍي مزيدار ملي ٿي.'
    ),
  ],
  chai: [
    line(
      'chai', 'greeting',
      'One cup of doodh patti? Sit down, let the dust settle.',
      'هڪ ڪپ کير پتي چانھ ٺاهيان؟ آرام سان ويھو ۽ ٿڪ لاھيو.'
    ),
    line(
      'chai', 'life',
      'People from Karachi, Hyderabad, and Badin all pass through this street on the way to Keenjhar.',
      'ڪراچي، حيدرآباد ۽ بدين جا ماڻهو ڪينجھر ويندي هن ئي رستي تان لنگھن ٿا.'
    ),
  ],
  hiker: [
    line(
      'hiker', 'makli',
      'Up on the ridge you can see the whole plain, the lakes, and the checkered spire of Makli Temple in the distance.',
      'ٽڪريءَ مٿان پورو ميدان، ڍنڍون ۽ پري کان مڪلي مندر جو ڳاڙهو اڇو چوڪور منارو نظر اچي ٿو.',
      'Makli Necropolis'
    ),
    line(
      'hiker', 'tombs',
      'The carved stone chhatri pavilions catch the late afternoon shadow beautifully.',
      'شام جي سج ۾ نقاشي وارين ڇترين جا پاڇا ڏاڍا دلفريب لڳن ٿا.',
      'Mirza Jani Tarkhan'
    ),
  ],
  uncle: [
    line(
      'uncle', 'thatta',
      'We grew up listening to elders say Thatta once had hundreds of madrasas and poets along every lane.',
      'اسان وڏن کان ٻڌو ته ڪنھن زماني ۾ ٺٽي جي هر گهٽيءَ ۾ مدرسا ۽ شاعر آباد هئا.'
    ),
    line(
      'uncle', 'mosque',
      'When I was young we tested the echo in Shah Jahan Mosque every Friday—you whisper on one side and hear it across.',
      'ننڍپڻ ۾ اسان هر جمعي تي شاھ جھان مسجد جي گونج پرکندا هئاسين—هڪ پاسي سس پس ڪريو ته ٻئي پاسي ٻڌي سگھبي هئي.',
      'Shah Jahan Mosque'
    ),
    line(
      'uncle', 'lake',
      'On weekends families drive straight out to Keenjhar Lake for the wooden boats and cool breeze.',
      'موقعي تي خاندان ٻيڙين جي سير ۽ ٿڌي هوا لاءِ سڌو ڪينجھر ڍنڍ تي اچن ٿا.',
      'Keenjhar Lake'
    ),
  ],
  auntie: [
    line(
      'auntie', 'greeting',
      'Drink water, beta. The Sindh sun is bright even in December.',
      'پاڻي پيئو پٽ، ڊسمبر ۾ به سنڌ جي اس تيز هوندي آهي.'
    ),
    line(
      'auntie', 'shrine',
      'Everyone pays respects at Qadam Gah Mola Ali—the sky-blue tiles and golden dome shine across the courtyard.',
      'سڀ ماڻهو قدم گاھ مولا علي تي حاضري ڀرين ٿا—نيريون ٽائيلون ۽ سونھري گنبذ پوري اڱڻ ۾ چمڪن ٿا.',
      'Qadam Gah Mola Ali'
    ),
  ],
  kid: [
    line(
      'kid', 'mosque',
      'I tried counting all 93 domes on Shah Jahan Mosque once and lost count at forty!',
      'مون هڪ ڀيري شاھ جھان مسجد جا سڀ 93 گنبذ ڳڻڻ جي ڪوشش ڪئي، چاليھ کان پوءِ وسري ويا!',
      'Shah Jahan Mosque'
    ),
    line(
      'kid', 'cricket',
      'We play tape-ball cricket near the Sports Complex whenever the wind drops.',
      'جڏهن هوا گھٽجي ٿي ته اسان اسپورٽس ڪامپليڪس وٽ ٽيپ بال ڪرڪيٽ کيڏون ٿا.'
    ),
  ],
  driver: [
    line(
      'driver', 'bridge',
      'That bridge links Thatta to Sujawal over a floodplain several kilometres wide during monsoon.',
      'هيءَ پل ٺٽي کي سجاول سان ڳنڍي ٿي؛ برساتن ۾ هيءَ درياھ گھڻي ويڪري ٿي ويندي آهي.',
      'Doolah Darya Khan Bridge'
    ),
    line(
      'driver', 'directions',
      'Need Kalan Kot Fort? It sits southwest of Thatta—quiet ruins surrounded by fields.',
      'ڪلان ڪوٽ قلعو ڏسڻو آهي؟ اهو ٺٽي جي ڏکڻ-اولھ ۾ خاموش ۽ تاريخي کنڊرن جي صورت ۾ موجود آهي.',
      'Kalan Kot Fort'
    ),
  ],
  visitor: [
    line(
      'visitor', 'makli',
      'I have only seen Makli in documentaries. Seeing Jam Nizamuddin’s sandstone carvings up close is unreal.',
      'مون مڪلي صرف ڊاڪيومينٽريز ۾ ڏٺي هئي. ڄام نظام الدين جي پٿر جي نقاشي روبرو ڏسڻ حيرت انگيز آهي.',
      'Jam Nizamuddin II'
    ),
    line(
      'visitor', 'mosque',
      'The blue Chaharbagh fountain garden leading up to those twin white domes feels straight out of a painting.',
      'نيري چارباغ حوض کان ٻنهي اڇن گنبذن جو نظارو ڪنھن خوبصورت تصوير جھڙو لڳي ٿو.',
      'Shah Jahan Mosque'
    ),
    line(
      'visitor', 'lake',
      'Next stop is Keenjhar Lake before sunset!',
      'هاڻي سج لھڻ کان پھرين ڪينجھر ڍنڍ جو نظارو ڪرڻو آهي!',
      'Keenjhar Lake'
    ),
  ],
}

/** Every line, in one list. */
export const ALL_TALK: readonly Line[] = Object.values(TALK).flat()

/** Lines that belong near a landmark or area, plus the general ones with no place. */
export function talkNear(place: string, who?: Who): Line[] {
  const pool = who ? TALK[who] : ALL_TALK
  return pool.filter((item) => !item.place || item.place === place)
}

/** A line at random. `who` keeps it in character; `place` prefers lines for that spot. */
export function pickTalk(who: Who = 'anyone', place?: string): Line {
  const nearby = place ? talkNear(place, who) : [...(who ? TALK[who] : ALL_TALK)]
  const pool = nearby.length ? nearby : [...TALK[who]]
  return pool[Math.floor(Math.random() * pool.length)]
}

/** Lines this person can say here, falling back to anyone if their own list is empty. */
export function linesFor(who: Who, place?: string): Line[] {
  const own = place ? talkNear(place, who) : [...TALK[who]]
  if (own.length) return own
  return place ? talkNear(place, 'anyone') : [...TALK.anyone]
}
