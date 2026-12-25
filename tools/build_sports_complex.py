"""Model Sports Complex Thatta in Blender.

Matches all 7 uploaded drone & ground reference photos (positioned south of N-5 directly
opposite Cultural Complex & City Museum Thatta):
  - Main 3-level hall: dusty mauve/rose striped front cladding with beige/olive mosaic bands,
    warm orange-terracotta structural side walls & pilasters, dark-blue reflective ribbon windows
  - 5 true curved barrel-vault roof shells running front-to-back with arched sage-green fascia
    lips and recessed dark-blue arched lunette clerestory windows
  - Protruding ground-floor Multipurpose Sport Hall podium with dark-green base stripe, deep
    recessed maroon double doors, flanking AC condenser units, ground-level windows, rooftop
    terrace slab & 3D tubular steel railing
  - Circular brick-curbed flagpole roundabout & tall steel flagpole mast
  - Whitewashed painted perimeter wall with piers, open N-5 entrance gate pillars & brick guardhouse
  - 400 m terracotta-ochre dirt athletics track oval, white curb ring, sandy football pitch
    and 3D football goalposts with crossbars & back stanchions
  - Orange-and-red roadside petrol station canopy & parked white Hiace sports van

Coordinate convention:
  Blender (+X, -Z, +Y) -> Three.js (+X, +Y, +Z) after export_yup=True.

Outputs:
  - art/blender/sports-complex.blend
  - public/models/sports-complex.glb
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
    "mauve_front":     ("#b37872", "mauve_front",    0.82, 0.00, 6.0),
    "orange_side":     ("#ce7949", "orange_side",    0.84, 0.00, 4.5),
    "podium_wall":     ("#9e7068", "podium_wall",    0.84, 0.00, 4.0),
    "dark_green":      ("#2e503d", None,             0.84, 0.00, 1.0),
    "blue_glass":      ("#194b86", None,             0.14, 0.62, 1.0),
    "vault_concrete":  ("#cbc1b0", "vault_concrete", 0.86, 0.00, 4.5),
    "sage_trim":       ("#abb39c", None,             0.80, 0.00, 1.0),
    "maroon_door":     ("#592325", None,             0.72, 0.00, 1.0),
    "cream_wall":      ("#dad7ce", None,             0.88, 0.00, 1.0),
    "painted_wall":    ("#d9d7d0", "painted_wall",   0.88, 0.00, 6.0),
    "apron_concrete":  ("#b2afa7", "apron_concrete", 0.92, 0.00, 5.0),
    "brick_guard":     ("#a87b6b", "brick_guard",    0.90, 0.00, 3.0),
    "brick_curb":      ("#8f5b4a", None,             0.88, 0.00, 1.0),
    "track_clay":      ("#cf8e48", "track_clay",     0.96, 0.00, 6.0),
    "pitch_clay":      ("#dfc5a2", "pitch_clay",     0.97, 0.00, 8.0),
    "steel_rail":      ("#5e676d", None,             0.46, 0.68, 1.0),
    "white_metal":     ("#eff1f3", None,             0.38, 0.25, 1.0),
    "tire_black":      ("#1e2022", None,             0.86, 0.00, 1.0),
    "fuel_orange":     ("#ef6d22", None,             0.42, 0.12, 1.0),
    "fuel_red":        ("#b9312a", None,             0.42, 0.12, 1.0),
    "gold_emblem":     ("#d5ae52", None,             0.32, 0.78, 1.0),
    "dark_void":       ("#171413", None,             0.98, 0.00, 1.0),
    "dirt_planter":    ("#89785a", None,             0.96, 0.00, 1.0),
}

drawn: dict[str, bmesh.types.BMesh] = {}


# --- Procedural Textures (NumPy) ------------------------------------------------------------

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
    rng = np.random.default_rng(2019)
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    imgs = {}

    def stain(scale_px: int, strength: float) -> np.ndarray:
        return 1.0 + (blur_2d(rng.random((n, n)).astype(np.float32), scale_px) - 0.5) * strength

    # 1. Mauve/rose striped front cladding with beige trim & olive geometric mosaic bands (Photo 8d7423b2!)
    mf = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#ae736d")
    beige_band = ((yy > 0.14) & (yy < 0.21)) | ((yy > 0.48) & (yy < 0.55)) | ((yy > 0.80) & (yy < 0.87))
    olive_band = ((yy > 0.30) & (yy < 0.37)) | ((yy > 0.64) & (yy < 0.71))
    mf = np.where(beige_band[..., None], hex_rgb("#d4c7b3"), mf)
    mf = np.where(olive_band[..., None], hex_rgb("#7e8a6c"), mf)
    # Subtle diamond mosaic accent inside olive bands
    dm = olive_band & ((np.abs((xx * 32) % 1.0 - 0.5) + np.abs((yy * 32) % 1.0 - 0.5)) < 0.28)
    mf = np.where(dm[..., None], hex_rgb("#d9d1c2"), mf)
    # Fine horizontal brick-like panel seams
    seam = (yy * 48) % 1.0 < 0.08
    mf = np.where(seam[..., None], mf * 0.90, mf)
    imgs["mauve_front"] = make_image("mauve_front", mf * stain(14, 0.12)[..., None])

    imgs["orange_side"] = make_image("orange_side", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#ce7949")) * stain(16, 0.16)[..., None])
    imgs["podium_wall"] = make_image("podium_wall", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#9e7068")) * stain(16, 0.16)[..., None])

    # Weathered barrel-vault concrete with subtle rib seams
    vc = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#cbc0af")
    rib = (np.abs((yy * 12) % 1.0 - 0.5) > 0.44)
    vc = np.where(rib[..., None], vc * 0.85, vc)
    imgs["vault_concrete"] = make_image("vault_concrete", vc * stain(14, 0.24)[..., None])

    # Whitewashed painted compound perimeter wall with subtle weathered plinth
    pw = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dcdad3")
    pw = np.where((yy < 0.22)[..., None], hex_rgb("#a8a49c"), pw)
    pw = np.where(((yy > 0.30) & (yy < 0.82) & (np.sin(xx * math.tau * 6.0) > 0.2))[..., None], hex_rgb("#bfc7c9"), pw)
    imgs["painted_wall"] = make_image("painted_wall", pw * stain(12, 0.18)[..., None])

    imgs["apron_concrete"] = make_image("apron_concrete", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#b2afa7")) * stain(18, 0.16)[..., None])

    # Exposed brick guardhouse
    r = np.floor(yy * 28).astype(np.int32)
    off = (r % 2) * 0.5
    m = ((yy * 28) % 1.0 < 0.18) | (((xx * 10 + off) % 1.0) < 0.04)
    imgs["brick_guard"] = make_image("brick_guard", np.where(m[..., None], hex_rgb("#cabca8"), hex_rgb("#a67360")) * stain(12, 0.20)[..., None])

    # Terracotta running track & dusty football pitch clay
    imgs["track_clay"] = make_image("track_clay", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#cf8e48")) * stain(14, 0.20)[..., None])
    imgs["pitch_clay"] = make_image("pitch_clay", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dfc5a2")) * stain(20, 0.28)[..., None])

    return imgs


# --- BMesh Helpers --------------------------------------------------------------------------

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
                loop[uv_layer].uv = (co.x / scale, co.y / scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y / scale, co.z / scale)
            else:
                loop[uv_layer].uv = (co.x / scale, co.z / scale)


def add_box(x0, y0, z0, x1, y1, z1, mat: str):
    bm = get_bm(mat)
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    if sx <= 0 or sy <= 0 or sz <= 0:
        return
    xf = Matrix.Translation(((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    box_uv(bm, list({f for v in res["verts"] for f in v.link_faces}), mat)


def add_cylinder(x, y, z0, z1, r_bot, r_top, segs, mat: str, axis: str = "Z", smooth: bool = False):
    bm = get_bm(mat)
    h = z1 - z0
    if axis == "Z":
        xf = Matrix.Translation((x, y, z0 + h * 0.5))
    elif axis == "X":
        xf = Matrix.Translation((x, y, z0)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
    else:
        xf = Matrix.Translation((x, y, z0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h, matrix=xf)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.normal_update()
        if smooth and abs(f.normal.z) < 0.7:
            f.smooth = True
    box_uv(bm, faces, mat)


def add_barrel_vault(cx: float, y0: float, y1: float, z_base: float, radius: float, segs: int = 20):
    """True extruded arched concrete barrel-vault roof shell with sage fascia lip & recessed blue lunette window!"""
    bm = get_bm("vault_concrete")
    front, back = [], []
    for i in range(segs + 1):
        a = math.pi - (i / segs) * math.pi  # left -> top -> right
        px = cx + math.cos(a) * radius
        pz = z_base + math.sin(a) * radius * 0.78
        front.append(bm.verts.new((px, y0, pz)))
        back.append(bm.verts.new((px, y1, pz)))
    fs = []
    for i in range(segs):
        f = bm.faces.new((front[i], front[i + 1], back[i + 1], back[i]))
        f.smooth = True
        fs.append(f)
    # Close front & back arched gable tympanums
    fs.append(bm.faces.new(front))
    fs.append(bm.faces.new(list(reversed(back))))
    box_uv(bm, fs, "vault_concrete")

    # Curved projecting sage-green front arched fascia lip (signature Photo 8d7423b2!)
    bm_t = get_bm("sage_trim")
    r_in, r_out = radius - 0.32, radius + 0.25
    yf0, yf1 = y0 - 0.36, y0 + 0.14
    tfs = []
    for i in range(segs):
        a0 = math.pi - (i / segs) * math.pi
        a1 = math.pi - ((i + 1) / segs) * math.pi
        pts_in = [(cx + math.cos(a0) * r_in, z_base + math.sin(a0) * r_in * 0.78), (cx + math.cos(a1) * r_in, z_base + math.sin(a1) * r_in * 0.78)]
        pts_out = [(cx + math.cos(a0) * r_out, z_base + math.sin(a0) * r_out * 0.78), (cx + math.cos(a1) * r_out, z_base + math.sin(a1) * r_out * 0.78)]
        v0 = bm_t.verts.new((pts_in[0][0], yf0, pts_in[0][1]))
        v1 = bm_t.verts.new((pts_in[1][0], yf0, pts_in[1][1]))
        v2 = bm_t.verts.new((pts_out[1][0], yf0, pts_out[1][1]))
        v3 = bm_t.verts.new((pts_out[0][0], yf0, pts_out[0][1]))
        v4 = bm_t.verts.new((pts_out[0][0], yf1, pts_out[0][1]))
        v5 = bm_t.verts.new((pts_out[1][0], yf1, pts_out[1][1]))
        tfs.append(bm_t.faces.new((v0, v1, v2, v3)))
        tfs.append(bm_t.faces.new((v3, v2, v5, v4)))
    box_uv(bm_t, tfs, "sage_trim")

    # Recessed dark-blue arched lunette clerestory window centered on front & back gables
    for wy in (y0 - 0.14, y1 + 0.14):
        add_box(cx - 1.48, wy - 0.08, z_base + 0.30, cx + 1.48, wy + 0.08, z_base + 2.40, "cream_wall")
        add_box(cx - 1.24, wy - 0.14, z_base + 0.48, cx + 1.24, wy + 0.14, z_base + 2.18, "blue_glass")
        add_box(cx - 0.06, wy - 0.16, z_base + 0.48, cx + 0.06, wy + 0.16, z_base + 2.18, "white_metal")


# --- Complete Sports Complex Builder (Three.js y = -z) --------------------------------------

def build_sports_complex():
    # --- 1. Paved Courtyard Apron & Circular Flagpole Roundabout ---
    add_box(-36.0, -31.0, -0.35, 32.0, 27.0, 0.20, "apron_concrete")
    # Flagpole planter roundabout (Three (0, +16.5) -> Blender (0, -16.5))
    add_cylinder(0.0, -16.5, 0.08, 0.62, 4.1, 3.8, 28, "brick_curb", smooth=True)
    add_cylinder(0.0, -16.5, 0.10, 0.65, 3.4, 3.4, 28, "dirt_planter", smooth=True)
    add_box(-0.55, -17.05, 0.62, 0.55, -15.95, 1.05, "cream_wall")
    add_cylinder(0.0, -16.5, 1.05, 11.2, 0.09, 0.055, 10, "white_metal", smooth=True)

    # --- 2. Main 3-Level Hall (Three hallZ = -18 -> Blender hall_y = +18, front faces -Y!) ---
    hy = 18.0
    # Warm orange-terracotta core + dusty mauve striped front & rear skins
    add_box(-24.0, hy - 14.0, 0.2, 24.0, hy + 14.0, 13.4, "orange_side")
    add_box(-24.0, hy - 14.12, 0.2, 24.0, hy - 13.85, 13.4, "mauve_front")
    add_box(-24.0, hy + 13.85, 0.2, 24.0, hy + 14.12, 13.4, "mauve_front")

    # Orange structural side pilasters & upper side windows
    for sx in (-24.15, 24.15):
        for py in (-11.0, -3.0, 5.0, 12.0):
            add_box(sx - 0.35, hy + py - 0.45, 0.2, sx + 0.35, hy + py + 0.45, 13.5, "orange_side")
        for py in (-7.0, 1.0, 8.5):
            add_box(sx - 0.14, hy + py - 2.3, 10.6, sx + 0.14, hy + py + 2.3, 12.1, "dark_void")

    # Two wide rows of dark-blue reflective ribbon windows with slim white mullions across front!
    for wz in (7.1, 11.4):
        for wi in range(-2, 3):
            wx = wi * 9.0
            add_box(wx - 4.05, hy - 14.24, wz - 0.96, wx + 4.05, hy - 14.02, wz + 0.96, "cream_wall")
            add_box(wx - 3.9, hy - 14.28, wz - 0.86, wx + 3.9, hy - 14.08, wz + 0.86, "blue_glass")
            for mx in (-1.95, 0.0, 1.95):
                add_box(wx + mx - 0.05, hy - 14.32, wz - 0.86, wx + mx + 0.05, hy - 14.08, wz + 0.86, "white_metal")

    # Small gold emblem shield beneath SPORTS COMPLEX THATTA banner (banner itself added crisply in Three.js!)
    add_cylinder(0.0, hy - 14.25, 8.05, 8.05, 0.82, 0.65, 12, "gold_emblem", axis="Y")

    # 5 iconic curved barrel-vault roof shells running front-to-back!
    for i in range(-2, 3):
        add_barrel_vault(i * 9.4, hy - 14.3, hy + 14.3, 13.4, 4.72, segs=20)

    # --- 3. Wider Protruding Ground-Floor Podium & Rooftop Terrace (Three podZ = +0.6 -> Blender pod_y = -0.6) ---
    pod_y = -0.6
    pod_w, pod_d = 56.0, 9.6
    add_box(-pod_w * 0.5, pod_y - pod_d * 0.5, 0.2, pod_w * 0.5, pod_y + pod_d * 0.5, 4.9, "podium_wall")
    # Dark-green base plinth stripe
    add_box(-pod_w * 0.5 - 0.1, pod_y - pod_d * 0.5 - 0.1, 0.18, pod_w * 0.5 + 0.1, pod_y + pod_d * 0.5 + 0.1, 0.86, "dark_green")
    # Rooftop terrace deck + subtle projecting fascia lip
    add_box(-pod_w * 0.5 - 0.35, pod_y - pod_d * 0.5 - 0.35, 4.85, pod_w * 0.5 + 0.35, pod_y + pod_d * 0.5 + 0.35, 5.22, "apron_concrete")

    # 3D tubular steel terrace railing + vertical posts + mini flagpole masts
    ry_front = pod_y - pod_d * 0.5 - 0.15
    add_box(-pod_w * 0.5, ry_front - 0.06, 6.18, pod_w * 0.5, ry_front + 0.06, 6.28, "steel_rail")
    add_box(-pod_w * 0.5, ry_front - 0.04, 5.72, pod_w * 0.5, ry_front + 0.04, 5.80, "steel_rail")
    for rx in np.arange(-pod_w * 0.5, pod_w * 0.5 + 0.1, 2.0):
        add_cylinder(float(rx), ry_front, 5.22, 6.22, 0.045, 0.045, 6, "steel_rail")
    for fx in (-22.0, -14.0, -6.0, 6.0, 14.0, 22.0):
        add_cylinder(fx, ry_front, 5.22, 7.0, 0.035, 0.03, 6, "white_metal")

    # Deep recessed central maroon double doors + flanking windows + AC condenser boxes
    fy = pod_y - pod_d * 0.5
    add_box(-4.8, fy - 0.18, 0.2, 4.8, fy + 0.3, 3.85, "maroon_door")
    add_box(-5.2, fy - 0.24, 3.85, 5.2, fy + 0.2, 4.18, "sage_trim")
    for wx in (-22.0, -16.0, -11.0, 11.0, 16.0, 22.0):
        add_box(wx - 1.2, fy - 0.12, 2.05, wx + 1.2, fy + 0.1, 3.45, "cream_wall")
        add_box(wx - 1.05, fy - 0.16, 2.18, wx + 1.05, fy + 0.1, 3.32, "blue_glass")
    for acx in (-6.8, 6.8):
        add_box(acx - 0.5, fy - 0.45, 3.3, acx + 0.5, fy + 0.05, 4.02, "cream_wall")
        add_cylinder(acx - 0.15, fy - 0.46, 3.66, 3.66, 0.24, 0.24, 10, "dark_void", axis="Y")

    # --- 4. Parked White Hiace Sports Van & Brick Guardhouse ---
    vx, vy = -29.5, -6.5
    add_box(vx - 1.0, vy - 2.55, 0.42, vx + 1.0, vy + 2.55, 2.42, "white_metal")
    add_box(vx - 1.03, vy - 1.75, 1.48, vx + 1.03, vy + 1.75, 2.16, "blue_glass")
    for wx in (vx - 0.96, vx + 0.96):
        for wy in (vy - 1.55, vy + 1.55):
            add_cylinder(wx, wy, 0.42, 0.42, 0.42, 0.42, 12, "tire_black", axis="X")

    # 2-level brick guardhouse beside N-5 main entrance gate (Three (-34, +27) -> Blender (-34, -27))
    add_box(-37.6, -29.8, 0.0, -30.4, -24.2, 3.9, "brick_guard")
    add_box(-38.0, -30.2, 3.85, -30.0, -23.8, 4.18, "apron_concrete")
    add_box(-35.2, -29.9, 1.8, -32.8, -29.6, 2.9, "dark_void")

    # --- 5. Whitewashed Painted Perimeter Compound Wall & Gate Pillars ---
    add_box(-140.0, -30.8, 0.0, -32.0, -30.15, 3.2, "painted_wall")
    add_box(-6.0, -30.8, 0.0, 38.0, -30.15, 3.2, "painted_wall")
    add_box(-140.0, 43.65, 0.0, 48.0, 44.35, 3.0, "cream_wall")
    add_box(-140.35, -30.8, 0.0, -139.65, 44.35, 3.0, "cream_wall")
    add_box(37.65, -30.8, 0.0, 38.35, 44.35, 3.0, "cream_wall")
    for gx in (-32.0, -6.0):
        add_box(gx - 0.72, -31.2, 0.0, gx + 0.72, -29.8, 4.4, "cream_wall")
        add_box(gx - 0.90, -31.38, 4.35, gx + 0.90, -29.62, 4.70, "sage_trim")

    # --- 6. Huge 400 m Dirt Athletics Track & Football Pitch (Three (-88, -6) -> Blender (-88, +6)) ---
    sx, sy = -88.0, 6.0
    segs = 44
    # Outer terracotta-ochre oval running track
    bm_tr = get_bm("track_clay")
    top_t = [bm_tr.verts.new((sx + math.cos(i / segs * math.tau) * 49.0, sy + math.sin(i / segs * math.tau) * 31.0, 0.14)) for i in range(segs)]
    bm_tr.faces.new(top_t)
    box_uv(bm_tr, bm_tr.faces, "track_clay")
    # Pale sandy football infield
    bm_p = get_bm("pitch_clay")
    top_p = [bm_p.verts.new((sx + math.cos(i / segs * math.tau) * 39.2, sy + math.sin(i / segs * math.tau) * 24.2, 0.18)) for i in range(segs)]
    bm_p.faces.new(top_p)
    box_uv(bm_p, bm_p.faces, "pitch_clay")
    # Crisp white inner stone track curb ring
    bm_c = get_bm("cream_wall")
    for i in range(segs):
        j = (i + 1) % segs
        a0, a1 = (i / segs) * math.tau, (j / segs) * math.tau
        pts = [
            (sx + math.cos(a0) * 39.2, sy + math.sin(a0) * 24.2),
            (sx + math.cos(a1) * 39.2, sy + math.sin(a1) * 24.2),
            (sx + math.cos(a1) * 40.0, sy + math.sin(a1) * 24.8),
            (sx + math.cos(a0) * 40.0, sy + math.sin(a0) * 24.8),
        ]
        bm_c.faces.new([bm_c.verts.new((x, y, 0.22)) for x, y in pts])
    # 3D steel football goalposts facing each other down the pitch!
    for gx_o in (-28.0, 28.0):
        g_x = sx + gx_o
        bk_x = g_x + (1.2 if gx_o > 0 else -1.2)
        for py in (-3.6, 3.6):
            add_cylinder(g_x, sy + py, 0.18, 2.75, 0.11, 0.11, 8, "white_metal")
            add_cylinder(bk_x, sy + py, 0.18, 2.65, 0.06, 0.06, 6, "steel_rail")
            add_box(min(g_x, bk_x), sy + py - 0.05, 2.58, max(g_x, bk_x), sy + py + 0.05, 2.68, "steel_rail")
        add_box(g_x - 0.11, sy - 3.65, 2.62, g_x + 0.11, sy + 3.65, 2.82, "white_metal")

    # --- 7. Roadside Orange-and-Red Petrol Station Canopy (Three (66, -18) -> Blender (66, +18)) ---
    fx, fy_s = 66.0, 18.0
    add_box(fx - 8.2, fy_s - 5.7, 0.0, fx + 8.2, fy_s + 5.7, 0.22, "apron_concrete")
    add_box(fx - 8.0, fy_s - 5.5, 4.9, fx + 8.0, fy_s + 5.5, 5.75, "fuel_orange")
    add_box(fx - 8.15, fy_s - 5.65, 5.72, fx + 8.15, fy_s + 5.65, 6.02, "fuel_red")
    add_box(fx - 8.1, fy_s - 5.6, 4.55, fx + 8.1, fy_s + 5.6, 4.92, "cream_wall")
    for px in (-5.8, 5.8):
        for py in (-3.6, 3.6):
            add_cylinder(fx + px, fy_s + py, 0.22, 4.65, 0.26, 0.26, 10, "cream_wall")
    # Fuel dispenser pumps on concrete island
    for px in (-2.6, 2.6):
        add_box(fx + px - 0.6, fy_s - 0.4, 0.22, fx + px + 0.6, fy_s + 0.4, 1.85, "fuel_red")
        add_box(fx + px - 0.42, fy_s - 0.44, 1.05, fx + px + 0.42, fy_s + 0.44, 1.65, "white_metal")


# --- Materials, Finalize, Export & Render Previews ------------------------------------------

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
    print(f"  {name}: {tris} triangles, {len(slots)} materials")
    return ob


def render_previews(out_dir: Path):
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
    bg.inputs["Color"].default_value = (0.58, 0.72, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    sun_data = bpy.data.lights.new("sun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.93, 0.82)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(145))
    scene.collection.objects.link(sun)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 28
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("sc_front.png", (6.0, -46.0, 14.0), (0.0, 18.0, 7.5)),
        ("sc_aerial.png", (38.0, -68.0, 42.0), (-38.0, 10.0, 5.0)),
    ]
    for fname, loc, target in views:
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out_dir / fname)
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {fname}")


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
    build_sports_complex()
    finalize("sports-complex")

    (ROOT / "public/models").mkdir(parents=True, exist_ok=True)
    (ROOT / "art/blender").mkdir(parents=True, exist_ok=True)
    glb_path = ROOT / "public/models/sports-complex.glb"

    if bpy.app.background:
        bpy.ops.export_scene.gltf(
            filepath=str(glb_path),
            export_format="GLB",
            export_yup=True,
            export_animations=False,
            export_image_format="JPEG",
            export_image_quality=85,
        )
        print(f"Exported {glb_path.name} ({glb_path.stat().st_size // 1024} KB)")

    if render_dir is not None:
        render_previews(render_dir)

    paths = bpy.context.preferences.filepaths
    backups, paths.save_version = paths.save_version, 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/blender/sports-complex.blend"), compress=True)
    paths.save_version = backups
    print("Saved art/blender/sports-complex.blend")


if __name__ == "__main__":
    main()
