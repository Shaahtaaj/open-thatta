"""Model LUMHS Medical & Health Sciences University, Thatta in Blender.

Matches all 6 uploaded real reference photos (grand twin-tower gate + 116m 3-domed palace!):
  - Palatial 116 m wide golden-ochre split-face sandstone building with crisp white fluted
    pilasters, recessed maroon-terracotta window bays, reflective glass & white mullions
  - Sweeping semicircular central portico with 6 colossal white classical fluted columns
    (maroon-banded stepped bases, tapered shafts, flared classical capitals) & arched atrium
  - Two matching projecting end-wing columned pavilions (4 fluted columns each)
  - Three stepped golden-cream domes on square sandstone clerestory drums lined with crisp
    white-framed arched windows, topped with stacked stepped lotus-ring finial cones
  - Open pierced rooftop parapet balustrades & wide dark-grey granite entrance steps
  - Iconic twin-tower white-domed grand entrance gate with TRUE curved sweeping maroon-red
    arch crown, central circular crest ring, cream guard booth & 3D wrought-iron gates
  - Ornamental perimeter fence (sandstone capped pillars + 3D wrought-iron picket panels)
  - Interlocking herringbone brick forecourt, divided boulevard, oval grass roundabout & lawns

Coordinate convention:
  Blender (+X, -Z, +Y)  ->  Three.js (+X, +Y, +Z) after export_yup=True.
  +Z in Three.js (south, front gate) is -Y in Blender (gate_y = -78).
  -Z in Three.js (north, main palace) is +Y in Blender (bldg_y = +48).

Outputs:
  - art/blender/lumhs-campus.blend
  - public/models/lumhs-campus.glb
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
    "ochre_stone":    ("#c89a4d", "ochre_stone",   0.82, 0.00, 3.4),
    "terracotta":     ("#8c3d37", "terracotta",    0.72, 0.00, 3.0),
    "cream_trim":     ("#efe6d3", None,            0.60, 0.00, 1.0),
    "white_col":      ("#f4f2ec", "white_flute",   0.52, 0.00, 2.0),
    "dome_gold":      ("#ebd099", "dome_gold",     0.46, 0.06, 4.0),
    "dark_glass":     ("#1f2e3a", None,            0.14, 0.35, 1.0),
    "iron":           ("#23282e", None,            0.44, 0.80, 1.0),
    "brick_pave":     ("#bfa98e", "brick_pave",    0.88, 0.00, 4.0),
    "lawn":           ("#4e7a30", "lawn",          0.95, 0.00, 6.0),
    "granite_step":   ("#4b4e52", None,            0.78, 0.00, 1.0),
    "wood_bench":     ("#7a4b2a", None,            0.76, 0.00, 1.0),
    "sign_beam":      ("#f3f1eb", None,            0.48, 0.00, 1.0),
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
    rng = np.random.default_rng(2024)
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    imgs = {}

    def stain(scale_px: int, strength: float) -> np.ndarray:
        return 1.0 + (blur_2d(rng.random((n, n)).astype(np.float32), scale_px) - 0.5) * strength

    # 1. Warm golden-ochre rustic split-face sandstone brick cladding (Photos f5eba35a & ce3f5b96!)
    r = np.floor(yy * 24).astype(np.int32)
    off = (r % 2) * 0.5
    c = np.floor((xx * 8 + off) % 8).astype(np.int32)
    ry = (yy * 24) % 1.0
    rx = (xx * 8 + off) % 1.0
    m = (ry < 0.09) | (rx < 0.03)
    tone = (rng.random((24, 8)).astype(np.float32) - 0.5) * 0.22
    col = hex_rgb("#c89a4d")[None, None, :] * (1.0 + tone[r % 24, c % 8][..., None])
    speck = (rng.random((n, n, 1)).astype(np.float32) - 0.5) * 0.07
    imgs["ochre_stone"] = make_image("ochre_stone", np.where(m[..., None], hex_rgb("#9a7234"), col + speck) * stain(14, 0.16)[..., None])

    # 2. Deep maroon-terracotta plaster panels (clean rich architectural red-brown!)
    imgs["terracotta"] = make_image("terracotta", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#8c3d37")) * stain(16, 0.14)[..., None])

    # 3. Subtle vertical fluting for colossal white classical columns
    flute = 0.90 + 0.10 * np.cos(xx * math.tau * 18.0)
    imgs["white_flute"] = make_image("white_flute", np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#f4f2ec") * flute[..., None])

    # 4. Warm golden-cream smooth dome finish
    imgs["dome_gold"] = make_image("dome_gold", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#ecd29a")) * stain(20, 0.10)[..., None])

    # 5. Interlocking brick courtyard paver pattern (Photo fe86f288!)
    pr = np.floor(yy * 24).astype(np.int32)
    poff = (pr % 2) * 0.5
    pc = np.floor((xx * 12 + poff) % 12).astype(np.int32)
    pm = ((yy * 24) % 1.0 < 0.08) | ((xx * 12 + poff) % 1.0 < 0.04)
    ptone = (rng.random((24, 12)).astype(np.float32) - 0.5) * 0.16
    pcol = hex_rgb("#bfa98e")[None, None, :] * (1.0 + ptone[pr % 24, pc % 12][..., None])
    imgs["brick_pave"] = make_image("brick_pave", np.where(pm[..., None], hex_rgb("#8e7e6a"), pcol) * stain(14, 0.18)[..., None])

    # 6. Lush manicured green campus lawn
    imgs["lawn"] = make_image("lawn", (np.zeros((n, n, 3), dtype=np.float32) + hex_rgb("#4f7d32")) * stain(12, 0.28)[..., None])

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


def add_cylinder(x, y, z0, z1, r_bot, r_top, segs, mat: str, smooth: bool = False):
    bm = get_bm(mat)
    h = z1 - z0
    xf = Matrix.Translation((x, y, z0 + h * 0.5))
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h, matrix=xf)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.normal_update()
        if smooth and abs(f.normal.z) < 0.7:
            f.smooth = True
    box_uv(bm, faces, mat)


def add_fluted_column(x: float, y: float, z0: float, height: float, radius: float):
    """Colossal LUMHS white classical fluted column with maroon-striped stepped base & flared capital!"""
    # Cream stepped plinth + maroon stripe collar (signature Photo f5eba35a!)
    add_box(x - radius * 1.48, y - radius * 1.48, z0, x + radius * 1.48, y + radius * 1.48, z0 + 0.42, "cream_trim")
    add_cylinder(x, y, z0 + 0.42, z0 + 0.92, radius * 1.28, radius * 1.18, 20, "terracotta", smooth=True)
    add_cylinder(x, y, z0 + 0.92, z0 + 1.15, radius * 1.18, radius * 1.05, 20, "white_col", smooth=True)
    # Slightly tapered fluted white shaft
    shaft_z0 = z0 + 1.15
    shaft_z1 = z0 + height - 1.10
    bm = get_bm("white_col")
    xf = Matrix.Translation((x, y, (shaft_z0 + shaft_z1) * 0.5))
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=radius, radius2=radius * 0.92, depth=shaft_z1 - shaft_z0, matrix=xf)
    uv_l = bm.loops.layers.uv.verify()
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.normal_update()
        if abs(f.normal.z) < 0.7:
            f.smooth = True
            for loop in f.loops:
                ang = math.atan2(loop.vert.co.y - y, loop.vert.co.x - x) / math.tau + 0.5
                loop[uv_l].uv = (ang, (loop.vert.co.z - shaft_z0) / 4.0)
    # Necking rings + maroon accent + flared classical capital + square abacus
    add_cylinder(x, y, shaft_z1, shaft_z1 + 0.24, radius * 1.06, radius * 1.06, 20, "terracotta", smooth=True)
    add_cylinder(x, y, shaft_z1 + 0.24, shaft_z1 + 0.78, radius * 0.96, radius * 1.38, 20, "white_col", smooth=True)
    add_box(x - radius * 1.48, y - radius * 1.48, shaft_z1 + 0.78, x + radius * 1.48, y + radius * 1.48, z0 + height, "cream_trim")


def add_lumhs_dome(x: float, y: float, z: float, r: float, drum_w: float):
    """Iconic stepped sandstone clerestory drum with crisp white-framed arched windows + golden dome + lotus cone finial!"""
    # Lower stepped plinth skirt
    add_box(x - drum_w * 0.54, y - drum_w * 0.54, z, x + drum_w * 0.54, y + drum_w * 0.54, z + 0.9, "ochre_stone")
    add_box(x - drum_w * 0.56, y - drum_w * 0.56, z + 0.9, x + drum_w * 0.56, y + drum_w * 0.56, z + 1.25, "cream_trim")
    # Clerestory square drum with tiny white-framed dark windows along all 4 faces (Photo f5eba35a!)
    dh = r * 0.36
    dz0 = z + 1.25
    dz1 = dz0 + dh
    half = drum_w * 0.45
    add_box(x - half, y - half, dz0, x + half, y + half, dz1, "ochre_stone")
    add_box(x - half - 0.35, y - half - 0.35, dz1, x + half + 0.35, y + half + 0.35, dz1 + 0.55, "cream_trim")
    n_win = 4 if r < 7 else 6
    span = half * 1.72
    wh = max(0.95, dh * 0.56)
    ww = span / (n_win * 2.0)
    for i in range(n_win):
        off = -span * 0.5 + (i + 0.5) * (span / n_win)
        for s in (-1.0, 1.0):
            # Front/back faces
            add_box(x + off - ww * 0.62, y + s * (half + 0.04) - 0.05, dz0 + dh * 0.2, x + off + ww * 0.62, y + s * (half + 0.04) + 0.05, dz0 + dh * 0.2 + wh + 0.14, "white_col")
            add_box(x + off - ww * 0.42, y + s * (half + 0.08) - 0.04, dz0 + dh * 0.24, x + off + ww * 0.42, y + s * (half + 0.08) + 0.04, dz0 + dh * 0.24 + wh - 0.08, "dark_glass")
            # Left/right faces
            add_box(x + s * (half + 0.04) - 0.05, y + off - ww * 0.62, dz0 + dh * 0.2, x + s * (half + 0.04) + 0.05, y + off + ww * 0.62, dz0 + dh * 0.2 + wh + 0.14, "white_col")
            add_box(x + s * (half + 0.08) - 0.04, y + off - ww * 0.42, dz0 + dh * 0.24, x + s * (half + 0.08) + 0.04, y + off + ww * 0.42, dz0 + dh * 0.24 + wh - 0.08, "dark_glass")

    # Upper octagonal transition ring
    dome_z = dz1 + 0.55
    add_cylinder(x, y, dome_z, dome_z + 0.65, r * 1.05, r * 1.02, 16, "cream_trim", smooth=True)
    dome_z += 0.60

    # Smooth golden-cream pointed dome profile
    bm = get_bm("dome_gold")
    segs, rings = 36, 18
    grid = []
    for i in range(rings + 1):
        t = i / rings
        ang = t * math.pi * 0.5
        rr = max(0.04, math.cos(ang) * r)
        zz = dome_z + math.sin(ang) * r * 0.86
        grid.append([bm.verts.new((x + math.cos(s / segs * math.tau) * rr, y + math.sin(s / segs * math.tau) * rr, zz)) for s in range(segs)])
    uv_l = bm.loops.layers.uv.verify()
    for i in range(rings):
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((grid[i][s], grid[i][sn], grid[i + 1][sn], grid[i + 1][s]))
            f.smooth = True
            for loop in f.loops:
                ang = math.atan2(loop.vert.co.y - y, loop.vert.co.x - x) / math.tau + 0.5
                loop[uv_l].uv = (ang * 2.0, (loop.vert.co.z - dome_z) / 4.0)
    top_z = dome_z + r * 0.86
    # Unmistakable stacked lotus-ring stepped finial cone (exact Photo f5eba35a & ce3f5b96!)
    cur = top_z - 0.28
    for frac, h_f in ((0.24, 0.55), (0.20, 0.52), (0.15, 0.50), (0.10, 0.48)):
        add_cylinder(x, y, cur, cur + h_f, r * frac, r * frac * 0.84, 20, "dome_gold", smooth=True)
        cur += h_f * 0.88
    add_cylinder(x, y, cur, cur + r * 0.16, r * 0.08, 0.03, 16, "dome_gold", smooth=True)


def add_semicircular_portico(cx: float, cy: float, z0: float, z_top: float, radius: float):
    """True sweeping semicircular projecting entablature slab + cream lip + open recessed soffit."""
    segs = 28
    for (z_a, z_b, r_out, mat) in (
        (z_top - 1.5, z_top - 0.1, radius, "ochre_stone"),
        (z_top - 0.1, z_top + 0.55, radius + 0.65, "cream_trim"),
        (z_top - 1.72, z_top - 1.5, radius - 0.25, "cream_trim"),
    ):
        bm = get_bm(mat)
        # Front semicircular arc projecting toward -Y (South in Blender!)
        bot = [bm.verts.new((cx, cy, z_a))]
        top = [bm.verts.new((cx, cy, z_b))]
        for i in range(segs + 1):
            a = -math.pi + (i / segs) * math.pi  # -180..0 -> -Y side
            bot.append(bm.verts.new((cx + math.cos(a) * r_out, cy + math.sin(a) * r_out, z_a)))
            top.append(bm.verts.new((cx + math.cos(a) * r_out, cy + math.sin(a) * r_out, z_b)))
        fs = []
        for i in range(1, segs + 1):
            fs.append(bm.faces.new((top[0], top[i], top[i + 1])))
            fs.append(bm.faces.new((bot[0], bot[i + 1], bot[i])))
            fs.append(bm.faces.new((bot[i], bot[i + 1], top[i + 1], top[i])))
        fs.append(bm.faces.new((bot[0], bot[1], top[1], top[0])))
        fs.append(bm.faces.new((bot[0], top[0], top[-1], bot[-1])))
        box_uv(bm, fs, mat)


def add_iron_fence_panel(x0: float, x1: float, y: float, z0: float, height: float, mat: str = "iron"):
    """3D wrought-iron spear fence panel (replaces solid flat black box!)."""
    add_box(x0, y - 0.04, z0 + 0.18, x1, y + 0.04, z0 + 0.28, mat)
    add_box(x0, y - 0.04, z0 + height - 0.35, x1, y + 0.04, z0 + height - 0.25, mat)
    n_bars = max(4, int((x1 - x0) / 0.36))
    for i in range(1, n_bars):
        bx = x0 + (i / n_bars) * (x1 - x0)
        arch = math.sin((i / n_bars) * math.pi) * 0.28
        add_box(bx - 0.025, y - 0.025, z0, bx + 0.025, y + 0.025, z0 + height + arch, mat)


def add_window_bay(wx: float, wy: float, z0: float, width: float, height: float):
    """Recessed maroon-terracotta vertical window bay with dark reflective glass & crisp white mullions!"""
    add_box(wx - width * 0.5, wy - 0.22, z0, wx + width * 0.5, wy + 0.10, z0 + height, "terracotta")
    add_box(wx - width * 0.39, wy - 0.26, z0 + 0.4, wx + width * 0.39, wy - 0.18, z0 + height - 0.4, "dark_glass")
    # Crisp horizontal & vertical white mullions (3 stories matching Photo 6944c87c!)
    for mz in (z0 + height * 0.34, z0 + height * 0.67):
        add_box(wx - width * 0.41, wy - 0.30, mz - 0.10, wx + width * 0.41, wy - 0.16, mz + 0.10, "white_col")
    add_box(wx - 0.07, wy - 0.30, z0 + 0.4, wx + 0.07, wy - 0.16, z0 + height - 0.4, "white_col")
    add_box(wx - width * 0.44, wy - 0.32, z0 + height - 0.32, wx + width * 0.44, wy - 0.12, z0 + height, "cream_trim")


def add_curved_gate_crown(y_center: float, half_span: float, z_beam_top: float, crest_r: float, thick: float):
    """True sweeping curved maroon-red & cream arch crown connecting twin gate towers to central crest disc!"""
    segs = 18
    for (pad_z, dy_t, mat) in ((0.0, thick * 0.5, "terracotta"), (0.42, thick * 0.58, "cream_trim")):
        bm = get_bm(mat)
        for side in (-1.0, 1.0):
            # Build sweep from x = side*crest_r*0.85 out to x = side*half_span
            xs = [side * (crest_r * 0.85 + (i / segs) * (half_span - crest_r * 0.85)) for i in range(segs + 1)]
            # Graceful concave sweep rising from beam top to circular medallion shoulder
            zs = [z_beam_top + pad_z + (1.0 - (i / segs)) ** 1.7 * (crest_r * 0.92) for i in range(segs + 1)]
            bot_z = z_beam_top + pad_z * 0.15
            for i in range(segs):
                x0, x1 = (xs[i], xs[i + 1]) if side > 0 else (xs[i + 1], xs[i])
                z0, z1 = (zs[i], zs[i + 1]) if side > 0 else (zs[i + 1], zs[i])
                if mat == "cream_trim":
                    # Only thin curved upper molding band
                    b0, b1 = z0 - 0.42, z1 - 0.42
                else:
                    b0, b1 = bot_z, bot_z
                v0 = bm.verts.new((x0, y_center - dy_t, b0))
                v1 = bm.verts.new((x1, y_center - dy_t, b1))
                v2 = bm.verts.new((x1, y_center - dy_t, z1))
                v3 = bm.verts.new((x0, y_center - dy_t, z0))
                v4 = bm.verts.new((x0, y_center + dy_t, b0))
                v5 = bm.verts.new((x1, y_center + dy_t, b1))
                v6 = bm.verts.new((x1, y_center + dy_t, z1))
                v7 = bm.verts.new((x0, y_center + dy_t, z0))
                for vs in ((v0, v1, v2, v3), (v5, v4, v7, v6), (v3, v2, v6, v7), (v4, v5, v1, v0)):
                    bm.faces.new(vs)
        box_uv(bm, bm.faces, mat)


# --- Complete Campus Builder ----------------------------------------------------------------

def build_lumhs():
    # --- 1. Forecourt, Boulevard, Manicured Lawns & Oval Roundabout ---
    add_box(-78.0, -96.0, -0.35, 78.0, 90.0, 0.18, "brick_pave")
    # Side lawns pulled cleanly south of the sweeping oval driveway loop (matches Photo 6944c87c!)
    for sx in (-42.0, 42.0):
        add_box(sx - 28.0, -68.0, 0.05, sx + 28.0, -14.0, 0.28, "lawn")
    # Central grass median island inside main gate boulevard (Photo 72cd274c!)
    add_box(-2.1, -69.0, 0.05, 2.1, -35.0, 0.32, "lawn")
    # Sweeping oval grass roundabout with crisp cream stone curb (Photo 6944c87c!)
    bm_rb = get_bm("lawn")
    segs = 36
    top_v, bot_v = [], []
    rx, ry, cy_rb = 29.3, 10.2, 6.0
    for i in range(segs):
        a = (i / segs) * math.tau
        px, py = math.cos(a) * rx, cy_rb + math.sin(a) * ry
        top_v.append(bm_rb.verts.new((px, py, 0.34)))
        bot_v.append(bm_rb.verts.new((px, py, 0.12)))
    bm_rb.faces.new(top_v)
    box_uv(bm_rb, bm_rb.faces, "lawn")
    # Crisp cream curb ring around oval
    bm_c = get_bm("cream_trim")
    for i in range(segs):
        j = (i + 1) % segs
        a0, a1 = (i / segs) * math.tau, (j / segs) * math.tau
        for r_off in ((0.0, 0.45),):
            p0 = (math.cos(a0) * rx, cy_rb + math.sin(a0) * ry)
            p1 = (math.cos(a1) * rx, cy_rb + math.sin(a1) * ry)
            p2 = (math.cos(a1) * (rx + 0.48), cy_rb + math.sin(a1) * (ry + 0.48))
            p3 = (math.cos(a0) * (rx + 0.48), cy_rb + math.sin(a0) * (ry + 0.48))
            v_b = [bm_c.verts.new((x, y, 0.14)) for x, y in (p0, p1, p2, p3)]
            v_t = [bm_c.verts.new((x, y, 0.42)) for x, y in (p0, p1, p2, p3)]
            bm_c.faces.new((v_t[0], v_t[1], v_t[2], v_t[3]))
            bm_c.faces.new((v_b[2], v_b[3], v_t[3], v_t[2]))
            bm_c.faces.new((v_b[0], v_b[1], v_t[1], v_t[0]))

    # Wooden park benches
    for bx, by in ((11.0, -70.0), (-9.0, -2.0), (9.0, -2.0)):
        add_box(bx - 1.4, by - 0.36, 0.45, bx + 1.4, by + 0.36, 0.62, "wood_bench")
        add_box(bx - 1.4, by + 0.24, 0.62, bx + 1.4, by + 0.36, 1.02, "wood_bench")
        for lx in (-1.2, 1.2):
            add_box(bx + lx - 0.08, by - 0.32, 0.18, bx + lx + 0.08, by + 0.32, 0.45, "iron")

    # --- 2. Grand Twin-Tower White-Domed Entrance Gateway (gate_y = -78!) ---
    gy = -78.0
    for tx in (-17.5, 17.5):
        add_box(tx - 2.6, gy - 2.6, 0.0, tx + 2.6, gy + 2.6, 9.6, "ochre_stone")
        # Deep maroon recessed face panels on all 4 sides
        add_box(tx - 1.65, gy - 2.72, 0.6, tx + 1.65, gy + 2.72, 8.2, "terracotta")
        add_box(tx - 2.72, gy - 1.65, 0.6, tx + 2.72, gy + 1.65, 8.2, "terracotta")
        # Cream stepped base, mid-band & heavy top cornice
        add_box(tx - 2.95, gy - 2.95, 0.0, tx + 2.95, gy + 2.95, 0.72, "cream_trim")
        add_box(tx - 3.15, gy - 3.15, 9.45, tx + 3.15, gy + 3.15, 10.15, "cream_trim")
        # Framed upper dark window
        add_box(tx - 0.92, gy - 2.82, 6.7, tx + 0.92, gy + 2.82, 8.25, "white_col")
        add_box(tx - 0.72, gy - 2.88, 6.9, tx + 0.72, gy + 2.88, 8.05, "dark_glass")
        # Smooth white tower dome cap!
        bm_d = get_bm("white_col")
        xf = Matrix.Translation((tx, gy, 10.15)) @ Matrix.Diagonal((1.0, 1.0, 0.72, 1.0))
        res = bmesh.ops.create_uvsphere(bm_d, u_segments=24, v_segments=12, radius=1.95, matrix=xf)
        for v in list(res["verts"]):
            if v.co.z < 10.12:
                bm_d.verts.remove(v)
        for f in bm_d.faces:
            f.smooth = True

    # Horizontal cream signboard beam (crisp text added by Three.js Canvas2D!)
    add_box(-15.2, gy - 0.85, 5.9, 15.2, gy + 0.85, 7.9, "sign_beam")
    add_box(-15.4, gy - 0.96, 5.65, 15.4, gy + 0.96, 5.92, "terracotta")
    add_box(-15.4, gy - 0.96, 7.9, 15.4, gy + 0.96, 8.15, "terracotta")
    # Sweeping curved maroon-red & cream arch crown rising to central circular medallion housing!
    add_curved_gate_crown(gy, 15.0, 8.15, 3.35, 1.25)
    bm_m = get_bm("cream_trim")
    xf_m = Matrix.Translation((0.0, gy, 9.85)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
    bmesh.ops.create_cone(bm_m, cap_ends=True, segments=32, radius1=3.55, radius2=3.55, depth=1.65, matrix=xf_m)

    # Central cream security guard booth + overhanging ochre roof + 3D wrought-iron sliding gates
    add_box(-3.6, gy + 1.9, 0.0, 3.6, gy + 5.3, 3.8, "cream_trim")
    add_box(-1.6, gy + 1.8, 1.4, 1.6, gy + 5.4, 2.8, "dark_glass")
    add_box(-4.1, gy + 1.4, 3.8, 4.1, gy + 5.8, 4.55, "ochre_stone")
    add_iron_fence_panel(-14.6, -4.0, gy + 1.2, 0.1, 2.95)
    add_iron_fence_panel(4.0, 14.6, gy + 1.2, 0.1, 2.95)

    # Ornamental perimeter fence (sandstone capped pillars + 3D wrought-iron picket panels)
    xs = [px for px in np.arange(-76.0, 76.1, 9.5) if abs(px) >= 19.0]
    for i, px in enumerate(xs):
        add_box(px - 0.65, gy - 0.65, 0.0, px + 0.65, gy + 0.65, 3.6, "ochre_stone")
        add_box(px - 0.85, gy - 0.85, 3.6, px + 0.85, gy + 0.85, 3.95, "cream_trim")
        add_box(px - 0.35, gy - 0.35, 3.95, px + 0.35, gy + 0.35, 4.25, "ochre_stone")
        if i + 1 < len(xs) and xs[i + 1] - px < 12.0:
            add_box(px + 0.65, gy - 0.32, 0.0, xs[i + 1] - 0.65, gy + 0.32, 0.85, "ochre_stone")
            add_iron_fence_panel(px + 0.65, xs[i + 1] - 0.65, gy, 0.85, 2.35)

    # --- 3. Palatial 116 m Wide 3-Domed Main Campus Building (bldg_y = +48!) ---
    by = 48.0
    # Wide sandstone plinth + dark-grey granite entrance steps
    add_box(-59.5, by - 17.5, -0.4, 59.5, by + 17.5, 1.4, "cream_trim")
    for st in range(4):
        add_box(-12.5, by - 21.4 + st * 0.72, 0.14 + st * 0.30, 12.5, by - 17.5, 0.44 + st * 0.32, "granite_step")

    # Main 116m golden-ochre palace block + roof cornice parapet
    add_box(-58.0, by - 13.0, 1.4, 58.0, by + 13.0, 13.9, "ochre_stone")
    add_box(-59.0, by - 13.8, 13.7, 59.0, by + 13.8, 14.55, "cream_trim")
    # Open rooftop balustrade parapet piers & cap rail along both side wings
    for sx in (-1.0, 1.0):
        for bx in np.arange(15.5, 38.5, 3.8):
            add_box(sx * bx - 0.32, by - 13.65, 14.55, sx * bx + 0.32, by - 13.15, 15.65, "cream_trim")
        add_box(sx * 14.8 if sx > 0 else -39.0, by - 13.7, 15.65, 39.0 if sx > 0 else -14.8, by - 13.1, 16.0, "cream_trim")

    # Recessed maroon-terracotta vertical window bays + white pilasters across entire 116 m facade!
    for wx in range(-54, 55, 6):
        # Tall white pilaster with flared cap between every bay
        add_box(wx - 3.34, by - 13.55, 1.4, wx - 2.66, by - 12.95, 13.7, "white_col")
        add_box(wx - 3.48, by - 13.65, 13.1, wx - 2.52, by - 12.92, 13.7, "cream_trim")
        if abs(wx) < 12 or abs(abs(wx) - 48) < 9:
            continue
        add_window_bay(float(wx), by - 13.0, 2.0, 3.9, 10.6)

    # Grand sweeping semicircular central projecting portico + 6 colossal fluted white classical columns!
    add_semicircular_portico(0.0, by - 11.5, 1.4, 14.1, 14.5)
    # Recessed grand central glass atrium curtain wall + wide white mullion grid
    add_box(-6.8, by - 13.25, 1.4, 6.8, by - 12.9, 12.5, "dark_glass")
    for mx in (-6.8, -3.4, 0.0, 3.4, 6.8):
        add_box(mx - 0.14, by - 13.38, 1.4, mx + 0.14, by - 12.88, 12.5, "white_col")
    for mz in (5.2, 8.8, 12.3):
        add_box(-6.9, by - 13.38, mz - 0.14, 6.9, by - 12.88, mz + 0.14, "white_col")
    add_box(-3.1, by - 13.40, 1.4, 3.1, by - 12.88, 4.9, "iron")

    for cx_p, cy_off in ((-12.2, -15.2), (-9.2, -19.6), (-5.2, -22.8), (5.2, -22.8), (9.2, -19.6), (12.2, -15.2)):
        add_fluted_column(cx_p, by + cy_off, 1.4, 11.1, 0.72)

    # Two symmetrical projecting end-wing columned entrance pavilions (Photo 6944c87c!)
    for ex in (-48.0, 48.0):
        add_box(ex - 9.0, by - 17.0, 1.4, ex + 9.0, by + 13.5, 14.7, "ochre_stone")
        add_box(ex - 9.6, by - 17.6, 14.5, ex + 9.6, by + 14.1, 15.35, "cream_trim")
        add_window_bay(ex, by - 17.0, 2.0, 5.2, 10.6)
        for ox in (-6.0, -3.0, 3.0, 6.0):
            add_fluted_column(ex + ox, by - 18.6, 1.4, 10.0, 0.50)
        add_box(ex - 8.6, by - 19.6, 11.4, ex + 8.6, by - 17.0, 12.2, "ochre_stone")
        add_box(ex - 9.0, by - 20.0, 12.2, ex + 9.0, by - 17.0, 12.7, "cream_trim")
        add_lumhs_dome(ex, by - 2.0, 15.3, 5.2, 12.2)

    # HUGE CENTRAL ICONIC GOLDEN-CREAM DOME on stepped clerestory drum!
    add_lumhs_dome(0.0, by, 14.55, 9.6, 22.5)


# --- Materials, Finalize, Export & Preview --------------------------------------------------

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
    sun.rotation_euler = (math.radians(52), math.radians(8), math.radians(150))
    scene.collection.objects.link(sun)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 28
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("lumhs_palace.png", (24, -18, 12), (0, 44, 12)),
        ("lumhs_aerial.png", (62, -48, 38), (0, 38, 10)),
        ("lumhs_gate.png", (12, -118, 6.5), (0, -78, 5.5)),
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
    build_lumhs()
    finalize("lumhs-campus")

    (ROOT / "public/models").mkdir(parents=True, exist_ok=True)
    (ROOT / "art/blender").mkdir(parents=True, exist_ok=True)
    glb_path = ROOT / "public/models/lumhs-campus.glb"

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
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/blender/lumhs-campus.blend"), compress=True)
    paths.save_version = backups
    print("Saved art/blender/lumhs-campus.blend")


if __name__ == "__main__":
    main()
