"""
Blender 4.0.2 Photorealistic Hero Asset Generator — Pune Metro Open World
Exports 3 real-world referenced PBR glTF v2 (.glb) models:
  1. assets/blender/buildings/shaniwar_wada_gate.glb  (Dilli Darwaza, 1732 — basalt bastions, teak doors, 9x8 = 72 steel spikes, Nagarkhana balcony)
  2. assets/blender/props/pcmc_afc_kiosk.glb          (Pune Metro brushed stainless TVM + AFC flap-barrier gate)
  3. assets/blender/props/pune_traffic_signal.glb     (Cantilever steel gantry traffic signal with red/amber/green LED visors)

Run headless:
  blender --background --python tools/blender/gen_landmarks_and_station.py
"""
import math
import os
import bpy
import bmesh

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_BLDG = os.path.join(REPO, "assets", "blender", "buildings")
OUT_PROP = os.path.join(REPO, "assets", "blender", "props")
os.makedirs(OUT_BLDG, exist_ok=True)
os.makedirs(OUT_PROP, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pbr_mat(name, base_rgba, metallic=0.0, roughness=0.7, emission_rgba=None, emission_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_rgba is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_rgba
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def add_box(name, loc, scale, mat, bevel=0.0, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0.0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, radius, depth, mat, verts=20, rot=(0.0, 0.0, 0.0), r2=None):
    if r2 is not None:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=radius, radius2=r2, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def export_glb(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {path} ({os.path.getsize(path)} bytes)")


def build_shaniwar_wada_gate():
    """Real-world referenced Dilli Darwaza (1732): ~20 ft (6.1m) teak doors, 72 steel spikes (9x8 grid), Deccan basalt bastions, Nagarkhana balcony."""
    clear_scene()
    basalt = pbr_mat("DeccanBasalt", (0.28, 0.25, 0.23, 1.0), metallic=0.0, roughness=0.88)
    basalt_dark = pbr_mat("BasaltTrim", (0.19, 0.17, 0.16, 1.0), metallic=0.0, roughness=0.90)
    brick_ochre = pbr_mat("MarathaBrick", (0.52, 0.30, 0.21, 1.0), metallic=0.0, roughness=0.84)
    teak = pbr_mat("AgedTeak", (0.18, 0.10, 0.06, 1.0), metallic=0.0, roughness=0.62)
    steel_spike = pbr_mat("ForgedIronSpike", (0.14, 0.14, 0.16, 1.0), metallic=0.85, roughness=0.38)
    gold_trim = pbr_mat("BrassFinial", (0.76, 0.56, 0.20, 1.0), metallic=0.90, roughness=0.28)
    lime_plaster = pbr_mat("NagarkhanaLime", (0.80, 0.72, 0.60, 1.0), metallic=0.0, roughness=0.78)

    # Note: Blender Z-up -> exported Y-up; gate faces -Y (becomes +Z? No, Blender -Y -> glTF +Z!).
    # Flanking massive battered circular basalt bastion towers
    for sx in (-6.6, 6.6):
        add_cyl(f"Bastion_{sx}", (sx, -1.2, 5.4), radius=3.55, r2=3.05, depth=10.8, mat=basalt, verts=28)
        add_cyl(f"BastionBand_{sx}", (sx, -1.2, 7.6), radius=3.32, r2=3.26, depth=0.45, mat=basalt_dark, verts=28)
        add_cyl(f"BastionPlinth_{sx}", (sx, -1.2, 0.6), radius=3.85, r2=3.65, depth=1.2, mat=basalt_dark, verts=28)
        # Crenellated merlons around bastion crown
        for i in range(12):
            ang = (i / 12.0) * math.tau
            mx = sx + math.cos(ang) * 2.85
            my = -1.2 + math.sin(ang) * 2.85
            add_box(f"Merlon_{sx}_{i}", (mx, my, 11.25), (0.82, 0.52, 0.92), basalt_dark, bevel=0.05, rot=(0, 0, ang + math.pi / 2))

    # Central fortified stone gatehouse walls flanking recessed teak portal
    add_box("WallLeft", (-3.5, 0.0, 4.9), (2.9, 4.4, 9.8), basalt, bevel=0.08)
    add_box("WallRight", (3.5, 0.0, 4.9), (2.9, 4.4, 9.8), basalt, bevel=0.08)
    add_box("WallTop", (0.0, 0.0, 8.2), (6.0, 4.5, 3.6), basalt, bevel=0.08)
    # Recessed decorative pointed arch surround frame
    add_box("ArchHeader", (0.0, -2.28, 6.45), (5.3, 0.42, 0.72), basalt_dark, bevel=0.06)
    for sx in (-2.35, 2.35):
        add_box(f"ArchJamb_{sx}", (sx, -2.28, 3.15), (0.58, 0.42, 6.3), basalt_dark, bevel=0.05)

    # Massive Dilli Darwaza Teak Wooden Doors (6.1m tall / ~20 ft)
    for side in (-1, 1):
        dx = side * 1.05
        add_box(f"TeakDoor_{side}", (dx, -1.78, 3.05), (2.06, 0.24, 6.10), teak, bevel=0.02)
        # Iron cross-bracing battens
        for hz in (1.1, 2.4, 3.7, 5.0):
            add_box(f"Batten_{side}_{hz}", (dx, -1.91, hz), (2.04, 0.08, 0.14), steel_spike, bevel=0.01)

    # 72 sharp forged steel spikes in exact 9 rows x 8 cols (4 cols per door leaf)
    for side in (-1, 1):
        for col in range(4):
            sx = side * (0.28 + col * 0.48)
            for row in range(9):
                sz = 1.45 + row * 0.46
                add_cyl(
                    f"Spike_{side}_{col}_{row}",
                    (sx, -2.06, sz),
                    radius=0.042,
                    r2=0.004,
                    depth=0.31,
                    mat=steel_spike,
                    verts=6,
                    rot=(math.pi / 2, 0, 0),
                )

    # Flanking brick curtain walls extending left/right
    for sx in (-12.5, 12.5):
        add_box(f"Curtain_{sx}", (sx, 0.4, 4.4), (7.6, 2.6, 8.8), basalt, bevel=0.08)
        add_box(f"CurtainBrick_{sx}", (sx, 0.35, 9.1), (7.6, 2.2, 0.85), brick_ochre, bevel=0.04)

    # Upper Nagarkhana (Drum Hall) Pillared Gallery & Balcony above Dilli Darwaza
    add_box("NagarDeck", (0.0, -1.2, 10.15), (9.2, 5.4, 0.45), lime_plaster, bevel=0.05)
    add_box("NagarBack", (0.0, 0.85, 11.9), (8.6, 0.65, 3.1), lime_plaster, bevel=0.05)
    add_box("NagarRoof", (0.0, -1.15, 13.7), (9.8, 5.8, 0.48), brick_ochre, bevel=0.06)
    add_box("NagarParapet", (0.0, -3.72, 10.75), (9.0, 0.24, 0.92), lime_plaster, bevel=0.03)
    for px in (-3.6, -1.8, 0.0, 1.8, 3.6):
        add_cyl(f"NagarPillar_{px}", (px, -2.95, 11.9), radius=0.22, depth=3.1, mat=teak, verts=12)
        add_cyl(f"Finial_{px}", (px, -2.95, 14.08), radius=0.14, r2=0.03, depth=0.38, mat=gold_trim, verts=10)

    export_glb(os.path.join(OUT_BLDG, "shaniwar_wada_gate.glb"))


def build_pcmc_afc_kiosk():
    """Realistic brushed stainless-steel Pune Metro Ticket Vending Machine (TVM) & AFC smart-card flap gate."""
    clear_scene()
    steel = pbr_mat("BrushedSteel", (0.76, 0.78, 0.82, 1.0), metallic=0.88, roughness=0.28)
    dark_trim = pbr_mat("CharcoalTrim", (0.10, 0.12, 0.16, 1.0), metallic=0.45, roughness=0.42)
    purple = pbr_mat("PunePurple", (0.36, 0.16, 0.62, 1.0), metallic=0.25, roughness=0.32)
    screen = pbr_mat("TouchScreen", (0.10, 0.48, 0.88, 1.0), metallic=0.1, roughness=0.15, emission_rgba=(0.15, 0.62, 1.0, 1.0), emission_strength=1.6)
    led_green = pbr_mat("LedGo", (0.08, 0.86, 0.42, 1.0), emission_rgba=(0.1, 0.95, 0.45, 1.0), emission_strength=2.2)
    flap_glass = pbr_mat("AfcAcrylicFlap", (0.72, 0.88, 0.98, 0.42), metallic=0.1, roughness=0.08)

    # Ticket Vending Machine (left side)
    add_box("TvmBase", (-1.15, 0.0, 0.08), (0.86, 0.58, 0.16), dark_trim, bevel=0.015)
    add_box("TvmBody", (-1.15, 0.0, 0.94), (0.82, 0.52, 1.62), steel, bevel=0.03)
    add_box("TvmHeader", (-1.15, 0.0, 1.82), (0.84, 0.54, 0.18), purple, bevel=0.02)
    add_box("TvmScreen", (-1.15, -0.265, 1.24), (0.56, 0.03, 0.42), screen, bevel=0.008)
    add_box("TvmDispense", (-1.15, -0.27, 0.58), (0.44, 0.05, 0.16), dark_trim, bevel=0.01)

    # AFC Flap-Barrier Gate Pair (right side)
    for gx in (0.35, 1.25):
        add_box(f"AfcPedestal_{gx}", (gx, 0.0, 0.52), (0.28, 1.48, 1.04), steel, bevel=0.025)
        add_box(f"AfcTop_{gx}", (gx, 0.0, 1.06), (0.30, 1.50, 0.05), dark_trim, bevel=0.01)
        add_box(f"AfcReader_{gx}", (gx, -0.68, 1.08), (0.18, 0.18, 0.04), purple, bevel=0.008)
        add_box(f"AfcLed_{gx}", (gx, -0.75, 0.88), (0.12, 0.03, 0.12), led_green, bevel=0.005)
    # Translucent acrylic barrier flaps
    add_box("FlapL", (0.61, 0.0, 0.58), (0.28, 0.025, 0.78), flap_glass, bevel=0.005)
    add_box("FlapR", (0.99, 0.0, 0.58), (0.28, 0.025, 0.78), flap_glass, bevel=0.005)

    export_glb(os.path.join(OUT_PROP, "pcmc_afc_kiosk.glb"))


def build_pune_traffic_signal():
    """Realistic Pune overhead cantilever traffic signal gantry with visored red/amber/green LED signal heads."""
    clear_scene()
    pole_steel = pbr_mat("GantrySteel", (0.24, 0.27, 0.31, 1.0), metallic=0.80, roughness=0.40)
    stripe_yel = pbr_mat("HazardYellow", (0.92, 0.72, 0.08, 1.0), metallic=0.15, roughness=0.42)
    housing = pbr_mat("SignalHousing", (0.07, 0.08, 0.10, 1.0), metallic=0.35, roughness=0.52)
    red_led = pbr_mat("LedRed", (0.95, 0.12, 0.10, 1.0), emission_rgba=(1.0, 0.15, 0.10, 1.0), emission_strength=3.0)
    amb_led = pbr_mat("LedAmber", (0.96, 0.62, 0.08, 1.0), emission_rgba=(1.0, 0.68, 0.10, 1.0), emission_strength=1.5)
    grn_led = pbr_mat("LedGreen", (0.08, 0.90, 0.36, 1.0), emission_rgba=(0.10, 1.0, 0.42, 1.0), emission_strength=2.8)

    # Flanged base & vertical mast (6.2m tall)
    add_cyl("BaseFlange", (0.0, 0.0, 0.10), radius=0.34, depth=0.20, mat=pole_steel, verts=16)
    add_cyl("MainMast", (0.0, 0.0, 3.15), radius=0.13, r2=0.10, depth=6.2, mat=pole_steel, verts=16)
    for hz in (0.65, 1.15, 1.65):
        add_cyl(f"HazardBand_{hz}", (0.0, 0.0, hz), radius=0.138, depth=0.22, mat=stripe_yel, verts=16)
    # Overhead cantilever boom extending 4.2m
    add_cyl("BoomArm", (2.1, 0.0, 5.75), radius=0.085, r2=0.07, depth=4.3, mat=pole_steel, verts=14, rot=(0, math.pi / 2, 0))
    add_box("BoomBrace", (0.75, 0.0, 5.25), (1.35, 0.06, 0.08), pole_steel, bevel=0.01, rot=(0, -0.58, 0))

    # Overhead & side signal heads
    for sx, sz in ((3.6, 5.22), (0.28, 3.45)):
        add_box(f"Head_{sx}", (sx, 0.0, sz), (0.36, 0.28, 0.98), housing, bevel=0.025)
        for li, (lz, lmat) in enumerate(((0.30, red_led), (0.0, amb_led), (-0.30, grn_led))):
            add_cyl(f"Lens_{sx}_{li}", (sx, -0.15, sz + lz), radius=0.105, depth=0.04, mat=lmat, verts=16, rot=(math.pi / 2, 0, 0))
            add_cyl(f"Visor_{sx}_{li}", (sx, -0.22, sz + lz + 0.04), radius=0.115, depth=0.14, mat=housing, verts=14, rot=(math.pi / 2, 0, 0))

    export_glb(os.path.join(OUT_PROP, "pune_traffic_signal.glb"))


if __name__ == "__main__":
    build_shaniwar_wada_gate()
    build_pcmc_afc_kiosk()
    build_pune_traffic_signal()
    print("DONE: 3 hero Blender PBR GLBs exported.")
