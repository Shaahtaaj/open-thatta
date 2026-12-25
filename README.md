# Open Thatta (کليل ٺٽو)

Explore **Thatta, Sindh** in your browser — bilingual in **English & Sindhi (سنڌي)** — on foot, at the wheel, in a taxi, under a paraglider, in an F-16, or as a drone. Streets, terrain, and buildings are built from open map data, with 15 custom Blender `.glb` hero landmarks modelled from real ground, aerial, and satellite references.

Made with Three.js, TypeScript, Vite, Rapier, and Blender 5.3.1.

## Hero Landmarks (Blender `.glb`)

- **Shah Jahan Mosque** (`shah-jahan-mosque.glb`)
- **Makli Necropolis** (`mirza-isa-khan.glb`, `diwan-shurfa-khan.glb`, `mirza-jani-tarkhan.glb`, `jam-nizamuddin.glb`, `jam-mubarak-khan.glb`)
- **Qadam Gah Mola Ali** (`qadam-gah.glb`)
- **Kalan Kot Fort** (`kalan-kot.glb`)
- **Doolah Darya Khan Bridge** (`doolah-bridge.glb`)
- **Keenjhar Lake STDC Resort & Noori Jam Tamachi Mazhaar** (`keenjhar-resort.glb`, `noori-mazhaar.glb`)
- **LUMHS Medical University, Thatta** (`lumhs-campus.glb`)
- **City Museum, Library & Cultural Complex** (`cultural-hub.glb`)
- **Sports Complex Thatta** (`sports-complex.glb`)
- **University of Sindh Campus & Degree College Thatta** (`uni-college.glb`)

Additional sites rendered in-world include **Haleji Lake**, **Makli Temple**, and the **Makli–Thatta Road (N-5)** corridor.

## Run it

```bash
npm install
npm run dev       # start local dev server
npm run build     # type-check and build production bundle into dist/
```

Data & Blender regeneration scripts (see `package.json`):

```bash
npm run data              # download raw Thatta map data into data/
npm run map               # rebuild public/map/ binaries for Thatta
npm run weather           # fetch Thatta weather forecast (24.75°N, 67.92°E)
npm run shah-jahan        # rebuild Shah Jahan Mosque .glb
npm run makli-tombs       # rebuild all 5 Makli tomb .glbs
npm run lumhs             # rebuild LUMHS campus .glb
npm run cultural-hub      # rebuild Museum, Library, Cultural Complex & sculpture .glb
npm run sports-complex    # rebuild Sports Complex .glb
npm run qadam-kalan       # rebuild Qadam Gah & Kalan Kot .glbs
npm run bridge-lakes-uni  # rebuild Bridge, Keenjhar, Noori Mazhaar & Uni/College .glbs
```

## Controls

| Key | Action |
|---|---|
| `1` – `8` | Walk, drive, paraglide, drone, taxi, ride, jump, F-16 |
| Arrows / `WASD` | Move |
| `F` | Get in, get out, or talk |
| `G` | Open the map & jump to any landmark |
| `U` | Switch language (`English` / `سنڌي`) |
| `T`, `N`, `M` | Time of day, minimap, sound |

## Licence & Attribution

Built on [Open Islamabad](https://github.com/sheheryar-pirzada/open-islamabad) (MIT Licence, see [LICENSE](LICENSE)).

- **Map:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL)
- **Buildings:** Microsoft building footprints (ODbL)
- **Terrain:** Copernicus DEM, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.
- **Weather:** [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- **People:** bodies, hair, and some clothing from [MakeHuman](http://www.makehumancommunity.org) (CC0)
- **Sounds:** [OpenGameArt](https://opengameart.org) (CC0)

If you publish the app, keep the credits footer visible in `index.html`.
