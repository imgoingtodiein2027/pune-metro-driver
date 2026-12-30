#!/usr/bin/env python3
"""Generate photorealistic, game-ready Pune / PCMC architectural GLB assets.

Outputs strictly to /home/antigravity/pune-metro/assets/blender/buildings/:
  1. pcmc_apartment.glb         (~14m W x 18m H x 12m D)
  2. puneri_wada.glb            (~12m W x 8.5m H x 10m D)
  3. pune_commercial_tower.glb  (~16m W x 24m H x 14m D)

Run headlessly with:
  blender --background --python /home/antigravity/pune-metro/tools/blender/gen_buildings.py

Compatible with Blender 4.0.2 (uses version-safe Principled BSDF socket names
and pure-stdlib procedural PNG texture synthesis embedded directly in GLB).
"""

import math
import os
import random
import struct
import tempfile
import zlib

import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_DIR = "/home/antigravity/pune-metro/assets/blender/buildings"
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Pure-Python PNG writer + seamless procedural PBR texture generators
# ---------------------------------------------------------------------------

def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def write_png_rgb(path: str, width: int, height: int, pixels_rgb: bytearray) -> None:
    """Write 8-bit RGB bytearray (top-to-bottom scanlines) to a PNG file."""
    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)  # filter type None
        start = y * stride
        raw.extend(pixels_rgb[start:start + stride])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(_png_chunk(b"IHDR", ihdr))
        f.write(_png_chunk(b"IDAT", idat))
        f.write(_png_chunk(b"IEND", b""))


def _clamp8(v: float) -> int:
    if v <= 0.0:
        return 0
    if v >= 1.0:
        return 255
    return int(v * 255.0 + 0.5)


def _hash2(ix: int, iy: int, seed: int) -> float:
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / float(0x1000000)


def _tile_noise(u: float, v: float, period: int, seed: int) -> float:
    """Smooth periodic 2D value noise in [0, 1]."""
    x = u * period
    y = v * period
    x0 = math.floor(x) % period
    y0 = math.floor(y) % period
    x1 = (x0 + 1) % period
    y1 = (y0 + 1) % period
    fx = x - math.floor(x)
    fy = y - math.floor(y)
    sx = fx * fx * (3.0 - 2.0 * fx)
    sy = fy * fy * (3.0 - 2.0 * fy)
    n00 = _hash2(x0, y0, seed)
    n10 = _hash2(x1, y0, seed)
    n01 = _hash2(x0, y1, seed)
    n11 = _hash2(x1, y1, seed)
    nx0 = n00 + (n10 - n00) * sx
    nx1 = n01 + (n11 - n01) * sx
    return nx0 + (nx1 - nx0) * sy


def _fbm(u: float, v: float, base_period: int, octaves: int, seed: int) -> float:
    total = 0.0
    amp = 0.5
    norm = 0.0
    p = base_period
    for i in range(octaves):
        total += _tile_noise(u, v, p, seed + i * 17) * amp
        norm += amp
        p *= 2
        amp *= 0.5
    return total / norm


def _height_to_normal_png(path: str, w: int, h: int, heights: list, strength: float) -> None:
    """Convert periodic scalar height field [0..1] into tangent-space normal PNG."""
    buf = bytearray(w * h * 3)
    idx = 0
    for y in range(h):
        ym = (y - 1) % h
        yp = (y + 1) % h
        row = y * w
        rm = ym * w
        rp = yp * w
        for x in range(w):
            xm = (x - 1) % w
            xp = (x + 1) % w
            dx = (heights[row + xp] - heights[row + xm]) * strength
            # PNG top-to-bottom matches OpenGL normal Y+ going up when flipped
            dy = (heights[rm + x] - heights[rp + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            buf[idx] = _clamp8(nx * inv * 0.5 + 0.5)
            buf[idx + 1] = _clamp8(ny * inv * 0.5 + 0.5)
            buf[idx + 2] = _clamp8(nz * inv * 0.5 + 0.5)
            idx += 3
    write_png_rgb(path, w, h, buf)


def _write_mr_png(path: str, w: int, h: int, rough: list, metal: float = 0.0) -> None:
    """glTF metallicRoughness texture: R=AO(1), G=Roughness, B=Metallic."""
    buf = bytearray(w * h * 3)
    mb = _clamp8(metal)
    idx = 0
    for i in range(w * h):
        buf[idx] = 255
        buf[idx + 1] = _clamp8(rough[i])
        buf[idx + 2] = mb
        idx += 3
    write_png_rgb(path, w, h, buf)


def generate_textures(tex_dir: str) -> dict:
    """Synthesize seamless PBR texture sets (128px organic, 256px hero patterns)."""
    tex = {}

    def make_plaster(name, base_rgb, streak_amt, rough_base, seed, damp_tint=(0.82, 0.80, 0.76), S=128):
        alb = bytearray(S * S * 3)
        hgt = [0.0] * (S * S)
        rgh = [0.0] * (S * S)
        k = 0
        for y in range(S):
            v = y / S
            for x in range(S):
                u = x / S
                n1 = _fbm(u, v, 4, 3, seed)
                n2 = _tile_noise(u, v, 24, seed + 55)
                streak = _fbm(u, v * 0.25, 12, 2, seed + 99)
                grime = max(0.0, streak - 0.52) * streak_amt
                t = 0.89 + 0.18 * n1 + 0.05 * (n2 - 0.5)
                r = base_rgb[0] * t * (1.0 - grime) + base_rgb[0] * damp_tint[0] * grime
                g = base_rgb[1] * t * (1.0 - grime) + base_rgb[1] * damp_tint[1] * grime
                b = base_rgb[2] * t * (1.0 - grime) + base_rgb[2] * damp_tint[2] * grime
                alb[k] = _clamp8(r)
                alb[k + 1] = _clamp8(g)
                alb[k + 2] = _clamp8(b)
                hgt[y * S + x] = 0.55 * n1 + 0.45 * n2
                rgh[y * S + x] = min(0.98, max(0.55, rough_base + 0.14 * (n1 - 0.5) + 0.10 * grime))
                k += 3
        a_p = os.path.join(tex_dir, f"{name}_alb.png")
        n_p = os.path.join(tex_dir, f"{name}_nrm.png")
        m_p = os.path.join(tex_dir, f"{name}_mr.png")
        write_png_rgb(a_p, S, S, alb)
        _height_to_normal_png(n_p, S, S, hgt, 1.8)
        _write_mr_png(m_p, S, S, rgh, 0.0)
        tex[name] = {"alb": a_p, "nrm": n_p, "mr": m_p}

    # Plaster & concrete families (128x128 seamless)
    make_plaster("plaster_cream", (0.87, 0.82, 0.72), 0.75, 0.84, 11, S=128)
    make_plaster("plaster_ochre", (0.76, 0.52, 0.34), 0.65, 0.82, 23, (0.74, 0.65, 0.60), S=128)
    make_plaster("plaster_peach", (0.84, 0.70, 0.56), 0.65, 0.83, 37, S=128)
    make_plaster("plaster_wada", (0.85, 0.79, 0.66), 1.15, 0.89, 51, (0.64, 0.60, 0.52), S=128)
    make_plaster("concrete_light", (0.68, 0.69, 0.68), 0.50, 0.76, 67, (0.76, 0.77, 0.76), S=128)
    S = 256

    # Precast concrete with crisp panel joints
    alb = bytearray(S * S * 3)
    hgt = [0.0] * (S * S)
    rgh = [0.0] * (S * S)
    k = 0
    for y in range(S):
        v = y / S
        gy = min(y % 128, 128 - (y % 128))
        for x in range(S):
            u = x / S
            gx = min(x % 128, 128 - (x % 128))
            n1 = _fbm(u, v, 6, 3, 79)
            joint = 1.0 if (gx < 2 or gy < 2) else 0.0
            tie = 0.0
            cx = (x % 128) - 64
            cy = (y % 128) - 64
            if (abs(cx) == 42 and abs(cy) == 42):
                tie = 1.0
            base = 0.67 + 0.12 * (n1 - 0.5) - 0.22 * joint - 0.16 * tie
            alb[k] = _clamp8(base * 0.98)
            alb[k + 1] = _clamp8(base * 0.99)
            alb[k + 2] = _clamp8(base * 1.00)
            hgt[y * S + x] = 0.5 + 0.25 * n1 - 0.45 * joint - 0.30 * tie
            rgh[y * S + x] = 0.72 + 0.14 * (n1 - 0.5) + 0.15 * joint
            k += 3
    a_p = os.path.join(tex_dir, "concrete_panel_alb.png")
    n_p = os.path.join(tex_dir, "concrete_panel_nrm.png")
    m_p = os.path.join(tex_dir, "concrete_panel_mr.png")
    write_png_rgb(a_p, S, S, alb)
    _height_to_normal_png(n_p, S, S, hgt, 2.8)
    _write_mr_png(m_p, S, S, rgh, 0.0)
    tex["concrete_panel"] = {"alb": a_p, "nrm": n_p, "mr": m_p}

    # Deccan black basalt ashlar stone masonry (Puneri wada plinth)
    alb = bytearray(S * S * 3)
    hgt = [0.0] * (S * S)
    rgh = [0.0] * (S * S)
    courses = 6
    ch = S // courses
    k = 0
    for y in range(S):
        row_i = y // ch
        ly = y - row_i * ch
        blocks_in_row = 4
        bw = S // blocks_in_row
        off = (row_i % 2) * (bw // 2)
        for x in range(S):
            xs = (x + off) % S
            bi = xs // bw
            lx = xs - bi * bw
            mortar = 1.0 if (ly < 3 or lx < 3) else 0.0
            stone_var = _hash2(bi, row_i, 123)
            grain = _fbm(x / S, y / S, 8, 3, 149)
            if mortar > 0.5:
                r = 0.50 + 0.07 * (grain - 0.5)
                g = 0.48 + 0.06 * (grain - 0.5)
                b = 0.44 + 0.05 * (grain - 0.5)
                h_val = 0.15 + 0.10 * grain
                rg = 0.94
            else:
                shade = 0.20 + 0.13 * stone_var + 0.10 * (grain - 0.5)
                # Subtle bevel near mortar joints
                edge_d = min(ly - 3, ch - 1 - ly, lx - 3, bw - 1 - lx)
                bev = min(1.0, edge_d / 5.0)
                shade *= (0.85 + 0.15 * bev)
                r = shade * 0.96
                g = shade * 0.98
                b = shade * 1.04
                h_val = 0.55 + 0.28 * bev + 0.17 * grain
                rg = 0.72 + 0.14 * (grain - 0.5)
            alb[k] = _clamp8(r)
            alb[k + 1] = _clamp8(g)
            alb[k + 2] = _clamp8(b)
            hgt[y * S + x] = h_val
            rgh[y * S + x] = rg
            k += 3
    a_p = os.path.join(tex_dir, "basalt_alb.png")
    n_p = os.path.join(tex_dir, "basalt_nrm.png")
    m_p = os.path.join(tex_dir, "basalt_mr.png")
    write_png_rgb(a_p, S, S, alb)
    _height_to_normal_png(n_p, S, S, hgt, 5.2)
    _write_mr_png(m_p, S, S, rgh, 0.0)
    tex["basalt"] = {"alb": a_p, "nrm": n_p, "mr": m_p}

    # Terracotta Mangalore clay roof tiles
    alb = bytearray(S * S * 3)
    hgt = [0.0] * (S * S)
    rgh = [0.0] * (S * S)
    cols = 10
    rows = 6
    k = 0
    for y in range(S):
        vf = (y / S) * rows
        ri = int(vf)
        fy = vf - ri
        for x in range(S):
            uf = (x / S) * cols
            ci = int(uf)
            fx = uf - ci
            # Double-channel authentic Mangalore tile rib profile
            rib = 0.5 + 0.5 * math.cos(fx * 2.0 * math.pi * 2.0)
            lip = math.exp(-((fy - 0.06) * 22.0) ** 2)
            shadow = 0.62 if fy < 0.09 else (0.78 + 0.22 * math.sin(fy * math.pi))
            tv = _hash2(ci, ri, 307)
            noise = _fbm(x / S, y / S, 10, 3, 319)
            moss = max(0.0, _fbm(x / S, y / S, 6, 3, 349) - 0.67) * 1.4
            shade = (0.78 + 0.26 * tv + 0.14 * (noise - 0.5)) * (0.76 + 0.28 * rib) * shadow
            r = min(1.0, 0.64 * shade * (1.0 - moss) + 0.26 * moss)
            g = min(1.0, 0.24 * shade * (1.0 - moss) + 0.23 * moss)
            b = min(1.0, 0.13 * shade * (1.0 - moss) + 0.12 * moss)
            alb[k] = _clamp8(r)
            alb[k + 1] = _clamp8(g)
            alb[k + 2] = _clamp8(b)
            hgt[y * S + x] = 0.25 + 0.55 * rib * (0.4 + 0.6 * fy) + 0.15 * lip + 0.08 * noise
            rgh[y * S + x] = 0.72 + 0.18 * (noise - 0.5) + 0.12 * moss
            k += 3
    a_p = os.path.join(tex_dir, "mangalore_alb.png")
    n_p = os.path.join(tex_dir, "mangalore_nrm.png")
    m_p = os.path.join(tex_dir, "mangalore_mr.png")
    write_png_rgb(a_p, S, S, alb)
    _height_to_normal_png(n_p, S, S, hgt, 6.0)
    _write_mr_png(m_p, S, S, rgh, 0.0)
    tex["mangalore"] = {"alb": a_p, "nrm": n_p, "mr": m_p}

    # Corrugated metal rolling shop shutter
    alb = bytearray(S * S * 3)
    hgt = [0.0] * (S * S)
    rgh = [0.0] * (S * S)
    slats = 16
    k = 0
    for y in range(S):
        vf = (y / S) * slats
        fy = vf - int(vf)
        wave = math.sin(fy * math.pi)
        groove = 1.0 if fy < 0.12 else 0.0
        for x in range(S):
            n = _fbm(x / S, y / S, 6, 3, 401)
            dust = max(0.0, (y / S) - 0.68) * 0.45
            val = (0.48 + 0.14 * wave - 0.20 * groove + 0.08 * (n - 0.5)) * (1.0 - dust * 0.2)
            r = val * 0.90 + dust * 0.12
            g = val * 0.95 + dust * 0.10
            b = val * 1.00 + dust * 0.08
            alb[k] = _clamp8(r)
            alb[k + 1] = _clamp8(g)
            alb[k + 2] = _clamp8(b)
            hgt[y * S + x] = 0.25 + 0.72 * wave - 0.20 * groove
            rgh[y * S + x] = 0.36 + 0.18 * n + 0.22 * dust
            k += 3
    a_p = os.path.join(tex_dir, "shutter_alb.png")
    n_p = os.path.join(tex_dir, "shutter_nrm.png")
    m_p = os.path.join(tex_dir, "shutter_mr.png")
    write_png_rgb(a_p, S, S, alb)
    _height_to_normal_png(n_p, S, S, hgt, 7.0)
    _write_mr_png(m_p, S, S, rgh, 0.78)
    tex["shutter"] = {"alb": a_p, "nrm": n_p, "mr": m_p}

    # Aged Indian teak wood grain
    alb = bytearray(S * S * 3)
    hgt = [0.0] * (S * S)
    rgh = [0.0] * (S * S)
    k = 0
    for y in range(S):
        v = y / S
        for x in range(S):
            u = x / S
            warp = _fbm(u, v, 4, 3, 509)
            rings = 0.5 + 0.5 * math.sin((u * 14.0 + warp * 2.8) * 2.0 * math.pi)
            fine = _tile_noise(u, v * 0.2, 48, 521)
            t = 0.55 + 0.34 * rings + 0.18 * (fine - 0.5)
            r = 0.27 * t + 0.04
            g = 0.14 * t + 0.02
            b = 0.07 * t + 0.01
            alb[k] = _clamp8(r)
            alb[k + 1] = _clamp8(g)
            alb[k + 2] = _clamp8(b)
            hgt[y * S + x] = 0.45 + 0.30 * rings + 0.25 * fine
            rgh[y * S + x] = 0.56 + 0.16 * (1.0 - rings)
            k += 3
    a_p = os.path.join(tex_dir, "teak_alb.png")
    n_p = os.path.join(tex_dir, "teak_nrm.png")
    m_p = os.path.join(tex_dir, "teak_mr.png")
    write_png_rgb(a_p, S, S, alb)
    _height_to_normal_png(n_p, S, S, hgt, 2.5)
    _write_mr_png(m_p, S, S, rgh, 0.0)
    tex["teak"] = {"alb": a_p, "nrm": n_p, "mr": m_p}

    # Polished dark black granite cladding (commercial tower podium)
    alb = bytearray(S * S * 3)
    hgt = [0.0] * (S * S)
    rgh = [0.0] * (S * S)
    k = 0
    for y in range(S):
        gy = min(y % 64, 64 - (y % 64))
        for x in range(S):
            gx = min(x % 128, 128 - (x % 128))
            joint = 1.0 if (gx < 2 or gy < 2) else 0.0
            sp1 = _tile_noise(x / S, y / S, 64, 613)
            sp2 = _fbm(x / S, y / S, 8, 2, 619)
            fleck = 0.16 if sp1 > 0.78 else (0.06 if sp1 > 0.55 else 0.0)
            base = (0.18 + 0.07 * sp2 + fleck) * (1.0 - 0.50 * joint)
            alb[k] = _clamp8(base * 0.94)
            alb[k + 1] = _clamp8(base * 0.98)
            alb[k + 2] = _clamp8(base * 1.08)
            hgt[y * S + x] = 0.7 - 0.55 * joint + 0.06 * sp1
            rgh[y * S + x] = 0.16 + 0.08 * sp2 + 0.55 * joint
            k += 3
    a_p = os.path.join(tex_dir, "granite_alb.png")
    n_p = os.path.join(tex_dir, "granite_nrm.png")
    m_p = os.path.join(tex_dir, "granite_mr.png")
    write_png_rgb(a_p, S, S, alb)
    _height_to_normal_png(n_p, S, S, hgt, 2.6)
    _write_mr_png(m_p, S, S, rgh, 0.08)
    tex["granite"] = {"alb": a_p, "nrm": n_p, "mr": m_p}

    # Reflective modern blue-teal curtain wall glass with subtle interior depth
    alb = bytearray(S * S * 3)
    rgh = [0.0] * (S * S)
    k = 0
    for y in range(S):
        v = y / S
        # Subtle sky-to-floor reflection gradient + faux blind slats
        grad = 0.78 + 0.30 * (1.0 - v)
        blind = 0.08 * (1.0 if ((y // 8) % 2 == 0 and v > 0.25 and v < 0.78) else 0.0)
        for x in range(S):
            u = x / S
            bay = _hash2(x // 64, y // 64, 733)
            n = _fbm(u, v, 4, 2, 739)
            r = (0.09 + 0.07 * n + 0.04 * bay) * grad + blind * 0.5
            g = (0.21 + 0.11 * n + 0.05 * bay) * grad + blind * 0.6
            b = (0.34 + 0.14 * n + 0.05 * bay) * grad + blind * 0.7
            alb[k] = _clamp8(r)
            alb[k + 1] = _clamp8(g)
            alb[k + 2] = _clamp8(b)
            rgh[y * S + x] = 0.06 + 0.04 * n
            k += 3
    a_p = os.path.join(tex_dir, "curtain_glass_alb.png")
    m_p = os.path.join(tex_dir, "curtain_glass_mr.png")
    write_png_rgb(a_p, S, S, alb)
    _write_mr_png(m_p, S, S, rgh, 0.34)
    tex["curtain_glass"] = {"alb": a_p, "nrm": None, "mr": m_p}

    # Striped shop awning textures (128x128 red/cream, green/cream, blue/cream)
    SA = 128
    for cname, c1, c2 in [
        ("awning_red", (0.64, 0.13, 0.12), (0.91, 0.87, 0.78)),
        ("awning_green", (0.09, 0.38, 0.24), (0.91, 0.89, 0.80)),
        ("awning_blue", (0.11, 0.26, 0.54), (0.90, 0.89, 0.85)),
    ]:
        alb = bytearray(SA * SA * 3)
        rgh = [0.0] * (SA * SA)
        k = 0
        for y in range(SA):
            for x in range(SA):
                stripe = ((x // 12) % 2 == 0)
                col = c1 if stripe else c2
                weave = 0.94 + 0.12 * _tile_noise(x / SA, y / SA, 24, 809)
                alb[k] = _clamp8(col[0] * weave)
                alb[k + 1] = _clamp8(col[1] * weave)
                alb[k + 2] = _clamp8(col[2] * weave)
                rgh[y * SA + x] = 0.86
                k += 3
        a_p = os.path.join(tex_dir, f"{cname}_alb.png")
        m_p = os.path.join(tex_dir, f"{cname}_mr.png")
        write_png_rgb(a_p, SA, SA, alb)
        _write_mr_png(m_p, SA, SA, rgh, 0.0)
        tex[cname] = {"alb": a_p, "nrm": None, "mr": m_p}

    return tex


# ---------------------------------------------------------------------------
# Version-safe Blender 4.0.2 Material Helpers
# ---------------------------------------------------------------------------

def set_bsdf(bsdf, names, value):
    if isinstance(names, str):
        names = (names,)
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return bsdf.inputs[n]
    return None


def _load_image(path: str, colorspace: str):
    img = bpy.data.images.load(path, check_existing=True)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_tex_mat(
    name: str,
    tex_set: dict,
    tint=(1.0, 1.0, 1.0, 1.0),
    metallic=0.0,
    roughness_override=None,
    normal_strength=0.85,
    coat_weight=0.0,
    coat_roughness=0.08,
    spec_ior=0.5,
    emission_color=None,
    emission_strength=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (500, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (180, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Albedo
    alb_node = nt.nodes.new("ShaderNodeTexImage")
    alb_node.location = (-360, 220)
    alb_node.image = _load_image(tex_set["alb"], "sRGB")
    if tint != (1.0, 1.0, 1.0, 1.0):
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["B"].default_value = tint
        mix.location = (-90, 220)
        nt.links.new(alb_node.outputs["Color"], mix.inputs["A"])
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        nt.links.new(alb_node.outputs["Color"], bsdf.inputs["Base Color"])

    # Metallic / Roughness
    if tex_set.get("mr") and roughness_override is None:
        mr_node = nt.nodes.new("ShaderNodeTexImage")
        mr_node.location = (-360, -40)
        mr_node.image = _load_image(tex_set["mr"], "Non-Color")
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.location = (-90, -40)
        nt.links.new(mr_node.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    else:
        set_bsdf(bsdf, "Metallic", metallic)
        set_bsdf(bsdf, "Roughness", roughness_override if roughness_override is not None else 0.5)

    # Normal map
    if tex_set.get("nrm"):
        nrm_node = nt.nodes.new("ShaderNodeTexImage")
        nrm_node.location = (-360, -300)
        nrm_node.image = _load_image(tex_set["nrm"], "Non-Color")
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-90, -300)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(nrm_node.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    set_bsdf(bsdf, ("Specular IOR Level", "Specular"), spec_ior)
    set_bsdf(bsdf, ("Coat Weight", "Clearcoat"), coat_weight)
    set_bsdf(bsdf, ("Coat Roughness", "Clearcoat Roughness"), coat_roughness)
    if emission_color is not None and emission_strength > 0.0:
        set_bsdf(bsdf, ("Emission Color", "Emission"), emission_color)
        set_bsdf(bsdf, "Emission Strength", emission_strength)
    return mat


def make_solid_mat(
    name: str,
    color,
    metallic=0.0,
    roughness=0.5,
    spec_ior=0.5,
    coat_weight=0.0,
    coat_roughness=0.06,
    emission_color=None,
    emission_strength=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    set_bsdf(bsdf, "Base Color", color)
    set_bsdf(bsdf, "Metallic", metallic)
    set_bsdf(bsdf, "Roughness", roughness)
    set_bsdf(bsdf, ("Specular IOR Level", "Specular"), spec_ior)
    set_bsdf(bsdf, ("Coat Weight", "Clearcoat"), coat_weight)
    set_bsdf(bsdf, ("Coat Roughness", "Clearcoat Roughness"), coat_roughness)
    if emission_color is not None and emission_strength > 0.0:
        set_bsdf(bsdf, ("Emission Color", "Emission"), emission_color)
        set_bsdf(bsdf, "Emission Strength", emission_strength)
    return mat


# ---------------------------------------------------------------------------
# Fast BMesh Geometry Builder with Automatic Box-Projected World UVs
# ---------------------------------------------------------------------------

class MeshBuilder:
    def __init__(self, name: str, materials: list):
        self.name = name
        self.materials = list(materials)
        self._mat_map = {m.name: i for i, m in enumerate(self.materials)}
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")

    def mat_idx(self, mat) -> int:
        if mat.name not in self._mat_map:
            self._mat_map[mat.name] = len(self.materials)
            self.materials.append(mat)
        return self._mat_map[mat.name]

    def _apply_box_uv(self, faces, tile_u=2.0, tile_v=2.0, smooth=False, mat_i=0):
        for f in faces:
            f.material_index = mat_i
            f.smooth = smooth
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    u, v = co.x / tile_u, co.y / tile_v
                elif ax >= ay:
                    u, v = co.y / tile_u, co.z / tile_v
                else:
                    u, v = co.x / tile_u, co.z / tile_v
                loop[self.uv_layer].uv = (u, v)

    def add_box(self, center, size, mat, bevel=0.0, rot_euler=(0.0, 0.0, 0.0), tile=2.5, tile_v=None):
        sx, sy, sz = size
        xform = (
            Matrix.Translation(Vector(center))
            @ Matrix.Rotation(rot_euler[2], 4, "Z")
            @ Matrix.Rotation(rot_euler[1], 4, "Y")
            @ Matrix.Rotation(rot_euler[0], 4, "X")
            @ Matrix.Diagonal((sx, sy, sz, 1.0))
        )
        tv = tile_v if tile_v is not None else tile
        mi = self.mat_idx(mat)
        if bevel > 0.0:
            # Build & bevel inside isolated temp bmesh so ALL recreated main faces
            # AND chamfer faces keep exact material_index and box-projected UVs.
            tmp = bmesh.new()
            res = bmesh.ops.create_cube(tmp, size=1.0, matrix=xform)
            bmesh.ops.bevel(
                tmp,
                geom=list(tmp.edges),
                offset=min(bevel, min(sx, sy, sz) * 0.28),
                segments=1,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
            bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
            vmap = {v: self.bm.verts.new(v.co) for v in tmp.verts}
            for f in tmp.faces:
                nf = self.bm.faces.new([vmap[v] for v in f.verts])
                nf.material_index = mi
                nf.smooth = False
                n = nf.normal
                ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
                for loop in nf.loops:
                    co = loop.vert.co
                    if az >= ax and az >= ay:
                        u, v = co.x / tile, co.y / tv
                    elif ax >= ay:
                        u, v = co.y / tile, co.z / tv
                    else:
                        u, v = co.x / tile, co.z / tv
                    loop[self.uv_layer].uv = (u, v)
            tmp.free()
            return []
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=xform)
        verts = res["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._apply_box_uv(faces, tile, tv, smooth=False, mat_i=mi)
        return faces

    def add_box_bounds(self, x0, x1, y0, y1, z0, z1, mat, bevel=0.0, tile=2.5, tile_v=None):
        cx = 0.5 * (x0 + x1)
        cy = 0.5 * (y0 + y1)
        cz = 0.5 * (z0 + z1)
        return self.add_box(
            (cx, cy, cz),
            (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)),
            mat,
            bevel=bevel,
            tile=tile,
            tile_v=tile_v,
        )

    def add_box_uv_fit(self, center, size, mat, rot_euler=(0.0, 0.0, 0.0), front_axis="Y"):
        """Add a box where faces on front_axis map UVs 0..1 cleanly (for shutters/awnings)."""
        sx, sy, sz = size
        xform = (
            Matrix.Translation(Vector(center))
            @ Matrix.Rotation(rot_euler[2], 4, "Z")
            @ Matrix.Rotation(rot_euler[1], 4, "Y")
            @ Matrix.Rotation(rot_euler[0], 4, "X")
        )
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res["verts"]
        for v in verts:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz
        faces = list({f for v in verts for f in v.link_faces})
        mi = self.mat_idx(mat)
        for f in faces:
            f.material_index = mi
            f.smooth = False
            for loop in f.loops:
                lx, ly, lz = loop.vert.co.x, loop.vert.co.y, loop.vert.co.z
                if front_axis == "Y":
                    if abs(f.normal.y) > 0.5:
                        u, v = (lx / sx + 0.5), (lz / sz + 0.5)
                    elif abs(f.normal.z) > 0.5:
                        u, v = (lx / sx + 0.5), (ly / sy + 0.5)
                    else:
                        u, v = (ly / sy + 0.5), (lz / sz + 0.5)
                else:
                    if abs(f.normal.x) > 0.5:
                        u, v = (ly / sy + 0.5), (lz / sz + 0.5)
                    else:
                        u, v = (lx / sx + 0.5), (lz / sz + 0.5)
                loop[self.uv_layer].uv = (u, v)
        bmesh.ops.transform(self.bm, matrix=xform, verts=verts)
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        return faces

    def add_cylinder(self, center, radius, depth, segments, mat, rot_euler=(0.0, 0.0, 0.0), r_top=None, smooth=True, tile=1.5):
        r1 = radius
        r2 = radius if r_top is None else r_top
        xform = (
            Matrix.Translation(Vector(center))
            @ Matrix.Rotation(rot_euler[2], 4, "Z")
            @ Matrix.Rotation(rot_euler[1], 4, "Y")
            @ Matrix.Rotation(rot_euler[0], 4, "X")
        )
        res = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=segments,
            radius1=r1,
            radius2=r2,
            depth=depth,
            matrix=xform,
        )
        verts = res["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        mi = self.mat_idx(mat)
        # Check face orientation in local axis for smooth sides / flat caps
        axis = (Matrix.Rotation(rot_euler[2], 3, "Z") @ Matrix.Rotation(rot_euler[1], 3, "Y") @ Matrix.Rotation(rot_euler[0], 3, "X")) @ Vector((0, 0, 1))
        for f in faces:
            f.material_index = mi
            is_cap = abs(f.normal.dot(axis)) > 0.85
            f.smooth = (smooth and not is_cap)
            for loop in f.loops:
                co = loop.vert.co
                loop[self.uv_layer].uv = (co.x / tile + co.y / tile, co.z / tile)
        return faces

    def add_quad(self, p0, p1, p2, p3, mat, uv_scale=(2.0, 2.0), smooth=False):
        vs = [self.bm.verts.new(Vector(p)) for p in (p0, p1, p2, p3)]
        f = self.bm.faces.new(vs)
        f.material_index = self.mat_idx(mat)
        f.smooth = smooth
        u_vec = (Vector(p1) - Vector(p0))
        v_vec = (Vector(p3) - Vector(p0))
        ulen = max(u_vec.length, 1e-4)
        vlen = max(v_vec.length, 1e-4)
        u_dir = u_vec / ulen
        v_dir = v_vec / vlen
        for loop in f.loops:
            rel = loop.vert.co - Vector(p0)
            loop[self.uv_layer].uv = (rel.dot(u_dir) / uv_scale[0], rel.dot(v_dir) / uv_scale[1])
        return f

    def add_prism(self, base_pts, height, mat, tile=2.5, smooth=False):
        """Extrude a 3D convex/simple polygon upward along +Z."""
        bvs = [self.bm.verts.new(Vector(p)) for p in base_pts]
        tvs = [self.bm.verts.new(Vector((p[0], p[1], p[2] + height))) for p in base_pts]
        faces = [self.bm.faces.new(bvs[::-1]), self.bm.faces.new(tvs)]
        n = len(bvs)
        for i in range(n):
            j = (i + 1) % n
            faces.append(self.bm.faces.new([bvs[i], bvs[j], tvs[j], tvs[i]]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._apply_box_uv(faces, tile, tile, smooth=smooth, mat_i=self.mat_idx(mat))
        return faces

    def add_sloped_slab(self, p0, p1, p2, p3, thickness, mat, uv_scale=(1.4, 1.4)):
        """Build a solid sloped roof slab dropping vertically by thickness along -Z."""
        top = [Vector(p0), Vector(p1), Vector(p2), Vector(p3)]
        bot = [p - Vector((0.0, 0.0, thickness)) for p in top]
        vs_t = [self.bm.verts.new(p) for p in top]
        vs_b = [self.bm.verts.new(p) for p in bot]
        faces = [
            self.bm.faces.new(vs_t),
            self.bm.faces.new(vs_b[::-1]),
        ]
        for i in range(4):
            j = (i + 1) % 4
            faces.append(self.bm.faces.new([vs_t[i], vs_t[j], vs_b[j], vs_b[i]]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        mi = self.mat_idx(mat)
        # Map top face cleanly along slope run so Mangalore tile ribs point straight down slope!
        u_vec = (top[1] - top[0])
        v_vec = (top[3] - top[0])
        u_dir = u_vec.normalized()
        v_dir = v_vec.normalized()
        for f in faces:
            f.material_index = mi
            f.smooth = False
            for loop in f.loops:
                rel = loop.vert.co - top[0]
                loop[self.uv_layer].uv = (rel.dot(u_dir) / uv_scale[0], rel.dot(v_dir) / uv_scale[1])
        return faces

    def add_arch_opening(self, cx, wall_y, z_bot, width, rect_h, arch_r, mat_frame, mat_glass, depth_dir=-1.0, arch_segs=8):
        """Add recessed arched window frame + dark glazing + keystone surround (Pune wada style)."""
        hw = width * 0.5
        # Sill
        self.add_box((cx, wall_y + depth_dir * 0.06, z_bot - 0.03), (width + 0.18, 0.18, 0.08), mat_frame)
        # Left/Right jambs
        self.add_box((cx - hw + 0.04, wall_y + depth_dir * 0.03, z_bot + rect_h * 0.5), (0.09, 0.10, rect_h), mat_frame)
        self.add_box((cx + hw - 0.04, wall_y + depth_dir * 0.03, z_bot + rect_h * 0.5), (0.09, 0.10, rect_h), mat_frame)
        # Center mullion & horizontal transom at springline
        self.add_box((cx, wall_y + depth_dir * 0.035, z_bot + rect_h * 0.5), (0.05, 0.07, rect_h), mat_frame)
        self.add_box((cx, wall_y + depth_dir * 0.04, z_bot + rect_h), (width, 0.09, 0.06), mat_frame)
        # Glazing rect
        self.add_box((cx, wall_y + depth_dir * 0.005, z_bot + rect_h * 0.5), (width - 0.14, 0.04, rect_h - 0.04), mat_glass)
        # Arch semicircle fanlight (glass + extruded rim segments)
        cz = z_bot + rect_h
        for i in range(arch_segs):
            a0 = math.pi * (i / arch_segs)
            a1 = math.pi * ((i + 1) / arch_segs)
            am = 0.5 * (a0 + a1)
            seg_len = arch_r * (a1 - a0) * 1.12
            px = cx + math.cos(am) * (arch_r - 0.03)
            pz = cz + math.sin(am) * (arch_r - 0.03)
            self.add_box(
                (px, wall_y + depth_dir * 0.045, pz),
                (seg_len, 0.11, 0.09),
                mat_frame,
                rot_euler=(0.0, -(am - math.pi * 0.5), 0.0),
            )
            # Fanlight glass triangle wedge
            v0 = self.bm.verts.new(Vector((cx, wall_y + depth_dir * 0.008, cz)))
            v1 = self.bm.verts.new(Vector((cx + math.cos(a0) * (arch_r - 0.05), wall_y + depth_dir * 0.008, cz + math.sin(a0) * (arch_r - 0.05))))
            v2 = self.bm.verts.new(Vector((cx + math.cos(a1) * (arch_r - 0.05), wall_y + depth_dir * 0.008, cz + math.sin(a1) * (arch_r - 0.05))))
            f = self.bm.faces.new([v0, v1, v2] if depth_dir < 0 else [v0, v2, v1])
            f.material_index = self.mat_idx(mat_glass)
            f.smooth = False
            for lp in f.loops:
                lp[self.uv_layer].uv = (lp.vert.co.x, lp.vert.co.z)

    def add_post(self, cx, cy, cz, sx, sy, sz, mat):
        """4-sided vertical bar (no hidden top/bottom end caps) for railings/pickets (8 tris vs 12)."""
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        b = [
            self.bm.verts.new(Vector((cx - hx, cy - hy, cz - hz))),
            self.bm.verts.new(Vector((cx + hx, cy - hy, cz - hz))),
            self.bm.verts.new(Vector((cx + hx, cy + hy, cz - hz))),
            self.bm.verts.new(Vector((cx - hx, cy + hy, cz - hz))),
        ]
        t = [
            self.bm.verts.new(Vector((cx - hx, cy - hy, cz + hz))),
            self.bm.verts.new(Vector((cx + hx, cy - hy, cz + hz))),
            self.bm.verts.new(Vector((cx + hx, cy + hy, cz + hz))),
            self.bm.verts.new(Vector((cx - hx, cy + hy, cz + hz))),
        ]
        mi = self.mat_idx(mat)
        for i in range(4):
            j = (i + 1) % 4
            f = self.bm.faces.new([b[i], b[j], t[j], t[i]])
            f.material_index = mi
            f.smooth = False
            for lp in f.loops:
                lp[self.uv_layer].uv = (lp.vert.co.x + lp.vert.co.y, lp.vert.co.z)

    def add_window(self, cx, cy, cz, width, height, normal_axis, mat_frame, mat_glass, mat_chajja=None, with_grille=False, with_sill=True):
        """Detailed aluminum window: 3D perimeter frame backing, glazing, center mullion, grille & chajja."""
        ft = 0.068
        if normal_axis in ("-Y", "+Y"):
            sgn = -1.0 if normal_axis == "-Y" else 1.0
            # Solid 3D aluminum perimeter frame slightly proud of wall
            self.add_box((cx, cy + sgn * 0.045, cz), (width, 0.10, height), mat_frame)
            # Crisp tinted glass face set cleanly forward of frame center (leaving visible metallic border)
            self.add_box((cx, cy + sgn * 0.095, cz), (width - 2 * ft, 0.018, height - 2 * ft), mat_glass, tile=1.5)
            # Center sliding mullion
            self.add_box((cx, cy + sgn * 0.106, cz), (0.045, 0.025, height - ft), mat_frame)
            if with_grille:
                for gz in (cz - height * 0.19, cz + height * 0.19):
                    self.add_box((cx, cy + sgn * 0.118, gz), (width - 0.06, 0.018, 0.020), mat_frame)
            if with_sill:
                self.add_box((cx, cy + sgn * 0.10, cz - height * 0.5 - 0.03), (width + 0.12, 0.20, 0.065), mat_chajja or mat_frame)
            if mat_chajja is not None:
                self.add_box((cx, cy + sgn * 0.28, cz + height * 0.5 + 0.065), (width + 0.34, 0.56, 0.095), mat_chajja)
        else:
            sgn = -1.0 if normal_axis == "-X" else 1.0
            self.add_box((cx + sgn * 0.045, cy, cz), (0.10, width, height), mat_frame)
            self.add_box((cx + sgn * 0.095, cy, cz), (0.018, width - 2 * ft, height - 2 * ft), mat_glass, tile=1.5)
            self.add_box((cx + sgn * 0.106, cy, cz), (0.025, 0.045, height - ft), mat_frame)
            if with_grille:
                for gz in (cz - height * 0.19, cz + height * 0.19):
                    self.add_box((cx + sgn * 0.118, cy, gz), (0.018, width - 0.06, 0.020), mat_frame)
            if with_sill:
                self.add_box((cx + sgn * 0.10, cy, cz - height * 0.5 - 0.03), (0.20, width + 0.12, 0.065), mat_chajja or mat_frame)
            if mat_chajja is not None:
                self.add_box((cx + sgn * 0.28, cy, cz + height * 0.5 + 0.065), (0.56, width + 0.34, 0.095), mat_chajja)

    def add_ac_unit(self, cx, cy, cz, normal_axis, mat_body, mat_dark, mat_bracket):
        """Wall-mounted split AC outdoor condenser unit with fan shroud & L-brackets."""
        w, d, h = 0.78, 0.30, 0.54
        if normal_axis in ("-Y", "+Y"):
            sgn = -1.0 if normal_axis == "-Y" else 1.0
            by = cy + sgn * (d * 0.5 + 0.05)
            self.add_box((cx, by, cz), (w, d, h), mat_body)
            self.add_cylinder((cx - 0.14, cy + sgn * (d + 0.048), cz), 0.19, 0.04, 8, mat_dark, rot_euler=(math.pi * 0.5, 0.0, 0.0))
            self.add_box((cx - 0.14, cy + sgn * (d + 0.072), cz), (0.35, 0.015, 0.018), mat_bracket)
            self.add_box((cx - 0.14, cy + sgn * (d + 0.072), cz), (0.018, 0.015, 0.35), mat_bracket)
            self.add_box((cx + 0.22, cy + sgn * (d + 0.05), cz), (0.20, 0.02, 0.34), mat_dark)
            for bx in (cx - 0.26, cx + 0.26):
                self.add_box((bx, cy + sgn * 0.17, cz - h * 0.5 - 0.025), (0.04, 0.36, 0.04), mat_bracket)
        else:
            sgn = -1.0 if normal_axis == "-X" else 1.0
            bx = cx + sgn * (d * 0.5 + 0.05)
            self.add_box((bx, cy, cz), (d, w, h), mat_body)
            self.add_cylinder((cx + sgn * (d + 0.048), cy - 0.14, cz), 0.19, 0.04, 8, mat_dark, rot_euler=(0.0, math.pi * 0.5, 0.0))
            self.add_box((cx + sgn * (d + 0.072), cy - 0.14, cz), (0.015, 0.35, 0.018), mat_bracket)
            self.add_box((cx + sgn * (d + 0.072), cy - 0.14, cz), (0.015, 0.018, 0.35), mat_bracket)
            self.add_box((cx + sgn * 0.05, cy + 0.22, cz), (0.02, 0.20, 0.34), mat_dark)
            for by in (cy - 0.26, cy + 0.26):
                self.add_box((cx + sgn * 0.17, by, cz - h * 0.5 - 0.025), (0.36, 0.04, 0.04), mat_bracket)

    def build_object(self):
        mesh = bpy.data.meshes.new(self.name)
        for m in self.materials:
            mesh.materials.append(m)
        self.bm.normal_update()
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_glb(filename: str):
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
        export_image_format="AUTO",
    )
    return out_path


# ---------------------------------------------------------------------------
# BUILDING 1: 5-Storey Pimpri-Chinchwad Residential Apartment
# (~14.0m W x 18.0m H x 12.0m D, front faces -Y in Blender -> +Z in glTF)
# ---------------------------------------------------------------------------

def build_pcmc_apartment(tex: dict):
    clear_scene()
    m_cream = make_tex_mat("PCMC_PlasterCream", tex["plaster_cream"], normal_strength=0.65)
    m_ochre = make_tex_mat("PCMC_PlasterOchre", tex["plaster_ochre"], normal_strength=0.60)
    m_peach = make_tex_mat("PCMC_PlasterPeach", tex["plaster_peach"], normal_strength=0.55)
    m_conc = make_tex_mat("PCMC_Concrete", tex["concrete_light"], normal_strength=0.55)
    m_shutter = make_tex_mat("PCMC_Shutter", tex["shutter"], normal_strength=1.10)
    m_alu = make_solid_mat("PCMC_Aluminum", (0.76, 0.78, 0.80, 1.0), metallic=0.82, roughness=0.28)
    m_rail = make_solid_mat("PCMC_MS_Railing", (0.14, 0.16, 0.18, 1.0), metallic=0.72, roughness=0.38)
    m_glass = make_solid_mat("PCMC_TintedGlass", (0.07, 0.13, 0.19, 1.0), metallic=0.22, roughness=0.08, coat_weight=0.85, spec_ior=0.85)
    m_glass_warm = make_solid_mat("PCMC_WarmGlass", (0.36, 0.28, 0.15, 1.0), metallic=0.10, roughness=0.12, emission_color=(1.0, 0.78, 0.45, 1.0), emission_strength=0.45)
    m_shop_dark = make_solid_mat("PCMC_ShopInterior", (0.09, 0.08, 0.07, 1.0), roughness=0.90)
    m_ac = make_solid_mat("PCMC_AC_Body", (0.85, 0.84, 0.80, 1.0), roughness=0.42)
    m_ac_dark = make_solid_mat("PCMC_AC_Fan", (0.09, 0.10, 0.11, 1.0), roughness=0.65)
    m_pvc = make_solid_mat("PCMC_PVC_Pipe", (0.62, 0.64, 0.66, 1.0), roughness=0.42)
    m_tank_blue = make_solid_mat("PCMC_Sintex_Blue", (0.06, 0.26, 0.62, 1.0), roughness=0.36, coat_weight=0.25)
    m_tank_black = make_solid_mat("PCMC_Sintex_Black", (0.07, 0.075, 0.085, 1.0), roughness=0.38, coat_weight=0.20)
    m_awn_red = make_tex_mat("PCMC_Awning_Red", tex["awning_red"])
    m_awn_grn = make_tex_mat("PCMC_Awning_Green", tex["awning_green"])
    m_awn_blu = make_tex_mat("PCMC_Awning_Blue", tex["awning_blue"])
    m_sign_1 = make_solid_mat("PCMC_Sign_Maroon", (0.48, 0.09, 0.11, 1.0), roughness=0.32, emission_color=(0.75, 0.24, 0.18, 1.0), emission_strength=0.28)
    m_sign_2 = make_solid_mat("PCMC_Sign_Teal", (0.04, 0.34, 0.36, 1.0), roughness=0.32, emission_color=(0.18, 0.68, 0.66, 1.0), emission_strength=0.28)
    m_sign_3 = make_solid_mat("PCMC_Sign_Saffron", (0.78, 0.38, 0.06, 1.0), roughness=0.32, emission_color=(0.95, 0.56, 0.14, 1.0), emission_strength=0.26)
    m_sign_4 = make_solid_mat("PCMC_Sign_Blue", (0.08, 0.20, 0.48, 1.0), roughness=0.32, emission_color=(0.24, 0.46, 0.90, 1.0), emission_strength=0.28)
    m_solar = make_solid_mat("PCMC_SolarPanel", (0.06, 0.10, 0.22, 1.0), metallic=0.38, roughness=0.14, coat_weight=0.7)

    mb = MeshBuilder("PCMC_Apartment", [])

    W = 12.6
    D = 10.2
    hw, hd = W * 0.5, D * 0.5  # 6.3, 5.1

    # Plinth slab (base strictly at Z=0)
    mb.add_box_bounds(-hw - 0.35, hw + 0.35, -hd - 0.65, hd + 0.35, 0.0, 0.26, m_conc, bevel=0.02, tile=3.0)

    # Core structural building body (ground floor + 4 residential floors)
    gf_h = 3.60
    fl_h = 3.10
    roof_z = gf_h + 4 * fl_h  # 16.00m

    # Ground floor recessed back wall core (leaves recessed bays for shops)
    mb.add_box_bounds(-hw, hw, -hd + 0.45, hd, 0.26, gf_h, m_conc, tile=3.0)
    # Corner / dividing structural RCC piers along front
    pier_xs = [-6.0, -3.55, -1.15, 1.15, 3.55, 6.0]
    for px in pier_xs:
        mb.add_box((px, -hd + 0.24, (gf_h + 0.26) * 0.5), (0.52, 0.52, gf_h - 0.26), m_ochre, bevel=0.015, tile=2.5)

    # Front ground-floor lintel beam band
    mb.add_box_bounds(-hw - 0.22, hw + 0.22, -hd - 0.28, hd + 0.18, gf_h - 0.22, gf_h + 0.12, m_ochre, bevel=0.02, tile=3.0)

    # 4 Front shops with rolling shutters, signboards, and sloped striped awnings
    shop_specs = [
        (-4.78, 1.92, m_awn_red, m_sign_1, 1.0),    # closed
        (-2.35, 1.88, m_awn_grn, m_sign_2, 0.62),   # partially open
        (2.35, 1.88, m_awn_blu, m_sign_3, 1.0),     # closed
        (4.78, 1.92, m_awn_red, m_sign_4, 0.72),    # partially open
    ]
    for sx, sw, awn_mat, sign_mat, shutter_drop in shop_specs:
        # Dark recessed interior backing
        mb.add_box((sx, -hd + 0.42, 1.48), (sw + 0.04, 0.08, 2.40), m_shop_dark)
        # Side guide channels
        for gx in (sx - sw * 0.5 - 0.03, sx + sw * 0.5 + 0.03):
            mb.add_box((gx, -hd + 0.34, 1.48), (0.06, 0.09, 2.46), m_rail)
        # Shutter drum housing box
        mb.add_box((sx, -hd + 0.30, 2.74), (sw + 0.14, 0.24, 0.24), m_alu, bevel=0.01)
        # Corrugated rolling shutter curtain (mapped 0..1 on Y face so horizontal slats stay crisp!)
        sh_h = 2.38 * shutter_drop
        sh_cz = 2.66 - sh_h * 0.5
        mb.add_box_uv_fit((sx, -hd + 0.34, sh_cz), (sw, 0.05, sh_h), m_shutter, front_axis="Y")
        # Bottom T-bar handle
        mb.add_box((sx, -hd + 0.30, 2.66 - sh_h + 0.03), (sw, 0.06, 0.05), m_rail)
        # Warm interior glow strip inside partially open shops
        if shutter_drop < 0.9:
            mb.add_box((sx, -hd + 0.45, 0.95), (sw - 0.20, 0.04, 1.20), m_glass_warm)
        # Fascia signboard above shutter
        mb.add_box((sx, -hd - 0.04, 3.10), (sw + 0.24, 0.16, 0.54), sign_mat, bevel=0.015)
        mb.add_box((sx, -hd - 0.125, 3.10), (sw - 0.18, 0.02, 0.07), m_alu)  # clean trim bar
        # Sloped striped awning projecting forward
        a_y0, a_y1 = -hd - 0.02, -hd - 0.92
        a_z0, a_z1 = 2.78, 2.32
        mb.add_sloped_slab(
            (sx - sw * 0.52, a_y0, a_z0),
            (sx + sw * 0.52, a_y0, a_z0),
            (sx + sw * 0.52, a_y1, a_z1),
            (sx - sw * 0.52, a_y1, a_z1),
            0.035, awn_mat, uv_scale=(0.85, 0.85),
        )
        # Front scalloped valance strip on awning
        mb.add_box((sx, a_y1 + 0.01, a_z1 - 0.10), (sw * 1.04, 0.025, 0.18), awn_mat, tile=0.8)
        # Steel support arms
        for ax in (sx - sw * 0.48, sx + sw * 0.48):
            mb.add_box((ax, -hd - 0.42, 2.42), (0.03, 0.82, 0.03), m_rail, rot_euler=(0.24, 0.0, 0.0))

    # Central residential lobby entrance
    mb.add_box((0.0, -hd + 0.44, 1.48), (1.76, 0.08, 2.44), m_glass)
    mb.add_box((0.0, -hd + 0.36, 1.48), (0.07, 0.12, 2.44), m_alu)
    for lx in (-0.86, 0.86):
        mb.add_box((lx, -hd + 0.36, 1.48), (0.09, 0.14, 2.48), m_alu)
    mb.add_box((0.0, -hd + 0.36, 2.68), (1.82, 0.14, 0.10), m_alu)
    # Lobby entrance overhang canopy
    mb.add_box((0.0, -hd - 0.42, 2.94), (2.25, 1.05, 0.12), m_conc, bevel=0.018)
    mb.add_box((0.0, -hd - 0.35, 0.14), (2.15, 0.72, 0.14), m_conc, bevel=0.01)

    # Rear ground floor utility wall windows & service door
    mb.add_box((0.0, hd + 0.02, 1.25), (1.25, 0.10, 2.05), m_rail)
    for rx in (-3.8, 3.8):
        mb.add_window(rx, hd, 1.95, 1.60, 1.20, "+Y", m_alu, m_glass, m_conc, with_grille=True)
    for sx in (-hw, hw):
        nax = "-X" if sx < 0 else "+X"
        for sy in (-2.4, 2.4):
            mb.add_window(sx, sy, 2.05, 1.40, 1.10, nax, m_alu, m_glass, m_conc, with_grille=True)

    # Main 4-storey upper residential shell
    mb.add_box_bounds(-hw, hw, -hd, hd, gf_h, roof_z, m_cream, bevel=0.02, tile=3.4)

    # Vertical peach/ochre architectural wing panels & central staircase spine
    mb.add_box_bounds(-1.28, 1.28, -hd - 0.16, -hd + 0.05, gf_h, roof_z + 0.05, m_peach, bevel=0.015, tile=3.0)
    mb.add_box_bounds(-1.28, 1.28, hd - 0.05, hd + 0.16, gf_h, roof_z + 0.05, m_peach, bevel=0.015, tile=3.0)
    for sx_a, sx_b in [(-hw - 0.08, -hw + 0.38), (hw - 0.38, hw + 0.08)]:
        mb.add_box_bounds(sx_a, sx_b, -hd - 0.10, -hd + 0.12, gf_h, roof_z, m_ochre, bevel=0.015, tile=3.0)
        mb.add_box_bounds(sx_a, sx_b, hd - 0.12, hd + 0.10, gf_h, roof_z, m_ochre, bevel=0.015, tile=3.0)

    # Floor slab stringcourses + front/rear balconies + windows + AC units
    for fl in range(4):
        fz = gf_h + fl * fl_h
        # Horizontal projecting floor slab edge band wrapping all sides
        mb.add_box_bounds(-hw - 0.14, hw + 0.14, -hd - 0.14, hd + 0.14, fz - 0.10, fz + 0.10, m_conc, bevel=0.012, tile=3.0)

        # Front & Rear balconies (2 wide bays flanking central stair core)
        for face_sgn, by_wall in [(-1.0, -hd), (1.0, hd)]:
            for bx in (-3.65, 3.65):
                bw = 3.65
                bd = 0.88
                by_out = by_wall + face_sgn * bd
                by_mid = 0.5 * (by_wall + by_out)
                # Balcony floor slab
                mb.add_box((bx, by_mid, fz + 0.04), (bw + 0.16, bd, 0.15), m_conc, tile=2.5)
                # Side dwarf return walls framing recessed balcony look
                for side_x in (bx - bw * 0.5, bx + bw * 0.5):
                    mb.add_box((side_x, by_mid, fz + 0.60), (0.14, bd, 1.05), m_ochre, tile=2.5)
                # Front low masonry parapet curb (0.42m)
                mb.add_box((bx, by_out - face_sgn * 0.07, fz + 0.30), (bw, 0.14, 0.42), m_cream, tile=2.5)
                # Painted MS railing top & bottom horizontal bars + vertical pickets
                mb.add_box((bx, by_out - face_sgn * 0.07, fz + 1.06), (bw - 0.08, 0.055, 0.045), m_rail)
                mb.add_box((bx, by_out - face_sgn * 0.07, fz + 0.55), (bw - 0.08, 0.04, 0.03), m_rail)
                n_pickets = 7
                for pi in range(n_pickets):
                    px = bx - (bw * 0.44) + (bw * 0.88) * (pi / (n_pickets - 1))
                    mb.add_post(px, by_out - face_sgn * 0.07, fz + 0.80, 0.026, 0.026, 0.50, m_rail)
                # Overhanging concrete balcony chajja / lintel slab above opening
                mb.add_box((bx, by_mid + face_sgn * 0.10, fz + fl_h - 0.12), (bw + 0.28, bd + 0.22, 0.12), m_conc, tile=2.5)
                # Recessed sliding balcony door + adjacent window inside bay
                nax = "-Y" if face_sgn < 0 else "+Y"
                gmat = m_glass_warm if ((fl + int(bx > 0) + int(face_sgn > 0)) % 5 == 0) else m_glass
                mb.add_window(bx - 0.72, by_wall, fz + 1.24, 1.35, 2.08, nax, m_alu, gmat, with_sill=False)
                mb.add_window(bx + 0.86, by_wall, fz + 1.56, 1.15, 1.28, nax, m_alu, m_glass, with_sill=True)

            # Central staircase frosted louver window on every floor
            nax = "-Y" if face_sgn < 0 else "+Y"
            mb.add_window(0.0, by_wall + face_sgn * 0.16, fz + 1.55, 1.12, 1.65, nax, m_alu, m_glass_warm if fl % 2 == 0 else m_glass, m_conc, with_grille=True)

        # Side facade windows with prominent overhanging chajjas & box grilles
        for sx, nax in [(-hw, "-X"), (hw, "+X")]:
            for sy in (-2.75, 0.0, 2.75):
                w_w = 1.48 if sy != 0.0 else 0.96
                gmat = m_glass_warm if (fl in (1, 3) and sy == 2.75 and sx > 0) else m_glass
                mb.add_window(sx, sy, fz + 1.58, w_w, 1.28, nax, m_alu, gmat, m_conc, with_grille=True)

        # Wall-mounted AC outdoor condenser units (authentic asymmetrical Pune placement!)
        if fl in (0, 2, 3):
            mb.add_ac_unit(-5.78, -hd, fz + 0.85, "-Y", m_ac, m_ac_dark, m_rail)
        if fl in (1, 2):
            mb.add_ac_unit(5.78, -hd, fz + 0.85, "-Y", m_ac, m_ac_dark, m_rail)
        if fl in (0, 1, 3):
            mb.add_ac_unit(hw, -1.40, fz + 0.90, "+X", m_ac, m_ac_dark, m_rail)
        if fl in (1, 2):
            mb.add_ac_unit(-hw, 1.40, fz + 0.90, "-X", m_ac, m_ac_dark, m_rail)
        if fl in (0, 2):
            mb.add_ac_unit(5.75, hd, fz + 0.85, "+Y", m_ac, m_ac_dark, m_rail)

    # Exterior PVC drainage/plumbing downpipes running vertically with collar clamps
    pipe_coords = [(-hw - 0.10, 4.45), (hw + 0.10, 4.45), (-5.88, hd + 0.10), (5.88, hd + 0.10)]
    for px, py in pipe_coords:
        mb.add_cylinder((px, py, roof_z * 0.5 + 0.12), 0.065, roof_z - 0.15, 6, m_pvc, tile=1.5)
        for cz in (3.0, 7.0, 11.0, 14.8):
            mb.add_cylinder((px, py, cz), 0.082, 0.06, 6, m_rail, tile=1.0)

    # Rooftop parapet wall + coping ledge (Z = 16.0 to 17.05m)
    pw = 0.24
    ph = 1.00
    mb.add_box_bounds(-hw, hw, -hd, -hd + pw, roof_z, roof_z + ph, m_cream, tile=3.0)
    mb.add_box_bounds(-hw, hw, hd - pw, hd, roof_z, roof_z + ph, m_cream, tile=3.0)
    mb.add_box_bounds(-hw, -hw + pw, -hd + pw, hd - pw, roof_z, roof_z + ph, m_cream, tile=3.0)
    mb.add_box_bounds(hw - pw, hw, -hd + pw, hd - pw, roof_z, roof_z + ph, m_cream, tile=3.0)
    # Coping cap overhang
    for bx, by, sx, sy in [
        (0.0, -hd + pw * 0.5, W + 0.12, pw + 0.10),
        (0.0, hd - pw * 0.5, W + 0.12, pw + 0.10),
        (-hw + pw * 0.5, 0.0, pw + 0.10, D + 0.12),
        (hw - pw * 0.5, 0.0, pw + 0.10, D + 0.12),
    ]:
        mb.add_box((bx, by, roof_z + ph + 0.045), (sx, sy, 0.09), m_ochre, bevel=0.012, tile=2.5)

    # Stairhead cabin / mumty (Z = 16.0 to 18.25m)
    mb.add_box_bounds(-1.85, 1.85, 1.15, 4.15, roof_z, roof_z + 2.15, m_cream, bevel=0.02, tile=2.5)
    mb.add_box_bounds(-2.10, 2.10, 0.90, 4.40, roof_z + 2.15, roof_z + 2.30, m_conc, bevel=0.02, tile=2.5)
    # Terrace access door
    mb.add_box((0.0, 1.12, roof_z + 1.00), (0.95, 0.08, 1.98), m_rail)
    # Small side louver vent on stairhead
    mb.add_window(1.85, 2.65, roof_z + 1.45, 0.80, 0.55, "+X", m_alu, m_ac_dark)

    # Elevated support frame + TWO ribbed cylindrical Sintex water tanks (blue & black)
    frame_z = roof_z + 0.62
    mb.add_box_bounds(-4.85, -1.95, 1.55, 3.35, frame_z - 0.10, frame_z, m_conc, bevel=0.015)
    for lx in (-4.70, -2.10):
        for ly in (1.70, 3.20):
            mb.add_box((lx, ly, roof_z + 0.26), (0.14, 0.14, 0.52), m_rail)

    for tx, tmat in [(-4.12, m_tank_blue), (-2.68, m_tank_black)]:
        ty = 2.45
        # Main tank cylinder
        mb.add_cylinder((tx, ty, frame_z + 0.66), 0.60, 1.32, 16, tmat)
        # Signature Sintex horizontal stiffening ribs
        for rz in (0.25, 0.55, 0.85, 1.12):
            mb.add_cylinder((tx, ty, frame_z + rz), 0.625, 0.055, 16, tmat)
        # Tapered shoulder + lid cap
        mb.add_cylinder((tx, ty, frame_z + 1.37), 0.60, 0.11, 16, tmat, r_top=0.46)
        mb.add_cylinder((tx, ty, frame_z + 1.45), 0.22, 0.07, 10, m_ac_dark)
        # Outlet pipe dropping to terrace slab
        mb.add_cylinder((tx, ty - 0.65, frame_z + 0.15), 0.035, 0.40, 6, m_pvc)
        mb.add_cylinder((tx, ty - 0.65, roof_z + 0.30), 0.035, 0.62, 6, m_pvc)

    # Compact Pune rooftop solar water heater (tilted glass collector + insulated cylinder)
    mb.add_box((3.75, 2.25, roof_z + 0.85), (1.85, 1.45, 0.06), m_solar, rot_euler=(0.42, 0.0, 0.0))
    mb.add_cylinder((3.75, 2.95, roof_z + 1.25), 0.24, 1.85, 14, m_alu, rot_euler=(0.0, math.pi * 0.5, 0.0))
    for slx in (3.00, 4.50):
        mb.add_box((slx, 2.92, roof_z + 0.62), (0.06, 0.06, 1.22), m_rail)
        mb.add_box((slx, 1.65, roof_z + 0.30), (0.06, 0.06, 0.60), m_rail)

    mb.build_object()
    return export_glb("pcmc_apartment.glb")


# ---------------------------------------------------------------------------
# BUILDING 2: Traditional Old Pune Marathi Wada Heritage House
# (~12.0m W x 8.5m H x 10.0m D, front faces -Y in Blender -> +Z in glTF)
# ---------------------------------------------------------------------------

def build_puneri_wada(tex: dict):
    clear_scene()
    m_basalt = make_tex_mat("Wada_BasaltPlinth", tex["basalt"], normal_strength=1.25)
    m_plaster = make_tex_mat("Wada_LimePlaster", tex["plaster_wada"], normal_strength=0.75)
    m_tile = make_tex_mat("Wada_MangaloreTile", tex["mangalore"], normal_strength=1.35)
    m_teak = make_tex_mat("Wada_TeakWood", tex["teak"], normal_strength=0.80)
    m_teak_dark = make_tex_mat("Wada_TeakDark", tex["teak"], tint=(0.68, 0.62, 0.56, 1.0), normal_strength=0.80)
    m_brass = make_solid_mat("Wada_Brass", (0.82, 0.62, 0.24, 1.0), metallic=0.92, roughness=0.26)
    m_glass = make_solid_mat("Wada_Glass", (0.06, 0.10, 0.12, 1.0), metallic=0.18, roughness=0.10, coat_weight=0.75)
    m_glass_warm = make_solid_mat("Wada_GlassWarm", (0.42, 0.28, 0.12, 1.0), metallic=0.05, roughness=0.14, emission_color=(1.0, 0.72, 0.36, 1.0), emission_strength=0.52)
    m_iron = make_solid_mat("Wada_WroughtIron", (0.12, 0.11, 0.10, 1.0), metallic=0.76, roughness=0.45)
    m_shutter_grn = make_solid_mat("Wada_TeakGreenShutter", (0.14, 0.28, 0.22, 1.0), roughness=0.62)

    mb = MeshBuilder("Puneri_Wada", [])

    W = 10.6
    D = 8.4
    hw, hd = W * 0.5, D * 0.5  # 5.3, 4.2
    plinth_h = 0.92

    # Heavy Deccan basalt stone plinth (base strictly at Z=0)
    mb.add_box_bounds(-hw, hw, -hd, hd, 0.0, plinth_h - 0.07, m_basalt, bevel=0.02, tile=2.2)
    # Stone coping ledge rim
    mb.add_box_bounds(-hw - 0.08, hw + 0.08, -hd - 0.08, hd + 0.08, plinth_h - 0.07, plinth_h, m_basalt, bevel=0.015, tile=2.2)

    # Front basalt entrance stair (3 wide steps reaching Z=0) + side katta seat blocks
    for i in range(3):
        sz0 = i * (plinth_h / 3.0)
        sz1 = (i + 1) * (plinth_h / 3.0)
        sy0 = -hd - 0.96 + i * 0.32
        mb.add_box_bounds(-1.55, 1.55, sy0, -hd, sz0, sz1, m_basalt, bevel=0.015, tile=2.0)
    # Flanking katta seating blocks
    for kx0, kx1 in [(-5.15, -1.75), (1.75, 5.15)]:
        mb.add_box_bounds(kx0, kx1, -hd - 0.35, -hd + 0.15, 0.0, 0.52, m_basalt, bevel=0.018, tile=2.0)

    # Ground-floor wall set back 1.65m on front (-Y) for authentic veranda (Osari)
    gf_top = 4.15
    osari_wall_y = -hd + 1.65
    mb.add_box_bounds(-hw + 0.12, hw - 0.12, osari_wall_y, hd - 0.12, plinth_h, gf_top, m_plaster, bevel=0.02, tile=3.2)

    # Corner vertical teak framing posts along rear/sides
    for px in (-hw + 0.16, hw - 0.16):
        mb.add_box((px, hd - 0.16, (plinth_h + gf_top) * 0.5), (0.24, 0.24, gf_top - plinth_h), m_teak_dark)

    # Carved teak veranda (Osari) pillars with stone bases & corbel brackets
    pillar_xs = [-4.95, -3.05, -1.42, 1.42, 3.05, 4.95]
    py = -hd + 0.22
    for px in pillar_xs:
        # Basalt octagonal-ish pedestal base (tala)
        mb.add_box((px, py, plinth_h + 0.14), (0.34, 0.34, 0.28), m_basalt, bevel=0.03, tile=1.5)
        mb.add_box((px, py, plinth_h + 0.31), (0.28, 0.28, 0.08), m_teak_dark, bevel=0.015)
        # Main carved teak square shaft
        shaft_h = 2.45
        mb.add_box((px, py, plinth_h + 0.35 + shaft_h * 0.5), (0.22, 0.22, shaft_h), m_teak, tile=1.2)
        # Carved neck collars
        for cz in (plinth_h + 1.05, plinth_h + 2.38, plinth_h + 2.75):
            mb.add_box((px, py, cz), (0.27, 0.27, 0.07), m_teak_dark)
        # Decorative flaring corbel brackets (Madala) left/right/front
        cap_z = plinth_h + 2.86
        mb.add_box((px - 0.26, py, cap_z), (0.38, 0.16, 0.18), m_teak_dark)
        mb.add_box((px + 0.26, py, cap_z), (0.38, 0.16, 0.18), m_teak_dark)
        mb.add_box((px, py - 0.20, cap_z), (0.16, 0.28, 0.18), m_teak_dark)
        mb.add_box((px, py, cap_z + 0.12), (0.76, 0.22, 0.09), m_teak_dark)

    # Heavy horizontal teak veranda lintel beam (tula)
    mb.add_box((0.0, py, gf_top - 0.16), (W + 0.08, 0.28, 0.26), m_teak_dark, bevel=0.015, tile=1.8)

    # Grand Mahadwar / Dindi Darwaja teak paneled entrance door centered on Osari wall
    door_z0 = plinth_h
    door_h = 2.48
    mb.add_box((0.0, osari_wall_y - 0.04, door_z0 + door_h * 0.5), (1.72, 0.12, door_h), m_teak_dark, bevel=0.015)
    # Recessed double leaves
    for lx in (-0.36, 0.36):
        mb.add_box((lx, osari_wall_y - 0.09, door_z0 + door_h * 0.48), (0.68, 0.08, door_h - 0.18), m_teak)
        # Raised carved panels inside leaf
        for pz in (0.48, 1.24, 1.94):
            mb.add_box((lx, osari_wall_y - 0.135, door_z0 + pz), (0.46, 0.03, 0.48), m_teak_dark)
        # Brass boss studs row + ring knocker
        for sx in (lx - 0.22, lx, lx + 0.22):
            for sz in (0.85, 1.60, 2.26):
                mb.add_cylinder((sx, osari_wall_y - 0.155, door_z0 + sz), 0.025, 0.03, 6, m_brass, rot_euler=(math.pi * 0.5, 0.0, 0.0))
        mb.add_cylinder((lx * 0.42, osari_wall_y - 0.16, door_z0 + 1.18), 0.055, 0.025, 8, m_brass, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    # Carved lintel cornice over entrance door
    mb.add_box((0.0, osari_wall_y - 0.14, door_z0 + door_h + 0.10), (2.10, 0.26, 0.18), m_teak_dark, bevel=0.015)

    # Flanking ground-floor shuttered teak windows on Osari back wall
    for wx in (-3.35, 3.35):
        mb.add_window(wx, osari_wall_y, plinth_h + 1.56, 1.16, 1.32, "-Y", m_teak_dark, m_glass_warm if wx < 0 else m_glass, with_grille=True)
        # Open painted green wooden louvered shutters folded out
        for sh_s in (-1.0, 1.0):
            mb.add_box((wx + sh_s * 0.78, osari_wall_y - 0.09, plinth_h + 1.56), (0.42, 0.045, 1.24), m_shutter_grn, rot_euler=(0.0, 0.0, sh_s * 0.28), bevel=0.008)

    # Ground-floor side & rear traditional windows
    for sx, nax in [(-hw + 0.12, "-X"), (hw - 0.12, "+X")]:
        for wy in (-0.85, 2.05):
            mb.add_window(sx, wy, plinth_h + 1.62, 1.04, 1.22, nax, m_teak_dark, m_glass, with_grille=True)
    for rx in (-2.9, 0.0, 2.9):
        mb.add_window(rx, hd - 0.12, plinth_h + 1.62, 1.04, 1.22, "+Y", m_teak_dark, m_glass, with_grille=True)

    # Sloping Mangalore-tile cornice eaves over front veranda & sides (Z ~ 4.28 down to 3.74)
    mb.add_sloped_slab(
        (-hw - 0.35, -hd + 0.10, gf_top + 0.16),
        (hw + 0.35, -hd + 0.10, gf_top + 0.16),
        (hw + 0.35, -hd - 0.78, gf_top - 0.30),
        (-hw - 0.35, -hd - 0.78, gf_top - 0.30),
        0.09, m_tile, uv_scale=(1.25, 1.25),
    )
    # Visible dark teak rafter tails neatly tucked UNDERNEATH veranda eaves
    for rx in [(-5.1 + i * 0.68) for i in range(16)]:
        mb.add_box((rx, -hd - 0.30, gf_top - 0.20), (0.06, 0.86, 0.07), m_teak_dark, rot_euler=(0.48, 0.0, 0.0))

    # Side lower eaves strips for authentic 3/4 view silhouette
    for sx, sgn in [(-hw, -1.0), (hw, 1.0)]:
        mb.add_sloped_slab(
            (sx - sgn * 0.12, -hd + 0.08, gf_top + 0.14),
            (sx - sgn * 0.12, hd + 0.08, gf_top + 0.14),
            (sx + sgn * 0.56, hd + 0.08, gf_top - 0.24),
            (sx + sgn * 0.56, -hd + 0.08, gf_top - 0.24),
            0.08, m_tile, uv_scale=(1.25, 1.25),
        )

    # Upper Floor (Majla) plastered body (Z = 4.15 to 6.85m)
    uf_top = 6.82
    mb.add_box_bounds(-hw + 0.12, hw - 0.12, -hd + 0.78, hd - 0.12, gf_top, uf_top, m_plaster, bevel=0.02, tile=3.2)
    # Horizontal teak stringcourse band wrapping upper facade
    mb.add_box_bounds(-hw, hw, -hd + 0.70, hd, gf_top + 0.04, gf_top + 0.22, m_teak_dark, tile=2.0)

    # Projecting upper-floor traditional wooden Sajja balcony (front -Y)
    bal_y0 = -hd + 0.18
    bal_y1 = -hd + 0.78
    mb.add_box_bounds(-3.85, 3.85, bal_y0, bal_y1, gf_top + 0.08, gf_top + 0.24, m_teak_dark, bevel=0.015)
    # Carved floor joist brackets underneath balcony
    for jx in [(-3.6 + i * 0.80) for i in range(10)]:
        mb.add_box((jx, bal_y0 + 0.25, gf_top + 0.04), (0.09, 0.62, 0.12), m_teak_dark, bevel=0.01)

    # Carved teak balcony railing (bottom rail, turned vertical balusters, molded handrail)
    mb.add_box((0.0, bal_y0 + 0.08, gf_top + 0.34), (7.64, 0.10, 0.10), m_teak_dark)
    mb.add_box((0.0, bal_y0 + 0.08, gf_top + 1.16), (7.72, 0.14, 0.09), m_teak_dark, bevel=0.015)
    # Side return rails
    for rx in (-3.78, 3.78):
        mb.add_box((rx, 0.5 * (bal_y0 + bal_y1), gf_top + 1.16), (0.12, 0.62, 0.09), m_teak_dark, bevel=0.01)
        mb.add_box((rx, 0.5 * (bal_y0 + bal_y1), gf_top + 0.75), (0.08, 0.58, 0.74), m_teak)
    n_bal = 21
    for i in range(n_bal):
        bx = -3.55 + 7.10 * (i / (n_bal - 1))
        mb.add_cylinder((bx, bal_y0 + 0.08, gf_top + 0.75), 0.036, 0.74, 8, m_teak)
        mb.add_box((bx, bal_y0 + 0.08, gf_top + 0.75), (0.085, 0.085, 0.12), m_teak_dark)
    # Slender upper teak balcony pillars carrying eaves cleanly underneath roof underside
    for px in (-3.78, -1.30, 1.30, 3.78):
        mb.add_box((px, bal_y0 + 0.08, gf_top + 1.35), (0.16, 0.16, 2.24), m_teak_dark, bevel=0.012)
        mb.add_box((px - 0.18, bal_y0 + 0.08, gf_top + 2.38), (0.28, 0.11, 0.12), m_teak_dark)
        mb.add_box((px + 0.18, bal_y0 + 0.08, gf_top + 2.38), (0.28, 0.11, 0.12), m_teak_dark)

    # 3 Arched upper Peshwa-era windows behind Sajja balcony + 2 flanking upper shuttered windows
    for idx, wx in enumerate((-2.54, 0.0, 2.54)):
        gmat = m_glass_warm if idx == 1 else m_glass
        mb.add_arch_opening(wx, -hd + 0.78, gf_top + 0.90, 1.18, 1.05, 0.56, m_teak_dark, gmat, depth_dir=-1.0, arch_segs=8)
    # Upper side & rear arched windows
    for sx, nax in [(-hw + 0.12, "-X"), (hw - 0.12, "+X")]:
        for wy in (-0.85, 2.05):
            mb.add_window(sx, wy, gf_top + 1.48, 1.00, 1.24, nax, m_teak_dark, m_glass, with_grille=True)
    for rx in (-2.9, 0.0, 2.9):
        mb.add_window(rx, hd - 0.12, gf_top + 1.48, 1.06, 1.24, "+Y", m_teak_dark, m_glass_warm if rx == 0.0 else m_glass, with_grille=True)

    # Main Pitched Hipped Mangalore-Tile Roof with wide overhanging eaves (Z = 6.56 eaves to 8.26 ridge, ~8.55m with finials)
    eave_z = 6.56
    ridge_z = 8.26
    ex0, ex1 = -hw - 0.72, hw + 0.72   # -6.02 .. +6.02 (~12.04m W!)
    ey0, ey1 = -hd - 0.80, hd + 0.80   # -5.00 .. +5.00 (~10.00m D!)
    rx0, rx1 = -2.85, 2.85             # central hipped ridge crest

    # Solid attic ceiling cap tucked strictly below roof planes
    mb.add_box_bounds(-hw + 0.16, hw - 0.16, -hd + 0.80, hd - 0.16, uf_top - 0.18, uf_top - 0.04, m_teak_dark)

    # 4 Hipped roof planes constructed as solid thick slabs / wedges via prisms/quads + ridge tiles
    def add_roof_tri_solid(p0, p1, p2, thick=0.14):
        top = [Vector(p0), Vector(p1), Vector(p2)]
        bot = [p - Vector((0, 0, thick)) for p in top]
        vt = [mb.bm.verts.new(p) for p in top]
        vb = [mb.bm.verts.new(p) for p in bot]
        fs = [
            mb.bm.faces.new(vt),
            mb.bm.faces.new(vb[::-1]),
            mb.bm.faces.new([vt[0], vt[1], vb[1], vb[0]]),
            mb.bm.faces.new([vt[1], vt[2], vb[2], vb[1]]),
            mb.bm.faces.new([vt[2], vt[0], vb[0], vb[2]]),
        ]
        bmesh.ops.recalc_face_normals(mb.bm, faces=fs)
        mi = mb.mat_idx(m_tile)
        u_dir = (top[1] - top[0]).normalized()
        v_dir = (top[2] - 0.5 * (top[0] + top[1])).normalized()
        for f in fs:
            f.material_index = mi
            f.smooth = False
            for lp in f.loops:
                rel = lp.vert.co - top[0]
                lp[mb.uv_layer].uv = (rel.dot(u_dir) / 1.35, rel.dot(v_dir) / 1.35)

    # Front hip slope (-Y)
    mb.add_sloped_slab((ex0, ey0, eave_z), (ex1, ey0, eave_z), (rx1, 0.0, ridge_z), (rx0, 0.0, ridge_z), 0.14, m_tile, uv_scale=(1.35, 1.35))
    # Rear hip slope (+Y)
    mb.add_sloped_slab((ex1, ey1, eave_z), (ex0, ey1, eave_z), (rx0, 0.0, ridge_z), (rx1, 0.0, ridge_z), 0.14, m_tile, uv_scale=(1.35, 1.35))
    # Left & Right hip triangles
    add_roof_tri_solid((ex0, ey1, eave_z), (ex0, ey0, eave_z), (rx0, 0.0, ridge_z), 0.14)
    add_roof_tri_solid((ex1, ey0, eave_z), (ex1, ey1, eave_z), (rx1, 0.0, ridge_z), 0.14)

    # Terracotta ridge cap roll along main crest + hip line rolls
    mb.add_cylinder((0.0, 0.0, ridge_z + 0.05), 0.11, (rx1 - rx0) + 0.16, 10, m_tile, rot_euler=(0.0, math.pi * 0.5, 0.0), tile=0.8)
    for hx, hy, sx_r in [(ex0, ey0, rx0), (ex0, ey1, rx0), (ex1, ey0, rx1), (ex1, ey1, rx1)]:
        v_start = Vector((hx, hy, eave_z + 0.04))
        v_end = Vector((sx_r, 0.0, ridge_z + 0.04))
        mid = 0.5 * (v_start + v_end)
        vec = v_end - v_start
        quat = Vector((0, 0, 1)).rotation_difference(vec.normalized())
        mb.add_cylinder(mid, 0.075, vec.length, 8, m_tile, rot_euler=quat.to_euler(), tile=0.8)
    # Traditional brass/terracotta ridge finials (Kalash) at ridge ends
    for fx in (rx0, rx1):
        mb.add_cylinder((fx, 0.0, ridge_z + 0.18), 0.09, 0.24, 10, m_brass, r_top=0.03)

    # Exposed teak rafter tails neatly tucked UNDERNEATH front & rear upper eaves
    # Slope is rise (8.26-6.56)=1.70 over run 5.00 => atan(0.34)=0.328 rad
    for rx in [(-5.4 + i * 0.72) for i in range(16)]:
        mb.add_box((rx, ey0 + 0.36, eave_z - 0.16), (0.06, 0.80, 0.07), m_teak_dark, rot_euler=(0.33, 0.0, 0.0))
        mb.add_box((rx, ey1 - 0.36, eave_z - 0.16), (0.06, 0.80, 0.07), m_teak_dark, rot_euler=(-0.33, 0.0, 0.0))

    # Rear corner rainwater downpipe (iron/copper aged tone)
    mb.add_cylinder((hw + 0.06, hd - 0.10, uf_top * 0.5), 0.05, uf_top - 0.10, 8, m_iron)

    mb.build_object()
    return export_glb("puneri_wada.glb")


# ---------------------------------------------------------------------------
# BUILDING 3: Modern Pune IT / Commercial Glass & Concrete Tower
# (~16.0m W x 24.0m H x 14.0m D, front faces -Y in Blender -> +Z in glTF)
# ---------------------------------------------------------------------------

def build_pune_commercial_tower(tex: dict):
    clear_scene()
    m_granite = make_tex_mat("Tower_DarkGranite", tex["granite"], normal_strength=0.65, coat_weight=0.35, coat_roughness=0.14)
    m_conc = make_tex_mat("Tower_ConcretePanel", tex["concrete_panel"], normal_strength=0.80)
    m_glass = make_tex_mat("Tower_CurtainGlass", tex["curtain_glass"], coat_weight=0.88, coat_roughness=0.04, spec_ior=0.90)
    m_lobby_glass = make_solid_mat("Tower_LobbyGlass", (0.10, 0.22, 0.32, 1.0), metallic=0.25, roughness=0.06, coat_weight=0.90, spec_ior=0.90)
    m_lobby_glow = make_solid_mat("Tower_LobbyGlow", (0.98, 0.90, 0.72, 1.0), emission_color=(1.0, 0.88, 0.68, 1.0), emission_strength=0.85)
    m_alu = make_solid_mat("Tower_Aluminum", (0.72, 0.75, 0.78, 1.0), metallic=0.86, roughness=0.24)
    m_spandrel = make_solid_mat("Tower_SpandrelDark", (0.12, 0.16, 0.21, 1.0), metallic=0.55, roughness=0.30)
    m_steel = make_solid_mat("Tower_BrushedSteel", (0.58, 0.61, 0.65, 1.0), metallic=0.88, roughness=0.30)
    m_hvac = make_solid_mat("Tower_HVAC_Body", (0.48, 0.51, 0.54, 1.0), metallic=0.32, roughness=0.48)
    m_dark = make_solid_mat("Tower_DarkLouver", (0.08, 0.09, 0.10, 1.0), metallic=0.30, roughness=0.58)
    m_led = make_solid_mat("Tower_CrownLED", (0.36, 0.82, 1.0, 1.0), emission_color=(0.30, 0.78, 1.0, 1.0), emission_strength=1.10)
    m_beacon = make_solid_mat("Tower_RedBeacon", (0.95, 0.12, 0.08, 1.0), emission_color=(1.0, 0.12, 0.08, 1.0), emission_strength=1.80)

    mb = MeshBuilder("Pune_Commercial_Tower", [])

    # Double-height granite podium (15.6m W x 13.6m D, Z = 0..6.8m)
    pw, pd = 15.6, 13.6
    hpw, hpd = pw * 0.5, pd * 0.5  # 7.8, 6.8
    pod_h = 6.80

    # Plaza plinth base strictly at Z=0
    mb.add_box_bounds(-hpw - 0.20, hpw + 0.20, -hpd - 0.20, hpd + 0.20, 0.0, 0.28, m_granite, bevel=0.02, tile=3.0)
    # Main podium granite body
    mb.add_box_bounds(-hpw, hpw, -hpd, hpd, 0.28, pod_h, m_granite, bevel=0.03, tile=3.2)

    # Recessed double-height glass lobby entrance on front (-Y)
    lob_w = 10.6
    mb.add_box((0.0, -hpd - 0.01, 3.04), (lob_w, 0.16, 5.52), m_lobby_glass)
    # Warm soffit light bar inside lobby header
    mb.add_box((0.0, -hpd + 0.10, 5.58), (lob_w - 0.4, 0.28, 0.16), m_lobby_glow)
    # Tall brushed-aluminum lobby mullions & transoms
    for mx in [-5.3 + i * (10.6 / 6.0) for i in range(7)]:
        mb.add_box((mx, -hpd - 0.08, 3.04), (0.09, 0.14, 5.56), m_alu)
    for tz in (2.75, 4.42, 5.76):
        mb.add_box((0.0, -hpd - 0.08, tz), (lob_w + 0.16, 0.14, 0.09), m_alu)
    # Double entrance sliding door frame
    mb.add_box((0.0, -hpd - 0.12, 1.50), (2.40, 0.08, 2.42), m_steel)
    mb.add_box((0.0, -hpd - 0.15, 1.48), (2.16, 0.06, 2.28), m_lobby_glass)
    mb.add_box((0.0, -hpd - 0.17, 1.48), (0.06, 0.05, 2.28), m_alu)

    # Cantilevered glass & brushed-aluminum entrance canopy projecting ~1.45m forward
    can_y0, can_y1 = -hpd - 1.45, -hpd - 0.05
    can_z = 4.60
    mb.add_box((0.0, 0.5 * (can_y0 + can_y1), can_z), (7.60, 1.45, 0.18), m_steel, bevel=0.025)
    mb.add_box((0.0, 0.5 * (can_y0 + can_y1), can_z + 0.095), (7.20, 1.18, 0.04), m_glass)
    # Angled brushed-steel tension tie rods supporting canopy
    for tx in (-3.25, 3.25):
        v0 = Vector((tx, can_y0 + 0.28, can_z + 0.08))
        v1 = Vector((tx, -hpd - 0.04, can_z + 1.45))
        mid = 0.5 * (v0 + v1)
        vec = v1 - v0
        quat = Vector((0, 0, 1)).rotation_difference(vec.normalized())
        mb.add_cylinder(mid, 0.035, vec.length, 8, m_steel, rot_euler=quat.to_euler())

    # Side podium retail/cafe glazing bays (adds rich 3/4 street detail)
    for sx, sgn in [(-hpw, -1.0), (hpw, 1.0)]:
        for sy in (-3.1, 3.1):
            mb.add_box((sx + sgn * 0.01, sy, 2.95), (0.14, 4.20, 4.60), m_lobby_glass)
            for my in (sy - 2.1, sy - 0.7, sy + 0.7, sy + 2.1):
                mb.add_box((sx + sgn * 0.07, my, 2.95), (0.12, 0.09, 4.65), m_alu)
            mb.add_box((sx + sgn * 0.07, sy, 2.85), (0.12, 4.30, 0.09), m_alu)
            mb.add_box((sx + sgn * 0.07, sy, 5.20), (0.12, 4.30, 0.09), m_alu)
    # Rear podium service louvers + glazing
    for rx in (-4.0, 0.0, 4.0):
        mb.add_box((rx, hpd + 0.02, 3.15), (2.40, 0.12, 4.40), m_dark if rx == 4.0 else m_lobby_glass)
        mb.add_box((rx, hpd + 0.06, 3.15), (2.48, 0.10, 0.10), m_alu)

    # Podium coping slab + slim glass parapet rim around tower setback
    mb.add_box_bounds(-hpw - 0.14, hpw + 0.14, -hpd - 0.14, hpd + 0.14, pod_h, pod_h + 0.24, m_conc, bevel=0.02, tile=3.0)
    mb.add_box((0.0, -hpd + 0.05, pod_h + 0.62), (pw - 0.30, 0.04, 0.72), m_lobby_glass)
    mb.add_box((0.0, -hpd + 0.05, pod_h + 1.00), (pw - 0.20, 0.08, 0.05), m_alu)

    # Main curtain-wall glass tower shaft (Z = 7.04 to 22.0m -> 5 office levels x ~3.0m)
    tw, td = 13.8, 11.4
    htw, htd = tw * 0.5, td * 0.5  # 6.9, 5.7
    shaft_z0 = pod_h + 0.24
    shaft_z1 = 22.00

    # Recessed glass curtain wall core
    mb.add_box_bounds(-htw, htw, -htd, htd, shaft_z0, shaft_z1, m_glass, tile=4.8, tile_v=4.2)

    # Horizontal dark spandrel bands hiding floor slabs + sleek aluminum transoms
    n_floors = 5
    fl_h = (shaft_z1 - shaft_z0) / n_floors
    for fl in range(n_floors + 1):
        fz = shaft_z0 + fl * fl_h
        if fl > 0:
            mb.add_box_bounds(-htw - 0.09, htw + 0.09, -htd - 0.09, htd + 0.09, fz - 0.32, fz + 0.30, m_spandrel)
            mb.add_box_bounds(-htw - 0.13, htw + 0.13, -htd - 0.13, htd + 0.13, fz - 0.34, fz - 0.26, m_alu)
            mb.add_box_bounds(-htw - 0.13, htw + 0.13, -htd - 0.13, htd + 0.13, fz + 0.26, fz + 0.34, m_alu)
        if fl < n_floors:
            mb.add_box_bounds(-htw - 0.11, htw + 0.11, -htd - 0.11, htd + 0.11, fz + fl_h * 0.52, fz + fl_h * 0.52 + 0.065, m_alu)

    # Vertical extruded aluminum curtain-wall mullions on all 4 facades
    for mx in [-htw + i * (tw / 8.0) for i in range(9)]:
        mb.add_box((mx, -htd - 0.10, 0.5 * (shaft_z0 + shaft_z1)), (0.085, 0.18, shaft_z1 - shaft_z0), m_alu)
        mb.add_box((mx, htd + 0.10, 0.5 * (shaft_z0 + shaft_z1)), (0.085, 0.18, shaft_z1 - shaft_z0), m_alu)
    for my in [-htd + i * (td / 6.0) for i in range(7)]:
        mb.add_box((-htw - 0.10, my, 0.5 * (shaft_z0 + shaft_z1)), (0.18, 0.085, shaft_z1 - shaft_z0), m_alu)
        mb.add_box((htw + 0.10, my, 0.5 * (shaft_z0 + shaft_z1)), (0.18, 0.085, shaft_z1 - shaft_z0), m_alu)

    # Signature cantilevered architectural concrete frame fins (modern Pune IT Park look!)
    # Tall asymmetric corner & blade concrete accents wrapping front-left and right-side
    mb.add_box_bounds(-htw - 0.52, -htw + 0.45, -htd - 0.58, -htd + 1.35, shaft_z0, shaft_z1 + 1.15, m_conc, bevel=0.03, tile=3.6)
    mb.add_box_bounds(-htw - 0.52, 2.25, -htd - 0.62, -htd + 0.35, shaft_z1 - 0.15, shaft_z1 + 1.15, m_conc, bevel=0.03, tile=3.6)
    # Right side cantilevered blade fin frame
    mb.add_box_bounds(htw - 0.45, htw + 0.55, -htd - 0.42, -htd + 1.25, shaft_z0 + 2.8, shaft_z1 + 1.15, m_conc, bevel=0.03, tile=3.6)
    # Bold projecting horizontal concrete brise-soleil shading fins on front & side
    for fl in (1, 3):
        fz = shaft_z0 + fl * fl_h + 0.32
        mb.add_box((-1.6, -htd - 0.38, fz), (10.2, 0.68, 0.22), m_conc, bevel=0.025, tile=3.0)
        mb.add_box((htw + 0.38, -0.4, fz), (0.68, 8.6, 0.22), m_conc, bevel=0.025, tile=3.0)

    # Concrete elevator / service core spine on rear-right corner (adds 360° authenticity!)
    mb.add_box_bounds(htw - 3.60, htw + 0.18, htd - 1.15, htd + 0.38, 0.28, shaft_z1 + 1.25, m_conc, bevel=0.03, tile=3.6)
    for vz in (10.5, 14.0, 17.5, 21.0):
        mb.add_box((htw - 1.72, htd + 0.40, vz), (1.95, 0.08, 0.85), m_dark)

    # Subtle cyan LED architectural crown accent strip
    mb.add_box((-0.6, -htd - 0.58, shaft_z1 + 0.05), (10.8, 0.06, 0.09), m_led)
    mb.add_box((htw + 0.14, 0.0, shaft_z1 + 0.05), (0.06, 11.4, 0.09), m_led)

    # Rooftop concrete parapet perimeter (Z = 22.0 to 23.05m)
    pr_h = 1.05
    pr_t = 0.28
    mb.add_box_bounds(-htw, htw, -htd, -htd + pr_t, shaft_z1, shaft_z1 + pr_h, m_conc, tile=3.0)
    mb.add_box_bounds(-htw, htw, htd - pr_t, htd, shaft_z1, shaft_z1 + pr_h, m_conc, tile=3.0)
    mb.add_box_bounds(-htw, -htw + pr_t, -htd + pr_t, htd - pr_t, shaft_z1, shaft_z1 + pr_h, m_conc, tile=3.0)
    mb.add_box_bounds(htw - pr_t, htw, -htd + pr_t, htd - pr_t, shaft_z1, shaft_z1 + pr_h, m_conc, tile=3.0)
    # Aluminum coping cap
    for bx, by, sx, sy in [
        (0.0, -htd + pr_t * 0.5, tw + 0.10, pr_t + 0.08),
        (0.0, htd - pr_t * 0.5, tw + 0.10, pr_t + 0.08),
        (-htw + pr_t * 0.5, 0.0, pr_t + 0.08, td + 0.10),
        (htw - pr_t * 0.5, 0.0, pr_t + 0.08, td + 0.10),
    ]:
        mb.add_box((bx, by, shaft_z1 + pr_h + 0.04), (sx, sy, 0.08), m_alu)

    # Rooftop louvered mechanical screen framing the HVAC chillers
    mb.add_box((-2.05, 3.05, shaft_z1 + 1.05), (6.40, 0.12, 1.95), m_dark)
    for lsz in (0.45, 0.85, 1.25, 1.65):
        mb.add_box((-2.05, 2.97, shaft_z1 + lsz), (6.46, 0.08, 0.05), m_alu)
    mb.add_box((-5.25, 0.90, shaft_z1 + 1.05), (0.12, 4.30, 1.95), m_dark)
    mb.add_box((1.15, 0.90, shaft_z1 + 1.05), (0.12, 4.30, 1.95), m_dark)
    # Roof stair/maintenance hatch enclosure
    mb.add_box((4.40, 1.85, shaft_z1 + 0.85), (2.40, 2.20, 1.70), m_conc, bevel=0.02, tile=3.0)
    mb.add_box((4.40, 0.72, shaft_z1 + 0.72), (0.95, 0.08, 1.44), m_steel)

    # Two industrial HVAC chiller units on raised rooftop equipment plinths
    for hx in (-3.65, -0.45):
        hy = 0.85
        mb.add_box((hx, hy, shaft_z1 + 0.12), (2.45, 3.65, 0.24), m_conc)
        mb.add_box((hx, hy, shaft_z1 + 0.96), (2.25, 3.40, 1.44), m_hvac, bevel=0.04)
        # Side louver coil banks
        mb.add_box((hx - 1.13, hy, shaft_z1 + 0.95), (0.04, 2.90, 0.95), m_dark)
        mb.add_box((hx + 1.13, hy, shaft_z1 + 0.95), (0.04, 2.90, 0.95), m_dark)
        # Twin top circular condenser fan shrouds
        for fy in (hy - 0.82, hy + 0.82):
            mb.add_cylinder((hx, fy, shaft_z1 + 1.72), 0.62, 0.14, 14, m_dark)
            mb.add_cylinder((hx, fy, shaft_z1 + 1.79), 0.14, 0.08, 8, m_steel)
            mb.add_box((hx, fy, shaft_z1 + 1.79), (1.16, 0.05, 0.03), m_steel)
            mb.add_box((hx, fy, shaft_z1 + 1.79), (0.05, 1.16, 0.03), m_steel)
        # Chilled-water header pipe into rear core
        mb.add_cylinder((hx, hy + 2.05, shaft_z1 + 0.65), 0.075, 0.95, 8, m_steel, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    # Rooftop communications / telecom mast with sector antennas & aviation beacon (~24.2m total!)
    mx, my = 4.95, 4.15
    mb.add_cylinder((mx, my, shaft_z1 + 1.38), 0.13, 1.45, 10, m_steel, r_top=0.06)
    for ang in (0.0, 2.094, 4.189):
        ox = mx + math.cos(ang) * 0.22
        oy = my + math.sin(ang) * 0.22
        mb.add_box((ox, oy, shaft_z1 + 1.82), (0.14, 0.08, 0.58), m_alu, rot_euler=(0.0, 0.0, ang + math.pi * 0.5))
    # Subtle red aviation warning beacon near top (~24.2m in glTF!)
    mb.add_cylinder((mx, my, shaft_z1 + 2.16), 0.06, 0.12, 8, m_beacon)

    mb.build_object()
    return export_glb("pune_commercial_tower.glb")


# ---------------------------------------------------------------------------
# Post-export verification pass (re-import each GLB & print exact metrics)
# ---------------------------------------------------------------------------

def inspect_glb(glb_path: str):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    deps = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    total_verts = 0
    mats = set()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in meshes:
        ev = obj.evaluated_get(deps)
        me = ev.to_mesh()
        total_verts += len(me.vertices)
        for p in me.polygons:
            total_tris += max(0, len(p.vertices) - 2)
        for m in me.materials:
            if m:
                mats.add(m.name)
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            mn.x = min(mn.x, wc.x)
            mn.y = min(mn.y, wc.y)
            mn.z = min(mn.z, wc.z)
            mx.x = max(mx.x, wc.x)
            mx.y = max(mx.y, wc.y)
            mx.z = max(mx.z, wc.z)
        ev.to_mesh_clear()

    sz = mx - mn
    # Inspect raw GLB JSON header to verify embedded PBR texture bindings
    import json
    with open(glb_path, "rb") as gf:
        magic, ver, length = struct.unpack("<III", gf.read(12))
        chunk_len, chunk_type = struct.unpack("<II", gf.read(8))
        gltf_json = json.loads(gf.read(chunk_len).decode("utf-8"))
    j_mats = gltf_json.get("materials", [])
    n_alb_tex = sum(1 for m in j_mats if "baseColorTexture" in m.get("pbrMetallicRoughness", {}))
    n_mr_tex = sum(1 for m in j_mats if "metallicRoughnessTexture" in m.get("pbrMetallicRoughness", {}))
    n_nrm_tex = sum(1 for m in j_mats if "normalTexture" in m)
    # Blender Z-up re-import => glTF W=sz.x, H=sz.z, D=sz.y, base glTF Y=mn.z
    fsize = os.path.getsize(glb_path)
    print(
        f"[VERIFY] {os.path.basename(glb_path)} | "
        f"size={fsize/1024:.1f} KB | "
        f"meshes={len(meshes)} | mats={len(mats)} (alb={n_alb_tex}, mr={n_mr_tex}, nrm={n_nrm_tex}) | "
        f"imgs={len(bpy.data.images)} | verts={total_verts} | tris={total_tris} | "
        f"glTF_dim(WxHxD)={sz.x:.2f}m x {sz.z:.2f}m x {sz.y:.2f}m | "
        f"base_Y={mn.z:.4f}m"
    )


def main():
    with tempfile.TemporaryDirectory(prefix="pune_bld_tex_") as tex_dir:
        tex = generate_textures(tex_dir)
        paths = [
            build_pcmc_apartment(tex),
            build_puneri_wada(tex),
            build_pune_commercial_tower(tex),
        ]
    print("=== EXPORT COMPLETE — RUNNING GLB RE-IMPORT VERIFICATION ===")
    for p in paths:
        inspect_glb(p)


if __name__ == "__main__":
    main()
