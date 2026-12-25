"""Model 5 hero Makli Necropolis monuments in Blender (Thatta, Sindh).

Exports 5 separate optimized GLB files matching exact coordinates & orientations from
src/thatta-landmarks.ts (after Blender -> glTF export_yup=True: Blender (+X, -Z, +Y) -> Three (+X, +Y, +Z)):
  1. public/models/mirza-isa-khan.glb    — Mirza Isa Khan Tarkhan II + East annex + Sultan Ibrahim tomb
  2. public/models/diwan-shurfa-khan.glb — Square brick tomb + turquoise-banded drum + 8-pillar chhatri
  3. public/models/mirza-jani-tarkhan.glb— Octagonal striped brick/kashi tomb + white zigzag drum + red chhatri
  4. public/models/jam-nizamuddin.glb    — Carved rosette honey cube + projecting jharoka + 3-arch crown + chhatri
  5. public/models/jam-mubarak-khan.glb  — Raised platform with 3 tall grey-domed pillared pavilions

Also saves art/blender/makli-tombs.blend with all 5 monuments neatly spaced for inspection.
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
    "honey_stone":      ("#c99d59", "honey_stone",      0.86, 0.00, 3.6),
    "carved_rosette":   ("#c69852", "carved_rosette",   0.82, 0.00, 3.2),
    "niche_stone":      ("#c49650", "honey_stone",      0.88, 0.00, 3.4),
    "shurfa_brick":     ("#b86245", "shurfa_brick",     0.86, 0.00, 3.0),
    "shurfa_drum":      ("#b86245", "shurfa_drum",      0.66, 0.04, 1.0),
    "striped_brick":    ("#a85942", "striped_brick",    0.78, 0.04, 2.8),
    "kashi_spandrel":   ("#ffffff", "kashi_spandrel",   0.26, 0.08, 2.2),
    "blue_strip":       ("#173b74", "blue_strip",       0.38, 0.06, 2.4),
    "zigzag_drum":      ("#dfd7c9", "zigzag_drum",      0.64, 0.00, 1.0),
    "charcoal_dome":    ("#4e5155", "charcoal_dome",    0.74, 0.00, 4.0),
    "grey_dome":        ("#8f8d87", "grey_dome",        0.74, 0.00, 3.6),
    "cream_dome":       ("#dcd4c5", "cream_dome",       0.66, 0.00, 4.0),
    "red_dome":         ("#ad553b", "red_dome",         0.80, 0.00, 3.5),
    "dark_stone":       ("#48453f", "dark_stone",       0.92, 0.00, 3.2),
    "dark_void":        ("#181311", None,               0.98, 0.00, 1.0),
    "wood_door":        ("#4a2d1b", None,               0.82, 0.00, 1.0),
    "sand_plinth":      ("#9e8b6f", "dark_stone",       0.92, 0.00, 4.0),
}

# Active collector (reset per monument)
drawn: dict[str, bmesh.types.BMesh] = {}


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


def make_image(name: str, rgb: np.ndarray) -> bpy.types.Image:
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.dstack([np.clip(rgb, 0.0, 1.0), np.ones((h, w), dtype=np.float32)])
    img.pixels.foreach_set(rgba.ravel().astype(np.float32))
    img.file_format = "JPEG"
    img.pack()
    return img


def paint_textures() -> dict[str, bpy.types.Image]:
    rng = np.random.default_rng(1640)
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    imgs = {}

    def stain(scale_px: int, strength: float) -> np.ndarray:
        return 1.0 + (blur_2d(rng.random((n, n)).astype(np.float32), scale_px) - 0.5) * strength

    def ashlar(base_hex: str, mortar_hex: str, rows: int, cols: int, var: float) -> np.ndarray:
        r = np.floor(yy * rows).astype(np.int32)
        off = (r % 2) * 0.5
        c = np.floor((xx * cols + off) % cols).astype(np.int32)
        ry = (yy * rows) % 1.0
        rx = (xx * cols + off) % 1.0
        m = (ry < 0.07) | (rx < 0.025)
        tone = (rng.random((rows, cols)).astype(np.float32) - 0.5) * var
        col = hex_rgb(base_hex)[None, None, :] * (1.0 + tone[r % rows, c % cols][..., None])
        speck = (rng.random((n, n, 1)).astype(np.float32) - 0.5) * 0.06
        out = np.where(m[..., None], hex_rgb(mortar_hex)[None, None, :], col + speck)
        return np.clip(out * stain(14, 0.24)[..., None], 0.0, 1.0)

    def brickwork(base_hex: str, mortar_hex: str, courses: int, cols: int, var: float) -> np.ndarray:
        r = np.floor(yy * courses).astype(np.int32)
        off = (r % 2) * 0.5
        c = np.floor((xx * cols + off) % cols).astype(np.int32)
        ry = (yy * courses) % 1.0
        rx = (xx * cols + off) % 1.0
        m = (ry < 0.20) | (rx < 0.025)
        tone = (rng.random((courses, cols)).astype(np.float32) - 0.5) * var
        col = hex_rgb(base_hex)[None, None, :] * (1.0 + tone[r % courses, c % cols][..., None])
        out = np.where(m[..., None], hex_rgb(mortar_hex)[None, None, :], col)
        return np.clip(out * stain(14, 0.28)[..., None], 0.0, 1.0)

    # 1. Warm honey-yellow carved Jungshahi sandstone ashlar (Isa Khan, Jam Nizamuddin, chhatris)
    imgs["honey_stone"] = make_image("honey_stone", ashlar("#c99b56", "#8d6833", 16, 6, 0.16))

    # 2. Jam Nizamuddin carved rosette & calligraphic frieze bands (exact Photo c6ebf544!)
    cr = ashlar("#c79750", "#89632c", 16, 6, 0.14)
    band = np.floor(yy * 8).astype(np.int32)
    by = (yy * 8) % 1.0
    # Alternate rosette bands and dark-recessed geometric scroll bands
    is_ros = (band % 2 == 0)
    rx_p = (xx * 8) % 1.0 - 0.5
    ry_p = by - 0.5
    rr = np.sqrt(rx_p * rx_p + ry_p * ry_p)
    ra = np.arctan2(ry_p, rx_p)
    petal = 0.25 + 0.08 * np.cos(ra * 8.0)
    carved_groove = (np.abs(rr - 0.34) < 0.04) | (np.abs(rr - petal * 0.85) < 0.04) | (rr < 0.09)
    cr = np.where((is_ros & carved_groove)[..., None], hex_rgb("#7e5927"), cr)
    # Diamond lattice frieze on odd bands
    d_lat = (np.abs(((xx * 16) % 1.0 - 0.5)) + np.abs((by - 0.5) * 1.4)) < 0.24
    rim_line = (by < 0.08) | (by > 0.92)
    cr = np.where((~is_ros & (d_lat | rim_line))[..., None], hex_rgb("#8b642e"), cr)
    imgs["carved_rosette"] = make_image("carved_rosette", cr)

    # 3. Diwan Shurfa Khan warm terracotta brickwork (Photo 83f0bc92!)
    imgs["shurfa_brick"] = make_image("shurfa_brick", brickwork("#b86245", "#c8a991", 40, 10, 0.20))

    # 4. Shurfa Khan cylindrical brick drum wrapped in bright turquoise glazed tile band!
    sd = brickwork("#b55c3d", "#c7a388", 32, 16, 0.20)
    turq_band = (yy > 0.42) & (yy < 0.64)
    turq_pat = np.sin(xx * math.tau * 32.0) * np.cos(yy * math.tau * 18.0) > -0.2
    sd = np.where(turq_band[..., None], np.where(turq_pat[..., None], hex_rgb("#1ca3b4"), hex_rgb("#0f6b7e")), sd)
    # Crisp terracotta horizontal divider + thin white border lines
    sd = np.where(((yy > 0.395) & (yy <= 0.42))[..., None] | ((yy >= 0.64) & (yy < 0.665))[..., None], hex_rgb("#dfd7c8"), sd)
    sd = np.where(((yy > 0.50) & (yy < 0.535))[..., None], hex_rgb("#b95d3e"), sd)
    imgs["shurfa_drum"] = make_image("shurfa_drum", sd)

    # 5. Mirza Jani Tarkhan alternating terracotta-brick & pale blue-glazed brick courses (Photo 8c4ae8d3!)
    r_j = np.floor(yy * 40).astype(np.int32)
    is_blue_row = (r_j % 2 == 1)
    brick_base = brickwork("#b55c42", "#d4c3b3", 40, 10, 0.18)
    blue_base = brickwork("#3d7d96", "#d4c8ba", 40, 10, 0.16)
    imgs["striped_brick"] = make_image("striped_brick", np.where(is_blue_row[..., None], blue_base, brick_base))

    # 6. Cobalt/turquoise kashi tile spandrel (Mirza Jani arches & Isa Khan annex!)
    k = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#104c80")
    kx = (xx * 8) % 1.0 - 0.5
    ky = (yy * 8) % 1.0 - 0.5
    km = np.abs(kx) + np.abs(ky)
    kr = np.sqrt(kx * kx + ky * ky)
    k = np.where((km < 0.43)[..., None], hex_rgb("#1d83b0"), k)
    k = np.where((np.abs(km - 0.43) < 0.03)[..., None], hex_rgb("#ebe3d3"), k)
    k = np.where((kr < 0.18)[..., None], hex_rgb("#efe8d8"), k)
    k = np.where((kr < 0.12)[..., None], hex_rgb("#0b3760"), k)
    imgs["kashi_spandrel"] = make_image("kashi_spandrel", k * stain(12, 0.14)[..., None])

    # 7. Deep cobalt calligraphic inscription strip
    bs = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#163973")
    wave = np.abs(np.sin(xx * math.tau * 18.0) * 0.18 + (yy - 0.5)) < 0.12
    bs = np.where(wave[..., None], hex_rgb("#e5dccb"), bs)
    bs = np.where(((yy < 0.10) | (yy > 0.90))[..., None], hex_rgb("#e5dccb"), bs)
    imgs["blue_strip"] = make_image("blue_strip", bs)

    # 8. Mirza Jani Tarkhan white zigzag triangular chevron drum (signature Photo 8c4ae8d3!)
    zd = np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#d6cec0")
    phase = (xx * 16.0) % 1.0
    tri = 1.0 - np.abs(phase * 2.0 - 1.0)
    zd = np.where((yy < tri * 0.72)[..., None], hex_rgb("#efe9dc"), zd)
    zd = np.where((yy >= tri * 0.72)[..., None], hex_rgb("#aca497"), zd)
    zd = np.where((yy > 0.76)[..., None], hex_rgb("#e2dacb"), zd)
    imgs["zigzag_drum"] = make_image("zigzag_drum", zd * stain(10, 0.20)[..., None])

    # 9. Dramatic charcoal-grey weathered dome (Mirza Isa Khan II Photo 9f86882f!)
    grad = (0.68 - 0.34 * np.sin(yy * math.pi * 0.85))[..., None]
    streaks = blur_2d(rng.random((n, n)).astype(np.float32), 14)
    v_streak = blur_2d(rng.random((n, 32)).astype(np.float32), 4)
    v_streak = np.repeat(v_streak, n // 32, axis=1)
    cd = np.zeros((n, n, 3), dtype=np.float32) + np.array([0.46, 0.47, 0.49], dtype=np.float32) * (grad + 0.32)
    cd = cd * (0.58 + 0.55 * streaks[..., None]) * (0.80 + 0.38 * v_streak[..., None])
    imgs["charcoal_dome"] = make_image("charcoal_dome", np.clip(cd, 0.0, 1.0))

    # 10. Weathered sandstone grey chhatri dome
    gd = (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#96938b")) * stain(16, 0.40)[..., None]
    imgs["grey_dome"] = make_image("grey_dome", gd)

    # 11. Weathered cream-ivory dome (Mirza Jani Tarkhan)
    crd = (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#dfd7c8")) * stain(18, 0.28)[..., None]
    imgs["cream_dome"] = make_image("cream_dome", crd)

    # 12. Terracotta brick dome (Diwan Shurfa Khan & Mirza Jani chhatri!)
    rd = brickwork("#b85d40", "#cba990", 28, 12, 0.24)
    # Subtle weathered plaster patch on upper side
    patch = blur_2d(rng.random((n, n)).astype(np.float32), 24) > 0.58
    rd = np.where(patch[..., None], hex_rgb("#d6c2ae"), rd)
    imgs["red_dome"] = make_image("red_dome", rd)

    # 13. Dark weathered Makli grave slab stone
    ds = (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#514d46")) * stain(12, 0.42)[..., None]
    imgs["dark_stone"] = make_image("dark_stone", ds)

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


def add_box(x0, y0, z0, x1, y1, z1, mat: str, planar_front: bool = False):
    bm = get_bm(mat)
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    if sx <= 0 or sy <= 0 or sz <= 0:
        return
    xf = Matrix.Translation(((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    if planar_front:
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


def add_cylinder(x, y, z0, z1, r_bot, r_top, segs, mat: str, wrap_uv: bool = False, cap: bool = True):
    bm = get_bm(mat)
    h = z1 - z0
    xf = Matrix.Translation((x, y, z0 + h * 0.5))
    res = bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h, matrix=xf)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    if wrap_uv:
        uv_layer = bm.loops.layers.uv.verify()
        for f in faces:
            f.normal_update()
            if abs(f.normal.z) > 0.7:
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.95 if f.normal.z > 0 else 0.05)
            else:
                angs = [math.atan2(l.vert.co.y - y, l.vert.co.x - x) / math.tau + 0.5 for l in f.loops]
                # Fix seam wrap
                if max(angs) - min(angs) > 0.5:
                    angs = [a + 1.0 if a < 0.5 else a for a in angs]
                for loop, u in zip(f.loops, angs):
                    loop[uv_layer].uv = (u, (loop.vert.co.z - z0) / max(h, 1e-4))
    else:
        box_uv(bm, faces, mat)


def pointed_arch_pts(w: float, h: float, spring_frac: float = 0.56, segs: int = 8) -> list[tuple[float, float]]:
    hw = w * 0.5
    sz = h * spring_frac
    pts = [(-hw, 0.0), (-hw, sz)]
    for i in range(1, segs + 1):
        t = i / segs
        u = (1 - t) ** 2 * (-hw) + 2 * (1 - t) * t * (-hw * 0.72)
        z = (1 - t) ** 2 * sz + 2 * (1 - t) * t * (h * 0.90) + t ** 2 * h
        pts.append((u, z))
    for i in range(1, segs + 1):
        t = i / segs
        u = 2 * (1 - t) * t * (hw * 0.72) + t ** 2 * hw
        z = (1 - t) ** 2 * h + 2 * (1 - t) * t * (h * 0.90) + t ** 2 * sz
        pts.append((u, z))
    pts.append((hw, 0.0))
    return pts


def add_arched_wall_rot(
    cx: float,
    cy: float,
    yaw: float,
    width: float,
    z0: float,
    height: float,
    thickness: float,
    arch_w: float,
    arch_h: float,
    mat: str,
    spandrel_mat: str | None = None,
    spandrel_inset: float = 0.06,
    spring_frac: float = 0.56,
    segs: int = 8,
):
    """Builds a true extruded wall with a pointed Mughal arch rotated by `yaw` around Z.
    Local wall face normal points along (sin(yaw), -cos(yaw)).
    """
    ca, sa = math.cos(yaw), math.sin(yaw)
    hw = width * 0.5
    ht = thickness * 0.5
    bm = get_bm(mat)

    def to_w(u: float, depth: float, z: float) -> Vector:
        return Vector((cx + u * ca - depth * sa, cy + u * sa + depth * ca, z))

    arch = pointed_arch_pts(arch_w, arch_h, spring_frac=spring_frac, segs=segs)
    ring = [(-hw, 0.0)] + arch + [(hw, 0.0), (hw, height), (-hw, height)]
    tris = tessellate_polygon([[Vector((u, z, 0.0)) for u, z in ring]])

    new_faces = []
    for side in (-1.0, 1.0):
        d = side * ht
        verts = [bm.verts.new(to_w(u, d, z0 + z)) for u, z in ring]
        for i0, i1, i2 in tris:
            vs = (verts[i0], verts[i1], verts[i2]) if side > 0 else (verts[i2], verts[i1], verts[i0])
            try:
                new_faces.append(bm.faces.new(vs))
            except ValueError:
                pass
    n_pts = len(ring)
    fb = [bm.verts.new(to_w(u, -ht, z0 + z)) for u, z in ring]
    ff = [bm.verts.new(to_w(u, ht, z0 + z)) for u, z in ring]
    for i in range(n_pts):
        j = (i + 1) % n_pts
        try:
            new_faces.append(bm.faces.new((fb[i], fb[j], ff[j], ff[i])))
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=list({v for f in new_faces for v in f.verts}), dist=1e-4)
    new_faces = [f for f in new_faces if f.is_valid]
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)
    box_uv(bm, new_faces, mat)

    if spandrel_mat:
        sbm = get_bm(spandrel_mat)
        sw = min(hw - 0.12, arch_w * 0.5 + 0.72)
        sh = min(height - 0.18, arch_h + 0.78)
        s_ring = [(-sw, arch_h * spring_frac)] + arch[1:-1] + [(sw, arch_h * spring_frac), (sw, sh), (-sw, sh)]
        s_tris = tessellate_polygon([[Vector((u, z, 0.0)) for u, z in s_ring]])
        s_faces = []
        for side in (-1.0, 1.0):
            d = side * (ht + spandrel_inset)
            verts = [sbm.verts.new(to_w(u, d, z0 + z)) for u, z in s_ring]
            for i0, i1, i2 in s_tris:
                vs = (verts[i0], verts[i1], verts[i2]) if side > 0 else (verts[i2], verts[i1], verts[i0])
                try:
                    s_faces.append(sbm.faces.new(vs))
                except ValueError:
                    pass
        box_uv(sbm, s_faces, spandrel_mat)


def add_blind_arch_wall(cx: float, cy: float, yaw: float, length: float, z0: float, height: float, thick: float, bay_w: float, mat: str, recess_mat: str = "honey_stone"):
    """Carved blind-arched sandstone enclosure wall (true recessed niches!)"""
    ca, sa = math.cos(yaw), math.sin(yaw)

    def to_w(u: float, d: float, z: float) -> Vector:
        return Vector((cx + u * ca - d * sa, cy + u * sa + d * ca, z))

    def rot_box(u0, d0, z_a, u1, d1, z_b, m):
        bm = get_bm(m)
        corners = [(u0, d0), (u1, d0), (u1, d1), (u0, d1)]
        vb = [bm.verts.new(to_w(u, d, z_a)) for u, d in corners]
        vt = [bm.verts.new(to_w(u, d, z_b)) for u, d in corners]
        fs = [bm.faces.new((vb[3], vb[2], vb[1], vb[0])), bm.faces.new((vt[0], vt[1], vt[2], vt[3]))]
        for i in range(4):
            j = (i + 1) % 4
            fs.append(bm.faces.new((vb[i], vb[j], vt[j], vt[i])))
        box_uv(bm, fs, m)

    # Solid inner wall core + molded base + top cornice
    rot_box(-length * 0.5, -thick * 0.34, z0, length * 0.5, thick * 0.34, z0 + height, recess_mat)
    rot_box(-length * 0.5, -thick * 0.54, z0, length * 0.5, thick * 0.54, z0 + 0.55, mat)
    rot_box(-length * 0.5, -thick * 0.56, z0 + height - 0.52, length * 0.5, thick * 0.56, z0 + height, mat)
    # Projecting piers & arched spandrel frame along both faces
    n_bays = max(1, int(round(length / bay_w)))
    actual_bw = length / n_bays
    for i in range(n_bays):
        u_c = -length * 0.5 + (i + 0.5) * actual_bw
        add_arched_wall_rot(
            cx + u_c * ca, cy + u_c * sa, yaw,
            actual_bw, z0 + 0.55, height - 1.05, thick,
            actual_bw * 0.68, height - 1.65,
            mat, spandrel_mat=None, segs=6,
        )


def add_bulbous_dome(x: float, y: float, z: float, r: float, mat: str, drum_mat: str | None = None, finial_mat: str | None = None, finial_h: float = 0.0, segs: int = 32, rings: int = 16, pointiness: float = 0.42, height_ratio: float = 0.90):
    cur_z = z
    if drum_mat:
        dh = r * 0.32
        add_cylinder(x, y, cur_z, cur_z + dh, r * 0.99, r * 0.96, segs, drum_mat)
        cur_z += dh
    bm = get_bm(mat)
    profile = []
    for i in range(rings + 1):
        t = i / rings
        ang = t * math.pi * 0.5
        bulge = 1.0 + 0.07 * math.sin(t * math.pi)
        rr = max(0.02, math.cos(ang) * r * bulge)
        zz = cur_z + math.sin(ang) * r * height_ratio + (t - 0.68) * r * pointiness if t > 0.68 else cur_z + math.sin(ang) * r * height_ratio
        profile.append((rr, zz))
    grid = []
    for rr, zz in profile:
        row = [bm.verts.new((x + math.cos(s / segs * math.tau) * rr, y + math.sin(s / segs * math.tau) * rr, zz)) for s in range(segs)]
        grid.append(row)
    uv_layer = bm.loops.layers.uv.verify()
    scale = SURFACES[mat][4]
    for i in range(rings):
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((grid[i][s], grid[i][sn], grid[i + 1][sn], grid[i + 1][s]))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                ang = math.atan2(co.y - y, co.x - x) / math.tau + 0.5
                loop[uv_layer].uv = (ang * r * math.tau / scale, (co.z - cur_z) / scale)
    top_z = profile[-1][1]
    apex = bm.verts.new((x, y, top_z + 0.08))
    for s in range(segs):
        f = bm.faces.new((grid[-1][s], grid[-1][(s + 1) % segs], apex))
        f.smooth = True
    if finial_mat and finial_h > 0:
        add_cylinder(x, y, top_z - 0.08, top_z + finial_h, 0.24, 0.06, 10, finial_mat)
        for frac, orb_r in ((0.24, 0.34), (0.55, 0.24)):
            fbm = get_bm(finial_mat)
            xf = Matrix.Translation((x, y, top_z + finial_h * frac))
            res = bmesh.ops.create_uvsphere(fbm, u_segments=10, v_segments=7, radius=orb_r, matrix=xf)
            for v in res["verts"]:
                for f in v.link_faces:
                    f.smooth = True


def add_chhatri(x: float, y: float, z: float, pillars: int, radius: float, dome_mat: str, col_h: float = 4.2):
    """Authentic carved yellow-sandstone Makli chhatri pavilion with stepped plinth, bracketed columns & overhanging chhajja."""
    # Stepped octagonal plinth
    add_cylinder(x, y, z, z + 0.45, radius + 1.35, radius + 1.30, pillars, "honey_stone")
    add_cylinder(x, y, z + 0.45, z + 0.90, radius + 0.85, radius + 0.80, pillars, "carved_rosette")
    floor_z = z + 0.90
    for i in range(pillars):
        a = (i / pillars) * math.tau + math.pi / pillars
        px = x + math.cos(a) * radius
        py = y + math.sin(a) * radius
        # Base block + octagonal shaft + flared bracket capital
        add_box(px - 0.38, py - 0.38, floor_z, px + 0.38, py + 0.38, floor_z + 0.55, "honey_stone")
        add_cylinder(px, py, floor_z + 0.55, floor_z + col_h - 0.55, 0.28, 0.25, 8, "carved_rosette")
        add_box(px - 0.52, py - 0.52, floor_z + col_h - 0.55, px + 0.52, py + 0.52, floor_z + col_h, "honey_stone")
    # Architrave ring + sloping overhanging chhajja eave + crenellated cornice
    top_z = floor_z + col_h
    add_cylinder(x, y, top_z, top_z + 0.72, radius + 0.55, radius + 0.55, pillars, "carved_rosette")
    add_cylinder(x, y, top_z - 0.32, top_z + 0.14, radius + 1.55, radius + 0.65, pillars, "honey_stone")
    add_cylinder(x, y, top_z + 0.72, top_z + 1.18, radius + 0.65, radius + 0.60, pillars, "honey_stone")
    # Weathered dome + lotus finial
    add_bulbous_dome(x, y, top_z + 1.12, radius * 0.90, dome_mat, None, "honey_stone", 1.15, segs=24, rings=12, pointiness=0.22, height_ratio=0.78)


# --- Individual Monument Builders (Exact Three.js coords: Blender y = -Three z) -------------

def build_mirza_isa_khan():
    """Mirza Isa Khan Tarkhan II + East Annex + Sultan Ibrahim foreground brick tomb (Photos 9f86882f, aee302f3, 1e617a6b!)"""
    # Raised sandstone courtyard platform (58m E-W x 52m N-S)
    add_box(-29.0, -26.0, -0.5, 29.0, 26.0, 0.45, "honey_stone")
    # Carved blind-arched sandstone perimeter walls (true recessed pointed blind arches!)
    for sy in (-1.0, 1.0):
        add_blind_arch_wall(0.0, sy * 25.5, 0.0, 58.0, 0.45, 4.4, 1.5, 3.8, "honey_stone", "niche_stone")
    for sx in (-1.0, 1.0):
        add_blind_arch_wall(sx * 28.5, 0.0, math.pi * 0.5, 52.0, 0.45, 4.4, 1.5, 3.8, "honey_stone", "niche_stone")

    # Tall projecting East carved gateway tower (x=+28.5, z=+14 -> Blender y=-14)
    add_arched_wall_rot(28.5, -14.0, math.pi * 0.5, 8.6, 0.45, 9.4, 6.2, 4.2, 6.0, "carved_rosette", segs=8)
    add_box(25.2, -18.5, 9.65, 31.8, -9.5, 10.15, "honey_stone")
    # Tall projecting Western mihrab bastion tower (x=-28.5, z=-2 -> Blender y=+2)
    add_blind_arch_wall(-28.5, 2.0, math.pi * 0.5, 12.6, 0.45, 11.2, 7.2, 4.2, "honey_stone", "niche_stone")
    add_box(-31.6, -2.5, 11.4, -25.4, 6.5, 13.8, "carved_rosette")

    # Raised carved medallion plinth + centered steps
    add_box(-18.2, -14.2, 0.45, 18.2, 14.2, 1.85, "carved_rosette")
    for st in range(4):
        y_s = -14.2 - (st + 1) * 0.65
        add_box(-3.2, y_s, 0.45, 3.2, y_s + 0.68, 1.85 - st * 0.34, "honey_stone")

    # Inner sanctum chamber
    add_box(-8.2, -6.2, 1.85, 8.2, 8.8, 13.2, "carved_rosette")
    add_box(-1.5, -6.5, 1.85, 1.5, -6.0, 6.6, "dark_void")
    add_box(-1.5, 8.6, 1.85, 1.5, 9.1, 6.6, "dark_void")

    # OPEN TWO-STORY PILLARED GALLERIES (North & South facades + East/West returns!)
    pillar_xs = [-16.2, -11.0, -5.8, -1.8, 1.8, 5.8, 11.0, 16.2]
    for sy in (-1.0, 1.0):
        py = sy * 12.0
        for px in pillar_xs:
            # Ground-story carved sandstone column
            add_box(px - 0.58, py - 0.58, 1.85, px + 0.58, py + 0.58, 2.35, "honey_stone")
            add_box(px - 0.44, py - 0.44, 2.35, px + 0.44, py + 0.44, 7.25, "carved_rosette")
            add_box(px - 0.62, py - 0.62, 7.25, px + 0.62, py + 0.62, 7.75, "honey_stone")
            # Second-story carved column
            add_box(px - 0.40, py - 0.40, 8.35, px + 0.40, py + 0.40, 12.55, "carved_rosette")
            add_box(px - 0.56, py - 0.56, 12.55, px + 0.56, py + 0.56, 13.05, "honey_stone")
        # Open central upper pointed arches (signature Photo 9f86882f!)
        for cx_a, aw in ((-3.8, 3.1), (0.0, 2.8), (3.8, 3.1)):
            add_arched_wall_rot(cx_a, py, 0.0, aw + 0.9, 8.35, 4.70, 0.72, aw, 3.65, "carved_rosette", segs=8)
        # Flanking carved stone balustrade railings on upper level
        for rx0, rx1 in ((-15.7, -11.5), (-10.5, -6.3), (6.3, 10.5), (11.5, 15.7)):
            add_box(rx0, py - 0.22, 8.35, rx1, py + 0.22, 9.45, "carved_rosette")
        # Mid-floor slab & overhanging chhajja eaves + roof deck
        y_lo, y_hi = (8.8, 13.6) if sy > 0 else (-13.6, -8.8)
        add_box(-17.4, y_lo, 7.75, 17.4, y_hi, 8.35, "honey_stone")
        add_box(-17.8, y_lo, 13.05, 17.8, y_hi, 13.75, "honey_stone")
    # Side gallery roofs + corner pillars
    for sx in (-1.0, 1.0):
        px = sx * 16.2
        for py in (-7.2, -2.4, 2.4, 7.2):
            add_box(px - 0.44, py - 0.44, 1.85, px + 0.44, py + 0.44, 7.75, "carved_rosette")
            add_box(px - 0.40, py - 0.40, 8.35, px + 0.40, py + 0.40, 13.05, "carved_rosette")
        x_lo, x_hi = (8.2, 17.6) if sx > 0 else (-17.6, -8.2)
        add_box(x_lo, -9.2, 7.75, x_hi, 9.2, 8.35, "honey_stone")
        add_box(x_lo, -9.2, 13.05, x_hi, 9.2, 13.75, "honey_stone")

    # Central carved projecting attic screen wall facing South & North
    for sy in (-1.0, 1.0):
        add_box(-6.4, sy * 11.8 - 0.7, 13.75, 6.4, sy * 11.8 + 0.7, 17.65, "carved_rosette")
        add_box(-6.6, sy * 11.8 - 0.85, 17.5, 6.6, sy * 11.8 + 0.85, 17.95, "honey_stone")

    # Stepped yellow sandstone drum + DRAMATIC CHARCOAL-GREY STREAKED CENTRAL DOME!
    for st in range(3):
        half = 8.4 - st * 0.85
        add_box(-half, 1.5 - half, 13.75 + st * 0.88, half, 1.5 + half, 14.65 + st * 0.88, "honey_stone")
    add_bulbous_dome(0.0, 1.5, 16.0, 8.45, "charcoal_dome", None, "honey_stone", 1.55, segs=36, rings=18, pointiness=0.38, height_ratio=0.92)

    # Perimeter weathered grey saucer domes across the 2nd-story gallery roof (clear of central attic screen!)
    for dx in (-13.5, -8.6, 8.6, 13.5):
        for dy in (-10.8, 10.8):
            add_bulbous_dome(dx, dy, 13.70, 2.05, "grey_dome", None, None, 0.0, segs=18, rings=9, pointiness=0.08, height_ratio=0.68)
    for dx in (-13.5, 13.5):
        for dy in (-5.0, 0.0, 5.0):
            add_bulbous_dome(dx, dy, 13.70, 2.0, "grey_dome", None, None, 0.0, segs=18, rings=9, pointiness=0.08, height_ratio=0.68)

    # Dark flat stone grave slabs outside the North wall (exact Photo 9f86882f!)
    for gx in (-18.0, -6.0):
        add_box(gx - 3.6, 28.0, 0.0, gx + 3.6, 37.5, 0.92, "dark_stone")
        add_box(gx - 1.0, 30.2, 0.92, gx + 1.0, 35.2, 1.38, "dark_stone")

    # Adjacent East Annex (burnt-brick blue-arcade courtyard + domed chamber + raised 12-pillar chhatri!)
    ax, ay = 44.0, 2.0
    for sy in (-1.0, 1.0):
        for i in range(4):
            add_arched_wall_rot(ax - 9.0 + i * 6.0, ay + sy * 14.0, 0.0, 6.0, 0.0, 4.1, 1.05, 3.4, 3.0, "shurfa_brick", spandrel_mat="kashi_spandrel", spandrel_inset=0.05)
    for sx in (-1.0, 1.0):
        for i in range(4):
            add_arched_wall_rot(ax + sx * 12.0, ay - 10.5 + i * 7.0, math.pi * 0.5, 7.0, 0.0, 4.1, 1.05, 3.6, 3.0, "shurfa_brick", spandrel_mat="kashi_spandrel", spandrel_inset=0.05)
    add_box(ax - 14.2, ay - 14.2, 0.0, ax - 6.8, ay - 6.8, 6.4, "striped_brick")
    add_bulbous_dome(ax - 10.5, ay - 10.5, 6.4, 3.25, "charcoal_dome", "honey_stone", "honey_stone", 0.85, segs=24)
    add_chhatri(ax + 16.5, ay - 2.0, 0.2, 12, 5.2, "grey_dome", col_h=4.6)

    # Iconic foreground Sultan Ibrahim-style brick tomb with 4 massive rounded corner bastion towers (Photo 1e617a6b bottom!)
    ix, iy = -22.0, -56.0
    add_box(ix - 15.2, iy - 14.2, -0.3, ix + 15.2, iy + 14.2, 0.35, "sand_plinth")
    # Low weathered enclosure wall
    for sy in (-1.0, 1.0):
        add_box(ix - 15.2, iy + sy * 14.0 - 0.55, 0.0, ix + 15.2, iy + sy * 14.0 + 0.55, 2.35, "niche_stone")
    for sx in (-1.0, 1.0):
        add_box(ix + sx * 15.0 - 0.55, iy - 14.2, 0.0, ix + sx * 15.0 + 0.55, iy + 14.2, 2.35, "niche_stone")
    # Raised stone deck
    add_box(ix - 12.8, iy - 11.8, 0.35, ix + 12.8, iy + 11.8, 1.85, "dark_stone")
    # Square brick body with true open pointed arches on 4 sides
    for a_i in range(4):
        ang = a_i * math.pi * 0.5
        ox = ix + math.sin(ang) * 5.8
        oy = iy - math.cos(ang) * 5.8
        add_arched_wall_rot(ox, oy, ang, 10.6, 1.85, 8.2, 1.6, 5.2, 6.0, "striped_brick", segs=8)
    add_box(ix - 6.6, iy - 6.6, 9.65, ix + 6.6, iy + 6.6, 10.15, "shurfa_brick")
    # 4 massive rounded corner bastion towers!
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_cylinder(ix + sx * 6.4, iy + sy * 6.4, 1.85, 10.4, 2.25, 1.95, 16, "shurfa_brick")
    add_cylinder(ix, iy, 10.15, 12.6, 5.85, 5.65, 28, "shurfa_brick")
    add_bulbous_dome(ix, iy, 12.5, 5.72, "charcoal_dome", None, "honey_stone", 1.1, segs=32, height_ratio=0.88)


def build_diwan_shurfa_khan():
    """Diwan Shurfa Khan: square brick tomb + deep open arches + cobalt strips + turquoise-banded cylindrical drum + 8-pillar chhatri (Photo 83f0bc92!)"""
    add_box(-8.8, -8.8, -0.5, 8.8, 8.8, 1.15, "honey_stone")
    # Recessed inner sanctum core (leaves REAL 1.9m deep shadow recesses behind all 4 pointed arches!)
    add_box(-5.8, -5.8, 1.15, 5.8, 5.8, 9.7, "shurfa_brick")
    add_box(-7.5, -7.5, 8.95, 7.5, 7.5, 9.8, "shurfa_brick")
    # 4 outer corner brick piers tying the arched facades seamlessly together
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_box(sx * 6.5 - 1.5, sy * 6.5 - 1.5, 1.15, sx * 6.5 + 1.5, sy * 6.5 + 1.5, 9.75, "shurfa_brick")
    # 4 true projecting arched portal frames + recessed doors + cobalt inscription strips on piers!
    for i in range(4):
        ang = i * math.pi * 0.5
        ca, sa = math.cos(ang), math.sin(ang)
        px = sa * 7.25
        py = -ca * 7.25
        add_arched_wall_rot(px, py, ang, 14.5, 1.15, 8.65, 1.45, 5.8, 7.0, "shurfa_brick", segs=10)
        # Cobalt calligraphic horizontal panel tucked flush on LEFT & RIGHT piers flanking the arch (exact Photo 83f0bc92!)
        for side_u in (-4.85, 4.85):
            bx = px + side_u * ca + sa * 0.78
            by = py + side_u * sa - ca * 0.78
            bm = get_bm("blue_strip")
            hw_s = 1.65
            v0 = bm.verts.new((bx - hw_s * ca, by - hw_s * sa, 3.6))
            v1 = bm.verts.new((bx + hw_s * ca, by + hw_s * sa, 3.6))
            v2 = bm.verts.new((bx + hw_s * ca, by + hw_s * sa, 4.42))
            v3 = bm.verts.new((bx - hw_s * ca, by - hw_s * sa, 4.42))
            f = bm.faces.new((v0, v1, v2, v3))
            uv_l = bm.loops.layers.uv.verify()
            for loop, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                loop[uv_l].uv = uv
        # Recessed wooden doorway inside the deep shadow iwan
        dx_d = sa * 5.88
        dy_d = -ca * 5.88
        if abs(sa) < 0.5:
            add_box(dx_d - 1.35, dy_d - 0.18, 1.15, dx_d + 1.35, dy_d + 0.18, 4.6, "dark_void")
        else:
            add_box(dx_d - 0.18, dy_d - 1.35, 1.15, dx_d + 0.18, dy_d + 1.35, 4.6, "dark_void")

    # Signature tall cylindrical terracotta drum wrapped in turquoise glazed tile band!
    add_cylinder(0.0, 0.0, 9.7, 14.3, 6.25, 6.08, 36, "shurfa_drum", wrap_uv=True)
    # Pointed weathered terracotta-red brick dome + ivory finial!
    add_bulbous_dome(0.0, 0.0, 14.2, 6.12, "red_dome", None, "cream_dome", 1.2, segs=36, rings=18, pointiness=0.45, height_ratio=0.92)
    # Iconic weathered yellow-sandstone 8-pillar chhatri beside Shurfa Khan (Photo 83f0bc92 left!)
    add_chhatri(-15.5, -4.0, 0.0, 8, 4.1, "grey_dome", col_h=4.0)


def build_mirza_jani_tarkhan():
    """Mirza Jani Tarkhan: octagonal striped brick/blue-kashi tomb + white zigzag drum + cream dome + red chhatri (Photos 8c4ae8d3 & 0f6a9668!)"""
    # Sandstone enclosure wall around tomb
    add_box(-16.2, -16.2, -0.4, 16.2, 16.2, 0.65, "honey_stone")
    for sy in (-1.0, 1.0):
        add_box(-16.2, sy * 15.8 - 0.55, 0.65, 16.2, sy * 15.8 + 0.55, 3.15, "honey_stone")
    for sx in (-1.0, 1.0):
        add_box(sx * 15.8 - 0.55, -16.2, 0.65, sx * 15.8 + 0.55, 16.2, 3.15, "honey_stone")
    # Small raised corner gate remnant
    add_box(13.5, -16.8, 0.65, 16.8, -14.8, 5.2, "honey_stone")

    # Raised octagonal plinth
    add_cylinder(0.0, 0.0, 0.65, 1.35, 9.6, 9.4, 8, "honey_stone")
    # Solid recessed octagonal inner core
    add_cylinder(0.0, 0.0, 1.35, 9.4, 6.2, 6.2, 8, "striped_brick")

    # TRUE 8-SIDED OCTAGONAL FACES with deep open pointed arches & vibrant cobalt kashi spandrels!
    apothem = 7.45
    side_w = 2.0 * apothem * math.tan(math.pi / 8.0) + 0.65
    for i in range(8):
        ang = (i / 8.0) * math.tau
        ox = math.sin(ang) * apothem
        oy = -math.cos(ang) * apothem
        add_arched_wall_rot(ox, oy, ang, side_w, 1.35, 8.2, 1.45, side_w * 0.66, 6.4, "striped_brick", spandrel_mat="kashi_spandrel", spandrel_inset=0.06, segs=10)
        # Inner wooden doorway flush against inner octagonal sanctum core on 4 cardinal faces
        if i % 2 == 0:
            ca, sa = math.cos(ang), math.sin(ang)
            if abs(sa) < 0.5:
                add_box(ox * 0.80 - 1.05, oy * 0.80 - 0.16, 1.35, ox * 0.80 + 1.05, oy * 0.80 + 0.16, 4.4, "wood_door")
            else:
                add_box(ox * 0.80 - 0.16, oy * 0.80 - 1.05, 1.35, ox * 0.80 + 0.16, oy * 0.80 + 1.05, 4.4, "wood_door")

    # White chevron ZIGZAG triangular facet drum (unmistakable Photo 8c4ae8d3!)
    add_cylinder(0.0, 0.0, 9.5, 11.4, 6.45, 5.85, 32, "zigzag_drum", wrap_uv=True)
    # Smooth cream-ivory pointed dome
    add_bulbous_dome(0.0, 0.0, 11.3, 5.85, "cream_dome", None, "cream_dome", 0.65, segs=32, rings=16, pointiness=0.35, height_ratio=0.84)

    # Iconic weathered red-brick-domed 8-pillar chhatri right outside the sandstone wall (Photo 0f6a9668!)
    add_chhatri(-22.0, -14.0, 0.0, 8, 5.1, "red_dome", col_h=4.6)
    # Foreground weathered stone grave platforms (Photo 8c4ae8d3)
    add_box(-14.0, -25.0, 0.0, -4.0, -19.5, 1.05, "dark_stone")
    add_box(3.5, -24.5, 0.0, 11.5, -20.0, 0.95, "dark_stone")


def build_jam_nizamuddin():
    """Sultan Jam Nizamuddin II: carved rosette honey cube + projecting jharoka + 3-arch crown + 8-pillar chhatri (Photo c6ebf544!)"""
    add_box(-9.6, -9.6, -0.5, 9.6, 9.6, 1.0, "honey_stone")
    # Main richly carved rosette & frieze sandstone cube
    add_box(-7.3, -7.3, 1.0, 7.3, 7.3, 13.8, "carved_rosette")
    # Horizontal projecting molding bands wrapping the cube
    for bz in (3.6, 6.8, 10.6, 13.55):
        add_box(-7.48, -7.48, bz, 7.48, 7.48, bz + 0.34, "honey_stone")

    # Iconic projecting carved jharoka balcony on front (+Z in Three -> -Y in Blender)
    jx = -2.0
    add_box(jx - 2.65, -9.55, 1.0, jx + 2.65, -7.3, 9.6, "carved_rosette")
    # Stepped carved corbel brackets under balcony overhang
    for step in range(3):
        add_box(jx - 2.95, -9.85 - step * 0.42, 9.6 + step * 0.55, jx + 2.95, -7.3, 10.2 + step * 0.55, "honey_stone")
    # Miniature blind niches & pilasters across the projecting jharoka facade
    for px in (-1.9, -0.65, 0.65, 1.9):
        add_cylinder(jx + px, -9.65, 5.2, 9.6, 0.22, 0.20, 8, "honey_stone")
    # Unmistakable 3-arch pierced stone rooftop crown projecting above roof!
    add_box(jx - 2.85, -9.75, 13.75, jx + 2.85, -7.15, 14.45, "honey_stone")
    for ox in (-1.9, 0.0, 1.9):
        add_arched_wall_rot(jx + ox, -8.45, 0.0, 1.95, 14.45, 2.55, 0.85, 1.25, 1.95, "carved_rosette", segs=6)
    add_box(jx - 2.95, -9.05, 16.95, jx + 2.95, -7.85, 17.55, "honey_stone")

    # Right-side recessed timber doorway + arched upper windows (Photo c6ebf544!)
    add_box(2.3, -7.65, 1.0, 5.3, -7.15, 5.6, "honey_stone")
    add_box(2.75, -7.72, 1.0, 4.85, -7.52, 5.05, "wood_door")
    add_box(3.0, -7.50, 6.2, 4.6, -7.22, 8.2, "dark_void")
    add_box(3.1, -7.50, 9.4, 4.5, -7.22, 11.4, "dark_void")
    add_box(5.4, -7.50, 8.8, 6.5, -7.22, 10.8, "dark_void")

    # Adjacent carved 8-pillar yellow-sandstone chhatri pavilion (Photo c6ebf544 left!)
    add_chhatri(-13.5, -1.5, 0.0, 8, 4.4, "grey_dome", col_h=4.3)


def build_jam_mubarak_khan():
    """Jam Mubarak Khan: raised carved platform with 3 tall grey-domed pillared pavilions."""
    add_box(-13.2, -5.0, -0.5, 13.2, 5.0, 1.2, "honey_stone")
    for dx in (-8.2, 0.0, 8.2):
        for px in (-3.25, 3.25):
            for py in (-3.15, 3.15):
                add_box(dx + px - 0.45, py - 0.45, 1.2, dx + px + 0.45, py + 0.45, 1.75, "honey_stone")
                add_box(dx + px - 0.34, py - 0.34, 1.75, dx + px + 0.34, py + 0.34, 6.1, "carved_rosette")
                add_box(dx + px - 0.48, py - 0.48, 6.1, dx + px + 0.48, py + 0.48, 6.55, "honey_stone")
        add_box(dx - 4.05, -3.95, 6.55, dx + 4.05, 3.95, 7.35, "honey_stone")
        add_bulbous_dome(dx, 0.0, 7.35, 3.45, "grey_dome", "honey_stone", "honey_stone", 0.9, segs=26, rings=14, pointiness=0.18, height_ratio=1.22)


# --- Assembly, Export & Preview -------------------------------------------------------------

def finalize(name: str, offset_x: float = 0.0) -> bpy.types.Object:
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
        vmap = {v.index: merged.verts.new(v.co + Vector((offset_x, 0.0, 0.0))) for v in bm.verts}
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
    print(f"  {name:20s}: {tris:6d} triangles, {len(slots):2d} materials")
    return ob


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
    bg.inputs["Color"].default_value = (0.60, 0.72, 0.88, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    sun_data = bpy.data.lights.new("sun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.92, 0.80)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(8), math.radians(135))
    scene.collection.objects.link(sun)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 32
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    shots = [
        ("makli_isa_khan.png", "mirza-isa-khan", (42, -52, 26), (2, -2, 8)),
        ("makli_shurfa_khan.png", "diwan-shurfa-khan", (-6, -34, 8), (-4, 0, 8)),
        ("makli_jani_tarkhan.png", "mirza-jani-tarkhan", (-26, -36, 11), (-4, -2, 6)),
        ("makli_jam_nizamuddin.png", "jam-nizamuddin", (-6, -40, 8.5), (-3, -2, 8.5)),
    ]
    for fname, keep_name, loc, target in shots:
        for k, ob in objs.items():
            ob.hide_render = (k != keep_name)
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

    builders = [
        ("mirza-isa-khan", build_mirza_isa_khan),
        ("diwan-shurfa-khan", build_diwan_shurfa_khan),
        ("mirza-jani-tarkhan", build_mirza_jani_tarkhan),
        ("jam-nizamuddin", build_jam_nizamuddin),
        ("jam-mubarak-khan", build_jam_mubarak_khan),
    ]

    (ROOT / "public/models").mkdir(parents=True, exist_ok=True)
    (ROOT / "art/blender").mkdir(parents=True, exist_ok=True)

    exported_objs = {}
    for name, fn in builders:
        fn()
        ob = finalize(name)
        exported_objs[name] = ob
        if bpy.app.background:
            bpy.ops.object.select_all(action="DESELECT")
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
            out_glb = ROOT / "public/models" / f"{name}.glb"
            bpy.ops.export_scene.gltf(
                filepath=str(out_glb),
                export_format="GLB",
                use_selection=True,
                export_yup=True,
                export_animations=False,
                export_image_format="JPEG",
                export_image_quality=85,
            )
            print(f"    -> exported {out_glb.name} ({out_glb.stat().st_size // 1024} KB)")

    if render_dir is not None:
        render_previews(exported_objs, render_dir)

    # Spread out neatly for visual inspection inside makli-tombs.blend
    offsets = {
        "mirza-isa-khan": 0.0,
        "diwan-shurfa-khan": -75.0,
        "mirza-jani-tarkhan": 100.0,
        "jam-nizamuddin": -125.0,
        "jam-mubarak-khan": -175.0,
    }
    for name, ob in exported_objs.items():
        ob.location.x = offsets[name]

    paths = bpy.context.preferences.filepaths
    backups, paths.save_version = paths.save_version, 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/blender/makli-tombs.blend"), compress=True)
    paths.save_version = backups
    print("Saved art/blender/makli-tombs.blend")


if __name__ == "__main__":
    main()
