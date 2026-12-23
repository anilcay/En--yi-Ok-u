"""Dört okçu. Gövde parçaları ayrı nesnedir, hareketi oyun verir (iskelet yok)."""
import math
from mathutils import Matrix, Vector
from kit import Part, empty

SKIN, SKIN_D = '#ffe0c7', '#f7bfa3'
HZ = 1.10  # baş merkezi


def hair_cap(h, color, front=0.10, r=0.405, low=-0.22):
    """Başı saran saç kabuğu; yüzün önü başın içine gömülür."""
    def edit(v):
        if v.y < -0.25 and v.z < front + 0.25:
            return v * 0.72
        if v.z < low - 0.35:
            return v * 0.8
        return v
    h.ball((0, 0.035, HZ + 0.03), (r, r * 0.98, r * 0.97), color, 20, 14, edit=edit)


def bangs(h, color, n=5, spread=0.62, length=0.27, z=0.27, r=0.105, lean=0.0):
    for i in range(n):
        k = (i / (n - 1)) * 2 - 1
        a = k * spread * 1.35
        x, y = math.sin(a) * 0.36, -math.cos(a) * 0.36
        dl = length * (0.78 + 0.32 * abs(k))
        h.lock([(x * 0.55, y * 0.55, HZ + z + 0.09), (x * 1.08, y * 1.16, HZ + z), (x * 1.03 + lean, y * 1.07, HZ + z - dl)], r, color, 1.25)


def sides(h, color, length=0.42, r=0.085):
    for s in (-1, 1):
        h.lock([(s * 0.33, -0.12, HZ + 0.18), (s * 0.43, -0.17, HZ - 0.02), (s * 0.34, -0.19, HZ + 0.12 - length)], r, color, 1.1)


def make(i, cfg):
    root = empty(f'c{i}')
    C = cfg
    b = Part(f'c{i}_body', (0, 0, 0.36), root)
    # etek / tunik
    b.lathe([(0.255, 0.30), (0.262, 0.335), (0.215, 0.44), (0.165, 0.55), (0.17, 0.66), (0.135, 0.74), (0.07, 0.775)], C['top'], seg=16)
    b.lathe([(0.262, 0.295), (0.270, 0.30), (0.266, 0.335), (0.255, 0.338)], C['trim'], seg=16)
    b.lathe([(0.172, 0.50), (0.182, 0.51), (0.180, 0.59), (0.170, 0.60)], C['belt'], seg=16)
    b.rod((0, 0, 0.74), (0, 0, 0.84), 0.075, 0.075, SKIN)
    # yaka
    for s in (-1, 1):
        b.box((s * 0.050, -0.128, 0.675), (0.05, 0.05, 0.20), C['trim'], rot=(0.20, s * 0.42, 0))
    # sırtta fiyonk
    for s in (-1, 1):
        b.ball((s * 0.09, 0.19, 0.56), (0.085, 0.04, 0.06), C['belt'], 10, 6)
        b.box((s * 0.045, 0.20, 0.45), (0.06, 0.02, 0.15), C['belt'], rot=(0, s * -0.25, 0))
    b.ball((0, 0.205, 0.56), 0.036, C['trim'], 8, 6)
    # sadak
    q0, q1 = Vector((0.13, 0.20, 0.50)), Vector((-0.10, 0.23, 0.84))
    b.rod(q0, q1, 0.062, 0.075, '#8a5a3c', 10)
    b.rod(q0.lerp(q1, .86), q0.lerp(q1, 1.01), 0.082, 0.084, '#f6d58a', 10)
    d = (q1 - q0).normalized()
    for k, (ox, oy) in enumerate(((0.02, 0.02), (-0.03, 0.0), (0.02, -0.03))):
        p = q1 + Vector((ox, oy, 0))
        b.rod(p, p + d * 0.11, 0.009, 0.009, '#c98f56', 5)
        b.box(p + d * 0.12, (0.05, 0.012, 0.085), ('#ff8fb1', '#fff4e0', '#7ed0c9')[k], rot=(0, -0.6, 0))
    if C.get('fur'):
        b.lathe([(0.10, 0.70), (0.185, 0.725), (0.185, 0.77), (0.10, 0.80)], '#ffffff', seg=12)
        b.lathe([(0.262, 0.285), (0.285, 0.30), (0.283, 0.335), (0.255, 0.35)], '#ffffff', seg=16)
    if C.get('scarf'):
        b.lathe([(0.10, 0.715), (0.165, 0.73), (0.165, 0.79), (0.10, 0.81)], C['scarf'], seg=12)
        b.lock([(0.03, 0.13, 0.76), (0.18, 0.34, 0.74), (0.26, 0.50, 0.58)], 0.075, C['scarf'], 1.6)
        b.lock([(-0.02, 0.13, 0.75), (0.02, 0.33, 0.66), (0.10, 0.44, 0.45)], 0.065, C['scarf'], 1.6)
    if C.get('dots'):
        for a, z in ((-2.2, .37), (-1.75, .42), (-1.3, .37), (-0.8, .42), (-0.3, .37), (-2.8, .42), (.3, .42), (3.3, .37)):
            rr = 0.262 - (z - .335) * 0.42
            b.ball((math.cos(a) * rr, math.sin(a) * rr, z), 0.022, C['dots'], 6, 4)
    body = b.done()

    h = Part(f'c{i}_head', (0, 0, 0.80), body)
    h.ball((0, 0, HZ), (0.36, 0.34, 0.335), SKIN, 20, 14, edit=lambda v: Vector((v.x * (1 - 0.13 * max(0, -v.z)), v.y, v.z)))
    for s in (-1, 1):
        h.ball((s * 0.35, 0.02, HZ - 0.04), (0.045, 0.06, 0.075), SKIN, 8, 6)
    C['hair_fn'](h, C)
    head = h.done()
    face(i, head)
    for t in C.get('tails', []):
        p = Part(f'c{i}_tail{t["n"]}', t['at'], head)
        t['fn'](p, C)
        p.done()

    for s, n in ((-1, 'R'), (1, 'L')):  # karakterin kendi sağı -x
        a = Part(f'c{i}_arm{n}', (s * 0.165, 0, 0.70), body)
        a.capsule((s * 0.165, 0, 0.70), (s * 0.175, 0, 0.555), 0.058, 0.05, C['sleeve'])
        arm = a.done()
        f = Part(f'c{i}_fore{n}', (s * 0.175, 0, 0.555), arm)
        f.rod((s * 0.175, 0, 0.56), (s * 0.175, 0, 0.455), 0.052, C.get('cuff_r', 0.085), C['sleeve'], 10)
        f.rod((s * 0.175, 0, 0.462), (s * 0.175, 0, 0.445), C.get('cuff_r', 0.085) + 0.006, C.get('cuff_r', 0.085) + 0.006, '#ffffff' if C.get('fur') else C['trim'], 10)
        f.ball((s * 0.175, 0, 0.405), (0.052, 0.052, 0.056), C.get('glove', SKIN), 10, 8)
        f.done()
        g = Part(f'c{i}_leg{n}', (s * 0.095, 0, 0.36), root)
        g.capsule((s * 0.095, 0, 0.36), (s * 0.095, 0, 0.14), 0.072, 0.058, C['leg'])
        g.lathe([(0.075, 0.0), (0.082, 0.03), (0.074, 0.13), (0.078, 0.17)], C['boot'], (s * 0.095, 0, 0), 10)
        g.ball((s * 0.095, -0.055, 0.045), (0.072, 0.095, 0.05), C['boot'], 10, 6)
        g.done()


def face(i, head):
    """Yüz dokusunun oturduğu kavisli yama (UV'li)."""
    import bpy
    import bmesh
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    nx, nz = 10, 8
    grid = []
    for j in range(nz + 1):
        row = []
        for k in range(nx + 1):
            u, v = k / nx, j / nz
            a, e = (u - 0.5) * 2.1, (v - 0.56) * 1.55
            x, y, z = math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)
            x *= 1 - 0.13 * max(0, -z)
            row.append((bm.verts.new((x * 0.368, y * 0.348, z * 0.343 + HZ - 0.80)), (u, v)))
        grid.append(row)
    for j in range(nz):
        for k in range(nx):
            q = [grid[j][k], grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k]]
            f = bm.faces.new([p[0] for p in q])
            f.smooth = True
            for lp, p in zip(f.loops, q):
                lp[uv].uv = p[1]
    me = bpy.data.meshes.new(f'c{i}_face')
    bm.to_mesh(me)
    bm.free()
    m = bpy.data.materials.new(f'face{i}')
    me.materials.append(m)
    o = bpy.data.objects.new(f'c{i}_face', me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = head


def nape(h, color, n=7, length=0.30, r=0.115):
    """Enseye dökülen tutamlar (oyunda okçu arkadan görünür)."""
    for i in range(n):
        a = math.pi * (0.10 + 0.80 * i / (n - 1))
        x, y = math.cos(a) * 0.37, math.sin(a) * 0.37 + 0.03
        k = length * (1.12 if i % 2 else 0.9)
        h.lock([(x * 0.8, y * 0.8, HZ + 0.10), (x * 1.16, y * 1.14, HZ - 0.06), (x * 0.92, y * 0.94, HZ - 0.02 - k)], r, color, 1.2)


# --- saçlar
def kiraz(h, C):
    hair_cap(h, C['hair'])
    nape(h, C['hair'])
    bangs(h, C['hair'], 5)
    sides(h, C['hair'], 0.46)
    for s in (-1, 1):  # topuzlar ve çiçek
        h.ball((s * 0.27, 0.06, HZ + 0.37), 0.145, C['hair'], 14, 10)
        h.rod((s * 0.225, 0.05, HZ + 0.27), (s * 0.245, 0.055, HZ + 0.31), 0.115, 0.115, '#ff5d86', 12)
    for k in range(5):
        a = k * math.tau / 5
        h.ball((-0.30 + math.cos(a) * 0.05, -0.20, HZ + 0.24 + math.sin(a) * 0.05), (0.036, 0.022, 0.036), '#ffffff', 8, 6)
    h.ball((-0.30, -0.222, HZ + 0.24), 0.024, '#ffd34d', 8, 6)


def ruzgar(h, C):
    hair_cap(h, C['hair'])
    bangs(h, C['hair'], 5, length=0.24, lean=0.06)
    sides(h, C['hair'], 0.33, 0.075)
    for k, (x, y, z, dx, dy, dz) in enumerate((
            (0, .02, .33, .06, .10, .27), (-.17, .02, .29, -.16, .08, .20), (.17, .02, .29, .22, .08, .18),
            (0, .22, .24, .04, .28, .14), (-.22, .16, .16, -.26, .16, .06), (.22, .16, .16, .28, .16, .04),
            (-.14, .27, .02, -.14, .24, -.10), (.14, .27, .02, .16, .24, -.10), (0, .30, -.05, .02, .20, -.20))):
        h.lock([(x, y, HZ + z - .06), (x + dx * .45, y + dy * .5, HZ + z + dz * .7), (x + dx, y + dy, HZ + z + dz)], 0.13, C['hair'], 1.15)
    h.lathe([(0.38, 0.0), (0.448, 0.012), (0.440, 0.075), (0.38, 0.09)], '#ffb13d', (0, -0.012, HZ + 0.15), 22)


def kar(h, C):
    hair_cap(h, C['hair'])
    bangs(h, C['hair'], 6, length=0.25, r=0.095)
    sides(h, C['hair'], 0.60, 0.085)
    for s in (-1, 1):  # kürklü kulaklık
        h.ball((s * 0.40, 0.02, HZ), (0.075, 0.12, 0.12), '#ffffff', 12, 8)
        h.ball((s * 0.455, 0.02, HZ), (0.03, 0.075, 0.075), '#8fd3ff', 10, 6)
    for k in range(9):
        a0, a1 = math.pi * k / 9, math.pi * (k + 1) / 9
        h.rod((math.cos(a0) * 0.42, 0.02, HZ + math.sin(a0) * 0.44), (math.cos(a1) * 0.42, 0.02, HZ + math.sin(a1) * 0.44), 0.024, 0.024, '#8fd3ff', 7)


def kivilcim(h, C):
    hair_cap(h, C['hair'])
    nape(h, C['hair'], 6, 0.22)
    bangs(h, C['hair'], 5, length=0.28, lean=-0.05)
    bangs(h, '#ff8a3d', 2, spread=0.13, length=0.20, z=0.285, r=0.05)
    sides(h, C['hair'], 0.44)
    h.rod((0, 0.24, HZ + 0.27), (0, 0.30, HZ + 0.32), 0.10, 0.09, '#ffd34d', 12)
    # yana takılı tilki maskesi
    def fox(v):
        return v
    vs = []
    vs += h.ball((0, 0, 0), (0.135, 0.05, 0.13), '#fffaf0', 12, 8)
    for s in (-1, 1):
        vs += h.rod((s * 0.085, 0, 0.08), (s * 0.115, 0, 0.21), 0.055, 0.004, '#fffaf0', 6, flat=0.5)
        vs += h.rod((s * 0.087, -0.014, 0.09), (s * 0.11, -0.012, 0.17), 0.03, 0.004, '#ff5a4d', 6, flat=0.5)
        vs += h.box((s * 0.052, -0.05, 0.01), (0.05, 0.012, 0.014), '#3b2a4a', rot=(0, s * 0.35, 0))
        vs += h.box((s * 0.085, -0.042, -0.035), (0.035, 0.012, 0.02), '#ff5a4d')
    vs += h.ball((0, -0.055, -0.045), (0.022, 0.018, 0.016), '#3b2a4a', 6, 5)
    h.move(list(dict.fromkeys(vs)), Matrix.Translation((0.32, -0.13, HZ + 0.25)) @ Matrix.Rotation(1.05, 4, 'Z') @ Matrix.Rotation(-0.35, 4, 'X'))


def tail_ribbon(p, C):
    s = 1 if p.at.x > 0 else -1
    a = p.at
    p.lock([a, a + Vector((s * 0.05, 0.03, -0.10)), a + Vector((s * 0.02, 0.05, -0.22))], 0.035, '#ff5d86', 1.8)


def tail_kar(p, C):
    a = p.at
    for x in (-0.20, -0.07, 0.07, 0.20):
        p.lock([a + Vector((x, 0, 0)), a + Vector((x * 1.35, 0.13, -0.28)), a + Vector((x * 1.2, 0.05, -0.64))], 0.135, C['hair'], 1.15, steps=8)
    p.lock([a, a + Vector((0, 0.15, -0.3)), a + Vector((0, 0.07, -0.72))], 0.12, C['hair_d'], 1.2, steps=8)


def tail_kiv(p, C):
    a = p.at
    for x, z, r in ((0, 0, 0.13), (-0.08, -0.02, 0.10), (0.08, -0.02, 0.10)):
        p.lock([a + Vector((x * .3, 0, 0)), a + Vector((x * 1.6, 0.26, 0.10 + z)), a + Vector((x * 1.8, 0.27, -0.46 + z))], r, C['hair'], 1.1, steps=8)
    p.lock([a + Vector((0, 0.22, -0.12)), a + Vector((0, 0.28, -0.28)), a + Vector((0, 0.28, -0.56))], 0.075, '#ff8a3d', 1.2)


CHARS = [
    dict(top='#fff1f4', trim='#ff7a9c', belt='#e8476f', sleeve='#ffb9cc', leg='#ffffff', boot='#c94468', hair='#ff9dbb', hair_d='#e8789c',
         hair_fn=kiraz, dots='#ffb0c6', tails=[dict(n='L', at=(0.33, 0.10, HZ + 0.27), fn=tail_ribbon), dict(n='R', at=(-0.33, 0.10, HZ + 0.27), fn=tail_ribbon)]),
    dict(top='#58b368', trim='#f8f3d4', belt='#8a5a3c', sleeve='#8fd694', leg='#5b4a63', boot='#7a4d33', hair='#35b5b0', hair_d='#1f8d92',
         hair_fn=ruzgar, scarf='#ffb13d', glove='#8a5a3c', cuff_r=0.06),
    dict(top='#5f8fd9', trim='#e8f4ff', belt='#38579e', sleeve='#5f8fd9', leg='#38456e', boot='#e8eefc', hair='#e6ecff', hair_d='#b9c8f2',
         hair_fn=kar, fur=True, glove='#e8eefc', cuff_r=0.07, tails=[dict(n='B', at=(0, 0.24, HZ - 0.02), fn=tail_kar)]),
    dict(top='#4a3a7a', trim='#ff8a3d', belt='#ffd34d', sleeve='#5c4a94', leg='#ffe0c7', boot='#c23b3b', hair='#33305c', hair_d='#262347',
         hair_fn=kivilcim, dots='#ffd34d', cuff_r=0.095, tails=[dict(n='B', at=(0, 0.30, HZ + 0.32), fn=tail_kiv)]),
]


def build():
    for i, c in enumerate(CHARS):
        make(i, c)


# --- yüz dokuları: 4 ifade yan yana (normal, göz kırpma, mutlu, üzgün), her biri 64x48
EYE = """
...KKKKKK...
.KKKKKKKKKKK
KKDDDDDDDDKK
.EDDDDDDDDEK
.EDDDDDDDDE.
.EDDDDDDDDE.
.EDMDKKDMDE.
.EMMMKKMMME.
.EMMMMMMMME.
.EMMMMMMMME.
.ELMMMMMMLE.
..LLLMMLLL..
..ELLLLLLE..
....KKKK...""".strip().split('\n')
SHINE = ((2, 3), (3, 3), (4, 3), (2, 4), (3, 4), (4, 4), (5, 4), (2, 5), (3, 5), (4, 5), (3, 6), (8, 9), (7, 10), (8, 10), (9, 10), (8, 11))
SHUT = """
K..........K
KK........KK
.KKK....KKK.
...KKKKKK...
..K..K...K..""".strip().split('\n')
HAPPY = """
....KKKK....
..KKKKKKKK..
.KKK....KKK.
KKK......KKK
KK........KK""".strip().split('\n')
EYES = [('#a8324f', '#e85a7e', '#ffb3c4'), ('#a85a12', '#f0922e', '#ffd98a'), ('#2c4fa3', '#4f8df0', '#a9e1ff'), ('#6b2a9e', '#b04fd6', '#ffb0e8')]
BROW = ['#c25a7c', '#1a7378', '#8d9bcf', '#262347']


def faces_png(path):
    import numpy as np
    W, H = 64, 48
    img = np.zeros((H * 4, W * 4, 4), np.float32)

    def rgb(c):
        c = c.lstrip('#')
        return [int(c[k:k + 2], 16) / 255 for k in (0, 2, 4)] + [1]

    for i in range(4):
        D, M, L = EYES[i]
        pal = dict(K='#3b2338', D=D, M=M, L=L, W='#ffffff', E='#fff6f2')
        for e in range(4):
            def px(x, y, c):
                if 0 <= x < W and 0 <= y < H:
                    img[i * H + y, e * W + x] = rgb(c)

            def art(rows, x, y, flip=False, cmap=None):
                for j, row in enumerate(rows):
                    for k, ch in enumerate(row[::-1] if flip else row):
                        if ch != '.':
                            px(x + k, y + j, (cmap or pal)[ch])
            lx, rx, ey = 12, 40, 15
            if e in (0, 3):
                art(EYE, lx, ey, True)
                art(EYE, rx, ey)
                for x0 in (lx, rx):  # parıltı iki gözde de aynı yanda
                    for x, y in SHINE:
                        px(x0 + x, ey + y, '#ffffff')
            else:
                art(SHUT if e == 1 else HAPPY, lx, ey + (7 if e == 1 else 4), True)
                art(SHUT if e == 1 else HAPPY, rx, ey + (7 if e == 1 else 4))
            b = BROW[i]
            for k in range(8):  # kaşlar
                up = [2, 1, 0, 0, 0, 0, 1, 2][k] if e != 3 else k // 3
                px(lx + 2 + k, ey - 6 + (up if e != 3 else 3 - up), b)
                px(rx + 2 + k, ey - 6 + up, b)
            for x0 in (7, 49):  # yanak
                for k in range(8):
                    for j in range(4):
                        if not (j in (0, 3) and k in (0, 7)):
                            px(x0 + k, ey + 15 + j, '#ff9f9f' if (k + j) % 4 else '#ffc4bd')
            m = '#8a2f45'
            if e in (0, 1):
                art(['K......K', '.K....K.', '..KKKK..'], 28, ey + 17, cmap={'K': m})
            elif e == 2:
                art(['KKKKKKKKKK', 'KRRRRRRRRK', '.KRRRRRRK.', '..KPPPPK..', '...KKKK...'], 27, ey + 15, cmap={'K': m, 'R': '#c2405a', 'P': '#ff9aa8'})
            else:
                art(['..KKKK..', '.K....K.', 'K......K'], 28, ey + 18, cmap={'K': m})
                art(['.T', 'TT', 'TT'], 9, ey + 12, cmap={'T': '#8fd8ff'})
    # Blender görseli alttan başlar
    import bpy
    im = bpy.data.images.new('faces', W * 4, H * 4, alpha=True)
    im.pixels.foreach_set(img[::-1].ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    return im
