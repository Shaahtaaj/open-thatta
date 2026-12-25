"""Model the Shah Jahan Mosque (Thatta, Sindh) in Blender.

Matches the real ground, interior, entry-gate, and aerial drone reference photos:
  - Thin pale pinkish-red Sindhi brickwork with crisp horizontal white mortar courses
  - True open 4-centered Mughal pointed arches on the East facade, East entry gate,
    North/South 7-bay cloisters, mini-courtyards, and West prayer hall
  - East Entrance wing with projecting kashi-framed pishtaq, recessed triple wood doors,
    two flanking sunken open-air mini-courtyards (with green sun-shades), and TWO tandem
    large mottled ivory bulbous domes on octagonal-to-round whitewashed drums + brass finials
  - North & South cloisters with kashi spandrels, recessed striped brick/blue vaults,
    and mid-wing raised whitewashed domes + finials
  - Towering West pishtaq framed in golden-ochre geometric border & cobalt/turquoise kashi
    mosaic, deep recessed iwan vault lined with striped brick/blue tilework & geometric
    vault ceiling, flanked by arched prayer-hall bays and crowned by the largest dome
  - Dense 93-dome rhythm ivory saucer domes on subtle molded base rings
  - Chaharbagh east garden with 4 recessed T-shaped sky-blue tiled pools, navy diamond
    medallions, brass fountain riser pipes, pink brick paths, sandstone forecourt & cream plaza
  - Authentic triple-arched Mughal East Entry Gate with kashi frieze panels, turquoise coping,
    and ornate 3D wrought-iron spear gates with top scrollwork (central leaves swung open)

Coordinate convention:
  Matches Three.js local coordinates after export_yup=True:
    Blender (+X, -Z, +Y)  ->  Three.js (+X, +Y, +Z)
  So +X is East (entry gate & garden), -X is West (prayer hall pishtaq),
  -Y is South, +Y is North, +Z is Up (ground z = 0).

Outputs:
  - art/blender/shah-jahan-mosque.blend
  - public/models/shah-jahan-mosque.glb
  - (optional) preview renders if --render-previews <dir> is passed
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parent.parent

# --- Palette & Material Definitions ---------------------------------------------------------
# (base_hex, texture_key, roughness, metallic, uv_scale_m)
SURFACES = {
    "sindhi_brick":    ("#b87c6e", "sindhi_brick",    0.88, 0.00, 3.2),
    "gate_brick":      ("#b67a63", "gate_brick",      0.86, 0.00, 3.0),
    "kashi_tile":      ("#ffffff", "kashi_tile",      0.26, 0.08, 2.2),
    "kashi_frieze":    ("#ffffff", "kashi_frieze",    0.26, 0.08, 2.4),
    "west_gold_frame": ("#ffffff", "west_gold_frame", 0.32, 0.06, 2.0),
    "interior_stripe": ("#ffffff", "interior_stripe", 0.44, 0.04, 2.6),
    "vault_ceiling":   ("#ffffff", "vault_ceiling",   0.52, 0.02, 2.8),
    "dado_tile":       ("#ffffff", "dado_tile",       0.24, 0.08, 2.0),
    "court_brick":     ("#ffffff", "court_brick",     0.90, 0.00, 5.2),
    "pink_path":       ("#c9978c", "pink_path",       0.90, 0.00, 4.0),
    "cream_plaza":     ("#e6dfd0", "cream_plaza",     0.86, 0.00, 4.0),
    "dome_plaster":    ("#ffffff", "dome_plaster",    0.66, 0.00, 5.0),
    "roof_plaster":    ("#ded4c5", "roof_plaster",    0.88, 0.00, 6.0),
    "white_trim":      ("#ece5d8", None,              0.58, 0.00, 1.0),
    "teal_trim":       ("#1d8ca6", None,              0.30, 0.08, 1.0),
    "pool_tile":       ("#ffffff", "pool_tile",       0.20, 0.06, 2.0),
    "pool_coping":     ("#a86250", "gate_brick",      0.84, 0.00, 2.2),
    "navy_tile":       ("#232d52", None,              0.24, 0.08, 1.0),
    "brass":           ("#cfa858", None,              0.28, 0.85, 1.0),
    "dark_iron":       ("#475159", None,              0.42, 0.78, 1.0),
    "wood_door":       ("#56321e", "wood_door",       0.78, 0.00, 2.0),
    "dark_vault":      ("#1d1614", None,              0.98, 0.00, 1.0),
    "lawn":            ("#537935", "lawn",            0.96, 0.00, 6.0),
    "hedge":           ("#3b6127", None,              0.92, 0.00, 1.0),
    "sun_shade":       ("#1d6d53", None,              0.88, 0.00, 1.0),
    "window_jali":     ("#187f8e", "window_jali",     0.40, 0.12, 1.4),
    "window_glass":    ("#16232a", None,              0.18, 0.25, 1.0),
    "fountain_pipe":   ("#6b5c43", None,              0.38, 0.75, 1.0),
    "lamp_glow":       ("#fff2cf", None,              0.25, 0.00, 1.0),
}

# Separate water surfaces stay outside main opaque join so Three.js can swap GLSL Fresnel water
drawn = {}       # mat_name -> list of bmesh objects or specs (we build directly per material BMesh!)
solid_objs = []


# --- Procedural Texture Painting (NumPy) ----------------------------------------------------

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


def make_image(name: str, rgb: np.ndarray, fmt: str = "JPEG") -> bpy.types.Image:
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.dstack([np.clip(rgb, 0.0, 1.0), np.ones((h, w), dtype=np.float32)])
    img.pixels.foreach_set(rgba.ravel().astype(np.float32))
    img.file_format = fmt
    img.pack()
    return img


def paint_textures() -> dict[str, bpy.types.Image]:
    rng = np.random.default_rng(1647)  # Year Shah Jahan Mosque was completed
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    imgs = {}

    def stain(scale_px: int, strength: float) -> np.ndarray:
        noise = rng.random((n, n)).astype(np.float32)
        return 1.0 + (blur_2d(noise, scale_px) - 0.5) * strength

    def sindhi_masonry(base_hex: str, mortar_hex: str, courses: int, cols: int, mortar_y: float, tone_var: float) -> np.ndarray:
        row = np.floor(yy * courses).astype(np.int32)
        off = (row % 2) * 0.5
        col = np.floor((xx * cols + off) % cols).astype(np.int32)
        ry = (yy * courses) % 1.0
        rx = (xx * cols + off) % 1.0
        mortar = (ry < mortar_y) | (rx < 0.025)
        brick_tone = (rng.random((courses, cols)).astype(np.float32) - 0.5) * tone_var
        base = hex_rgb(base_hex)[None, None, :] * (1.0 + brick_tone[row % courses, col % cols][..., None])
        # Subtle fine speckle + macro weathering
        speck = (rng.random((n, n, 1)).astype(np.float32) - 0.5) * 0.07
        m = hex_rgb(mortar_hex)[None, None, :] * (0.94 + 0.12 * rng.random((n, n, 1)).astype(np.float32))
        out = np.where(mortar[..., None], m, base + speck)
        return np.clip(out * stain(14, 0.22)[..., None], 0.0, 1.0)

    # 1. Thin pale dusty pinkish-red Sindhi brickwork with crisp white mortar (main mosque facade!)
    imgs["sindhi_brick"] = make_image("sindhi_brick", sindhi_masonry("#9e5d50", "#d4cabd", 48, 12, 0.28, 0.18))
    # 2. Slightly warmer terracotta brick for East Entry Gate
    imgs["gate_brick"] = make_image("gate_brick", sindhi_masonry("#9d5c43", "#ccbeac", 42, 10, 0.24, 0.22))

    # 3. Deep turquoise/cobalt floral geometric kashi tilework (Photos 1, 2, 3, gate!)
    k = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#0b4674")
    tiles = 8
    tx = (xx * tiles) % 1.0 - 0.5
    ty = (yy * tiles) % 1.0 - 0.5
    manh = np.abs(tx) + np.abs(ty)
    rad = np.sqrt(tx * tx + ty * ty)
    ang = np.arctan2(ty, tx)
    petal = 0.24 + 0.08 * np.cos(ang * 8.0)
    k = np.where((manh < 0.44)[..., None], hex_rgb("#1378a3"), k)
    k = np.where((np.abs(manh - 0.44) < 0.025)[..., None], hex_rgb("#e8e0ce"), k)
    k = np.where((rad < petal)[..., None], hex_rgb("#e9e2d2"), k)
    k = np.where((rad < petal * 0.78)[..., None], hex_rgb("#0e5585"), k)
    k = np.where((rad < 0.11)[..., None], hex_rgb("#082c50"), k)
    k = np.where((rad < 0.055)[..., None], hex_rgb("#ede6d8"), k)
    # Corner rosettes
    cr = np.minimum(np.abs(tx), 0.5 - np.abs(tx)) + np.minimum(np.abs(ty), 0.5 - np.abs(ty))
    edge_d = np.sqrt((0.5 - np.abs(tx)) ** 2 + (0.5 - np.abs(ty)) ** 2)
    k = np.where((edge_d < 0.15)[..., None], hex_rgb("#e8e0cf"), k)
    k = np.where((edge_d < 0.10)[..., None], hex_rgb("#2a9ec4"), k)
    # Thin tile grid grout
    grout = (np.abs((xx * 16) % 1.0 - 0.5) > 0.475) | (np.abs((yy * 16) % 1.0 - 0.5) > 0.475)
    k = np.where(grout[..., None], k * 0.80, k)
    imgs["kashi_tile"] = make_image("kashi_tile", k * stain(12, 0.14)[..., None])

    # 4. Repeating circular rosette kashi frieze (entry gate top panel!)
    kf = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#186493")
    fx = (xx * 8) % 1.0 - 0.5
    fy = (yy * 4) % 1.0 - 0.5
    fr = np.sqrt(fx * fx + fy * fy)
    fa = np.arctan2(fy, fx)
    fp = 0.28 + 0.07 * np.cos(fa * 12.0)
    kf = np.where((fr < 0.42)[..., None], hex_rgb("#efe9da"), kf)
    kf = np.where((fr < 0.36)[..., None], hex_rgb("#2996ba"), kf)
    kf = np.where((fr < fp * 0.85)[..., None], hex_rgb("#f2ece0"), kf)
    kf = np.where((fr < 0.16)[..., None], hex_rgb("#0f3f6c"), kf)
    kf = np.where((fr < 0.07)[..., None], hex_rgb("#f2ece0"), kf)
    # Top/bottom cream border lines
    border = (yy < 0.06) | (yy > 0.94) | (xx < 0.025) | (xx > 0.975)
    kf = np.where(border[..., None], hex_rgb("#ece3d1"), kf)
    imgs["kashi_frieze"] = make_image("kashi_frieze", kf * stain(14, 0.12)[..., None])

    # 5. Golden-ochre + cobalt border frame for West pishtaq (Photos 3 & 4!) — tiles cleanly on narrow piers & top lintel!
    wf = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#d1923a")
    # Crisp cobalt-blue inner band framed by ivory pinstripes
    bx = (xx * 8) % 1.0 - 0.5
    by = (yy * 8) % 1.0 - 0.5
    b_diamond = (np.abs(bx) + np.abs(by)) < 0.30
    b_core = (np.abs(bx) + np.abs(by)) < 0.14
    wf = np.where((np.abs(bx) + np.abs(by) < 0.36)[..., None], hex_rgb("#f0e6d2"), wf)
    wf = np.where(b_diamond[..., None], hex_rgb("#114b76"), wf)
    wf = np.where(b_core[..., None], hex_rgb("#e0a64c"), wf)
    # Thin ivory border stripes along tile edges
    b_edge = (np.abs(bx) > 0.45) | (np.abs(by) > 0.45)
    wf = np.where(b_edge[..., None], hex_rgb("#e6b15c"), wf)
    imgs["west_gold_frame"] = make_image("west_gold_frame", wf * stain(14, 0.14)[..., None])

    # 6. Interior red-brick & blue-tile striped arches/walls (Photo 1!)
    st = np.zeros((n, n, 3), dtype=np.float32)
    row_s = np.floor(yy * 24).astype(np.int32)
    ry_s = (yy * 24) % 1.0
    brick_band = (row_s % 2 == 0)
    st = np.where(brick_band[..., None], hex_rgb("#a8432d"), hex_rgb("#18789f"))
    st = np.where((ry_s < 0.16)[..., None], hex_rgb("#ece3d4"), st)
    imgs["interior_stripe"] = make_image("interior_stripe", st * stain(10, 0.18)[..., None])

    # 7. Geometric red/ivory/blue vaulted prayer hall ceiling (Photo 1!)
    vc = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#9e3e29")
    vx = (xx * 10) % 1.0 - 0.5
    vy = (yy * 10) % 1.0 - 0.5
    vr = np.sqrt(vx * vx + vy * vy)
    va = np.arctan2(vy, vx)
    star = 0.28 + 0.12 * np.cos(va * 8.0)
    vc = np.where((vr < star + 0.06)[..., None], hex_rgb("#efe6d5"), vc)
    vc = np.where((vr < star)[..., None], hex_rgb("#166494"), vc)
    vc = np.where((vr < 0.15)[..., None], hex_rgb("#f2ead8"), vc)
    vc = np.where((vr < 0.09)[..., None], hex_rgb("#b0472e"), vc)
    imgs["vault_ceiling"] = make_image("vault_ceiling", vc * stain(10, 0.16)[..., None])

    # 8. Turquoise hexagonal interior dado wainscoting (Photo 1!)
    dt = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#198ab5")
    dx = (xx * 6) % 1.0 - 0.5
    dy = (yy * 6) % 1.0 - 0.5
    dr = np.sqrt(dx * dx + dy * dy)
    da = np.arctan2(dy, dx)
    dp = 0.28 + 0.08 * np.cos(da * 6.0)
    dt = np.where((np.abs(dx) > 0.44)[..., None] | (np.abs(dy) > 0.44)[..., None], hex_rgb("#efe8d8"), dt)
    dt = np.where((dr < dp + 0.04)[..., None], hex_rgb("#e8e0cf"), dt)
    dt = np.where((dr < dp)[..., None], hex_rgb("#0f4f80"), dt)
    dt = np.where((dr < 0.12)[..., None], hex_rgb("#35a9cf"), dt)
    imgs["dado_tile"] = make_image("dado_tile", dt * stain(12, 0.14)[..., None])

    # 9. Warm buff-terracotta courtyard brick paving (Photos 3 & 4!)
    cb = np.zeros((n, n, 3), dtype=np.float32)
    cy = np.floor(yy * 16).astype(np.int32)
    cx = np.floor(xx * 16).astype(np.int32)
    chk = (cx + cy) % 2 == 0
    cb = np.where(chk[..., None], hex_rgb("#bc8456"), hex_rgb("#af7649"))
    joint = ((xx * 16) % 1.0 < 0.04) | ((yy * 16) % 1.0 < 0.04)
    cb = np.where(joint[..., None], hex_rgb("#805331"), cb)
    imgs["court_brick"] = make_image("court_brick", cb * stain(16, 0.22)[..., None])

    # 10. Pinkish-terracotta brick walkway
    imgs["pink_path"] = make_image("pink_path", sindhi_masonry("#b57d72", "#cbb1a8", 28, 14, 0.10, 0.14))

    # 11. Cream square plaza stone slabs
    cp = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dad0bc")
    cp_j = ((xx * 8) % 1.0 < 0.025) | ((yy * 8) % 1.0 < 0.025)
    cp = np.where(cp_j[..., None], hex_rgb("#b0a490"), cp)
    imgs["cream_plaza"] = make_image("cream_plaza", cp * stain(18, 0.16)[..., None])

    # 12. Weathered mottled ivory dome plaster (Photos 2, 3, 4!)
    dp_arr = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dcd2c4")
    mottle = blur_2d(rng.random((n, n)).astype(np.float32), 18)
    dark_spots = np.clip((mottle - 0.52) * 2.6, 0.0, 0.55)
    dp_arr = dp_arr * (1.0 - dark_spots[..., None] * 0.62)
    imgs["dome_plaster"] = make_image("dome_plaster", dp_arr * (0.90 + 0.16 * stain(7, 0.45)[..., None]))

    # 13. Roof plaster
    imgs["roof_plaster"] = make_image("roof_plaster", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dcd2c3")) * stain(18, 0.18)[..., None])

    # 14. Bright sky-blue tiled fountain pool basin (Photo 2!)
    pt = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#2fa1dc")
    pt_j = ((xx * 16) % 1.0 < 0.04) | ((yy * 32) % 1.0 < 0.06)
    pt = np.where(pt_j[..., None], hex_rgb("#48b6e8"), pt)
    imgs["pool_tile"] = make_image("pool_tile", pt * stain(14, 0.16)[..., None])

    # 15. Carved wood door
    wd = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#5a341e")
    panel = (np.abs((xx * 2) % 1.0 - 0.5) < 0.34) & (np.abs((yy * 3) % 1.0 - 0.5) < 0.36)
    p_rim = (np.abs((xx * 2) % 1.0 - 0.5) < 0.39) & (np.abs((yy * 3) % 1.0 - 0.5) < 0.40) & ~panel
    wd = np.where(p_rim[..., None], hex_rgb("#392011"), wd)
    wd = np.where(panel[..., None], hex_rgb("#6d4126"), wd)
    imgs["wood_door"] = make_image("wood_door", wd * stain(10, 0.16)[..., None])

    # 16. Lush lawn grass
    lw = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#4f7531")
    imgs["lawn"] = make_image("lawn", lw * stain(12, 0.32)[..., None])

    # 17. Turquoise geometric jali window grille (Photo 3!)
    wj = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#113c45")
    gx = (xx * 8) % 1.0 - 0.5
    gy = (yy * 8) % 1.0 - 0.5
    lat = (np.abs(np.abs(gx) + np.abs(gy) - 0.35) < 0.09) | (np.abs(gx) > 0.44) | (np.abs(gy) > 0.44)
    wj = np.where(lat[..., None], hex_rgb("#1f95a6"), wj)
    imgs["window_jali"] = make_image("window_jali", wj)

    return imgs


# --- BMesh Helpers (fast batched per-material meshes) ---------------------------------------

def get_bm(mat: str) -> bmesh.types.BMesh:
    if mat not in drawn:
        bm = bmesh.new()
        bm.loops.layers.uv.new("UVMap")
        drawn[mat] = bm
    return drawn[mat]


def box_uv(bm: bmesh.types.BMesh, faces, mat: str):
    uv_layer = bm.loops.layers.uv.verify()
    scale = SURFACES[mat][4]
    for f in faces:
        f.normal_update()
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x / scale, co.y / scale
            elif ax >= ay:
                u, v = co.y / scale, co.z / scale
            else:
                u, v = co.x / scale, co.z / scale
            loop[uv_layer].uv = (u, v)


def add_box(x0, y0, z0, x1, y1, z1, mat: str, planar_front: bool = False):
    bm = get_bm(mat)
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    if sx <= 0 or sy <= 0 or sz <= 0:
        return
    cx, cy, cz = (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5
    xf = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    if planar_front:
        # Map 0..1 cleanly across the dominant face (used for framed panels like west_gold_frame!)
        uv_layer = bm.loops.layers.uv.verify()
        for f in faces:
            f.normal_update()
            for loop in f.loops:
                co = loop.vert.co
                n = f.normal
                if abs(n.x) >= abs(n.y) and abs(n.x) >= abs(n.z):
                    loop[uv_layer].uv = ((co.y - y0) / max(sy, 1e-4), (co.z - z0) / max(sz, 1e-4))
                elif abs(n.y) >= abs(n.z):
                    loop[uv_layer].uv = ((co.x - x0) / max(sx, 1e-4), (co.z - z0) / max(sz, 1e-4))
                else:
                    loop[uv_layer].uv = ((co.x - x0) / max(sx, 1e-4), (co.y - y0) / max(sy, 1e-4))
    else:
        box_uv(bm, faces, mat)


def pointed_arch_pts(w: float, h: float, spring_frac: float = 0.58, segs: int = 10) -> list[tuple[float, float]]:
    """Returns 2D arch opening profile (u, z) going counter-clockwise starting from bottom-left."""
    hw = w * 0.5
    sz = h * spring_frac
    pts = [(-hw, 0.0), (-hw, sz)]
    for i in range(1, segs + 1):
        t = i / segs
        # Quadratic Bezier four-centered Persian/Mughal curve up to apex (0, h)
        u = (1 - t) ** 2 * (-hw) + 2 * (1 - t) * t * (-hw * 0.72) + t ** 2 * 0.0
        z = (1 - t) ** 2 * sz + 2 * (1 - t) * t * (h * 0.90) + t ** 2 * h
        pts.append((u, z))
    for i in range(1, segs + 1):
        t = i / segs
        u = (1 - t) ** 2 * 0.0 + 2 * (1 - t) * t * (hw * 0.72) + t ** 2 * hw
        z = (1 - t) ** 2 * h + 2 * (1 - t) * t * (h * 0.90) + t ** 2 * sz
        pts.append((u, z))
    pts.append((hw, 0.0))
    return pts


def add_arched_wall(
    center_xy: tuple[float, float],
    axis: str,
    width: float,
    z0: float,
    height: float,
    thickness: float,
    arch_w: float,
    arch_h: float,
    mat: str,
    spandrel_mat: str | None = None,
    spandrel_inset: float = 0.08,
    spring_frac: float = 0.58,
    segs: int = 10,
):
    """Builds a true extruded wall block with a genuine 4-centered Mughal pointed arch opening.
    axis='X' means wall lies in Y-Z plane (facing East/West along X).
    axis='Y' means wall lies in X-Z plane (facing North/South along Y).
    """
    cx, cy = center_xy
    hw = width * 0.5
    ht = thickness * 0.5
    bm = get_bm(mat)

    def to_world(u: float, depth: float, z: float) -> Vector:
        if axis == "X":
            return Vector((cx + depth, cy + u, z))
        return Vector((cx + u, cy + depth, z))

    outer = [(-hw, 0.0), (hw, 0.0), (hw, height), (-hw, height)]
    arch = pointed_arch_pts(arch_w, arch_h, spring_frac=spring_frac, segs=segs)

    # Tessellate wall face with hole (outer CCW, hole CW or passed separately to tessellate_polygon)
    # Build two side piers + upper spandrel strips cleanly via tessellate_polygon
    outer_v = [Vector((u, z, 0.0)) for u, z in outer]
    hole_v = [Vector((u, z, 0.0)) for u, z in reversed(arch)]
    # Add tiny bottom bridge avoided by splitting at arch opening: simply build clean ring polygon!
    ring_2d = [(-hw, 0.0)] + arch + [(hw, 0.0), (hw, height), (-hw, height)]
    # ring_2d goes: BL -> bottom-left of arch -> up arch -> apex -> down arch -> BR of arch -> BR -> TR -> TL
    tris = tessellate_polygon([[Vector((u, z, 0.0)) for u, z in ring_2d]])

    new_faces = []
    # Front and back faces
    for side in (-1.0, 1.0):
        d = side * ht
        verts = [bm.verts.new(to_world(u, d, z0 + z)) for u, z in ring_2d]
        for tri in tris:
            i0, i1, i2 = tri
            vs = (verts[i0], verts[i1], verts[i2]) if side > 0 else (verts[i2], verts[i1], verts[i0])
            try:
                new_faces.append(bm.faces.new(vs))
            except ValueError:
                pass

    # Side reveals & outer perimeter edges (including curved arch soffit!)
    n_pts = len(ring_2d)
    f_back = [bm.verts.new(to_world(u, -ht, z0 + z)) for u, z in ring_2d]
    f_front = [bm.verts.new(to_world(u, ht, z0 + z)) for u, z in ring_2d]
    for i in range(n_pts):
        j = (i + 1) % n_pts
        # Skip the bottom open arch threshold edge between arch end and next pier corner? Actually keep clean side jambs!
        if i == 1 or i == len(arch):
            pass
        try:
            new_faces.append(bm.faces.new((f_back[i], f_back[j], f_front[j], f_front[i])))
        except ValueError:
            pass

    bmesh.ops.remove_doubles(bm, verts=list({v for f in new_faces for v in f.verts}), dist=1e-4)
    new_faces = [f for f in new_faces if f.is_valid]
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)
    box_uv(bm, new_faces, mat)

    # Optional crisp recessed kashi spandrel trim on both faces framing the pointed arch!
    if spandrel_mat:
        sbm = get_bm(spandrel_mat)
        s_pad_w = arch_w * 0.5 + 0.85
        s_pad_h = arch_h + 0.95
        s_ring = [(-s_pad_w, arch_h * spring_frac)] + arch[1:-1] + [(s_pad_w, arch_h * spring_frac), (s_pad_w, s_pad_h), (-s_pad_w, s_pad_h)]
        s_tris = tessellate_polygon([[Vector((u, z, 0.0)) for u, z in s_ring]])
        s_faces = []
        for side in (-1.0, 1.0):
            d = side * (ht + spandrel_inset)
            verts = [sbm.verts.new(to_world(u, d, z0 + z)) for u, z in s_ring]
            for tri in s_tris:
                i0, i1, i2 = tri
                vs = (verts[i0], verts[i1], verts[i2]) if side > 0 else (verts[i2], verts[i1], verts[i0])
                try:
                    s_faces.append(sbm.faces.new(vs))
                except ValueError:
                    pass
        box_uv(sbm, s_faces, spandrel_mat)


def add_cylinder(x, y, z0, z1, r_bot, r_top, segs, mat: str, cap: bool = True):
    bm = get_bm(mat)
    h = z1 - z0
    xf = Matrix.Translation((x, y, z0 + h * 0.5))
    res = bmesh.ops.create_cone(
        bm, cap_ends=cap, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h, matrix=xf
    )
    faces = list({f for v in res["verts"] for f in v.link_faces})
    box_uv(bm, faces, mat)


def add_bulbous_dome(
    x: float,
    y: float,
    z: float,
    radius: float,
    dome_mat: str,
    drum_mat: str | None = None,
    finial_mat: str | None = None,
    finial_h: float = 0.0,
    segs: int = 32,
    rings: int = 16,
    octagonal_base: bool = False,
):
    cur_z = z
    if octagonal_base:
        add_cylinder(x, y, cur_z, cur_z + radius * 0.24, radius * 1.14, radius * 1.10, 8, drum_mat or dome_mat)
        cur_z += radius * 0.22
    if drum_mat:
        drum_h = radius * 0.36
        add_cylinder(x, y, cur_z, cur_z + drum_h, radius * 0.99, radius * 0.95, segs, drum_mat)
        # Subtle molded cornice collar at drum top
        add_cylinder(x, y, cur_z + drum_h - 0.14, cur_z + drum_h + 0.10, radius * 0.99, radius * 0.99, segs, drum_mat)
        cur_z += drum_h

    bm = get_bm(dome_mat)
    profile = []
    for i in range(rings + 1):
        t = i / rings
        ang = t * math.pi * 0.5
        bulge = 1.0 + 0.075 * math.sin(t * math.pi)
        rr = max(0.02, math.cos(ang) * radius * bulge)
        zz = cur_z + math.sin(ang) * radius * 0.90 + (t - 0.70) * radius * 0.42 if t > 0.70 else cur_z + math.sin(ang) * radius * 0.90
        profile.append((rr, zz))

    grid = []
    for rr, zz in profile:
        row = []
        for s in range(segs):
            a = (s / segs) * math.tau
            row.append(bm.verts.new((x + math.cos(a) * rr, y + math.sin(a) * rr, zz)))
        grid.append(row)

    uv_layer = bm.loops.layers.uv.verify()
    scale = SURFACES[dome_mat][4]
    new_faces = []
    for i in range(rings):
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((grid[i][s], grid[i][sn], grid[i + 1][sn], grid[i + 1][s]))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                ang = math.atan2(co.y - y, co.x - x) / math.tau + 0.5
                loop[uv_layer].uv = (ang * radius * math.tau / scale, (co.z - cur_z) / scale)
            new_faces.append(f)

    # Cap apex
    top_z = profile[-1][1]
    apex = bm.verts.new((x, y, top_z + 0.10))
    for s in range(segs):
        sn = (s + 1) % segs
        f = bm.faces.new((grid[-1][s], grid[-1][sn], apex))
        f.smooth = True

    if finial_mat and finial_h > 0:
        # Multi-tiered Mughal kalasa finial
        add_cylinder(x, y, top_z - 0.1, top_z + finial_h, 0.22, 0.05, 10, finial_mat)
        for frac, orb_r in ((0.18, 0.36), (0.42, 0.28), (0.64, 0.20), (0.82, 0.13)):
            fbm = get_bm(finial_mat)
            xf = Matrix.Translation((x, y, top_z + finial_h * frac))
            res = bmesh.ops.create_uvsphere(fbm, u_segments=10, v_segments=7, radius=orb_r, matrix=xf)
            for v in res["verts"]:
                for f in v.link_faces:
                    f.smooth = True


def add_saucer_dome(x: float, y: float, z: float, radius: float = 2.18, height: float = 1.24, segs: int = 20, rings: int = 7):
    # Subtle low collar base ring so every saucer dome catches realistic shadow contact
    add_cylinder(x, y, z, z + 0.18, radius * 1.03, radius * 1.00, segs, "white_trim")
    base_z = z + 0.16
    bm = get_bm("dome_plaster")
    grid = []
    for i in range(rings + 1):
        t = i / rings
        ang = t * math.pi * 0.5
        rr = max(0.03, math.cos(ang) * radius)
        zz = base_z + math.sin(ang) * height
        row = [bm.verts.new((x + math.cos(s / segs * math.tau) * rr, y + math.sin(s / segs * math.tau) * rr, zz)) for s in range(segs)]
        grid.append(row)
    uv_layer = bm.loops.layers.uv.verify()
    scale = SURFACES["dome_plaster"][4]
    for i in range(rings):
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((grid[i][s], grid[i][sn], grid[i + 1][sn], grid[i + 1][s]))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((co.x - x) / scale + 0.5, (co.y - y) / scale + 0.5)
    apex = bm.verts.new((x, y, base_z + height + 0.04))
    for s in range(segs):
        f = bm.faces.new((grid[-1][s], grid[-1][(s + 1) % segs], apex))
        f.smooth = True


def add_iron_gate_leaf(cx: float, cy: float, z0: float, width: float, height: float, yaw: float, mat: str = "dark_iron"):
    """3D ornate wrought-iron spear-tipped gate leaf matching the real East entry gate photo."""
    bm = get_bm(mat)
    ca, sa = math.cos(yaw), math.sin(yaw)

    def place_bar(u0, z_a, u1, z_b, r=0.032):
        # Bar along local U axis from (u0, 0, z_a) to (u1, 0, z_b) rotated around (cx, cy)
        p0 = Vector((cx + u0 * ca, cy + u0 * sa, z0 + z_a))
        p1 = Vector((cx + u1 * ca, cy + u1 * sa, z0 + z_b))
        d = p1 - p0
        length = d.length
        if length < 1e-4:
            return
        mid = (p0 + p1) * 0.5
        quat = Vector((0, 0, 1)).rotation_difference(d.normalized())
        xf = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r, radius2=r, depth=length, matrix=xf)

    hw = width * 0.5
    # Horizontal frame rails
    for rz in (0.14, 1.35, height * 0.68, height - 0.12):
        place_bar(-hw, rz, hw, rz, 0.036)
    # Outer vertical stiles
    place_bar(-hw, 0.0, -hw, height, 0.042)
    place_bar(hw, 0.0, hw, height, 0.042)
    # Vertical spear bars + pointed tips
    bars = max(4, int(width / 0.28))
    for i in range(1, bars):
        u = -hw + (i / bars) * width
        arch_lift = math.sin((i / bars) * math.pi) * 0.38
        top_z = height + arch_lift
        place_bar(u, 0.08, u, top_z, 0.022)
        place_bar(u - 0.04, top_z - 0.08, u, top_z + 0.14, 0.018)
        place_bar(u + 0.04, top_z - 0.08, u, top_z + 0.14, 0.018)
    # Delicate decorative top scroll crest arcs
    for i in range(bars - 1):
        u0 = -hw + (i / bars) * width
        u1 = -hw + ((i + 1) / bars) * width
        um = (u0 + u1) * 0.5
        place_bar(u0, height * 0.68 + 0.18, um, height * 0.68 + 0.42, 0.018)
        place_bar(um, height * 0.68 + 0.42, u1, height * 0.68 + 0.18, 0.018)


def add_bush_cluster(x: float, y: float, z: float, r: float, seed: int):
    """Organic multi-lobed trimmed garden bush (replaces raw single spheres)."""
    bm = get_bm("hedge")
    for k in range(3):
        ang = seed * 1.9 + k * 2.1
        ox = x + math.cos(ang) * r * 0.34
        oy = y + math.sin(ang) * r * 0.34
        rr = r * (0.78 if k == 0 else 0.62)
        xf = Matrix.Translation((ox, oy, z + rr * 0.68)) @ Matrix.Diagonal((1.0, 1.0, 0.78, 1.0))
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rr, matrix=xf)
        for v in res["verts"]:
            for f in v.link_faces:
                f.smooth = True


# --- Mosque Structural Builders (Exact Three.js-matched coordinates!) -----------------------

def build_chaharbagh_and_gate():
    """East Chaharbagh garden, 4 recessed T-shaped sky-blue pools, and triple-arched East gate."""
    gx = 96.0
    # Base lawn platform
    add_box(gx - 48.0, -50.0, -0.4, gx + 48.0, 50.0, 0.22, "lawn")
    # Warm sandstone forecourt terrace outside the East facade (x = 46..60)
    add_box(46.0, -29.0, -0.4, 60.0, 29.0, 0.34, "court_brick")
    # Dusty pink-terracotta brick cross walkways dividing the 4 green lawns
    add_box(gx - 48.0, -7.8, -0.2, gx + 48.0, 7.8, 0.28, "pink_path")
    add_box(gx - 7.8, -50.0, -0.2, gx + 7.8, 50.0, 0.28, "pink_path")
    # Central pale-cream square intersection plaza
    add_box(gx - 8.8, -8.8, -0.2, gx + 8.8, 8.8, 0.34, "cream_plaza")

    # 4 separate T-shaped sky-blue tiled fountain pools with RECESSED walls, navy medallions & brass pipes
    def add_t_pool(angle_z: float, stem_len: float, cap_w: float, cap_d: float):
        ca, sa = math.cos(angle_z), math.sin(angle_z)
        stem_start = 12.5
        half_sw = 2.6
        # Pool helper in local (lx, ly) rotated around (gx, 0)
        def pbox(lx0, ly0, z0, lx1, ly1, z1, mat):
            bm = get_bm(mat)
            corners = [
                (gx + lx0 * ca - ly0 * sa, lx0 * sa + ly0 * ca),
                (gx + lx1 * ca - ly0 * sa, lx1 * sa + ly0 * ca),
                (gx + lx1 * ca - ly1 * sa, lx1 * sa + ly1 * ca),
                (gx + lx0 * ca - ly1 * sa, lx0 * sa + ly1 * ca),
            ]
            vb = [bm.verts.new((px, py, z0)) for px, py in corners]
            vt = [bm.verts.new((px, py, z1)) for px, py in corners]
            faces = [
                bm.faces.new((vb[3], vb[2], vb[1], vb[0])),
                bm.faces.new((vt[0], vt[1], vt[2], vt[3])),
            ]
            for i in range(4):
                j = (i + 1) % 4
                faces.append(bm.faces.new((vb[i], vb[j], vt[j], vt[i])))
            box_uv(bm, faces, mat)

        s0, s1 = stem_start, stem_start + stem_len
        c0, c1 = s1 - 0.3, s1 - 0.3 + cap_d
        hw = cap_w * 0.5
        # Recessed sky-blue tiled floor (z = 0.36)
        pbox(s0 + 0.45, -(half_sw - 0.45), 0.16, s1 + 0.1, half_sw - 0.45, 0.38, "pool_tile")
        pbox(c0 + 0.45, -(hw - 0.45), 0.16, c1 - 0.45, hw - 0.45, 0.38, "pool_tile")
        # Raised brick coping rim walls (z = 0.36..0.78)
        pbox(s0, -half_sw, 0.16, s0 + 0.5, half_sw, 0.78, "pool_coping")
        pbox(s0, -half_sw, 0.16, s1, -(half_sw - 0.5), 0.78, "pool_coping")
        pbox(s0, half_sw - 0.5, 0.16, s1, half_sw, 0.78, "pool_coping")
        # Cap rim walls
        pbox(c0, -hw, 0.16, c0 + 0.5, -half_sw + 0.1, 0.78, "pool_coping")
        pbox(c0, half_sw - 0.1, 0.16, c0 + 0.5, hw, 0.78, "pool_coping")
        pbox(c0, -hw, 0.16, c1, -(hw - 0.5), 0.78, "pool_coping")
        pbox(c0, hw - 0.5, 0.16, c1, hw, 0.78, "pool_coping")
        pbox(c1 - 0.5, -hw, 0.16, c1, hw, 0.78, "pool_coping")
        # Sky-blue glazed inner water wall liner just inside coping
        pbox(s0 + 0.50, -(half_sw - 0.50), 0.36, s0 + 0.56, half_sw - 0.50, 0.72, "pool_tile")
        pbox(c1 - 0.56, -(hw - 0.50), 0.36, c1 - 0.50, hw - 0.50, 0.72, "pool_tile")

        # Dark-navy diamond tile medallions + vertical brass fountain pipes (Photo 2!)
        n_dots = max(4, int(stem_len / 3.8))
        for i in range(n_dots):
            lx = s0 + 2.4 + i * ((stem_len - 4.8) / max(1, n_dots - 1))
            wx = gx + lx * ca
            wy = lx * sa
            bm_n = get_bm("navy_tile")
            md = 0.62
            pts = [
                (wx + md * math.cos(angle_z + a), wy + md * math.sin(angle_z + a))
                for a in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5)
            ]
            vs = [bm_n.verts.new((px, py, 0.40)) for px, py in pts]
            bm_n.faces.new(vs)
            add_cylinder(wx, wy, 0.38, 1.24, 0.048, 0.040, 8, "fountain_pipe")
        cx_cap = (c0 + c1) * 0.5
        for ly in (-cap_w * 0.28, 0.0, cap_w * 0.28):
            wx = gx + cx_cap * ca - ly * sa
            wy = cx_cap * sa + ly * ca
            add_box(wx - 0.45, wy - 0.45, 0.37, wx + 0.45, wy + 0.45, 0.40, "navy_tile")
            add_cylinder(wx, wy, 0.38, 1.20, 0.048, 0.040, 8, "fountain_pipe")

    # 4 exact satellite-matched pool arms
    add_t_pool(0.0, 22.0, 13.5, 5.4)            # East -> Entry Gate
    add_t_pool(math.pi, 24.0, 14.5, 5.8)        # West -> Mosque East Entrance
    add_t_pool(math.pi * 0.5, 24.0, 12.5, 5.2)  # North
    add_t_pool(-math.pi * 0.5, 24.0, 12.5, 5.2) # South

    # Low outer garden brick boundary walls
    for sy in (-1.0, 1.0):
        add_box(gx - 48.0, sy * 49.6 - 0.4, -0.4, gx + 48.0, sy * 49.6 + 0.4, 1.65, "sindhi_brick")
        add_box(gx - 48.0, sy * 49.6 - 0.48, 1.62, gx + 48.0, sy * 49.6 + 0.48, 1.78, "white_trim")

    # Sculpted trimmed bushes lining the 4 garden lawns
    seed = 1
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            for i in range(4):
                add_bush_cluster(gx + sx * (12.0 + i * 8.5), sy * 10.6, 0.22, 1.38 + (i % 2) * 0.22, seed)
                seed += 1
                add_bush_cluster(gx + sx * 10.6, sy * (12.0 + i * 8.5), 0.22, 1.38 + (i % 2) * 0.22, seed)
                seed += 1

    # --- Authentic Triple-Arched Open Walk-Through Mughal East Entry Gate ---
    gate_x = 144.0
    # Outer paved arrival apron
    add_box(gate_x - 2.0, -18.5, -0.4, gate_x + 22.0, 18.5, 0.30, "court_brick")

    # Central tall arched portal block (9.8m wide x 9.6m tall x 2.6m deep, pointed arch 6.4m x 6.5m)
    add_arched_wall((gate_x, 0.0), "X", 9.8, 0.0, 9.6, 2.6, 6.4, 6.5, "gate_brick", spandrel_mat="kashi_tile", spandrel_inset=0.07)
    # Recessed rectangular rosette kashi frieze + turquoise coping + stepped brick cornice
    for side in (-1.0, 1.0):
        fx = gate_x + side * 1.36
        add_box(fx - 0.04, -4.0, 7.65, fx + 0.04, 4.0, 8.75, "kashi_frieze", planar_front=True)
        add_box(fx - 0.10, -5.0, 9.05, fx + 0.10, 5.0, 9.24, "teal_trim")
        add_box(fx - 0.12, -5.0, 9.52, fx + 0.12, 5.0, 9.76, "gate_brick")
    # Pier lower plaster plinth guards
    for sy in (-1.0, 1.0):
        add_box(gate_x - 1.34, sy * 3.9 - 0.8, 0.0, gate_x + 1.34, sy * 3.9 + 0.8, 1.15, "cream_plaza")
    # Open central wrought-iron gate leaves (swung slightly inward so players walk right through!)
    add_iron_gate_leaf(gate_x - 0.85, -2.55, 0.0, 3.05, 4.4, math.pi * 0.5 - 0.42)
    add_iron_gate_leaf(gate_x - 0.85, 2.55, 0.0, 3.05, 4.4, math.pi * 0.5 + 0.42)
    # Floodlight fixtures perched on top of side gate wings
    for sy in (-1.0, 1.0):
        add_box(gate_x - 0.25, sy * 8.6 - 0.25, 7.62, gate_x + 0.25, sy * 8.6 + 0.25, 8.0, "dark_iron")
        add_box(gate_x - 0.18, sy * 8.6 - 0.18, 7.72, gate_x + 0.18, sy * 8.6 + 0.18, 7.90, "lamp_glow")

    # Left & Right lower arched side wings
    for sy in (-1.0, 1.0):
        yc = sy * 8.6
        add_arched_wall((gate_x, yc), "X", 7.4, 0.0, 7.6, 2.1, 4.2, 5.1, "gate_brick", spandrel_mat="kashi_tile", spandrel_inset=0.06)
        for side in (-1.0, 1.0):
            fx = gate_x + side * 1.11
            add_box(fx - 0.04, yc - 2.6, 6.22, fx + 0.04, yc + 2.6, 7.04, "kashi_frieze", planar_front=True)
            add_box(fx - 0.09, yc - 3.7, 7.22, fx + 0.09, yc + 3.7, 7.40, "teal_trim")
            add_box(fx - 0.11, yc - 3.7, 7.56, fx + 0.11, yc + 3.7, 7.74, "gate_brick")
        add_iron_gate_leaf(gate_x, yc, 0.0, 4.05, 3.6, math.pi * 0.5)


def build_mosque_main():
    """Main Shah Jahan Mosque complex: plinth, East twin domes, mini-courts, cloisters, West pishtaq & 93 saucer domes."""
    # Main courtyard brick plinth (~96m E-W x 60m N-S, height 1.24m)
    add_box(-48.0, -30.0, -0.8, 48.0, 30.0, 1.24, "court_brick")
    # Thin perimeter stone plinth lip (never covers the warm brick courtyard floor!)
    for sy in (-1.0, 1.0):
        add_box(-48.2, sy * 30.0 - 0.25, 0.98, 48.2, sy * 30.0 + 0.25, 1.26, "white_trim")
    for sx in (-1.0, 1.0):
        add_box(sx * 48.0 - 0.25, -30.2, 0.98, sx * 48.0 + 0.25, 30.2, 1.26, "white_trim")

    # Steps leading up from the sandstone forecourt onto the central East portal threshold
    for step in range(4):
        sx = 47.6 + step * 0.55
        sz = 1.2 - (step + 1) * 0.22
        add_box(sx, -4.6, 0.2, sx + 0.60, 4.6, sz, "cream_plaza")

    # --- EAST ENTRANCE WING (Photo 3 & 4!) ---
    # Solid lower perimeter cornice strips + central tall projecting pishtaq (x = 42.5..48.2)
    add_arched_wall((46.0, 0.0), "X", 15.6, 1.2, 11.4, 3.6, 7.2, 7.6, "sindhi_brick", spandrel_mat="kashi_tile", spandrel_inset=0.09)
    # Recessed top kashi frieze & teal cornice on central East portal
    add_box(47.82, -5.8, 9.7, 47.96, 5.8, 11.35, "kashi_frieze", planar_front=True)
    add_box(47.82, -7.8, 12.1, 48.08, 7.8, 12.35, "white_trim")
    add_box(47.82, -7.8, 11.9, 48.00, 7.8, 12.08, "teal_trim")
    # Deep recessed inner vestibule & arched wooden doors (Photo 2 & 3!)
    add_box(42.2, -7.6, 1.2, 44.3, 7.6, 12.2, "sindhi_brick")
    add_box(44.2, -3.5, 1.2, 44.7, 3.5, 6.2, "wood_door", planar_front=True)
    add_box(44.1, -3.9, 6.2, 44.8, 3.9, 8.2, "window_jali")

    # Side portal arched entrances leading to open mini-courtyards (Photo 3!)
    for sy in (-1.0, 1.0):
        yc = sy * 13.8
        add_arched_wall((46.0, yc), "X", 12.0, 1.2, 7.8, 2.8, 4.6, 5.2, "sindhi_brick", spandrel_mat="kashi_tile", spandrel_inset=0.07)
        # Solid outer wall segments flanking side portal up to North/South corners (y = 19.8..29.6)
        y_lo, y_hi = (19.8, 29.6) if sy > 0 else (-29.6, -19.8)
        add_box(44.6, y_lo, 1.2, 47.4, y_hi, 9.0, "sindhi_brick")
        # Arched turquoise-grilled windows in white blind-arch frames on far East bays (exact Photo 3 look!)
        for wy in (23.0, 26.8):
            add_box(47.34, sy * wy - 1.55, 2.0, 47.46, sy * wy + 1.55, 5.45, "white_trim")
            add_box(47.38, sy * wy - 1.38, 2.15, 47.50, sy * wy + 1.38, 5.28, "sindhi_brick")
            add_box(47.42, sy * wy - 0.96, 2.35, 47.58, sy * wy + 0.96, 4.35, "window_jali")
            add_box(47.42, sy * wy - 1.18, 4.35, 47.60, sy * wy + 1.18, 4.58, "white_trim")

    # East outer roof parapet white cornice trim
    add_box(44.5, -29.6, 8.85, 47.6, 29.6, 9.15, "white_trim")

    # East Wing central domed sanctuary chamber (separates the two flanking open-air mini-courts!)
    add_box(19.5, -8.8, 1.2, 42.5, 8.8, 9.0, "sindhi_brick")
    add_box(19.2, -9.0, 8.8, 42.8, 9.0, 9.12, "roof_plaster")
    # Two iconic tandem large bulbous white domes on octagonal-to-round whitewashed drums!
    add_bulbous_dome(37.6, 0.0, 9.12, 5.70, "dome_plaster", "white_trim", "brass", 3.4, segs=36, octagonal_base=True)
    add_bulbous_dome(24.0, 0.0, 9.12, 5.20, "dome_plaster", "white_trim", "brass", 3.0, segs=36, octagonal_base=True)

    # Flanking open-air sunken mini-courtyards (with dark-green sun-shades & inward kashi arcades!)
    for sy in (-1.0, 1.0):
        # Floor & subtle corner pillars
        add_box(23.5, sy * 17.5 - 8.5, 0.8, 44.6, sy * 17.5 + 8.5, 1.25, "court_brick")
        # Forest-green pitched canvas sun-shade inside mini-court (Photo 4!)
        add_box(28.5, sy * 17.2 - 4.4, 4.65, 38.8, sy * 17.2 + 4.4, 4.88, "sun_shade")
        for px in (28.8, 38.5):
            for py in (sy * 17.2 - 4.1, sy * 17.2 + 4.1):
                add_cylinder(px, py, 1.25, 4.70, 0.08, 0.08, 8, "dark_iron")
        # Outer North/South corner wing roofs
        y_lo, y_hi = (24.4, 29.6) if sy > 0 else (-29.6, -24.4)
        add_box(19.5, y_lo, 1.2, 44.6, y_hi, 8.95, "sindhi_brick")
        add_box(19.5, y_lo, 8.85, 44.6, y_hi, 9.12, "roof_plaster")
        # Inner courtyard-facing 3-bay pointed-arch divider arcade (x = 20.5)
        for ay in (-19.0, -13.2):
            add_arched_wall((21.2, sy * abs(ay)), "X", 5.8, 1.2, 7.6, 3.8, 3.8, 4.9, "sindhi_brick", spandrel_mat="kashi_tile", spandrel_inset=0.06)
        # Solid inner corner backing wall (y = 22..29.6)
        y_lo2, y_hi2 = (22.0, 29.6) if sy > 0 else (-29.6, -22.0)
        add_box(19.3, y_lo2, 1.2, 23.2, y_hi2, 8.95, "sindhi_brick")
        # Top turquoise kashi strip facing mini-court
        add_box(23.5, sy * 9.05 - 0.14, 7.6, 44.5, sy * 9.05 + 0.14, 8.65, "kashi_tile")

    # Inner courtyard face of East central wing (x = 19.3, true central pointed arch!)
    add_arched_wall((20.0, 0.0), "X", 17.6, 1.2, 7.8, 2.6, 6.2, 5.8, "sindhi_brick", spandrel_mat="kashi_tile", spandrel_inset=0.07)

    # --- NORTH & SOUTH LONG 7-BAY CLOISTER ARCADES (Photos 3 & 4!) ---
    for sy in (-1.0, 1.0):
        inner_y = sy * 18.8
        outer_y = sy * 29.6
        y_lo, y_hi = (inner_y, outer_y) if sy > 0 else (outer_y, inner_y)

        # Back outer solid wall (keeps roof solid & walkable)
        y_bk_lo, y_bk_hi = (27.2, 29.6) if sy > 0 else (-29.6, -27.2)
        add_box(-33.5, y_bk_lo, 1.2, 19.8, y_bk_hi, 8.9, "sindhi_brick")
        # Cloister interior floor
        add_box(-33.5, y_lo, 1.0, 19.8, y_hi, 1.24, "court_brick")
        # Cloister roof deck + white cornice parapet
        add_box(-33.5, y_lo, 8.35, 19.8, y_hi, 8.95, "roof_plaster")
        add_box(-33.5, inner_y - 0.28, 8.85, 19.8, inner_y + 0.28, 9.20, "white_trim")
        add_box(-33.5, outer_y - 0.28, 8.85, 19.8, outer_y + 0.28, 9.20, "white_trim")

        # 7 true deep open pointed-arch bays opening onto main courtyard!
        bay_w = 7.6
        for i in range(7):
            bx = -29.7 + i * bay_w
            add_arched_wall((bx, inner_y), "Y", bay_w, 1.2, 7.2, 1.8, 4.9, 5.2, "sindhi_brick", spandrel_mat="kashi_tile", spandrel_inset=0.06)
            # Transverse brick divider rib + interior striped wall dado
            if i < 6:
                add_box(bx + bay_w * 0.5 - 0.35, y_lo, 1.2, bx + bay_w * 0.5 + 0.35, y_hi, 8.4, "interior_stripe")
            # Dado wainscoting along rear cloister wall
            y_dado = 27.05 if sy > 0 else -27.20
            add_box(bx - bay_w * 0.48, y_dado, 1.25, bx + bay_w * 0.48, y_dado + 0.16, 3.0, "dado_tile")

        # Mid-wing raised larger whitewashed dome (Photos 3 & 4!)
        add_box(-11.8, sy * 24.0 - 4.4, 8.85, -2.2, sy * 24.0 + 4.4, 9.35, "white_trim")
        add_bulbous_dome(-7.0, sy * 24.0, 9.25, 3.85, "dome_plaster", "white_trim", "brass", 1.75, segs=28, octagonal_base=False)

    # --- WEST PRAYER HALL & TOWERING GOLDEN/COBALT PISHTAQ (Photos 1, 3, 4!) ---
    # Back West wall
    add_box(-48.0, -29.6, 1.2, -45.2, 29.6, 9.2, "sindhi_brick")
    # Prayer hall floor (continuous) & flanking roofs split around the soaring central iwan!
    add_box(-48.0, -29.6, 1.0, -32.2, 29.6, 1.28, "cream_plaza")
    for sy in (-1.0, 1.0):
        y_lo, y_hi = (7.9, 29.6) if sy > 0 else (-29.6, -7.9)
        add_box(-48.0, y_lo, 8.5, -32.2, y_hi, 9.12, "roof_plaster")
        add_box(-32.5, y_lo, 8.95, -31.9, y_hi, 9.30, "white_trim")

    # Towering central West Pishtaq (golden-ochre & cobalt kashi frame, 16.5m tall!)
    add_arched_wall((-33.0, 0.0), "X", 15.8, 1.2, 16.0, 2.8, 9.2, 11.4, "sindhi_brick", spandrel_mat="kashi_tile", spandrel_inset=0.10, segs=12)
    # Iconic golden-ochre outer border piers & top entablature framing the pishtaq (cleanly tiled!)
    for sy in (-1.0, 1.0):
        add_box(-32.2, sy * 7.2 - 0.9, 1.2, -31.35, sy * 7.2 + 0.9, 17.2, "west_gold_frame")
    add_box(-32.2, -8.1, 15.2, -31.35, 8.1, 17.2, "west_gold_frame")
    add_box(-32.3, -8.25, 17.0, -31.25, 8.25, 17.35, "white_trim")

    # Side walls enclosing the tall pishtaq mass back to the main prayer hall
    for sy in (-1.0, 1.0):
        add_box(-47.6, sy * 7.8 - 0.7, 8.6, -32.2, sy * 7.8 + 0.7, 17.1, "sindhi_brick")
    add_box(-47.6, -8.5, 8.6, -45.2, 8.5, 17.1, "sindhi_brick")
    add_box(-47.6, -8.5, 16.2, -32.2, 8.5, 16.6, "roof_plaster")

    # Deep recessed interior prayer-hall iwan (Photo 1: striped red/blue ribs, dado tile & geometric ceiling!)
    for sy in (-1.0, 1.0):
        add_box(-45.2, sy * 5.2 - 0.4, 1.2, -33.2, sy * 5.2 + 0.4, 12.6, "interior_stripe")
        add_box(-45.0, sy * 4.82 - 0.12, 1.2, -33.4, sy * 4.82 + 0.12, 3.3, "dado_tile")
    add_box(-45.2, -5.2, 12.0, -33.2, 5.2, 12.7, "vault_ceiling")
    # Recessed back mihrab niche & wooden minbar/door accent (no calligraphy imitated)
    add_box(-45.3, -2.1, 1.2, -44.6, 2.1, 5.8, "wood_door", planar_front=True)
    add_box(-45.3, -3.2, 1.2, -44.7, 3.2, 3.3, "dado_tile")
    add_box(-45.3, -2.4, 5.8, -44.6, 2.4, 9.8, "vault_ceiling")

    # Flanking arched bays on North & South halves of the West prayer hall facade (3 each side!)
    for sy in (-1.0, 1.0):
        for j in range(3):
            yc = sy * (11.2 + j * 6.4)
            add_arched_wall((-33.0, yc), "X", 6.4, 1.2, 7.6, 2.6, 4.1, 5.0, "sindhi_brick", spandrel_mat="kashi_tile", spandrel_inset=0.07)
            add_box(-44.8, yc - 2.9, 1.2, -44.5, yc + 2.9, 3.1, "dado_tile")
            add_box(-44.9, yc - 2.9, 3.1, -44.6, yc + 2.9, 7.8, "interior_stripe")

    # Largest whitewashed bulbous dome crowning the West Prayer Hall behind the pishtaq!
    add_bulbous_dome(-40.5, 0.0, 16.55, 6.25, "dome_plaster", "white_trim", "brass", 3.1, segs=36, octagonal_base=True)

    # --- DENSE 93-DOME RHYTHM IVORY SAUCER DOMES (Photos 3 & 4!) ---
    placed = []
    # North & South cloisters (2 rows each, leaving space around mid-wing large domes)
    for sy in (-1.0, 1.0):
        for yo in (21.6, 26.8):
            for i in range(10):
                dx = -30.0 + i * 5.2
                if abs(dx - (-7.0)) < 4.5:
                    continue
                placed.append((dx, sy * yo, 8.95, 2.15, 1.26))
    # East wing outer corner bays framing mini-courtyards
    for sy in (-1.0, 1.0):
        for dx in (22.0, 27.5, 34.0, 39.5, 44.5):
            placed.append((dx, sy * 27.0, 9.10, 2.05, 1.22))
        for yo in (12.0, 17.5, 22.0):
            placed.append((21.2, sy * yo, 9.02, 2.00, 1.18))
    # West prayer hall flanking roofs (2 rows x 4 on each side of pishtaq)
    for sy in (-1.0, 1.0):
        for dx in (-43.8, -37.2):
            for j in range(4):
                placed.append((dx, sy * (11.6 + j * 4.8), 9.10, 2.12, 1.24))
    # One small East vestibule saucer dome in front of the twin domes (exact Photo 3!)
    placed.append((44.2, 0.0, 12.15, 2.55, 1.35))

    for px, py, pz, r, h in placed:
        add_saucer_dome(px, py, pz, radius=r, height=h)

    print(f"Saucer domes placed: {len(placed)}")


# --- Material Creation & Export -------------------------------------------------------------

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
        if name == "lamp_glow" and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.90, 0.65, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 4.0
        if tex_key:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = imgs[tex_key]
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])


def finalize_meshes() -> bpy.types.Object:
    """Combines per-material BMesh builders into one clean multi-material mesh."""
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
        vert_map = {}
        for v in bm.verts:
            vert_map[v.index] = merged.verts.new(v.co)
        merged.verts.ensure_lookup_table()
        for f in bm.faces:
            try:
                nf = merged.faces.new([vert_map[v.index] for v in f.verts])
                nf.material_index = idx
                nf.smooth = f.smooth
                for l_src, l_dst in zip(f.loops, nf.loops):
                    l_dst[merged_uv].uv = l_src[src_uv].uv
            except ValueError:
                pass
        bm.free()
    drawn.clear()

    mesh = bpy.data.meshes.new("shah-jahan-mosque")
    merged.to_mesh(mesh)
    merged.free()
    for name in slots:
        mesh.materials.append(bpy.data.materials[name])
    ob = bpy.data.objects.new("shah-jahan-mosque", mesh)
    bpy.context.scene.collection.objects.link(ob)
    tris = sum(max(1, len(p.vertices) - 2) for p in mesh.polygons)
    print(f"shah-jahan-mosque: {tris} triangles, {len(slots)} materials")
    return ob


def render_previews(out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    # Warm Sindh afternoon sky + crisp sun
    world = bpy.data.worlds.new("preview_world")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.58, 0.72, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    sun_data = bpy.data.lights.new("sun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.93, 0.82)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(10), math.radians(125))
    scene.collection.objects.link(sun)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 30
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("preview_aerial.png", (118, -68, 52), (4, 0, 6)),
        ("preview_gate.png", (174, -8, 6.5), (144, 0, 4.5)),
        ("preview_west_pishtaq.png", (12, -8, 6.2), (-36, 0, 7.2)),
    ]
    for fname, loc, target in views:
        cam.location = Vector(loc)
        direction = Vector(target) - Vector(loc)
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out_dir / fname)
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {out_dir / fname}")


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
    build_chaharbagh_and_gate()
    build_mosque_main()
    finalize_meshes()

    (ROOT / "public/models").mkdir(parents=True, exist_ok=True)
    (ROOT / "art/blender").mkdir(parents=True, exist_ok=True)
    glb_path = ROOT / "public/models/shah-jahan-mosque.glb"
    blend_path = ROOT / "art/blender/shah-jahan-mosque.blend"

    if bpy.app.background:
        bpy.ops.export_scene.gltf(
            filepath=str(glb_path),
            export_format="GLB",
            export_yup=True,
            export_animations=False,
            export_image_format="JPEG",
            export_image_quality=85,
        )
        print(f"Exported {glb_path} ({glb_path.stat().st_size // 1024} KB)")

    paths = bpy.context.preferences.filepaths
    backups, paths.save_version = paths.save_version, 0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), compress=True)
    paths.save_version = backups
    print(f"Saved {blend_path}")

    if render_dir is not None:
        render_previews(render_dir)


if __name__ == "__main__":
    main()
