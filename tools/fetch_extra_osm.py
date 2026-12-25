# /// script
# requires-python = ">=3.12"
# dependencies = ["requests>=2.32"]
# ///
"""
Fetches the MISSING rich OSM layers for Thatta, Sindh into data/thatta-extra-osm.json:
  - landuse (residential, commercial, industrial, farmland, cemetery/Makli, orchard, forest)
  - natural (wood, scrub, grassland, sand, wetland, water)
  - leisure (park, garden, pitch, recreation_ground)
  - historic=* & tourism=* & amenity=place_of_worship (exact Shah Jahan Mosque & Makli tombs!)
  - way[bridge=yes] (exact Thatta-Sujawal Bridge coordinates so trees stay off water!)
"""
from pathlib import Path
import json
import requests

OUT = Path("data/thatta-extra-osm.json")
OUT.parent.mkdir(parents=True, exist_ok=True)

BBOX = (24.64, 67.74, 25.04, 68.22)
S, W, N, E = BBOX

QUERY = f"""
[out:json][timeout:180];
(
  way["landuse"]({S},{W},{N},{E});
  relation["landuse"]({S},{W},{N},{E});
  way["natural"]({S},{W},{N},{E});
  relation["natural"]({S},{W},{N},{E});
  way["leisure"]({S},{W},{N},{E});
  way["historic"]({S},{W},{N},{E});
  node["historic"]({S},{W},{N},{E});
  relation["historic"]({S},{W},{N},{E});
  way["tourism"]({S},{W},{N},{E});
  node["tourism"]({S},{W},{N},{E});
  way["amenity"="place_of_worship"]({S},{W},{N},{E});
  node["amenity"="place_of_worship"]({S},{W},{N},{E});
  way["bridge"="yes"]({S},{W},{N},{E});
  node["place"]({S},{W},{N},{E});
);
out body;
>;
out skel qt;
"""

HEADERS = {
    "User-Agent": "OpenThattaMapBuilder/0.2 (open-source 3D city project)",
    "Accept": "application/json, text/plain, */*",
}

for url in [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
]:
    print(f"Fetching extra Thatta OSM layers via {url} ...")
    try:
        res = requests.post(url, data={"data": QUERY}, headers=HEADERS, timeout=180)
        res.raise_for_status()
        data = res.json()
        OUT.write_bytes(res.content)
        els = data.get("elements", [])
        print(f"Saved {len(els):,} elements ({OUT.stat().st_size / 1e6:.2f} MB) -> {OUT}")
        # Print real historic / Makli / mosque matches!
        print("\n=== REAL HISTORIC / WORSHIP / TOURISM NAMES ===")
        seen = set()
        for el in els:
            t = el.get("tags", {})
            if any(k in t for k in ("historic", "tourism")) or t.get("amenity") == "place_of_worship":
                name = t.get("name:en") or t.get("name")
                if name and name not in seen:
                    seen.add(name)
                    kind = t.get("historic") or t.get("tourism") or t.get("amenity")
                    lat = el.get("lat")
                    lon = el.get("lon")
                    print(f"  [{kind}] {name} | type={el['type']} lat={lat} lon={lon}")
        break
    except Exception as err:
        print(f"  Failed: {err}")
