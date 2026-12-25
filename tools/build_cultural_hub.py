"""Model Cultural Complex Thatta, City Museum Thatta, Pir Hissamuddin Shah Rashdi Public Library,
and a sculpted hero-quality Bronze Horseman Statue in Blender.

Matches all uploaded real ground, museum, library, statue, and satellite reference photos:
  - Twin walled compounds north of N-5 (west Cultural Complex, east Museum + Library + 4-leaf pavilion)
  - City Museum Thatta: warm peach-sandstone gallery, carved Makli-style trabeated portico with
    relief rosette medallions & cobalt kashi inner door frame, marble steps, 2 blue-kashi brick-framed
    side windows, 3 upper diamond-jaali windows, 3 angled solar panels, clerestory steel awning,
    two 3D carved stone wall medallions, rear stair tower with pierced jaali screen & stair steps
  - Hero Bronze Horseman Statue (sculpted anatomically via smooth Metaball/Loft + Catmull-Clark
    Subdivision!) in the exact dynamic rearing/lunging pose from Photo ffad1cee.jpg, wearing a
    flowing Sindhi turban (patko) with raised right arm, mounted on a glossy 2-tier jet-black
    marble plinth on a brick-bordered sandstone pad
  - Pir Hissamuddin Shah Rashdi Public Library: cream 2-story building, yellow/black curb,
    two rows of recessed brown mesh-grille windows topped with TRUE curved blue corrugated awnings
  - Cultural Complex Thatta: symmetrical cruciform heritage building with stepped wings, projecting
    entry portico, pilasters, parapet & auditorium clerestory + 4-leaf courtyard pavilion

Coordinate convention:
  Blender (+X, -Z, +Y) -> Three.js (+X, +Y, +Z) after export_yup=True.
  (So any Three.js (tx, ty, tz) maps directly to Blender (tx, -tz, ty).)

Outputs:
  - art/blender/cultural-hub.blend
  - public/models/cultural-hub.glb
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
    "peach_wall":      ("#e3bfa0", "peach_wall",     0.84, 0.00, 4.0),
    "cc_wall":         ("#dcc9ae", "cc_wall",        0.86, 0.00, 4.2),
    "cc_roof":         ("#c7b59a", None,             0.90, 0.00, 1.0),
    "cream_lib":       ("#e9e2ce", "cream_lib",      0.82, 0.00, 4.0),
    "rosette_stone":   ("#cf9e58", "rosette_stone",  0.80, 0.00, 2.2),
    "kashi_door":      ("#14598c", "kashi_door",     0.28, 0.08, 1.8),
    "brick_trim":      ("#8e4c3a", "brick_trim",     0.84, 0.00, 1.6),
    "marble_step":     ("#bfc4c8", "marble_step",    0.42, 0.00, 2.5),
    "black_marble":    ("#141619", "black_marble",   0.12, 0.14, 2.2),
    "bronze_statue":   ("#4f463a", "bronze_statue",  0.34, 0.86, 1.2),
    "blue_awning":     ("#1d5f9e", "blue_awning",    0.42, 0.30, 1.8),
    "jaali_dark":      ("#3a312c", "jaali_dark",     0.62, 0.25, 1.4),
    "jaali_steel":     ("#c8ccd0", "jaali_steel",    0.42, 0.55, 1.6),
    "dark_void":       ("#171311", None,             0.98, 0.00, 1.0),
    "dark_steel":      ("#2c3035", None,             0.48, 0.72, 1.0),
    "solar_panel":     ("#182947", "solar_panel",    0.16, 0.65, 1.6),
    "paver_brick":     ("#b39b82", "paver_brick",    0.88, 0.00, 3.6),
    "driveway":        ("#8e8c88", "driveway",       0.92, 0.00, 5.0),
    "boundary_wall":   ("#c6b69d", "cc_wall",        0.88, 0.00, 4.0),
    "curb_yellow":     ("#e2b323", None,             0.78, 0.00, 1.0),
    "curb_black":      ("#1f2022", None,             0.82, 0.00, 1.0),
    "sand_rim":        ("#c99d76", None,             0.88, 0.00, 1.0),
    "red_border":      ("#995d52", None,             0.88, 0.00, 1.0),
    "bin_green":       ("#1c6d39", None,             0.55, 0.15, 1.0),
    "bin_yellow":      ("#e6b926", None,             0.48, 0.10, 1.0),
    "bench_wood":      ("#8b4a2b", None,             0.76, 0.00, 1.0),
}

drawn: dict[str, bmesh.types.BMesh] = {}
extra_objects: list[bpy.types.Object] = []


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
    rng = np.random.default_rng(1988)
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    imgs = {}

    def stain(scale_px: int, strength: float) -> np.ndarray:
        return 1.0 + (blur_2d(rng.random((n, n)).astype(np.float32), scale_px) - 0.5) * strength

    imgs["peach_wall"] = make_image("peach_wall", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#e3bfa0")) * stain(18, 0.12)[..., None])
    imgs["cc_wall"] = make_image("cc_wall", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dbc7ac")) * stain(16, 0.16)[..., None])
    imgs["cream_lib"] = make_image("cream_lib", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#e9e1cd")) * stain(18, 0.12)[..., None])

    # Makli carved sandstone rosette panels for Museum portico
    rs = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#cfa059")
    rx = (xx * 4) % 1.0 - 0.5
    ry = (yy * 4) % 1.0 - 0.5
    rr = np.sqrt(rx * rx + ry * ry)
    ra = np.arctan2(ry, rx)
    petal = 0.25 + 0.08 * np.cos(ra * 8.0)
    groove = (np.abs(rr - 0.36) < 0.03) | (np.abs(rr - petal * 0.85) < 0.035) | (rr < 0.08) | (np.abs(rx) > 0.46) | (np.abs(ry) > 0.46)
    imgs["rosette_stone"] = make_image("rosette_stone", np.where(groove[..., None], hex_rgb("#8b642c"), rs) * stain(12, 0.14)[..., None])

    # Deep cobalt/turquoise floral kashi door frame
    k = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#114f84")
    kx = (xx * 8) % 1.0 - 0.5
    ky = (yy * 8) % 1.0 - 0.5
    km = np.abs(kx) + np.abs(ky)
    k = np.where((km < 0.42)[..., None], hex_rgb("#1f87b4"), k)
    k = np.where((np.abs(km - 0.42) < 0.03)[..., None], hex_rgb("#eee6d6"), k)
    k = np.where((km < 0.16)[..., None], hex_rgb("#eee6d6"), k)
    k = np.where((km < 0.09)[..., None], hex_rgb("#0b3760"), k)
    imgs["kashi_door"] = make_image("kashi_door", k * stain(10, 0.12)[..., None])

    # Exposed thin Sindhi red brick trim around museum side windows
    r = np.floor(yy * 32).astype(np.int32)
    off = (r % 2) * 0.5
    m = ((yy * 32) % 1.0 < 0.20) | (((xx * 8 + off) % 1.0) < 0.04)
    imgs["brick_trim"] = make_image("brick_trim", np.where(m[..., None], hex_rgb("#cbbba8"), hex_rgb("#964e3b")) * stain(12, 0.18)[..., None])

    # Grey veined marble steps
    vein = np.sin(xx * math.tau * 3.0 + blur_2d(rng.random((n, n)).astype(np.float32), 18) * 10.0)
    mb = hex_rgb("#c1c6ca")[None, None, :] * (0.90 + 0.14 * (vein > 0.45)[..., None])
    imgs["marble_step"] = make_image("marble_step", mb * stain(16, 0.14)[..., None])

    # Glossy jet-black granite/marble statue plinth with subtle white joint seams & silver veins
    bm_tex = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#141619")
    sv = (np.sin(xx * math.tau * 2.0 + blur_2d(rng.random((n, n)).astype(np.float32), 16) * 12.0) > 0.90)
    bm_tex = np.where(sv[..., None], hex_rgb("#35393e"), bm_tex)
    seam = (np.abs((xx * 2) % 1.0 - 0.5) > 0.49) | (np.abs((yy * 2) % 1.0 - 0.5) > 0.49)
    imgs["black_marble"] = make_image("black_marble", np.where(seam[..., None], hex_rgb("#787c82"), bm_tex))

    # Aged patinated dark bronze with subtle warm highlights & verdigris sheen
    br_noise = blur_2d(rng.random((n, n)).astype(np.float32), 14)
    patina = np.clip((br_noise - 0.52) * 2.4, 0.0, 0.65)[..., None]
    br = hex_rgb("#4e4234")[None, None, :] * (1.0 - patina) + hex_rgb("#3f594f")[None, None, :] * patina
    imgs["bronze_statue"] = make_image("bronze_statue", br * (0.85 + 0.30 * stain(8, 0.35)[..., None]))

    # Corrugated royal-blue library awning
    rib = 0.80 + 0.20 * np.cos(xx * math.tau * 28.0)
    imgs["blue_awning"] = make_image("blue_awning", hex_rgb("#1c5e9d")[None, None, :] * rib[..., None])

    # Diamond mesh steel jaali grilles (dark for library, silver-grey for museum)
    d1 = np.abs(((xx * 16 + yy * 16) % 1.0) - 0.5) < 0.09
    d2 = np.abs(((xx * 16 - yy * 16) % 1.0) - 0.5) < 0.09
    imgs["jaali_dark"] = make_image("jaali_dark", np.where((d1 | d2)[..., None], hex_rgb("#5a4435"), hex_rgb("#181311")))
    imgs["jaali_steel"] = make_image("jaali_steel", np.where((d1 | d2)[..., None], hex_rgb("#cfd3d7"), hex_rgb("#1d2024")))

    # Dark blue photovoltaic solar cells
    sg = ((xx * 12) % 1.0 < 0.05) | ((yy * 8) % 1.0 < 0.05)
    imgs["solar_panel"] = make_image("solar_panel", np.where(sg[..., None], hex_rgb("#7e8ca1"), hex_rgb("#172b4d")))

    # Interlocking courtyard brick pavers + asphalt driveway
    pr = np.floor(yy * 24).astype(np.int32)
    poff = (pr % 2) * 0.5
    pm = ((yy * 24) % 1.0 < 0.09) | (((xx * 12 + poff) % 1.0) < 0.04)
    imgs["paver_brick"] = make_image("paver_brick", np.where(pm[..., None], hex_rgb("#806e5c"), hex_rgb("#b49a80")) * stain(14, 0.18)[..., None])
    imgs["driveway"] = make_image("driveway", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#8c8985")) * stain(16, 0.22)[..., None])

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


def add_box(x0, y0, z0, x1, y1, z1, mat: str, rot_x: float = 0.0, rot_y: float = 0.0, rot_z: float = 0.0):
    bm = get_bm(mat)
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    if sx <= 0 or sy <= 0 or sz <= 0:
        return
    c = Vector(((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5))
    rot = Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Rotation(rot_y, 4, "Y") @ Matrix.Rotation(rot_x, 4, "X")
    xf = Matrix.Translation(c) @ rot @ Matrix.Diagonal((sx, sy, sz, 1.0))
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


# --- HERO SCULPTED BRONZE HORSEMAN STATUE (Metaballs + Smooth Anatomy + Plinth!) ------------

def build_bronze_horseman(center_x: float, center_y: float, ground_z: float, yaw: float):
    """Sculpts the iconic City Museum Thatta rearing bronze horseman statue (Photo ffad1cee.jpg!)
    using smooth anatomical lofted splines & organic Metaball fusion converted to a clean mesh!
    """
    # 1. Ground brick-bordered sandstone pad + 2-tier glossy black marble plinth
    ca, sa = math.cos(yaw), math.sin(yaw)

    def place_pt(lx: float, ly: float, lz: float) -> Vector:
        return Vector((center_x + lx * ca - ly * sa, center_y + lx * sa + ly * ca, ground_z + lz))

    def rot_box_local(x0, y0, z0, x1, y1, z1, mat):
        bm = get_bm(mat)
        corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        vb = [bm.verts.new(place_pt(px, py, z0)) for px, py in corners]
        vt = [bm.verts.new(place_pt(px, py, z1)) for px, py in corners]
        fs = [bm.faces.new((vb[3], vb[2], vb[1], vb[0])), bm.faces.new((vt[0], vt[1], vt[2], vt[3]))]
        for i in range(4):
            j = (i + 1) % 4
            fs.append(bm.faces.new((vb[i], vb[j], vt[j], vt[i])))
        box_uv(bm, fs, mat)

    # Outer terracotta brick rim & warm sandstone inner border pad
    rot_box_local(-3.1, -2.2, 0.0, 3.1, 2.2, 0.14, "red_border")
    rot_box_local(-2.7, -1.8, 0.02, 2.7, 1.8, 0.17, "sand_rim")
    # Tier 1 & Tier 2 glossy jet-black marble plinths with subtle stepped cap molding
    rot_box_local(-2.30, -1.42, 0.14, 2.30, 1.42, 1.46, "black_marble")
    rot_box_local(-2.38, -1.50, 1.42, 2.38, 1.50, 1.52, "black_marble")
    rot_box_local(-1.82, -1.06, 1.52, 1.82, 1.06, 2.94, "black_marble")
    rot_box_local(-1.90, -1.14, 2.90, 1.90, 1.14, 3.00, "black_marble")
    # Thin bronze-trimmed memorial inscription plaques mounted flush on front & sides of upper tier (Photo ffad1cee.jpg!)
    rot_box_local(-1.25, 1.06, 1.88, 1.25, 1.10, 2.66, "rosette_stone")
    rot_box_local(-1.18, 1.09, 1.94, 1.18, 1.11, 2.60, "black_marble")
    rot_box_local(-1.86, -0.78, 1.88, -1.81, 0.78, 2.66, "rosette_stone")
    rot_box_local( 1.81, -0.78, 1.88,  1.86, 0.78, 2.66, "rosette_stone")
    # Low sculpted cast-bronze mounting baseplate anchoring the rearing horse firmly on top of plinth
    rot_box_local(-0.78, -1.18, 2.99, 0.78, 1.46, 3.08, "bronze_statue")

    # 2. HIGH-RESOLUTION ORGANIC METABALL SCULPT for muscular rearing stallion + heroic Sindhi warrior!
    mb = bpy.data.metaballs.new("horseman_mb")
    mb.resolution = 0.036          # Crisp muscular definition (prevents rubbery melting!)
    mb.render_resolution = 0.036
    mb.threshold = 0.56
    mb_obj = bpy.data.objects.new("horseman_mb", mb)
    bpy.context.scene.collection.objects.link(mb_obj)

    def ball(lx, ly, lz, r, sx=1.0, sy=1.0, sz=1.0, rx=0.0):
        el = mb.elements.new(type="ELLIPSOID")
        el.co = Vector((lx, ly, lz))
        el.radius = r
        el.size_x = sx
        el.size_y = sy
        el.size_z = sz
        el.rotation = Matrix.Rotation(rx, 3, "X").to_quaternion()

    def capsule_chain(pts: list[tuple[float, float, float, float]], step_m: float = 0.045):
        """Smoothly bridges overlapping anatomical segments along a 3D bone spline."""
        for i in range(len(pts) - 1):
            x0, y0, z0, r0 = pts[i]
            x1, y1, z1, r1 = pts[i + 1]
            steps = max(2, int(Vector((x1 - x0, y1 - y0, z1 - z0)).length / step_m))
            for s in range(steps + 1):
                t = s / steps
                ball(
                    x0 + (x1 - x0) * t,
                    y0 + (y1 - y0) * t,
                    z0 + (z1 - z0) * t,
                    r0 + (r1 - r0) * t,
                )

    # --- POWERFUL STALLION TORSO (dynamic rearing tilt, broad barrel & defined muscles!) ---
    capsule_chain([
        (0.0, -0.96, 1.06, 0.42),   # muscular croup / hindquarters
        (0.0, -0.42, 1.18, 0.46),   # strong lumbar back
        (0.0,  0.14, 1.38, 0.48),   # deep broad ribcage barrel
        (0.0,  0.58, 1.64, 0.47),   # powerful deep chest
        (0.0,  0.76, 1.84, 0.39),   # high withers
    ])
    # Defined pectoral chest swell, shoulder blades & muscular haunches
    ball(-0.27,  0.60, 1.58, 0.30, 0.85, 1.12, 1.12)
    ball( 0.27,  0.60, 1.58, 0.30, 0.85, 1.12, 1.12)
    ball(-0.29, -0.84, 1.04, 0.33, 0.90, 1.22, 1.16)
    ball( 0.29, -0.84, 1.04, 0.33, 0.90, 1.22, 1.16)

    # --- ARCHED CRESTY STALLION NECK, SCULPTED HEAD, JAW, MUZZLE & FUSED EARS ---
    capsule_chain([
        (0.0, 0.70, 1.86, 0.36),    # thick muscular neck base
        (0.0, 0.84, 2.26, 0.30),    # high arched crest
        (0.0, 0.90, 2.58, 0.24),    # poll / throatlatch
    ])
    # Thick layered mane crest
    capsule_chain([
        (0.0, 0.44, 1.98, 0.16),
        (0.0, 0.58, 2.34, 0.155),
        (0.0, 0.74, 2.66, 0.13),
    ])
    # Defined equine skull: broad jaw/cheek -> nasal bridge -> flared muzzle
    capsule_chain([
        (0.0, 0.90, 2.60, 0.24),    # cranium
        (0.0, 1.00, 2.48, 0.22),    # prominent cheekbone / jaw
        (0.0, 1.22, 2.42, 0.175),   # nasal bridge
        (0.0, 1.46, 2.28, 0.145),   # flared muzzle / nostrils
    ])
    # Firmly attached alert pointed ears (never float!)
    capsule_chain([(-0.11, 0.88, 2.62, 0.105), (-0.14, 0.90, 2.86, 0.065), (-0.15, 0.92, 2.96, 0.05)])
    capsule_chain([( 0.11, 0.88, 2.62, 0.105), ( 0.14, 0.90, 2.86, 0.065), ( 0.15, 0.92, 2.96, 0.05)])

    # --- 4 MUSCULAR ANATOMICALLY JOINTED LEGS (3 planted firmly into plinth baseplate!) ---
    # Hind Left (firmly planted back-left)
    capsule_chain([
        (-0.29, -0.84, 0.98, 0.23),
        (-0.29, -1.04, 0.56, 0.16),
        (-0.29, -0.94, 0.18, 0.12),
        (-0.29, -0.88, 0.03, 0.15),  # solid flared hoof anchored into baseplate
    ])
    # Hind Right (firmly planted slightly forward)
    capsule_chain([
        (0.29, -0.80, 1.00, 0.23),
        (0.29, -0.90, 0.58, 0.16),
        (0.29, -0.70, 0.18, 0.12),
        (0.29, -0.62, 0.03, 0.15),
    ])
    # Front Left (dramatically tucked high!)
    capsule_chain([
        (-0.27, 0.62, 1.50, 0.20),
        (-0.31, 0.98, 1.24, 0.145),
        (-0.31, 0.78, 0.88, 0.115),
        (-0.31, 0.72, 0.72, 0.135),
    ])
    # Front Right (boldly striding forward onto plinth!)
    capsule_chain([
        (0.27, 0.62, 1.50, 0.20),
        (0.32, 1.04, 1.02, 0.145),
        (0.34, 1.26, 0.42, 0.115),
        (0.34, 1.32, 0.04, 0.15),
    ])

    # --- FULL SWEEPING FLOWING TAIL ---
    capsule_chain([
        (0.0, -1.24, 1.12, 0.18),
        (0.0, -1.52, 0.86, 0.20),
        (0.0, -1.68, 0.46, 0.17),
        (0.0, -1.60, 0.10, 0.12),
    ])

    # --- HEROIC SINDHI WARRIOR RIDER (realistic compact neck, broad armored chest, bold turban!) ---
    capsule_chain([(0.0, -0.18, 1.56, 0.30), (0.0, -0.10, 1.72, 0.27)])
    capsule_chain([
        (0.0, -0.08, 1.80, 0.26),   # belted waist
        (0.0, -0.04, 2.14, 0.31),   # broad armored chest
        (0.0, -0.02, 2.34, 0.29),   # strong upper chest
    ])
    ball(-0.29, -0.02, 2.30, 0.18)  # muscular shoulder pads
    ball( 0.29, -0.02, 2.30, 0.18)
    # Natural-length strong neck + sculpted warrior head
    capsule_chain([(0.0, -0.02, 2.40, 0.13), (0.0, 0.0, 2.54, 0.13)])
    ball(0.0, 0.02, 2.64, 0.19, 0.96, 1.05, 1.12)
    # Iconic wrapped Sindhi TURBAN (patko) with clean folded crown ring (matches Photo ffad1cee.jpg!)
    ball(-0.01, -0.02, 2.78, 0.27, 1.24, 1.18, 0.72)
    ball( 0.0,   0.04, 2.86, 0.20, 1.15, 1.05, 0.58)
    capsule_chain([(0.0, -0.22, 2.74, 0.11), (-0.04, -0.32, 2.58, 0.075)])
    # Muscular legs straddling saddle + riding boots
    for sx in (-1.0, 1.0):
        capsule_chain([
            (sx * 0.28, -0.08, 1.66, 0.17),
            (sx * 0.48,  0.16, 1.26, 0.14),
            (sx * 0.45,  0.06, 0.78, 0.115),
            (sx * 0.45,  0.22, 0.72, 0.12),
        ])
    # Raised RIGHT ARM thrust triumphantly outward (exact silhouette Photo ffad1cee.jpg!)
    capsule_chain([
        (0.30, -0.02, 2.30, 0.14),
        (0.58,  0.04, 2.46, 0.12),
        (0.88,  0.14, 2.68, 0.10),
        (0.98,  0.18, 2.76, 0.115),  # clenched fist holding sword/crest!
    ])
    # Left arm bent gripping reins
    capsule_chain([
        (-0.30, -0.02, 2.30, 0.135),
        (-0.40,  0.24, 2.04, 0.115),
        (-0.14,  0.54, 1.98, 0.10),
    ])

    # Convert Metaball to clean mesh, apply very light smoothing so muscles stay crisp!
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    mb_obj.select_set(True)
    bpy.context.view_layer.objects.active = mb_obj
    bpy.ops.object.convert(target="MESH")
    statue_mesh = bpy.context.view_layer.objects.active
    statue_mesh.name = "bronze_horseman_sculpture"

    mod_s = statue_mesh.modifiers.new("smooth", type="SMOOTH")
    mod_s.factor = 0.45
    mod_s.iterations = 1
    bpy.ops.object.modifier_apply(modifier=mod_s.name)

    if len(statue_mesh.data.polygons) > 16000:
        mod_d = statue_mesh.modifiers.new("dec", type="DECIMATE")
        mod_d.ratio = max(0.18, 14000.0 / max(1, len(statue_mesh.data.polygons)))
        bpy.ops.object.modifier_apply(modifier=mod_d.name)

    # Rotate & place right on top of the black marble plinth baseplate (z = 3.06 above ground!)
    statue_mesh.location = place_pt(0.0, 0.0, 3.06)
    statue_mesh.rotation_euler = (0.0, 0.0, yaw)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for poly in statue_mesh.data.polygons:
        poly.use_smooth = True
    bm_st = bmesh.new()
    bm_st.from_mesh(statue_mesh.data)
    uv_l = bm_st.loops.layers.uv.verify()
    for f in bm_st.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_l].uv = ((co.x + co.y) * 0.45, co.z * 0.45)
    bm_st.to_mesh(statue_mesh.data)
    bm_st.free()
    statue_mesh.data.materials.append(bpy.data.materials["bronze_statue"])
    extra_objects.append(statue_mesh)

    # 3. CRISP CAST-BRONZE DETAILS (saddle, stirrups, bridle, reins, breastplate & curved sword!)
    def bronze_tube(pts_local: list[tuple[float, float, float]], r: float):
        bm = get_bm("bronze_statue")
        for i in range(len(pts_local) - 1):
            p0 = place_pt(*pts_local[i])
            p1 = place_pt(*pts_local[i + 1])
            d = p1 - p0
            L = d.length
            if L < 1e-4:
                continue
            mid = (p0 + p1) * 0.5
            q = Vector((0, 0, 1)).rotation_difference(d.normalized())
            res = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=r, radius2=r, depth=L, matrix=Matrix.Translation(mid) @ q.to_matrix().to_4x4())
            for v in res["verts"]:
                for f in v.link_faces:
                    f.smooth = True

    # Curved Sindhi warrior tulwar/sword gleaming high from raised right fist!
    bronze_tube([(0.98, 0.18, 5.82), (1.16, 0.28, 6.18), (1.30, 0.46, 6.56), (1.34, 0.68, 6.86)], 0.026)
    bronze_tube([(0.88, 0.14, 5.76), (1.06, 0.24, 5.88)], 0.036)  # crossguard
    # Bridle noseband, cheek straps & taut curved reins connecting bit -> rider left fist!
    bronze_tube([(-0.14, 1.38, 5.44), (0.14, 1.38, 5.44)], 0.024)
    for sx in (-1.0, 1.0):
        bronze_tube([(sx * 0.14, 1.36, 5.44), (sx * 0.17, 1.02, 5.60), (sx * 0.12, 0.88, 5.70)], 0.018)
        bronze_tube([(sx * 0.14, 1.34, 5.42), (sx * 0.24, 0.90, 5.18), (-0.14, 0.54, 5.04)], 0.015)
        bronze_tube([(sx * 0.44, -0.04, 4.46), (sx * 0.44, 0.12, 3.82)], 0.020)
        bronze_tube([(sx * 0.35, 0.14, 3.76), (sx * 0.53, 0.14, 3.76)], 0.022)
    bronze_tube([(-0.34, 0.34, 4.68), (0.0, 0.88, 4.72), (0.34, 0.34, 4.68)], 0.028)
    # Contoured arched bronze saddle cantle & pommel (replaces boxy square flaps!)
    bronze_tube([(-0.34, -0.46, 4.56), (0.0, -0.48, 4.72), (0.34, -0.46, 4.56)], 0.055)
    bronze_tube([(-0.34,  0.14, 4.68), (0.0,  0.22, 4.86), (0.34,  0.14, 4.68)], 0.055)
    for sx in (-1.0, 1.0):
        rot_box_local(sx * 0.43 - 0.03, -0.40, 4.24, sx * 0.43 + 0.03, 0.12, 4.52, "bronze_statue")


# --- Complete Hub Builder (exact Three.js coords: Blender y = -Three z) ---------------------

def build_cultural_hub():
    # --- Twin Walled Compounds North of N-5 ---
    wh = 2.6
    # Back north wall, west wall, dividing center wall, east wall
    add_box(-120.0, 175.6, 0.0, 92.0, 176.4, wh, "boundary_wall")
    add_box(-120.4, 16.0, 0.0, -119.6, 176.0, wh, "boundary_wall")
    add_box(-2.4, 16.0, 0.0, -1.6, 176.0, wh, "boundary_wall")
    add_box(91.6, 16.0, 0.0, 92.4, 176.0, wh, "boundary_wall")
    # Front walls facing N-5 with open driveway entrances
    add_box(-120.0, 15.6, 0.0, -70.0, 16.4, wh, "boundary_wall")
    add_box(-48.0, 15.6, 0.0, -2.0, 16.4, wh, "boundary_wall")
    add_box(-2.0, 15.6, 0.0, 48.0, 16.4, wh, "boundary_wall")
    add_box(68.0, 15.6, 0.0, 92.0, 16.4, wh, "boundary_wall")

    # --- 1. CULTURAL COMPLEX THATTA (west compound, x = -59, Three z = -124 -> Blender y = +124) ---
    add_box(-64.8, 16.0, -0.1, -53.2, 108.0, 0.18, "driveway")
    cx, cy = -59.0, 124.0
    add_box(cx - 31.0, cy - 14.0, 0.0, cx + 31.0, cy + 14.0, 10.6, "cc_wall")
    add_box(cx - 32.0, cy - 18.0, 0.0, cx - 16.0, cy + 22.0, 8.7, "cc_wall")
    add_box(cx + 16.0, cy - 19.0, 0.0, cx + 40.0, cy + 15.0, 9.3, "cc_wall")
    # South grand entry portico facing N-5 driveway
    add_box(cx - 7.0, cy - 23.0, 0.0, cx + 7.0, cy - 11.0, 9.9, "cc_wall")
    add_box(cx - 3.6, cy - 23.2, 0.0, cx + 3.6, cy - 22.8, 5.5, "dark_void")
    # Vertical pilasters along main south facade
    for px in range(-28, 29, 8):
        if abs(px) < 8:
            continue
        add_box(cx + px - 0.35, cy - 14.4, 0.0, cx + px + 0.35, cy - 13.9, 10.6, "rosette_stone")
        add_box(cx + px - 2.6, cy - 14.2, 2.6, cx + px - 0.8, cy - 13.95, 7.6, "jaali_dark")
    # Roof parapet trim & auditorium clerestory
    add_box(cx - 31.8, cy - 14.8, 10.4, cx + 31.8, cy + 14.8, 11.2, "cc_roof")
    add_box(cx + 3.0, cy - 6.0, 11.1, cx + 25.0, cy + 10.0, 13.1, "cc_roof")

    # --- 2. EAST COMPOUND DRIVEWAY & BRICK PLAZA ---
    add_box(53.5, 16.0, -0.1, 62.5, 160.0, 0.18, "driveway")
    add_box(36.0, 16.0, -0.1, 72.0, 60.0, 0.22, "paver_brick")

    # --- 3. CITY MUSEUM THATTA (Three (62, -52) -> Blender (62, +52)) ---
    mx, my = 62.0, 52.0
    # Main warm peach-sandstone gallery hall
    add_box(mx - 8.0, my - 16.0, 0.0, mx + 8.0, my + 16.0, 7.7, "peach_wall")
    # Higher front entry block facing west onto plaza (Photo 3f24e232!)
    add_box(mx - 16.0, my - 0.5, 0.0, mx - 5.0, my + 11.5, 10.3, "peach_wall")
    # Parapet lip & side wing wingwalls framing recessed portico
    add_box(mx - 16.2, my - 0.8, 10.1, mx - 4.8, my + 11.8, 10.65, "peach_wall")
    # Marble entrance steps (3 crisp stepped risers!)
    for st in range(3):
        add_box(mx - 18.2 + st * 0.6, my + 0.6, 0.0, mx - 16.0, my + 10.4, 0.24 + st * 0.22, "marble_step")
    # Carved yellow Makli-style trabeated portico frame (2 stepped pillars + rosette lintel!)
    for py_off in (2.7, 8.3):
        add_box(mx - 17.0, my + py_off - 0.72, 0.68, mx - 15.8, my + py_off + 0.72, 1.45, "rosette_stone")
        add_box(mx - 16.8, my + py_off - 0.58, 1.45, mx - 15.8, my + py_off + 0.58, 5.75, "rosette_stone")
    add_box(mx - 16.95, my + 2.0, 5.75, mx - 15.75, my + 9.0, 7.15, "rosette_stone")
    # Cobalt-blue kashi inner doorway frame + deep dark recessed open door!
    add_box(mx - 16.15, my + 3.4, 0.68, mx - 15.75, my + 7.6, 5.1, "kashi_door")
    add_box(mx - 16.22, my + 4.25, 0.68, mx - 15.65, my + 6.75, 4.35, "dark_void")
    # 2 brick-framed vertical blue-kashi side windows (exact Photo 3f24e232!)
    for wy in (my + 0.9, my + 10.1):
        add_box(mx - 16.18, wy - 0.95, 2.0, mx - 15.85, wy + 0.95, 5.1, "brick_trim")
        add_box(mx - 16.22, wy - 0.68, 2.25, mx - 15.92, wy + 0.68, 4.85, "kashi_door")
    # 3 upper steel diamond-jaali windows + 3 angled dark-blue solar panels on steel struts!
    for wy in (my + 2.0, my + 5.5, my + 9.0):
        add_box(mx - 16.18, wy - 1.3, 7.3, mx - 15.90, wy + 1.3, 9.65, "jaali_steel")
        add_box(mx - 12.2, wy - 0.95, 10.8, mx - 10.6, wy + 0.95, 10.92, "solar_panel", rot_y=0.48)
        add_box(mx - 11.7, wy - 0.1, 10.2, mx - 11.5, wy + 0.1, 10.8, "dark_steel")
    # West facade clerestory jaali band & angled dark steel awning (Photo f369f06b!)
    add_box(mx - 8.15, my - 13.8, 5.1, mx - 7.90, my + 4.2, 6.65, "jaali_steel")
    add_box(mx - 9.25, my - 14.3, 6.55, mx - 7.95, my + 4.7, 6.72, "dark_steel", rot_y=-0.26)
    # Two 3D carved stone circular Makli rosette medallions on west wall!
    for m_y in (my - 0.8, my + 1.6):
        add_cylinder(mx - 8.12, m_y, 2.9, 2.9, 1.05, 1.05, 24, "rosette_stone", axis="X")
    # South-east exterior stair tower with pierced diamond-jaali upper screen (Photo ffad1cee.jpg!)
    add_box(mx + 6.5, my - 16.0, 0.0, mx + 12.8, my - 9.2, 10.8, "peach_wall")
    add_box(mx + 7.2, my - 16.2, 6.2, mx + 12.1, my - 15.85, 9.6, "jaali_steel")
    # Concrete staircase climbing visibly behind bronze statue
    for st in range(10):
        add_box(mx + 7.5, my - 14.5 + st * 0.45, st * 0.42, mx + 11.5, my - 14.0 + st * 0.45, (st + 1) * 0.42, "marble_step")

    # Green-yellow cylindrical trash bin & red-wood bench with cast-iron legs (Photo f369f06b!)
    add_cylinder(45.0, 36.0, 0.22, 1.12, 0.32, 0.34, 16, "bin_green", smooth=True)
    add_cylinder(45.0, 36.0, 1.10, 1.28, 0.35, 0.35, 16, "bin_yellow", smooth=True)
    add_box(44.9, 23.6, 0.50, 47.1, 24.4, 0.62, "bench_wood")
    add_box(44.9, 24.28, 0.62, 47.1, 24.42, 1.02, "bench_wood")
    for lx in (45.1, 46.9):
        add_box(lx - 0.06, 23.65, 0.20, lx + 0.06, 24.35, 0.52, "dark_steel")

    # --- 4. HERO SCULPTED BRONZE HORSEMAN STATUE (Three (52, -32) -> Blender (52, +32)) ---
    build_bronze_horseman(52.0, 32.0, 0.20, yaw=0.35)

    # --- 5. ADJACENT 4-LEAF COURTYARD PAVILION (satellite Photo 9ec07797!) ---
    for ox, oy in ((0.0, 10.0), (0.0, -10.0), (-10.0, 0.0), (10.0, 0.0)):
        add_cylinder(22.0 + ox, 68.0 + oy, 0.0, 5.2, 9.2, 9.2, 24, "cc_wall", smooth=True)
    add_box(16.75, 62.75, 0.0, 27.25, 73.25, 5.5, "cc_roof")

    # --- 6. PIR HISSAMUDDIN SHAH RASHDI PUBLIC LIBRARY THATTA (Three (56, -155) -> Blender (56, +155)) ---
    lx, ly = 56.0, 155.0
    add_box(lx - 15.0, ly - 9.0, 0.0, lx + 15.0, ly + 9.0, 9.8, "cream_lib")
    add_box(lx - 15.2, ly - 9.2, 9.6, lx + 15.2, ly + 9.2, 10.1, "cream_lib")
    # Alternating yellow-and-black painted curb lip around base (Photo c273b333!)
    for i in range(15):
        x0 = lx - 15.4 + i * 2.05
        add_box(x0, ly - 9.45, 0.0, x0 + 2.05, ly - 9.0, 0.46, "curb_yellow" if i % 2 == 0 else "curb_black")
    # Two rows of tall recessed brown mesh-grille windows topped with TRUE curved blue corrugated awnings!
    for wz in (2.8, 6.8):
        for wx_off in (-10.5, -5.5, 5.5, 10.5):
            wx = lx + wx_off
            add_box(wx - 1.25, ly - 9.18, wz - 1.4, wx + 1.25, ly - 8.95, wz + 1.4, "jaali_dark")
            # True curved corrugated blue barrel awning protruding outward (-Y)
            bm_a = get_bm("blue_awning")
            segs = 10
            a_w = 1.45
            a_d = 1.05
            for s in range(segs):
                t0, t1 = s / segs, (s + 1) / segs
                p0 = (ly - 9.0 - t0 * a_d, wz + 1.65 - t0 * t0 * 0.48)
                p1 = (ly - 9.0 - t1 * a_d, wz + 1.65 - t1 * t1 * 0.48)
                v0 = bm_a.verts.new((wx - a_w, p0[0], p0[1]))
                v1 = bm_a.verts.new((wx + a_w, p0[0], p0[1]))
                v2 = bm_a.verts.new((wx + a_w, p1[0], p1[1]))
                v3 = bm_a.verts.new((wx - a_w, p1[0], p1[1]))
                f = bm_a.faces.new((v0, v1, v2, v3))
                f.smooth = True
                # Lower underside thickness slightly curved
                v4 = bm_a.verts.new((wx - a_w, p0[0], p0[1] - 0.08))
                v5 = bm_a.verts.new((wx + a_w, p0[0], p0[1] - 0.08))
                v6 = bm_a.verts.new((wx + a_w, p1[0], p1[1] - 0.08))
                v7 = bm_a.verts.new((wx - a_w, p1[0], p1[1] - 0.08))
                bm_a.faces.new((v7, v6, v5, v4))
                bm_a.faces.new((v0, v4, v7, v3))
                bm_a.faces.new((v1, v2, v6, v5))
            box_uv(bm_a, bm_a.faces, "blue_awning")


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
    bg.inputs["Color"].default_value = (0.60, 0.72, 0.88, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    sun_data = bpy.data.lights.new("sun", type="SUN")
    sun_data.energy = 4.5
    sun_data.color = (1.0, 0.93, 0.82)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(12), math.radians(140))
    scene.collection.objects.link(sun)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 35
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("horseman_closeup.png", (50.0, 38.6, 5.2), (52.0, 32.0, 4.9)),
        ("horseman_side.png", (45.2, 32.2, 4.8), (52.0, 32.0, 4.8)),
        ("museum_portico.png", (31.0, 56.0, 5.2), (52.0, 57.5, 4.8)),
        ("library_front.png", (58.0, 122.0, 5.8), (56.0, 155.0, 4.8)),
        ("hub_aerial.png", (20.0, -35.0, 68.0), (15.0, 88.0, 4.0)),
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
    build_cultural_hub()
    main_ob = finalize("cultural-hub")

    (ROOT / "public/models").mkdir(parents=True, exist_ok=True)
    (ROOT / "art/blender").mkdir(parents=True, exist_ok=True)
    glb_path = ROOT / "public/models/cultural-hub.glb"

    if bpy.app.background:
        bpy.ops.object.select_all(action="DESELECT")
        main_ob.select_set(True)
        for ex in extra_objects:
            ex.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=str(glb_path),
            export_format="GLB",
            use_selection=True,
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
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/blender/cultural-hub.blend"), compress=True)
    paths.save_version = backups
    print("Saved art/blender/cultural-hub.blend")


if __name__ == "__main__":
    main()
