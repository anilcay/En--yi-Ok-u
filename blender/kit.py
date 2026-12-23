"""Küçük modelleme takımı: parçaları birleştirip adlı nesneler üretir."""
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

MATS = {}


def srgb(h):
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def mat(color, glow=False):
    """Renk başına tek malzeme. Oyun, rengi köşelere yazıp hepsini tek malzemeyle çizer."""
    key = ('glow_' if glow else 'c_') + color.lstrip('#')
    if key not in MATS:
        m = bpy.data.materials.new(key)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = srgb(color)
        b.inputs['Roughness'].default_value = 1
        if glow:
            b.inputs['Emission Color'].default_value = srgb(color)
            b.inputs['Emission Strength'].default_value = 1
        m.diffuse_color = srgb(color)
        MATS[key] = m
    return MATS[key]


class Part:
    """Birçok ilkel şekilden oluşan tek nesne. Koordinatlar model uzayında, `at` nesnenin mili."""

    def __init__(self, name, at=(0, 0, 0), parent=None):
        self.name, self.at, self.parent = name, Vector(at), parent
        self.bm = bmesh.new()
        self.mats = []
        self.smooth = {}

    def _slot(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def _finish(self, verts, color, smooth, glow):
        s = self._slot(mat(color, glow))
        faces = {f for v in verts for f in v.link_faces}
        for f in faces:
            f.material_index = s
            f.smooth = smooth
        return verts

    def ball(self, loc, size, color, seg=14, rings=10, rot=None, smooth=True, glow=False, edit=None):
        if isinstance(size, (int, float)):
            size = (size,) * 3
        vs = bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=rings, radius=1)['verts']
        if edit:
            for v in vs:
                v.co = Vector(edit(v.co.copy()))
        m = Matrix.Translation(loc) @ (rot.to_matrix().to_4x4() if rot else Matrix()) @ Matrix.Diagonal((*size, 1))
        bmesh.ops.transform(self.bm, matrix=m, verts=vs)
        return self._finish(vs, color, smooth, glow)

    def rod(self, a, b, r0, r1, color, seg=10, caps=True, smooth=True, glow=False, flat=1.0):
        a, b = Vector(a), Vector(b)
        d = b - a
        vs = bmesh.ops.create_cone(self.bm, cap_ends=caps, segments=seg, radius1=max(r0, 1e-4), radius2=max(r1, 1e-4), depth=d.length)['verts']
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        m = Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((1, flat, 1, 1))
        bmesh.ops.transform(self.bm, matrix=m, verts=vs)
        return self._finish(vs, color, smooth, glow)

    def capsule(self, a, b, r0, r1, color, seg=10):
        self.rod(a, b, r0, r1, color, seg, caps=False)
        self.ball(a, r0, color, seg, 6)
        self.ball(b, r1, color, seg, 6)

    def box(self, loc, size, color, rot=(0, 0, 0), bevel=0.0, glow=False, taper=1.0):
        vs = bmesh.ops.create_cube(self.bm, size=1)['verts']
        for v in vs:
            if v.co.z > 0:
                v.co.x *= taper
                v.co.y *= taper
        from mathutils import Euler
        m = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1))
        bmesh.ops.transform(self.bm, matrix=m, verts=vs)
        if bevel:
            es = list({e for v in vs for e in v.link_edges})
            r = bmesh.ops.bevel(self.bm, geom=es, offset=bevel, segments=1, affect='EDGES')
            vs = list({v for f in r['faces'] for v in f.verts} | {v for v in vs if v.is_valid})
        return self._finish(vs, color, False, glow)

    def lathe(self, profile, color, loc=(0, 0, 0), seg=16, smooth=True, glow=False, axis='z'):
        """profile: [(yarıçap, yükseklik)] aşağıdan yukarı"""
        rings = []
        for r, z in profile:
            row = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                p = Vector((math.cos(a) * r, math.sin(a) * r, z))
                if axis == 'y':
                    p = Vector((p.x, -p.z, p.y))
                row.append(self.bm.verts.new(p + Vector(loc)))
            rings.append(row)
        fs = []
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                fs.append(self.bm.faces.new((a[i], a[j], b[j], b[i])))
        fs.append(self.bm.faces.new(list(reversed(rings[0]))))
        fs.append(self.bm.faces.new(rings[-1]))
        return self._finish([v for r in rings for v in r], color, smooth, glow)

    def lock(self, pts, r, color, wide=1.0, seg=7, steps=6, tip=0.02):
        """Anime saç tutamı: kavisli, ucu sivri tüp. pts: 3 nokta (Bezier)."""
        a, b, c = map(Vector, pts)
        rows = []
        prev = None
        for i in range(steps + 1):
            t = i / steps
            p = a.lerp(b, t).lerp(b.lerp(c, t), t)
            d = ((b - a).lerp(c - b, t)).normalized()
            side = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((0, 1, 0))).normalized()
            if prev and prev.dot(side) < 0:
                side = -side
            prev = side
            up = side.cross(d).normalized()
            k = r * (math.sin(math.pi * (0.32 + 0.68 * t)) ** 0.8 if t < 1 else 0)
            k = max(k, r * tip)
            rows.append([self.bm.verts.new(p + side * math.cos(2 * math.pi * j / seg) * k * wide + up * math.sin(2 * math.pi * j / seg) * k) for j in range(seg)])
        for x, y in zip(rows, rows[1:]):
            for j in range(seg):
                n = (j + 1) % seg
                self.bm.faces.new((x[j], x[n], y[n], y[j]))
        self.bm.faces.new(list(reversed(rows[0])))
        self.bm.faces.new(rows[-1])
        return self._finish([v for r_ in rows for v in r_], color, True, False)

    def poly(self, pts, color, thick=0.02, glow=False):
        """Düz çokgen levha. pts: (x, z), kalınlık y yönünde."""
        f = [self.bm.verts.new((x, -thick / 2, z)) for x, z in pts]
        k = [self.bm.verts.new((x, thick / 2, z)) for x, z in pts]
        self.bm.faces.new(f)
        self.bm.faces.new(list(reversed(k)))
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            self.bm.faces.new((f[i], k[i], k[j], f[j]))
        return self._finish(f + k, color, False, glow)

    def move(self, verts, m):
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)

    def done(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.translate(self.bm, vec=-self.at, verts=self.bm.verts)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        o.location = self.at
        if self.parent:
            o.parent = self.parent
            o.location = self.at - _world(self.parent)
        return o


def _world(o):
    v = Vector(o.location)
    while o.parent:
        o = o.parent
        v += Vector(o.location)
    return v


def empty(name):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    return o
