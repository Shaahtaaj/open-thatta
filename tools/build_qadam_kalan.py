"""Model Qadam Gah Mola Ali Makli Thatta and Kalan Kot Fort (Tughlaqabad) in Blender.

Exports 2 separate optimized GLB files matching exact coordinates from src/thatta-landmarks.ts
(Blender (+X, -Z, +Y) -> Three.js (+X, +Y, +Z) after export_yup=True):
  1. public/models/qadam-gah.glb  — Qadam Gah Mola Ali shrine, black-plaque wall, balustrade,
     cupola, double entrance portal, open red doors, alam lattice tower, marble courtyard,
     sandstone jaali fence, lantern kiosk, sky-blue kashi golden-domed shrine, corrugated canopy,
     and Madarsa Imam Mehdi south annex.
  2. public/models/kalan-kot.glb  — Kalan Kot Fort plateau ruins: roofless burnt-brick mosque
     with pointed pishtaq, flanking ruined towers, recessed mihrab + scalloped hood, faded kashi
     dado traces, carved stepped sandstone minbar, sunken brick water tank (kund), crumbling
     curtain walls, rounded bastions & brick rubble mounds.

Also saves art/blender/qadam-kalan.blend.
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

# (base_hex, tex_key, roughness, metallic, uv_scale_m)
SURFACES = {
    # Qadam Gah Mola Ali
    "qg_plaque_wall":  ("#f2efe8", "qg_plaque_wall", 0.72, 0.00, 4.0),
    "qg_white":        ("#f2efe8", None,             0.62, 0.00, 1.0),
    "qg_marble":       ("#ebe6da", "qg_marble",      0.24, 0.06, 4.0),
    "qg_kashi":        ("#ffffff", "qg_kashi",       0.26, 0.08, 2.0),
    "qg_niche":        ("#9fc2d6", None,             0.44, 0.06, 1.0),
    "qg_gold":         ("#e3b53c", None,             0.20, 0.90, 1.0),
    "qg_black_gran":   ("#181b1e", "qg_black_gran",  0.18, 0.14, 2.4),
    "qg_raw_conc":     ("#aba497", "qg_raw_conc",    0.90, 0.00, 3.0),
    "qg_red_door":     ("#912c24", None,             0.54, 0.18, 1.0),
    "qg_green_tile":   ("#1c6e46", None,             0.32, 0.08, 1.0),
    "qg_rosette":      ("#cfa058", "qg_rosette",     0.80, 0.00, 2.2),
    "qg_steel":        ("#5c6369", None,             0.46, 0.72, 1.0),
    "qg_canopy":       ("#808589", "qg_canopy",      0.52, 0.55, 2.4),
    "qg_banner_blk":   ("#141619", None,             0.90, 0.00, 1.0),
    "qg_flag_red":     ("#b52724", None,             0.84, 0.00, 1.0),
    "qg_dark_void":    ("#181311", None,             0.98, 0.00, 1.0),
    "qg_madarsa":      ("#e3dccd", "qg_raw_conc",    0.84, 0.00, 4.0),
    # Kalan Kot Fort
    "kk_old_brick":    ("#b99672", "kk_old_brick",   0.94, 0.00, 3.4),
    "kk_rubble":       ("#9a7452", "kk_rubble",      0.98, 0.00, 2.8),
    "kk_faded_dado":   ("#bca486", "kk_faded_dado",  0.88, 0.00, 2.6),
    "kk_minbar":       ("#e0c697", None,             0.84, 0.00, 1.0),
    "kk_dirt":         ("#c2a882", "kk_dirt",        0.96, 0.00, 6.0),
    "kk_scrub":        ("#4b752c", None,             0.94, 0.00, 1.0),
    "kk_dry_scrub":    ("#867a48", None,             0.96, 0.00, 1.0),
    "kk_dark_arch":    ("#3d2f23", None,             0.98, 0.00, 1.0),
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
    rng = np.random.default_rng(1649)
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    imgs = {}

    def stain(scale_px: int, strength: float) -> np.ndarray:
        return 1.0 + (blur_2d(rng.random((n, n)).astype(np.float32), scale_px) - 0.5) * strength

    # Qadam Gah double-row black cusped arched plaque wall with white marble nameplates (Photo 6eb0adcb!)
    pw = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#f0ece4")
    for r in range(2):
        y0 = 0.07 + r * 0.48
        y1 = y0 + 0.39
        for c in range(4):
            cx = (c + 0.5) / 4.0
            hw = 0.088
            inside_rect = (np.abs(xx - cx) < hw) & (yy > y0 + 0.08) & (yy < y1)
            arch_top = (yy <= y0 + 0.08) & (yy > y0) & (np.abs(xx - cx) < hw * np.sqrt(np.clip((yy - y0) / 0.08, 0, 1)))
            pw = np.where((inside_rect | arch_top)[..., None], hex_rgb("#16181c"), pw)
            if r == 0:
                plate = (np.abs(xx - cx) < 0.055) & (yy > y0 + 0.14) & (yy < y0 + 0.24)
                pw = np.where(plate[..., None], hex_rgb("#ece9e1"), pw)
    imgs["qg_plaque_wall"] = make_image("qg_plaque_wall", pw * stain(18, 0.08)[..., None])

    # Polished cream marble courtyard tiles
    mb = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#e8e2d5")
    mj = ((xx * 8) % 1.0 < 0.025) | ((yy * 8) % 1.0 < 0.025)
    imgs["qg_marble"] = make_image("qg_marble", np.where(mj[..., None], hex_rgb("#c7bfb0"), mb) * stain(16, 0.14)[..., None])

    # Sky-blue & white kashi shrine tiles (Photo 3548a9a1!)
    qk = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#3e84b2")
    tx = (xx * 10) % 1.0 - 0.5
    ty = (yy * 10) % 1.0 - 0.5
    m = np.abs(tx) + np.abs(ty)
    qk = np.where((m < 0.42)[..., None], hex_rgb("#68add6"), qk)
    qk = np.where((np.abs(m - 0.42) < 0.04)[..., None], hex_rgb("#f0eee8"), qk)
    qk = np.where((m < 0.16)[..., None], hex_rgb("#f0eee8"), qk)
    qk = np.where((m < 0.09)[..., None], hex_rgb("#26608f"), qk)
    imgs["qg_kashi"] = make_image("qg_kashi", qk * stain(12, 0.10)[..., None])

    # Black granite flecked frame
    sp = (rng.random((n, n, 1)).astype(np.float32) > 0.94) * 0.18
    imgs["qg_black_gran"] = make_image("qg_black_gran", np.clip(hex_rgb("#191d20")[None, None, :] + sp, 0.0, 1.0))

    # Raw weathered concrete / plaster
    imgs["qg_raw_conc"] = make_image("qg_raw_conc", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#aaa396")) * stain(14, 0.24)[..., None])

    # Carved sandstone jaali fence rosettes
    rs = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#cfa058")
    rx, ry = (xx * 6) % 1.0 - 0.5, (yy * 6) % 1.0 - 0.5
    rr = np.sqrt(rx * rx + ry * ry)
    gr = (np.abs(rr - 0.34) < 0.045) | (rr < 0.12) | (np.abs(rx) > 0.46) | (np.abs(ry) > 0.46)
    imgs["qg_rosette"] = make_image("qg_rosette", np.where(gr[..., None], hex_rgb("#825c28"), rs))

    # Corrugated metal canopy ribs
    rib = 0.80 + 0.20 * np.cos(xx * math.tau * 30.0)
    imgs["qg_canopy"] = make_image("qg_canopy", hex_rgb("#858a8e")[None, None, :] * rib[..., None])

    # Kalan Kot thin ancient burnt brick courses
    r_k = np.floor(yy * 40).astype(np.int32)
    off = (r_k % 2) * 0.5
    mk = ((yy * 40) % 1.0 < 0.18) | (((xx * 12 + off) % 1.0) < 0.03)
    tone = (rng.random((40, 12)).astype(np.float32) - 0.5) * 0.24
    bk = hex_rgb("#b8916b")[None, None, :] * (1.0 + tone[r_k % 40, np.floor((xx * 12 + off) % 12).astype(np.int32)][..., None])
    imgs["kk_old_brick"] = make_image("kk_old_brick", np.where(mk[..., None], hex_rgb("#cdbca2"), bk) * stain(12, 0.26)[..., None])

    # Rough tumbled rubble brick
    rn = blur_2d(rng.random((n, n)).astype(np.float32), 4)
    rb = hex_rgb("#9a7452")[None, None, :] * (0.72 + 0.56 * rn[..., None])
    imgs["kk_rubble"] = make_image("kk_rubble", np.clip(rb, 0.0, 1.0))

    # Flaking faded blue kashi dado traces inside Kalan Kot mosque mihrab
    fd = imgs["kk_old_brick"].pixels[:]
    arr_fd = np.array(fd, dtype=np.float32).reshape((n, n, 4))[:, :, :3]
    flake = blur_2d(rng.random((n, n)).astype(np.float32), 14) > 0.44
    band = (yy < 0.62) & flake
    tx2, ty2 = (xx * 12) % 1.0 - 0.5, (yy * 12) % 1.0 - 0.5
    tile_blue = np.where((np.abs(tx2) + np.abs(ty2) < 0.18)[..., None], hex_rgb("#ded8ca"), hex_rgb("#547399"))
    imgs["kk_faded_dado"] = make_image("kk_faded_dado", np.where(band[..., None], tile_blue, arr_fd))

    # Dusty plateau dirt
    imgs["kk_dirt"] = make_image("kk_dirt", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#c2a882")) * stain(16, 0.24)[..., None])
    return imgs


def get_bm(mat: str) -> bmesh.types.BMesh:
    if mat not in drawn:
        bm = bmesh.new()
        bm.loops.layers.uv.new("UVMap")
        drawn[mat] = bm
    return drawn[mat]


def box_uv(bm: bmesh.types.BMesh, faces, mat: str):
    uv_l = bm.loops.layers.uv.verify()
    scale = SURFACES[mat][4]
    for f in faces:
        f.normal_update()
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            co = l.vert.co
            if az >= ax and az >= ay:
                l[uv_l].uv = (co.x / scale, co.y / scale)
            elif ax >= ay:
                l[uv_l].uv = (co.y / scale, co.z / scale)
            else:
                l[uv_l].uv = (co.x / scale, co.z / scale)


def add_box(x0, y0, z0, x1, y1, z1, mat: str, rot_z: float = 0.0, rot_y: float = 0.0):
    bm = get_bm(mat)
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    if sx <= 0 or sy <= 0 or sz <= 0:
        return
    c = Vector(((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5))
    xf = Matrix.Translation(c) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Rotation(rot_y, 4, "Y") @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    box_uv(bm, list({f for v in res["verts"] for f in v.link_faces}), mat)


def add_cylinder(x, y, z0, z1, r_bot, r_top, segs, mat: str, smooth: bool = False):
    bm = get_bm(mat)
    h = z1 - z0
    if h <= 0:
        return
    xf = Matrix.Translation((x, y, z0 + h * 0.5))
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h, matrix=xf)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.normal_update()
        if smooth and abs(f.normal.z) < 0.7:
            f.smooth = True
    box_uv(bm, faces, mat)


def add_dome(x, y, z, r, mat: str, finial_mat: str | None = None, finial_h: float = 0.0, segs: int = 28, rings: int = 14):
    bm = get_bm(mat)
    grid = []
    for i in range(rings + 1):
        t = i / rings
        ang = t * math.pi * 0.5
        bulge = 1.0 + 0.07 * math.sin(t * math.pi)
        rr = max(0.02, math.cos(ang) * r * bulge)
        zz = z + math.sin(ang) * r * 0.88 + (t - 0.7) * r * 0.35 if t > 0.7 else z + math.sin(ang) * r * 0.88
        grid.append([bm.verts.new((x + math.cos(s / segs * math.tau) * rr, y + math.sin(s / segs * math.tau) * rr, zz)) for s in range(segs)])
    for i in range(rings):
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((grid[i][s], grid[i][sn], grid[i + 1][sn], grid[i + 1][s]))
            f.smooth = True
    top_z = z + r * 0.985
    if finial_mat and finial_h > 0:
        add_cylinder(x, y, top_z - 0.1, top_z + finial_h, 0.14, 0.04, 8, finial_mat, smooth=True)


def add_arched_wall(cx, cy, yaw, width, z0, height, thick, arch_w, arch_h, mat: str, segs: int = 10):
    ca, sa = math.cos(yaw), math.sin(yaw)
    hw, ht = width * 0.5, thick * 0.5
    bm = get_bm(mat)
    sz = arch_h * 0.58
    arch = [(-arch_w * 0.5, 0.0), (-arch_w * 0.5, sz)]
    for i in range(1, segs + 1):
        t = i / segs
        u = (1 - t) ** 2 * (-arch_w * 0.5) + 2 * (1 - t) * t * (-arch_w * 0.36)
        z = (1 - t) ** 2 * sz + 2 * (1 - t) * t * (arch_h * 0.90) + t ** 2 * arch_h
        arch.append((u, z))
    for i in range(1, segs + 1):
        t = i / segs
        u = 2 * (1 - t) * t * (arch_w * 0.36) + t ** 2 * (arch_w * 0.5)
        z = (1 - t) ** 2 * arch_h + 2 * (1 - t) * t * (arch_h * 0.90) + t ** 2 * sz
        arch.append((u, z))
    arch.append((arch_w * 0.5, 0.0))
    ring = [(-hw, 0.0)] + arch + [(hw, 0.0), (hw, height), (-hw, height)]
    tris = tessellate_polygon([[Vector((u, z, 0.0)) for u, z in ring]])
    to_w = lambda u, d, z: Vector((cx + u * ca - d * sa, cy + u * sa + d * ca, z))
    new_faces = []
    for side in (-1.0, 1.0):
        verts = [bm.verts.new(to_w(u, side * ht, z0 + z)) for u, z in ring]
        for i0, i1, i2 in tris:
            vs = (verts[i0], verts[i1], verts[i2]) if side > 0 else (verts[i2], verts[i1], verts[i0])
            try:
                new_faces.append(bm.faces.new(vs))
            except ValueError:
                pass
    fb = [bm.verts.new(to_w(u, -ht, z0 + z)) for u, z in ring]
    ff = [bm.verts.new(to_w(u, ht, z0 + z)) for u, z in ring]
    for i in range(len(ring)):
        j = (i + 1) % len(ring)
        try:
            new_faces.append(bm.faces.new((fb[i], fb[j], ff[j], ff[i])))
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=list({v for f in new_faces for v in f.verts}), dist=1e-4)
    new_faces = [f for f in new_faces if f.is_valid]
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)
    box_uv(bm, new_faces, mat)


# --- 1. QADAM GAH MOLA ALI MAKLI THATTA (Three y = -z, front entrance faces -Y!) -----------

def build_qadam_gah():
    # Polished cream marble courtyard floor (34m x 30m)
    add_box(-17.0, -14.5, -0.3, 17.0, 14.5, 0.22, "qg_marble")
    # Back & side whitewashed perimeter walls + crenellated parapet teeth
    add_box(-17.0, 14.1, 0.0, 17.0, 14.7, 3.85, "qg_white")
    add_box(-17.3, -14.5, 0.0, -16.7, 14.5, 3.85, "qg_white")
    add_box(16.7, -14.5, 0.0, 17.3, 14.5, 3.85, "qg_white")

    # Iconic front double-row BLACK CUSPED ARCHED PLAQUE WALL (Three z = +14 -> Blender y = -14!)
    for sx_lo, sx_hi in ((-16.8, -3.25), (3.25, 16.8)):
        add_box(sx_lo, -14.3, 0.0, sx_hi, -13.7, 3.7, "qg_plaque_wall")
        # Turned white balustrade railing along top of plaque wall (Photo 6eb0adcb!)
        add_box(sx_lo, -14.25, 4.72, sx_hi, -13.75, 4.92, "qg_white")
        for bx in np.arange(sx_lo + 0.4, sx_hi - 0.3, 0.65):
            add_cylinder(float(bx), -14.0, 3.7, 4.72, 0.09, 0.11, 8, "qg_white", smooth=True)

    # NW corner white domed cupola (gumbadi)
    add_cylinder(-16.1, -13.7, 3.7, 5.1, 1.55, 1.45, 8, "qg_white")
    add_dome(-16.1, -13.7, 5.05, 1.35, "qg_white", "qg_white", 0.85, segs=20)

    # Double-layered entrance gateway: inner black-granite frame + outer raw-concrete scalloped portal + open red doors!
    for side in (-1.0, 1.0):
        add_box(side * 2.55 - 0.68, -14.45, 0.0, side * 2.55 + 0.68, -13.55, 6.2, "qg_black_gran")
    add_box(-3.23, -14.46, 3.7, 3.23, -13.54, 6.25, "qg_black_gran")
    # Outer raw-concrete scalloped arch portal
    add_arched_wall(0.0, -15.85, 0.0, 5.9, 0.0, 5.4, 1.15, 4.1, 4.3, "qg_raw_conc", segs=10)
    # Open red painted steel doors swung outward invitingly (Photo e5d886b7!)
    add_box(-2.35, -16.62, 0.0, -0.35, -16.48, 2.8, "qg_red_door", rot_z=-0.55)
    add_box(1.05, -16.72, 0.0, 3.05, -16.58, 2.8, "qg_red_door", rot_z=1.15)

    # Roadside solar streetlight pole (shifted right to keep gate header clear) + green-tiled grave in front of wall
    add_cylinder(4.8, -16.8, 0.0, 8.6, 0.12, 0.08, 8, "qg_steel")
    add_box(4.32, -17.12, 8.6, 5.28, -16.48, 8.75, "qg_black_gran")
    add_box(7.5, -20.6, 0.0, 9.7, -17.0, 0.85, "qg_green_tile", rot_z=0.25)
    add_box(8.05, -20.05, 0.85, 9.15, -17.55, 1.32, "qg_green_tile", rot_z=0.25)

    # Tall lattice steel ALAM mast tower with fluttering black banner
    for mx_off in (-0.32, 0.32):
        add_cylinder(12.2 + mx_off, -12.2, 0.0, 17.5, 0.12, 0.08, 6, "qg_steel")
    for r in range(1, 14):
        add_box(11.86, -12.24, r * 1.2, 12.54, -12.16, r * 1.2 + 0.07, "qg_steel")
    add_box(12.14, -14.55, 10.7, 12.26, -12.25, 16.9, "qg_banner_blk")

    # Standing black marble info board inside left courtyard corner
    add_box(-15.2, -9.9, 0.22, -12.4, -9.7, 0.65, "qg_black_gran")
    add_box(-15.2, -9.88, 0.65, -12.4, -9.72, 2.55, "qg_black_gran")

    # --- Main Shrine Marble Platform & Golden-Domed Sky-Blue Kashi Chamber (Photo 3548a9a1!) ---
    add_box(-6.8, -6.1, 0.0, 6.8, 6.1, 1.28, "qg_white")
    for st in range(4):
        add_box(-1.5, -7.45 + st * 0.38, 0.18 + st * 0.28, 1.5, -6.1, 0.48 + st * 0.28, "qg_white")
    # Carved yellow sandstone jaali balustrade fence ringing marble platform
    for side in (-1.0, 1.0):
        add_box(side * 4.1 - 2.45, -6.09, 1.28, side * 4.1 + 2.45, -5.81, 2.20, "qg_rosette")
        add_box(side * 6.65 - 0.14, -6.0, 1.28, side * 6.65 + 0.14, 6.0, 2.20, "qg_rosette")
    add_box(-6.8, 5.81, 1.28, 6.8, 6.09, 2.20, "qg_rosette")

    # White-and-black octagonal lantern kiosk beside front steps with gold dome
    add_cylinder(-2.55, -7.55, 0.22, 2.22, 0.72, 0.64, 8, "qg_white")
    for p in range(4):
        a = (p / 4.0) * math.tau + math.pi * 0.25
        add_cylinder(-2.55 + math.cos(a) * 0.42, -7.55 + math.sin(a) * 0.42, 2.22, 3.45, 0.08, 0.08, 8, "qg_black_gran")
    add_dome(-2.55, -7.55, 3.42, 0.58, "qg_gold", "qg_gold", 0.62, segs=18)

    # Main sky-blue & white kashi shrine chamber (with recessed pointed arch front & 2x2 niches!)
    add_box(-4.4, -4.4, 1.28, 4.4, 4.4, 7.65, "qg_kashi")
    add_arched_wall(0.0, -4.45, 0.0, 9.0, 1.28, 6.42, 0.55, 3.1, 4.35, "qg_kashi", segs=10)
    add_box(-1.6, -4.3, 1.28, 1.6, -3.9, 5.5, "qg_gold")
    add_box(-1.1, -4.25, 1.28, 1.1, -3.85, 4.5, "qg_dark_void")
    for sx in (-3.0, 3.0):
        for nz in (2.75, 5.25):
            add_box(sx - 0.82, -4.82, nz - 0.94, sx + 0.82, -4.64, nz + 0.94, "qg_white")
            add_box(sx - 0.68, -4.86, nz - 0.82, sx + 0.68, -4.62, nz + 0.62, "qg_niche")
            add_box(sx - 0.44, -4.89, nz - 0.80, sx + 0.44, -4.60, nz + 0.34, "qg_dark_void")
    # Stepped sawtooth crenelated parapet + 4 corner gold domes + octagonal drum + GOLDEN MAIN DOME!
    add_box(-4.72, -4.72, 7.62, 4.72, 4.72, 8.20, "qg_kashi")
    for tx in np.arange(-4.4, 4.5, 1.1):
        add_box(float(tx) - 0.2, -4.82, 8.2, float(tx) + 0.2, -4.52, 8.65, "qg_white")
        add_box(float(tx) - 0.2, 4.52, 8.2, float(tx) + 0.2, 4.82, 8.65, "qg_white")
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_dome(sx * 3.3, sy * 3.3, 8.18, 0.92, "qg_gold", "qg_gold", 0.48, segs=16)
    add_cylinder(0.0, 0.0, 8.18, 10.65, 3.35, 3.25, 8, "qg_kashi")
    add_dome(0.0, 0.0, 10.60, 3.22, "qg_gold", "qg_gold", 1.35, segs=32, rings=16)
    # Fluttering red banner beside main golden dome
    add_cylinder(0.2, 0.0, 14.3, 16.0, 0.05, 0.04, 6, "qg_steel")
    add_box(0.2, -0.05, 14.9, 1.45, 0.05, 15.85, "qg_flag_red")

    # Corrugated sun canopy on slender poles on right side of courtyard (Photo 3548a9a1!)
    add_box(7.2, -4.6, 4.55, 15.8, 7.4, 4.75, "qg_canopy", rot_y=0.06)
    for px in (7.6, 15.4):
        for py in (-4.2, 7.0):
            add_cylinder(px, py, 0.22, 4.60, 0.07, 0.07, 8, "qg_black_gran")

    # Madarsa Imam Mehdi south annex (matching satellite Photo 18ce65a6!)
    add_box(17.5, -13.0, 0.0, 30.5, 4.5, 4.2, "qg_madarsa")
    add_box(17.3, -13.2, 4.1, 30.7, 4.7, 4.4, "qg_white")


def add_rubble_mound(cx, cy, z0, rx, ry, rz, mat: str, seed: float = 0.0, segs: int = 12, rings: int = 5):
    bm = get_bm(mat)
    grid = []
    for i in range(rings + 1):
        t = i / rings
        ang = t * math.pi * 0.5
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            n = 0.90 + 0.14 * math.sin(a * 3.0 + seed) * math.cos(t * 2.0 - seed) + 0.07 * math.sin(a * 5.0 - seed * 1.3)
            rr = max(0.08, math.cos(ang) * n)
            vx = cx + math.cos(a) * rx * rr
            vy = cy + math.sin(a) * ry * rr
            vz = z0 + math.sin(ang) * rz * (0.92 + 0.10 * math.cos(a * 2.0 + seed))
            ring.append(bm.verts.new((vx, vy, vz)))
        grid.append(ring)
    faces = []
    for i in range(rings):
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((grid[i][s], grid[i][sn], grid[i + 1][sn], grid[i + 1][s]))
            f.smooth = True
            faces.append(f)
    faces.append(bm.faces.new(grid[rings]))
    faces.append(bm.faces.new(grid[0][::-1]))
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    box_uv(bm, faces, mat)


# --- 2. KALAN KOT FORT (Tughlaqabad 14th–16th c. brick ruins!) ------------------------------

def build_kalan_kot():
    # Weathered earthen courtyard plateau mound
    add_cylinder(0.0, 0.0, -0.8, 0.22, 68.0, 62.0, 28, "kk_dirt")

    # Crumbling perimeter curtain wall segments & stepped ruined bastions around plateau
    bastions = [(-38, -28), (-10, -40), (26, -34), (44, -6), (34, 30), (4, 42), (-32, 34), (-46, 4)]
    for i, (bx, by) in enumerate(bastions):
        nx, ny = bastions[(i + 1) % len(bastions)]
        h_b = 4.6 + (i % 3) * 0.9
        add_cylinder(bx, by, -0.4, h_b - 0.8, 4.8, 3.9, 12, "kk_old_brick")
        # Irregular stepped ruined brick crown + tumbled masonry skirt instead of flat lid!
        add_rubble_mound(bx, by, h_b - 1.2, 3.9, 3.7, 1.7, "kk_old_brick", seed=i * 1.7 + 0.4, segs=10, rings=4)
        add_rubble_mound(bx, by, -0.2, 6.2, 5.8, 1.65, "kk_rubble", seed=i * 2.3, segs=10, rings=4)
        dx, dy = nx - bx, ny - by
        L = math.hypot(dx, dy)
        yaw = math.atan2(dy, dx)
        # Skip one south gap for entrance path
        if i != 0:
            bm = get_bm("kk_old_brick")
            ca, sa = math.cos(yaw), math.sin(yaw)
            ht = 1.35
            wh_base = 3.2 + (i % 2) * 0.8
            segs_w = 5
            for k_seg in range(segs_w):
                u0 = -L * 0.5 + 2.6 + (L - 5.2) * (k_seg / segs_w)
                u1 = -L * 0.5 + 2.6 + (L - 5.2) * ((k_seg + 1) / segs_w)
                wh = wh_base + 0.75 * math.sin(i * 1.9 + k_seg * 1.7)
                cx_s = (bx + nx) * 0.5
                cy_s = (by + ny) * 0.5
                pts = [(u0, -ht), (u1, -ht), (u1, ht), (u0, ht)]
                vb = [bm.verts.new((cx_s + u * ca - v * sa, cy_s + u * sa + v * ca, -0.4)) for u, v in pts]
                vt = [bm.verts.new((cx_s + u * ca - v * sa, cy_s + u * sa + v * ca, wh)) for u, v in pts]
                fs = [bm.faces.new((vb[3], vb[2], vb[1], vb[0])), bm.faces.new((vt[0], vt[1], vt[2], vt[3]))]
                for k in range(4):
                    kn = (k + 1) % 4
                    fs.append(bm.faces.new((vb[k], vb[kn], vt[kn], vt[k])))
                box_uv(bm, fs, "kk_old_brick")

    # Iconic 16th c. roofless burnt-brick mosque centered on plateau!
    mx, my = -4.0, 2.0
    add_box(mx - 14.5, my - 11.5, 0.0, mx + 14.5, my + 11.5, 0.55, "kk_dirt")
    # Towering front pointed-arch pishtaq wall (roofless silhouette!)
    add_arched_wall(mx + 11.8, my, math.pi * 0.5, 13.0, 0.5, 9.2, 2.3, 6.4, 7.2, "kk_old_brick", segs=12)
    # Massive stepped crumbling flanking masonry masses + broad talus rubble slopes (exact Photo 2!)
    for sy in (-1.0, 1.0):
        # Wide stepped outer masonry block
        add_box(mx + 9.2, my + sy * 8.6 - 3.6, 0.4, mx + 13.6, my + sy * 8.6 + 3.6, 10.2 if sy > 0 else 9.6, "kk_old_brick")
        add_box(mx + 9.8, my + sy * 8.8 - 2.6, 9.5, mx + 13.0, my + sy * 8.8 + 2.6, 11.4 if sy > 0 else 10.7, "kk_rubble")
        add_rubble_mound(mx + 11.4, my + sy * 8.8, 10.2 if sy > 0 else 9.6, 3.6, 3.2, 2.4, "kk_rubble", seed=sy * 1.4, segs=10, rings=5)
        # Flared tumbled brick talus slopes hugging the outer flanks
        add_rubble_mound(mx + 11.0, my + sy * 13.4, 0.1, 4.8, 5.2, 4.8, "kk_rubble", seed=sy * 2.7 + 1.0, segs=10, rings=5)
        add_rubble_mound(mx + 6.5, my + sy * 14.2, 0.1, 4.2, 3.8, 2.6, "kk_rubble", seed=sy * 3.1, segs=9, rings=4)
        # Lower front side brick wing wall extending past flank
        add_box(mx + 10.4, my + sy * 14.5 - 3.2, 0.3, mx + 12.2, my + sy * 14.5 + 3.2, 4.3 if sy > 0 else 3.8, "kk_old_brick")
        # Inner chamber ruined arched side wall with flaking blue kashi dado!
        add_arched_wall(mx - 0.5, my + sy * 9.8, 0.0, 17.5, 0.5, 7.6, 1.9, 5.6, 5.9, "kk_old_brick", segs=10)
        add_box(mx - 8.2, my + sy * 8.82 - 0.1, 0.55, mx + 7.2, my + sy * 8.82 + 0.1, 2.9, "kk_faded_dado")
        add_rubble_mound(mx - 2.0, my + sy * 9.8, 7.0, 4.5, 1.5, 1.9, "kk_rubble", seed=sy + 4.2, segs=9, rings=4)

    # Rear qibla wall with TRUE pointed-arch mihrab opening, deep recessed niche, scalloped hood & fading kashi dado!
    add_arched_wall(mx - 10.8, my, math.pi * 0.5, 20.6, 0.5, 9.4, 2.2, 4.4, 6.2, "kk_old_brick", segs=12)
    add_box(mx - 12.6, my - 2.9, 0.5, mx - 11.7, my + 2.9, 7.2, "kk_dark_arch")
    add_box(mx - 9.72, my - 9.4, 0.55, mx - 9.54, my + 9.4, 2.85, "kk_faded_dado")
    # Pale carved sandstone scalloped hood inside mihrab arch
    add_dome(mx - 10.95, my, 4.85, 1.95, "kk_minbar", segs=14, rings=7)
    # Carved stepped sandstone MINBAR beside mihrab (authentic historic detail!)
    for st in range(5):
        add_box(mx - 9.4 + st * 0.58, my + 3.0, 0.55, mx - 8.8 + st * 0.58, my + 4.75, 0.55 + (5 - st) * 0.48, "kk_minbar")
    # Fallen carved sandstone blocks & rubble heaps around mosque (organic scrub added in Three.js!)
    for fx, fy, ry in ((-6.8, -3.5, 0.5), (-5.5, -4.6, -0.3), (-3.2, 5.2, 0.8)):
        add_box(mx + fx - 0.45, my + fy - 0.35, 0.55, mx + fx + 0.45, my + fy + 0.35, 1.05, "kk_minbar", rot_z=ry)
    for rx, ry, rxy, rz in ((-15, -7, 3.2, 1.8), (6, -13, 2.6, 1.5), (-9, 13, 2.5, 1.4), (3, 13, 2.2, 1.2)):
        add_rubble_mound(mx + rx, my + ry, 0.2, rxy, rxy * 0.85, rz, "kk_rubble", seed=rx * 0.3 + ry * 0.2, segs=9, rings=4)

    # Sunken brick water tank (kund) lined with retaining walls (organic bushes placed inside by Three.js!)
    kx_t, ky_t = 24.0, 1.5
    for s in (-1.0, 1.0):
        add_box(kx_t - 11.0, ky_t + s * 8.6 - 0.7, -1.6, kx_t + 11.0, ky_t + s * 8.6 + 0.7, 0.75, "kk_old_brick")
        add_box(kx_t + s * 10.6 - 0.7, ky_t - 9.0, -1.6, kx_t + s * 10.6 + 0.7, ky_t + 9.0, 0.75, "kk_old_brick")
    add_box(kx_t - 9.9, ky_t - 7.9, -1.6, kx_t + 9.9, ky_t + 7.9, -0.95, "kk_dirt")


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
    print(f"  {name:14s}: {tris:6d} triangles, {len(slots):2d} materials")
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
    bg.inputs["Color"].default_value = (0.58, 0.72, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 0.85
    sun_data = bpy.data.lights.new("sun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.93, 0.82)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(10), math.radians(145))
    scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 30
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    shots = [
        ("qadam_gah.png", "qadam-gah", (16.0, -40.0, 15.0), (-1.0, 0.0, 6.2)),
        ("kalan_kot.png", "kalan-kot", (44.0, -46.0, 22.0), (0.0, 2.0, 3.2)),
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
    for name, fn in (("qadam-gah", build_qadam_gah), ("kalan-kot", build_kalan_kot)):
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

    objs["kalan-kot"].location.x = 120.0
    paths = bpy.context.preferences.filepaths
    backups, paths.save_version = paths.save_version, 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/blender/qadam-kalan.blend"), compress=True)
    paths.save_version = backups
    print("Saved art/blender/qadam-kalan.blend")


if __name__ == "__main__":
    main()
