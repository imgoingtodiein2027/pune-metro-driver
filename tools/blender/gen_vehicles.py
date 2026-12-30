#!/usr/bin/env python3
"""
Generate high-detail, game-ready PBR glTF/GLB Pune road vehicles via headless Blender 4.x/3.x.

Usage:
    blender --background --python /home/antigravity/pune-metro/tools/blender/gen_vehicles.py

Exports (strictly inside /home/antigravity/pune-metro/assets/blender/vehicles/):
    - pune_auto.glb       (~1.34m W x 1.72m H x 2.68m L)
    - pmpml_bus.glb       (~2.52m W x 3.25m H x 9.60m L)
    - pune_hatchback.glb  (~1.82m W x 1.48m H x 4.18m L)
    - pune_scooter.glb    (~0.68m W x 1.15m H x 1.82m L)

Coordinate convention:
    In Blender (Z-up):  -Y = Front/Nose, +Y = Rear/Tail, +X = Left, -X = Right, +Z = Up, Z=0 = Ground.
    Exported glTF (Y-up, export_yup=True):
                        +Z = Front/Nose, -Z = Rear/Tail, +X = Left, -X = Right, +Y = Up, Y=0 = Ground.
    Aligns cleanly with Three.js heading vector (Math.sin(yaw), 0, Math.cos(yaw)).
"""

import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

OUT_DIR = "/home/antigravity/pune-metro/assets/blender/vehicles"

# Optional preview rendering directory controlled by env var GEN_VEHICLES_PREVIEW_DIR
PREVIEW_DIR = os.environ.get("GEN_VEHICLES_PREVIEW_DIR", "")

# ---------------------------------------------------------------------------
# Color & Material Helpers (Blender 3.x / 4.x version-safe)
# ---------------------------------------------------------------------------


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def set_bsdf(bsdf, name, value):
    aliases = {
        "Specular IOR Level": ("Specular IOR Level", "Specular"),
        "Coat Weight": ("Coat Weight", "Clearcoat"),
        "Coat Roughness": ("Coat Roughness", "Clearcoat Roughness"),
        "Transmission Weight": ("Transmission Weight", "Transmission"),
        "Emission Color": ("Emission Color", "Emission"),
        "Subsurface Weight": ("Subsurface Weight", "Subsurface"),
        "Sheen Weight": ("Sheen Weight", "Sheen"),
    }
    for key in aliases.get(name, (name,)):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = value
            return


def make_mat(
    name,
    color_hex,
    metallic=0.0,
    roughness=0.45,
    coat=0.0,
    coat_rough=0.06,
    specular=0.5,
    alpha=1.0,
    emission_hex=None,
    emission_strength=0.0,
    double_sided=False,
    image=None,
    emissive_image=False,
    blend=False,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    rgba = hex_rgba(color_hex, alpha)
    set_bsdf(bsdf, "Base Color", rgba)
    set_bsdf(bsdf, "Metallic", metallic)
    set_bsdf(bsdf, "Roughness", roughness)
    set_bsdf(bsdf, "Specular IOR Level", specular)
    set_bsdf(bsdf, "Coat Weight", coat)
    set_bsdf(bsdf, "Coat Roughness", coat_rough)
    set_bsdf(bsdf, "Alpha", alpha)

    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.extension = "CLIP"
        tex.location = (-340, 260)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if emissive_image:
            if "Emission Color" in bsdf.inputs:
                nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
            elif "Emission" in bsdf.inputs:
                nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission"])
            set_bsdf(bsdf, "Emission Strength", emission_strength)
    elif emission_hex is not None and emission_strength > 0.0:
        set_bsdf(bsdf, "Emission Color", hex_rgba(emission_hex, 1.0))
        set_bsdf(bsdf, "Emission Strength", emission_strength)

    if blend or alpha < 0.999:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "shadow_method"):
            mat.shadow_method = "NONE"
    mat.use_backface_culling = not double_sided
    return mat


# ---------------------------------------------------------------------------
# Procedural Texture Rasterizer (Plates & PMPML LED Route Board)
# ---------------------------------------------------------------------------

FONT_5X7 = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "11100"],
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "J": ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
}


def make_text_image(
    name,
    text,
    width,
    height,
    bg_hex,
    fg_hex,
    border_hex=None,
    border_px=2,
    dot_matrix=False,
    scale=None,
    ind_strip_hex=None,
):
    if name in bpy.data.images:
        return bpy.data.images[name]

    bg = tuple(int(bg_hex.lstrip("#")[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    fg = tuple(int(fg_hex.lstrip("#")[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    bd = (
        tuple(int(border_hex.lstrip("#")[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
        if border_hex
        else bg
    )
    ind = (
        tuple(int(ind_strip_hex.lstrip("#")[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
        if ind_strip_hex
        else None
    )

    pixels = [0.0] * (width * height * 4)

    def set_px(x, y, col):
        if 0 <= x < width and 0 <= y < height:
            # Blender images are bottom-to-top
            idx = ((height - 1 - y) * width + x) * 4
            pixels[idx] = col[0]
            pixels[idx + 1] = col[1]
            pixels[idx + 2] = col[2]
            pixels[idx + 3] = 1.0

    for y in range(height):
        for x in range(width):
            if border_hex and (
                x < border_px or x >= width - border_px or y < border_px or y >= height - border_px
            ):
                set_px(x, y, bd)
            elif ind is not None and x < max(10, int(width * 0.08)):
                set_px(x, y, ind)
            else:
                set_px(x, y, bg)

    n = len(text)
    if scale is None:
        max_sx = (width - 16 - (int(width * 0.08) if ind else 0)) // max(1, (n * 6 - 1))
        max_sy = (height - 12) // 7
        scale = max(1, min(max_sx, max_sy))

    text_w = (n * 6 - 1) * scale
    text_h = 7 * scale
    offset_x = (int(width * 0.08) if ind else 0)
    sx0 = offset_x + ((width - offset_x) - text_w) // 2
    sy0 = (height - text_h) // 2

    for i, ch in enumerate(text.upper()):
        glyph = FONT_5X7.get(ch, FONT_5X7[" "])
        gx = sx0 + i * 6 * scale
        for ry, row in enumerate(glyph):
            for rx, bit in enumerate(row):
                if bit == "1":
                    for dy in range(scale):
                        for dx in range(scale):
                            if dot_matrix and scale >= 2 and (dx == scale - 1 or dy == scale - 1):
                                continue
                            set_px(gx + rx * scale + dx, sy0 + ry * scale + dy, fg)

    img = bpy.data.images.new(name=name, width=width, height=height, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


# ---------------------------------------------------------------------------
# Scene & Mesh Utilities
# ---------------------------------------------------------------------------


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def finalize_mesh(
    bm,
    name,
    mat=None,
    auto_smooth_deg=40.0,
    smooth=True,
    collection=None,
    col=None,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    bevel_width=0.0,
    bevel_segments=1,
    bevel_angle_deg=35.0,
):
    if collection is None and col is not None:
        collection = col
    if bevel_width > 0.0:
        sharp_edges = [
            e
            for e in bm.edges
            if len(e.link_faces) == 2
            and e.calc_face_angle(0.0) > math.radians(bevel_angle_deg)
        ]
        if sharp_edges:
            bmesh.ops.bevel(
                bm,
                geom=sharp_edges,
                offset=bevel_width,
                segments=bevel_segments,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
            mesh.auto_smooth_angle = math.radians(auto_smooth_deg)
    else:
        mesh.polygons.foreach_set("use_smooth", [False] * len(mesh.polygons))

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if mat is not None:
        obj.data.materials.append(mat)
    if collection is not None:
        collection.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


def make_box(
    name,
    size,
    center=(0.0, 0.0, 0.0),
    mat=None,
    bevel=0.0,
    segments=1,
    rotation=(0.0, 0.0, 0.0),
    smooth=True,
    auto_smooth_deg=42.0,
    col=None,
):
    bm = bmesh.new()
    sx, sy, sz = size
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=segments,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    return finalize_mesh(
        bm,
        name,
        mat=mat,
        smooth=smooth,
        auto_smooth_deg=auto_smooth_deg,
        collection=col,
        location=center,
        rotation=rotation,
    )


def make_uv_quad(name, corners, mat, col=None, thickness=0.008):
    """
    corners: 4 Vector points [BL, BR, TR, TL] facing outward.
    If thickness > 0, extrudes slightly backward so plate/display is solid manifold.
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    v = [bm.verts.new(c) for c in corners]
    f = bm.faces.new(v)
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(f.loops, uvs):
        loop[uv_layer].uv = uv
    bm.normal_update()
    if thickness > 0.0:
        n = f.normal.copy()
        res = bmesh.ops.extrude_face_region(bm, geom=[f])
        ext_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=ext_verts, vec=-n * thickness)
        # Keep original front face UVs facing outward, flip offset carefully via recalc
    return finalize_mesh(bm, name, mat=mat, smooth=False, collection=col)


def make_cylinder(
    name,
    radius,
    depth,
    segments=20,
    center=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    mat=None,
    r2=None,
    cap=True,
    bevel=0.0,
    col=None,
    auto_smooth_deg=42.0,
):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius if r2 is None else r2,
        depth=depth,
    )
    if bevel > 0.0 and cap:
        ring_edges = [
            e
            for e in bm.edges
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(45.0)
        ]
        if ring_edges:
            bmesh.ops.bevel(
                bm,
                geom=ring_edges,
                offset=bevel,
                segments=2,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
    return finalize_mesh(
        bm,
        name,
        mat=mat,
        smooth=True,
        auto_smooth_deg=auto_smooth_deg,
        collection=col,
        location=center,
        rotation=rotation,
    )


def make_tube(name, points, radius, segments=10, mat=None, closed=False, cap=True, col=None):
    """Sweep a circular cross-section cleanly along a polyline using parallel transport frames."""
    pts = [Vector(p) for p in points]
    n_pts = len(pts)
    bm = bmesh.new()
    rings = []

    prev_t = None
    prev_n = None
    for i, p in enumerate(pts):
        if closed:
            t = (pts[(i + 1) % n_pts] - pts[(i - 1) % n_pts]).normalized()
        elif i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n_pts - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = ((pts[i + 1] - p).normalized() + (p - pts[i - 1]).normalized())
            if t.length < 1e-6:
                t = (pts[i + 1] - pts[i - 1]).normalized()
            else:
                t.normalize()

        if prev_n is None:
            ref = Vector((0.0, 0.0, 1.0)) if abs(t.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            n_vec = t.cross(ref).normalized()
        else:
            rot_q = prev_t.rotation_difference(t)
            n_vec = (rot_q @ prev_n).normalized()
            n_vec = (n_vec - t * n_vec.dot(t)).normalized()
        b_vec = t.cross(n_vec).normalized()
        prev_t, prev_n = t, n_vec

        ring = []
        r = radius[i] if isinstance(radius, (list, tuple)) else radius
        for s in range(segments):
            ang = 2.0 * math.pi * s / segments
            offset = (n_vec * math.cos(ang) + b_vec * math.sin(ang)) * r
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    ring_count = n_pts if closed else n_pts - 1
    for i in range(ring_count):
        r0 = rings[i]
        r1 = rings[(i + 1) % n_pts]
        for s in range(segments):
            s1 = (s + 1) % segments
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))

    if cap and not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    return finalize_mesh(bm, name, mat=mat, smooth=True, auto_smooth_deg=55.0, collection=col)


def make_loft(
    name,
    rings_pts,
    mat=None,
    closed_ring=True,
    cap_start=True,
    cap_end=True,
    auto_smooth_deg=42.0,
    col=None,
    bevel_width=0.0,
    bevel_segments=1,
    bevel_angle_deg=35.0,
    mat_by_face=None,
    materials=None,
):
    """Loft across a list of equal-length vertex rings."""
    bm = bmesh.new()
    bm_rings = [[bm.verts.new(Vector(p)) for p in ring] for ring in rings_pts]
    n_rings = len(bm_rings)
    n_seg = len(bm_rings[0])

    for i in range(n_rings - 1):
        r0 = bm_rings[i]
        r1 = bm_rings[i + 1]
        limit = n_seg if closed_ring else n_seg - 1
        for s in range(limit):
            s1 = (s + 1) % n_seg
            f = bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
            if mat_by_face is not None:
                f.material_index = mat_by_face(i, s, f)

    if closed_ring and cap_start:
        f = bm.faces.new(list(reversed(bm_rings[0])))
        if mat_by_face is not None:
            f.material_index = mat_by_face(-1, 0, f)
    if closed_ring and cap_end:
        f = bm.faces.new(bm_rings[-1])
        if mat_by_face is not None:
            f.material_index = mat_by_face(n_rings, 0, f)

    if bevel_width > 0.0:
        sharp_edges = [
            e
            for e in bm.edges
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(bevel_angle_deg)
        ]
        if sharp_edges:
            bmesh.ops.bevel(
                bm,
                geom=sharp_edges,
                offset=bevel_width,
                segments=bevel_segments,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(auto_smooth_deg)

    obj = bpy.data.objects.new(name, mesh)
    if materials is not None:
        for m in materials:
            obj.data.materials.append(m)
    elif mat is not None:
        obj.data.materials.append(mat)
    (col or bpy.context.scene.collection).objects.link(obj)
    return obj


def make_arch_fender(
    name,
    center,
    inner_r,
    outer_r,
    width,
    ang_start_deg=0.0,
    ang_end_deg=180.0,
    segments=18,
    flare=0.0,
    mat=None,
    col=None,
    side_sign=0,
):
    """Curved solid fender/mudguard arc aligned to axle along X."""
    cx, cy, cz = center
    bm = bmesh.new()
    rings = []
    for i in range(segments + 1):
        t = i / segments
        ang = math.radians(ang_start_deg + (ang_end_deg - ang_start_deg) * t)
        # In Y-Z plane: ang=0 -> -Y (front), ang=90 -> +Z (top), ang=180 -> +Y (rear)
        dy = -math.cos(ang)
        dz = math.sin(ang)
        hw = width * 0.5
        if side_sign == 0:
            x0, x1 = -hw, hw
        else:
            x0, x1 = (-hw, hw) if side_sign > 0 else (-hw, hw)
        lip_drop = flare * math.sin(math.pi * t)
        pts = [
            Vector((cx + x0, cy + dy * inner_r, cz + dz * inner_r)),
            Vector((cx + x1, cy + dy * inner_r, cz + dz * inner_r)),
            Vector((cx + x1 + side_sign * lip_drop, cy + dy * outer_r, cz + dz * outer_r)),
            Vector((cx + x0 + (side_sign * lip_drop if side_sign < 0 else 0.0), cy + dy * outer_r, cz + dz * outer_r)),
        ]
        # Clean symmetrical flare
        if side_sign > 0:
            pts[2].x = cx + x1 + lip_drop
            pts[3].x = cx + x0
        elif side_sign < 0:
            pts[2].x = cx + x1
            pts[3].x = cx + x0 - lip_drop
        rings.append([bm.verts.new(p) for p in pts])

    for i in range(segments):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(4):
            s1 = (s + 1) % 4
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])

    return finalize_mesh(bm, name, mat=mat, smooth=True, auto_smooth_deg=42.0, collection=col)


def join_objects(objs, name, col=None):
    valid = [o for o in objs if o is not None and o.type == "MESH"]
    if not valid:
        return None
    if len(valid) == 1:
        valid[0].name = name
        return valid[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    bpy.ops.object.join()
    res = bpy.context.view_layer.objects.active
    res.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return res


def make_wheel_assembly(
    name,
    center,
    radius,
    width,
    tire_mat,
    rim_mat,
    hub_mat=None,
    brake_mat=None,
    caliper_mat=None,
    segments=24,
    rim_ratio=0.58,
    spokes=5,
    twin_spoke=False,
    lugs=0,
    outboard_sign=1,
    col=None,
):
    """
    Build a high-detail wheel assembly pivoted directly at `center` (axle along X).
    Outer tire radius reaches exact `radius` so center.z = radius rests precisely at Z=0!
    """
    if hub_mat is None:
        hub_mat = rim_mat
    parts = []
    hw = width * 0.5
    rim_r = radius * rim_ratio
    shoulder_r = radius * 0.945

    # Tire profile (lathed around X axis) with flat contact patch crown & rounded sidewalls
    prof_rz = [
        (rim_r * 0.96, -hw * 0.78),
        (rim_r * 1.05, -hw * 0.94),
        ((rim_r + shoulder_r) * 0.52, -hw * 1.02),
        (shoulder_r, -hw * 0.92),
        (radius, -hw * 0.70),
        (radius, 0.0),
        (radius, hw * 0.70),
        (shoulder_r, hw * 0.92),
        ((rim_r + shoulder_r) * 0.52, hw * 1.02),
        (rim_r * 1.05, hw * 0.94),
        (rim_r * 0.96, hw * 0.78),
    ]
    bm = bmesh.new()
    rings = []
    for s in range(segments):
        ang = 2.0 * math.pi * s / segments
        ca, sa = math.cos(ang), math.sin(ang)
        rings.append([bm.verts.new(Vector((lx, r * ca, r * sa))) for (r, lx) in prof_rz])
    np = len(prof_rz)
    for s in range(segments):
        r0 = rings[s]
        r1 = rings[(s + 1) % segments]
        for j in range(np):
            j1 = (j + 1) % np
            bm.faces.new((r0[j], r0[j1], r1[j1], r1[j]))
    parts.append(finalize_mesh(bm, f"{name}_tire", mat=tire_mat, auto_smooth_deg=55.0, col=col))

    # Outer rim lip + inner dished barrel (lathed around X)
    ox = outboard_sign
    rim_prof = [
        (rim_r * 0.99, ox * hw * 0.80),
        (rim_r * 0.94, ox * hw * 0.85),
        (rim_r * 0.84, ox * hw * 0.62),
        (rim_r * 0.84, -ox * hw * 0.58),
        (rim_r * 0.98, -ox * hw * 0.76),
        (rim_r * 0.98, ox * hw * 0.72),
    ]
    bm_r = bmesh.new()
    rings_r = []
    for s in range(segments):
        ang = 2.0 * math.pi * s / segments
        ca, sa = math.cos(ang), math.sin(ang)
        rings_r.append([bm_r.verts.new(Vector((lx, r * ca, r * sa))) for (r, lx) in rim_prof])
    nr = len(rim_prof)
    for s in range(segments):
        r0 = rings_r[s]
        r1 = rings_r[(s + 1) % segments]
        for j in range(nr):
            j1 = (j + 1) % nr
            bm_r.faces.new((r0[j], r0[j1], r1[j1], r1[j]))
    parts.append(finalize_mesh(bm_r, f"{name}_rim", mat=rim_mat, auto_smooth_deg=40.0, col=col))

    # Center hub disc & cap
    hub_r = rim_r * (0.34 if spokes > 0 else 0.90)
    if spokes > 0:
        # Inner dark barrel backing so you never see straight through the car
        parts.append(
            make_cylinder(
                f"{name}_backing",
                rim_r * 0.83,
                width * 0.14,
                segments=max(16, segments // 2 + 6),
                center=(-ox * hw * 0.25, 0.0, 0.0),
                rotation=(0.0, math.pi * 0.5, 0.0),
                mat=tire_mat,
                col=col,
            )
        )
        # Spoke geometry
        for sp in range(spokes):
            base_ang = 2.0 * math.pi * sp / spokes
            offsets = (-0.11, 0.11) if twin_spoke else (0.0,)
            for d_ang in offsets:
                ang = base_ang + d_ang
                sp_len = rim_r * 0.88 - hub_r * 0.72
                sp_mid_r = hub_r * 0.72 + sp_len * 0.5
                sp_w = rim_r * (0.095 if twin_spoke else 0.18)
                sp_t = width * 0.12
                bm_s = bmesh.new()
                bmesh.ops.create_cube(
                    bm_s,
                    size=1.0,
                    matrix=Matrix.Diagonal((sp_t, sp_len, sp_w, 1.0)),
                )
                bmesh.ops.bevel(
                    bm_s,
                    geom=list(bm_s.edges),
                    offset=min(sp_t, sp_w) * 0.18,
                    segments=1,
                    affect="EDGES",
                    clamp_overlap=True,
                )
                mat_rot = Matrix.Rotation(ang, 4, "X")
                # Slight dish toward outer face
                mat_xlat = Matrix.Translation(Vector((ox * hw * 0.56, sp_mid_r, 0.0)))
                bmesh.ops.transform(bm_s, matrix=mat_rot @ mat_xlat, verts=bm_s.verts)
                parts.append(finalize_mesh(bm_s, f"{name}_sp_{sp}", mat=rim_mat, col=col))

        parts.append(
            make_cylinder(
                f"{name}_hub",
                hub_r,
                width * 0.24,
                segments=14,
                center=(ox * hw * 0.54, 0.0, 0.0),
                rotation=(0.0, math.pi * 0.5, 0.0),
                mat=hub_mat,
                bevel=hub_r * 0.12,
                col=col,
            )
        )
    else:
        # Solid dished steel wheel (auto / bus)
        parts.append(
            make_cylinder(
                f"{name}_disc",
                rim_r * 0.88,
                width * 0.16,
                segments=max(16, segments),
                center=(ox * hw * 0.42, 0.0, 0.0),
                rotation=(0.0, math.pi * 0.5, 0.0),
                mat=rim_mat,
                col=col,
            )
        )
        parts.append(
            make_cylinder(
                f"{name}_hubcap",
                rim_r * 0.34,
                width * 0.26,
                segments=14,
                center=(ox * hw * 0.55, 0.0, 0.0),
                rotation=(0.0, math.pi * 0.5, 0.0),
                mat=hub_mat,
                bevel=rim_r * 0.06,
                col=col,
            )
        )

    if lugs > 0:
        lug_ring_r = rim_r * 0.52
        for li in range(lugs):
            ang = 2.0 * math.pi * li / lugs
            parts.append(
                make_cylinder(
                    f"{name}_lug_{li}",
                    rim_r * 0.062,
                    width * 0.12,
                    segments=6,
                    center=(
                        ox * hw * 0.59,
                        lug_ring_r * math.cos(ang),
                        lug_ring_r * math.sin(ang),
                    ),
                    rotation=(0.0, math.pi * 0.5, 0.0),
                    mat=hub_mat,
                    col=col,
                )
            )

    if brake_mat is not None:
        parts.append(
            make_cylinder(
                f"{name}_disc_brake",
                rim_r * 0.66,
                width * 0.06,
                segments=18,
                center=(ox * hw * 0.20, 0.0, 0.0),
                rotation=(0.0, math.pi * 0.5, 0.0),
                mat=brake_mat,
                col=col,
            )
        )
    if caliper_mat is not None:
        parts.append(
            make_box(
                f"{name}_caliper",
                (width * 0.14, rim_r * 0.28, rim_r * 0.42),
                center=(ox * hw * 0.24, rim_r * 0.52, 0.0),
                mat=caliper_mat,
                bevel=0.008,
                segments=1,
                col=col,
            )
        )

    wheel = join_objects(parts, name, col=col)
    wheel.location = Vector(center)
    return wheel


# ---------------------------------------------------------------------------
# Vehicle 1: Pune Bajaj Auto-Rickshaw (~1.34m W x 1.72m H x 2.68m L)
# ---------------------------------------------------------------------------


def build_pune_auto():
    clear_scene()
    col = bpy.context.scene.collection

    # Authentic Pune Yellow-Green Bajaj Auto PBR Materials
    m_green = make_mat("Auto_EmeraldGreen", "#06602d", metallic=0.22, roughness=0.26, coat=0.88, coat_rough=0.05)
    m_yellow = make_mat("Auto_BajajYellow", "#f0aa00", metallic=0.08, roughness=0.28, coat=0.82, coat_rough=0.07)
    m_canvas = make_mat("Auto_BlackCanvas", "#1a1c1f", roughness=0.86, specular=0.20)
    m_rubber = make_mat("Auto_Rubber", "#181a1c", roughness=0.82, specular=0.28)
    m_chrome = make_mat("Auto_Chrome", "#dce2e8", metallic=0.98, roughness=0.12)
    m_silver = make_mat("Auto_SilverRim", "#c2c9d0", metallic=0.85, roughness=0.28)
    m_dark_metal = make_mat("Auto_DarkMetal", "#24272c", metallic=0.55, roughness=0.45)
    m_seat = make_mat("Auto_VinylSeat", "#232120", roughness=0.62, specular=0.35)
    m_glass = make_mat(
        "Auto_WindshieldGlass",
        "#c8e4ea",
        metallic=0.05,
        roughness=0.05,
        coat=1.0,
        coat_rough=0.02,
        alpha=0.36,
        double_sided=True,
        blend=True,
    )
    m_rear_win = make_mat(
        "Auto_RearVinylWin",
        "#b6cdd2",
        metallic=0.05,
        roughness=0.14,
        alpha=0.42,
        double_sided=True,
        blend=True,
    )
    m_headlamp = make_mat("Auto_Headlamp", "#fff6df", roughness=0.08, emission_hex="#ffefd0", emission_strength=1.8)
    m_amber = make_mat("Auto_AmberLamp", "#f59008", roughness=0.18, emission_hex="#f59008", emission_strength=0.7)
    m_red = make_mat("Auto_TailLamp", "#ba1118", roughness=0.18, emission_hex="#cf161c", emission_strength=0.9)
    plate_img = make_text_image(
        "Auto_PlateTex", "MH12 PQ4821", 256, 64, "#f5be0f", "#141618", border_hex="#181a1c", border_px=3
    )
    m_plate = make_mat("Auto_Plate", "#f5be0f", roughness=0.32, image=plate_img)

    static_parts = []

    # 1. Grounded Wheels (R = 0.215m -> center z = 0.215)
    wr = 0.215
    ww = 0.112
    make_wheel_assembly(
        "Wheel_F", (0.0, -0.96, wr), wr, ww, m_rubber, m_silver, m_dark_metal,
        segments=16, rim_ratio=0.52, spokes=0, lugs=4, outboard_sign=1, col=col,
    )
    make_wheel_assembly(
        "Wheel_RL", (0.56, 0.86, wr), wr, ww, m_rubber, m_silver, m_dark_metal,
        segments=16, rim_ratio=0.52, spokes=0, lugs=4, outboard_sign=1, col=col,
    )
    make_wheel_assembly(
        "Wheel_RR", (-0.56, 0.86, wr), wr, ww, m_rubber, m_silver, m_dark_metal,
        segments=16, rim_ratio=0.52, spokes=0, lugs=4, outboard_sign=-1, col=col,
    )

    # 2. Curved Iconic Front Apron / Beak (smoothly interpolated loft!)
    apron_levels = [
        # (z, y_front, half_w_mid, y_side, half_w_back, y_back)
        (0.28, -1.25, 0.25, -1.07, 0.50, -0.82),
        (0.42, -1.31, 0.31, -1.09, 0.57, -0.83),
        (0.58, -1.33, 0.34, -1.08, 0.60, -0.83),
        (0.72, -1.29, 0.34, -1.05, 0.60, -0.82),
        (0.86, -1.16, 0.32, -0.99, 0.58, -0.81),
        (0.96, -0.96, 0.31, -0.89, 0.56, -0.80),
        (0.985, -0.88, 0.29, -0.85, 0.54, -0.80),
    ]
    rings = []
    for z, yf, wm, ys, wb, yb in apron_levels:
        # Smooth super-elliptical nose arc (13 front curve samples for silky reflections!)
        pts = [Vector((-wb, yb, z))]
        n_nose = 13
        for k in range(1, n_nose - 1):
            u = (k / (n_nose - 1)) * 2.0 - 1.0  # -1..+1
            au = abs(u)
            x = math.copysign(wb * (au ** 0.78), u)
            y = yf + (yb - yf) * (au ** 2.15)
            pts.append(Vector((x, y, z)))
        pts.append(Vector((wb, yb, z)))
        pts.append(Vector((wb * 0.40, yb + 0.012, z)))
        pts.append(Vector((-wb * 0.40, yb + 0.012, z)))
        rings.append(pts)

    def apron_mat_idx(i, s, f):
        return 1 if i >= 3 else 0

    static_parts.append(
        make_loft(
            "Auto_FrontApron",
            rings,
            closed_ring=True,
            cap_start=True,
            cap_end=True,
            auto_smooth_deg=60.0,
            mat_by_face=apron_mat_idx,
            materials=[m_green, m_yellow],
            col=col,
        )
    )

    # Front chrome seam trim belt flush along smooth z=0.72 super-ellipse contour
    trim_pts = []
    for k in range(13):
        u = (k / 12.0) * 2.0 - 1.0
        au = abs(u)
        x = math.copysign(0.606 * (au ** 0.78), u)
        y = -1.294 + (-0.82 - (-1.294)) * (au ** 2.15)
        trim_pts.append((x, y, 0.72))
    static_parts.append(make_tube("Auto_FrontTrim", trim_pts, 0.011, segments=8, mat=m_chrome, col=col))

    # Front rounded rubber bumper wrap
    bmp_pts = [
        (-0.42, -1.16, 0.34),
        (-0.26, -1.28, 0.34),
        (0.0, -1.335, 0.34),
        (0.26, -1.28, 0.34),
        (0.42, -1.16, 0.34),
    ]
    static_parts.append(make_tube("Auto_FrontBumper", bmp_pts, 0.030, segments=10, mat=m_rubber, col=col))

    # Front flared mudguard + suspension fork
    static_parts.append(
        make_arch_fender(
            "Auto_FrontFender",
            (0.0, -0.96, wr),
            inner_r=0.235,
            outer_r=0.268,
            width=0.195,
            ang_start_deg=22,
            ang_end_deg=155,
            segments=16,
            mat=m_green,
            col=col,
        )
    )
    static_parts.append(
        make_arch_fender(
            "Auto_FrontFenderLip",
            (0.0, -0.96, wr),
            inner_r=0.258,
            outer_r=0.276,
            width=0.205,
            ang_start_deg=22,
            ang_end_deg=60,
            segments=6,
            mat=m_yellow,
            col=col,
        )
    )
    static_parts.append(
        make_cylinder("Auto_FrontFork", 0.024, 0.36, segments=10, center=(0.04, -0.97, 0.36), rotation=(0.18, 0.0, 0.0), mat=m_dark_metal, col=col)
    )
    static_parts.append(
        make_cylinder("Auto_FrontAxle", 0.018, 0.17, segments=10, center=(0.0, -0.96, wr), rotation=(0.0, math.pi * 0.5, 0.0), mat=m_dark_metal, col=col)
    )

    # 3. Floorboard / Chassis Pan (narrowed cleanly between rear wheels behind y=0.50!)
    floor_rings = [
        [
            Vector((-0.56, -0.83, 0.255)),
            Vector((0.56, -0.83, 0.255)),
            Vector((0.61, -0.58, 0.255)),
            Vector((0.61, 0.56, 0.255)),
            Vector((0.44, 0.56, 0.255)),
            Vector((0.44, 1.21, 0.255)),
            Vector((-0.44, 1.21, 0.255)),
            Vector((-0.44, 0.56, 0.255)),
            Vector((-0.61, 0.56, 0.255)),
            Vector((-0.61, -0.58, 0.255)),
        ],
        [
            Vector((-0.56, -0.83, 0.305)),
            Vector((0.56, -0.83, 0.305)),
            Vector((0.62, -0.58, 0.305)),
            Vector((0.62, 0.56, 0.305)),
            Vector((0.44, 0.56, 0.305)),
            Vector((0.44, 1.21, 0.305)),
            Vector((-0.44, 1.21, 0.305)),
            Vector((-0.44, 0.56, 0.305)),
            Vector((-0.62, 0.56, 0.305)),
            Vector((-0.62, -0.58, 0.305)),
        ],
    ]
    static_parts.append(make_loft("Auto_FloorPan", floor_rings, mat=m_green, col=col, bevel_width=0.01, bevel_segments=1))

    # Dark rubber floor mat + side sill rails
    static_parts.append(make_box("Auto_FloorMat", (1.14, 1.24, 0.014), center=(0.0, -0.15, 0.312), mat=m_rubber, bevel=0.0, col=col))
    for sx in (-1, 1):
        static_parts.append(
            make_tube("Auto_SideRail", [(sx * 0.625, -0.56, 0.28), (sx * 0.625, 0.32, 0.28)], 0.014, segments=8, mat=m_dark_metal, col=col)
        )

    # 4. Rear Passenger Tub & Engine Bay with TRUE recessed rear wheel arch cutouts!
    auto_arch_r = 0.252
    tub_ys = [0.22, 0.42, 0.59]
    for k in range(11):
        ang = math.pi * (1.0 - k / 10.0)
        tub_ys.append(0.86 + auto_arch_r * math.cos(ang))
    tub_ys.extend([1.14, 1.24, 1.30])

    # Build left & right side tub panels cleanly with arched wheel cutouts
    for sx in (-1, 1):
        bm_s = bmesh.new()
        def auto_arch_z(yy):
            dy = yy - 0.86
            if abs(dy) < auto_arch_r:
                return max(0.28, wr + math.sqrt(max(0.0, auto_arch_r * auto_arch_r - dy * dy)))
            return 0.28
        x_out = sx * 0.638
        x_in = sx * 0.585
        bands = [(0.68, 0), (0.98, 1)]  # green lower, yellow upper!
        prev_o = [bm_s.verts.new(Vector((x_out, y, auto_arch_z(y)))) for y in tub_ys]
        prev_i = [bm_s.verts.new(Vector((x_in, y, auto_arch_z(y)))) for y in tub_ys]
        for i in range(len(tub_ys) - 1):
            verts = (prev_i[i], prev_i[i + 1], prev_o[i + 1], prev_o[i]) if sx > 0 else (prev_o[i], prev_o[i + 1], prev_i[i + 1], prev_i[i])
            bm_s.faces.new(verts).material_index = 0
        for z_top, midx in bands:
            cur_o = [bm_s.verts.new(Vector((x_out if z_top < 0.90 else sx * 0.618, y, z_top))) for y in tub_ys]
            cur_i = [bm_s.verts.new(Vector((x_in, y, z_top))) for y in tub_ys]
            for i in range(len(tub_ys) - 1):
                fo = (prev_o[i], prev_o[i + 1], cur_o[i + 1], cur_o[i]) if sx > 0 else (cur_o[i], cur_o[i + 1], prev_o[i + 1], prev_o[i])
                fi = (cur_i[i], cur_i[i + 1], prev_i[i + 1], prev_i[i]) if sx > 0 else (prev_i[i], prev_i[i + 1], cur_i[i + 1], cur_i[i])
                bm_s.faces.new(fo).material_index = midx
                bm_s.faces.new(fi).material_index = midx
            prev_o, prev_i = cur_o, cur_i
        # Cap top ledge & front vertical edge
        for i in range(len(tub_ys) - 1):
            vt = (prev_o[i], prev_o[i + 1], prev_i[i + 1], prev_i[i]) if sx > 0 else (prev_i[i], prev_i[i + 1], prev_o[i + 1], prev_o[i])
            bm_s.faces.new(vt).material_index = 1
        bmesh.ops.remove_doubles(bm_s, verts=bm_s.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm_s, faces=bm_s.faces)
        mesh_s = bpy.data.meshes.new(f"Auto_SideTub_{sx}")
        bm_s.to_mesh(mesh_s)
        bm_s.free()
        mesh_s.polygons.foreach_set("use_smooth", [True] * len(mesh_s.polygons))
        if hasattr(mesh_s, "use_auto_smooth"):
            mesh_s.use_auto_smooth = True
            mesh_s.auto_smooth_angle = math.radians(40.0)
        obj_s = bpy.data.objects.new(f"Auto_SideTub_{sx}", mesh_s)
        obj_s.data.materials.append(m_green)
        obj_s.data.materials.append(m_yellow)
        col.objects.link(obj_s)
        static_parts.append(obj_s)
        # Front edge vertical bevel cap closing side panel thickness
        static_parts.append(make_box(f"Auto_TubFrontCap_{sx}", (0.056, 0.04, 0.70), center=(sx * 0.61, 0.22, 0.63), mat=m_green, bevel=0.015, col=col))
        # Inner dark wheel well liner drum
        static_parts.append(
            make_arch_fender(
                f"Auto_RearWell_{sx}", (sx * 0.525, 0.86, wr), inner_r=auto_arch_r - 0.015, outer_r=auto_arch_r + 0.015,
                width=0.14, ang_start_deg=0, ang_end_deg=180, segments=14, mat=m_dark_metal, col=col,
            )
        )

    # Rounded rear tail panel (green lower, yellow upper!) connecting both sides
    static_parts.append(make_box("Auto_RearBackGreen", (1.26, 0.16, 0.42), center=(0.0, 1.235, 0.49), mat=m_green, bevel=0.04, segments=2, col=col))
    static_parts.append(make_box("Auto_RearBackYellow", (1.24, 0.15, 0.30), center=(0.0, 1.23, 0.83), mat=m_yellow, bevel=0.04, segments=2, col=col))
    # Rear floor deck inside passenger cab (narrowed between wheels!)
    static_parts.append(make_box("Auto_EngineDeck", (0.94, 0.90, 0.30), center=(0.0, 0.78, 0.44), mat=m_green, bevel=0.02, col=col))
    # Rear flared wheel arches (pushing outer width to exact 1.34m -> ±0.67m!)
    for sx in (-1, 1):
        static_parts.append(
            make_arch_fender(
                f"Auto_RearArch_{sx}",
                (sx * 0.635, 0.86, wr),
                inner_r=auto_arch_r - 0.01,
                outer_r=auto_arch_r + 0.038,
                width=0.072,
                ang_start_deg=8,
                ang_end_deg=172,
                segments=16,
                flare=0.008,
                side_sign=sx,
                mat=m_yellow,
                col=col,
            )
        )
        # Rear mudflap
        static_parts.append(
            make_box(f"Auto_Mudflap_{sx}", (0.14, 0.015, 0.14), center=(sx * 0.56, 1.12, 0.18), mat=m_rubber, bevel=0.003, col=col)
        )

    # Rear engine vent louvers (CLEANLY below the rear license plate!)
    for zi in range(4):
        static_parts.append(
            make_box(f"Auto_Louver_{zi}", (0.58, 0.024, 0.018), center=(0.0, 1.312, 0.39 + zi * 0.048), mat=m_dark_metal, bevel=0.004, col=col)
        )
    # Rear axle tube & differential
    static_parts.append(
        make_cylinder("Auto_RearAxle", 0.024, 1.06, segments=10, center=(0.0, 0.86, wr), rotation=(0.0, math.pi * 0.5, 0.0), mat=m_dark_metal, col=col)
    )
    # Rear protective wrap bumper (chrome/dark steel bar)
    rbmp_pts = [
        (-0.62, 1.14, 0.34),
        (-0.52, 1.33, 0.34),
        (0.52, 1.33, 0.34),
        (0.62, 1.14, 0.34),
    ]
    static_parts.append(make_tube("Auto_RearBumper", rbmp_pts, 0.022, segments=8, mat=m_dark_metal, col=col))

    # Rear green/yellow side trim strips
    for sx in (-1, 1):
        static_parts.append(
            make_tube(
                f"Auto_SideTrim_{sx}",
                [(sx * 0.642, 0.22, 0.68), (sx * 0.642, 1.16, 0.68), (sx * 0.58, 1.305, 0.68)],
                0.011,
                segments=8,
                mat=m_chrome,
                col=col,
            )
        )

    # 5. Windshield Tubular Frame + Curved Glass + Wiper
    ws_pts = [
        (-0.56, -0.82, 0.96),
        (-0.55, -0.78, 1.18),
        (-0.53, -0.68, 1.48),
        (-0.46, -0.63, 1.54),
        (0.0, -0.62, 1.555),
        (0.46, -0.63, 1.54),
        (0.53, -0.68, 1.48),
        (0.55, -0.78, 1.18),
        (0.56, -0.82, 0.96),
    ]
    static_parts.append(make_tube("Auto_WSFrame", ws_pts, 0.024, segments=10, mat=m_yellow, col=col))
    # Lower windshield sill bar
    static_parts.append(
        make_tube("Auto_WSSill", [(-0.55, -0.83, 0.97), (0.0, -0.90, 0.97), (0.55, -0.83, 0.97)], 0.022, segments=8, mat=m_yellow, col=col)
    )

    # Slightly curved single-sheet windshield glass (doubleSided for zero sort glitches)
    bm_g = bmesh.new()
    nx, nz = 10, 5
    grid = []
    for iz in range(nz):
        tz = iz / (nz - 1)
        z = 0.98 + tz * (1.545 - 0.98)
        y_edge = -0.825 + tz * 0.195 + 0.02 * math.sin(math.pi * tz)
        hw = 0.545 - tz * 0.045
        row = []
        for ix in range(nx):
            tx = (ix / (nx - 1)) * 2.0 - 1.0
            x = tx * hw
            bow = -0.068 * (1.0 - tx * tx) * (1.0 - 0.35 * tz)
            row.append(bm_g.verts.new(Vector((x, y_edge + bow, z))))
        grid.append(row)
    for iz in range(nz - 1):
        for ix in range(nx - 1):
            bm_g.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
    finalize_mesh(bm_g, "Auto_WindshieldGlass", mat=m_glass, auto_smooth_deg=60.0, col=col)

    # Windshield wiper blade
    static_parts.append(make_tube("Auto_WiperArm", [(0.0, -0.905, 0.99), (0.05, -0.85, 1.18), (0.09, -0.81, 1.32)], 0.008, segments=6, mat=m_dark_metal, col=col))
    static_parts.append(make_tube("Auto_WiperBlade", [(0.04, -0.88, 1.06), (0.12, -0.80, 1.36)], 0.009, segments=6, mat=m_rubber, col=col))

    # Rear & side steel canopy support posts
    for sx in (-1, 1):
        static_parts.append(
            make_tube(
                f"Auto_MidPost_{sx}",
                [(sx * 0.59, 0.23, 0.96), (sx * 0.585, 0.23, 1.28), (sx * 0.56, 0.23, 1.54)],
                0.017,
                segments=8,
                mat=m_dark_metal,
                col=col,
            )
        )
        static_parts.append(
            make_tube(
                f"Auto_RearPost_{sx}",
                [(sx * 0.58, 1.14, 0.96), (sx * 0.555, 1.16, 1.52)],
                0.018,
                segments=8,
                mat=m_dark_metal,
                col=col,
            )
        )
        # Side boarding grab bar at passenger entry
        static_parts.append(
            make_tube(
                f"Auto_GrabBar_{sx}",
                [(sx * 0.605, 0.24, 0.92), (sx * 0.61, 0.24, 0.68), (sx * 0.60, 0.24, 0.42)],
                0.012,
                segments=8,
                mat=m_chrome,
                col=col,
            )
        )

    # 6. Yellow-Black Arched Canvas Canopy Roof (symmetrical black crown + yellow valance skirts!)
    y_stations = [-0.66, -0.45, -0.10, 0.28, 0.66, 1.02, 1.24]
    canopy_rings = []
    n_arc = 13
    for i, yy in enumerate(y_stations):
        t = i / (len(y_stations) - 1)
        crown_h = 0.145 + 0.045 * math.sin(math.pi * t)
        edge_z = 1.53 - 0.025 * (t - 0.4) ** 2
        hw = 0.58 + 0.014 * math.sin(math.pi * t)
        pts = []
        for k in range(n_arc):
            u = (k / (n_arc - 1)) * 2.0 - 1.0
            x = -u * hw
            z = edge_z + crown_h * math.cos(u * math.pi * 0.46)
            pts.append(Vector((x, yy, z)))
        pts.append(Vector((hw + 0.008, yy, edge_z - 0.068)))
        pts.append(Vector((hw - 0.025, yy, edge_z - 0.068)))
        for k in range(n_arc - 1, -1, -1):
            u = (k / (n_arc - 1)) * 2.0 - 1.0
            x = -u * (hw - 0.03)
            z = edge_z - 0.026 + (crown_h - 0.01) * math.cos(u * math.pi * 0.46)
            pts.append(Vector((x, yy, z)))
        pts.append(Vector((-(hw - 0.025), yy, edge_z - 0.068)))
        pts.append(Vector((-(hw + 0.008), yy, edge_z - 0.068)))
        canopy_rings.append(pts)

    def canopy_mat_idx(i, s, f):
        c = f.calc_center_median()
        if c.z < 1.538 and abs(c.x) > 0.53:
            return 1  # symmetrical yellow valance skirts
        return 0  # matte black arched canvas crown

    static_parts.append(
        make_loft(
            "Auto_Canopy",
            canopy_rings,
            closed_ring=True,
            cap_start=True,
            cap_end=True,
            auto_smooth_deg=55.0,
            mat_by_face=canopy_mat_idx,
            materials=[m_canvas, m_yellow],
            col=col,
        )
    )
    # Symmetrical yellow front brow awning trim strip
    static_parts.append(make_tube("Auto_CanopyBrow", [(-0.585, -0.665, 1.535), (0.0, -0.675, 1.565), (0.585, -0.665, 1.535)], 0.016, segments=8, mat=m_yellow, col=col))

    # Seamless rear canvas back curtain enclosing back behind passenger bench (leaving clear mini-window!)
    static_parts.append(make_box("Auto_RearCurtainTop", (1.13, 0.03, 0.17), center=(0.0, 1.21, 1.445), mat=m_canvas, bevel=0.01, col=col))
    static_parts.append(make_box("Auto_RearCurtainBot", (1.14, 0.03, 0.25), center=(0.0, 1.225, 1.095), mat=m_canvas, bevel=0.01, col=col))
    for sx in (-1, 1):
        static_parts.append(make_box(f"Auto_RearCurtainSide_{sx}", (0.28, 0.03, 0.22), center=(sx * 0.43, 1.218, 1.28), mat=m_canvas, bevel=0.008, col=col))
    # Clear plastic rear window
    bm_rw = bmesh.new()
    rw_pts = [
        Vector((-0.30, 1.225, 1.20)),
        Vector((0.30, 1.225, 1.20)),
        Vector((0.30, 1.215, 1.38)),
        Vector((-0.30, 1.215, 1.38)),
    ]
    bm_rw.faces.new([bm_rw.verts.new(p) for p in rw_pts])
    finalize_mesh(bm_rw, "Auto_RearPlasticWin", mat=m_rear_win, col=col)

    # Yellow roof edge piping along canopy crease
    for sx in (-1, 1):
        static_parts.append(
            make_tube(
                f"Auto_CanopyPipe_{sx}",
                [(sx * 0.58, y, 1.535 - 0.025 * (y / 1.2) ** 2) for y in (-0.65, -0.2, 0.3, 0.8, 1.23)],
                0.013,
                segments=8,
                mat=m_yellow,
                col=col,
            )
        )

    # 7. Interior: Handlebar, Meter, Driver Seat, Passenger Bench, Fare Meter
    static_parts.append(make_cylinder("Auto_SteerCol", 0.024, 0.56, segments=10, center=(0.0, -0.74, 0.63), rotation=(-0.22, 0.0, 0.0), mat=m_dark_metal, col=col))
    static_parts.append(
        make_tube(
            "Auto_Handlebar",
            [(-0.30, -0.58, 0.89), (-0.18, -0.66, 0.90), (0.0, -0.68, 0.89), (0.18, -0.66, 0.90), (0.30, -0.58, 0.89)],
            0.014,
            segments=8,
            mat=m_chrome,
            col=col,
        )
    )
    for sx in (-1, 1):
        static_parts.append(
            make_cylinder(
                f"Auto_Grip_{sx}", 0.019, 0.11, segments=10, center=(sx * 0.27, -0.60, 0.893), rotation=(0.0, math.pi * 0.5, -sx * 0.58), mat=m_rubber, col=col
            )
        )
    # Speedo / dashboard cowl inside apron + fare meter
    static_parts.append(make_box("Auto_DashPod", (0.42, 0.16, 0.13), center=(0.0, -0.77, 0.89), mat=m_dark_metal, bevel=0.025, col=col))
    static_parts.append(make_box("Auto_FareMeter", (0.10, 0.09, 0.08), center=(0.40, -0.77, 0.92), mat=m_dark_metal, bevel=0.012, col=col))

    # Driver seat & backrest
    static_parts.append(make_cylinder("Auto_DriverPost", 0.022, 0.26, segments=8, center=(0.0, -0.22, 0.43), mat=m_dark_metal, col=col))
    static_parts.append(make_box("Auto_DriverSeat", (0.38, 0.34, 0.11), center=(0.0, -0.22, 0.58), mat=m_seat, bevel=0.04, segments=2, col=col))
    static_parts.append(make_box("Auto_DriverBack", (0.36, 0.09, 0.34), center=(0.0, -0.05, 0.78), rotation=(-0.12, 0.0, 0.0), mat=m_seat, bevel=0.032, segments=2, col=col))

    # Passenger rear cushioned bench & backrest
    static_parts.append(make_box("Auto_PassSeat", (1.06, 0.44, 0.12), center=(0.0, 0.65, 0.59), mat=m_seat, bevel=0.042, segments=2, col=col))
    static_parts.append(make_box("Auto_PassBack", (1.06, 0.12, 0.42), center=(0.0, 0.92, 0.84), rotation=(-0.16, 0.0, 0.0), mat=m_seat, bevel=0.04, segments=2, col=col))

    # 8. Headlamp, Amber Turn Indicators, Rear Tail Lamps, Wing Mirrors, License Plates
    # Iconic central round chrome-bezel headlamp
    static_parts.append(
        make_cylinder("Auto_HeadlampBezel", 0.088, 0.075, segments=20, center=(0.0, -1.312, 0.61), rotation=(math.pi * 0.5, 0.0, 0.0), mat=m_chrome, bevel=0.012, col=col)
    )
    static_parts.append(
        make_cylinder("Auto_HeadlampLens", 0.072, 0.03, segments=18, center=(0.0, -1.338, 0.61), rotation=(math.pi * 0.5, 0.0, 0.0), mat=m_headlamp, bevel=0.008, col=col)
    )
    # Amber front turn indicators (tucked cleanly onto curved nose!)
    for sx in (-1, 1):
        static_parts.append(
            make_box(f"Auto_FrontBlink_{sx}", (0.09, 0.042, 0.05), center=(sx * 0.415, -1.08, 0.725), rotation=(0.0, 0.0, -sx * 0.62), mat=m_amber, bevel=0.014, col=col)
        )
        # Wing mirrors (keeping total width right around 1.34m!)
        static_parts.append(
            make_tube(
                f"Auto_MirrorStalk_{sx}",
                [(sx * 0.555, -0.78, 1.13), (sx * 0.635, -0.80, 1.16)],
                0.007,
                segments=6,
                mat=m_dark_metal,
                col=col,
            )
        )
        static_parts.append(
            make_box(
                f"Auto_MirrorHead_{sx}",
                (0.068, 0.038, 0.105),
                center=(sx * 0.636, -0.805, 1.17),
                rotation=(0.0, 0.0, sx * 0.14),
                mat=m_dark_metal,
                bevel=0.012,
                col=col,
            )
        )

    # Rear tail lamps (ruby brake + amber indicator)
    for sx in (-1, 1):
        static_parts.append(
            make_box(f"Auto_TailHousing_{sx}", (0.16, 0.045, 0.085), center=(sx * 0.45, 1.298, 0.62), rotation=(0.0, 0.0, sx * 0.12), mat=m_dark_metal, bevel=0.01, col=col)
        )
        static_parts.append(
            make_box(f"Auto_TailRed_{sx}", (0.082, 0.028, 0.062), center=(sx * 0.42, 1.314, 0.62), rotation=(0.0, 0.0, sx * 0.12), mat=m_red, bevel=0.008, col=col)
        )
        static_parts.append(
            make_box(f"Auto_TailAmber_{sx}", (0.055, 0.028, 0.062), center=(sx * 0.49, 1.304, 0.62), rotation=(0.0, 0.0, sx * 0.12), mat=m_amber, bevel=0.008, col=col)
        )

    # License plates (front & rear MH 12 PQ 4821 — rear cleanly above louvers!)
    static_parts.append(
        make_uv_quad(
            "Auto_PlateFront",
            [
                Vector((-0.125, -1.326, 0.42)),
                Vector((0.125, -1.326, 0.42)),
                Vector((0.125, -1.335, 0.485)),
                Vector((-0.125, -1.335, 0.485)),
            ],
            m_plate,
            col=col,
            thickness=0.008,
        )
    )
    static_parts.append(
        make_uv_quad(
            "Auto_PlateRear",
            [
                Vector((0.16, 1.318, 0.74)),
                Vector((-0.16, 1.318, 0.74)),
                Vector((-0.16, 1.318, 0.825)),
                Vector((0.16, 1.318, 0.825)),
            ],
            m_plate,
            col=col,
            thickness=0.008,
        )
    )

    join_objects(static_parts, "Auto_Body", col=col)
    return export_vehicle("pune_auto.glb")


# ---------------------------------------------------------------------------
# Vehicle 2: PMPML City Bus (~2.52m W x 3.25m H x 9.60m L)
# ---------------------------------------------------------------------------


def build_pmpml_bus():
    clear_scene()
    col = bpy.context.scene.collection

    # Authentic PMPML Livery: Deep Blue #165a9c + Orange #f27d1c belt + Cream roof
    m_blue = make_mat("Bus_PMPMLBlue", "#165a9c", metallic=0.16, roughness=0.28, coat=0.75, coat_rough=0.08)
    m_orange = make_mat("Bus_PMPMLOrange", "#f27d1c", metallic=0.10, roughness=0.30, coat=0.75, coat_rough=0.08)
    m_white = make_mat("Bus_CreamStripe", "#eef1f4", metallic=0.05, roughness=0.34, coat=0.55, coat_rough=0.12)
    m_roof = make_mat("Bus_RoofWhite", "#dde2e6", metallic=0.08, roughness=0.42)
    m_bumper = make_mat("Bus_DarkBumper", "#1f2328", metallic=0.20, roughness=0.56)
    m_rubber = make_mat("Bus_Rubber", "#17191b", roughness=0.84, specular=0.24)
    m_steel = make_mat("Bus_SteelRim", "#b9c1c9", metallic=0.88, roughness=0.28)
    m_dark = make_mat("Bus_DarkTrim", "#15181c", metallic=0.35, roughness=0.42)
    m_chrome = make_mat("Bus_Chrome", "#d8dfe5", metallic=0.96, roughness=0.14)
    m_glass_side = make_mat(
        "Bus_TintedGlass",
        "#0b1620",
        metallic=0.28,
        roughness=0.045,
        coat=1.0,
        coat_rough=0.02,
    )
    m_glass_front = make_mat(
        "Bus_WindshieldGlass",
        "#0f2230",
        metallic=0.18,
        roughness=0.04,
        coat=1.0,
        coat_rough=0.02,
        alpha=0.58,
        double_sided=True,
        blend=True,
    )
    m_headlamp = make_mat("Bus_Headlamp", "#fff5dc", roughness=0.08, emission_hex="#ffedd0", emission_strength=1.8)
    m_amber = make_mat("Bus_AmberLamp", "#f5940c", roughness=0.18, emission_hex="#f5940c", emission_strength=0.8)
    m_red = make_mat("Bus_TailLamp", "#ba1218", roughness=0.18, emission_hex="#d4181f", emission_strength=1.0)
    led_front_img = make_text_image(
        "Bus_LEDFront", "50 PUNE STN", 512, 80, "#0b0a08", "#ffa514", border_hex="#181818", border_px=4, dot_matrix=True, scale=6
    )
    m_led_front = make_mat("Bus_LEDDisplayFront", "#0b0a08", roughness=0.22, image=led_front_img, emissive_image=True, emission_strength=2.6)
    led_rear_img = make_text_image(
        "Bus_LEDRear", "50", 128, 64, "#0b0a08", "#ffa514", border_hex="#181818", border_px=3, dot_matrix=True, scale=5
    )
    m_led_rear = make_mat("Bus_LEDDisplayRear", "#0b0a08", roughness=0.22, image=led_rear_img, emissive_image=True, emission_strength=2.4)
    plate_img = make_text_image(
        "Bus_PlateTex", "MH12 PM7714", 256, 64, "#f5be0f", "#141618", border_hex="#181a1c", border_px=3
    )
    m_plate = make_mat("Bus_Plate", "#f5be0f", roughness=0.32, image=plate_img)

    static_parts = []
    hw = 1.22  # body half-width 1.22 -> 2.44m body; mirrors reach ±1.26m (2.52m W!)
    wr = 0.50
    front_y = -2.75
    rear_y = 2.35
    arch_r = 0.59

    # 1. Six Realistic Wheel Assemblies (Single Front + DUAL Rear Tires!)
    make_wheel_assembly(
        "Wheel_FL", (1.06, front_y, wr), wr, 0.28, m_rubber, m_steel, m_dark,
        segments=16, rim_ratio=0.56, spokes=0, lugs=6, outboard_sign=1, col=col,
    )
    make_wheel_assembly(
        "Wheel_FR", (-1.06, front_y, wr), wr, 0.28, m_rubber, m_steel, m_dark,
        segments=16, rim_ratio=0.56, spokes=0, lugs=6, outboard_sign=-1, col=col,
    )
    # Dual rear tires (outer ±1.06, inner ±0.72 -> crisp visible dual-wheel stance!)
    make_wheel_assembly(
        "Wheel_RL_Outer", (1.06, rear_y, wr), wr, 0.26, m_rubber, m_steel, m_dark,
        segments=16, rim_ratio=0.56, spokes=0, lugs=6, outboard_sign=1, col=col,
    )
    make_wheel_assembly(
        "Wheel_RL_Inner", (0.72, rear_y, wr), wr, 0.26, m_rubber, m_steel, m_dark,
        segments=12, rim_ratio=0.56, spokes=0, lugs=0, outboard_sign=1, col=col,
    )
    make_wheel_assembly(
        "Wheel_RR_Outer", (-1.06, rear_y, wr), wr, 0.26, m_rubber, m_steel, m_dark,
        segments=16, rim_ratio=0.56, spokes=0, lugs=6, outboard_sign=-1, col=col,
    )
    make_wheel_assembly(
        "Wheel_RR_Inner", (-0.72, rear_y, wr), wr, 0.26, m_rubber, m_steel, m_dark,
        segments=12, rim_ratio=0.56, spokes=0, lugs=0, outboard_sign=-1, col=col,
    )

    # Underbody chassis floor (narrowed around dual wheel wells so tires never intersect!)
    static_parts.append(make_box("Bus_ChassisFloor", (1.16, 9.10, 0.18), center=(0.0, 0.0, 0.44), mat=m_bumper, bevel=0.0, col=col))
    # Rear axle tube + front axle beam
    static_parts.append(
        make_cylinder("Bus_RearAxle", 0.065, 2.00, segments=8, center=(0.0, rear_y, wr), rotation=(0.0, math.pi * 0.5, 0.0), mat=m_bumper, col=col)
    )
    static_parts.append(
        make_cylinder("Bus_FrontAxle", 0.055, 1.98, segments=8, center=(0.0, front_y, wr), rotation=(0.0, math.pi * 0.5, 0.0), mat=m_bumper, col=col)
    )

    # Helper to build side lower skirt panels WITH TRUE curved wheel-arch cutouts!
    def build_bus_side_wall(name_pfx, sx):
        def arch_z(yy):
            for wy in (front_y, rear_y):
                dy = yy - wy
                if abs(dy) < arch_r - 0.002:
                    return max(0.36, wr + math.sqrt(max(0.0, arch_r * arch_r - dy * dy)))
            return 0.36

        ys = [-4.62, -4.34, -3.48, front_y - arch_r - 0.006]
        for k in range(11):
            ang = math.pi * (1.0 - k / 10.0)
            ys.append(front_y + (arch_r - 0.004) * math.cos(ang))
        ys.extend([front_y + arch_r + 0.006, 0.58, 1.56, rear_y - arch_r - 0.006])
        for k in range(11):
            ang = math.pi * (1.0 - k / 10.0)
            ys.append(rear_y + (arch_r - 0.004) * math.cos(ang))
        ys.extend([rear_y + arch_r + 0.006, 4.62])

        # Build multi-material vertical strips:
        # Blue skirt (arch_z..1.04), white pinstripe (1.04..1.08), orange belt (1.08..1.43), white pin (1.43..1.47)
        bands = [(1.04, 0), (1.08, 2), (1.43, 1), (1.47, 2)]
        bm = bmesh.new()
        x_out = sx * hw
        x_in = sx * (hw - 0.08)

        prev_row_out = [bm.verts.new(Vector((x_out, y, arch_z(y)))) for y in ys]
        prev_row_in = [bm.verts.new(Vector((x_in, y, arch_z(y)))) for y in ys]

        # Arch lip thickness connecting outer/inner bottom edge
        for i in range(len(ys) - 1):
            if sx > 0:
                f_bot = bm.faces.new((prev_row_in[i], prev_row_in[i + 1], prev_row_out[i + 1], prev_row_out[i]))
            else:
                f_bot = bm.faces.new((prev_row_out[i], prev_row_out[i + 1], prev_row_in[i + 1], prev_row_in[i]))
            f_bot.material_index = 3  # dark liner/lip

        for z_top, midx in bands:
            cur_out = [bm.verts.new(Vector((x_out, y, z_top))) for y in ys]
            cur_in = [bm.verts.new(Vector((x_in, y, z_top))) for y in ys]
            for i in range(len(ys) - 1):
                if sx > 0:
                    f = bm.faces.new((prev_row_out[i], prev_row_out[i + 1], cur_out[i + 1], cur_out[i]))
                    fi = bm.faces.new((cur_in[i], cur_in[i + 1], prev_row_in[i + 1], prev_row_in[i]))
                else:
                    f = bm.faces.new((cur_out[i], cur_out[i + 1], prev_row_out[i + 1], prev_row_out[i]))
                    fi = bm.faces.new((prev_row_in[i], prev_row_in[i + 1], cur_in[i + 1], cur_in[i]))
                f.material_index = midx
                fi.material_index = 3
            prev_row_out, prev_row_in = cur_out, cur_in

        # Top ledge closing wall
        for i in range(len(ys) - 1):
            if sx > 0:
                bm.faces.new((prev_row_out[i], prev_row_out[i + 1], prev_row_in[i + 1], prev_row_in[i])).material_index = 3
            else:
                bm.faces.new((prev_row_in[i], prev_row_in[i + 1], prev_row_out[i + 1], prev_row_out[i])).material_index = 3

        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name_pfx)
        bm.to_mesh(mesh)
        bm.free()
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
            mesh.auto_smooth_angle = math.radians(38.0)
        obj = bpy.data.objects.new(name_pfx, mesh)
        for m in (m_blue, m_orange, m_white, m_bumper):
            obj.data.materials.append(m)
        col.objects.link(obj)
        static_parts.append(obj)

        # Recessed wheel-well liners + outer dark flare trims!
        for wy, depth in ((front_y, 0.42), (rear_y, 0.72)):
            # Dark wheel arch molding lip
            static_parts.append(
                make_arch_fender(
                    f"{name_pfx}_Flare_{wy:.1f}",
                    (sx * (hw - 0.01), wy, wr),
                    inner_r=arch_r - 0.01,
                    outer_r=arch_r + 0.055,
                    width=0.055,
                    ang_start_deg=6,
                    ang_end_deg=174,
                    segments=14,
                    flare=0.012,
                    side_sign=sx,
                    mat=m_bumper,
                    col=col,
                )
            )
            # Inner dark semicircular drum backing
            static_parts.append(
                make_arch_fender(
                    f"{name_pfx}_Well_{wy:.1f}",
                    (sx * (hw - 0.08 - depth * 0.5), wy, wr),
                    inner_r=arch_r - 0.02,
                    outer_r=arch_r + 0.03,
                    width=depth,
                    ang_start_deg=0,
                    ang_end_deg=180,
                    segments=14,
                    mat=m_bumper,
                    col=col,
                )
            )
            # Flat vertical inner drum bulkhead facing wheel
            bm_b = bmesh.new()
            x_bk = sx * (hw - 0.08 - depth)
            pts_bk = [
                Vector((x_bk, wy + arch_r * math.cos(math.pi * k / 12.0), wr + arch_r * math.sin(math.pi * k / 12.0)))
                for k in range(13)
            ]
            pts_bk.append(Vector((x_bk, wy + arch_r, 0.36)))
            pts_bk.append(Vector((x_bk, wy - arch_r, 0.36)))
            verts_bk = [bm_b.verts.new(p) for p in (pts_bk if sx > 0 else list(reversed(pts_bk)))]
            bm_b.faces.new(verts_bk)
            # Extrude slightly inward to stay closed manifold
            res = bmesh.ops.extrude_face_region(bm_b, geom=bm_b.faces[:])
            ev = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
            bmesh.ops.translate(bm_b, verts=ev, vec=Vector((-sx * 0.04, 0.0, 0.0)))
            static_parts.append(finalize_mesh(bm_b, f"{name_pfx}_Bulk_{wy:.1f}", mat=m_bumper, col=col))

    build_bus_side_wall("Bus_SideLeft", 1)
    build_bus_side_wall("Bus_SideRight", -1)

    # 2. Smooth Rounded Front Fascia (bowed curved nose + tumblehome + bumper!)
    front_levels = [
        # (z, y_center, y_corner, x_corner, midx)
        (0.36, -4.77, -4.58, 1.20, 0),   # blue skirt above bumper
        (0.68, -4.79, -4.58, 1.22, 0),
        (1.04, -4.78, -4.58, 1.22, 0),
        (1.08, -4.77, -4.58, 1.22, 2),   # white pin
        (1.20, -4.75, -4.58, 1.22, 1),   # orange belt front wrap
        (1.42, -4.71, -4.58, 1.22, 1),
        (1.47, -4.69, -4.58, 1.215, 2),
        (2.44, -4.58, -4.48, 1.18, 0),   # upper A-pillar header zone (we'll recess windshield!)
        (2.86, -4.50, -4.42, 1.14, 0),
    ]
    # Build solid front lower cowl (0.36..1.47) & upper brow header (2.44..2.86) cleanly
    def loft_bowed_front(name, lvls, y_depth=0.22, m_list=(m_blue, m_orange, m_white)):
        rings = []
        n_arc = 9
        for z, yc, ye, xc, _ in lvls:
            pts = []
            for k in range(n_arc):
                u = (k / (n_arc - 1)) * 2.0 - 1.0  # -1..+1
                x = u * xc
                curve = math.pow(abs(u), 2.3)
                y = yc + (ye - yc) * curve
                pts.append(Vector((x, y, z)))
            pts.append(Vector((xc, ye + y_depth, z)))
            pts.append(Vector((-xc, ye + y_depth, z)))
            rings.append(pts)

        def f_mat(i, s, f):
            if len(m_list) == 1:
                return 0
            cz = f.calc_center_median().z
            if cz < 1.04:
                return 0  # blue
            if cz < 1.08:
                return 2  # white pin
            if cz < 1.43:
                return 1  # orange belt
            if cz < 1.47:
                return 2  # white pin
            return 0  # blue

        return make_loft(
            name, rings, closed_ring=True, cap_start=True, cap_end=True,
            auto_smooth_deg=42.0, mat_by_face=f_mat, materials=list(m_list), col=col,
        )

    static_parts.append(loft_bowed_front("Bus_FrontLower", front_levels[:7], y_depth=0.18))
    static_parts.append(
        loft_bowed_front(
            "Bus_FrontBrow",
            [
                (2.40, -4.60, -4.48, 1.185, 0),
                (2.68, -4.55, -4.45, 1.16, 0),
                (2.87, -4.46, -4.38, 1.13, 0),
                (2.96, -4.32, -4.26, 1.07, 0),
            ],
            y_depth=0.32,
        )
    )

    # Rounded A-pillars connecting lower cowl to upper brow
    for sx in (-1, 1):
        static_parts.append(
            make_box(
                f"Bus_APillar_{sx}",
                (0.11, 0.24, 1.00),
                center=(sx * 1.155, -4.47, 1.94),
                rotation=(-0.09, sx * 0.035, 0.0),
                mat=m_blue,
                bevel=0.032,
                segments=2,
                col=col,
            )
        )

    # Panoramic slightly curved front windshield (semi-translucent with interior behind!)
    bm_fws = bmesh.new()
    nu, nv = 12, 5
    grid = []
    for iv in range(nv):
        tv = iv / (nv - 1)
        z = 1.46 + tv * (2.43 - 1.46)
        yc = -4.68 + tv * 0.10
        ye = -4.56 + tv * 0.09
        xc = 1.12 - tv * 0.02
        row = []
        for iu in range(nu):
            u = (iu / (nu - 1)) * 2.0 - 1.0
            x = u * xc
            y = yc + (ye - yc) * (abs(u) ** 2.2)
            row.append(bm_fws.verts.new(Vector((x, y, z))))
        grid.append(row)
    for iv in range(nv - 1):
        for iu in range(nu - 1):
            bm_fws.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
    finalize_mesh(bm_fws, "Bus_FrontWindshield", mat=m_glass_front, auto_smooth_deg=55.0, col=col)

    # Black rubber windshield gasket surround
    static_parts.append(make_tube("Bus_WSGasketTop", [(-1.13, -4.48, 2.43), (0.0, -4.59, 2.43), (1.13, -4.48, 2.43)], 0.024, segments=8, mat=m_dark, col=col))
    static_parts.append(make_tube("Bus_WSGasketBot", [(-1.14, -4.56, 1.46), (0.0, -4.70, 1.46), (1.14, -4.56, 1.46)], 0.024, segments=8, mat=m_dark, col=col))

    # Twin windshield wipers
    for wx in (-0.42, 0.36):
        static_parts.append(make_tube(f"Bus_Wiper_{wx}", [(wx, -4.68, 1.48), (wx + 0.18, -4.67, 1.82), (wx + 0.30, -4.65, 2.04)], 0.012, segments=6, mat=m_dark, col=col))

    # Front recessed LED Route Board box (glowing amber "50 PUNE STN" cleanly proud of backing!)
    static_parts.append(make_box("Bus_LEDBoxFront", (1.64, 0.08, 0.31), center=(0.0, -4.555, 2.65), rotation=(-0.08, 0.0, 0.0), mat=m_dark, bevel=0.015, col=col))
    static_parts.append(
        make_uv_quad(
            "Bus_LEDFrontFace",
            [
                Vector((-0.76, -4.628, 2.53)),
                Vector((0.76, -4.628, 2.53)),
                Vector((0.76, -4.608, 2.77)),
                Vector((-0.76, -4.608, 2.77)),
            ],
            m_led_front,
            col=col,
            thickness=0.008,
        )
    )

    # Front dark wrap bumper, grille vents, fog lamps, headlights, license plate
    static_parts.append(
        loft_bowed_front(
            "Bus_FrontBumper",
            [
                (0.28, -4.79, -4.58, 1.225, 0),
                (0.60, -4.81, -4.58, 1.23, 0),
            ],
            y_depth=0.16,
            m_list=(m_bumper,),
        )
    )
    for zi in range(3):
        static_parts.append(make_box(f"Bus_GrilleSlat_{zi}", (1.06, 0.05, 0.032), center=(0.0, -4.805, 0.38 + zi * 0.065), mat=m_dark, bevel=0.008, col=col))
    # Front quad headlamps + amber indicators
    for sx in (-1, 1):
        static_parts.append(
            make_box(f"Bus_HLBezel_{sx}", (0.34, 0.08, 0.16), center=(sx * 0.89, -4.70, 0.78), rotation=(0.0, 0.0, -sx * 0.16), mat=m_dark, bevel=0.024, col=col)
        )
        static_parts.append(
            make_box(f"Bus_HLMain_{sx}", (0.18, 0.04, 0.105), center=(sx * 0.84, -4.742, 0.78), rotation=(0.0, 0.0, -sx * 0.16), mat=m_headlamp, bevel=0.018, col=col)
        )
        static_parts.append(
            make_box(f"Bus_HLBlink_{sx}", (0.095, 0.04, 0.10), center=(sx * 0.99, -4.715, 0.78), rotation=(0.0, 0.0, -sx * 0.18), mat=m_amber, bevel=0.014, col=col)
        )
        static_parts.append(
            make_cylinder(f"Bus_Fog_{sx}", 0.055, 0.04, segments=14, center=(sx * 0.92, -4.75, 0.44), rotation=(math.pi * 0.5, 0.0, -sx * 0.15), mat=m_headlamp, col=col)
        )
    static_parts.append(
        make_uv_quad(
            "Bus_PlateFront",
            [
                Vector((-0.24, -4.812, 0.59)),
                Vector((0.24, -4.812, 0.59)),
                Vector((0.24, -4.812, 0.70)),
                Vector((-0.24, -4.812, 0.70)),
            ],
            m_plate,
            col=col,
            thickness=0.01,
        )
    )

    # 3. Rear Fascia (Engine Bay Vent, LED "50", Tall Tail Lamp Stacks, Rear Window)
    rear_levels = [
        (0.36, 4.74, 4.58, 1.21, 0),
        (1.04, 4.76, 4.58, 1.22, 0),
        (1.08, 4.76, 4.58, 1.22, 2),
        (1.42, 4.74, 4.58, 1.22, 1),
        (1.47, 4.73, 4.58, 1.215, 2),
        (2.44, 4.66, 4.54, 1.19, 0),
        (2.87, 4.58, 4.48, 1.14, 0),
        (2.96, 4.44, 4.38, 1.07, 0),
    ]
    def loft_bowed_rear(name, lvls, y_depth=0.22, m_list=(m_blue, m_orange, m_white)):
        rings = []
        n_arc = 9
        for z, yc, ye, xc, _ in lvls:
            pts = []
            for k in range(n_arc):
                u = (k / (n_arc - 1)) * 2.0 - 1.0
                x = u * xc
                y = yc - (yc - ye) * (abs(u) ** 2.3)
                pts.append(Vector((x, y, z)))
            pts.append(Vector((xc, ye - y_depth, z)))
            pts.append(Vector((-xc, ye - y_depth, z)))
            rings.append(pts)

        def r_mat(i, s, f):
            if len(m_list) == 1:
                return 0
            cz = f.calc_center_median().z
            if cz < 1.04:
                return 0
            if cz < 1.08:
                return 2
            if cz < 1.43:
                return 1
            if cz < 1.47:
                return 2
            return 0

        return make_loft(
            name, rings, closed_ring=True, cap_start=True, cap_end=True,
            auto_smooth_deg=42.0, mat_by_face=r_mat,
            materials=list(m_list), col=col,
        )

    static_parts.append(loft_bowed_rear("Bus_RearWall", rear_levels, y_depth=0.24))
    static_parts.append(
        loft_bowed_rear("Bus_RearBumper", [(0.30, 4.79, 4.58, 1.225, 0), (0.60, 4.80, 4.58, 1.23, 0)], y_depth=0.16, m_list=(m_bumper,))
    )
    # Rear window, LED route box, engine grille, plate, exhaust
    static_parts.append(make_box("Bus_RearWin", (1.68, 0.04, 0.78), center=(0.0, 4.705, 1.98), mat=m_glass_side, bevel=0.03, col=col))
    static_parts.append(make_box("Bus_LEDRearBox", (0.48, 0.06, 0.24), center=(0.0, 4.64, 2.66), mat=m_dark, bevel=0.016, col=col))
    static_parts.append(
        make_uv_quad(
            "Bus_LEDRearFace",
            [
                Vector((0.20, 4.675, 2.57)),
                Vector((-0.20, 4.675, 2.57)),
                Vector((-0.20, 4.675, 2.75)),
                Vector((0.20, 4.675, 2.75)),
            ],
            m_led_rear,
            col=col,
            thickness=0.01,
        )
    )
    for zi in range(6):
        static_parts.append(make_box(f"Bus_RearVent_{zi}", (1.18, 0.04, 0.032), center=(0.0, 4.765, 0.72 + zi * 0.056), mat=m_dark, bevel=0.006, col=col))
    static_parts.append(
        make_uv_quad(
            "Bus_PlateRear",
            [
                Vector((0.24, 4.78, 1.12)),
                Vector((-0.24, 4.78, 1.12)),
                Vector((-0.24, 4.78, 1.23)),
                Vector((0.24, 4.78, 1.23)),
            ],
            m_plate,
            col=col,
            thickness=0.01,
        )
    )
    for sx in (-1, 1):
        static_parts.append(make_box(f"Bus_TailStack_{sx}", (0.14, 0.06, 0.62), center=(sx * 1.07, 4.68, 1.00), mat=m_dark, bevel=0.02, col=col))
        static_parts.append(make_box(f"Bus_TailRed_{sx}", (0.095, 0.04, 0.28), center=(sx * 1.07, 4.708, 1.12), mat=m_red, bevel=0.014, col=col))
        static_parts.append(make_box(f"Bus_TailAmb_{sx}", (0.095, 0.04, 0.14), center=(sx * 1.07, 4.708, 0.88), mat=m_amber, bevel=0.014, col=col))
        static_parts.append(make_box(f"Bus_TailRev_{sx}", (0.095, 0.04, 0.10), center=(sx * 1.07, 4.708, 0.74), mat=m_white, bevel=0.012, col=col))
    # High-mount brake bar
    static_parts.append(make_box("Bus_HighStop", (0.54, 0.04, 0.05), center=(0.0, 4.62, 2.86), mat=m_red, bevel=0.01, col=col))
    static_parts.append(make_cylinder("Bus_Exhaust", 0.045, 0.34, segments=10, center=(-0.78, 4.68, 0.27), rotation=(math.pi * 0.5, 0.0, 0.0), mat=m_dark, col=col))

    # 4. Upper Cant Rail, Continuous Passenger Window Ribbon, Mullions & FOLDED DOORS (Left side = +X!)
    for sx in (-1, 1):
        # Upper blue header frieze above windows (z = 2.42..2.86)
        static_parts.append(
            make_box(f"Bus_Header_{sx}", (0.14, 9.08, 0.44), center=(sx * (hw - 0.07), 0.02, 2.64), mat=m_blue, bevel=0.045, segments=2, col=col)
        )
        # Side orange trim accent line above windows
        static_parts.append(
            make_box(f"Bus_TopStripe_{sx}", (0.03, 8.95, 0.055), center=(sx * (hw + 0.004), 0.02, 2.80), mat=m_orange, bevel=0.008, col=col)
        )

    # Right side (-X): continuous window ribbon + crisp dark vertical mullions (zero-bevel crisp architectural lines)
    static_parts.append(make_box("Bus_WinRibbon_R", (0.04, 8.92, 0.96), center=(-hw + 0.035, 0.04, 1.95), mat=m_glass_side, bevel=0.0, col=col))
    for my in (-4.42, -3.15, -1.85, -0.55, 0.75, 2.05, 3.35, 4.48):
        static_parts.append(make_box(f"Bus_MulR_{my:.2f}", (0.055, 0.075, 0.98), center=(-hw + 0.03, my, 1.95), mat=m_dark, bevel=0.0, col=col))

    # Left side (+X, India curb side!): TWO folded passenger doorways 100% CLEAR of wheel arches!
    # Front overhang door: y in [-4.34, -3.48] (ahead of front wheel arch [-3.34, -2.16])
    # Mid/rear door:       y in [0.58, 1.56]   (clear of rear wheel arch [1.76, 2.94])
    left_win_spans = [(-4.48, -4.34), (-3.48, 0.58), (1.56, 4.48)]
    for i, (y0, y1) in enumerate(left_win_spans):
        static_parts.append(
            make_box(f"Bus_WinRibbon_L_{i}", (0.04, y1 - y0, 0.96), center=(hw - 0.035, 0.5 * (y0 + y1), 1.95), mat=m_glass_side, bevel=0.0, col=col)
        )
    for my in (-4.42, -4.34, -3.48, -2.12, -0.78, 0.58, 1.56, 3.02, 4.48):
        static_parts.append(make_box(f"Bus_MulL_{my:.2f}", (0.055, 0.078, 0.98), center=(hw - 0.03, my, 1.95), mat=m_dark, bevel=0.0, col=col))

    # Bi-fold jack-knife passenger doors recessed cleanly into +X side!
    for di, (dy, dw) in enumerate(((-3.91, 0.86), (1.07, 0.98))):
        static_parts.append(make_box(f"Bus_DoorFrame_{di}", (0.08, dw, 2.08), center=(hw - 0.08, dy, 1.40), mat=m_dark, bevel=0.0, col=col))
        lw = dw / 4.0
        for leaf in range(4):
            ly = (dy - dw * 0.5) + (leaf + 0.5) * lw
            ang = 0.22 if (leaf % 2 == 0) else -0.22
            lx = hw - 0.035 + (0.016 if (leaf % 2 == 0) else -0.014)
            static_parts.append(
                make_box(f"Bus_DoorLeafLo_{di}_{leaf}", (0.032, lw - 0.016, 0.98), center=(lx, ly, 0.87), rotation=(0.0, 0.0, ang), mat=m_blue if leaf in (0, 3) else m_orange, bevel=0.0, col=col)
            )
            static_parts.append(
                make_box(f"Bus_DoorLeafHi_{di}_{leaf}", (0.028, lw - 0.04, 0.94), center=(lx, ly, 1.89), rotation=(0.0, 0.0, ang), mat=m_glass_side, bevel=0.0, col=col)
            )
            static_parts.append(
                make_box(f"Bus_DoorLeafRim_{di}_{leaf}", (0.036, 0.026, 2.02), center=(lx, ly - lw * 0.48, 1.38), rotation=(0.0, 0.0, ang), mat=m_dark, bevel=0.0, col=col)
            )

    # Side amber LED marker lights along orange beltline
    for sx in (-1, 1):
        for ly in (-2.4, -0.8, 1.8, 3.6):
            static_parts.append(make_box(f"Bus_Marker_{sx}_{ly}", (0.022, 0.11, 0.042), center=(sx * (hw + 0.006), ly, 1.25), mat=m_amber, bevel=0.0, col=col))

    # 5. Interior Hint visible behind front windshield (Dashboard, steering wheel, seats)
    static_parts.append(make_box("Bus_IntFloor", (2.26, 8.92, 0.08), center=(0.0, 0.02, 0.56), mat=m_dark, col=col))
    static_parts.append(make_box("Bus_Dash", (2.18, 0.56, 0.42), center=(0.0, -4.32, 1.20), mat=m_bumper, bevel=0.0, col=col))
    # Right-hand-drive steering wheel (-X!)
    static_parts.append(
        make_cylinder("Bus_SteerRim", 0.22, 0.03, segments=12, center=(-0.68, -4.08, 1.50), rotation=(0.82, 0.0, 0.0), mat=m_dark, col=col)
    )
    for sy in (-3.2, -2.0, -0.8, 0.4, 2.0, 3.2):
        for sx_seat in (-0.72, 0.72):
            if sx_seat > 0 and (-4.4 < sy < -3.3 or 0.3 < sy < 1.8):
                continue
            static_parts.append(make_box(f"Bus_Seat_{sx_seat}_{sy}", (0.58, 0.42, 0.14), center=(sx_seat, sy, 1.02), mat=m_blue, bevel=0.0, col=col))
            static_parts.append(make_box(f"Bus_SeatBk_{sx_seat}_{sy}", (0.56, 0.09, 0.48), center=(sx_seat, sy + 0.18, 1.32), mat=m_blue, bevel=0.0, col=col))

    # 6. Gently Crowned White Roof Cap + Aerodynamic AC Condenser Pod (top z = 3.25m!)
    roof_rings = []
    for y in (-4.42, -3.90, 0.0, 3.90, 4.44):
        pts = []
        hw_r = 1.15 if abs(y) < 4.3 else 1.09
        for k in range(11):
            u = (k / 10.0) * 2.0 - 1.0
            x = u * hw_r
            z = 2.83 + 0.13 * math.cos(u * math.pi * 0.46)
            pts.append(Vector((x, y, z)))
        pts.append(Vector((hw_r, y, 2.79)))
        pts.append(Vector((-hw_r, y, 2.79)))
        roof_rings.append(pts)
    static_parts.append(make_loft("Bus_Roof", roof_rings, mat=m_roof, auto_smooth_deg=48.0, col=col))

    # Rooftop AC Condenser Pod (aerodynamic beveled white housing reaching exact 3.25m H!)
    ac_rings = []
    ac_spec = [(-1.90, 0.68, 2.95, 3.16), (-1.45, 0.80, 2.94, 3.25), (1.30, 0.80, 2.94, 3.25), (1.75, 0.68, 2.95, 3.16)]
    for yy, aw, z0, z1 in ac_spec:
        ac_rings.append([
            Vector((-aw, yy, z0)),
            Vector((aw, yy, z0)),
            Vector((aw * 0.90, yy, z1)),
            Vector((-aw * 0.90, yy, z1)),
        ])
    static_parts.append(make_loft("Bus_ACPod", ac_rings, mat=m_roof, bevel_width=0.055, bevel_segments=2, col=col))
    # Side dark condenser louver vents & twin top circular fan shrouds
    for sx in (-1, 1):
        static_parts.append(make_box(f"Bus_ACVent_{sx}", (0.04, 2.40, 0.14), center=(sx * 0.77, -0.08, 3.09), mat=m_dark, bevel=0.01, col=col))
    for fy in (-0.65, 0.55):
        static_parts.append(make_cylinder(f"Bus_ACFan_{fy}", 0.34, 0.045, segments=18, center=(0.0, fy, 3.23), mat=m_dark, bevel=0.008, col=col))

    # Emergency roof hatches
    for hy in (-3.10, 2.85):
        static_parts.append(make_box(f"Bus_Hatch_{hy}", (0.68, 0.64, 0.06), center=(0.0, hy, 2.96), mat=m_roof, bevel=0.018, col=col))

    # 7. Coach-style twin wing mirrors (total W = 2.52m, L ≈ 9.60m!)
    for sx in (-1, 1):
        static_parts.append(
            make_tube(
                f"Bus_MirrorArm_{sx}",
                [(sx * 1.15, -4.46, 2.34), (sx * 1.24, -4.64, 2.32), (sx * 1.24, -4.74, 2.18)],
                0.018,
                segments=8,
                mat=m_dark,
                col=col,
            )
        )
        static_parts.append(
            make_box(f"Bus_MirrorHead_{sx}", (0.06, 0.12, 0.36), center=(sx * 1.23, -4.74, 2.04), mat=m_bumper, bevel=0.018, col=col)
        )

    join_objects(static_parts, "Bus_Body", col=col)
    return export_vehicle("pmpml_bus.glb")


# ---------------------------------------------------------------------------
# Vehicle 3: Modern Indian Hatchback Car (~1.82m W x 1.48m H x 4.18m L)
# ---------------------------------------------------------------------------


def build_pune_hatchback():
    clear_scene()
    col = bpy.context.scene.collection

    # Pearl Silver-White Metallic Clearcoat PBR Materials
    m_paint = make_mat("Hatch_PearlSilver", "#e6eaef", metallic=0.38, roughness=0.22, coat=1.0, coat_rough=0.03, specular=0.6)
    m_glass = make_mat("Hatch_DarkGlass", "#0c131a", metallic=0.26, roughness=0.04, coat=1.0, coat_rough=0.02)
    m_gloss_blk = make_mat("Hatch_PianoBlack", "#121418", metallic=0.22, roughness=0.14, coat=0.90, coat_rough=0.04)
    m_matte_blk = make_mat("Hatch_MatteTrim", "#1b1d20", metallic=0.08, roughness=0.68)
    m_chrome = make_mat("Hatch_Chrome", "#e2e7ec", metallic=0.98, roughness=0.10)
    m_alloy = make_mat("Hatch_Alloy", "#c9d0d8", metallic=0.92, roughness=0.18)
    m_brake = make_mat("Hatch_BrakeDisc", "#8c9298", metallic=0.90, roughness=0.32)
    m_caliper = make_mat("Hatch_Caliper", "#a82424", metallic=0.35, roughness=0.36)
    m_rubber = make_mat("Hatch_Tire", "#181a1c", roughness=0.82, specular=0.26)
    m_hl_lens = make_mat("Hatch_DRL", "#f8fbff", roughness=0.06, emission_hex="#eef5ff", emission_strength=1.9)
    m_hl_proj = make_mat("Hatch_Proj", "#fff6df", roughness=0.06, emission_hex="#fff0d0", emission_strength=1.7)
    m_tail_red = make_mat("Hatch_TailRed", "#9a0c14", roughness=0.14, emission_hex="#c01016", emission_strength=0.55)
    m_rev_white = make_mat("Hatch_Reverse", "#e8eef2", roughness=0.14)
    plate_img = make_text_image(
        "Hatch_PlateTex", "MH12 SK2904", 256, 64, "#f4f6f8", "#16181a", border_hex="#202428", border_px=3, ind_strip_hex="#1852a8"
    )
    m_plate = make_mat("Hatch_Plate", "#f4f6f8", roughness=0.30, image=plate_img)

    static_parts = []
    wr = 0.315
    ww = 0.205
    fy = -1.29
    ry = 1.29
    arch_r = 0.375

    # 1. Four Spoked Alloy Wheels + Brake Discs + Calipers + Rounded Tires
    for nm, cx, cy, sgn in (
        ("Wheel_FL", 0.742, fy, 1),
        ("Wheel_FR", -0.742, fy, -1),
        ("Wheel_RL", 0.742, ry, 1),
        ("Wheel_RR", -0.742, ry, -1),
    ):
        make_wheel_assembly(
            nm, (cx, cy, wr), wr, ww, m_rubber, m_alloy, m_gloss_blk,
            brake_mat=m_brake, caliper_mat=m_caliper,
            segments=18, rim_ratio=0.68, spokes=5, twin_spoke=True, lugs=0, outboard_sign=sgn, col=col,
        )

    # 2. Multi-Station Sculpted Lower Body Shell (with pinched rounded corners, hood slope, curved fenders!)
    # Helper returns half-width, bottom z, shoulder/belt z, center deck z across Y = [-2.09 .. +2.09]
    body_stations = [
        # (y, hw_low, hw_mid, hw_top, z_bot, z_mid, z_belt, z_ctr, corner_round)
        (-2.09, 0.56, 0.62, 0.55, 0.25, 0.42, 0.62, 0.66, 0.08),
        (-2.00, 0.73, 0.78, 0.71, 0.22, 0.46, 0.68, 0.71, 0.06),
        (-1.84, 0.80, 0.85, 0.79, 0.20, 0.50, 0.74, 0.77, 0.04),
        (-1.60, 0.82, 0.865, 0.805, 0.20, 0.52, 0.78, 0.81, 0.03),
        (-1.29, 0.82, 0.87, 0.81, 0.20, 0.54, 0.82, 0.85, 0.02),  # front axle
        (-0.98, 0.81, 0.86, 0.80, 0.20, 0.54, 0.85, 0.88, 0.02),
        (-0.76, 0.81, 0.85, 0.79, 0.19, 0.54, 0.88, 0.90, 0.02),  # cowl / A-pillar base
        (0.00, 0.81, 0.85, 0.79, 0.19, 0.55, 0.90, 0.91, 0.02),   # B-pillar
        (0.86, 0.81, 0.86, 0.80, 0.20, 0.56, 0.93, 0.94, 0.02),   # rear door
        (1.29, 0.82, 0.87, 0.81, 0.20, 0.56, 0.94, 0.95, 0.02),   # rear axle
        (1.66, 0.80, 0.85, 0.79, 0.22, 0.55, 0.93, 0.94, 0.04),
        (1.90, 0.74, 0.80, 0.74, 0.24, 0.54, 0.91, 0.92, 0.06),
        (2.04, 0.64, 0.71, 0.64, 0.28, 0.52, 0.84, 0.87, 0.08),
        (2.09, 0.52, 0.58, 0.50, 0.32, 0.50, 0.74, 0.78, 0.08),
    ]

    rings = []
    for y, hwl, hwm, hwt, zb, zm, zbl, zc, cr in body_stations:
        in_arch = False
        arch_z_cut = zb
        for wy in (fy, ry):
            dy = y - wy
            if abs(dy) < arch_r * 0.98:
                in_arch = True
                arch_z_cut = max(arch_z_cut, wr + math.sqrt(max(0.0, arch_r * arch_r - dy * dy)) - 0.01)
        x_low = hwl - (0.28 if in_arch else 0.0)
        x_mid = hwm - (0.22 if (in_arch and zm < arch_z_cut) else 0.0)
        y_side = y
        y_mid_corner = y + (cr if y < 0 else -cr) * 0.45
        y_outer = y + (cr if y < 0 else -cr)
        pts = [
            Vector((0.0, y, zb)),
            Vector((x_low * 0.65, y_side, zb)),
            Vector((x_low, y_outer, min(zb + 0.06, arch_z_cut if in_arch else zb + 0.06))),
            Vector((x_mid, y_outer, max(zm, arch_z_cut + 0.02 if in_arch else zm))),
            Vector((hwm, y_outer, zbl - 0.12)),
            Vector((hwt, y_mid_corner, zbl)),
            Vector((hwt * 0.52, y, zc - 0.005)),
            Vector((0.0, y, zc)),
            Vector((-hwt * 0.52, y, zc - 0.005)),
            Vector((-hwt, y_mid_corner, zbl)),
            Vector((-hwm, y_outer, zbl - 0.12)),
            Vector((-x_mid, y_outer, max(zm, arch_z_cut + 0.02 if in_arch else zm))),
            Vector((-x_low, y_outer, min(zb + 0.06, arch_z_cut if in_arch else zb + 0.06))),
            Vector((-x_low * 0.65, y_side, zb)),
        ]
        rings.append(pts)

    static_parts.append(make_loft("Hatch_LowerBody", rings, mat=m_paint, auto_smooth_deg=50.0, col=col))

    # Underbody floor + recessed wheel-well arch liners & flared body-colored fender eyebrows
    static_parts.append(make_box("Hatch_UnderTray", (1.20, 3.60, 0.08), center=(0.0, 0.0, 0.22), mat=m_matte_blk, bevel=0.0, col=col))
    for sx in (-1, 1):
        for wy in (fy, ry):
            static_parts.append(
                make_arch_fender(
                    f"Hatch_Arch_{sx}_{wy:.2f}",
                    (sx * 0.815, wy, wr),
                    inner_r=arch_r - 0.012,
                    outer_r=arch_r + 0.048,
                    width=0.10,
                    ang_start_deg=8,
                    ang_end_deg=172,
                    segments=14,
                    flare=0.024,
                    side_sign=sx,
                    mat=m_paint,
                    col=col,
                )
            )
            static_parts.append(
                make_arch_fender(
                    f"Hatch_Well_{sx}_{wy:.2f}",
                    (sx * 0.72, wy, wr),
                    inner_r=arch_r - 0.022,
                    outer_r=arch_r + 0.015,
                    width=0.26,
                    ang_start_deg=0,
                    ang_end_deg=180,
                    segments=12,
                    mat=m_matte_blk,
                    col=col,
                )
            )

    # 3. Sculpted Greenhouse Cabin (Dark glossy glass core + pearl-white roof!)
    gh_stations = [
        (-0.88, 0.76, 0.72, 0.86, 0.88, 0.89),
        (-0.28, 0.77, 0.61, 0.88, 1.38, 1.435),
        (0.22, 0.77, 0.60, 0.90, 1.41, 1.468),
        (0.92, 0.78, 0.59, 0.92, 1.39, 1.445),
        (1.48, 0.76, 0.57, 0.93, 1.33, 1.385),
        (1.88, 0.68, 0.56, 0.90, 0.94, 0.96),
    ]
    gh_rings = []
    for y, hwb, hwr, zb, zst, zrc in gh_stations:
        pts = [
            Vector((0.0, y, zb)),
            Vector((hwb * 0.98, y, zb)),
            Vector((hwb * 0.92, y, zb + (zst - zb) * 0.45)),
            Vector((hwr, y, zst)),
            Vector((hwr * 0.48, y, zrc - 0.01)),
            Vector((0.0, y, zrc)),
            Vector((-hwr * 0.48, y, zrc - 0.01)),
            Vector((-hwr, y, zst)),
            Vector((-hwb * 0.92, y, zb + (zst - zb) * 0.45)),
            Vector((-hwb * 0.98, y, zb)),
        ]
        gh_rings.append(pts)

    def gh_mat(i, s, f):
        c = f.calc_center_median()
        if i in (1, 2, 3) and c.z > 1.35:
            return 1
        return 0

    static_parts.append(
        make_loft(
            "Hatch_Greenhouse",
            gh_rings,
            closed_ring=True,
            cap_start=True,
            cap_end=True,
            auto_smooth_deg=52.0,
            mat_by_face=gh_mat,
            materials=[m_glass, m_paint],
            col=col,
        )
    )

    # Flush A-pillar / roof-arch crease moldings & C-pillars tucked strictly inside the greenhouse silhouette!
    for sx in (-1, 1):
        static_parts.append(
            make_tube(
                f"Hatch_RoofArch_{sx}",
                [
                    (sx * 0.725, -0.84, 0.89),
                    (sx * 0.60, -0.28, 1.38),
                    (sx * 0.59, 0.22, 1.41),
                    (sx * 0.58, 0.92, 1.39),
                    (sx * 0.56, 1.46, 1.33),
                ],
                [0.028, 0.030, 0.032, 0.032, 0.030],
                segments=8,
                mat=m_paint,
                col=col,
            )
        )
        # Piano-black B-pillar divider flush with side window slope
        static_parts.append(
            make_box(
                f"Hatch_BPillar_{sx}",
                (0.032, 0.11, 0.52),
                center=(sx * 0.682, 0.16, 1.15),
                rotation=(0.06, -sx * 0.31, 0.0),
                mat=m_gloss_blk,
                bevel=0.0,
                col=col,
            )
        )
        # Flush swept C-pillar panel built directly from exact greenhouse side vertices!
        bm_cp = bmesh.new()
        cp_pts = [
            Vector((sx * 0.735, 1.24, 0.93)),
            Vector((sx * 0.695, 1.72, 0.92)),
            Vector((sx * 0.565, 1.50, 1.33)),
            Vector((sx * 0.585, 1.18, 1.37)),
        ]
        f_cp = bm_cp.faces.new([bm_cp.verts.new(p) for p in (cp_pts if sx > 0 else list(reversed(cp_pts)))])
        res_cp = bmesh.ops.extrude_face_region(bm_cp, geom=[f_cp])
        ev_cp = [g for g in res_cp["geom"] if isinstance(g, bmesh.types.BMVert)]
        bmesh.ops.translate(bm_cp, verts=ev_cp, vec=Vector((sx * 0.024, 0.0, 0.0)))
        static_parts.append(finalize_mesh(bm_cp, f"Hatch_CPillar_{sx}", mat=m_paint, auto_smooth_deg=48.0, col=col))

        # Door handles & subtle side skirt trim
        for hy in (-0.10, 0.82):
            static_parts.append(
                make_box(f"Hatch_Handle_{sx}_{hy}", (0.028, 0.15, 0.036), center=(sx * 0.842, hy, 0.80), mat=m_paint, bevel=0.008, col=col)
            )
        static_parts.append(
            make_box(f"Hatch_SideSkirt_{sx}", (0.05, 1.72, 0.065), center=(sx * 0.808, 0.0, 0.23), mat=m_matte_blk, bevel=0.01, col=col)
        )

    # Integrated rear roof-edge spoiler + high-mount stop bar + shark-fin antenna
    static_parts.append(make_box("Hatch_Spoiler", (1.10, 0.19, 0.05), center=(0.0, 1.50, 1.365), rotation=(-0.08, 0.0, 0.0), mat=m_paint, bevel=0.016, col=col))
    static_parts.append(make_box("Hatch_HighBrake", (0.34, 0.028, 0.024), center=(0.0, 1.59, 1.358), mat=m_tail_red, bevel=0.0, col=col))
    static_parts.append(make_box("Hatch_SharkFin", (0.042, 0.15, 0.065), center=(0.0, 1.12, 1.448), rotation=(-0.18, 0.0, 0.0), mat=m_gloss_blk, bevel=0.012, col=col))

    # 4. Front Fascia: FLUSH Hex Grille, Swept Headlamps + LED DRL, Lower Intake & Fog Pods
    static_parts.append(make_box("Hatch_GrilleUpper", (0.82, 0.09, 0.16), center=(0.0, -2.01, 0.56), rotation=(0.14, 0.0, 0.0), mat=m_gloss_blk, bevel=0.022, col=col))
    static_parts.append(make_box("Hatch_GrilleChrome", (0.76, 0.04, 0.024), center=(0.0, -2.055, 0.585), mat=m_chrome, bevel=0.0, col=col))
    static_parts.append(make_cylinder("Hatch_Emblem", 0.040, 0.025, segments=14, center=(0.0, -2.066, 0.585), rotation=(math.pi * 0.5, 0.0, 0.0), mat=m_chrome, col=col))
    static_parts.append(make_box("Hatch_GrilleLower", (0.88, 0.09, 0.12), center=(0.0, -2.015, 0.34), mat=m_matte_blk, bevel=0.018, col=col))

    for sx in (-1, 1):
        # Swept-back FLUSH headlamp housings nestled right into front fender curve!
        static_parts.append(
            make_box(f"Hatch_HLHouse_{sx}", (0.30, 0.18, 0.105), center=(sx * 0.565, -1.875, 0.67), rotation=(0.14, 0.0, -sx * 0.42), mat=m_gloss_blk, bevel=0.022, col=col)
        )
        static_parts.append(
            make_box(f"Hatch_HLProj_{sx}", (0.13, 0.06, 0.06), center=(sx * 0.54, -1.948, 0.668), rotation=(0.14, 0.0, -sx * 0.40), mat=m_hl_proj, bevel=0.012, col=col)
        )
        static_parts.append(
            make_box(f"Hatch_HLDRL_{sx}", (0.25, 0.045, 0.022), center=(sx * 0.565, -1.95, 0.708), rotation=(0.14, 0.0, -sx * 0.42), mat=m_hl_lens, bevel=0.0, col=col)
        )
        # Flush lower fog light bezel & lens
        static_parts.append(
            make_box(f"Hatch_FogBezel_{sx}", (0.17, 0.06, 0.105), center=(sx * 0.59, -1.955, 0.36), rotation=(0.0, 0.0, -sx * 0.38), mat=m_matte_blk, bevel=0.016, col=col)
        )
        static_parts.append(
            make_cylinder(f"Hatch_FogLens_{sx}", 0.034, 0.03, segments=12, center=(sx * 0.598, -1.982, 0.36), rotation=(math.pi * 0.5, 0.0, -sx * 0.38), mat=m_hl_lens, col=col)
        )

    # 5. Rear Fascia: FLUSH Wrap-around Ruby Tail Lamps, Diffuser, Exhaust, Rear Wiper, Plates
    for sx in (-1, 1):
        static_parts.append(
            make_box(f"Hatch_TailHouse_{sx}", (0.30, 0.15, 0.135), center=(sx * 0.555, 1.945, 0.835), rotation=(-0.08, 0.0, sx * 0.34), mat=m_tail_red, bevel=0.024, col=col)
        )
        static_parts.append(
            make_box(f"Hatch_TailRev_{sx}", (0.125, 0.055, 0.042), center=(sx * 0.505, 2.012, 0.818), rotation=(-0.08, 0.0, sx * 0.32), mat=m_rev_white, bevel=0.0, col=col)
        )
        static_parts.append(
            make_box(f"Hatch_Reflect_{sx}", (0.14, 0.032, 0.028), center=(sx * 0.53, 2.015, 0.39), rotation=(0.0, 0.0, sx * 0.30), mat=m_tail_red, bevel=0.0, col=col)
        )
    static_parts.append(make_box("Hatch_RearDiffuser", (0.98, 0.075, 0.115), center=(0.0, 2.02, 0.335), mat=m_matte_blk, bevel=0.018, col=col))
    static_parts.append(make_cylinder("Hatch_ExhaustTip", 0.030, 0.14, segments=12, center=(0.38, 2.02, 0.31), rotation=(math.pi * 0.5, 0.0, 0.0), mat=m_chrome, col=col))
    # Rear wiper
    static_parts.append(make_tube("Hatch_RearWiper", [(0.0, 1.88, 0.96), (0.26, 1.82, 1.03)], 0.010, segments=6, mat=m_matte_blk, col=col))
    # Rear & front MH12 SK2904 license plates
    static_parts.append(
        make_uv_quad(
            "Hatch_PlateFront",
            [
                Vector((-0.22, -2.078, 0.43)),
                Vector((0.22, -2.078, 0.43)),
                Vector((0.22, -2.078, 0.52)),
                Vector((-0.22, -2.078, 0.52)),
            ],
            m_plate,
            col=col,
            thickness=0.01,
        )
    )
    static_parts.append(
        make_uv_quad(
            "Hatch_PlateRear",
            [
                Vector((0.22, 2.065, 0.62)),
                Vector((-0.22, 2.065, 0.62)),
                Vector((-0.22, 2.055, 0.715)),
                Vector((0.22, 2.055, 0.715)),
            ],
            m_plate,
            col=col,
            thickness=0.01,
        )
    )

    # 6. Wing Mirrors (exact W = 1.82m -> ±0.91m!)
    for sx in (-1, 1):
        static_parts.append(
            make_box(f"Hatch_MirrorStalk_{sx}", (0.10, 0.075, 0.04), center=(sx * 0.80, -0.56, 0.89), rotation=(0.0, sx * 0.25, 0.0), mat=m_gloss_blk, bevel=0.0, col=col)
        )
        static_parts.append(
            make_box(f"Hatch_MirrorCap_{sx}", (0.135, 0.115, 0.092), center=(sx * 0.842, -0.54, 0.925), rotation=(0.0, 0.0, -sx * 0.22), mat=m_paint, bevel=0.022, segments=1, col=col)
        )

    join_objects(static_parts, "Hatch_Body", col=col)
    return export_vehicle("pune_hatchback.glb")


# ---------------------------------------------------------------------------
# Vehicle 4: Activa-style Commuter Scooter (~0.68m W x 1.15m H x 1.82m L)
# ---------------------------------------------------------------------------


def build_pune_scooter():
    clear_scene()
    col = bpy.context.scene.collection

    # Metallic Sky-Blue Activa-style Commuter Scooter PBR Materials
    m_blue = make_mat("Scooter_SkyBlue", "#2d92dc", metallic=0.52, roughness=0.22, coat=1.0, coat_rough=0.035, specular=0.6)
    m_matte = make_mat("Scooter_MatteGrey", "#22262b", metallic=0.08, roughness=0.72)
    m_seat = make_mat("Scooter_LeatherSeat", "#1d1a19", roughness=0.64, specular=0.35)
    m_chrome = make_mat("Scooter_Chrome", "#dde2e8", metallic=0.98, roughness=0.11)
    m_alloy = make_mat("Scooter_Alloy", "#8a929c", metallic=0.84, roughness=0.28)
    m_rubber = make_mat("Scooter_Tire", "#17191b", roughness=0.84, specular=0.24)
    m_dark = make_mat("Scooter_DarkMetal", "#1a1d20", metallic=0.52, roughness=0.46)
    m_hl = make_mat("Scooter_LEDHeadlamp", "#f8fbff", roughness=0.06, emission_hex="#eef6ff", emission_strength=1.9)
    m_amber = make_mat("Scooter_Amber", "#f5940c", roughness=0.16, emission_hex="#f5940c", emission_strength=0.7)
    m_red = make_mat("Scooter_TailRed", "#bc1218", roughness=0.16, emission_hex="#d8161e", emission_strength=1.0)
    m_visor = make_mat("Scooter_Visor", "#12171d", metallic=0.20, roughness=0.06, coat=1.0, coat_rough=0.02)
    plate_img = make_text_image(
        "Scooter_PlateTex", "MH12 RT1109", 256, 64, "#f4f6f8", "#16181a", border_hex="#202428", border_px=3
    )
    m_plate = make_mat("Scooter_Plate", "#f4f6f8", roughness=0.32, image=plate_img)

    static_parts = []
    # Authentic Activa wheel stagger: 12" front (0.22m R), 10" rear (0.205m R)
    fr = 0.22
    rr = 0.205
    make_wheel_assembly(
        "Wheel_F", (0.0, -0.62, fr), fr, 0.095, m_rubber, m_alloy, m_dark,
        segments=18, rim_ratio=0.58, spokes=5, outboard_sign=1, col=col,
    )
    make_wheel_assembly(
        "Wheel_R", (0.0, 0.61, rr), rr, 0.102, m_rubber, m_alloy, m_dark,
        segments=18, rim_ratio=0.54, spokes=5, outboard_sign=1, col=col,
    )

    # 1. Twin Front Telescopic Fork Legs & Curved Front Mudguard
    for sx in (-1, 1):
        static_parts.append(
            make_tube(
                f"Scooter_Fork_{sx}",
                [(sx * 0.072, -0.62, fr), (sx * 0.072, -0.51, 0.56), (sx * 0.065, -0.45, 0.80)],
                [0.017, 0.020, 0.018],
                segments=10,
                mat=m_dark,
                col=col,
            )
        )
    static_parts.append(make_cylinder("Scooter_FAxle", 0.014, 0.165, segments=10, center=(0.0, -0.62, fr), rotation=(0.0, math.pi * 0.5, 0.0), mat=m_dark, col=col))

    # Contoured painted front mudguard hugging front wheel!
    fend_rings = []
    for k in range(13):
        ang = math.radians(18 + k * 11.5)
        dy = -math.cos(ang)
        dz = math.sin(ang)
        r_in = fr + 0.025
        r_out = fr + 0.056
        hw = 0.076 + 0.012 * math.sin(math.pi * k / 12.0)
        fend_rings.append([
            Vector((-hw, -0.62 + dy * r_in, fr + dz * r_in)),
            Vector((hw, -0.62 + dy * r_in, fr + dz * r_in)),
            Vector((hw * 0.86, -0.62 + dy * r_out, fr + dz * r_out)),
            Vector((0.0, -0.62 + dy * (r_out + 0.012), fr + dz * (r_out + 0.012))),
            Vector((-hw * 0.86, -0.62 + dy * r_out, fr + dz * r_out)),
        ])
    static_parts.append(make_loft("Scooter_FrontFender", fend_rings, mat=m_blue, auto_smooth_deg=48.0, col=col))

    # 2. Contoured Front Shield / Apron (sky blue outer + matte grey inner leg shield)
    apron_levels = [
        # (z, y_front, hw, y_back)
        (0.32, -0.45, 0.15, -0.26),
        (0.46, -0.57, 0.195, -0.28),
        (0.62, -0.61, 0.225, -0.32),
        (0.76, -0.57, 0.215, -0.35),
        (0.87, -0.49, 0.15, -0.36),
    ]
    a_rings = []
    for z, yf, hw, yb in apron_levels:
        pts = [
            Vector((-hw, yb, z)),
            Vector((-hw * 0.96, (yf + yb) * 0.5, z)),
            Vector((-hw * 0.62, yf + 0.04, z)),
            Vector((0.0, yf, z)),
            Vector((hw * 0.62, yf + 0.04, z)),
            Vector((hw * 0.96, (yf + yb) * 0.5, z)),
            Vector((hw, yb, z)),
        ]
        a_rings.append(pts)
    static_parts.append(
        make_loft(
            "Scooter_FrontApron",
            a_rings,
            closed_ring=True,
            cap_start=True,
            cap_end=True,
            auto_smooth_deg=44.0,
            mat_by_face=lambda i, s, f: 1 if s == 6 else 0,
            materials=[m_blue, m_matte],
            col=col,
        )
    )

    # Signature Chrome V-garnish & amber front indicators on apron!
    for sx in (-1, 1):
        static_parts.append(
            make_tube(
                f"Scooter_ChromeV_{sx}",
                [(0.0, -0.616, 0.58), (sx * 0.10, -0.59, 0.66), (sx * 0.145, -0.56, 0.74)],
                0.011,
                segments=6,
                mat=m_chrome,
                col=col,
            )
        )
        static_parts.append(
            make_box(f"Scooter_FrontBlink_{sx}", (0.056, 0.026, 0.078), center=(sx * 0.132, -0.525, 0.76), rotation=(0.24, sx * 0.15, -sx * 0.56), mat=m_amber, bevel=0.009, col=col)
        )

    # 3. Flat Leg Floorboard & Sleek Side Skirts
    static_parts.append(make_box("Scooter_FloorDeck", (0.39, 0.54, 0.065), center=(0.0, -0.02, 0.265), mat=m_matte, bevel=0.02, col=col))
    for rx in (-0.12, -0.06, 0.0, 0.06, 0.12):
        static_parts.append(make_box(f"Scooter_GripRib_{rx}", (0.016, 0.36, 0.012), center=(rx, -0.04, 0.302), mat=m_dark, bevel=0.0, col=col))
    for sx in (-1, 1):
        static_parts.append(
            make_box(f"Scooter_Skirt_{sx}", (0.048, 0.58, 0.075), center=(sx * 0.195, -0.02, 0.23), mat=m_blue, bevel=0.016, col=col)
        )

    # 4. Sculpted Rear Body Panels (smoothly meeting seat nose & floorboard!)
    rear_stations = [
        (0.14, 0.195, 0.25, 0.62),
        (0.28, 0.232, 0.32, 0.71),
        (0.46, 0.242, 0.39, 0.735),
        (0.66, 0.225, 0.46, 0.715),
        (0.80, 0.165, 0.52, 0.685),
        (0.87, 0.095, 0.57, 0.66),
    ]
    r_rings = []
    for y, hw, zb, zt in rear_stations:
        zm = zb + (zt - zb) * 0.55
        pts = [
            Vector((0.0, y, zb)),
            Vector((hw * 0.85, y, zb + 0.02)),
            Vector((hw, y, zm)),
            Vector((hw * 0.82, y, zt)),
            Vector((0.0, y, zt + 0.015)),
            Vector((-hw * 0.82, y, zt)),
            Vector((-hw, y, zm)),
            Vector((-hw * 0.85, y, zb + 0.02)),
        ]
        r_rings.append(pts)
    static_parts.append(make_loft("Scooter_RearBody", r_rings, mat=m_blue, auto_smooth_deg=52.0, col=col))

    # Matte front riser connecting floorboard up seamlessly to seat nose
    static_parts.append(make_box("Scooter_SeatRiser", (0.35, 0.16, 0.45), center=(0.0, 0.19, 0.48), rotation=(0.12, 0.0, 0.0), mat=m_matte, bevel=0.028, col=col))

    # 5. Plump Rounded Leather-Grain Seat (10-vertex rounded cross-section seated flush on body!)
    seat_stations = [
        (0.15, 0.115, 0.66, 0.755),
        (0.28, 0.152, 0.685, 0.785),
        (0.50, 0.172, 0.695, 0.808),
        (0.70, 0.152, 0.685, 0.798),
        (0.81, 0.090, 0.665, 0.755),
    ]
    s_rings = []
    for y, hw, zb, zt in seat_stations:
        s_rings.append([
            Vector((0.0, y, zb)),
            Vector((hw * 0.82, y, zb + 0.008)),
            Vector((hw, y, zb + 0.038)),
            Vector((hw * 0.94, y, zt - 0.022)),
            Vector((hw * 0.56, y, zt - 0.004)),
            Vector((0.0, y, zt)),
            Vector((-hw * 0.56, y, zt - 0.004)),
            Vector((-hw * 0.94, y, zt - 0.022)),
            Vector((-hw, y, zb + 0.038)),
            Vector((-hw * 0.82, y, zb + 0.008)),
        ])
    static_parts.append(make_loft("Scooter_Seat", s_rings, mat=m_seat, auto_smooth_deg=58.0, col=col))

    # 6. Handlebar Cowling, LED Headlamp, Visor, Grips & Chrome Wing Mirrors (W=0.68m, H=1.15m!)
    static_parts.append(make_cylinder("Scooter_SteerNeck", 0.042, 0.16, segments=12, center=(0.0, -0.42, 0.89), rotation=(0.24, 0.0, 0.0), mat=m_matte, col=col))
    static_parts.append(make_box("Scooter_Cowl", (0.28, 0.21, 0.15), center=(0.0, -0.43, 0.96), rotation=(0.18, 0.0, 0.0), mat=m_blue, bevel=0.045, segments=2, col=col))
    static_parts.append(make_box("Scooter_Visor", (0.20, 0.08, 0.09), center=(0.0, -0.45, 1.025), rotation=(0.68, 0.0, 0.0), mat=m_visor, bevel=0.02, col=col))
    static_parts.append(make_box("Scooter_Headlamp", (0.16, 0.06, 0.085), center=(0.0, -0.525, 0.955), rotation=(0.14, 0.0, 0.0), mat=m_hl, bevel=0.02, col=col))

    for sx in (-1, 1):
        # Swept handlebar shrouds & rubber grips
        static_parts.append(
            make_tube(
                f"Scooter_Bar_{sx}",
                [(sx * 0.12, -0.42, 0.965), (sx * 0.21, -0.37, 0.965), (sx * 0.30, -0.32, 0.96)],
                [0.032, 0.022, 0.017],
                segments=10,
                mat=m_blue,
                col=col,
            )
        )
        static_parts.append(
            make_cylinder(f"Scooter_Grip_{sx}", 0.019, 0.11, segments=10, center=(sx * 0.275, -0.335, 0.96), rotation=(0.0, math.pi * 0.5, -sx * 0.45), mat=m_rubber, col=col)
        )
        static_parts.append(
            make_tube(f"Scooter_Lever_{sx}", [(sx * 0.21, -0.41, 0.955), (sx * 0.31, -0.375, 0.95)], 0.006, segments=6, mat=m_chrome, col=col)
        )
        # Twin chrome round/oval wing mirrors reaching exact W = 0.68m (±0.34m) & H = 1.15m!
        static_parts.append(
            make_tube(
                f"Scooter_MirrorStalk_{sx}",
                [(sx * 0.18, -0.40, 0.985), (sx * 0.24, -0.40, 1.07), (sx * 0.30, -0.39, 1.115)],
                0.006,
                segments=6,
                mat=m_chrome,
                col=col,
            )
        )
        static_parts.append(
            make_cylinder(
                f"Scooter_MirrorHead_{sx}",
                0.044,
                0.022,
                segments=16,
                center=(sx * 0.316, -0.388, 1.115),
                rotation=(math.pi * 0.5, 0.0, sx * 0.22),
                mat=m_chrome,
                bevel=0.006,
                col=col,
            )
        )

    # 7. Cast-Aluminum / Chrome Rear Grab Rail, Exhaust Muffler Shield, CVT Cover, Rear Fender & Lights
    static_parts.append(
        make_tube(
            "Scooter_GrabRail",
            [
                (-0.155, 0.66, 0.72),
                (-0.165, 0.80, 0.745),
                (-0.11, 0.90, 0.765),
                (0.0, 0.92, 0.77),
                (0.11, 0.90, 0.765),
                (0.165, 0.80, 0.745),
                (0.155, 0.66, 0.72),
            ],
            0.015,
            segments=8,
            mat=m_chrome,
            col=col,
        )
    )
    # Right side (-X) black exhaust muffler + curved chrome heat shield!
    static_parts.append(
        make_cylinder("Scooter_Exhaust", 0.042, 0.48, segments=14, center=(-0.115, 0.56, 0.275), rotation=(math.pi * 0.5 - 0.14, 0.0, 0.0), mat=m_dark, bevel=0.01, col=col)
    )
    static_parts.append(
        make_cylinder("Scooter_ExhaustShield", 0.046, 0.30, segments=12, center=(-0.128, 0.55, 0.285), rotation=(math.pi * 0.5 - 0.14, 0.0, 0.0), mat=m_chrome, bevel=0.006, col=col)
    )
    # Left side (+X) matte-black CVT transmission engine casing
    static_parts.append(
        make_box("Scooter_CVT", (0.095, 0.42, 0.14), center=(0.095, 0.44, 0.24), rotation=(0.04, 0.0, 0.0), mat=m_matte, bevel=0.032, col=col)
    )
    # Rear taillight, blinkers, mudguard & license plate
    static_parts.append(make_box("Scooter_TailRed", (0.14, 0.06, 0.075), center=(0.0, 0.855, 0.635), rotation=(-0.18, 0.0, 0.0), mat=m_red, bevel=0.018, col=col))
    for sx in (-1, 1):
        static_parts.append(
            make_box(f"Scooter_RearBlink_{sx}", (0.045, 0.048, 0.052), center=(sx * 0.098, 0.835, 0.625), rotation=(-0.15, 0.0, sx * 0.30), mat=m_amber, bevel=0.01, col=col)
        )
    static_parts.append(make_box("Scooter_RearFender", (0.14, 0.10, 0.28), center=(0.0, 0.80, 0.43), rotation=(0.24, 0.0, 0.0), mat=m_matte, bevel=0.014, col=col))
    static_parts.append(
        make_uv_quad(
            "Scooter_PlateRear",
            [
                Vector((0.082, 0.888, 0.425)),
                Vector((-0.082, 0.888, 0.425)),
                Vector((-0.082, 0.870, 0.488)),
                Vector((0.082, 0.870, 0.488)),
            ],
            m_plate,
            col=col,
            thickness=0.008,
        )
    )

    # Folded side stand on left (+X) cleanly above ground
    static_parts.append(make_tube("Scooter_Stand", [(0.11, 0.14, 0.16), (0.13, 0.42, 0.18)], 0.009, segments=6, mat=m_dark, col=col))

    # Ground/center offset check: ensure min Z == 0.0 (wheels already grounded at Z=0!)
    # Shift slight mirror tip z so exact top = 1.15m? Mirror center 1.115 + radius 0.044 = 1.159m (~1.15m!)
    join_objects(static_parts, "Scooter_Body", col=col)
    return export_vehicle("pune_scooter.glb")


# ---------------------------------------------------------------------------
# Export, Verification & Optional Turntable Preview Renders
# ---------------------------------------------------------------------------


def ground_and_center_scene():
    """Verify and shift scene objects only if wheels slightly drift from Z=0 (tolerance)."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z = float("inf")
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        mw = eval_obj.matrix_world
        for corner in eval_obj.bound_box:
            wz = (mw @ Vector(corner)).z
            if wz < min_z:
                min_z = wz
    if abs(min_z) > 1e-4 and math.isfinite(min_z):
        for obj in bpy.context.scene.objects:
            if obj.type == "MESH":
                obj.location.z -= min_z


def count_tris():
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
    return total


def read_glb_stats(path):
    """Parse raw GLB binary JSON chunk directly to verify exported glTF Y-up bounds!"""
    with open(path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, f"Invalid GLB magic in {path}"
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    gltf = json.loads(data[20 : 20 + chunk_len].decode("utf-8"))

    # Compute exact world-space bounds across all mesh accessors with node transforms
    def mat_from_node(node):
        if "matrix" in node:
            m = node["matrix"]
            return Matrix([m[0:4], m[4:8], m[8:12], m[12:16]]).transposed()
        t = node.get("translation", [0.0, 0.0, 0.0])
        r = node.get("rotation", [0.0, 0.0, 0.0, 1.0])  # x,y,z,w in glTF
        s = node.get("scale", [1.0, 1.0, 1.0])
        from mathutils import Quaternion
        return Matrix.LocRotScale(Vector(t), Quaternion((r[3], r[0], r[1], r[2])), Vector(s))

    mins = [float("inf")] * 3
    maxs = [float("-inf")] * 3
    tri_count = 0

    scenes = gltf.get("scenes", [])
    roots = scenes[gltf.get("scene", 0)]["nodes"] if scenes else list(range(len(gltf.get("nodes", []))))
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    accessors = gltf.get("accessors", [])

    def visit(idx, parent_m):
        nonlocal tri_count
        node = nodes[idx]
        m = parent_m @ mat_from_node(node)
        if "mesh" in node:
            for prim in meshes[node["mesh"]]["primitives"]:
                if "indices" in prim:
                    tri_count += accessors[prim["indices"]]["count"] // 3
                else:
                    tri_count += accessors[prim["attributes"]["POSITION"]]["count"] // 3
                acc = accessors[prim["attributes"]["POSITION"]]
                lo, hi = acc["min"], acc["max"]
                for x in (lo[0], hi[0]):
                    for y in (lo[1], hi[1]):
                        for z in (lo[2], hi[2]):
                            v = m @ Vector((x, y, z))
                            for a in range(3):
                                mins[a] = min(mins[a], v[a])
                                maxs[a] = max(maxs[a], v[a])
        for ch in node.get("children", []):
            visit(ch, m)

    for r in roots:
        visit(r, Matrix.Identity(4))

    return {
        "file": os.path.basename(path),
        "bytes": os.path.getsize(path),
        "tris": tri_count,
        "min": tuple(round(v, 4) for v in mins),
        "max": tuple(round(v, 4) for v in maxs),
        "W": round(maxs[0] - mins[0], 3),
        "H": round(maxs[1] - mins[1], 3),
        "L": round(maxs[2] - mins[2], 3),
        "materials": len(gltf.get("materials", [])),
    }


def render_preview(filename):
    if not PREVIEW_DIR:
        return
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    stem = os.path.splitext(filename)[0]
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 14
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 880
    scene.render.resolution_y = 560
    scene.render.image_settings.file_format = "PNG"

    # Compute scene bbox for framing
    deps = bpy.context.evaluated_depsgraph_get()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in scene.objects:
        if o.type == "MESH":
            eo = o.evaluated_get(deps)
            for c in eo.bound_box:
                wc = eo.matrix_world @ Vector(c)
                mn = Vector((min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)))
                mx = Vector((max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)))
    ctr = (mn + mx) * 0.5
    diag = (mx - mn).length

    # World sky daylight lighting
    world = bpy.data.worlds.new("PrevWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.76, 0.84, 0.94, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    # Soft studio ground plane (NOT exported!)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=diag * 3.0)
    gmat = make_mat("__PrevGround", "#525860", roughness=0.88)
    gobj = finalize_mesh(bm, "__PrevGround", mat=gmat, smooth=False)

    # Sun key + cool fill
    sun_d = bpy.data.lights.new("__Sun", "SUN")
    sun_d.energy = 3.2
    sun = bpy.data.objects.new("__Sun", sun_d)
    sun.rotation_euler = Euler((math.radians(52), math.radians(15), math.radians(-38)))
    scene.collection.objects.link(sun)

    fill_d = bpy.data.lights.new("__Fill", "SUN")
    fill_d.energy = 0.9
    fill = bpy.data.objects.new("__Fill", fill_d)
    fill.rotation_euler = Euler((math.radians(65), math.radians(0), math.radians(140)))
    scene.collection.objects.link(fill)

    cam_d = bpy.data.cameras.new("__Cam")
    cam_d.lens = 50.0
    cam = bpy.data.objects.new("__Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("front34", Vector((0.72, -1.05, 0.42))),   # Front-Left 3/4 (shows bus doors + nose!)
        ("rear34", Vector((-0.72, 1.05, 0.42))),    # Rear-Right 3/4
        ("side", Vector((1.25, 0.0, 0.14))),        # Pure Left (+X) side profile
    ]
    for tag, dvec in views:
        pos = ctr + dvec.normalized() * (diag * 1.48)
        if tag == "side":
            pos = ctr + dvec.normalized() * (diag * 1.52)
        cam.location = pos
        direction = (ctr - pos).normalized()
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEW_DIR, f"{stem}_{tag}.png")
        bpy.ops.render.render(write_still=True)

    # Remove preview-only helpers
    for obj in (gobj, sun, fill, cam):
        bpy.data.objects.remove(obj, do_unlink=True)


def export_vehicle(filename):
    os.makedirs(OUT_DIR, exist_ok=True)
    ground_and_center_scene()
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        use_selection=True,
    )
    stats = read_glb_stats(out_path)
    if PREVIEW_DIR:
        render_preview(filename)
    return stats


def main():
    builders = [
        build_pune_auto,
        build_pmpml_bus,
        build_pune_hatchback,
        build_pune_scooter,
    ]
    results = []
    for fn in builders:
        results.append(fn())

    print("\n=== EXPORTED PUNE VEHICLE GLB REPORT (Y-up glTF, +Z forward) ===")
    print(f"{'File':22s} {'Size':>10s} {'Tris':>7s} {'Mats':>5s} {'W x H x L (m)':>20s} {'min_Y':>8s} {'[minZ, maxZ]':>18s}")
    for r in results:
        whl = f"{r['W']:.2f} x {r['H']:.2f} x {r['L']:.2f}"
        zrng = f"[{r['min'][2]:+.2f}, {r['max'][2]:+.2f}]"
        print(f"{r['file']:22s} {r['bytes']:>9d}B {r['tris']:>7d} {r['materials']:>5d} {whl:>20s} {r['min'][1]:>8.4f} {zrng:>18s}")
    print("================================================================\n")


if __name__ == "__main__":
    main()
