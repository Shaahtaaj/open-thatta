# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2.0", "scipy>=1.14", "shapely>=2.1", "rasterio>=1.4"]
# ///
# pyright: reportMissingImports=false, reportMissingModuleSource=false
"""
Builds native Open Islamabad binary map files for THATTA, SINDH into public/map/
combining:
  - 4 real Copernicus DEM GLO-30 tiles (../open-thatta/data-raw/dem/*.tif)
  - 47,284 OSM roads/water/buildings/places (../open-thatta/data-raw/thatta-osm.json)
  - 13,603 extra OSM landuse/natural/leisure/historic/tomb/bridge layers (data/thatta-extra-osm.json)
  - 71,531 Microsoft Global ML Building Footprints (../open-thatta/data-raw/thatta-buildings.json)
"""
from collections import defaultdict
from pathlib import Path
import json
import math
import time

import numpy as np
import rasterio
import shapely
from rasterio.merge import merge
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC_RAW = ROOT.parent / "open-thatta" / "data-raw"
EXTRA_OSM = ROOT / "data" / "thatta-extra-osm.json"
OUT = ROOT / "public" / "map"

LAT0, LON0 = 24.84, 67.98
_p = math.radians(LAT0)
M_LAT = 111132.92 - 559.82 * math.cos(2 * _p) + 1.175 * math.cos(4 * _p)
M_LON = 111412.84 * math.cos(_p) - 93.5 * math.cos(3 * _p)

TILE = 2000
NX, NZ = 24, 22
X0, Z0 = -NX * TILE / 2, -NZ * TILE / 2
CELL = 31.25
HCELL = 250.0
HX, HZ = 45000.0, 33000.0

ROADS = {
    "motorway": (0, 10.5), "trunk": (0, 10.5), "primary": (0, 7.2),
    "motorway_link": (1, 6), "trunk_link": (1, 6), "primary_link": (1, 6),
    "secondary": (1, 7.2), "secondary_link": (1, 6), "tertiary": (1, 7.2), "tertiary_link": (1, 5.5),
    "unclassified": (2, 6), "residential": (2, 6), "living_street": (2, 5),
    "service": (2, 4), "road": (2, 6), "pedestrian": (3, 4), "track": (3, 3),
    "footway": (3, 2), "path": (3, 1.5), "steps": (3, 2), "cycleway": (3, 2.5),
}
WATERWAY = 5
WATERWAYS = {"river": 18, "canal": 10, "stream": 5, "drain": 3}

AREAS = {
    ("landuse", "residential"): 0,
    ("landuse", "commercial"): 1,
    ("landuse", "retail"): 1,
    ("landuse", "industrial"): 2,
    ("landuse", "grass"): 3,
    ("landuse", "cemetery"): 3,
    ("landuse", "farmland"): 3,
    ("landuse", "meadow"): 3,
    ("landuse", "recreation_ground"): 3,
    ("landuse", "orchard"): 5,
    ("landuse", "forest"): 5,
    ("natural", "grassland"): 3,
    ("natural", "scrub"): 5,
    ("natural", "wood"): 5,
    ("natural", "sand"): 6,
    ("natural", "wetland"): 8,
    ("natural", "water"): 8,
    ("landuse", "reservoir"): 8,
    ("leisure", "park"): 4,
    ("leisure", "garden"): 4,
    ("leisure", "golf_course"): 4,
    ("leisure", "pitch"): 7,
}

URDU_TO_EN = {
    "ٹھٹہ": "Thatta",
    "مکلی": "Makli",
    "گجو": "Gujjo",
    "جھمپیر": "Jhimpir",
    "علی محمد کاتیار": "Ali Muhammad Katiar",
}

_t0 = time.time()


def log(*args):
    print(f"[{time.time() - _t0:5.1f}s]", *args, flush=True)


def project(lonlat):
    a = np.asarray(lonlat, dtype=float)
    return np.column_stack([(a[:, 0] - LON0) * M_LON, (LAT0 - a[:, 1]) * M_LAT])


def dm(a):
    return np.clip(np.rint(np.asarray(a) * 10), -32768, 32767).astype("<i2")


def tile_of(x, z):
    return np.floor((x - X0) / TILE).astype(int), np.floor((z - Z0) / TILE).astype(int)


def build_terrain():
    dem_files = sorted((SRC_RAW / "dem").glob("*.tif"))
    log(f"Merging {len(dem_files)} Copernicus DEM tiles ...")
    srcs = [rasterio.open(p) for p in dem_files]
    try:
        mosaic, t = merge(srcs)
    finally:
        for s in srcs:
            s.close()
    dem = mosaic[0].astype(np.float32)
    dem = np.where(np.isfinite(dem) & (dem > -100), dem, 5.0)

    def sample(x, z):
        lon, lat = LON0 + x / M_LON, LAT0 - z / M_LAT
        return ndimage.map_coordinates(
            dem, [(lat - t.f) / t.e - 0.5, (lon - t.c) / t.a - 0.5], order=1, mode="nearest"
        )

    gx, gz = np.meshgrid(
        X0 + np.arange(int(NX * TILE / CELL) + 1) * CELL,
        Z0 + np.arange(int(NZ * TILE / CELL) + 1) * CELL,
    )
    surface = sample(gx, gz)
    opened = ndimage.gaussian_filter(ndimage.grey_opening(surface, size=5), 1.5)
    dz, dx = np.gradient(ndimage.gaussian_filter(surface, 4), CELL)
    slope = np.hypot(dx, dz)
    hilly = np.clip((slope - 0.04) / 0.12, 0, 1)
    hilly = hilly * hilly * (3 - 2 * hilly)
    ground = np.maximum(0.5, opened * (1 - hilly) + ndimage.gaussian_filter(surface, 0.5) * hilly)

    hx, hz = np.meshgrid(np.arange(-HX, HX + 1, HCELL), np.arange(-HZ, HZ + 1, HCELL))
    horizon = np.maximum(0.5, sample(hx, hz))
    return ground, horizon


def read_all_osm():
    nodes = {}
    ways = {}
    rels = []
    places = {}
    for p in [SRC_RAW / "thatta-osm.json", EXTRA_OSM]:
        if not p.exists():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        for el in data.get("elements", []):
            et = el["type"]
            if et == "node":
                nodes[el["id"]] = (el["lon"], el["lat"])
                tags = el.get("tags", {})
                if "place" in tags:
                    raw_name = tags.get("name:en") or tags.get("name")
                    if raw_name:
                        name = URDU_TO_EN.get(raw_name, raw_name)
                        places[el["id"]] = (name, tags["place"], el["lon"], el["lat"])
            elif et == "way":
                ways[el["id"]] = el
            elif et == "relation":
                rels.append(el)

    lines = []
    areas = []
    osm_buildings = []
    makli_poly = None
    mosque_poly = None
    water_geoms = []

    def pts_of(w_el):
        return [nodes[n] for n in w_el.get("nodes", []) if n in nodes]

    for el in ways.values():
        t = el.get("tags", {})
        pts = pts_of(el)
        if len(pts) < 2:
            continue
        name = t.get("name:en") or t.get("name") or ""
        hw = t.get("highway")
        if hw in ROADS:
            kind, width = ROADS[hw]
            if hw == "trunk":
                width = 10.5
            # Omit road bridges from ground-tree-lined line class so Planting skips bridge spans!
            g = shapely.LineString(project(pts))
            if g.length > 2:
                lines.append((kind, width, g))
        elif t.get("waterway") in WATERWAYS:
            g = shapely.LineString(project(pts))
            if g.length > 2:
                lines.append((WATERWAY, WATERWAYS[t["waterway"]], g))
        elif len(pts) >= 4 and pts[0] == pts[-1]:
            g = shapely.make_valid(shapely.Polygon(project(pts)))
            if "Makli Hill Necropolis" in name:
                makli_poly = g
                areas.append((3, g))  # Historic cemetery ground
                continue
            if "مسجد شاه جهان" in name or "Shah Jahan" in name:
                mosque_poly = g
                continue
            matched = False
            for (k, v), cls in AREAS.items():
                if t.get(k) == v and g.area > 100:
                    areas.append((cls, g))
                    if cls == 8:
                        water_geoms.append(g)
                    matched = True
                    break
            if not matched and t.get("water") and g.area > 100:
                areas.append((8, g))
                water_geoms.append(g)
            elif "building" in t and g.area > 6:
                osm_buildings.append(g)

    for el in rels:
        t = el.get("tags", {})
        cls = None
        for (k, v), c in AREAS.items():
            if t.get(k) == v:
                cls = c
                break
        if cls is None:
            continue
        outer_lines = []
        for m in el.get("members", []):
            if m.get("type") == "way" and m.get("role") in ("outer", ""):
                w_el = ways.get(m["ref"])
                if w_el:
                    pts = pts_of(w_el)
                    if len(pts) >= 2:
                        outer_lines.append(shapely.LineString(project(pts)))
        if outer_lines:
            merged = shapely.line_merge(shapely.MultiLineString(outer_lines))
            for p in shapely.get_parts(shapely.polygonize(shapely.get_parts(merged))):
                if p.area > 500:
                    areas.append((cls, p))
                    if cls == 8:
                        water_geoms.append(p)

    return lines, areas, osm_buildings, list(places.values()), makli_poly, mosque_poly, water_geoms


def read_ms_buildings():
    raw = json.loads((SRC_RAW / "thatta-buildings.json").read_text(encoding="utf-8"))
    coords_list = []
    sizes = []
    heights = []
    for h_raw, ring in raw:
        if len(ring) < 3:
            continue
        arr = np.asarray(ring, dtype=float)
        xy = project(arr)
        coords_list.append(xy)
        sizes.append(len(xy))
        heights.append(float(h_raw) if h_raw and 2.5 < h_raw < 40 else np.nan)
    coords = np.vstack(coords_list)
    sizes_arr = np.asarray(sizes, dtype=np.int64)
    rings = shapely.linearrings(coords, indices=np.repeat(np.arange(len(sizes_arr)), sizes_arr))
    polys = np.asarray(shapely.make_valid(shapely.polygons(rings)), dtype=object)
    ok = (shapely.get_type_id(polys) == 3) & (shapely.area(polys) > 12)
    return polys[ok], np.asarray(heights, dtype=float)[ok]


def pack_buildings(polys, heights):
    box = shapely.oriented_envelope(polys)
    area = shapely.area(polys)
    fill = area / np.maximum(shapely.area(box), 1e-6)
    outline = ((area > 140) & (fill < 0.8)) | ((area > 1500) & (fill < 0.93))
    ring = shapely.get_coordinates(shapely.get_exterior_ring(box)).reshape(-1, 5, 2)
    a, b = ring[:, 1] - ring[:, 0], ring[:, 2] - ring[:, 1]
    w, d = np.hypot(*a.T), np.hypot(*b.T)
    centre = ring[:, :4].mean(axis=1)
    angle = np.arctan2(-a[:, 1], a[:, 0])
    angle = (angle + math.pi / 2) % math.pi - math.pi / 2
    shrink = np.where(outline, 1, np.sqrt(np.clip(fill, 0.6, 1)))
    size = np.sqrt(area) + heights
    ix, iz = tile_of(*centre.T)
    inside = (ix >= 0) & (ix < NX) & (iz >= 0) & (iz < NZ)
    boxes, shapes = defaultdict(list), defaultdict(list)
    cx, cz = X0 + (ix + 0.5) * TILE, Z0 + (iz + 0.5) * TILE
    flat = np.column_stack([
        dm(centre[:, 0] - cx), dm(centre[:, 1] - cz),
        dm(w * shrink), dm(d * shrink),
        np.rint(angle * 10000).astype("<i2"), dm(heights),
    ])
    order = np.argsort(-size)
    sel = order[(inside & ~outline)[order]]
    key = ix[sel] * NZ + iz[sel]
    by_tile = np.argsort(key, kind="stable")
    keys, starts = np.unique(key[by_tile], return_index=True)
    for k, idx in zip(keys, np.split(sel[by_tile], starts[1:])):
        boxes[divmod(int(k), NZ)] = flat[idx]
    simple = shapely.simplify(polys, 0.4)
    for i in order[(inside & outline)[order]]:
        p = shapely.get_coordinates(shapely.get_exterior_ring(simple[i]))[:-1]
        if len(p) > 2:
            shapes[int(ix[i]), int(iz[i])].append(
                np.concatenate([[dm(heights[i]), len(p)], dm(p - [cx[i], cz[i]]).ravel()])
            )
    return boxes, shapes


def pack_features(items, polygons):
    out = defaultdict(list)
    if not items:
        return out
    geoms = np.array([i[-1] for i in items])
    if polygons:
        geoms = shapely.make_valid(geoms)
    geoms = shapely.simplify(geoms, 1.0 if polygons else 0.3)
    tree = shapely.STRtree(geoms)
    for ix in range(NX):
        for iz in range(NZ):
            x, z = X0 + ix * TILE, Z0 + iz * TILE
            m = 20
            hits = np.sort(tree.query(shapely.box(x - m, z - m, x + TILE + m, z + TILE + m)))
            if not len(hits):
                continue
            centre = [x + TILE / 2, z + TILE / 2]
            for i, g in zip(hits, shapely.clip_by_rect(geoms[hits], x - m, z - m, x + TILE + m, z + TILE + m)):
                for part in shapely.get_parts(g):
                    if polygons and part.geom_type == "Polygon" and part.area > 20:
                        rings = [part.exterior, *part.interiors]
                        data = [[items[i][0], len(rings)]]
                        for r in rings:
                            p = shapely.get_coordinates(r)[:-1]
                            data += [[len(p)], dm(p - centre).ravel()]
                        out[ix, iz].append((items[i][0], np.concatenate(data)))
                    elif not polygons and part.geom_type == "LineString":
                        p = shapely.get_coordinates(part)
                        out[ix, iz].append((-(items[i][0] & 7), np.concatenate(
                            [[items[i][0], round(items[i][1] * 10), len(p)], dm(p - centre).ravel()]
                        )))
    return {k: [d for _, d in sorted(v, key=lambda e: e[0])] for k, v in out.items()}


def write_tiles(boxes, shapes, lines, areas):
    total = 0
    for ix in range(NX):
        for iz in range(NZ):
            k = ix, iz
            b, s, l, a = boxes.get(k, []), shapes.get(k, []), lines.get(k, []), areas.get(k, [])
            parts = [np.ravel(b), *s, *l, *a] if (len(b) or s or l or a) else [np.array([], dtype="<i2")]
            body = np.concatenate(parts).astype("<i2").tobytes()
            data = np.array([len(b), len(s), len(l), len(a)], "<u4").tobytes() + body
            (OUT / f"t_{ix}_{iz}.bin").write_bytes(data)
            total += len(data)
    return total


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ground, horizon = build_terrain()
    log(f"terrain {ground.shape}, {ground.min():.1f} to {ground.max():.1f} m")
    (OUT / "height.bin").write_bytes(np.rint(ground * 10).astype("<u2").tobytes())
    (OUT / "horizon.bin").write_bytes(np.rint(horizon * 10).astype("<u2").tobytes())

    lines, areas, osm_bldg, places, makli_poly, mosque_poly, water_geoms = read_all_osm()
    log(f"OSM: {len(lines)} lines, {len(areas)} areas (incl. landuse/cemetery/water), {len(osm_bldg)} buildings, {len(places)} places")

    ms_polys, ms_h = read_ms_buildings()
    # Clear buildings on main roads
    roads = np.array([g.buffer(width / 2 - 1) for kind, width, g in lines if kind <= 1])
    keep = np.ones(len(ms_polys), bool)
    if len(roads):
        i, j = shapely.STRtree(roads).query(ms_polys, predicate="intersects")
        on_road = np.bincount(i, shapely.area(shapely.intersection(ms_polys[i], roads[j])), len(ms_polys))
        keep &= on_road <= 0.25 * shapely.area(ms_polys)
    # Clear buildings inside exact Shah Jahan Mosque + rotated Chaharbagh east garden (~155 m east!)
    centroids = shapely.centroid(ms_polys)
    if mosque_poly is not None:
        mc = mosque_poly.centroid
        ang = 0.302
        ux, uz = math.cos(ang), -math.sin(ang)
        vx, vz = math.sin(ang), math.cos(ang)
        # Rotated rectangle covering mosque (-55..+155 along local +X, -58..+58 along local Z)
        corners = [
            (mc.x + ux * lx + vx * lz, mc.y + uz * lx + vz * lz)
            for lx, lz in [(-58, -58), (156, -58), (156, 58), (-58, 58)]
        ]
        keep &= ~shapely.contains(shapely.Polygon(corners), centroids)
    if makli_poly is not None:
        keep &= ~shapely.contains(makli_poly.buffer(4), centroids)
    if water_geoms:
        water_union = shapely.union_all(water_geoms)
        keep &= ~shapely.contains(water_union, centroids)

    ms_polys, ms_h = ms_polys[keep], ms_h[keep]
    log(f"Microsoft buildings kept after clearing mosque/Makli/water/roads: {len(ms_polys):,}")

    # Clear stray buildings inside the scenic Makli–Thatta N-5 highway curve (open marsh & cliff view!)
    n5_clear_ll = [
        (67.8998, 24.7532),
        (67.9082, 24.7532),
        (67.9082, 24.7484),
        (67.8998, 24.7484),
    ]
    # Clear stray huts/buildings inside the real Sports Complex Thatta site (south of N-5, exact user-circled plot!)
    sc_clear_ll = [
        (67.914056, 24.748475),
        (67.911749, 24.748644),
        (67.911614, 24.747105),
        (67.913921, 24.746936),
    ]
    # Also clear stray boxes inside & just west of Cultural Complex, City Museum Thatta & Public Library compounds
    mus_clear_ll = [
        (67.910400, 24.748901),
        (67.913882, 24.748742),
        (67.914018, 24.750380),
        (67.910400, 24.750550),
    ]
    # Clear stray boxes inside connected Sindh University Campus & Degree College Thatto (SE side of N-5!)
    uni_clear_ll = [
        (67.895068, 24.747293),
        (67.896304, 24.748361),
        (67.897120, 24.747574),
        (67.895884, 24.746506),
    ]
    # Clear stray huts/multi-wing buildings overlapping Qadam Gah Mola Ali & its front sandy courtyard
    qg_clear_ll = [
        (67.89676, 24.74509),
        (67.89769, 24.74509),
        (67.89769, 24.74568),
        (67.89676, 24.74568),
    ]
    # Clear stray MS boxes inside LUMHS Medical & Health Sciences University campus (24.66058, 67.84573)
    lumhs_clear_ll = [
        (67.84460, 24.65960),
        (67.84686, 24.65960),
        (67.84686, 24.66156),
        (67.84460, 24.66156),
    ]
    clear_union = shapely.union_all([
        shapely.Polygon(project(n5_clear_ll)),
        shapely.Polygon(project(sc_clear_ll)).buffer(14),
        shapely.Polygon(project(mus_clear_ll)).buffer(10),
        shapely.Polygon(project(uni_clear_ll)).buffer(10),
        shapely.Polygon(project(qg_clear_ll)).buffer(6),
        shapely.Polygon(project(lumhs_clear_ll)).buffer(12),
    ])
    polys = np.concatenate([np.array(osm_bldg, dtype=object), ms_polys]) if osm_bldg else ms_polys
    tagged = np.concatenate([np.full(len(osm_bldg), np.nan), ms_h]) if osm_bldg else ms_h
    keep_all = ~shapely.contains(clear_union, shapely.centroid(polys))
    polys, tagged = polys[keep_all], tagged[keep_all]
    log(f"Buildings kept after clearing Makli–Thatta curve & Sports Complex: {len(polys):,}")
    rng = np.random.default_rng(1973)
    area = shapely.area(polys)
    est = np.where(area < 120, rng.uniform(3.6, 5.2, len(polys)), np.where(area < 400, rng.uniform(4.8, 8.2, len(polys)), rng.uniform(6.0, 10.5, len(polys))))
    heights = np.where(np.isfinite(tagged), tagged, est)

    packed_lines = pack_features(lines, False)
    packed_areas = pack_features(areas, True)
    boxes, shapes = pack_buildings(polys, heights)
    log(f"Packed {sum(map(len, boxes.values())):,} boxes, {sum(map(len, shapes.values())):,} shapes")
    size = write_tiles(boxes, shapes, packed_lines, packed_areas)

    # EXACT OSM-verified coordinates for Thatta & Makli!
    landmarks = {
        "Shah Jahan Mosque": (24.74701, 67.92795),
        "Makli Necropolis": (24.76457, 67.90069),
        "Jam Nizamuddin II": (24.7759524, 67.9035219),
        "Jam Mubarak Khan": (24.7754512, 67.9025478),
        "Diwan Shurfa Khan": (24.7541841, 67.8997145),
        "Mirza Isa Khan Tarkhan": (24.753681, 67.9000289),
        "Mirza Jani Tarkhan": (24.7524121, 67.8997659),
        "Kalan Kot Fort": (24.7060336, 67.8780802),
        "Keenjhar Lake": (24.9500, 68.0500),
        "Thatta–Sujawal Bridge": (24.6891, 67.9771),
    }
    marks = {}
    for name, (lat, lon) in landmarks.items():
        c = [round(float(v), 1) for v in project([(lon, lat)])[0]]
        rect = []
        if name == "Makli Necropolis" and makli_poly is not None:
            rect = np.round(shapely.get_coordinates(makli_poly.simplify(15))[:-1], 1).tolist()
        elif name == "Shah Jahan Mosque" and mosque_poly is not None:
            rect = np.round(shapely.get_coordinates(mosque_poly)[:-1], 1).tolist()
        marks[name] = {"centre": c, "rect": rect}

    out_places = []
    for name, kind, lon, lat in places:
        x, z = project([(lon, lat)])[0]
        if abs(x) < -X0 and abs(z) < -Z0:
            out_places.append([name, kind, round(float(x)), round(float(z))])
    # Add English Makli sub-sector names so signpost updates accurately across the ridge!
    sectors = []
    if makli_poly is not None:
        m_simple = makli_poly.simplify(20)
        at = m_simple.representative_point()
        ring = np.rint(shapely.get_coordinates(shapely.get_exterior_ring(m_simple))[:-1]).astype(int).tolist()
        sectors.append(["Makli Necropolis", [round(at.x), round(at.y)], [ring]])

    (OUT / "map.json").write_text(
        json.dumps(
            {
                "tile": TILE, "nx": NX, "nz": NZ, "x0": X0, "z0": Z0, "cell": CELL,
                "horizon": {"cell": HCELL, "halfX": HX, "halfZ": HZ},
                "origin": [LAT0, LON0], "metresPerDegree": [M_LAT, M_LON],
                "landmarks": marks, "underpasses": [], "flyovers": [],
                "places": out_places, "sectors": sectors,
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    log(f"Wrote {NX * NZ} native tiles ({size / 1e6:.1f} MB) + map.json (makli_poly={'YES' if makli_poly else 'NO'}, mosque_poly={'YES' if mosque_poly else 'NO'})!")


if __name__ == "__main__":
    main()
