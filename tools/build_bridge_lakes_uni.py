"""Model the 4 remaining Open Thatta hero landmarks in Blender 5.3.1:
  1. public/models/doolah-bridge.glb   — Doolah Darya Khan Bridge (24 haunched 60 m spans, piers,
     hammerhead caps, Jersey barriers, slotted railings, streetlights, approach ramps & gantry frames)
  2. public/models/keenjhar-resort.glb — Keenjhar STDC Resort (4 paired curved barrel-vault cottages
     in lime/pink/blue/terracotta, oval swimming pool, sandy beach, reed jhugis, shamiyana canopies
     & boulder-armored Keenjhar Bund embankment)
  3. public/models/noori-mazhaar.glb   — Noori Jam Tamachi Mazhaar (open-air 4-tier circular lake
     shrine with peeling seafoam-turquoise middle ring, rose-pink interior, NO dome, carved east
     water stairway & 3 Sindhi chadar graves)
  4. public/models/uni-college.glb     — University of Sindh Thatta Campus & Government Boys Degree
     College (connected twin academic wings, iconic purple-blue kashi + terracotta sandstone + green
     plaster entrance gate, wrought-iron grille, cooler, portable rooftop cabin & College pillars)

Coordinate convention (Blender export_yup=True -> Three.js):
  Blender (x, -z, y) -> Three.js (x, y, z)
  +X = East, -X = West, Blender +Y = Three.js -Z (North), Blender -Y = Three.js +Z (South), +Z = Up.

Also saves art/blender/bridge-lakes-uni.blend.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent

# (base_hex, tex_key, roughness, metallic, uv_scale_m)
SURFACES = {
    # Doolah Darya Khan Bridge
    "br_conc":       ("#c4beb2", "br_conc",     0.86, 0.00, 6.0),
    "br_light_conc": ("#dbd5ca", None,          0.80, 0.00, 1.0),
    "br_road":       ("#383d42", "br_road",     0.88, 0.00, 20.4),
    "br_hazard":     ("#f0b81c", "br_hazard",   0.72, 0.00, 4.0),
    "br_galv":       ("#8f9aa3", None,          0.38, 0.65, 1.0),
    "br_lamp":       ("#fff3cf", None,          0.25, 0.00, 1.0),
    # Keenjhar STDC Resort
    "kj_sand":       ("#e0ca9e", "kj_sand",     0.95, 0.00, 10.0),
    "kj_wet_sand":   ("#b59a70", None,          0.78, 0.00, 1.0),
    "kj_riprap":     ("#b9aa90", "kj_riprap",   0.94, 0.00, 6.0),
    "kj_lawn":       ("#4c8233", "kj_lawn",     0.92, 0.00, 8.0),
    "kj_deck":       ("#dcd6cb", None,          0.84, 0.00, 1.0),
    "kj_white":      ("#f2f0ea", None,          0.72, 0.00, 1.0),
    "kj_pool":       ("#1fa8d8", "kj_pool",     0.18, 0.05, 4.0),
    "kj_glass":      ("#23323e", None,          0.16, 0.25, 1.0),
    "kj_reed":       ("#b99d66", "kj_reed",     0.96, 0.00, 3.0),
    "kj_thatch":     ("#947441", None,          0.96, 0.00, 1.0),
    "kj_pole":       ("#634c30", None,          0.90, 0.00, 1.0),
    "kj_cot_lime":   ("#a8cf38", None,          0.74, 0.00, 1.0),
    "kj_cot_pink":   ("#f2b2b8", None,          0.74, 0.00, 1.0),
    "kj_cot_blue":   ("#2a86c8", None,          0.74, 0.00, 1.0),
    "kj_cot_red":    ("#bf5749", None,          0.74, 0.00, 1.0),
    "kj_can_aqua":   ("#4ec4dc", None,          0.86, 0.00, 1.0),
    "kj_can_cream":  ("#f4ede1", None,          0.86, 0.00, 1.0),
    "kj_can_terra":  ("#c97c63", None,          0.86, 0.00, 1.0),
    "kj_can_rose":   ("#f1b6c1", None,          0.86, 0.00, 1.0),
    "kj_can_sky":    ("#69c2e6", None,          0.86, 0.00, 1.0),
    "kj_can_sand":   ("#d8b489", None,          0.86, 0.00, 1.0),
    # Noori Jam Tamachi Mazhaar
    "nr_stone":      ("#b8a88d", "nr_stone",    0.94, 0.00, 4.0),
    "nr_seafoam":    ("#4eb59f", "nr_seafoam",  0.86, 0.00, 5.0),
    "nr_white":      ("#eef1eb", "nr_stone",    0.84, 0.00, 4.0),
    "nr_pink_in":    ("#e6586e", None,          0.80, 0.00, 1.0),
    "nr_pink_floor": ("#f3d8d6", None,          0.88, 0.00, 1.0),
    "nr_chadar_grn": ("#1b8a4e", "nr_chadar_g", 0.88, 0.00, 1.8),
    "nr_chadar_red": ("#c82e3b", "nr_chadar_r", 0.88, 0.00, 1.8),
    "nr_chadar_saf": ("#1f7a44", "nr_chadar_s", 0.88, 0.00, 1.8),
    # University of Sindh & Degree College Thatta
    "uc_dirt":       ("#cdb895", "kj_sand",     0.96, 0.00, 10.0),
    "uc_path":       ("#c4bfb2", None,          0.90, 0.00, 1.0),
    "uc_wall":       ("#e6e1d4", None,          0.88, 0.00, 1.0),
    "uc_acad":       ("#dfd7c6", "br_conc",     0.86, 0.00, 8.0),
    "uc_roof":       ("#b9b4a8", None,          0.90, 0.00, 1.0),
    "uc_lawn":       ("#3c732e", "kj_lawn",     0.92, 0.00, 8.0),
    "uc_kashi":      ("#ffffff", "uc_kashi",    0.34, 0.06, 1.6),
    "uc_stone":      ("#b8805c", "uc_stone",    0.88, 0.00, 3.0),
    "uc_green":      ("#0f6f46", None,          0.74, 0.00, 1.0),
    "uc_wood":       ("#6b4226", None,          0.80, 0.00, 1.0),
    "uc_iron":       ("#282b2e", None,          0.48, 0.72, 1.0),
    "uc_steel":      ("#9aa4ad", None,          0.32, 0.78, 1.0),
    "uc_pot":        ("#a45334", None,          0.88, 0.00, 1.0),
    "uc_cabin":      ("#dcd6ce", None,          0.72, 0.15, 1.0),
    "uc_monument":   ("#6b7e8c", None,          0.68, 0.12, 1.0),
    "uc_dark":       ("#1c1a18", None,          0.96, 0.00, 1.0),
    "uc_curb_blk":   ("#1e2022", None,          0.82, 0.00, 1.0),
    "uc_palm_frond": ("#3a7a2e", None,          0.86, 0.00, 1.0),
}

drawn: dict[str, bmesh.types.BMesh] = {}


def hex_rgb(text: str) -> np.ndarray:
    return np.array([int(text[i:i + 2], 16) / 255.0 for i in (1, 3, 5)], dtype=np.float32)


def blur_2d(arr: np.ndarray, radius: int) -> np.ndarray:
    out = arr
    k = np.exp(-np.linspace(-2.0, 2.0, 2 * radius + 1) ** 2).astype(np.float32)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(0, 0)] * out.ndim
        pad[axis] = (radius, radius)
        padded = np.pad(out, pad, mode="wrap")
        out = np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), axis, padded)
    return out


def make_image(name: str, rgb: np.ndarray) -> bpy.types.Image:
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.dstack([np.clip(rgb, 0.0, 1.0), np.ones((h, w), dtype=np.float32)])
    img.pixels.foreach_set(rgba.ravel().astype(np.float32))
    img.file_format = "JPEG"
    img.pack()
    return img


def paint_textures() -> dict[str, bpy.types.Image]:
    rng = np.random.default_rng(1979)
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    imgs = {}

    def stain(px: int, strength: float) -> np.ndarray:
        return 1.0 + (blur_2d(rng.random((n, n)).astype(np.float32), px) - 0.5) * strength

    # Bridge concrete weathered & mottled
    imgs["br_conc"] = make_image("br_conc", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#c5bfb2")) * stain(14, 0.24)[..., None])

    # 4-lane divided asphalt highway texture (U across width 0..1, V along length)
    rd = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#383d42")
    rd *= stain(6, 0.14)[..., None]
    white = (np.abs(xx - 0.04) < 0.012) | (np.abs(xx - 0.96) < 0.012)
    dash = ((np.abs(xx - 0.25) < 0.008) | (np.abs(xx - 0.75) < 0.008)) & (((yy * 4) % 1.0) < 0.45)
    yellow = (np.abs(xx - 0.45) < 0.01) | (np.abs(xx - 0.55) < 0.01)
    rd = np.where((white | dash)[..., None], hex_rgb("#eceef0"), rd)
    rd = np.where(yellow[..., None], hex_rgb("#e8b92e"), rd)
    imgs["br_road"] = make_image("br_road", rd)

    # Yellow-black striped hazard Jersey barrier
    hz = ((np.floor(xx * 8) % 2) == 0)[..., None]
    imgs["br_hazard"] = make_image("br_hazard", np.where(hz, hex_rgb("#f0b81c"), hex_rgb("#222529")) * stain(10, 0.14)[..., None])

    # Keenjhar sandy beach / lawn / riprap / pool / reed
    imgs["kj_sand"] = make_image("kj_sand", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dec99d")) * stain(12, 0.18)[..., None])
    imgs["kj_lawn"] = make_image("kj_lawn", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#4c8233")) * stain(10, 0.24)[..., None])
    imgs["kj_riprap"] = make_image("kj_riprap", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#b9aa90")) * stain(5, 0.42)[..., None])
    pg = ((xx * 16) % 1.0 < 0.04) | ((yy * 16) % 1.0 < 0.04)
    imgs["kj_pool"] = make_image("kj_pool", np.where(pg[..., None], hex_rgb("#9ee4f5"), hex_rgb("#1ca9db")) * stain(12, 0.12)[..., None])
    rd_weave = 0.85 + 0.15 * np.sin(xx * math.tau * 32) * np.cos(yy * math.tau * 18)
    imgs["kj_reed"] = make_image("kj_reed", hex_rgb("#b99d66")[None, None, :] * rd_weave[..., None])

    # Noori Jam Tamachi weathered stone & peeling seafoam-turquoise paint (Photo c396c735!)
    ns = (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#b8a88d")) * stain(10, 0.34)[..., None]
    imgs["nr_stone"] = make_image("nr_stone", ns)
    peel = blur_2d(rng.random((n, n)).astype(np.float32), 10) > 0.30
    sea = hex_rgb("#4eb59f")[None, None, :] * stain(10, 0.26)[..., None]
    imgs["nr_seafoam"] = make_image("nr_seafoam", np.where(peel[..., None], sea, ns))

    # Patterned Sindhi grave chadars
    for key, base, trim in (("nr_chadar_g", "#1b8a4e", "#e5b842"), ("nr_chadar_r", "#c82e3b", "#f2cf5b"), ("nr_chadar_s", "#1f7a44", "#f29f3d")):
        border = (xx < 0.1) | (xx > 0.9) | (yy < 0.1) | (yy > 0.9)
        dm = (np.abs((xx * 6) % 1.0 - 0.5) + np.abs((yy * 6) % 1.0 - 0.5)) < 0.18
        imgs[key] = make_image(key, np.where((border | dm)[..., None], hex_rgb(trim), hex_rgb(base)))

    # Sindh University purple-blue & white floral kashi tile (Photo a5e4662a!)
    uk = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dce4f2")
    tx, ty = (xx * 8) % 1.0 - 0.5, (yy * 8) % 1.0 - 0.5
    rr = np.sqrt(tx * tx + ty * ty)
    uk = np.where(((np.abs(tx) < 0.44) & (np.abs(ty) < 0.44))[..., None], hex_rgb("#3e5398"), uk)
    uk = np.where((rr < 0.28)[..., None], hex_rgb("#f2f4fa"), uk)
    uk = np.where((rr < 0.15)[..., None], hex_rgb("#26356b"), uk)
    imgs["uc_kashi"] = make_image("uc_kashi", uk * stain(12, 0.08)[..., None])

    # Warm rusticated terracotta-brown dressed sandstone blocks (Photo a5e4662a flanks!)
    r_s = np.floor(yy * 14).astype(np.int32)
    off_s = (r_s % 2) * 0.5
    ms = ((yy * 14) % 1.0 < 0.08) | (((xx * 7 + off_s) % 1.0) < 0.04)
    st_t = (rng.random((14, 7)).astype(np.float32) - 0.5) * 0.22
    sc = hex_rgb("#b57d58")[None, None, :] * (1.0 + st_t[r_s % 14, np.floor((xx * 7 + off_s) % 7).astype(np.int32)][..., None])
    imgs["uc_stone"] = make_image("uc_stone", np.where(ms[..., None], hex_rgb("#cbbda8"), sc) * stain(10, 0.16)[..., None])
    return imgs


def get_bm(mat: str) -> bmesh.types.BMesh:
    if mat not in drawn:
        bm = bmesh.new()
        bm.loops.layers.uv.new("UVMap")
        drawn[mat] = bm
    return drawn[mat]


def box_uv(bm: bmesh.types.BMesh, faces, mat: str, planar_z: bool = False):
    uv_l = bm.loops.layers.uv.verify()
    scale = SURFACES[mat][4]
    for f in faces:
        f.normal_update()
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            co = l.vert.co
            if planar_z or (az >= ax and az >= ay):
                l[uv_l].uv = (co.x / scale + 0.5, co.y / scale)
            elif ax >= ay:
                l[uv_l].uv = (co.y / scale, co.z / scale)
            else:
                l[uv_l].uv = (co.x / scale, co.z / scale)


def add_box(x0, y0, z0, x1, y1, z1, mat: str, rot_z: float = 0.0, rot_x: float = 0.0, planar_z: bool = False):
    bm = get_bm(mat)
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    if sx <= 0 or sy <= 0 or sz <= 0:
        return
    c = Vector(((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5))
    xf = Matrix.Translation(c) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Rotation(rot_x, 4, "X") @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    box_uv(bm, list({f for v in res["verts"] for f in v.link_faces}), mat, planar_z=planar_z)


def add_cylinder(x, y, z0, z1, r_bot, r_top, segs, mat: str, smooth: bool = False, scale_xy=(1.0, 1.0)):
    bm = get_bm(mat)
    h = z1 - z0
    if h <= 0:
        return
    xf = Matrix.Translation((x, y, z0 + h * 0.5)) @ Matrix.Diagonal((scale_xy[0], scale_xy[1], 1.0, 1.0))
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h, matrix=xf)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.normal_update()
        if smooth and abs(f.normal.z) < 0.7:
            f.smooth = True
    box_uv(bm, faces, mat)


def add_hollow_ring(cx, cy, z0, z1, r_in, r_out, segs, mat_out: str, mat_in: str, mat_top: str, gap_angle: float | None = None, gap_half: float = 0.0):
    bm_o = get_bm(mat_out)
    bm_i = get_bm(mat_in)
    bm_t = get_bm(mat_top)
    for s in range(segs):
        a0 = (s / segs) * math.tau
        a1 = ((s + 1) / segs) * math.tau
        mid = 0.5 * (a0 + a1)
        if gap_angle is not None:
            d = abs((mid - gap_angle + math.pi) % math.tau - math.pi)
            if d < gap_half:
                continue
        c0, s0 = math.cos(a0), math.sin(a0)
        c1, s1 = math.cos(a1), math.sin(a1)
        # Outer wall quad
        f = bm_o.faces.new([
            bm_o.verts.new((cx + c0 * r_out, cy + s0 * r_out, z0)),
            bm_o.verts.new((cx + c1 * r_out, cy + s1 * r_out, z0)),
            bm_o.verts.new((cx + c1 * r_out, cy + s1 * r_out, z1)),
            bm_o.verts.new((cx + c0 * r_out, cy + s0 * r_out, z1)),
        ])
        f.smooth = True
        box_uv(bm_o, [f], mat_out)
        # Inner wall quad (facing inward!)
        fi = bm_i.faces.new([
            bm_i.verts.new((cx + c1 * r_in, cy + s1 * r_in, z0)),
            bm_i.verts.new((cx + c0 * r_in, cy + s0 * r_in, z0)),
            bm_i.verts.new((cx + c0 * r_in, cy + s0 * r_in, z1)),
            bm_i.verts.new((cx + c1 * r_in, cy + s1 * r_in, z1)),
        ])
        fi.smooth = True
        box_uv(bm_i, [fi], mat_in)
        # Top cap quad
        ft = bm_t.faces.new([
            bm_t.verts.new((cx + c0 * r_out, cy + s0 * r_out, z1)),
            bm_t.verts.new((cx + c1 * r_out, cy + s1 * r_out, z1)),
            bm_t.verts.new((cx + c1 * r_in, cy + s1 * r_in, z1)),
            bm_t.verts.new((cx + c0 * r_in, cy + s0 * r_in, z1)),
        ])
        box_uv(bm_t, [ft], mat_top)


# --- 1. DOOLAH DARYA KHAN BRIDGE (local +Y -> Three -Z, local -Y -> Three +Z) ---------------

def build_bridge():
    river_z = 3.05
    deck_z = 17.8
    span_len = 1440.0
    ramp_len = 200.0
    width = 20.4
    half_len = span_len * 0.5
    span_step = 60.0
    span_count = 24

    # Main 4-lane divided asphalt highway deck
    add_box(-width * 0.5, -half_len, deck_z - 0.68, width * 0.5, half_len, deck_z + 0.68, "br_road", planar_z=True)

    # Side overhanging concrete cornices + yellow-black striped Jersey parapets + white top rails
    for s in (-1.0, 1.0):
        add_box(s * (width * 0.5 + 0.25) - 0.48, -half_len, deck_z - 0.88, s * (width * 0.5 + 0.25) + 0.48, half_len, deck_z + 0.28, "br_light_conc")
        add_box(s * (width * 0.5 + 0.05) - 0.23, -half_len, deck_z + 0.58, s * (width * 0.5 + 0.05) + 0.23, half_len, deck_z + 1.72, "br_hazard")
        add_box(s * (width * 0.5 + 0.05) - 0.14, -half_len, deck_z + 1.86, s * (width * 0.5 + 0.05) + 0.14, half_len, deck_z + 2.10, "br_light_conc")
        # Slotted vertical balustrade posts every 8 m along both sides (signature Photo 9efefcec silhouette!)
        for py in np.arange(-half_len + 4.0, half_len, 8.0):
            add_box(s * (width * 0.5 + 0.05) - 0.12, float(py) - 0.15, deck_z + 1.35, s * (width * 0.5 + 0.05) + 0.12, float(py) + 0.15, deck_z + 2.02, "br_light_conc")

    # Central yellow-black striped median Jersey barrier
    add_box(-0.38, -half_len, deck_z + 0.52, 0.38, half_len, deck_z + 1.78, "br_hazard")

    # 24 haunched parabolic concrete box-girder spans (extruded along X width - 3.6 m)
    bm_g = get_bm("br_conc")
    gw = (width - 3.6) * 0.5
    arch_segs = 12
    for i in range(span_count):
        y0 = -half_len + i * span_step
        ym = y0 + span_step * 0.5
        prof = []
        for k in range(arch_segs + 1):
            t = k / arch_segs
            yy = y0 + t * span_step
            u = (yy - ym) / (span_step * 0.5)
            z_bot = deck_z - 1.9 - 4.35 * (u * u)  # Sleek parabolic haunch: -1.9 m mid, -6.25 m at piers!
            prof.append((yy, z_bot))
        prof_top = [(y0 + span_step, deck_z - 0.65), (y0, deck_z - 0.65)]
        poly = prof + prof_top
        v_l = [bm_g.verts.new((-gw, py, pz)) for py, pz in poly]
        v_r = [bm_g.verts.new((gw, py, pz)) for py, pz in poly]
        faces = [bm_g.faces.new(v_l[::-1]), bm_g.faces.new(v_r)]
        n_p = len(poly)
        for k in range(n_p):
            kn = (k + 1) % n_p
            faces.append(bm_g.faces.new((v_l[k], v_l[kn], v_r[kn], v_r[k])))
        box_uv(bm_g, faces, "br_conc")

    # 25 massive tapered concrete river piers + flared hammerhead caps + waterline pile-cap plinths
    for i in range(span_count + 1):
        py = -half_len + i * span_step
        # Pier shaft rising from river waterline plinth
        add_box(-5.4, py - 1.55, river_z - 0.8, 5.4, py + 1.55, deck_z - 6.9, "br_conc")
        # Flared hammerhead pier cap
        add_box(-7.6, py - 2.2, deck_z - 7.15, 7.6, py + 2.2, deck_z - 5.55, "br_light_conc")
        # Pile-cap waterline plinth
        add_box(-6.8, py - 3.1, river_z - 1.1, 6.8, py + 3.1, river_z + 1.45, "br_conc")

    # Double-arm galvanized median streetlights every 60 m
    for ly in np.arange(-half_len + 30.0, half_len, 60.0):
        add_cylinder(0.0, float(ly), deck_z + 1.2, deck_z + 9.6, 0.16, 0.11, 6, "br_galv")
        add_box(-2.8, float(ly) - 0.08, deck_z + 9.4, 2.8, float(ly) + 0.08, deck_z + 9.56, "br_galv")
        for sx in (-2.55, 2.55):
            add_box(sx - 0.35, float(ly) - 0.18, deck_z + 9.24, sx + 0.35, float(ly) + 0.18, deck_z + 9.42, "br_lamp")

    # Sloped paved approach ramps linking down to West (9.4 m) & East (5.2 m) banks
    # Note: Three dir=-1 (west) is Blender +Y, dir=+1 (east) is Blender -Y.
    for side_y, bank_z in ((1.0, 9.4), (-1.0, 5.2)):
        rise = deck_z - bank_z
        slope_len = math.hypot(ramp_len, rise)
        pitch = math.atan2(rise, ramp_len) * (-side_y)
        cy = side_y * (half_len + ramp_len * 0.5)
        cz = (deck_z + bank_z) * 0.5
        add_box(-width * 0.5, cy - slope_len * 0.5 - 1.0, cz - 0.7, width * 0.5, cy + slope_len * 0.5 + 1.0, cz + 0.7, "br_road", rot_x=pitch, planar_z=True)
        add_box(-0.38, cy - slope_len * 0.5, cz + 0.52, 0.38, cy + slope_len * 0.5, cz + 1.78, "br_hazard", rot_x=pitch)
        for s in (-1.0, 1.0):
            add_box(s * (width * 0.5 + 0.05) - 0.23, cy - slope_len * 0.5, cz + 0.58, s * (width * 0.5 + 0.05) + 0.23, cy + slope_len * 0.5, cz + 1.72, "br_hazard", rot_x=pitch)
        # Solid concrete/earth embankment fill underneath ramp
        add_box(-(width * 0.5 + 1.5), cy - slope_len * 0.46, bank_z - 1.5, width * 0.5 + 1.5, cy + slope_len * 0.46, cz - 0.65, "br_conc")

    # Steel highway entrance gantry frames at both ends (blue signboards kept crisp as Canvas2D overlays in Three.js!)
    for gy in (-half_len + 4.0, half_len - 4.0):
        for sx in (-1.0, 1.0):
            add_cylinder(sx * (width * 0.5 + 0.8), gy, deck_z, deck_z + 9.6, 0.36, 0.32, 8, "br_galv")
        add_box(-(width * 0.5 + 1.1), gy - 0.38, deck_z + 8.8, width * 0.5 + 1.1, gy + 0.38, deck_z + 9.6, "br_galv")


# --- 2. KEENJHAR STDC RESORT & PICNIC BEACH (local +Y = North / Three -Z!) ------------------

def add_curved_cottage_pair(cx: float, cy: float, cz: float, col_mat: str):
    """Iconic paired arched parabolic barrel-vault cottage from Photo 7f208a5e.jpg!"""
    bm_w = get_bm(col_mat)
    bm_r = get_bm("kj_white")
    for dy in (-5.6, 5.6):
        yc = cy + dy
        # Sweeping barrel-vault arch shell curving down over front & back!
        segs = 10
        w_half = 4.6
        prof = []
        for s in range(segs + 1):
            t = s / segs
            ang = t * math.pi
            xx = cx - 6.8 + t * 13.6
            zz = cz + 0.2 + math.sin(ang) * 5.2
            prof.append((xx, zz))
        # Outer white vaulted roof rib trim + colored side walls
        v_lo = [bm_w.verts.new((px, yc - w_half, pz)) for px, pz in prof]
        v_hi = [bm_w.verts.new((px, yc + w_half, pz)) for px, pz in prof]
        # Floor close
        fs = [bm_w.faces.new(v_lo), bm_w.faces.new(v_hi[::-1])]
        for k in range(len(prof) - 1):
            f_roof = bm_r.faces.new([
                bm_r.verts.new((prof[k][0], yc - w_half - 0.25, prof[k][1] + 0.08)),
                bm_r.verts.new((prof[k + 1][0], yc - w_half - 0.25, prof[k + 1][1] + 0.08)),
                bm_r.verts.new((prof[k + 1][0], yc + w_half + 0.25, prof[k + 1][1] + 0.08)),
                bm_r.verts.new((prof[k][0], yc + w_half + 0.25, prof[k][1] + 0.08)),
            ])
            f_roof.smooth = True
            box_uv(bm_r, [f_roof], "kj_white")
        box_uv(bm_w, fs, col_mat)
        # Colored concrete side cheek walls + front recessed balcony glass windows facing West (-X lake!)
        add_box(cx - 5.2, yc - w_half + 0.3, cz, cx + 4.8, yc + w_half - 0.3, cz + 3.4, col_mat)
        add_box(cx - 5.45, yc - 2.6, cz + 0.9, cx - 5.15, yc + 2.6, cz + 2.75, "kj_glass")
        add_box(cx - 6.8, yc - w_half, cz, cx - 5.15, yc + w_half, cz + 0.22, "kj_deck")
        add_box(cx - 6.6, yc - w_half, cz + 0.22, cx - 6.3, yc + w_half, cz + 1.05, "kj_white")
    # Shared recessed middle entry terrace connecting pair
    add_box(cx - 5.8, cy - 1.4, cz, cx + 4.4, cy + 1.4, cz + 3.1, "kj_white")
    add_box(cx - 5.9, cy - 1.0, cz + 0.2, cx - 5.6, cy + 1.0, cz + 2.4, "kj_glass")


def build_keenjhar():
    # Sandy beach strip & wet shoreline edge (extended cleanly past lawn edge!)
    add_box(-7.0, -78.0, -0.14, 39.0, 253.0, 0.42, "kj_sand")
    add_box(-18.0, -82.0, -0.04, -2.0, 258.0, 0.12, "kj_wet_sand")

    # Raised STDC Resort manicured lawn terrace (Three z=12 -> Blender y=-12)
    add_box(9.0, -78.0, -0.18, 75.0, 54.0, 0.68, "kj_riprap")
    add_box(11.0, -75.0, 0.62, 73.0, 51.0, 0.82, "kj_lawn")
    add_box(30.4, -71.0, 0.78, 37.6, 47.0, 0.90, "kj_deck")
    add_box(11.25, -73.0, 0.68, 11.75, 49.0, 1.78, "kj_white")

    # 4 iconic paired colorful vaulted cottages (lime, blush pink, sky blue, terracotta — Photo 7f208a5e!)
    for i, mat in enumerate(("kj_cot_lime", "kj_cot_pink", "kj_cot_blue", "kj_cot_red")):
        three_z = -32.0 + i * 28.0
        add_curved_cottage_pair(50.0, -three_z, 0.82, mat)

    # Kidney/oval bright sky-blue swimming pool on lakeside concrete deck (Three z=16 -> Blender y=-16)
    add_cylinder(22.0, -16.0, 0.68, 0.96, 12.8, 12.5, 28, "kj_deck", scale_xy=(0.82, 1.32))
    add_cylinder(22.0, -16.0, 0.88, 1.12, 9.2, 9.2, 28, "kj_white", scale_xy=(0.78, 1.28))
    add_cylinder(22.0, -16.0, 0.92, 1.16, 8.6, 8.6, 28, "kj_pool", scale_xy=(0.78, 1.28))

    # 4 rustic woven reed/bamboo beach huts (jhugis) along sandy shore
    for i in range(4):
        by = 72.0 + i * 24.0
        add_box(19.2, by - 3.1, 0.35, 24.8, by + 3.1, 3.05, "kj_reed")
        add_box(18.7, by - 3.6, 3.02, 25.3, by + 3.6, 3.30, "kj_thatch")

    # 10 colorful flat shamiyana picnic canopies on wooden poles along beach
    can_mats = ("kj_can_aqua", "kj_can_cream", "kj_can_terra", "kj_can_rose", "kj_can_sky", "kj_can_sand", "kj_can_cream", "kj_can_rose", "kj_can_aqua", "kj_can_cream")
    for i, cmat in enumerate(can_mats):
        cx = 7.0 + (i % 2) * 3.5
        cy = 62.0 + i * 14.5
        add_box(cx - 4.1, cy - 3.2, 2.75, cx + 4.1, cy + 3.2, 2.90, cmat)
        for px in (cx - 3.8, cx + 3.8):
            for py in (cy - 2.9, cy + 2.9):
                add_cylinder(px, py, 0.30, 2.80, 0.08, 0.07, 6, "kj_pole")

    # Keenjhar Bund boulder-armored embankment curving north (Three z=-225..-505 -> Blender y=225..505)
    add_box(6.0, 225.0, -1.2, 30.0, 505.0, 2.0, "kj_riprap", rot_z=-0.06)


# --- 3. NOORI JAM TAMACHI MAZHAAR (OPEN-AIR 4-TIER CIRCULAR SHRINE — NO DOME!) ---------------

def build_noori():
    # Tier 1: Rough weathered tan stone waterline plinth
    add_cylinder(0.0, 0.0, -0.35, 1.05, 11.1, 10.6, 40, "nr_stone", smooth=True)
    # Tier 2: Weathered mottled beige concrete middle-lower drum
    add_cylinder(0.0, 0.0, 1.0, 2.45, 10.05, 9.9, 40, "nr_stone", smooth=True)
    # Tier 3: Iconic mottled peeling seafoam-turquoise drum (Photo c396c735!)
    add_cylinder(0.0, 0.0, 2.35, 3.78, 9.35, 9.2, 40, "nr_seafoam", smooth=True)
    # Tier 4: OPEN-AIR white/seafoam outer wall + vibrant ROSE-PINK inner wall (gap at east stairs!)
    add_hollow_ring(0.0, 0.0, 3.75, 5.48, 7.95, 8.60, 40, "nr_white", "nr_pink_in", "nr_white", gap_angle=-0.42, gap_half=0.14)
    # Open pink/cream paved circular inner floor
    add_cylinder(0.0, 0.0, 3.72, 4.00, 7.98, 7.98, 40, "nr_pink_floor")

    # 3 cloth-draped graves (green/gold, crimson/gold & green/saffron Sindhi chadars)
    for gx, gy, yaw, cmat in ((-1.5, 1.8, -0.25, "nr_chadar_grn"), (1.8, 0.4, -0.18, "nr_chadar_red"), (0.4, -2.2, -0.30, "nr_chadar_saf")):
        add_box(gx - 0.75, gy - 1.4, 4.0, gx + 0.75, gy + 1.4, 4.55, "nr_white", rot_z=yaw)
        add_box(gx - 0.79, gy - 1.44, 4.12, gx + 0.79, gy + 1.44, 4.72, cmat, rot_z=yaw)

    # Carved curving stone stairway wrapping down the east side directly into the lake!
    for s in range(10):
        tx = 8.6 + (9 - s) * 0.22
        ty = -(3.0 + (s - 5) * 0.58)
        tz = 0.2 + s * 0.46
        add_box(tx - 1.2, ty - 0.5, tz - 0.25, tx + 1.2, ty + 0.5, tz + 0.25, "nr_stone", rot_z=0.35)


# --- 4. SINDH UNIVERSITY CAMPUS & DEGREE COLLEGE THATTA (local +Y = Three -Z facing N-5!) ---

def build_uni_college():
    # Shared dusty/paved ground pad
    add_box(-78.0, -53.0, -0.05, 78.0, 69.0, 0.13, "uc_dirt")
    # Front N-5 perimeter wall (with open gates for University SW & College NE!)
    for x0, x1 in ((-76.0, -32.0), (-16.0, 8.0), (28.0, 76.0)):
        add_box(x0, 67.18, 0.0, x1, 67.82, 2.6, "uc_wall")
    # Back, side & internal dividing walls
    add_box(-78.0, -52.82, 0.0, 78.0, -52.18, 2.6, "uc_wall")
    add_box(-78.32, -52.5, 0.0, -77.68, 67.5, 2.6, "uc_wall")
    add_box(77.68, -52.5, 0.0, 78.32, 67.5, 2.6, "uc_wall")
    add_box(-2.28, 5.0, 0.0, -1.72, 67.0, 2.2, "uc_wall")

    # Connected twin long academic wings + central cross-connector + recessed dark wooden windows!
    add_box(-64.0, -14.75, 0.0, 68.0, -1.25, 6.8, "uc_acad")
    add_box(-64.5, -15.2, 6.72, 68.5, -0.8, 7.28, "uc_roof")
    add_box(-68.0, -40.4, 0.0, 68.0, -27.6, 6.8, "uc_acad")
    add_box(-68.5, -40.8, 6.72, 68.5, -27.2, 7.28, "uc_roof")
    add_box(-8.25, -34.0, 0.0, 4.25, -8.0, 7.2, "uc_acad")
    for wx in np.arange(-58.0, 63.0, 8.5):
        add_box(float(wx) - 1.6, -1.3, 2.2, float(wx) + 1.6, -1.08, 4.6, "uc_wood")
        add_box(float(wx) - 1.6, -27.7, 2.2, float(wx) + 1.6, -27.48, 4.6, "uc_wood")
    # Lush green inner courtyard lawns
    add_box(-51.0, -26.5, 0.04, -17.0, -15.5, 0.24, "uc_lawn")
    add_box(13.0, -26.5, 0.04, 51.0, -15.5, 0.24, "uc_lawn")

    # --- PART A: UNIVERSITY OF SINDH THATTA ICONIC GATE (Photo a5e4662a!) ---
    add_box(-25.9, 32.0, 0.03, -18.1, 68.0, 0.21, "uc_path")
    gx, gy = -22.0, 48.0
    # Warm terracotta dressed sandstone body (left & right wings)
    add_box(gx - 9.75, gy - 4.3, 0.12, gx + 9.75, gy + 4.3, 5.45, "uc_stone")
    # Continuous purple-blue floral kashi tile central bay + horizontal top & middle frieze bands!
    add_box(gx - 3.85, gy + 4.18, 0.12, gx + 3.85, gy + 4.54, 5.48, "uc_kashi")
    add_box(gx - 9.85, gy + 4.20, 4.78, gx + 9.85, gy + 4.52, 5.48, "uc_kashi")
    add_box(gx - 9.85, gy + 4.20, 2.72, gx - 3.85, gy + 4.52, 3.22, "uc_kashi")
    add_box(gx + 3.85, gy + 4.20, 2.72, gx + 9.85, gy + 4.52, 3.22, "uc_kashi")
    # Deep emerald-green lower plaster flank panels + brown wooden paneled windows!
    for sx in (-6.8, 6.8):
        add_box(gx + sx - 2.6, gy + 4.22, 0.12, gx + sx + 2.6, gy + 4.46, 2.72, "uc_green")
        add_box(gx + sx + (1.7 if sx > 0 else -1.7) - 0.95, gy + 4.25, 0.85, gx + sx + (1.7 if sx > 0 else -1.7) + 0.95, gy + 4.50, 2.65, "uc_wood")
    # Sunlit doorway void + open double wrought-iron grille gate bars!
    add_box(gx - 1.85, gy + 4.10, 0.12, gx + 1.85, gy + 4.60, 3.45, "uc_dark")
    for bx in np.arange(gx - 1.72, gx - 0.92, 0.18):
        add_box(float(bx) - 0.025, gy + 4.55, 0.2, float(bx) + 0.025, gy + 4.61, 3.35, "uc_iron")
    for bx in np.arange(gx + 0.92, gx + 1.74, 0.18):
        add_box(float(bx) - 0.025, gy + 4.55, 0.2, float(bx) + 0.025, gy + 4.61, 3.35, "uc_iron")
    # Stepped concrete entry ramp cheeks, black-white painted curb strip & potted palms!
    for sx in (-2.55, 2.55):
        add_box(gx + sx - 0.35, gy + 4.4, 0.12, gx + sx + 0.35, gy + 6.9, 0.65, "uc_path")
    for i in range(-3, 4):
        add_box(gx + i * 1.15 - 0.54, gy + 6.75, 0.0, gx + i * 1.15 + 0.54, gy + 7.2, 0.32, "uc_curb_blk" if i % 2 == 0 else "uc_wall")
    # Stainless steel water cooler on viewer-left side looking in from N-5 (exact Photo a5e4662a!)
    add_box(gx + 4.45, gy + 4.55, 0.12, gx + 5.45, gy + 5.25, 1.62, "uc_steel")
    for px in (-2.95, 2.95):
        add_cylinder(gx + px, gy + 4.95, 0.12, 0.72, 0.24, 0.34, 10, "uc_pot")
        add_cylinder(gx + px, gy + 4.95, 0.72, 1.55, 0.22, 0.58, 8, "uc_palm_frond")
    # Flat concrete roof slab + portable white container cabin perched on viewer-left roof edge!
    add_box(gx - 9.85, gy - 4.4, 5.45, gx + 9.85, gy + 4.55, 5.75, "uc_roof")
    add_box(gx + 5.2, gy + 1.2, 5.75, gx + 9.1, gy + 4.0, 7.95, "uc_cabin")
    add_box(gx + 6.6, gy + 3.96, 6.4, gx + 7.8, gy + 4.10, 7.4, "uc_dark")

    # Front University white-curbed green hedge lawn + lattice electricity pole
    add_box(-62.0, 53.1, 0.0, -34.0, 54.9, 1.35, "uc_lawn")
    add_cylinder(-44.0, 58.0, 0.0, 13.5, 0.32, 0.18, 4, "uc_steel")

    # --- PART B: GOVERNMENT BOYS DEGREE COLLEGE THATTO (NE wing!) ---
    add_box(9.75, 2.0, 0.03, 18.25, 68.0, 0.21, "uc_path")
    for px in (9.5, 18.5):
        add_box(px - 0.8, 66.7, 0.0, px + 0.8, 68.3, 3.6, "uc_stone")
    # Square monument pad + rear NE annex block + Karachi bus stop shelter
    add_box(36.25, 32.25, 0.04, 47.75, 43.75, 0.36, "uc_wall")
    add_box(38.4, 34.4, 0.34, 45.6, 41.6, 0.44, "uc_monument")
    add_box(55.0, 7.0, 0.0, 69.0, 29.0, 6.2, "uc_acad")
    add_box(32.75, 69.6, 0.0, 43.25, 73.4, 3.2, "uc_path")


def build_materials(imgs: dict[str, bpy.types.Image]):
    for name, (colour_hex, tex_key, rough, metal, _) in SURFACES.items():
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        rgb = hex_rgb(colour_hex)
        lin = np.where(rgb < 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
        bsdf.inputs["Base Color"].default_value = (float(lin[0]), float(lin[1]), float(lin[2]), 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if tex_key:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = imgs[tex_key]
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])


def finalize(name: str) -> bpy.types.Object:
    merged = bmesh.new()
    merged_uv = merged.loops.layers.uv.new("UVMap")
    slots = []
    for mat_name, bm in drawn.items():
        if len(bm.faces) == 0:
            bm.free()
            continue
        slots.append(mat_name)
        idx = len(slots) - 1
        src_uv = bm.loops.layers.uv.verify()
        bm.verts.index_update()
        vmap = {v.index: merged.verts.new(v.co) for v in bm.verts}
        merged.verts.ensure_lookup_table()
        for f in bm.faces:
            try:
                nf = merged.faces.new([vmap[v.index] for v in f.verts])
                nf.material_index = idx
                nf.smooth = f.smooth
                for l_s, l_d in zip(f.loops, nf.loops):
                    l_d[merged_uv].uv = l_s[src_uv].uv
            except ValueError:
                pass
        bm.free()
    drawn.clear()
    mesh = bpy.data.meshes.new(name)
    merged.to_mesh(mesh)
    merged.free()
    for m in slots:
        mesh.materials.append(bpy.data.materials[m])
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    tris = sum(max(1, len(p.vertices) - 2) for p in mesh.polygons)
    print(f"  {name:16s}: {tris:6d} triangles, {len(slots):2d} materials")
    return ob


def render_previews(objs: dict[str, bpy.types.Object], out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    world = bpy.data.worlds.new("preview_world")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.58, 0.74, 0.92, 1.0)
    bg.inputs["Strength"].default_value = 0.88
    sun_data = bpy.data.lights.new("sun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.94, 0.84)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(10), math.radians(135))
    scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 28
    cam_data.clip_end = 4000
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    shots = [
        ("doolah_bridge.png", "doolah-bridge", (115.0, -210.0, 38.0), (0.0, -40.0, 12.0)),
        ("keenjhar_resort.png", "keenjhar-resort", (-58.0, -92.0, 38.0), (36.0, 8.0, 3.0)),
        ("noori_mazhaar.png", "noori-mazhaar", (24.0, -24.0, 11.5), (0.0, 0.0, 2.8)),
        ("uni_college.png", "uni-college", (-18.0, 86.0, 18.0), (-12.0, 28.0, 3.5)),
    ]
    for fname, key, loc, target in shots:
        for k, ob in objs.items():
            ob.hide_render = (k != key)
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out_dir / fname)
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {fname}")
    for ob in objs.values():
        ob.hide_render = False


def main():
    render_dir = None
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1:]
        if len(args) >= 2 and args[0] == "--render-previews":
            render_dir = Path(args[1])

    if bpy.app.background:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    else:
        bpy.ops.wm.read_homefile(use_empty=True, load_ui=False)

    imgs = paint_textures()
    build_materials(imgs)
    (ROOT / "public/models").mkdir(parents=True, exist_ok=True)
    (ROOT / "art/blender").mkdir(parents=True, exist_ok=True)

    objs = {}
    for name, fn in (
        ("doolah-bridge", build_bridge),
        ("keenjhar-resort", build_keenjhar),
        ("noori-mazhaar", build_noori),
        ("uni-college", build_uni_college),
    ):
        fn()
        ob = finalize(name)
        objs[name] = ob
        if bpy.app.background:
            bpy.ops.object.select_all(action="DESELECT")
            ob.select_set(True)
            out_glb = ROOT / "public/models" / f"{name}.glb"
            bpy.ops.export_scene.gltf(
                filepath=str(out_glb), export_format="GLB", use_selection=True,
                export_yup=True, export_animations=False, export_image_format="JPEG", export_image_quality=85,
            )
            print(f"    -> exported {out_glb.name} ({out_glb.stat().st_size // 1024} KB)")

    if render_dir is not None:
        render_previews(objs, render_dir)

    paths = bpy.context.preferences.filepaths
    backups, paths.save_version = paths.save_version, 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/blender/bridge-lakes-uni.blend"), compress=True)
    paths.save_version = backups
    print("Saved art/blender/bridge-lakes-uni.blend")


if __name__ == "__main__":
    main()
