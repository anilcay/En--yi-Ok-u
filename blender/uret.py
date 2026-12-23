"""Bütün modelleri üretir. Kullanım: npm run modeller
blender -b --factory-startup --python blender/uret.py -- <çıktı klasörü> [önizleme klasörü]"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import esyalar  # noqa: E402
import okcular  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(args[0])
PREVIEW = os.path.abspath(args[1]) if len(args) > 1 else None
WHICH = args[2] if len(args) > 2 else 'okcu hedef cevre'
bpy.ops.wm.read_factory_settings(use_empty=True)
okcular.build()
esyalar.build()
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'yuzler.png')
img = okcular.faces_png(png)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, 'modeller.glb'), export_format='GLB', export_yup=True, export_apply=True,
    export_animations=False, export_skins=False, export_morph=False, export_image_format='NONE', export_materials='EXPORT')
tris = sum(len(o.data.loop_triangles) if not o.data.calc_loop_triangles() else 0 for o in bpy.data.objects if o.type == 'MESH')
print('NESNE', len(bpy.data.objects), 'ÜÇGEN', tris)

if PREVIEW:
    from mathutils import Vector
    os.makedirs(PREVIEW, exist_ok=True)
    s = bpy.context.scene
    for i in range(4):
        m = bpy.data.materials[f'face{i}']
        m.use_nodes = True
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image, t.interpolation = img, 'Closest'
        mp, uv = nt.nodes.new('ShaderNodeMapping'), nt.nodes.new('ShaderNodeTexCoord')
        mp.inputs['Scale'].default_value = (.25, .25, 1)
        mp.inputs['Location'].default_value = ((0, .5, .25, .75)[i] if 'ifade' in WHICH else 0, .75 - i * .25, 0)
        nt.links.new(uv.outputs['UV'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    s.render.engine = 'BLENDER_EEVEE'
    s.eevee.taa_render_samples = 8
    s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .8
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 2.6
    sun.rotation_euler = (.8, .2, -.5)
    s.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    s.collection.objects.link(cam)
    s.camera = cam
    roots = [o for o in bpy.data.objects if not o.parent and o.type in ('MESH', 'EMPTY')]

    def bounds(o):
        pts = []
        for c in [o, *o.children_recursive]:
            if c.type == 'MESH':
                pts += [c.matrix_world @ Vector(k) for k in c.bound_box]
        return [min(p[k] for p in pts) for k in range(3)], [max(p[k] for p in pts) for k in range(3)]

    def sheet(name, objs, cols, yaw=0.0, cell=2.0, pitch=.12):
        for o in roots:
            o.hide_render = o not in objs
            for c in o.children_recursive:
                c.hide_render = o not in objs
        rows = math.ceil(len(objs) / cols)
        for k, o in enumerate(objs):
            o.rotation_euler = (0, 0, yaw)
            bpy.context.view_layer.update()
            lo, hi = bounds(o)
            f = cell * .86 / max(hi[0] - lo[0], hi[2] - lo[2], .01)
            o.scale = (f, f, f)
            o.location = ((k % cols - (cols - 1) / 2) * cell - (lo[0] + hi[0]) / 2 * f, 0, ((rows - 1) / 2 - k // cols) * cell - (lo[2] + hi[2]) / 2 * f)
        cam.location = (0, -40 * math.cos(pitch), 40 * math.sin(pitch))
        cam.rotation_euler = (math.pi / 2 - pitch, 0, 0)
        cam.data.ortho_scale = max(cols, rows) * cell
        px = 1400 // max(cols, rows)
        s.render.resolution_x, s.render.resolution_y = cols * px, rows * px
        s.render.filepath = os.path.join(PREVIEW, name)
        bpy.ops.render.render(write_still=True)
        for o in objs:
            o.location, o.rotation_euler, o.scale = (0, 0, 0), (0, 0, 0), (1, 1, 1)

    ch = [bpy.data.objects[f'c{i}'] for i in range(4)]
    if 'okcu' in WHICH:
        sheet('okcu_on.png', ch, 4, .35)
        sheet('okcu_arka.png', ch, 4, math.pi + .4)
    if 'ifade' in WHICH:
        sheet('ifade.png', ch, 4, .1)
    small = 'target gong shield balloon0 balloon1 gold lantern daruma dango kite kitetail snowman arrow bow0 bow1 bow2 bow3 owl bunny bird'.split()
    if 'hedef' in WHICH:
        sheet('hedefler.png', [bpy.data.objects[n] for n in small], 5, .45)
    rest = [o for o in roots if o.name not in small and not o.name.startswith('c') or o.name == 'cloud']
    if 'cevre' in WHICH:
        sheet('cevre.png', rest, 7, .45)
