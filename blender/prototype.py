"""The Peppa prototype as it exists today: an ESP-Mosaico (black) with the
flip camera module in its left slot. Built from Espressif's V1.2 user guide
photos and the team's own footage.

Run:  blender -b -P blender/prototype.py -- <out-dir> [--preview <png-prefix>] [--exploded] [--flip]

Front (-Y in Blender): black glass over the 2.16" 480x480 AMOLED.
Top edge: six speaker slots and the orange Function (AI) button.
Right edge: the H1 2x10 header holes with the printed pin legend.
Bottom edge: POWER pill, USB-C, BOOT pill, charge LED and mic holes.
Back: black plate with the logo, QR code, four screws and seven gold pads.
Camera module: a flip section with an orange manual-focus ring, hinged on
its outer edge (CamHinge), flash LEDs and a red status LED on the back.

Every Part_* empty carries `explode` (three.js space: x right, y up, z toward
the viewer) and `label`. Materials named print_* get canvas art on the site.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Euler  # noqa: E402

import common as K  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else os.path.join(os.path.dirname(__file__), '..', 'public', 'models')
PREVIEW = args[args.index('--preview') + 1] if '--preview' in args else None

K.reset()
M = {
    'shell': K.material('proto_shell', '#1B1D20', rough=0.55),
    'shell_edge': K.material('proto_shell_edge', '#2C3036', rough=0.5),
    'glass': K.material('proto_glass', '#07080A', rough=0.04),
    'panel': K.material('proto_panel', '#111316', rough=0.4),
    'screen': K.material('screen', '#FFFFFF', rough=0.3, emission=('#FFFFFF', 0.6)),
    'orange': K.material('proto_orange', '#F26A1B', rough=0.45),
    'pcb': K.material('proto_pcb', '#141516', rough=0.45),
    'chip': K.material('proto_chip', '#1C1D1F', rough=0.35),
    'metal': K.material('proto_metal', '#B9BFC6', rough=0.25, metal=1.0),
    'gold': K.material('proto_gold', '#D4AA4F', rough=0.25, metal=1.0),
    'kapton': K.material('proto_kapton', '#D9962E', rough=0.2),
    'label': K.material('proto_label', '#EDE6D6', rough=0.6),
    'speaker': K.material('proto_speaker', '#232528', rough=0.7),
    'switch': K.material('proto_switch', '#B8752E', rough=0.4),
    'white': K.material('proto_white', '#ECEBE6', rough=0.5),
    'led': K.material('proto_led', '#F6E9B8', rough=0.2, emission=('#F6E9B8', 0.2)),
    'red_led': K.material('proto_red_led', '#E0402A', rough=0.3, emission=('#E0402A', 0.6)),
    'wire_red': K.material('proto_wire_red', '#C9302C', rough=0.5),
    'wire_black': K.material('proto_wire_black', '#1A1A1A', rough=0.5),
    'lens': K.material('lens_glass', '#1B2430', rough=0.05),
    'print_legend': K.material('print_legend', '#FFFFFF', rough=0.6),
    'print_logo': K.material('print_logo', '#1A1C1F', rough=0.5),
    'print_label': K.material('print_label', '#1A1C1F', rough=0.6),
    'print_core': K.material('print_core', '#141516', rough=0.5),
}

objs = []


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def smooth_angle(o, angle=0.6):
    for x in bpy.context.scene.objects:
        x.select_set(x == o)
    bpy.context.view_layer.objects.active = o
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=angle)
    except Exception:
        for p in o.data.polygons:
            p.use_smooth = True


def raw_box(name, sx, sy, sz, loc=(0, 0, 0), bevel=0.0, seg=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me))
    o.location = loc
    if bevel:
        b = o.modifiers.new('Bevel', 'BEVEL')
        b.width = bevel
        b.segments = seg
        b.limit_method = 'NONE'
    return o


def box(name, sx, sy, sz, loc, mat, bevel=0.0, seg=3, keep=True):
    o = raw_box(name, sx, sy, sz, loc, bevel, seg)
    if bevel:
        K.apply_mods(o)
    smooth_angle(o)
    K.assign(o, mat)
    if keep:
        objs.append(o)
    return o


def cyl(name, r, depth, loc, mat, rot=(math.pi / 2, 0, 0), seg=40, bevel=0.0, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me))
    if bevel:
        b = o.modifiers.new('Bevel', 'BEVEL')
        b.width = bevel
        b.segments = 3
        K.apply_mods(o)
    o.location = loc
    o.rotation_euler = Euler(rot)
    smooth_angle(o)
    K.assign(o, mat)
    objs.append(o)
    return o


def cut(o, cutters):
    for c in cutters:
        m = o.modifiers.new('Cut', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.object = c
        m.solver = 'EXACT'
    K.apply_mods(o)
    for c in cutters:
        bpy.data.objects.remove(c)
    smooth_angle(o)


def plane(name, w, h, loc, facing, mat):
    """A flat printed decal. UV (0,1) is the viewer's top-left, so canvases draw upright."""
    x, y, z = loc
    if facing == 'front':  # normal -Y
        vs = [(x - w / 2, y, z + h / 2), (x + w / 2, y, z + h / 2), (x + w / 2, y, z - h / 2), (x - w / 2, y, z - h / 2)]
    elif facing == 'back':  # normal +Y, viewer's left is +X
        vs = [(x + w / 2, y, z + h / 2), (x - w / 2, y, z + h / 2), (x - w / 2, y, z - h / 2), (x + w / 2, y, z - h / 2)]
    else:  # 'right', normal +X, viewer's left is -Y
        vs = [(x, y - w / 2, z + h / 2), (x, y + w / 2, z + h / 2), (x, y + w / 2, z - h / 2), (x, y - w / 2, z - h / 2)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='UVMap')
    for li, (u, v) in zip(me.polygons[0].loop_indices, [(0, 1), (1, 1), (1, 0), (0, 0)]):
        uv.data[li].uv = (u, v)
    o = link(bpy.data.objects.new(name, me))
    K.assign(o, mat)
    objs.append(o)
    return o


def gear_ring(name, r_out, r_in, teeth, depth, loc, mat):
    """The serrated orange focus ring: a toothed disc facing -Y."""
    bm = bmesh.new()
    n = teeth * 2
    front, back = [], []
    for i in range(n):
        a = i / n * math.tau
        r = r_out if i % 2 == 0 else r_out - 0.012
        front.append(bm.verts.new((math.cos(a) * r, -depth / 2, math.sin(a) * r)))
        back.append(bm.verts.new((math.cos(a) * r, depth / 2, math.sin(a) * r)))
    inner = 48
    ifront, iback = [], []
    for i in range(inner):
        a = i / inner * math.tau
        ifront.append(bm.verts.new((math.cos(a) * r_in, -depth / 2, math.sin(a) * r_in)))
        iback.append(bm.verts.new((math.cos(a) * r_in, depth / 2, math.sin(a) * r_in)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    for i in range(inner):
        j = (i + 1) % inner
        bm.faces.new((ifront[j], ifront[i], iback[i], iback[j]))
    for ring_o, ring_i in ((front, ifront), (back, iback)):
        for i in range(n):
            j = (i + 1) % n
            a0 = int(i / n * inner) % inner
            a1 = int(j / n * inner) % inner
            if a0 == a1:
                bm.faces.new((ring_o[i], ring_o[j], ring_i[a0]))
            else:
                bm.faces.new((ring_o[i], ring_o[j], ring_i[a1], ring_i[a0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me))
    o.location = loc
    smooth_angle(o, 0.5)
    K.assign(o, mat)
    objs.append(o)
    return o


def wire(name, pts, mat, r=0.007):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    cu.bevel_depth = r
    cu.bevel_resolution = 3
    tmp = link(bpy.data.objects.new(name, cu))
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    o = link(bpy.data.objects.new(name, me))
    for p in o.data.polygons:
        p.use_smooth = True
    K.assign(o, mat)
    objs.append(o)
    return o


def ridges(prefix, n, along, size, loc, mat, spacing):
    """Raised grip ridges on a pill button, stacked across `along`."""
    out = []
    for i in range(n):
        off = (i - (n - 1) / 2) * spacing
        lx, ly, lz = loc
        p = (lx, ly + off, lz) if along == 'x' else (lx + off, ly, lz)
        out.append(box(f'{prefix}{i}', *size, p, mat, bevel=min(size) * 0.45, seg=2))
    return out


def group(name, children, explode, label):
    e = link(bpy.data.objects.new(name, None))
    e['explode'] = list(explode)
    e['label'] = label
    for c in children:
        mw = c.matrix_world.copy()
        c.parent = e
        c.matrix_world = mw
    objs.append(e)
    return e


# ---------------------------------------------------------------- proportions
W = 1.3     # main unit width and height (about 50 mm)
D = 0.36    # thickness
CW = 0.56   # camera module width
GAP = 0.02
TOTAL = CW + GAP + W
cx = -TOTAL / 2 + CW / 2            # camera module centre
mx = -TOTAL / 2 + CW + GAP + W / 2  # main unit centre
HW = W / 2
HD = D / 2

# ================================================================ main unit enclosure
shell = raw_box('Shell', W, D, W, (mx, 0, 0), bevel=0.085, seg=5)
K.apply_mods(shell)
cutters = [raw_box('Window', W - 0.14, D + 0.2, W - 0.14, (mx, 0, 0))]
for i in range(6):  # speaker slots on the top edge
    cutters.append(raw_box(f'Slot{i}', 0.07, 0.022, 0.2, (mx - 0.42 + i * 0.1, 0.03, HW), bevel=0.01, seg=2))
cutters.append(raw_box('BtnPocket', 0.27, 0.14, 0.12, (mx + 0.27, -0.03, HW), bevel=0.03, seg=2))
for col, yy in enumerate((0.04, 0.115)):  # H1 header holes on the right edge
    for row in range(10):
        cutters.append(raw_box(f'Hole{col}{row}', 0.2, 0.034, 0.034, (mx + HW, yy, 0.45 - row * 0.1)))
cutters.append(raw_box('UsbHole', 0.21, 0.075, 0.2, (mx, -0.02, -HW), bevel=0.035, seg=4))
for s in (-1, 1):
    cutters.append(raw_box(f'Pill{s}', 0.29, 0.09, 0.12, (mx + s * 0.4, -0.02, -HW), bevel=0.04, seg=3))
cut(shell, cutters)
K.assign(shell, M['shell'])
objs.append(shell)

legend = plane('PinLegend', 0.17, 1.12, (mx + HW + 0.0015, -0.085, 0.0), 'right', M['print_legend'])
dots = [cyl(f'BottomDot{i}', 0.011, 0.01, (mx + x, -0.1, -HW - 0.001), M['chip'], rot=(0, 0, 0), seg=12)
        for i, x in enumerate((-0.2, -0.14, 0.14, 0.2))]

# ================================================================ buttons
ai_base = box('FnButton', 0.25, 0.12, 0.07, (mx + 0.27, -0.03, HW - 0.005), M['orange'], bevel=0.03, seg=3)
ai_ridges = ridges('FnRidge', 4, 'x', (0.21, 0.014, 0.018), (mx + 0.27, -0.03, HW + 0.034), M['orange'], 0.026)
pills = []
for s, name in ((-1, 'Power'), (1, 'Boot')):
    pills.append(box(f'{name}Pill', 0.27, 0.075, 0.07, (mx + s * 0.4, -0.02, -HW + 0.005), M['shell_edge'], bevel=0.035, seg=3))
    pills += ridges(f'{name}Ridge', 7, 'y', (0.014, 0.06, 0.014), (mx + s * 0.4, -0.02, -HW - 0.032), M['shell_edge'], 0.032)

# ================================================================ display stack
glass = K.slab('Glass', W / 2 - 0.045, W / 2 - 0.045, 0.13, 0.02)
glass.location = (mx, -HD + 0.004, 0)
K.assign(glass, M['glass'])
objs.append(glass)

pts = K.rrect(0.49, 0.49, 0.09, 64)
me = bpy.data.meshes.new('Screen')
sy = -HD - 0.0065
me.from_pydata([(mx + x, sy, z) for x, z in pts] + [(mx, sy, 0)], [], [(i, (i + 1) % 64, 64) for i in range(64)])
uv = me.uv_layers.new(name='UVMap')
for poly in me.polygons:
    for li in poly.loop_indices:
        v = me.vertices[me.loops[li].vertex_index].co
        uv.data[li].uv = ((v.x - mx) / 0.98 + 0.5, v.z / 0.98 + 0.5)
screen = link(bpy.data.objects.new('Screen', me))
K.assign(screen, M['screen'])
objs.append(screen)

panel = K.slab('DisplayPanel', 0.56, 0.56, 0.08, 0.03)
panel.location = (mx, -0.145, 0)
K.assign(panel, M['panel'])
objs.append(panel)
fpc = box('DisplayFpc', 0.26, 0.006, 0.16, (mx + 0.1, -0.125, -0.5), M['kapton'])

# ================================================================ CoreBoard (front face toward the display)
CY = -0.09
core = K.slab('CoreBoard', 0.58, 0.58, 0.05, 0.025)
core.location = (mx, CY, 0)
K.assign(core, M['pcb'])
objs.append(core)
F = CY - 0.0125
core_print = plane('CorePrint', 0.42, 0.21, (mx + 0.2, F - 0.0008, 0.3), 'front', M['print_core'])
rings = []
for sx_ in (-1, 1):
    for sz_ in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.03, minor_radius=0.009, major_segments=24, minor_segments=8,
                                         location=(mx + sx_ * 0.5, F - 0.004, sz_ * 0.5), rotation=(math.pi / 2, 0, 0))
        t = bpy.context.active_object
        t.name = f'MountRing{sx_}{sz_}'
        K.assign(t, M['gold'])
        rings.append(t)
        objs.append(t)

# the ESP32-S31 sits on the diagonal, inside a silver keep-out square
chip_pad = box('ChipPad', 0.27, 0.004, 0.27, (mx - 0.14, F - 0.002, 0.2), M['metal'])
chip_pad.rotation_euler = (0, math.pi / 4, 0)
chip = box('Esp32S31', 0.24, 0.022, 0.24, (mx - 0.14, F - 0.013, 0.2), M['chip'], bevel=0.006, seg=1)
chip.rotation_euler = (0, math.pi / 4, 0)
psram = box('Psram', 0.2, 0.02, 0.12, (mx - 0.3, F - 0.01, -0.06), M['chip'], bevel=0.004, seg=1)
nor_flash = box('Flash', 0.16, 0.02, 0.12, (mx - 0.02, F - 0.01, -0.06), M['chip'], bevel=0.004, seg=1)
imu = box('Imu', 0.07, 0.014, 0.07, (mx + 0.16, F - 0.007, -0.06), M['chip'], bevel=0.003, seg=1)
mag1 = box('Mag1', 0.04, 0.01, 0.04, (mx - 0.45, F - 0.005, -0.17), M['chip'])
mag2 = box('Mag2', 0.04, 0.01, 0.04, (mx + 0.45, F - 0.005, 0.02), M['chip'])
inductor = box('Inductor', 0.1, 0.04, 0.1, (mx + 0.43, F - 0.02, 0.22), M['metal'], bevel=0.01, seg=2)
inductor_top = box('InductorTop', 0.075, 0.004, 0.075, (mx + 0.43, F - 0.041, 0.22), M['chip'])
antenna = box('Antenna', 0.12, 0.02, 0.035, (mx + 0.05, F - 0.01, 0.52), M['white'], bevel=0.004, seg=1)
codec = box('Es8311', 0.08, 0.014, 0.08, (mx - 0.2, F - 0.007, -0.24), M['chip'], bevel=0.003, seg=1)
amp = box('Ns4150b', 0.06, 0.012, 0.06, (mx + 0.05, F - 0.006, -0.24), M['chip'])
small = [box(f'Smd{i}', 0.07, 0.012, 0.05, (mx + x, F - 0.006, z), M['chip'])
         for i, (x, z) in enumerate(((-0.05, -0.36), (0.12, -0.36), (0.3, -0.3), (0.35, -0.05), (-0.42, 0.05), (0.25, 0.08)))]

B = CY + 0.0125
btb_m = box('BtbPlug', 0.38, 0.025, 0.08, (mx, B + 0.012, 0.22), M['chip'], bevel=0.005, seg=1)
btb_m_pins = box('BtbPlugPins', 0.34, 0.004, 0.05, (mx, B + 0.026, 0.22), M['gold'])
motor = cyl('VibrationMotor', 0.035, 0.15, (mx, B + 0.035, -0.33), M['metal'], rot=(0, math.pi / 2, 0), seg=24)
usb = box('UsbC', 0.18, 0.065, 0.12, (mx, -0.02, -0.55), M['metal'], bevel=0.03, seg=4)
usb_tongue = box('UsbTongue', 0.12, 0.016, 0.1, (mx, -0.02, -0.565), M['orange'], bevel=0.006, seg=1)
switches = [box(f'TactSwitch{s}', 0.08, 0.04, 0.07, (mx + s * 0.4, -0.03, -0.56), M['switch'], bevel=0.008, seg=1) for s in (-1, 1)]
mic = box('Mic', 0.06, 0.03, 0.045, (mx + 0.14, B + 0.015, -0.5), M['metal'], bevel=0.006, seg=1)

# ================================================================ BaseBoard (front face toward the CoreBoard)
BY = 0.075
base = K.slab('BaseBoard', 0.58, 0.58, 0.05, 0.025)
base.location = (mx, BY, 0)
K.assign(base, M['pcb'])
objs.append(base)
BF = BY - 0.0125
spk_box = box('SpeakerHolder', 0.4, 0.05, 0.15, (mx, BF - 0.025, 0.43), M['speaker'], bevel=0.012, seg=2)
spk = cyl('Speaker', 0.06, 0.01, (mx, BF - 0.052, 0.43), M['chip'])
spk.scale = (2.3, 1, 1)
btb_f = box('BtbSocket', 0.4, 0.03, 0.1, (mx, BF - 0.015, 0.22), M['chip'], bevel=0.005, seg=1)
btb_f_pins = box('BtbSocketPins', 0.36, 0.004, 0.06, (mx, BF - 0.031, 0.22), M['gold'])
battery = box('Battery', 0.52, 0.055, 0.26, (mx, BF - 0.0275, -0.11), M['kapton'], bevel=0.02, seg=3)
battery_label = box('BatteryLabel', 0.34, 0.002, 0.16, (mx + 0.03, BF - 0.0565, -0.11), M['label'])
headers = []
for s in (-1, 1):
    headers.append(box(f'Header{s}', 0.085, 0.09, 0.86, (mx + s * 0.53, BF - 0.045, 0.0), M['speaker'], bevel=0.008, seg=1))
    for i in range(10):
        headers.append(cyl(f'HeaderPin{s}{i}', 0.009, 0.03, (mx + s * 0.43, BF - 0.012, 0.45 - i * 0.1), M['metal'], seg=10))
jst = [box(f'Jst{s}', 0.1, 0.05, 0.07, (mx + s * 0.35, BF - 0.025, -0.47), M['white'], bevel=0.008, seg=1) for s in (-1, 1)]
w1 = wire('WireRed', [(mx - 0.26, BF - 0.03, -0.05), (mx - 0.34, BF - 0.05, -0.2), (mx - 0.35, BF - 0.04, -0.43)], M['wire_red'])
w2 = wire('WireBlack', [(mx - 0.26, BF - 0.03, -0.09), (mx - 0.31, BF - 0.05, -0.25), (mx - 0.33, BF - 0.04, -0.43)], M['wire_black'])
w3 = wire('WireSpkRed', [(mx + 0.2, BF - 0.03, 0.4), (mx + 0.36, BF - 0.06, 0.1), (mx + 0.36, BF - 0.04, -0.43)], M['wire_red'])
w4 = wire('WireSpkBlack', [(mx + 0.17, BF - 0.03, 0.38), (mx + 0.39, BF - 0.06, 0.05), (mx + 0.38, BF - 0.04, -0.43)], M['wire_black'])

# ================================================================ back plate
back = K.slab('BackPlate', W / 2 - 0.05, W / 2 - 0.05, 0.05, 0.014)
back.location = (mx, HD - 0.006, 0)
K.assign(back, M['print_logo'])
objs.append(back)
logo = plane('BackPrint', 1.0, 1.0, (mx, HD + 0.0045, 0.02), 'back', M['print_logo'])
screws = []
for sx_ in (-1, 1):
    for sz_ in (-1, 1):
        screws.append(cyl(f'Screw{sx_}{sz_}', 0.042, 0.016, (mx + sx_ * 0.52, HD + 0.006, sz_ * 0.52), M['chip'], seg=24, bevel=0.006))
        screws.append(box(f'ScrewA{sx_}{sz_}', 0.05, 0.006, 0.011, (mx + sx_ * 0.52, HD + 0.014, sz_ * 0.52), M['metal']))
        screws.append(box(f'ScrewB{sx_}{sz_}', 0.011, 0.006, 0.05, (mx + sx_ * 0.52, HD + 0.014, sz_ * 0.52), M['metal']))
pads = [box(f'Pad{i}', 0.065, 0.004, 0.085, (mx + 0.27 - i * 0.09, HD + 0.003, -0.3), M['gold'], bevel=0.008, seg=1) for i in range(7)]

# ================================================================ camera module (left slot)
CL = cx - CW / 2  # outer (hinge) edge
cam_base = box('CamBase', CW, D / 2, W, (cx, D / 4, 0), M['shell'], bevel=0.05, seg=4)
hinge_barrel = cyl('HingeBarrel', 0.045, W - 0.12, (CL + 0.01, 0.0, 0), M['shell_edge'], rot=(0, 0, 0), seg=24)
hinge_pins = [cyl(f'HingePin{s}', 0.024, 0.02, (CL + 0.01, 0.0, s * (W / 2 - 0.05)), M['metal'], rot=(0, 0, 0), seg=20) for s in (-1, 1)]
flash = []
for i, z in enumerate((0.33, -0.27)):
    flash.append(box(f'FlashRim{i}', 0.1, 0.012, 0.1, (cx + 0.05, D / 2 + 0.004, z), M['metal'], bevel=0.012, seg=2))
    flash.append(box(f'FlashLed{i}', 0.06, 0.006, 0.06, (cx + 0.05, D / 2 + 0.011, z), M['led']))
red_led = cyl('CamStatusLed', 0.012, 0.01, (cx + 0.2, D / 2 + 0.004, -0.5), M['red_led'], seg=12)
vents = [box(f'Vent{i}', 0.3, 0.006, 0.03, (cx + 0.02, -0.002, z), M['chip']) for i, z in enumerate((0.28, 0.22, 0.16, -0.16, -0.22, -0.28))]
base_magnets = [cyl(f'BaseMagnet{s}', 0.04, 0.008, (cx + 0.05, -0.002, s * 0.5), M['metal'], seg=20) for s in (-1, 1)]
cam_pins = [cyl(f'CamPin{col}{row}', 0.008, 0.09, (cx + CW / 2 + 0.03, yy, 0.45 - row * 0.1), M['gold'], rot=(0, math.pi / 2, 0), seg=8)
            for col, yy in enumerate((0.04, 0.115)) for row in range(10)]

# the flip section: lens on its outer face; it swings round the hinge to face the world
flip = box('CamFlip', CW, D / 2 - 0.01, W, (cx, -D / 4 - 0.005, 0), M['shell'], bevel=0.05, seg=4)
LZ = 0.16
ring = gear_ring('FocusRing', 0.19, 0.095, 40, 0.09, (cx + 0.01, -HD - 0.045, LZ), M['orange'])
ring_face = cyl('FocusRingFace', 0.17, 0.01, (cx + 0.01, -HD - 0.088, LZ), M['orange'], seg=48)
hood = cyl('LensHood', 0.095, 0.13, (cx + 0.01, -HD - 0.055, LZ), M['chip'], seg=40)
lens_glass = cyl('LensGlass', 0.05, 0.02, (cx + 0.01, -HD - 0.115, LZ), M['lens'], seg=32, bevel=0.008)
label = plane('CamLabel', 0.44, 0.34, (cx + 0.01, -HD - 0.0158, -0.3), 'front', M['print_label'])
sensor = box('SensorShield', 0.22, 0.012, 0.22, (cx + 0.02, -0.006, LZ), M['metal'], bevel=0.01, seg=1)
flip_magnets = [cyl(f'FlipMagnet{s}', 0.04, 0.008, (cx + 0.05, -0.006, s * 0.5), M['metal'], seg=20) for s in (-1, 1)]
flip_parts = [flip, ring, ring_face, hood, lens_glass, label, sensor] + flip_magnets

hinge = link(bpy.data.objects.new('CamHinge', None))
hinge.location = (CL + 0.01, 0.0, 0)
bpy.context.view_layer.update()
for c in flip_parts:
    mw = c.matrix_world.copy()
    c.parent = hinge
    c.matrix_world = mw
objs.append(hinge)

# ================================================================ parts the site pulls apart
bpy.context.view_layer.update()
group('Part_Screen', [glass, screen, panel, fpc], (0.0, 0.0, 1.15), 'screen')
group('Part_Shell', [shell, legend] + dots + pills, (0.0, 0.0, 0.0), 'shell')
group('Part_Shutter', [ai_base] + ai_ridges, (0.0, 0.6, 0.0), 'shutter')
group('Part_Board', [core, core_print, chip_pad, mag1, mag2, inductor, inductor_top, antenna, amp, btb_m, btb_m_pins, motor, usb, usb_tongue] + rings + small + switches,
      (0.0, 0.0, 0.62), 'board')
group('Part_Chip', [chip], (-0.2, 1.0, 0.7), 'chip')
group('Part_Memory', [psram, nor_flash, imu], (0.45, 0.95, 0.62), 'memory')
group('Part_Audio', [codec, mic, spk_box, spk], (0.35, -0.2, 0.3), 'audio')
group('Part_Battery', [battery, battery_label], (0.0, -0.55, -0.25), 'battery')
group('Part_BaseBoard', [base, btb_f, btb_f_pins, w1, w2, w3, w4] + headers + jst, (0.0, 0.0, -0.55), 'baseboard')
group('Part_Back', [back, logo] + screws + pads, (0.0, 0.0, -1.05), 'back')
group('Part_CamTile', [cam_base, hinge_barrel, red_led] + hinge_pins + flash + vents + base_magnets + cam_pins, (-0.45, 0.0, 0.0), 'camtile')
group('Part_Camera', [hinge], (-0.55, 0.4, 0.5), 'camera')

for o in objs:
    if o.parent is None and not o.name.startswith('Part_'):
        print('UNGROUPED', o.name)

os.makedirs(OUT, exist_ok=True)
K.export_glb(os.path.join(OUT, 'peppa-prototype.glb'), objs)
print('EXPORTED', os.path.join(OUT, 'peppa-prototype.glb'))

if PREVIEW:
    if '--flip' in args:
        hinge.rotation_euler = (0, 0, math.pi)
    if '--exploded' in args:
        for o in objs:
            if o.type == 'EMPTY' and 'explode' in o:
                x, y, z = o['explode']
                o.location = (x, -z, y)
    bpy.context.view_layer.update()
    K.preview(PREVIEW, [
        ('front', (0.5, -6.4, 0.9), (0, 0, 0)),
        ('three-q', (3.8, -4.6, 2.4), (0, 0, 0)),
        ('back', (-3.4, 5.0, 1.6), (0, 0, 0)),
        ('bottom', (0.4, -3.2, -4.2), (0, 0, 0)),
    ], bg='#F7F0E1')
