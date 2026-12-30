"""
Procedural PBR Prop Generator for Pune Metro 3D Scene (Blender 4.0.2 -> glTF GLB).

Generates 5 authentic, optimized, Y-up GLB props (base resting cleanly at Y=0):
  1. bus_shelter.glb  — Modern PMPML / Rainbow BRT Bus Shelter (~4.8m W x 2.75m H x 1.9m D)
  2. street_lamp.glb  — Double-arm Pune Highway LED Streetlight (~2.8m W x 8.5m H)
  3. chai_stall.glb   — Authentic Pune Street Tea / Vada-Pav Tapri (~2.4m W x 2.45m H x 1.5m D)
  4. rain_tree.glb    — Organic Pune Rain Tree / Gulmohar (~8.5m W x 7.5m H)
  5. metro_bench.glb  — Contemporary Maha Metro Platform Bench (~2.2m W x 0.85m H x 0.62m D)

Usage:
  blender --background --python /home/antigravity/pune-metro/tools/blender/gen_props.py

Optional env var:
  PREVIEW_DIR=/path/to/dir  -> also renders 3/4 Cycles CPU preview PNGs of each prop.
"""

import json
import math
import os
import random
import struct
import tempfile
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

OUT_DIR = Path("/home/antigravity/pune-metro/assets/blender/props")
OUT_DIR.mkdir(parents=True, exist_ok=True)

_TEX_TMPDIR = tempfile.TemporaryDirectory(prefix="pune_props_tex_")
TEX_DIR = Path(_TEX_TMPDIR.name)


# ---------------------------------------------------------------------------
# Utility helpers: pure-Python procedural texture synthesis & PBR materials
# ---------------------------------------------------------------------------

def _hash2(x, y, seed=0):
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / float(0xFFFFFF)


def _value_noise(u, v, period=8, seed=0):
    """Tileable smooth 2D value noise in [0, 1]."""
    fx = (u % 1.0) * period
    fy = (v % 1.0) * period
    ix = int(math.floor(fx))
    iy = int(math.floor(fy))
    tx = fx - ix
    ty = fy - iy
    tx = tx * tx * (3.0 - 2.0 * tx)
    ty = ty * ty * (3.0 - 2.0 * ty)
    x0 = ix % period
    y0 = iy % period
    x1 = (ix + 1) % period
    y1 = (iy + 1) % period
    c00 = _hash2(x0, y0, seed)
    c10 = _hash2(x1, y0, seed)
    c01 = _hash2(x0, y1, seed)
    c11 = _hash2(x1, y1, seed)
    a = c00 + (c10 - c00) * tx
    b = c01 + (c11 - c01) * tx
    return a + (b - a) * ty


def _fbm(u, v, octaves=4, base_period=8, seed=0):
    val = 0.0
    amp = 0.5
    norm = 0.0
    p = base_period
    for i in range(octaves):
        val += amp * _value_noise(u, v, p, seed + i * 31)
        norm += amp
        p *= 2
        amp *= 0.5
    return val / norm


def _clamp01(x):
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def _make_image(name, width, height, rgba_flat, colorspace="sRGB"):
    img = bpy.data.images.new(name=name, width=width, height=height, alpha=True)
    img.pixels.foreach_set(rgba_flat)
    img.filepath_raw = str(TEX_DIR / f"{name}.png")
    img.file_format = "PNG"
    img.save()
    # Reload via colorspace after save so glTF exporter embeds crisp PNG bytes
    img_loaded = bpy.data.images.load(img.filepath_raw, check_existing=False)
    bpy.data.images.remove(img)
    img_loaded.name = name
    img_loaded.colorspace_settings.name = colorspace
    img_loaded.pack()
    return img_loaded


def _height_to_normal(height_buf, w, h, strength=2.0):
    out = [0.0] * (w * h * 4)
    for y in range(h):
        ym = (y - 1) % h
        yp = (y + 1) % h
        for x in range(w):
            xm = (x - 1) % w
            xp = (x + 1) % w
            dx = (height_buf[y * w + xp] - height_buf[y * w + xm]) * strength
            dy = (height_buf[yp * w + x] - height_buf[ym * w + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            ln = math.sqrt(nx * nx + ny * ny + nz * nz)
            i = (y * w + x) * 4
            out[i] = (nx / ln) * 0.5 + 0.5
            out[i + 1] = (ny / ln) * 0.5 + 0.5
            out[i + 2] = (nz / ln) * 0.5 + 0.5
            out[i + 3] = 1.0
    return out


def set_bsdf(bsdf, name, value):
    sock = bsdf.inputs.get(name)
    if sock is not None:
        sock.default_value = value


def make_pbr_mat(
    name,
    base_color=(0.5, 0.5, 0.5, 1.0),
    metallic=0.0,
    roughness=0.5,
    specular=0.5,
    emission=None,
    emission_strength=0.0,
    alpha=1.0,
    blend_method="OPAQUE",
    alpha_threshold=0.45,
    double_sided=False,
    color_img=None,
    rough_img=None,
    normal_img=None,
    normal_strength=1.0,
    use_img_alpha=False,
    emission_img=None,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (450, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    set_bsdf(bsdf, "Base Color", base_color)
    set_bsdf(bsdf, "Metallic", metallic)
    set_bsdf(bsdf, "Roughness", roughness)
    set_bsdf(bsdf, "Specular IOR Level", specular)
    set_bsdf(bsdf, "Alpha", alpha)
    if emission is not None and emission_strength > 0.0:
        set_bsdf(bsdf, "Emission Color", emission)
        set_bsdf(bsdf, "Emission Strength", emission_strength)

    if color_img is not None:
        tex_c = nt.nodes.new("ShaderNodeTexImage")
        tex_c.image = color_img
        tex_c.location = (-360, 220)
        nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])
        if use_img_alpha:
            nt.links.new(tex_c.outputs["Alpha"], bsdf.inputs["Alpha"])

    if rough_img is not None:
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = rough_img
        tex_r.location = (-360, -40)
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_img is not None:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = normal_img
        tex_n.location = (-560, -300)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-200, -300)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if emission_img is not None:
        tex_e = nt.nodes.new("ShaderNodeTexImage")
        tex_e.image = emission_img
        tex_e.location = (-360, -520)
        nt.links.new(tex_e.outputs["Color"], bsdf.inputs["Emission Color"])
        set_bsdf(bsdf, "Emission Strength", emission_strength)

    if hasattr(mat, "blend_method"):
        mat.blend_method = blend_method
    if hasattr(mat, "alpha_threshold") and blend_method == "CLIP":
        mat.alpha_threshold = alpha_threshold
    mat.use_backface_culling = not double_sided
    return mat


# --- Procedural Texture Factories ---

def tex_brushed_steel(prefix="brushed", size=256, tint=(0.76, 0.78, 0.80)):
    col = [0.0] * (size * size * 4)
    rgh = [0.0] * (size * size * 4)
    hgt = [0.0] * (size * size)
    for y in range(size):
        v = y / float(size)
        for x in range(size):
            u = x / float(size)
            streak = _fbm(u * 0.25, v * 4.0, octaves=3, base_period=8, seed=11)
            fine = _value_noise(u, v * 16.0, period=32, seed=29)
            h = streak * 0.65 + fine * 0.35
            hgt[y * size + x] = h
            c_mod = 0.88 + h * 0.20
            rv = _clamp01(0.20 + (1.0 - h) * 0.16)
            i = (y * size + x) * 4
            col[i] = _clamp01(tint[0] * c_mod)
            col[i + 1] = _clamp01(tint[1] * c_mod)
            col[i + 2] = _clamp01(tint[2] * c_mod)
            col[i + 3] = 1.0
            rgh[i] = rgh[i + 1] = rgh[i + 2] = rv
            rgh[i + 3] = 1.0
    nrm = _height_to_normal(hgt, size, size, strength=1.2)
    return (
        _make_image(f"{prefix}_col", size, size, col, "sRGB"),
        _make_image(f"{prefix}_rgh", size, size, rgh, "Non-Color"),
        _make_image(f"{prefix}_nrm", size, size, nrm, "Non-Color"),
    )


def tex_galvanized(prefix="galv", size=256):
    col = [0.0] * (size * size * 4)
    rgh = [0.0] * (size * size * 4)
    hgt = [0.0] * (size * size)
    for y in range(size):
        v = y / float(size)
        for x in range(size):
            u = x / float(size)
            spangle = _value_noise(u, v, period=18, seed=71)
            spangle2 = _value_noise(u + 0.13, v + 0.27, period=32, seed=97)
            grain = _fbm(u, v, octaves=3, base_period=6, seed=43)
            # Crystalline faceted metal feel
            pat = round((spangle * 0.6 + spangle2 * 0.4) * 5.0) / 5.0
            h = pat * 0.55 + grain * 0.45
            hgt[y * size + x] = h
            base = 0.58 + pat * 0.15 + (grain - 0.5) * 0.08
            rv = _clamp01(0.30 + (1.0 - pat) * 0.22)
            i = (y * size + x) * 4
            col[i] = _clamp01(base * 0.97)
            col[i + 1] = _clamp01(base * 1.00)
            col[i + 2] = _clamp01(base * 1.04)
            col[i + 3] = 1.0
            rgh[i] = rgh[i + 1] = rgh[i + 2] = rv
            rgh[i + 3] = 1.0
    nrm = _height_to_normal(hgt, size, size, strength=0.9)
    return (
        _make_image(f"{prefix}_col", size, size, col, "sRGB"),
        _make_image(f"{prefix}_rgh", size, size, rgh, "Non-Color"),
        _make_image(f"{prefix}_nrm", size, size, nrm, "Non-Color"),
    )


def tex_perforated_steel(prefix="perf", size=256, cutout=True):
    col = [0.0] * (size * size * 4)
    hgt = [0.0] * (size * size)
    grid_x = 16
    grid_y = 16
    for y in range(size):
        v = y / float(size)
        row = int(v * grid_y)
        fy = (v * grid_y) % 1.0 - 0.5
        offset = 0.5 if (row % 2 == 1) else 0.0
        for x in range(size):
            u = x / float(size)
            fx = (u * grid_x + offset) % 1.0 - 0.5
            dist = math.sqrt(fx * fx + fy * fy)
            hole_r = 0.255
            streak = _value_noise(u * 0.5, v * 8.0, period=16, seed=17)
            c_base = 0.72 + streak * 0.14
            i = (y * size + x) * 4
            if cutout:
                alpha = 0.0 if dist < hole_r else 1.0
                # Soft chamfer rim
                if hole_r <= dist < hole_r + 0.07:
                    c_base *= 0.62
                    hgt[y * size + x] = 0.3
                else:
                    hgt[y * size + x] = 0.85 if dist >= hole_r else 0.0
                col[i] = c_base * 0.96
                col[i + 1] = c_base * 0.98
                col[i + 2] = _clamp01(c_base * 1.02)
                col[i + 3] = alpha
            else:
                if dist < hole_r:
                    col[i] = col[i + 1] = col[i + 2] = 0.14
                    hgt[y * size + x] = 0.05
                elif dist < hole_r + 0.07:
                    col[i] = col[i + 1] = col[i + 2] = c_base * 0.68
                    hgt[y * size + x] = 0.45
                else:
                    col[i] = c_base * 0.96
                    col[i + 1] = c_base * 0.98
                    col[i + 2] = _clamp01(c_base * 1.02)
                    hgt[y * size + x] = 0.9
                col[i + 3] = 1.0
    nrm = _height_to_normal(hgt, size, size, strength=2.6)
    return (
        _make_image(f"{prefix}_col", size, size, col, "sRGB"),
        _make_image(f"{prefix}_nrm", size, size, nrm, "Non-Color"),
    )


def tex_pmpml_route_map(w=256, h=512):
    """Stylized backlit Pune PMPML / Rainbow BRT transit map & timetable kiosk graphic."""
    col = [0.0] * (w * h * 4)

    def put(px, py, r, g, b):
        if 0 <= px < w and 0 <= py < h:
            i = (py * w + px) * 4
            col[i] = _clamp01(r)
            col[i + 1] = _clamp01(g)
            col[i + 2] = _clamp01(b)
            col[i + 3] = 1.0

    def rect(x0, y0, x1, y1, r, g, b):
        for py in range(max(0, y0), min(h, y1)):
            for px in range(max(0, x0), min(w, x1)):
                put(px, py, r, g, b)

    def line(x0, y0, x1, y1, thick, r, g, b):
        steps = max(abs(x1 - x0), abs(y1 - y0), 1) * 2
        for s in range(steps + 1):
            t = s / float(steps)
            cx = int(x0 + (x1 - x0) * t)
            cy = int(y0 + (y1 - y0) * t)
            for dy in range(-thick, thick + 1):
                for dx in range(-thick, thick + 1):
                    if dx * dx + dy * dy <= thick * thick:
                        put(cx + dx, cy + dy, r, g, b)

    def circle(cx, cy, rad, r, g, b):
        for dy in range(-rad, rad + 1):
            for dx in range(-rad, rad + 1):
                if dx * dx + dy * dy <= rad * rad:
                    put(cx + dx, cy + dy, r, g, b)

    # Background warm off-white illuminated panel
    rect(0, 0, w, h, 0.94, 0.95, 0.93)
    # Dark outer frame margin
    rect(0, 0, w, 10, 0.12, 0.14, 0.17)
    rect(0, h - 10, w, h, 0.12, 0.14, 0.17)
    rect(0, 0, 10, h, 0.12, 0.14, 0.17)
    rect(w - 10, 0, w, h, 0.12, 0.14, 0.17)

    # Top header banner (Blender image y=0 is bottom, so top is near h)
    rect(10, h - 86, w - 10, h - 10, 0.86, 0.28, 0.10)  # PMPML saffron-orange header
    rect(10, h - 98, w - 10, h - 86, 0.11, 0.45, 0.30)  # BRT green accent stripe
    # Stylized header graphic blocks (bus icon + title bars)
    rect(24, h - 66, 62, h - 32, 0.97, 0.97, 0.95)
    rect(28, h - 54, 58, h - 37, 0.14, 0.24, 0.34)
    circle(33, h - 66, 5, 0.14, 0.16, 0.18)
    circle(53, h - 66, 5, 0.14, 0.16, 0.18)
    rect(78, h - 46, 224, h - 34, 0.98, 0.96, 0.90)
    rect(78, h - 64, 186, h - 55, 0.98, 0.84, 0.62)

    # Subtle city grid / Mula-Mutha river curve inside map box
    map_y0, map_y1 = 166, h - 112
    rect(20, map_y0, w - 20, map_y1, 0.89, 0.92, 0.90)
    for gx in range(36, w - 24, 28):
        rect(gx, map_y0, gx + 1, map_y1, 0.82, 0.85, 0.83)
    for gy in range(map_y0 + 20, map_y1, 28):
        rect(20, gy, w - 20, gy + 1, 0.82, 0.85, 0.83)

    # Stylized river band
    river_pts = [(22, 305), (72, 290), (124, 272), (178, 286), (234, 304)]
    for i in range(len(river_pts) - 1):
        line(*river_pts[i], *river_pts[i + 1], 7, 0.63, 0.81, 0.91)

    # Metro & BRT route lines (Purple, Aqua, Orange BRT, Green BRT)
    purple = [(44, 184), (78, 226), (118, 272), (156, 330), (196, 382)]
    aqua = [(36, 342), (82, 326), (126, 284), (174, 260), (224, 232)]
    brt_orange = [(36, 238), (94, 248), (150, 268), (218, 346)]
    brt_green = [(108, 180), (120, 230), (138, 304), (152, 384)]

    for pts, color in [
        (purple, (0.48, 0.22, 0.62)),
        (aqua, (0.06, 0.56, 0.68)),
        (brt_orange, (0.90, 0.37, 0.10)),
        (brt_green, (0.14, 0.55, 0.26)),
    ]:
        for i in range(len(pts) - 1):
            line(*pts[i], *pts[i + 1], 3, *color)
        for sx, sy in pts:
            circle(sx, sy, 5, 0.98, 0.98, 0.98)
            circle(sx, sy, 3, *color)

    # Interchange hub marker (Civil Court)
    circle(124, 276, 9, 0.12, 0.14, 0.18)
    circle(124, 276, 6, 0.98, 0.88, 0.20)

    # Lower route schedule / legend panel
    rect(20, 26, w - 20, 152, 0.97, 0.97, 0.96)
    rect(20, 146, w - 20, 152, 0.16, 0.22, 0.28)
    colors = [
        (0.48, 0.22, 0.62),
        (0.06, 0.56, 0.68),
        (0.90, 0.37, 0.10),
        (0.14, 0.55, 0.26),
    ]
    for r_idx, cc in enumerate(colors):
        ry = 122 - r_idx * 24
        rect(30, ry, 58, ry + 13, *cc)
        rect(68, ry + 3, 180, ry + 10, 0.36, 0.40, 0.44)
        rect(192, ry + 3, 224, ry + 10, 0.62, 0.66, 0.70)

    img = _make_image("pmpml_route_map", w, h, col, "sRGB")
    return img


def tex_awning_stripes(w=256, h=128):
    """Orange-and-white weathered corrugated awning stripes."""
    col = [0.0] * (w * h * 4)
    rgh = [0.0] * (w * h * 4)
    for y in range(h):
        v = y / float(h)
        for x in range(w):
            u = x / float(w)
            stripe = int(u * 10.0) % 2
            wear = _fbm(u * 2.0, v * 1.5, octaves=3, base_period=8, seed=53)
            grime = 1.0 - (1.0 - v) * 0.10 - (wear - 0.5) * 0.10
            if stripe == 0:
                r, g, b = 0.86 * grime, 0.30 * grime, 0.09 * grime
            else:
                r, g, b = 0.94 * grime, 0.90 * grime, 0.84 * grime
            rv = _clamp01(0.46 + wear * 0.24)
            i = (y * w + x) * 4
            col[i] = _clamp01(r)
            col[i + 1] = _clamp01(g)
            col[i + 2] = _clamp01(b)
            col[i + 3] = 1.0
            rgh[i] = rgh[i + 1] = rgh[i + 2] = rv
            rgh[i + 3] = 1.0
    return (
        _make_image("chai_awning_col", w, h, col, "sRGB"),
        _make_image("chai_awning_rgh", w, h, rgh, "Non-Color"),
    )


def tex_chai_sign(w=512, h=96):
    """Authentic saffron/maroon/cream Pune Amruttulya fascia graphic band."""
    col = [0.0] * (w * h * 4)

    def set_px(px, py, r, g, b):
        if 0 <= px < w and 0 <= py < h:
            i = (py * w + px) * 4
            col[i], col[i + 1], col[i + 2], col[i + 3] = r, g, b, 1.0

    def fill(x0, y0, x1, y1, r, g, b):
        for py in range(max(0, y0), min(h, y1)):
            for px in range(max(0, x0), min(w, x1)):
                set_px(px, py, r, g, b)

    # Rich saffron orange background with maroon double border
    fill(0, 0, w, h, 0.88, 0.36, 0.08)
    fill(0, 0, w, 10, 0.44, 0.10, 0.08)
    fill(0, h - 10, w, h, 0.44, 0.10, 0.08)
    fill(0, 0, 10, h, 0.44, 0.10, 0.08)
    fill(w - 10, 0, w, h, 0.44, 0.10, 0.08)
    fill(14, 14, w - 14, h - 14, 0.96, 0.88, 0.70)
    fill(19, 19, w - 19, h - 19, 0.84, 0.28, 0.07)

    # Stylized cup emblem on left & right
    for cx in (66, w - 66):
        fill(cx - 18, 28, cx + 18, 56, 0.98, 0.94, 0.84)
        fill(cx - 24, 24, cx + 24, 29, 0.98, 0.94, 0.84)
        fill(cx + 18, 36, cx + 26, 50, 0.98, 0.94, 0.84)
        fill(cx + 18, 40, cx + 22, 46, 0.84, 0.28, 0.07)
        # Steam wisps
        for sx in (cx - 8, cx, cx + 8):
            fill(sx - 2, 60, sx + 2, 74, 0.98, 0.95, 0.88)

    # Stylized geometric lettering blocks evoking bold Devanagari-style headline band
    fill(124, 62, 388, 68, 0.99, 0.94, 0.82)  # Top shirorekha bar
    x_cur = 132
    widths = [24, 18, 28, 16, 22, 26, 20, 18, 28, 20]
    for idx, bw in enumerate(widths):
        fill(x_cur, 32, x_cur + bw, 62, 0.99, 0.94, 0.82)
        if idx % 2 == 0:
            fill(x_cur + 5, 42, x_cur + bw - 5, 52, 0.84, 0.28, 0.07)
        x_cur += bw + 6
    fill(158, 22, 354, 27, 0.44, 0.10, 0.08)

    return _make_image("chai_sign", w, h, col, "sRGB")


def tex_wood(prefix="wood", size=256):
    col = [0.0] * (size * size * 4)
    rgh = [0.0] * (size * size * 4)
    hgt = [0.0] * (size * size)
    for y in range(size):
        v = y / float(size)
        for x in range(size):
            u = x / float(size)
            warp = _fbm(u, v * 0.5, octaves=3, base_period=6, seed=61) * 0.18
            ring = math.sin((u * 9.0 + warp * 10.0) * math.pi * 2.0) * 0.5 + 0.5
            fine = _value_noise(u * 6.0, v * 1.5, period=24, seed=73)
            h = ring * 0.72 + fine * 0.28
            hgt[y * size + x] = h
            i = (y * size + x) * 4
            col[i] = _clamp01(0.24 + h * 0.22)
            col[i + 1] = _clamp01(0.14 + h * 0.13)
            col[i + 2] = _clamp01(0.07 + h * 0.07)
            col[i + 3] = 1.0
            rv = _clamp01(0.60 + (1.0 - h) * 0.24)
            rgh[i] = rgh[i + 1] = rgh[i + 2] = rv
            rgh[i + 3] = 1.0
    nrm = _height_to_normal(hgt, size, size, strength=1.5)
    return (
        _make_image(f"{prefix}_col", size, size, col, "sRGB"),
        _make_image(f"{prefix}_rgh", size, size, rgh, "Non-Color"),
        _make_image(f"{prefix}_nrm", size, size, nrm, "Non-Color"),
    )


def tex_bark(size=256):
    """Deep fissured tropical Rain Tree / Samanea saman bark."""
    col = [0.0] * (size * size * 4)
    rgh = [0.0] * (size * size * 4)
    hgt = [0.0] * (size * size)
    for y in range(size):
        v = y / float(size)
        for x in range(size):
            u = x / float(size)
            warp = _fbm(u, v * 0.5, octaves=3, base_period=6, seed=101)
            furrow = abs(math.sin((u * 10.0 + warp * 1.9) * math.pi))
            ridge = _fbm(u * 2.0, v, octaves=4, base_period=8, seed=131)
            crack = _value_noise(u * 3.0, v * 2.0, period=16, seed=163)
            h = _clamp01(furrow * 0.55 + ridge * 0.35 + crack * 0.10)
            hgt[y * size + x] = h
            moss = _clamp01((_fbm(u, v, octaves=2, base_period=6, seed=191) - 0.62) * 3.0)
            r = 0.15 + h * 0.19
            g = 0.12 + h * 0.16 + moss * 0.09
            b = 0.09 + h * 0.11
            i = (y * size + x) * 4
            col[i] = _clamp01(r)
            col[i + 1] = _clamp01(g)
            col[i + 2] = _clamp01(b)
            col[i + 3] = 1.0
            rv = _clamp01(0.78 + (1.0 - h) * 0.18)
            rgh[i] = rgh[i + 1] = rgh[i + 2] = rv
            rgh[i + 3] = 1.0
    nrm = _height_to_normal(hgt, size, size, strength=4.2)
    return (
        _make_image("bark_col", size, size, col, "sRGB"),
        _make_image("bark_rgh", size, size, rgh, "Non-Color"),
        _make_image("bark_nrm", size, size, nrm, "Non-Color"),
    )


def tex_foliage_cluster(name, base_rgb, tip_rgb, seed=1, size=256):
    """
    Alpha-cutout compound bipinnate leaf-spray texture (Rain Tree / Samanea saman).
    Draws radiating woody twigs bearing paired fern-like elliptical leaflets with
    natural sky gaps for a lacy monsoon silhouette.
    """
    col = [0.0] * (size * size * 4)
    rng = random.Random(seed)

    def paint_ellipse(cx, cy, rx, ry, ang, r, g, b, a=1.0):
        ca = math.cos(ang)
        sa = math.sin(ang)
        rad = int(max(rx, ry) + 2)
        for py in range(max(0, int(cy) - rad), min(size, int(cy) + rad + 1)):
            for px in range(max(0, int(cx) - rad), min(size, int(cx) + rad + 1)):
                dx = px - cx
                dy = py - cy
                lx = (dx * ca + dy * sa) / rx
                ly = (-dx * sa + dy * ca) / ry
                d2 = lx * lx + ly * ly
                if d2 <= 1.0:
                    shade = 0.84 + 0.24 * (1.0 - d2) + 0.08 * ly
                    i = (py * size + px) * 4
                    col[i] = _clamp01(r * shade)
                    col[i + 1] = _clamp01(g * shade)
                    col[i + 2] = _clamp01(b * shade)
                    col[i + 3] = a

    def draw_twig(x0, y0, x1, y1, r, g, b):
        steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 1.5) + 1
        for s in range(steps):
            t = s / float(steps)
            px = int(x0 + (x1 - x0) * t)
            py = int(y0 + (y1 - y0) * t)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if 0 <= px + dx < size and 0 <= py + dy < size:
                        i = ((py + dy) * size + (px + dx)) * 4
                        if col[i + 3] < 0.5:
                            col[i], col[i + 1], col[i + 2], col[i + 3] = r, g, b, 1.0

    cx0, cy0 = size * 0.5, size * 0.5
    num_sprays = 11
    for s in range(num_sprays):
        ang = (s / float(num_sprays)) * math.pi * 2.0 + rng.uniform(-0.18, 0.18)
        length = rng.uniform(size * 0.30, size * 0.44)
        x1 = cx0 + math.cos(ang) * length
        y1 = cy0 + math.sin(ang) * length
        draw_twig(cx0, cy0, x1, y1, 0.16, 0.24, 0.11)

        # Compound leaflet pairs radiating along each spray
        n_pairs = rng.randint(5, 7)
        for p in range(n_pairs):
            t = 0.20 + (p / float(n_pairs - 1)) * 0.78
            px = cx0 + math.cos(ang) * (length * t)
            py = cy0 + math.sin(ang) * (length * t)
            taper = math.sin(t * math.pi * 0.85) * 0.65 + 0.50
            for side in (-1, 1):
                leaf_ang = ang + side * rng.uniform(0.75, 1.15)
                rx = rng.uniform(13.0, 20.0) * taper
                ry = rng.uniform(7.5, 11.5) * taper
                lcx = px + math.cos(leaf_ang) * (rx * 0.75)
                lcy = py + math.sin(leaf_ang) * (rx * 0.75)
                mix_t = _clamp01(t * 0.75 + rng.uniform(-0.15, 0.20))
                rr = base_rgb[0] + (tip_rgb[0] - base_rgb[0]) * mix_t
                gg = base_rgb[1] + (tip_rgb[1] - base_rgb[1]) * mix_t
                bb = base_rgb[2] + (tip_rgb[2] - base_rgb[2]) * mix_t
                paint_ellipse(lcx, lcy, rx, ry, leaf_ang, rr, gg, bb, 1.0)
        # Terminal leaflet
        paint_ellipse(
            x1 + math.cos(ang) * 7.0,
            y1 + math.sin(ang) * 7.0,
            rng.uniform(11.0, 16.0),
            rng.uniform(7.0, 10.0),
            ang,
            tip_rgb[0],
            tip_rgb[1],
            tip_rgb[2],
            1.0,
        )

    # Extra inner core leaflets so cluster center feels rich and lush
    for _ in range(28):
        rad = rng.uniform(6.0, size * 0.22)
        ang = rng.uniform(0.0, math.pi * 2.0)
        lx = cx0 + math.cos(ang) * rad
        ly = cy0 + math.sin(ang) * rad
        mix_t = rng.uniform(0.0, 0.55)
        paint_ellipse(
            lx,
            ly,
            rng.uniform(12.0, 18.0),
            rng.uniform(7.5, 11.5),
            ang + rng.uniform(-0.6, 0.6),
            base_rgb[0] + (tip_rgb[0] - base_rgb[0]) * mix_t,
            base_rgb[1] + (tip_rgb[1] - base_rgb[1]) * mix_t,
            base_rgb[2] + (tip_rgb[2] - base_rgb[2]) * mix_t,
            1.0,
        )

    return _make_image(name, size, size, col, "sRGB")


# ---------------------------------------------------------------------------
# Scene & BMesh geometry helpers
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mesh_obj(name, bm, mat, smooth=False, auto_uv_scale=1.0, custom_uv=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if not custom_uv:
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    u, v = co.x, co.y
                elif ax >= ay:
                    u, v = co.y, co.z
                else:
                    u, v = co.x, co.z
                loop[uv_layer].uv = (u * auto_uv_scale, v * auto_uv_scale)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    if mat is not None:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def bm_add_box(bm, center, size, bevel=0.0, segments=1, rot_euler=(0.0, 0.0, 0.0)):
    sx, sy, sz = size
    mat = (
        Matrix.Translation(Vector(center))
        @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    if bevel > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel,
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    return verts


def bm_add_cyl(bm, p0, p1, r0, r1=None, segs=12, cap=True):
    """Add tapered cylinder/tube directly between world points p0 and p1."""
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    dv = v1 - v0
    length = dv.length
    if length < 1e-6:
        return []
    z_axis = dv.normalized()
    ref = Vector((1.0, 0.0, 0.0)) if abs(z_axis.z) > 0.92 else Vector((0.0, 0.0, 1.0))
    x_axis = ref.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis).normalized()

    ring0 = []
    ring1 = []
    for i in range(segs):
        ang = (i / float(segs)) * math.pi * 2.0
        ca = math.cos(ang)
        sa = math.sin(ang)
        dir_v = x_axis * ca + y_axis * sa
        ring0.append(bm.verts.new(v0 + dir_v * r0))
        ring1.append(bm.verts.new(v1 + dir_v * r1))

    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[ni], ring1[ni], ring1[i]))
    if cap:
        bm.faces.new(list(reversed(ring0)))
        bm.faces.new(ring1)
    return ring0 + ring1


def bm_add_tube_path(bm, points, radii, segs=10, cap=True, uv_layer=None, uv_v_scale=1.0):
    """Loft a smooth circular/octagonal tube along a 3D polyline with parallel transport."""
    n = len(points)
    if n < 2:
        return []
    pts = [Vector(p) for p in points]
    rings = []
    cum_len = 0.0
    prev_t = (pts[1] - pts[0]).normalized()
    ref = Vector((1.0, 0.0, 0.0)) if abs(prev_t.z) > 0.9 else Vector((0.0, 0.0, 1.0))
    normal = ref.cross(prev_t).normalized()
    binorm = prev_t.cross(normal).normalized()

    v_coords = [0.0]
    for i in range(n):
        if i > 0:
            cum_len += (pts[i] - pts[i - 1]).length
            v_coords.append(cum_len * uv_v_scale)
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if i > 0:
            rot = prev_t.rotation_difference(t)
            normal = (rot @ normal).normalized()
            binorm = t.cross(normal).normalized()
            prev_t = t
        rad = radii[i]
        ring = []
        for j in range(segs):
            ang = (j / float(segs)) * math.pi * 2.0
            d = normal * math.cos(ang) + binorm * math.sin(ang)
            ring.append(bm.verts.new(pts[i] + d * rad))
        rings.append(ring)

    for i in range(n - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(segs):
            nj = (j + 1) % segs
            f = bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))
            if uv_layer is not None:
                u0 = j / float(segs)
                u1 = (j + 1) / float(segs)
                v0 = v_coords[i]
                v1 = v_coords[i + 1]
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
    if cap:
        f0 = bm.faces.new(list(reversed(rings[0])))
        f1 = bm.faces.new(rings[-1])
        if uv_layer is not None:
            for l in f0.loops:
                l[uv_layer].uv = (0.5, 0.5)
            for l in f1.loops:
                l[uv_layer].uv = (0.5, 0.5)
    return rings


def bm_add_extruded_profile_x(bm, profile_yz, x0, x1):
    """Extrude a 2D closed polygon profile in the (Y, Z) plane along X from x0 to x1."""
    r0 = [bm.verts.new((x0, y, z)) for (y, z) in profile_yz]
    r1 = [bm.verts.new((x1, y, z)) for (y, z) in profile_yz]
    n = len(profile_yz)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    bm.faces.new(list(reversed(r0)))
    bm.faces.new(r1)
    return r0, r1


def bm_add_extruded_profile_y(bm, profile_xz, y0, y1):
    """Extrude a 2D closed polygon profile in the (X, Z) plane along Y from y0 to y1."""
    r0 = [bm.verts.new((x, y0, z)) for (x, z) in profile_xz]
    r1 = [bm.verts.new((x, y1, z)) for (x, z) in profile_xz]
    n = len(profile_xz)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((r0[i], r1[i], r1[ni], r0[ni]))
    bm.faces.new(r0)
    bm.faces.new(list(reversed(r1)))
    return r0, r1


def bm_add_quad_uv(bm, uv_layer, p0, p1, p2, p3, uvs=((0, 0), (1, 0), (1, 1), (0, 1))):
    vs = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    f = bm.faces.new(vs)
    for l, uv in zip(f.loops, uvs):
        l[uv_layer].uv = uv
    return f


def ground_scene_to_z0():
    """Shift all mesh objects vertically so lowest world vertex rests strictly at Z=0."""
    bpy.context.view_layer.update()
    min_z = float("inf")
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in mesh_objs:
        mw = o.matrix_world
        for v in o.data.vertices:
            wz = (mw @ v.co).z
            if wz < min_z:
                min_z = wz
    if min_z < float("inf") and abs(min_z) > 1e-6:
        for o in mesh_objs:
            o.location.z -= min_z
        bpy.context.view_layer.update()


def compute_scene_stats():
    total_tris = 0
    xs, ys, zs = [], [], []
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        o.data.calc_loop_triangles()
        total_tris += len(o.data.loop_triangles)
        mw = o.matrix_world
        for v in o.data.vertices:
            w = mw @ v.co
            xs.append(w.x)
            ys.append(w.y)
            zs.append(w.z)
    # In glTF Y-up: X=X, Y=Z, Z=-Y
    w = max(xs) - min(xs)
    h = max(zs) - min(zs)
    d = max(ys) - min(ys)
    return {
        "tris": total_tris,
        "w": w,
        "h": h,
        "d": d,
        "min_z_blender": min(zs),
        "max_z_blender": max(zs),
    }


def export_glb(filename):
    ground_scene_to_z0()
    stats = compute_scene_stats()
    out_path = OUT_DIR / filename
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    return out_path, stats


# ---------------------------------------------------------------------------
# 1. bus_shelter.glb — Modern PMPML / Rainbow BRT Bus Shelter
#    ~4.8m W (X) x 2.75m H (Z) x 1.9m D (Y), front open side faces -Y (+Z glTF)
# ---------------------------------------------------------------------------

def build_bus_shelter():
    clear_scene()

    s_col, s_rgh, s_nrm = tex_brushed_steel("bs_steel", 256, (0.78, 0.80, 0.82))
    p_col, p_nrm = tex_perforated_steel("bs_perf", 256, cutout=False)
    map_img = tex_pmpml_route_map(256, 512)

    m_frame = make_pbr_mat("bs_dark_steel", (0.11, 0.13, 0.16, 1.0), metallic=0.72, roughness=0.36, specular=0.55)
    m_trim_orange = make_pbr_mat("bs_pmpml_orange", (0.86, 0.29, 0.08, 1.0), metallic=0.18, roughness=0.34, specular=0.6)
    m_roof_top = make_pbr_mat("bs_roof_slate", (0.17, 0.20, 0.24, 1.0), metallic=0.45, roughness=0.42)
    m_roof_under = make_pbr_mat("bs_roof_soffit", (0.64, 0.67, 0.70, 1.0), metallic=0.58, roughness=0.34)
    m_steel = make_pbr_mat("bs_brushed_steel", metallic=0.92, roughness=0.26, color_img=s_col, rough_img=s_rgh, normal_img=s_nrm, normal_strength=0.45)
    m_perf = make_pbr_mat("bs_perf_steel", metallic=0.90, roughness=0.30, color_img=p_col, normal_img=p_nrm, normal_strength=0.85)
    m_glass = make_pbr_mat(
        "bs_tempered_glass",
        base_color=(0.56, 0.78, 0.82, 1.0),
        metallic=0.05,
        roughness=0.06,
        specular=0.75,
        alpha=0.28,
        blend_method="BLEND",
        double_sided=True,
    )
    m_led = make_pbr_mat(
        "bs_led_strip",
        base_color=(1.0, 0.94, 0.82, 1.0),
        roughness=0.15,
        emission=(1.0, 0.86, 0.60, 1.0),
        emission_strength=4.5,
    )
    m_map = make_pbr_mat(
        "bs_route_map",
        roughness=0.22,
        specular=0.65,
        color_img=map_img,
        emission_img=map_img,
        emission_strength=1.45,
    )
    m_bolt = make_pbr_mat("bs_bolt", (0.68, 0.71, 0.74, 1.0), metallic=0.95, roughness=0.24)

    bm_frame = bmesh.new()
    bm_steel = bmesh.new()
    bm_bolt = bmesh.new()
    bm_glass = bmesh.new()
    bm_orange = bmesh.new()
    bm_roof_top = bmesh.new()
    bm_roof_under = bmesh.new()
    bm_perf = bmesh.new()
    bm_led = bmesh.new()

    # Rear column positions along X; right end houses backlit route map kiosk totem
    col_xs = [-2.05, -0.78, 0.49, 1.76]
    col_y = 0.62

    # Structural rear columns + base plates + anchor bolts
    for cx in col_xs:
        bm_add_box(bm_frame, (cx, col_y, 0.015), (0.28, 0.30, 0.03), bevel=0.004)
        for bx in (-0.09, 0.09):
            for by in (-0.10, 0.10):
                bm_add_cyl(bm_bolt, (cx + bx, col_y + by, 0.03), (cx + bx, col_y + by, 0.048), 0.013, 0.013, segs=6)
        bm_add_box(bm_frame, (cx, col_y, 1.28), (0.11, 0.14, 2.50))

    # Rear horizontal transom rails (top and bottom clamping rails behind glass)
    bm_add_box(bm_frame, (-0.145, col_y - 0.02, 0.24), (3.82, 0.055, 0.055))
    bm_add_box(bm_frame, (-0.145, col_y - 0.02, 2.24), (3.82, 0.055, 0.055))

    # Left side windscreen stanchion post
    left_x = -2.05
    bm_add_box(bm_frame, (left_x, -0.45, 0.015), (0.18, 0.18, 0.03), bevel=0.004)
    bm_add_cyl(bm_bolt, (left_x - 0.055, -0.49, 0.03), (left_x - 0.055, -0.49, 0.046), 0.010, 0.010, segs=6)
    bm_add_cyl(bm_bolt, (left_x + 0.055, -0.41, 0.03), (left_x + 0.055, -0.41, 0.046), 0.010, 0.010, segs=6)
    bm_add_box(bm_frame, (left_x, -0.45, 1.22), (0.07, 0.07, 2.38))
    bm_add_box(bm_frame, (left_x, 0.085, 0.24), (0.045, 1.05, 0.045))

    # Curved cantilevered roof profile function: y in [-0.95, +0.95]
    def roof_z(y):
        # Smooth sweeping curve peaking near center-back and arching down front overhang
        t = (y + 0.95) / 1.90  # 0 at front (-0.95), 1 at back (+0.95)
        return 2.48 + 0.27 * math.sin(t * math.pi * 0.88 + 0.10) - 0.04 * (1.0 - t)

    # 5 curved tapered cantilever roof ribs
    rib_xs = [-2.05, -1.05, -0.05, 0.95, 1.76]
    ys_rib = [-0.92 + i * (1.84 / 9.0) for i in range(10)]
    for rx in rib_xs:
        top_pts = [(y, roof_z(y) - 0.015) for y in ys_rib]
        bot_pts = []
        for y in reversed(ys_rib):
            depth = 0.065 + 0.115 * math.exp(-((y - 0.56) ** 2) / 0.55)
            bot_pts.append((y, roof_z(y) - 0.015 - depth))
        bm_add_extruded_profile_x(bm_frame, top_pts + bot_pts, rx - 0.032, rx + 0.032)

    # Longitudinal steel purlins tying roof ribs together
    for py in (-0.64, -0.18, 0.28, 0.72):
        pz = roof_z(py) - 0.055
        bm_add_box(bm_frame, (0.0, py, pz), (4.68, 0.05, 0.055))

    # Curved roof deck (upper slate cladding + soffit underside + front/rear fascias)
    roof_ys = [-0.95 + i * (1.90 / 10.0) for i in range(11)]
    top_prof = [(y, roof_z(y) + 0.032) for y in roof_ys] + [(y, roof_z(y) + 0.002) for y in reversed(roof_ys)]
    bm_add_extruded_profile_x(bm_roof_top, top_prof, -2.40, 2.40)

    soffit_prof = [(y, roof_z(y) + 0.002) for y in roof_ys] + [(y, roof_z(y) - 0.020) for y in reversed(roof_ys)]
    bm_add_extruded_profile_x(bm_roof_under, soffit_prof, -2.36, 2.36)

    # Front fascia & PMPML orange signature accent strip + end caps
    front_z = roof_z(-0.95)
    bm_add_box(bm_frame, (0.0, -0.945, front_z + 0.006), (4.80, 0.048, 0.072), bevel=0.005)
    bm_add_box(bm_orange, (0.0, -0.972, front_z + 0.004), (4.76, 0.016, 0.044))
    # Curved end fascia trim strips
    side_prof = [(y, roof_z(y) + 0.034) for y in roof_ys] + [(y, roof_z(y) - 0.032) for y in reversed(roof_ys)]
    bm_add_extruded_profile_x(bm_frame, side_prof, -2.405, -2.375)
    bm_add_extruded_profile_x(bm_frame, side_prof, 2.375, 2.405)
    # Rear rain gutter lip
    back_z = roof_z(0.95)
    bm_add_box(bm_frame, (0.0, 0.945, back_z + 0.002), (4.80, 0.055, 0.075))

    # Warm LED soffit light channel under canopy
    led_y = -0.10
    led_z = roof_z(led_y) - 0.055
    bm_add_box(bm_frame, (-0.15, led_y, led_z + 0.014), (3.92, 0.13, 0.032))
    bm_add_box(bm_led, (-0.15, led_y, led_z - 0.006), (3.80, 0.088, 0.016))

    # Rear tempered glass windscreens (3 bays) + stainless steel spider fittings
    glass_y = col_y - 0.068
    bays = [(-1.97, -0.86), (-0.70, 0.41), (0.57, 1.68)]
    for x0, x1 in bays:
        cx = (x0 + x1) * 0.5
        gw = x1 - x0
        bm_add_box(bm_glass, (cx, glass_y, 1.24), (gw, 0.014, 1.94))
        for sx in (x0 + 0.07, x1 - 0.07):
            col_anchor_x = sx - 0.08 if sx < cx else sx + 0.08
            for sz in (0.48, 2.00):
                bm_add_cyl(bm_steel, (sx, glass_y - 0.022, sz), (sx, glass_y + 0.032, sz), 0.022, 0.022, segs=8)
                bm_add_cyl(bm_steel, (sx, glass_y + 0.022, sz), (col_anchor_x, col_y - 0.04, sz), 0.012, 0.014, segs=6)
                bm_add_cyl(bm_bolt, (sx, glass_y - 0.026, sz), (sx, glass_y - 0.019, sz), 0.011, 0.011, segs=6)

    # Left side windscreen glass panel + spider clamps
    side_glass_x = left_x + 0.052
    bm_add_box(bm_glass, (side_glass_x, 0.08, 1.23), (0.014, 0.98, 1.90))
    for sy, anchor_y in ((-0.34, -0.45), (0.50, 0.62)):
        for sz in (0.48, 2.00):
            bm_add_cyl(bm_steel, (side_glass_x - 0.024, sy, sz), (side_glass_x + 0.024, sy, sz), 0.021, 0.021, segs=8)
            bm_add_cyl(bm_steel, (side_glass_x - 0.012, sy, sz), (left_x, anchor_y, sz), 0.011, 0.013, segs=6)

    # Backlit Route Map Kiosk Totem on right wing (X=+2.04, seated cleanly right up to curved soffit)
    tx = 2.04
    ty = 0.02
    bm_add_box(bm_frame, (tx, ty, 0.035), (0.28, 1.18, 0.07), bevel=0.008)  # Plinth base
    bm_add_box(bm_frame, (tx, ty, 1.32), (0.19, 1.06, 2.52), bevel=0.010, segments=1)  # Totem cabinet
    bm_add_box(bm_orange, (tx, ty, 2.46), (0.205, 1.09, 0.09))  # Header accent collar
    # Front-facing compact bus-stop ID plate facing -Y on totem narrow edge
    bm_add_box(bm_orange, (tx, -0.525, 2.00), (0.15, 0.016, 0.24))

    # Illuminated route map graphic panels on BOTH sides of totem (+X and -X)
    bm_map = bmesh.new()
    uv_map = bm_map.loops.layers.uv.verify()
    my0, my1 = ty - 0.45, ty + 0.45
    mz0, mz1 = 0.28, 2.32
    bm_add_quad_uv(
        bm_map, uv_map,
        (tx + 0.098, my0, mz0),
        (tx + 0.098, my1, mz0),
        (tx + 0.098, my1, mz1),
        (tx + 0.098, my0, mz1),
    )
    bm_add_quad_uv(
        bm_map, uv_map,
        (tx - 0.098, my1, mz0),
        (tx - 0.098, my0, mz0),
        (tx - 0.098, my0, mz1),
        (tx - 0.098, my1, mz1),
    )

    # Stainless Steel Waiting Bench with tubular supports & perforated slats
    bx0, bx1 = -1.62, 1.22
    bcx = (bx0 + bx1) * 0.5
    bw = bx1 - bx0
    for lx in (-1.28, -0.20, 0.88):
        bm_add_cyl(bm_steel, (lx, 0.14, 0.012), (lx, 0.14, 0.41), 0.028, 0.028, segs=8)
        bm_add_cyl(bm_steel, (lx, 0.14, 0.0), (lx, 0.14, 0.016), 0.068, 0.068, segs=10)
        bm_add_cyl(bm_steel, (lx, 0.24, 0.39), (lx, 0.44, 0.84), 0.022, 0.022, segs=8)
        bm_add_cyl(bm_steel, (lx, -0.06, 0.41), (lx, 0.34, 0.41), 0.022, 0.022, segs=8)
    bm_add_cyl(bm_steel, (bx0 + 0.08, 0.14, 0.385), (bx1 - 0.08, 0.14, 0.385), 0.024, 0.024, segs=8)

    seat_slats = [(-0.08, 0.432, 0.14), (0.04, 0.422, 0.04), (0.16, 0.420, -0.05), (0.28, 0.426, -0.14)]
    for sy, sz, tilt in seat_slats:
        bm_add_box(bm_perf, (bcx, sy, sz), (bw, 0.098, 0.018), rot_euler=(tilt, 0.0, 0.0))
    back_slats = [(0.38, 0.56, -1.32), (0.41, 0.68, -1.35), (0.44, 0.80, -1.38)]
    for sy, sz, tilt in back_slats:
        bm_add_box(bm_perf, (bcx, sy, sz), (bw, 0.095, 0.018), rot_euler=(tilt, 0.0, 0.0))
    for ax in (bx0 + 0.02, bcx, bx1 - 0.02):
        arm_pts = [
            (ax, -0.06, 0.44),
            (ax, -0.09, 0.56),
            (ax, -0.02, 0.64),
            (ax, 0.28, 0.64),
            (ax, 0.38, 0.56),
        ]
        bm_add_tube_path(bm_steel, arm_pts, [0.016] * len(arm_pts), segs=7)

    make_mesh_obj("bs_frame", bm_frame, m_frame)
    make_mesh_obj("bs_orange", bm_orange, m_trim_orange)
    make_mesh_obj("bs_roof_top", bm_roof_top, m_roof_top, smooth=True)
    make_mesh_obj("bs_roof_under", bm_roof_under, m_roof_under, smooth=True)
    make_mesh_obj("bs_steel", bm_steel, m_steel, smooth=True)
    make_mesh_obj("bs_bolt", bm_bolt, m_bolt)
    make_mesh_obj("bs_perf", bm_perf, m_perf, auto_uv_scale=1.35)
    make_mesh_obj("bs_glass", bm_glass, m_glass)
    make_mesh_obj("bs_led", bm_led, m_led)
    make_mesh_obj("bs_map", bm_map, m_map, custom_uv=True)

    return export_glb("bus_shelter.glb")


# ---------------------------------------------------------------------------
# 2. street_lamp.glb — Double-Arm Pune Highway LED Streetlight
#    ~2.8m W (X) x 8.5m H (Z)
# ---------------------------------------------------------------------------

def build_street_lamp():
    clear_scene()

    g_col, g_rgh, g_nrm = tex_galvanized("sl_galv", 256)
    m_galv = make_pbr_mat(
        "sl_galvanized_steel",
        metallic=0.86,
        roughness=0.36,
        color_img=g_col,
        rough_img=g_rgh,
        normal_img=g_nrm,
        normal_strength=0.45,
    )
    m_head = make_pbr_mat("sl_luminaire_body", (0.17, 0.20, 0.23, 1.0), metallic=0.78, roughness=0.34, specular=0.6)
    m_accent = make_pbr_mat("sl_collar_dark", (0.13, 0.16, 0.19, 1.0), metallic=0.75, roughness=0.40)
    m_bolt = make_pbr_mat("sl_anchor_bolt", (0.64, 0.67, 0.70, 1.0), metallic=0.92, roughness=0.28)
    m_led = make_pbr_mat(
        "sl_led_lens",
        base_color=(1.0, 0.94, 0.80, 1.0),
        roughness=0.12,
        emission=(1.0, 0.88, 0.66, 1.0),
        emission_strength=5.2,
    )

    bm_mast = bmesh.new()
    bm_accent = bmesh.new()
    bm_head = bmesh.new()
    bm_bolt = bmesh.new()
    bm_led = bmesh.new()

    # Heavy chamfered base flange plate (rests at Z=0)
    bm_add_box(bm_mast, (0.0, 0.0, 0.018), (0.44, 0.44, 0.036), bevel=0.008)
    # 4 corner trapezoidal gusset stiffener ribs
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        ca, sa = math.cos(ang), math.sin(ang)
        tx, ty = -sa * 0.010, ca * 0.010
        p0 = Vector((ca * 0.105, sa * 0.105, 0.035))
        p1 = Vector((ca * 0.195, sa * 0.195, 0.035))
        p2 = Vector((ca * 0.100, sa * 0.100, 0.24))
        v_a = [bm_mast.verts.new(p + Vector((tx, ty, 0))) for p in (p0, p1, p2)]
        v_b = [bm_mast.verts.new(p - Vector((tx, ty, 0))) for p in (p0, p1, p2)]
        bm_mast.faces.new(v_a)
        bm_mast.faces.new(list(reversed(v_b)))
        for i in range(3):
            ni = (i + 1) % 3
            bm_mast.faces.new((v_a[i], v_b[i], v_b[ni], v_a[ni]))

    # 4 anchor bolts + flat washers
    for bx in (-0.16, 0.16):
        for by in (-0.16, 0.16):
            bm_add_cyl(bm_bolt, (bx, by, 0.036), (bx, by, 0.044), 0.028, 0.028, segs=10)
            bm_add_cyl(bm_bolt, (bx, by, 0.044), (bx, by, 0.088), 0.016, 0.016, segs=6)
            bm_add_cyl(bm_bolt, (bx, by, 0.044), (bx, by, 0.066), 0.024, 0.024, segs=6)

    # Tapered octagonal mast shaft (0.036m to 7.82m)
    uv_m = bm_mast.loops.layers.uv.verify()
    mast_pts = [
        (0.0, 0.0, 0.036),
        (0.0, 0.0, 1.80),
        (0.0, 0.0, 4.20),
        (0.0, 0.0, 6.80),
        (0.0, 0.0, 7.82),
    ]
    mast_rads = [0.118, 0.098, 0.078, 0.058, 0.050]
    bm_add_tube_path(bm_mast, mast_pts, mast_rads, segs=8, cap=True, uv_layer=uv_m, uv_v_scale=0.55)

    # Inspection service hatch door collar on lower mast (-Y front side)
    bm_add_box(bm_accent, (0.0, -0.102, 1.15), (0.125, 0.024, 0.56), bevel=0.005)
    bm_add_box(bm_mast, (0.0, -0.112, 1.15), (0.098, 0.012, 0.50), bevel=0.003)
    bm_add_cyl(bm_bolt, (0.0, -0.116, 1.32), (0.0, -0.124, 1.32), 0.010, 0.010, segs=6)

    # Decorative mid collar & top twin-arm bracket collar + finial cap
    bm_add_cyl(bm_accent, (0.0, 0.0, 7.36), (0.0, 0.0, 7.84), 0.068, 0.062, segs=8)
    bm_add_cyl(bm_accent, (0.0, 0.0, 7.32), (0.0, 0.0, 7.37), 0.080, 0.080, segs=8)
    bm_add_cyl(bm_accent, (0.0, 0.0, 7.84), (0.0, 0.0, 7.98), 0.066, 0.012, segs=8)

    # Twin curved outreach arms + diagonal structural braces + finned LED luminaires
    for side in (-1.0, 1.0):
        arm_pts = []
        arm_rads = []
        n_seg = 9
        for i in range(n_seg):
            t = i / float(n_seg - 1)
            # Sweeping highway outreach arm -> total tip-to-tip width ~2.80m, peak height ~8.50m
            ax = side * (0.045 + 0.945 * (t ** 0.92))
            az = 7.56 + 0.91 * math.sin(t * math.pi * 0.62) - 0.05 * (t ** 3)
            arm_pts.append((ax, 0.0, az))
            arm_rads.append(0.036 * (1.0 - 0.25 * t))
        bm_add_tube_path(bm_mast, arm_pts, arm_rads, segs=8, cap=True, uv_layer=uv_m, uv_v_scale=1.2)

        # Diagonal steel tension brace strut connecting flush from mast collar directly into arm_pts[4]
        brace_target = Vector(arm_pts[4])
        bm_add_cyl(bm_accent, (side * 0.055, 0.0, 7.16), brace_target, 0.017, 0.015, segs=8)

        # Die-cast LED luminaire head at arm tip
        end_p = Vector(arm_pts[-1])
        tilt_y = -side * math.radians(5.0)
        head_center = end_p + Vector((side * 0.16, 0.0, 0.012))
        # Slip-fitter neck clamp
        bm_add_cyl(
            bm_accent,
            end_p - Vector((side * 0.06, 0.0, 0.01)),
            end_p + Vector((side * 0.06, 0.0, 0.01)),
            0.040,
            0.038,
            segs=8,
        )
        # Main aerodynamic shoebox body
        bm_add_box(bm_head, head_center, (0.50, 0.27, 0.072), bevel=0.014, segments=1, rot_euler=(0.0, tilt_y, 0.0))
        # Upper stepped electronics cowl
        bm_add_box(
            bm_head,
            head_center + Vector((-side * 0.06, 0.0, 0.044)),
            (0.32, 0.20, 0.032),
            bevel=0.008,
            rot_euler=(0.0, tilt_y, 0.0),
        )
        # Modeled longitudinal cooling fins across top of luminaire
        for fy in (-0.105, -0.070, -0.035, 0.0, 0.035, 0.070, 0.105):
            bm_add_box(
                bm_head,
                head_center + Vector((side * 0.08, fy, 0.042)),
                (0.28, 0.010, 0.022),
                rot_euler=(0.0, tilt_y, 0.0),
            )
        # Underside emissive LED lens face
        bm_add_box(
            bm_led,
            head_center + Vector((side * 0.04, 0.0, -0.036)),
            (0.36, 0.19, 0.012),
            rot_euler=(0.0, tilt_y, 0.0),
        )
        # Bezel framing ribs under LED lens (subtle dual-module feel)
        bm_add_box(
            bm_accent,
            head_center + Vector((side * 0.04, 0.0, -0.040)),
            (0.020, 0.20, 0.014),
            rot_euler=(0.0, tilt_y, 0.0),
        )

    make_mesh_obj("sl_mast", bm_mast, m_galv, smooth=False, custom_uv=True)
    make_mesh_obj("sl_accent", bm_accent, m_accent)
    make_mesh_obj("sl_head", bm_head, m_head)
    make_mesh_obj("sl_bolt", bm_bolt, m_bolt)
    make_mesh_obj("sl_led", bm_led, m_led)

    return export_glb("street_lamp.glb")


# ---------------------------------------------------------------------------
# 3. chai_stall.glb — Authentic Pune Street Tea / Vada-Pav Tapri
#    ~2.4m W (X) x 2.45m H (Z) x 1.5m D (Y), front customer side faces -Y
# ---------------------------------------------------------------------------

def build_chai_stall():
    clear_scene()

    s_col, s_rgh, s_nrm = tex_brushed_steel("cs_steel", 256, (0.76, 0.78, 0.80))
    aw_col, aw_rgh = tex_awning_stripes(256, 128)
    sign_img = tex_chai_sign(512, 96)
    w_col, w_rgh, w_nrm = tex_wood("cs_wood", 256)

    m_frame = make_pbr_mat("cs_steel_frame", (0.14, 0.22, 0.25, 1.0), metallic=0.68, roughness=0.42)
    m_panel_orange = make_pbr_mat("cs_tapri_orange", (0.82, 0.30, 0.08, 1.0), metallic=0.10, roughness=0.52)
    m_panel_cream = make_pbr_mat("cs_tapri_cream", (0.89, 0.82, 0.68, 1.0), metallic=0.08, roughness=0.55)
    m_steel = make_pbr_mat("cs_brushed_steel", metallic=0.92, roughness=0.25, color_img=s_col, rough_img=s_rgh, normal_img=s_nrm, normal_strength=0.45)
    m_awning = make_pbr_mat("cs_awning_striped", metallic=0.32, roughness=0.52, color_img=aw_col, rough_img=aw_rgh, double_sided=True)
    m_sign = make_pbr_mat("cs_signboard", roughness=0.38, color_img=sign_img, emission_img=sign_img, emission_strength=0.45)
    m_glass = make_pbr_mat("cs_display_glass", (0.68, 0.84, 0.86, 1.0), metallic=0.04, roughness=0.06, specular=0.75, alpha=0.24, blend_method="BLEND", double_sided=True)
    m_brass = make_pbr_mat("cs_brass", (0.78, 0.56, 0.20, 1.0), metallic=0.94, roughness=0.24)
    m_iron = make_pbr_mat("cs_cast_iron", (0.11, 0.11, 0.12, 1.0), metallic=0.62, roughness=0.68)
    m_wood = make_pbr_mat("cs_stool_wood", roughness=0.68, color_img=w_col, rough_img=w_rgh, normal_img=w_nrm, normal_strength=0.65)
    m_chai = make_pbr_mat("cs_chai_liquid", (0.58, 0.28, 0.10, 1.0), roughness=0.14, specular=0.65)
    m_snack = make_pbr_mat("cs_vadapav", (0.76, 0.48, 0.19, 1.0), roughness=0.82)
    m_flame = make_pbr_mat("cs_burner_glow", (0.20, 0.62, 1.0, 1.0), emission=(0.24, 0.68, 1.0, 1.0), emission_strength=3.5)
    m_bulb = make_pbr_mat("cs_warm_bulb", (1.0, 0.90, 0.68, 1.0), emission=(1.0, 0.82, 0.48, 1.0), emission_strength=5.5)

    bm_frame = bmesh.new()
    bm_orange = bmesh.new()
    bm_cream = bmesh.new()
    bm_steel = bmesh.new()
    bm_glass = bmesh.new()
    bm_brass = bmesh.new()
    bm_iron = bmesh.new()
    bm_wood = bmesh.new()
    bm_chai = bmesh.new()
    bm_snack = bmesh.new()
    bm_flame = bmesh.new()
    bm_bulb = bmesh.new()

    # Main stall body placed from Y=-0.06 to +0.68 (leaving front space Y=-0.75 to -0.10 for 2 stools)
    cab_y0, cab_y1 = -0.06, 0.68
    cab_cy = (cab_y0 + cab_y1) * 0.5
    cab_d = cab_y1 - cab_y0

    # 4 corner structural tubular posts + rubber leveling feet (Z=0 exact)
    posts = [
        (-0.98, cab_y0 + 0.02, 2.22),
        (0.98, cab_y0 + 0.02, 2.22),
        (-0.98, cab_y1 - 0.02, 2.40),
        (0.98, cab_y1 - 0.02, 2.40),
    ]
    for px, py, ph in posts:
        bm_add_cyl(bm_iron, (px, py, 0.0), (px, py, 0.03), 0.036, 0.036, segs=8)
        bm_add_box(bm_frame, (px, py, ph * 0.5 + 0.015), (0.044, 0.044, ph - 0.03), bevel=0.004)

    # Lower sheet-metal paneled stall cabinet (saffron/orange + cream band + kickplate)
    bm_add_box(bm_iron, (0.0, cab_cy, 0.075), (1.92, cab_d - 0.04, 0.09))
    bm_add_box(bm_orange, (0.0, cab_cy, 0.36), (1.94, cab_d - 0.02, 0.48), bevel=0.005)
    bm_add_box(bm_cream, (0.0, cab_cy, 0.74), (1.94, cab_d - 0.02, 0.30), bevel=0.005)
    # Decorative vertical panel ribs on front face
    for rx in (-0.64, 0.0, 0.64):
        bm_add_box(bm_frame, (rx, cab_y0, 0.50), (0.028, 0.018, 0.78), bevel=0.002)

    # Brushed stainless steel counter top (rolled lip + side/rear splashback)
    bm_add_box(bm_steel, (0.0, cab_cy - 0.04, 0.915), (2.06, cab_d + 0.14, 0.042), bevel=0.008)
    bm_add_box(bm_steel, (0.0, cab_y1 + 0.01, 1.00), (2.04, 0.022, 0.15), bevel=0.004)
    # Rear upper steel service rail / canister shelf
    bm_add_box(bm_steel, (0.0, cab_y1 - 0.12, 1.66), (1.94, 0.24, 0.022), bevel=0.003)
    bm_add_cyl(bm_steel, (-0.92, cab_y1 - 0.24, 1.50), (0.92, cab_y1 - 0.24, 1.50), 0.009, 0.009, segs=8)
    # Sugar/tea canisters on shelf
    for cx, ch, rad, m_bm in [(-0.62, 0.18, 0.062, bm_steel), (-0.42, 0.16, 0.056, bm_brass), (-0.24, 0.14, 0.050, bm_steel)]:
        bm_add_cyl(m_bm, (cx, cab_y1 - 0.12, 1.67), (cx, cab_y1 - 0.12, 1.67 + ch), rad, rad, segs=12)
        bm_add_cyl(bm_iron, (cx, cab_y1 - 0.12, 1.67 + ch), (cx, cab_y1 - 0.12, 1.67 + ch + 0.02), rad * 0.4, rad * 0.3, segs=8)

    # Angled Glass Snack Display Case (Vada-Pav / Samosa showcase on left side)
    gx0, gx1 = -0.90, -0.06
    gcx = (gx0 + gx1) * 0.5
    gw = gx1 - gx0
    gy_f, gy_b = 0.02, 0.46
    gz0, gz1_f, gz1_b = 0.936, 1.33, 1.44
    # Frame rails
    for fx in (gx0, gx1):
        bm_add_box(bm_steel, (fx, (gy_f + gy_b) * 0.5, gz0 + 0.01), (0.020, gy_b - gy_f, 0.020))
        bm_add_box(bm_steel, (fx, gy_f, (gz0 + gz1_f) * 0.5), (0.020, 0.020, gz1_f - gz0))
        bm_add_box(bm_steel, (fx, gy_b, (gz0 + gz1_b) * 0.5), (0.020, 0.020, gz1_b - gz0))
        bm_add_cyl(bm_steel, (fx, gy_f, gz1_f), (fx, gy_b, gz1_b), 0.010, 0.010, segs=6)
    bm_add_box(bm_steel, (gcx, gy_f, gz1_f), (gw, 0.020, 0.020))
    bm_add_box(bm_steel, (gcx, gy_b, gz1_b), (gw, 0.020, 0.020))
    # Tempered glass panes (angled front, flat top slope, sides)
    bm_add_box(bm_glass, (gcx, gy_f + 0.008, (gz0 + gz1_f) * 0.5), (gw - 0.02, 0.008, gz1_f - gz0 - 0.02))
    bm_add_box(
        bm_glass,
        (gcx, (gy_f + gy_b) * 0.5, (gz1_f + gz1_b) * 0.5),
        (gw - 0.02, math.hypot(gy_b - gy_f, gz1_b - gz1_f), 0.008),
        rot_euler=(math.atan2(gz1_b - gz1_f, gy_b - gy_f), 0.0, 0.0),
    )
    for fx in (gx0 + 0.006, gx1 - 0.006):
        bm_add_box(bm_glass, (fx, (gy_f + gy_b) * 0.5, (gz0 + gz1_f) * 0.5), (0.008, gy_b - gy_f - 0.02, gz1_f - gz0 - 0.02))
    # Stainless display tray + Vada-Pav / Bun-Maska stack inside
    bm_add_box(bm_steel, (gcx, 0.24, 0.96), (gw - 0.08, 0.34, 0.014))
    bm_add_box(bm_steel, (gcx, 0.26, 1.15), (gw - 0.08, 0.28, 0.012))
    for vx in (-0.72, -0.56, -0.40, -0.24):
        bm_add_cyl(bm_snack, (vx, 0.19, 0.97), (vx, 0.19, 1.03), 0.052, 0.044, segs=8)
        bm_add_cyl(bm_snack, (vx, 0.31, 0.97), (vx, 0.31, 1.03), 0.052, 0.044, segs=8)
    for vx in (-0.66, -0.48, -0.30):
        bm_add_cyl(bm_snack, (vx, 0.26, 1.16), (vx, 0.26, 1.21), 0.046, 0.036, segs=8)

    # Single-burner commercial LPG Gas Stove + Brass Tea Kettle (right side of counter)
    stx, sty = 0.38, 0.30
    bm_add_box(bm_steel, (stx, sty, 0.995), (0.38, 0.38, 0.11), bevel=0.008)
    bm_add_cyl(bm_iron, (stx, sty, 1.05), (stx, sty, 1.072), 0.078, 0.074, segs=12)
    # Subtle gas flame ring glow
    bm_add_cyl(bm_flame, (stx, sty, 1.064), (stx, sty, 1.078), 0.084, 0.080, segs=12)
    # 4 spider grate arms
    for ang_deg in (0, 90, 180, 270):
        ang = math.radians(ang_deg)
        p0 = (stx + math.cos(ang) * 0.05, sty + math.sin(ang) * 0.05, 1.084)
        p1 = (stx + math.cos(ang) * 0.16, sty + math.sin(ang) * 0.16, 1.084)
        bm_add_cyl(bm_iron, p0, p1, 0.008, 0.008, segs=6)
    # Brass regulator knob facing -Y
    bm_add_cyl(bm_brass, (stx, sty - 0.19, 0.99), (stx, sty - 0.23, 0.99), 0.022, 0.020, segs=10)

    # Brass Indian Chai Kettle perched on gas stove grate
    k_z = 1.090
    bm_add_cyl(bm_brass, (stx, sty, k_z), (stx, sty, k_z + 0.045), 0.095, 0.125, segs=14)
    bm_add_cyl(bm_brass, (stx, sty, k_z + 0.045), (stx, sty, k_z + 0.145), 0.125, 0.105, segs=14)
    bm_add_cyl(bm_brass, (stx, sty, k_z + 0.145), (stx, sty, k_z + 0.178), 0.096, 0.050, segs=12)
    bm_add_cyl(bm_iron, (stx, sty, k_z + 0.178), (stx, sty, k_z + 0.205), 0.018, 0.022, segs=8)
    # Curved kettle spout
    spout_pts = [
        (stx + 0.10, sty - 0.02, k_z + 0.06),
        (stx + 0.16, sty - 0.03, k_z + 0.11),
        (stx + 0.195, sty - 0.04, k_z + 0.18),
    ]
    bm_add_tube_path(bm_brass, spout_pts, [0.024, 0.018, 0.012], segs=8)
    # Arched kettle handle
    h_pts = [
        (stx - 0.11, sty, k_z + 0.12),
        (stx - 0.09, sty, k_z + 0.26),
        (stx, sty, k_z + 0.28),
        (stx + 0.09, sty, k_z + 0.26),
        (stx + 0.11, sty, k_z + 0.12),
    ]
    bm_add_tube_path(bm_iron, h_pts, [0.008] * len(h_pts), segs=6)

    # Cutting Chai cup tray right next to stove
    tx, ty = 0.78, 0.18
    bm_add_box(bm_steel, (tx, ty, 0.946), (0.30, 0.24, 0.016), bevel=0.003)
    for gx, gy in [(tx - 0.08, ty - 0.055), (tx + 0.01, ty - 0.055), (tx + 0.09, ty - 0.045), (tx - 0.035, ty + 0.045), (tx + 0.065, ty + 0.055)]:
        bm_add_cyl(bm_glass, (gx, gy, 0.954), (gx, gy, 1.045), 0.023, 0.031, segs=8)
        bm_add_cyl(bm_chai, (gx, gy, 0.958), (gx, gy, 1.018), 0.020, 0.026, segs=8)

    # Hanging kettle/cups rack rod suspended across front header
    bm_add_cyl(bm_steel, (-0.90, cab_y0 + 0.06, 1.82), (0.90, cab_y0 + 0.06, 1.82), 0.009, 0.009, segs=8)
    for hx in (-0.52, -0.32, -0.12, 0.56):
        bm_add_cyl(bm_iron, (hx, cab_y0 + 0.06, 1.82), (hx, cab_y0 + 0.06, 1.75), 0.004, 0.004, segs=6)
        bm_add_cyl(bm_brass, (hx, cab_y0 + 0.06, 1.69), (hx, cab_y0 + 0.06, 1.75), 0.028, 0.022, segs=8)

    # Fascia signboard strip (Pune Amruttulya graphic)
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_add_box(bm_frame, (0.0, cab_y0 - 0.01, 2.02), (1.98, 0.035, 0.30), bevel=0.005)
    bm_add_quad_uv(
        bm_sign, uv_sign,
        (-0.96, cab_y0 - 0.030, 1.89),
        (0.96, cab_y0 - 0.030, 1.89),
        (0.96, cab_y0 - 0.030, 2.15),
        (-0.96, cab_y0 - 0.030, 2.15),
    )

    # Hanging warm bulb centered inside stall above kettle/display (clear of signboard!)
    bm_add_cyl(bm_iron, (0.04, 0.16, 2.30), (0.04, 0.16, 2.02), 0.005, 0.005, segs=6)
    bm_add_cyl(bm_bulb, (0.04, 0.16, 1.95), (0.04, 0.16, 2.02), 0.036, 0.022, segs=10)

    # Front diagonal cantilever struts & top side purlins tucked cleanly below corrugated wave troughs
    for sx in (-0.98, 0.98):
        bm_add_cyl(bm_frame, (sx, cab_y0 + 0.02, 1.80), (sx, -0.62, 2.085), 0.016, 0.016, segs=6)
        bm_add_cyl(bm_frame, (sx, -0.68, 2.075), (sx, 0.72, 2.365), 0.018, 0.018, segs=6)
    bm_add_box(bm_frame, (0.0, -0.66, 2.070), (2.34, 0.030, 0.024))
    bm_add_box(bm_frame, (0.0, 0.68, 2.370), (2.34, 0.030, 0.024))

    # Orange-and-white striped CORRUGATED sheet canopy (2.40m W x 1.48m D, sloping Z=2.45 back -> Z=2.12 front)
    bm_awning = bmesh.new()
    uv_aw = bm_awning.loops.layers.uv.verify()
    aw_w = 2.40
    aw_y0, aw_y1 = -0.74, 0.74
    aw_z0, aw_z1 = 2.12, 2.45
    nx = 40
    ny = 2
    thick = 0.010
    top_grid = []
    bot_grid = []
    for ix in range(nx + 1):
        u = ix / float(nx)
        x = -aw_w * 0.5 + u * aw_w
        wave = math.sin(u * 15.0 * math.pi * 2.0) * 0.026
        col_t = []
        col_b = []
        for iy in range(ny + 1):
            v = iy / float(ny)
            y = aw_y0 + v * (aw_y1 - aw_y0)
            z = aw_z0 + v * (aw_z1 - aw_z0) + wave
            col_t.append(bm_awning.verts.new((x, y, z + thick * 0.5)))
            col_b.append(bm_awning.verts.new((x, y, z - thick * 0.5)))
        top_grid.append(col_t)
        bot_grid.append(col_b)
    for ix in range(nx):
        u0 = ix / float(nx)
        u1 = (ix + 1) / float(nx)
        for iy in range(ny):
            v0 = iy / float(ny)
            v1 = (iy + 1) / float(ny)
            ft = bm_awning.faces.new((top_grid[ix][iy], top_grid[ix + 1][iy], top_grid[ix + 1][iy + 1], top_grid[ix][iy + 1]))
            ft.loops[0][uv_aw].uv = (u0, v0)
            ft.loops[1][uv_aw].uv = (u1, v0)
            ft.loops[2][uv_aw].uv = (u1, v1)
            ft.loops[3][uv_aw].uv = (u0, v1)
            fb = bm_awning.faces.new((bot_grid[ix][iy], bot_grid[ix][iy + 1], bot_grid[ix + 1][iy + 1], bot_grid[ix + 1][iy]))
            fb.loops[0][uv_aw].uv = (u0, v0)
            fb.loops[1][uv_aw].uv = (u0, v1)
            fb.loops[2][uv_aw].uv = (u1, v1)
            fb.loops[3][uv_aw].uv = (u1, v0)

    # 2 Low Wooden Bench Stools tucked out front (Y~-0.46, Z=0 exact)
    for sx, sy, yaw in [(-0.48, -0.46, 0.08), (0.46, -0.48, -0.10)]:
        rot_m = Matrix.Translation((sx, sy, 0.0)) @ Matrix.Rotation(yaw, 4, "Z")
        tmp = bmesh.new()
        bm_add_box(tmp, (0.0, 0.0, 0.43), (0.40, 0.28, 0.036), bevel=0.005)
        for lx in (-0.15, 0.15):
            for ly in (-0.10, 0.10):
                bm_add_cyl(tmp, (lx * 1.12, ly * 1.14, 0.0), (lx, ly, 0.42), 0.019, 0.021, segs=6)
        bm_add_box(tmp, (0.0, -0.11, 0.16), (0.31, 0.024, 0.032))
        bm_add_box(tmp, (0.0, 0.11, 0.16), (0.31, 0.024, 0.032))
        bm_add_box(tmp, (-0.16, 0.0, 0.16), (0.024, 0.21, 0.032))
        bm_add_box(tmp, (0.16, 0.0, 0.16), (0.024, 0.21, 0.032))
        bmesh.ops.transform(tmp, matrix=rot_m, verts=tmp.verts)
        # Merge into bm_wood
        vmap = {v: bm_wood.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            bm_wood.faces.new([vmap[v] for v in f.verts])
        tmp.free()

    make_mesh_obj("cs_frame", bm_frame, m_frame)
    make_mesh_obj("cs_orange", bm_orange, m_panel_orange)
    make_mesh_obj("cs_cream", bm_cream, m_panel_cream)
    make_mesh_obj("cs_steel", bm_steel, m_steel, smooth=True)
    make_mesh_obj("cs_glass", bm_glass, m_glass)
    make_mesh_obj("cs_brass", bm_brass, m_brass, smooth=True)
    make_mesh_obj("cs_iron", bm_iron, m_iron)
    make_mesh_obj("cs_wood", bm_wood, m_wood, auto_uv_scale=2.0)
    make_mesh_obj("cs_chai", bm_chai, m_chai, smooth=True)
    make_mesh_obj("cs_snack", bm_snack, m_snack, smooth=True)
    make_mesh_obj("cs_flame", bm_flame, m_flame, smooth=True)
    make_mesh_obj("cs_bulb", bm_bulb, m_bulb, smooth=True)
    make_mesh_obj("cs_awning", bm_awning, m_awning, smooth=True, custom_uv=True)
    make_mesh_obj("cs_sign", bm_sign, m_sign, custom_uv=True)

    return export_glb("chai_stall.glb")


# ---------------------------------------------------------------------------
# 4. rain_tree.glb — Iconic Organic Pune Rain Tree / Samanea saman
#    ~8.5m W x 7.5m H (umbrella branching trunk + layered botanical leaf pads)
# ---------------------------------------------------------------------------

def _bezier_curve(pts, samples):
    """Evaluate quadratic or cubic Bezier polyline."""
    out = []
    for i in range(samples):
        t = i / float(samples - 1)
        mt = 1.0 - t
        if len(pts) == 3:
            p = pts[0] * (mt * mt) + pts[1] * (2.0 * mt * t) + pts[2] * (t * t)
        else:
            p = (
                pts[0] * (mt ** 3)
                + pts[1] * (3.0 * mt * mt * t)
                + pts[2] * (3.0 * mt * t * t)
                + pts[3] * (t ** 3)
            )
        out.append(p)
    return out


def _add_leaf_pad_card(bm, uv_layer, center, radius, yaw, pitch, roll, dome=0.20):
    """
    Create a gently arched 3x3-vert (8 tri) botanical frond pad so canopy reads
    lush and layered from ground level, eye level, and elevated drone views.
    """
    rot = Euler((pitch, roll, yaw), "XYZ").to_matrix()
    grid = []
    for iy in range(3):
        v = iy / 2.0
        ly = (v - 0.5) * 2.0 * radius
        row = []
        for ix in range(3):
            u = ix / 2.0
            lx = (u - 0.5) * 2.0 * radius
            r2 = ((u - 0.5) * 2.0) ** 2 + ((v - 0.5) * 2.0) ** 2
            lz = (1.0 - r2 * 0.5) * dome * radius
            p = center + rot @ Vector((lx, ly, lz))
            row.append(bm.verts.new(p))
        grid.append(row)
    for iy in range(2):
        for ix in range(2):
            f = bm.faces.new((
                grid[iy][ix],
                grid[iy][ix + 1],
                grid[iy + 1][ix + 1],
                grid[iy + 1][ix],
            ))
            uvs = [
                (ix / 2.0, iy / 2.0),
                ((ix + 1) / 2.0, iy / 2.0),
                ((ix + 1) / 2.0, (iy + 1) / 2.0),
                (ix / 2.0, (iy + 1) / 2.0),
            ]
            for l, uv in zip(f.loops, uvs):
                l[uv_layer].uv = uv


def build_rain_tree():
    clear_scene()
    rng = random.Random(2026)

    b_col, b_rgh, b_nrm = tex_bark(256)
    m_bark = make_pbr_mat(
        "rt_bark",
        metallic=0.0,
        roughness=0.88,
        specular=0.28,
        color_img=b_col,
        rough_img=b_rgh,
        normal_img=b_nrm,
        normal_strength=1.35,
    )

    leaf_img_dark = tex_foliage_cluster("rt_leaf_dark", (0.11, 0.25, 0.11), (0.20, 0.39, 0.15), seed=101)
    leaf_img_mid = tex_foliage_cluster("rt_leaf_mid", (0.17, 0.36, 0.13), (0.29, 0.52, 0.18), seed=202)
    leaf_img_sun = tex_foliage_cluster("rt_leaf_sun", (0.24, 0.46, 0.15), (0.40, 0.65, 0.22), seed=303)

    m_leaf_dark = make_pbr_mat("rt_foliage_dark", roughness=0.72, specular=0.30, color_img=leaf_img_dark, blend_method="CLIP", alpha_threshold=0.40, double_sided=True, use_img_alpha=True)
    m_leaf_mid = make_pbr_mat("rt_foliage_mid", roughness=0.68, specular=0.32, color_img=leaf_img_mid, blend_method="CLIP", alpha_threshold=0.40, double_sided=True, use_img_alpha=True)
    m_leaf_sun = make_pbr_mat("rt_foliage_sun", roughness=0.64, specular=0.35, color_img=leaf_img_sun, blend_method="CLIP", alpha_threshold=0.40, double_sided=True, use_img_alpha=True)

    bm_bark = bmesh.new()
    uv_bark = bm_bark.loops.layers.uv.verify()

    # Tapered, organically curving main trunk
    trunk_pts = _bezier_curve(
        [Vector((0.0, 0.0, 0.0)), Vector((0.12, -0.06, 0.90)), Vector((-0.08, 0.10, 1.85)), Vector((0.04, 0.02, 2.55))],
        samples=8,
    )
    trunk_rads = [0.46, 0.37, 0.33, 0.30, 0.28, 0.27, 0.26, 0.25]
    bm_add_tube_path(bm_bark, trunk_pts, trunk_rads, segs=10, cap=True, uv_layer=uv_bark, uv_v_scale=0.65)

    # 5 organic buttress root flares anchoring cleanly at Z=0
    for r_idx in range(5):
        ang = (r_idx / 5.0) * math.pi * 2.0 + rng.uniform(-0.34, 0.34)
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        flare_r = rng.uniform(0.50, 0.68)
        r_pts = _bezier_curve(
            [
                Vector((0.0, 0.0, rng.uniform(0.70, 0.96))) + d * 0.14,
                d * (flare_r * 0.58) + Vector((0.0, 0.0, 0.30)),
                d * flare_r + Vector((0.0, 0.0, 0.0)),
            ],
            samples=4,
        )
        bm_add_tube_path(bm_bark, r_pts, [0.15, 0.12, 0.095, 0.075], segs=6, cap=True, uv_layer=uv_bark, uv_v_scale=0.9)

    # 5 curving primary limbs creating iconic ~8.5m wide Rain Tree umbrella skeleton
    fork_pt = trunk_pts[-1] - Vector((0.0, 0.0, 0.18))
    primary_specs = [
        # (azimuth_deg, radial_reach, z_peak, z_end, start_r)
        (12, 2.25, 4.45, 5.25, 0.18),
        (84, 2.05, 4.75, 5.65, 0.17),
        (158, 2.30, 4.30, 5.05, 0.19),
        (232, 2.15, 4.65, 5.48, 0.17),
        (304, 1.98, 4.20, 4.92, 0.16),
    ]
    canopy_centers = []
    for az_deg, reach, z_mid, z_end, r0 in primary_specs:
        ang = math.radians(az_deg)
        dir_xy = Vector((math.cos(ang), math.sin(ang), 0.0))
        perp_xy = Vector((-math.sin(ang), math.cos(ang), 0.0))
        sway = rng.uniform(-0.28, 0.28)
        p0 = fork_pt + dir_xy * 0.08
        p1 = fork_pt + dir_xy * (reach * 0.36) + perp_xy * sway + Vector((0.0, 0.0, (z_mid - fork_pt.z) * 0.62))
        p2 = fork_pt + dir_xy * (reach * 0.72) - perp_xy * (sway * 0.5) + Vector((0.0, 0.0, z_mid - fork_pt.z))
        p3 = Vector((0.0, 0.0, z_end)) + dir_xy * reach
        limb_pts = _bezier_curve([p0, p1, p2, p3], samples=6)
        limb_rads = [r0, r0 * 0.80, r0 * 0.64, r0 * 0.48, r0 * 0.35, r0 * 0.24]
        bm_add_tube_path(bm_bark, limb_pts, limb_rads, segs=7, cap=True, uv_layer=uv_bark, uv_v_scale=0.65)
        canopy_centers.append((p3, 1.02))

        # 3 secondary spreading sub-limbs per primary limb
        for sub_idx, (t_frac, side_ang_deg, s_reach, dz) in enumerate([
            (0.45, -34, 1.02, 0.92),
            (0.62, 36, 1.08, 0.84),
            (0.84, -10, 0.85, 0.76),
        ]):
            idx = min(len(limb_pts) - 1, max(1, int(round(t_frac * (len(limb_pts) - 1)))))
            sp0 = limb_pts[idx]
            sa = ang + math.radians(side_ang_deg + rng.uniform(-10, 10))
            sd = Vector((math.cos(sa), math.sin(sa), 0.0))
            sp1 = sp0 + sd * (s_reach * 0.52) + Vector((0.0, 0.0, dz * 0.68))
            sp2 = sp0 + sd * s_reach + Vector((0.0, 0.0, dz))
            sub_pts = _bezier_curve([sp0, sp1, sp2], samples=4)
            sr0 = limb_rads[idx] * 0.74
            bm_add_tube_path(bm_bark, sub_pts, [sr0, sr0 * 0.72, sr0 * 0.48, sr0 * 0.26], segs=5, cap=True, uv_layer=uv_bark, uv_v_scale=0.9)
            canopy_centers.append((sp2, 0.96 + (0.12 if sub_idx == 2 else 0.0)))

    # Add central upper crown fork branch so umbrella canopy rises softly to ~7.5m
    c_pts = _bezier_curve([fork_pt, fork_pt + Vector((-0.10, 0.12, 1.75)), Vector((0.08, -0.05, 6.25))], samples=4)
    bm_add_tube_path(bm_bark, c_pts, [0.16, 0.12, 0.08, 0.05], segs=6, cap=True, uv_layer=uv_bark, uv_v_scale=0.65)
    canopy_centers.append((c_pts[-1], 1.38))

    # Build layered asymmetrical flat-topped botanical foliage clusters (3 monsoon green tiers)
    bm_dark = bmesh.new()
    uv_dark = bm_dark.loops.layers.uv.verify()
    bm_mid = bmesh.new()
    uv_mid = bm_mid.loops.layers.uv.verify()
    bm_sun = bmesh.new()
    uv_sun = bm_sun.loops.layers.uv.verify()

    for c_pos, c_rad in canopy_centers:
        # 1) Lower shaded frond pads (slightly domed to soften underside silhouette)
        for _ in range(3):
            off = Vector((rng.uniform(-0.72, 0.72) * c_rad, rng.uniform(-0.72, 0.72) * c_rad, rng.uniform(-0.32, 0.14)))
            _add_leaf_pad_card(
                bm_dark, uv_dark,
                c_pos + off,
                radius=rng.uniform(0.72, 0.98),
                yaw=rng.uniform(0, math.pi * 2),
                pitch=rng.uniform(-0.55, 0.55),
                roll=rng.uniform(-0.55, 0.55),
                dome=rng.uniform(0.28, 0.42),
            )
        # 2) Mid lush monsoon canopy pads (varied pitch/roll softens side-view profile)
        for j in range(4):
            ang = (j / 4.0) * math.pi * 2.0 + rng.uniform(-0.4, 0.4)
            rr = rng.uniform(0.18, 0.78) * c_rad
            off = Vector((math.cos(ang) * rr, math.sin(ang) * rr, rng.uniform(0.05, 0.55)))
            _add_leaf_pad_card(
                bm_mid, uv_mid,
                c_pos + off,
                radius=rng.uniform(0.72, 1.02),
                yaw=rng.uniform(0, math.pi * 2),
                pitch=rng.uniform(-0.68, 0.68),
                roll=rng.uniform(-0.68, 0.68),
                dome=rng.uniform(0.26, 0.42),
            )
        # 3) Sunlit flat-topped crown pads capping upper silhouette (~7.5m peak)
        for _ in range(3):
            off = Vector((rng.uniform(-0.60, 0.60) * c_rad, rng.uniform(-0.60, 0.60) * c_rad, rng.uniform(0.32, 0.88)))
            pos = c_pos + off
            if pos.z > 7.30:
                pos.z = 7.30 - rng.uniform(0.0, 0.30)
            _add_leaf_pad_card(
                bm_sun, uv_sun,
                pos,
                radius=rng.uniform(0.74, 1.00),
                yaw=rng.uniform(0, math.pi * 2),
                pitch=rng.uniform(-0.36, 0.36),
                roll=rng.uniform(-0.36, 0.36),
                dome=rng.uniform(0.22, 0.36),
            )

    # Extra bridging angled spray cards between sub-crowns for lush volumetric continuity
    for _ in range(30):
        ang = rng.uniform(0.0, math.pi * 2.0)
        rad = rng.uniform(0.35, 2.35)
        z = rng.uniform(4.75, 6.55) + (1.0 - rad / 2.6) * 0.58
        pos = Vector((math.cos(ang) * rad, math.sin(ang) * rad, z))
        target_bm, target_uv = (bm_mid, uv_mid) if z < 5.75 else (bm_sun, uv_sun)
        _add_leaf_pad_card(
            target_bm, target_uv,
            pos,
            radius=rng.uniform(0.78, 1.06),
            yaw=rng.uniform(0, math.pi * 2),
            pitch=rng.uniform(-0.72, 0.72),
            roll=rng.uniform(-0.72, 0.72),
            dome=0.34,
        )

    make_mesh_obj("rt_bark", bm_bark, m_bark, smooth=True, custom_uv=True)

    # Create leaf meshes with soft upward-blended hemispherical custom normals for lush sunlight shading
    crown_center = Vector((0.0, 0.0, 4.4))
    for name, bm, mat in [
        ("rt_leaves_dark", bm_dark, m_leaf_dark),
        ("rt_leaves_mid", bm_mid, m_leaf_mid),
        ("rt_leaves_sun", bm_sun, m_leaf_sun),
    ]:
        obj = make_mesh_obj(name, bm, mat, smooth=True, custom_uv=True)
        mesh = obj.data
        normals = []
        for v in mesh.vertices:
            d = (v.co - crown_center)
            if d.length < 1e-4:
                d = Vector((0.0, 0.0, 1.0))
            else:
                d.normalize()
            # Bias upward so flat-top crown catches sunlight smoothly
            n = (d * 0.55 + Vector((0.0, 0.0, 0.85))).normalized()
            normals.append(n)
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
        mesh.normals_split_custom_set_from_vertices(normals)

    return export_glb("rain_tree.glb")


# ---------------------------------------------------------------------------
# 5. metro_bench.glb — Contemporary Maha Metro Stainless Platform Bench
#    ~2.2m W (X) x 0.85m H (Z) x 0.62m D (Y), front faces -Y (+Z glTF)
# ---------------------------------------------------------------------------

def build_metro_bench():
    clear_scene()

    s_col, s_rgh, s_nrm = tex_brushed_steel("mb_steel", 256, (0.80, 0.82, 0.84))
    pm_col, pm_nrm = tex_perforated_steel("mb_perf_cut", 256, cutout=True)

    m_steel = make_pbr_mat(
        "mb_brushed_steel",
        metallic=0.94,
        roughness=0.24,
        color_img=s_col,
        rough_img=s_rgh,
        normal_img=s_nrm,
        normal_strength=0.45,
    )
    m_perf = make_pbr_mat(
        "mb_perf_backrest",
        metallic=0.92,
        roughness=0.28,
        color_img=pm_col,
        normal_img=pm_nrm,
        normal_strength=0.80,
        blend_method="CLIP",
        alpha_threshold=0.45,
        double_sided=True,
        use_img_alpha=True,
    )
    m_cast = make_pbr_mat("mb_cast_aluminum", (0.58, 0.61, 0.65, 1.0), metallic=0.84, roughness=0.40, specular=0.55)
    m_accent = make_pbr_mat("mb_metro_aqua", (0.09, 0.46, 0.64, 1.0), metallic=0.38, roughness=0.34, specular=0.6)
    m_bolt = make_pbr_mat("mb_bolt", (0.74, 0.77, 0.80, 1.0), metallic=0.96, roughness=0.22)

    bm_steel = bmesh.new()
    bm_cast = bmesh.new()
    bm_accent = bmesh.new()
    bm_bolt = bmesh.new()
    bm_perf = bmesh.new()

    bench_w = 2.16  # + side end trims reaches ~2.20m total W

    # Ergonomic curved seat shell extruded across X (depth Y: -0.29 front lip to +0.18 rear bend)
    seat_curve_top = [
        (-0.290, 0.405),
        (-0.270, 0.436),
        (-0.210, 0.450),
        (-0.110, 0.440),
        (0.010, 0.422),
        (0.115, 0.415),
        (0.175, 0.432),
        (0.205, 0.470),
    ]
    thick = 0.022
    seat_bot = [(y, z - thick) for (y, z) in reversed(seat_curve_top)]
    bm_add_extruded_profile_x(bm_steel, seat_curve_top + seat_bot, -bench_w * 0.5, bench_w * 0.5)

    # Rounded front bullnose cap trim & side cheek steel edge caps
    bm_add_cyl(bm_steel, (-bench_w * 0.5 - 0.012, -0.285, 0.415), (bench_w * 0.5 + 0.012, -0.285, 0.415), 0.018, 0.018, segs=10)
    for sx in (-bench_w * 0.5 - 0.008, bench_w * 0.5 + 0.008):
        bm_add_extruded_profile_x(bm_cast, seat_curve_top + seat_bot, sx - 0.010, sx + 0.010)

    # Contoured backrest tubular perimeter frame (solid brushed stainless steel)
    br_y_bot, br_z_bot = 0.215, 0.495
    br_y_top, br_z_top = 0.298, 0.842
    # Horizontal top and bottom rails
    bm_add_cyl(bm_steel, (-1.06, br_y_top, br_z_top), (1.06, br_y_top, br_z_top), 0.018, 0.018, segs=10)
    bm_add_cyl(bm_steel, (-1.06, br_y_bot, br_z_bot), (1.06, br_y_bot, br_z_bot), 0.017, 0.017, segs=10)
    # Left & right vertical backrest frame rails
    for sx in (-1.06, 1.06):
        bm_add_cyl(bm_steel, (sx, br_y_bot, br_z_bot), (sx, br_y_top, br_z_top), 0.017, 0.017, segs=10)
    # Subtle rear stiffener spine bar behind backrest center
    bm_add_box(bm_cast, (0.0, 0.275, 0.668), (2.06, 0.016, 0.028), rot_euler=(-0.23, 0.0, 0.0))

    # Perforated backrest inner curved panel (alpha-cutout MASK holes so light passes through!)
    uv_perf = bm_perf.loops.layers.uv.verify()
    nx_p = 10
    ny_p = 3
    p_grid = []
    for ix in range(nx_p + 1):
        u = ix / float(nx_p)
        x = -1.045 + u * 2.09
        col = []
        for iy in range(ny_p + 1):
            v = iy / float(ny_p)
            y = br_y_bot + v * (br_y_top - br_y_bot) + 0.014 * math.sin(v * math.pi)
            z = br_z_bot + v * (br_z_top - br_z_bot)
            col.append(bm_perf.verts.new((x, y, z)))
        p_grid.append(col)
    for ix in range(nx_p):
        for iy in range(ny_p):
            f = bm_perf.faces.new((
                p_grid[ix][iy],
                p_grid[ix + 1][iy],
                p_grid[ix + 1][iy + 1],
                p_grid[ix][iy + 1],
            ))
            f.loops[0][uv_perf].uv = (ix / float(nx_p) * 3.8, iy / float(ny_p) * 0.72)
            f.loops[1][uv_perf].uv = ((ix + 1) / float(nx_p) * 3.8, iy / float(ny_p) * 0.72)
            f.loops[2][uv_perf].uv = ((ix + 1) / float(nx_p) * 3.8, (iy + 1) / float(ny_p) * 0.72)
            f.loops[3][uv_perf].uv = (ix / float(nx_p) * 3.8, (iy + 1) / float(ny_p) * 0.72)

    # 2 Chamfered Cast-Aluminum Support Legs + dorsal backrest brackets + anchor floor plates
    for lx in (-0.74, 0.74):
        # Sculpted A-cradle side profile in (Y, Z)
        leg_prof = [
            (-0.24, 0.018),
            (-0.15, 0.018),
            (-0.08, 0.25),
            (-0.20, 0.415),
            (-0.13, 0.415),
            (-0.02, 0.305),
            (0.06, 0.305),
            (0.145, 0.405),
            (0.205, 0.405),
            (0.11, 0.245),
            (0.20, 0.018),
            (0.29, 0.018),
            (0.21, 0.265),
            (0.275, 0.485),
            (0.220, 0.485),
            (0.13, 0.35),
            (-0.14, 0.35),
        ]
        # Clean simplified solid sculptural trapezoid leg + dual rear spine brackets (avoids concave cap artifacts)
        bm_leg_base = [
            (-0.24, 0.018),
            (-0.15, 0.018),
            (-0.02, 0.295),
            (0.18, 0.018),
            (0.27, 0.018),
            (0.17, 0.388),
            (-0.16, 0.388),
        ]
        bm_add_extruded_profile_x(bm_cast, bm_leg_base, lx - 0.036, lx + 0.036)
        # Upper cradle bevel pad tucked cleanly beneath curved seat shell underside
        bm_add_box(bm_cast, (lx, 0.005, 0.376), (0.092, 0.38, 0.028), bevel=0.005)
        # Dorsal cast bracket tucked cleanly BEHIND seat rear crease & backrest (zero poke-through!)
        dorsal_pts = [
            (lx, 0.165, 0.365),
            (lx, 0.242, 0.445),
            (lx, 0.268, 0.515),
            (lx, 0.326, 0.805),
        ]
        bm_add_tube_path(bm_cast, dorsal_pts, [0.024, 0.020, 0.018, 0.016], segs=6)
        # Subtle Maha Metro aqua anodized cheek accent badge on outer leg face
        sign_side = -1.0 if lx < 0 else 1.0
        bm_add_box(bm_accent, (lx + sign_side * 0.039, 0.0, 0.33), (0.008, 0.20, 0.032), bevel=0.002)
        # Oval floor mounting flange plate (Z=0 exact) + anchor bolts
        bm_add_box(bm_cast, (lx, 0.015, 0.009), (0.14, 0.56, 0.018), bevel=0.006)
        for by in (-0.23, 0.26):
            for bx_off in (-0.042, 0.042):
                bm_add_cyl(bm_bolt, (lx + bx_off, by, 0.018), (lx + bx_off, by, 0.032), 0.009, 0.009, segs=6)

    # Horizontal cylindrical steel tie-beam joining both leg cradles under seat
    bm_add_cyl(bm_cast, (-0.74, 0.015, 0.295), (0.74, 0.015, 0.295), 0.028, 0.028, segs=12)

    # 3 Stainless tubular loop armrests (left, center anti-sleep divider, right)
    for ax in (-1.04, 0.0, 1.04):
        arm_pts = [
            (ax, -0.22, 0.44),
            (ax, -0.23, 0.55),
            (ax, -0.17, 0.618),
            (ax, 0.14, 0.618),
            (ax, 0.23, 0.555),
            (ax, 0.22, 0.49),
        ]
        bm_add_tube_path(bm_steel, arm_pts, [0.017] * len(arm_pts), segs=10)
        # Mounting escutcheon collars at seat entry
        bm_add_cyl(bm_cast, (ax, -0.22, 0.432), (ax, -0.22, 0.458), 0.026, 0.022, segs=10)

    make_mesh_obj("mb_steel", bm_steel, m_steel, smooth=True, auto_uv_scale=1.6)
    make_mesh_obj("mb_cast", bm_cast, m_cast)
    make_mesh_obj("mb_accent", bm_accent, m_accent)
    make_mesh_obj("mb_bolt", bm_bolt, m_bolt)
    make_mesh_obj("mb_perf", bm_perf, m_perf, smooth=True, custom_uv=True)

    return export_glb("metro_bench.glb")


# ---------------------------------------------------------------------------
# Optional preview renderer (Cycles CPU, saved outside repo if PREVIEW_DIR set)
# ---------------------------------------------------------------------------

def render_preview(name, preview_dir, stats):
    preview_dir = Path(preview_dir)
    preview_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 20
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 640
    scene.render.resolution_y = 480
    scene.render.image_settings.file_format = "PNG"

    # Subtle ground plane for contact shadow check (not exported!)
    bpy.ops.mesh.primitive_plane_add(size=max(stats["w"], stats["h"], 4.0) * 4.0, location=(0, 0, -0.002))
    gnd = bpy.context.active_object
    mg = bpy.data.materials.new("prev_gnd")
    mg.use_nodes = True
    bsdf = mg.node_tree.nodes.get("Principled BSDF")
    set_bsdf(bsdf, "Base Color", (0.72, 0.72, 0.70, 1.0))
    set_bsdf(bsdf, "Roughness", 0.90)
    gnd.data.materials.append(mg)

    # Neutral bright studio sky world
    world = bpy.data.worlds.new("prev_world")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.76, 0.84, 0.92, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    # Warm sunlight key
    bpy.ops.object.light_add(type="SUN", location=(6, -7, 10))
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(38)), "XYZ")

    # Aim camera at prop bounding box center from 3/4 front (-Y)
    target = Vector((0.0, 0.0, stats["h"] * 0.48))
    span = max(stats["w"], stats["h"], stats["d"] * 1.2)
    dist = span * 1.65
    cam_pos = target + Vector((dist * 0.58, -dist * 0.82, dist * 0.28))
    bpy.ops.object.camera_add(location=cam_pos)
    cam = bpy.context.active_object
    cam.data.lens = 42
    direction = target - cam_pos
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    out_png = preview_dir / f"{name}.png"
    scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# Direct GLB binary verification (reads glTF JSON chunk & vertex bounds)
# ---------------------------------------------------------------------------

def verify_glb(glb_path):
    data = glb_path.read_bytes()
    magic, version, total_len = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67 and version == 2, f"Invalid GLB header in {glb_path}"
    json_len, json_type = struct.unpack_from("<II", data, 12)
    assert json_type == 0x4E4F534A
    gltf = json.loads(data[20:20 + json_len].decode("utf-8"))

    # Compute exact world bounds (glTF Y-up) from POSITION accessors & node matrices
    def node_mat(node):
        if "matrix" in node:
            m = node["matrix"]
            return Matrix([
                [m[0], m[4], m[8], m[12]],
                [m[1], m[5], m[9], m[13]],
                [m[2], m[6], m[10], m[14]],
                [m[3], m[7], m[11], m[15]],
            ])
        t = node.get("translation", [0, 0, 0])
        r = node.get("rotation", [0, 0, 0, 1])  # xyzw
        s = node.get("scale", [1, 1, 1])
        from mathutils import Quaternion
        q = Quaternion((r[3], r[0], r[1], r[2]))
        return Matrix.Translation(t) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((s[0], s[1], s[2], 1.0))

    min_v = [float("inf")] * 3
    max_v = [float("-inf")] * 3
    tris = 0

    def walk(node_idx, parent_m):
        nonlocal tris
        node = gltf["nodes"][node_idx]
        wm = parent_m @ node_mat(node)
        if "mesh" in node:
            mesh = gltf["meshes"][node["mesh"]]
            for prim in mesh["primitives"]:
                idx_acc = gltf["accessors"][prim["indices"]]
                tris += idx_acc["count"] // 3
                pos_acc = gltf["accessors"][prim["attributes"]["POSITION"]]
                pmin, pmax = pos_acc["min"], pos_acc["max"]
                for cx in (pmin[0], pmax[0]):
                    for cy in (pmin[1], pmax[1]):
                        for cz in (pmin[2], pmax[2]):
                            w = wm @ Vector((cx, cy, cz))
                            min_v[0] = min(min_v[0], w.x)
                            min_v[1] = min(min_v[1], w.y)
                            min_v[2] = min(min_v[2], w.z)
                            max_v[0] = max(max_v[0], w.x)
                            max_v[1] = max(max_v[1], w.y)
                            max_v[2] = max(max_v[2], w.z)
        for ch in node.get("children", []):
            walk(ch, wm)

    scene_idx = gltf.get("scene", 0)
    for root_idx in gltf["scenes"][scene_idx]["nodes"]:
        walk(root_idx, Matrix.Identity(4))

    return {
        "file": glb_path.name,
        "bytes": len(data),
        "tris": tris,
        "materials": len(gltf.get("materials", [])),
        "images": len(gltf.get("images", [])),
        "w": max_v[0] - min_v[0],
        "h": max_v[1] - min_v[1],
        "d": max_v[2] - min_v[2],
        "min_y": min_v[1],
    }


def main():
    preview_dir = os.environ.get("PREVIEW_DIR", "")
    builders = [
        ("bus_shelter", build_bus_shelter),
        ("street_lamp", build_street_lamp),
        ("chai_stall", build_chai_stall),
        ("rain_tree", build_rain_tree),
        ("metro_bench", build_metro_bench),
    ]
    report = []
    for name, fn in builders:
        print(f"\n=== Building {name}.glb ===")
        glb_path, stats = fn()
        v = verify_glb(glb_path)
        report.append(v)
        print(
            f"[GLB VERIFY] {v['file']}: {v['bytes']:,} bytes | "
            f"{v['tris']:,} tris | {v['materials']} mats | {v['images']} imgs | "
            f"W={v['w']:.3f}m x H={v['h']:.3f}m x D={v['d']:.3f}m | min_y={v['min_y']:.6f}"
        )
        if preview_dir:
            render_preview(name, preview_dir, stats)

    print("\n================ FINAL PROP SUMMARY ================")
    for v in report:
        print(
            f"  {v['file']:<16} {v['bytes']:>9,} B  "
            f"tris={v['tris']:>5,}  "
            f"size=({v['w']:.2f} x {v['h']:.2f} x {v['d']:.2f} m)  "
            f"min_y={v['min_y']:.5f}"
        )
    print("====================================================")
    _TEX_TMPDIR.cleanup()


if __name__ == "__main__":
    main()
