"""Hedefler, hayvanlar ve çevre eşyaları."""
import math
import random
from mathutils import Euler, Matrix, Vector
from kit import Part, empty

INK = '#3b2a4a'


def disc(p, y, r, color, d=0.02, seg=28):
    p.rod((0, y + d, 0), (0, y, 0), r, r, color, seg, smooth=False)


def targets():
    p = Part('target')
    p.rod((0, 0.16, 0), (0, 0, 0), 0.97, 1.0, '#e8bd6d', 28, smooth=False)
    p.rod((0, 0.10, 0), (0, 0.05, 0), 1.035, 1.035, '#c98f4a', 28, smooth=False)
    for k, (r, c) in enumerate(((1.0, '#fffaf0'), (.8, '#4b4463'), (.6, '#55b7e8'), (.4, '#ff5a6e'), (.2, '#ffd84d'))):
        disc(p, -0.012 * (k + 1), r, c)
    disc(p, -0.066, 0.05, '#fff6c8', seg=10)
    p.done()

    p = Part('gong')
    p.rod((0, 0.10, 0), (0, 0, 0), 1.0, 1.0, '#e0a02e', 28, smooth=False)
    disc(p, -0.02, 0.86, '#ffd15c')
    disc(p, -0.035, 0.42, '#f0b23c')
    p.ball((0, -0.03, 0), (0.24, 0.10, 0.24), '#fff0a8', 16, 8)
    p.done()

    p = Part('shield')
    for k in range(5):
        x = -0.72 + k * 0.36
        h = math.sqrt(max(0.05, 1 - x * x)) * 0.96
        p.box((x, 0.05, 0), (0.34, 0.10, h * 2), '#b9764a' if k % 2 else '#c98556', bevel=0.02)
    for z in (-.5, .5):
        p.box((0, -0.02, z), (1.5, 0.05, 0.13), '#7a4a35')
    for s in (-1, 1):  # huysuz surat
        p.box((s * 0.30, -0.06, 0.10), (0.15, 0.04, 0.24), INK)
        p.box((s * 0.33, -0.085, 0.16), (0.05, 0.02, 0.07), '#ffffff')
        p.box((s * 0.30, -0.07, 0.31), (0.32, 0.04, 0.07), INK, rot=(0, s * -0.35, 0))
    p.box((0, -0.06, -0.20), (0.22, 0.04, 0.06), INK)
    p.done()

    def balloon(name, c, light, star=False):
        p = Part(name)
        p.ball((0, 0, 0), (0.86, 0.86, 1.0), c, 18, 12, edit=lambda v: Vector((v.x * (1 - .16 * max(0, -v.z)), v.y * (1 - .16 * max(0, -v.z)), v.z)))
        p.rod((0, 0, -1.12), (0, 0, -0.97), 0.13, 0.03, c, 8)
        p.ball((-0.36, -0.60, 0.44), (0.13, 0.06, 0.20), light, 8, 6, rot=Euler((0, -.5, 0)))
        p.rod((0, 0, -1.9), (0, 0, -1.1), 0.018, 0.018, '#fffaf0', 4)
        if star:
            pts = []
            for k in range(10):
                r = 0.42 if k % 2 == 0 else 0.19
                a = math.pi / 2 + k * math.pi / 5
                pts.append((math.cos(a) * r, math.sin(a) * r))
            vs = p.poly(pts, '#fff7c4', 0.12)
            p.move(vs, Matrix.Translation((0, -0.84, 0)))
        else:
            for s in (-1, 1):
                p.ball((s * 0.24, -0.82, -0.02), (0.06, 0.04, 0.11), INK, 8, 6)
            p.box((0, -0.86, -0.17), (0.14, 0.03, 0.045), INK)
        p.done()
    balloon('balloon0', '#ff6f91', '#ffd0dc')
    balloon('balloon1', '#5cc8f2', '#d4f3ff')
    balloon('balloon2', '#7ed67a', '#e0ffd9')
    balloon('balloon3', '#b48cf2', '#ecdfff')
    balloon('gold', '#ffc53d', '#fff7c4', True)

    p = Part('lantern')
    p.lathe([(.42, -.78), (.78, -.5), (.92, 0), (.78, .5), (.42, .78)], '#ff6a4d', glow=True)
    for z, r in ((-.5, .80), (-.17, .92), (.17, .92), (.5, .80)):
        p.lathe([(r, z - .025), (r + .03, z), (r, z + .025)], '#c93a3a')
    for z in (-.86, .86):
        p.lathe([(.44, z - .09), (.44, z + .09)], INK, smooth=False)
    p.rod((0, 0, -1.55), (0, 0, -.95), .03, .06, '#ffd34d', 6)
    p.poly([(-.3, .1), (0, .42), (.3, .1), (.12, .1), (.12, -.34), (-.12, -.34), (-.12, .1)], '#fff3c4', .05, glow=True)
    p.move([v for v in p.bm.verts if abs(v.co.y) < .0251 and abs(v.co.x) <= .31 and -.35 < v.co.z < .43 and abs(v.co.x) + abs(v.co.z) > .2], Matrix.Translation((0, -.93, 0)))
    p.done()

    p = Part('daruma')
    p.ball((0, 0, 0), (.95, .9, 1.0), '#e8433f', 18, 12)
    p.ball((0, -.16, .22), (.66, .77, .50), '#ffe9d2', 16, 10)
    for s in (-1, 1):
        p.ball((s * .27, -.82, .27), (.19, .10, .21), '#ffffff', 10, 8)
        p.ball((s * .25, -.91, .26), (.085, .05, .10), INK, 8, 6)
        p.lock([(s * .08, -.90, .50), (s * .30, -.90, .66), (s * .50, -.76, .46)], .07, INK, 1)
        p.lock([(s * .06, -.95, .02), (s * .34, -.95, .04), (s * .54, -.74, -.14)], .06, INK, 1)
        p.lock([(s * .15, -.90, -.55), (s * .5, -.8, -.75), (s * .72, -.52, -.42)], .06, '#ffd34d', 1)
    p.box((0, -.94, -.12), (.16, .05, .05), '#a82f3a')
    p.done()

    p = Part('dango')
    p.rod((0, 0, -2.3), (0, 0, 1.25), .06, .06, '#d9a066', 6)
    for z, c in ((-.62, '#a5d66f'), (0, '#fff6e6'), (.62, '#ffa3bd')):
        p.ball((0, 0, z), (.42, .42, .37), c, 14, 10)
    for s in (-1, 1):
        p.ball((s * .13, -.39, .02), (.035, .03, .06), INK, 6, 5)
        p.ball((s * .24, -.35, -.07), (.05, .03, .03), '#ff9f9f', 6, 5)
    p.box((0, -.415, -.05), (.08, .02, .025), INK)
    p.done()

    p = Part('kite')
    p.poly([(0, 1.05), (.85, .15), (0, -1.1), (-.85, .15)], '#ff6f91', .05)
    p.poly([(0, .80), (.60, .15), (0, .15)], '#fff3c4', .09)
    p.poly([(0, .15), (0, -.80), (-.60, .15)], '#fff3c4', .09)
    for s in (-1, 1):
        p.ball((s * .27, -.06, .22), (.13, .04, .16), '#ffffff', 8, 6)
        p.ball((s * .25, -.10, .20), (.065, .03, .09), INK, 8, 6)
    p.box((0, -.07, -.10), (.20, .03, .05), INK)
    p.done()
    p = Part('kitetail')
    p.rod((0, 0, -1.6), (0, 0, 0), .02, .02, '#fffaf0', 4)
    for k, c in enumerate(('#5cc8f2', '#ffd34d', '#7ed67a')):
        for s in (-1, 1):
            p.rod((0, 0, -.4 - k * .5), (s * .2, 0, -.4 - k * .5), .02, .11, c, 6, smooth=False, flat=.4)
    p.done()

    p = Part('snowman')
    p.ball((0, 0, -.42), (.70, .68, .60), '#ffffff', 16, 12)
    p.ball((0, 0, .36), (.50, .49, .47), '#ffffff', 16, 12)
    for s in (-1, 1):
        p.ball((s * .17, -.45, .45), (.055, .04, .075), INK, 8, 6)
        p.ball((s * .30, -.38, .30), (.08, .04, .045), '#ffb3b3', 8, 6)
        p.rod((s * .6, 0, -.25), (s * 1.0, -.05, .08), .035, .025, '#7a4a35', 6)
    p.rod((0, -.44, .35), (0, -.78, .32), .07, .005, '#ff9338', 8)
    p.lathe([(.38, 0), (.47, .03), (.47, .13), (.38, .16)], '#e8433f', (0, 0, -.04), 14)
    p.box((.22, -.42, -.16), (.15, .07, .32), '#e8433f', rot=(0, -.15, 0))
    p.lathe([(.36, 0), (.36, .05), (.22, .06), (.20, .34), (.12, .36)], '#5f8fd9', (0, 0, .74), 12, smooth=False)
    for z in (-.32, -.55):
        p.ball((0, -.665, z), .045, INK, 6, 5)
    p.done()

    p = Part('arrow')  # ucu -Y (oyunda +Z)
    p.rod((0, -.42, 0), (0, .42, 0), .022, .022, '#d9a066', 6)
    p.rod((0, -.56, 0), (0, -.42, 0), .002, .05, '#e6ecff', 6, smooth=False)
    for k in range(3):
        a = k * math.tau / 3
        vs = p.box((0, .36, .06), (.012, .20, .10), '#ff6f91' if k else '#ffffff')
        p.move(vs, Matrix.Rotation(a, 4, 'Y'))
    p.done()


def bow(i, wood, grip, tip, extra=None):
    p = Part(f'bow{i}')
    pts = []
    for k in range(17):
        t = k / 16 * 2 - 1
        pts.append(Vector((0, -.20 * (1 - abs(t) ** 1.7) + (.07 * max(0, abs(t) - .8) / .2 * -1), t * .60)))
    for a, b in zip(pts, pts[1:]):
        r = lambda q: .034 * (1.15 - .75 * abs(q.z) / .6)
        p.rod(a, b, r(a), r(b), wood, 8)
        p.ball(b, r(b), wood, 8, 5)
    p.rod((0, -.20, -.075), (0, -.20, .075), .044, .044, grip, 10)
    for s in (-1, 1):
        p.ball(pts[-1 if s > 0 else 0], .036, tip, 8, 6)
        p.rod(pts[8 + s * 5] + Vector((0, 0, -.02)), pts[8 + s * 5] + Vector((0, 0, .02)), .036, .036, tip, 8)
    if extra == 'sakura':
        for z in (-.33, .33):
            for k in range(5):
                a = k * math.tau / 5
                p.ball((0.0 + math.cos(a) * .045, -.17, z + math.sin(a) * .045), (.032, .028, .032), '#ffd0dc', 7, 5)
            p.ball((0, -.195, z), .02, '#ffd34d', 6, 5)
    if extra == 'ice':
        for z, sgn in ((-.45, -1), (.45, 1), (-.2, -1), (.2, 1)):
            p.rod((0, -.14, z), (0, -.29, z + sgn * .09), .035, .002, '#e4f8ff', 5, smooth=False)
    if extra == 'fire':
        for s in (-1, 1):
            p.ball((0, -.13, s * .47), (.05, .05, .065), '#ff8a3d', 8, 6, glow=True)
            p.ball((0, -.155, s * .47), (.03, .035, .035), '#fff3c4', 6, 5, glow=True)
    p.done()


def critters():
    o = empty('owl')
    b = Part('owl_body', (0, 0, 0), o)
    b.ball((0, 0, .24), (.225, .205, .24), '#a9795b', 16, 12)
    b.ball((0, -.055, .20), (.165, .165, .18), '#ffe9cf', 14, 10)
    for x, z in ((-.06, .20), (.06, .20), (0, .14)):
        b.box((x, -.215, z), (.035, .015, .025), '#d9a878')
    for s in (-1, 1):
        b.ball((s * .075, -.07, .015), (.05, .07, .025), '#ffb13d', 8, 5)
    body = b.done()
    h = Part('owl_head', (0, 0, .40), body)
    h.ball((0, 0, .50), (.235, .21, .19), '#a9795b', 16, 12)
    for s in (-1, 1):
        h.rod((s * .15, 0, .62), (s * .20, .0, .76), .065, .006, '#8a5a44', 7)
        h.ball((s * .092, -.115, .50), (.112, .10, .115), '#fff6e6', 14, 10)
        h.ball((s * .088, -.180, .50), (.068, .045, .078), INK, 12, 8)
        h.ball((s * .088 - .022, -.217, .53), (.022, .012, .025), '#ffffff', 7, 5)
        h.ball((s * .165, -.150, .425), (.032, .02, .018), '#ff9f9f', 7, 5)
    h.rod((0, -.20, .47), (0, -.255, .43), .032, .003, '#ffb13d', 7)
    h.rod((0, 0, .66), (0, -.01, .86), .085, .003, '#e8476f', 10)  # minik parti şapkası
    h.ball((0, -.01, .865), .03, '#fff3c4', 7, 5)
    head = h.done()
    e = Part('owl_lids', (0, -.12, .50), head)
    for s in (-1, 1):
        e.ball((s * .092, -.130, .50), (.116, .105, .118), '#c79a78', 12, 8)
        e.box((s * .092, -.236, .485), (.12, .012, .02), INK)
    e.done()
    for s, n in ((1, 'L'), (-1, 'R')):
        w = Part(f'owl_wing{n}', (s * .20, 0, .33), body)
        w.ball((s * .225, 0, .21), (.045, .11, .15), '#8a5a44', 10, 8)
        w.done()

    o = empty('bunny')
    b = Part('bunny_body', (0, 0, 0), o)
    b.ball((0, .06, .15), (.14, .19, .15), '#ffffff', 14, 10)
    b.ball((0, .25, .17), .06, '#fff0f4', 8, 6)
    b.ball((0, -.13, .29), (.13, .125, .12), '#ffffff', 14, 10)
    for s in (-1, 1):
        b.ball((s * .05, -.09, .50), (.035, .025, .13), '#ffffff', 8, 8, rot=Euler((.15, s * .18, 0)))
        b.ball((s * .05, -.112, .50), (.018, .012, .09), '#ffb3c4', 8, 6, rot=Euler((.15, s * .18, 0)))
        b.ball((s * .06, -.235, .31), (.02, .014, .028), INK, 7, 5)
        b.ball((s * .06, -.05, .03), (.04, .08, .03), '#ffffff', 8, 5)
    b.ball((0, -.252, .275), (.016, .012, .012), '#ff8fb1', 6, 4)
    b.done()

    o = empty('bird')
    b = Part('bird_body', (0, 0, 0), o)
    b.ball((0, 0, 0), (.10, .14, .10), '#5cc8f2', 10, 8)
    b.ball((0, -.06, -.02), (.075, .09, .075), '#fff6e6', 8, 6)
    b.rod((0, -.13, .01), (0, -.20, 0), .025, .002, '#ffb13d', 6)
    b.box((0, .17, .02), (.07, .12, .02), '#3f9fd0')
    for s in (-1, 1):
        b.ball((s * .05, -.11, .035), .017, INK, 6, 4)
    body = b.done()
    for s, n in ((1, 'L'), (-1, 'R')):
        w = Part(f'bird_wing{n}', (s * .08, 0, .03), body)
        w.poly([(s * .08, .0), (s * .30, .0), (s * .20, .02)], '#3f9fd0', .12)
        w.done()


def leafball(p, loc, r, cols, rnd, n=7, far=False):
    """far: uzakta görünen sade kopya. Rastgele sayılar aynı sırayla çekilir ki biçim değişmesin."""
    p.ball(loc, (r, r, r * .82), cols[0], *((8, 5) if far else (12, 9)))
    for k in range(n):
        a, e = rnd.random() * math.tau, rnd.uniform(-.25, 1.1)
        q = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e) * .85)) * r * .82
        size = r * rnd.uniform(.36, .52)
        if not far or k % 2 == 0:
            p.ball(Vector(loc) + q, size * (1.12 if far else 1), cols[1 + k % (len(cols) - 1)], *((6, 4) if far else (9, 7)))


def scenery():
    for i, seed, far in ((0, 3, False), (1, 8, False), (0, 3, True), (1, 8, True)):
        rnd = random.Random(seed)
        p = Part(f'sakura{i}' + ('far' if far else ''))
        lean = .35 if i else -.2
        p.lock([(0, 0, -.05), (lean * .2, 0, 1.0), (lean, 0, 2.2)], .30, '#7a4d4a', 1, *((5, 3) if far else (8, 6)), .45)
        for sx, z0, top in ((-1, 1.0, (-1.25, .1, 2.3)), (1, 1.25, (1.2, -.2, 2.5))):
            p.lock([(lean * .4, 0, z0), (sx * .6, 0, z0 + .4), top], .14, '#7a4d4a', 1, *((4, 2) if far else (7, 5)), .4)
        cols = ('#ff9dbb', '#ffc2d4', '#ffb0c8', '#ffd9e4')
        leafball(p, (lean, 0, 2.95), 1.05, cols, rnd, 9, far)
        leafball(p, (-1.25, .1, 2.45), .72, cols, rnd, 6, far)
        leafball(p, (1.25, -.2, 2.6), .78, cols, rnd, 6, far)
        p.done()

    def pine(name, cols, snow=False):
        p = Part(name)
        p.rod((0, 0, 0), (0, 0, .7), .17, .14, '#6b4636', 8)
        for k, (z, r, h) in enumerate(((.5, .95, 1.1), (1.15, .76, 1.0), (1.75, .54, .95))):
            p.rod((0, 0, z), (0, 0, z + h), r, .03, cols[k % 2], 9, smooth=False)
            if snow:
                p.rod((0, 0, z + h * .42), (0, 0, z + h + .03), r * .62, .02, '#ffffff', 9, smooth=False)
        p.done()
    pine('pine', ('#3f9a63', '#57b36c'))
    pine('snowpine', ('#3d7f86', '#4f979a'), True)

    def tree(name, cols, seed):
        for far in (False, True):
            rnd = random.Random(seed)
            p = Part(name + ('far' if far else ''))
            p.rod((0, 0, 0), (0, 0, 1.3), .19, .13, '#8a5a3c', 5 if far else 8)
            leafball(p, (0, 0, 1.9), .95, cols, rnd, 9, far)
            p.done()
    tree('tree', ('#5fb85a', '#7fce66', '#6fc460', '#98dd74'), 5)
    tree('maple', ('#c9503f', '#f0803c', '#e0663a', '#ffae4d'), 6)

    def house(name, roof, roof2, wall, glow, snow=False):
        p = Part(name)
        p.box((0, 0, .12), (3.3, 2.5, .24), '#9a8f9c')
        p.box((0, 0, 1.0), (2.9, 2.1, 1.6), wall)
        for x in (-1.45, -.5, .5, 1.45):
            p.box((x, -1.06, 1.0), (.12, .08, 1.6), '#7a4d33')
        p.box((0, -1.06, 1.75), (3.0, .10, .12), '#7a4d33')
        p.box((0, -1.05, .82), (.86, .06, 1.2), '#fff3d6', glow=glow)
        p.box((0, -1.09, .82), (.05, .05, 1.2), '#7a4d33')
        p.box((0, -1.09, .95), (.86, .05, .05), '#7a4d33')
        for x in (-.98, .98):
            p.box((x, -1.05, 1.08), (.62, .06, .62), '#ffe08a' if glow else '#bfe6f2', glow=glow)
            p.box((x, -1.09, 1.08), (.05, .04, .62), '#7a4d33')
            p.box((x, -1.09, 1.08), (.62, .04, .05), '#7a4d33')
        for s in (-1, 1):
            p.box((0, s * .72, 2.22), (3.9, 1.85, .16), roof, rot=(s * -.62, 0, 0))
            p.box((0, s * 1.42, 1.735), (3.95, .16, .16), roof2, rot=(s * -.62, 0, 0))
            for x in (-1.5, -.9, -.3, .3, .9, 1.5):
                p.box((x, s * .74, 2.30), (.08, 1.8, .10), roof2, rot=(s * -.62, 0, 0))
        p.box((0, 0, 2.80), (4.1, .32, .22), roof2, bevel=.05)
        for s in (-1, 1):
            p.poly([(-.9, 0), (.9, 0), (0, .85)], wall, .05)
            p.move([v for v in p.bm.verts if v.select is False and abs(v.co.y) < .0251 and -.001 < v.co.z < .86 and abs(v.co.x) < .901], Matrix.Translation((s * 1.42, 0, 1.78)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
        if snow:
            for s in (-1, 1):
                p.box((0, s * .68, 2.36), (3.95, 1.6, .16), '#ffffff', rot=(s * -.62, 0, 0), bevel=.05)
            p.box((0, 0, 2.92), (4.15, .5, .2), '#ffffff', bevel=.07)
        p.done()
    house('house', '#5d6fa8', '#46558a', '#fff1dc', False)
    house('house2', '#c9594f', '#a3433f', '#fff1dc', False)
    house('snowhouse', '#8a6a5c', '#6b4d44', '#f3e3d0', True, True)
    house('nighthouse', '#3f4a86', '#2e3668', '#d9c3c9', True)

    p = Part('torii')
    for s in (-1, 1):
        p.rod((s * 1.5, 0, 0), (s * 1.38, 0, 3.2), .17, .14, '#e8503f', 10)
        p.rod((s * 1.5, 0, 0), (s * 1.49, 0, .28), .22, .21, INK, 10)
    p.box((0, 0, 2.55), (3.6, .16, .22), '#e8503f')
    p.box((0, 0, 3.28), (4.1, .26, .22), '#e8503f')
    p.box((0, 0, 3.47), (4.5, .36, .17), INK)
    for s in (-1, 1):
        p.box((s * 2.12, 0, 3.53), (.55, .36, .17), INK, rot=(0, s * -.22, 0))
    p.box((0, -.05, 2.92), (.42, .14, .55), '#ffd34d')
    p.done()

    def stone(name, glow):
        p = Part(name)
        p.box((0, 0, .08), (.62, .62, .16), '#8d8a9c')
        p.rod((0, 0, .1), (0, 0, .75), .13, .11, '#a9a6b8', 8, smooth=False)
        p.box((0, 0, .80), (.50, .50, .12), '#8d8a9c')
        p.box((0, 0, 1.0), (.36, .36, .32), '#ffe08a' if glow else '#fff3d6', glow=glow)
        for sx in (-1, 1):
            for sy in (-1, 1):
                p.box((sx * .17, sy * .17, 1.0), (.07, .07, .34), '#8d8a9c')
        p.rod((0, 0, 1.15), (0, 0, 1.45), .48, .08, '#8d8a9c', 4, smooth=False)
        p.ball((0, 0, 1.48), .08, '#a9a6b8', 8, 6)
        p.done()
    stone('stonelamp', False)
    stone('stonelampon', True)

    p = Part('windmill')
    p.rod((0, 0, 0), (0, 0, 3.2), .85, .52, '#fff1dc', 10, smooth=False)
    p.rod((0, 0, 3.2), (0, 0, 3.95), .70, .03, '#ff7a6e', 10, smooth=False)
    p.box((0, -.80, .55), (.55, .12, 1.0), '#8a5a3c')
    p.box((0, -.62, 2.1), (.34, .12, .40), '#7ec8e8')
    p.rod((0, -.45, 3.05), (0, -.95, 3.05), .09, .09, '#8a5a3c', 8)
    p.done()
    p = Part('blades')
    p.ball((0, 0, 0), .15, '#ffd34d', 8, 6)
    for k in range(4):
        vs = p.box((0, 0, .85), (.07, .06, 1.6), '#8a5a3c') + p.box((.19, .0, 1.0), (.36, .03, 1.2), '#ffffff')
        p.move(vs, Matrix.Rotation(k * math.pi / 2 + .3, 4, 'Y'))
    p.done()

    p = Part('koi')
    p.rod((0, 0, 0), (0, 0, 4.4), .06, .045, '#8a5a3c', 6)
    p.ball((0, 0, 4.45), .13, '#ffd34d', 8, 6)
    p.done()
    for i, (c, l) in enumerate((('#e8503f', '#ffd0c4'), ('#4f8df0', '#d0e6ff'), ('#5fb85a', '#dcffd0'))):
        p = Part(f'koifish{i}')
        p.lathe([(.20, 0), (.24, .1), (.21, .7), (.13, 1.25)], c, axis='y')
        for v in p.bm.verts:
            v.co = Vector((-v.co.y, v.co.x, v.co.z))
        p.ball((.16, -.19, .06), (.09, .05, .09), '#ffffff', 8, 6)
        p.ball((.15, -.23, .06), (.045, .03, .05), INK, 6, 5)
        for x in (.5, .78, 1.05):
            p.ball((x, -.15, 0), (.10, .07, .12), l, 7, 5)
        p.poly([(1.2, .10), (1.6, .26), (1.5, 0), (1.6, -.26), (1.2, -.10)], c, .05)
        p.done()

    p = Part('fence')
    for x in (-.8, 0, .8):
        p.box((x, 0, .35), (.12, .12, .7), '#b9764a')
    for z in (.25, .52):
        p.box((0, -.05, z), (2.0, .06, .10), '#c98556')
    p.done()
    p = Part('bamboo')
    for x, y, h, t in ((0, 0, 3.2, .06), (.3, .15, 2.7, -.05), (-.28, .1, 2.9, -.10)):
        for k in range(6):
            z0, z1 = h * k / 6, h * (k + 1) / 6
            p.rod((x + t * z0, y, z0), (x + t * z1, y, z1 - .03), .065, .065, '#7cc46a' if k % 2 else '#8fd47a', 7)
        for k in (3, 4, 5):
            z = h * (k + .6) / 6
            for s in (-1, 1):
                p.lock([(x + t * z, y, z), (x + s * .25, y - .05, z + .16), (x + s * .5, y - .1, z - .08)], .06, '#5fb85a', 1.8)
    p.done()
    p = Part('rock')
    rnd = random.Random(2)
    p.ball((0, 0, .18), (.45, .38, .32), '#a9a6b8', 7, 5, smooth=False, edit=lambda v: v * rnd.uniform(.88, 1.1))
    p.ball((.38, .1, .10), (.22, .2, .18), '#8d8a9c', 6, 4, smooth=False)
    p.done()
    rnd = random.Random(9)
    p = Part('bush')
    leafball(p, (0, 0, .22), .38, ('#4fa85a', '#6fc460', '#5fb85a'), rnd, 6)
    p.done()
    p = Part('snowpile')
    p.ball((0, 0, .02), (.8, .6, .32), '#ffffff', 12, 8)
    p.ball((.55, .1, 0), (.45, .4, .22), '#eaf4ff', 10, 6)
    p.done()
    p = Part('grass')
    for x, y, h, t in ((0, 0, .26, .02), (.08, .03, .20, .08), (-.08, .02, .19, -.08)):
        p.rod((x, y, 0), (x + t, y, h), .035, .003, '#6fc460', 4, smooth=False)
    p.done()
    for i, (c, m) in enumerate((('#ffffff', '#ffd34d'), ('#ff9dbb', '#fff3c4'), ('#8fb8ff', '#fff3c4'))):
        p = Part(f'flower{i}')
        p.rod((0, 0, 0), (0, 0, .2), .014, .014, '#5fb85a', 4)
        for k in range(5):
            a = k * math.tau / 5
            p.ball((math.cos(a) * .055, math.sin(a) * .055 - .01, .22), (.042, .042, .025), c, 6, 4)
        p.ball((0, -.01, .24), .03, m, 6, 4)
        p.done()
    p = Part('stump')
    p.lathe([(.36, 0), (.29, .10), (.27, .42)], '#8a5a3c', seg=12)
    p.rod((0, 0, .42), (0, 0, .44), .27, .27, '#e8bd8a', 12, smooth=False)
    p.rod((0, 0, .44), (0, 0, .445), .15, .15, '#d09a62', 12, smooth=False)
    p.done()
    p = Part('mountain')
    p.rod((0, 0, 0), (0, 0, 10), 9, .6, '#7f8fc4', 9, smooth=False)
    p.rod((0, 0, 6.3), (0, 0, 10.1), 3.95, .55, '#ffffff', 9, smooth=False)
    p.done()
    p = Part('hill')
    p.ball((0, 0, 0), (6, 4, 2.6), '#8fd47a', 18, 10)
    p.done()
    p = Part('stall')
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box((sx * 1.0, sy * .6, 1.0), (.09, .09, 2.0), '#8a5a3c')
    p.box((0, -.45, .5), (2.2, .5, .9), '#c98556')
    p.box((0, -.72, .5), (2.1, .05, .7), '#e8503f')
    for k in range(6):
        p.box((-.92 + k * .37, -.15, 2.12), (.37, 1.9, .10), '#ffffff' if k % 2 else '#ff5a6e', rot=(.18, 0, 0))
        p.box((-.92 + k * .37, -1.08, 1.86), (.37, .05, .24), '#ffffff' if k % 2 else '#ff5a6e')
    for k, c in enumerate(('#ff8fb1', '#fff3c4', '#a5d66f', '#ffb13d')):
        p.ball((-.7 + k * .46, -.5, 1.06), .14, c, 9, 7)
    p.done()
    p = Part('cloud')
    for x, z, r in ((-1.2, 0, .7), (-.4, .35, .95), (.6, .2, .8), (1.4, -.05, .55)):
        p.ball((x, 0, z), (r, r * .5, r * .75), '#ffffff', 12, 8)
    p.done()
    p = Part('bench')
    p.box((0, 0, .42), (1.5, .45, .08), '#e8503f')
    for x in (-.6, .6):
        p.box((x, 0, .2), (.09, .4, .4), '#a3433f')
    p.done()
    p = Part('gate')  # gong çerçevesi, yarıçap 1 için
    for s in (-1, 1):
        p.box((s * 1.35, .1, -.4), (.18, .18, 3.6), '#c23b3b')
    p.box((0, .1, 1.45), (3.4, .24, .2), '#c23b3b')
    p.box((0, .1, 1.62), (3.7, .3, .12), INK)
    p.done()


def build():
    targets()
    bow(0, '#b9764a', '#7a4a35', '#ffd98a')
    bow(1, '#ff8fb1', '#fff1f4', '#ffd34d', 'sakura')
    bow(2, '#8fd3ff', '#5f8fd9', '#ffffff', 'ice')
    bow(3, '#4a3a7a', '#e8503f', '#ffd34d', 'fire')
    critters()
    scenery()
