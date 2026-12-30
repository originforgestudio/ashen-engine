# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Builds a small courtyard to try things in, and remembers how light falls in it by day and by night.

python3 make_world.py world            needs numpy and opencv-python, takes about half a minute
Everything in it is made of boxes and noise. Change BOXES, SUN and LAMPS to make your own.
"""
import json
import pathlib
import struct
import sys

import cv2
import numpy as np

NAMES = "wall flags cobble planks beam slate cloth earth plaster bark grass plain banner leaf blade flower shield straw".split()
L = {n: i for i, n in enumerate(NAMES)}   # the engine knows some by number: 11 still water when smooth, 13 leaves, 14 grass
HALF, STEP = 14., .4
SUN = dict(day=(.45, -.55, .70), night=(-.50, .60, .62))
LAMPS = [(-4., 13.3, 2.4), (4., 13.3, 2.4), (-13.3, -2., 2.4), (13.3, 4., 2.4)]
BRAZIER = (0., 6.5, .95)
FIRE = np.array([1., .52, .20])

# middle, size, turn about z, layer, tint, solid (0 no, 1 yes, 2 low: nobody hides behind it)
BOXES = [((-8.5, 14, 1.75), (11, .8, 3.5), 0, "wall", .86, 1), ((8.5, 14, 1.75), (11, .8, 3.5), 0, "wall", .86, 1), ((0, 14, 3.35), (6, .8, .9), 0, "wall", .8, 0),
         ((0, -14, 1.75), (28.8, .8, 3.5), 0, "wall", .86, 1), ((-14, 0, 1.75), (.8, 28, 3.5), 0, "wall", .84, 1), ((14, 0, 1.75), (.8, 28, 3.5), 0, "wall", .84, 1),
         ((0, 16.2, 1.6), (7, .3, 3.2), 0, "planks", .7, 1)]
for _x in (-9.5, 9.5):
    for _y in (-8., -2.5, 3.):
        BOXES += [((_x, _y, 1.5), (.5, .5, 3.), 0, "beam", .8, 1), ((_x, _y, .12), (.75, .75, .24), 0, "slate", .9, 0)]
    BOXES.append(((_x, -2.5, 3.12), (.45, 12.2, .28), 0, "beam", .75, 0))
BOXES += [((-6.2, 10.6, .45), (.9, .9, .9), .3, "planks", .9, 2), ((-7.2, 11.2, .4), (.8, .8, .8), -.2, "planks", .8, 2), ((-6.5, 10.75, 1.2), (.6, .6, .6), .8, "planks", .95, 0),
          ((6.8, -10.5, .28), (2.6, .5, .12), .15, "planks", .85, 2), ((5.8, -10.65, .11), (.14, .4, .22), .15, "beam", .8, 0), ((7.8, -10.35, .11), (.14, .4, .22), .15, "beam", .8, 0),
          ((0, 6.5, .40), (.34, .34, .80), .78, "slate", .7, 1), ((0, 6.5, .86), (.8, .8, .14), .78, "slate", .55, 0)]
TREE = (7.5, 8.2)


def noise(size, cells, seed, layers=4):
    """Soft noise that fits against itself on every side."""
    g, out = np.random.default_rng(seed), np.zeros((size, size), "f4")
    for k in range(layers):
        c = cells << k
        a = np.pad(g.random((c, c), "f4"), 3, mode="wrap")
        big = cv2.resize(a, None, fx=size / c, fy=size / c, interpolation=cv2.INTER_CUBIC)
        p = round(3 * size / c)
        out += big[p:p + size, p:p + size] * .5 ** k
    out -= out.min()
    return out / out.max()


def surfaces(out, size=512):
    """Colour and bumps for the 18 surfaces."""
    y, x = np.mgrid[0:size, 0:size] / size
    for i, name in enumerate(NAMES):
        a, b = noise(size, 4, i), noise(size, 16, i + 50)
        h, alpha = .5 * a + .5 * b, np.ones((size, size))
        tone = dict(wall=(.46, .43, .39), flags=(.42, .41, .39), cobble=(.40, .38, .35), planks=(.36, .25, .16), beam=(.27, .18, .11), slate=(.30, .31, .34), cloth=(.5, .45, .4),
                    earth=(.34, .27, .20), plaster=(.66, .62, .54), bark=(.24, .19, .14), grass=(.21, .29, .11), plain=(.7, .7, .7), banner=(.5, .2, .15), leaf=(.21, .27, .12),
                    blade=(.27, .30, .16), flower=(.8, .7, .5), shield=(.5, .5, .5), straw=(.60, .50, .28))[name]
        if name in ("wall", "flags", "cobble"):
            rows, across = dict(wall=(8, 4), flags=(4, 3), cobble=(10, 10))[name]
            r = np.floor(y * rows)
            u, w = (x * across + .5 * (r % 2) + .03 * (a - .5)) % 1, (y * rows + .05 * (b - .5)) % 1
            edge = np.minimum(np.minimum(u, 1 - u) / across, np.minimum(w, 1 - w) / rows) * size
            own = np.random.default_rng(i).random((rows, across + 1))[r.astype(int), np.floor(x * across + .5 * (r % 2)).astype(int) % across]
            joint = np.clip(edge / (size * (.010 if name != "cobble" else .022)), 0, 1) ** .6
            h = joint * (.7 + .3 * own) + .16 * h
            shade = (.35 + .65 * joint) * (.75 + .45 * own) * (.78 + .4 * b)
        elif name in ("planks", "beam", "bark"):
            grain = noise(size, 4, i + 90)[:, :size]
            grain = cv2.resize(grain[:size // 16], (size, size), interpolation=cv2.INTER_CUBIC).T if name != "bark" else grain
            seam = np.clip(np.minimum((x * 5) % 1, 1 - (x * 5) % 1) * 22, 0, 1) if name == "planks" else np.ones_like(x)
            h = seam * (.6 + .4 * grain)
            shade = (.3 + .7 * seam) * (.65 + .6 * grain) * (.85 + .3 * b)
        else:
            shade = .72 + .5 * h
        if name == "leaf":                                    # a twig full of leaves
            g, alpha = np.random.default_rng(3), np.zeros((size, size), "f4")
            shade = np.ones((size, size), "f4") * .8
            for _ in range(150):
                c, t = g.random(2) * size * .8 + size * .1, g.random() * 360
                q = (tuple(int(v) for v in c), (int(size * .055), int(size * .024)), t, 0, 360)
                cv2.ellipse(alpha, *q, 1, -1, cv2.LINE_AA)
                cv2.ellipse(shade, *q, float(g.uniform(.6, 1.35)), -1, cv2.LINE_AA)
        if name == "blade":                                   # a tuft of grass, roots at the bottom
            g, alpha = np.random.default_rng(4), np.zeros((size, size), "f4")
            for _ in range(46):
                x0, bend, tall, wide = g.uniform(.08, .92), g.uniform(-.16, .16), g.uniform(.45, .97), g.uniform(.008, .018)
                t = np.linspace(0, 1, 12)[:, None]
                mid = np.c_[x0 + bend * t ** 2, t * tall]
                e = np.c_[wide * (1 - t ** 1.5), 0 * t]
                cv2.fillPoly(alpha, [np.int32(np.r_[mid - e, (mid + e)[::-1]] * size)], 1, cv2.LINE_AA)
            shade = .55 + .7 * y
        c = np.clip(np.array(tone) * shade[..., None], 0, 1)
        dy, dx = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * size / 160, (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * size / 160
        n = np.stack([-dx, -dy, np.ones_like(h)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        save(out / f"c{i}.webp", np.dstack([c, alpha]))
        save(out / f"n{i}.webp", n * .5 + .5, 90)


def save(path, a, quality=92):
    a = np.round(np.clip(a, 0, 1) * 255).astype("u1")
    cv2.imwrite(str(path), cv2.cvtColor(a, cv2.COLOR_RGBA2BGRA if a.shape[2] == 4 else cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, quality])


# ---- the shape of the place



def stones():
    """Every box as six grids of small squares, so that light can differ along a wall."""
    P, N, U, K, T, I, count, chunks, start = [], [], [], [], [], [], 0, [], 0
    for c, s, a, layer, tint, _ in BOXES:
        c, s = np.array(c, float), np.array(s, float)
        R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
        first, lo, hi = start, np.full(3, 1e9), np.full(3, -1e9)
        for ax in range(3):
            for way in (1, -1):
                if ax == 2 and way < 0 and c[2] - s[2] / 2 < .05:
                    continue
                u, v = (ax + 1) % 3, (ax + 2) % 3
                nu, nv = (max(1, int(np.ceil(s[k] / STEP))) for k in (u, v))
                q = np.zeros(((nu + 1) * (nv + 1), 3))
                gu, gv = np.meshgrid(np.linspace(-.5, .5, nu + 1), np.linspace(-.5, .5, nv + 1), indexing="ij")
                q[:, u], q[:, v], q[:, ax] = gu.ravel() * s[u], gv.ravel() * s[v], way * s[ax] / 2
                n = np.zeros(3)
                n[ax] = way
                long, up = (q[:, 1 - ax], q[:, 2]) if ax < 2 else (q[:, 0], q[:, 1])
                if layer == "beam" and s[2] < 1:
                    long, up = up, long
                w = q @ R.T + c
                P.append(w), N.append(np.tile(R @ n, (len(q), 1))), U.append(np.c_[long, up + (c[2] if ax < 2 else 0)] * .5)
                K.append(np.full(len(q), L[layer])), T.append(np.full(len(q), tint))
                k = np.arange(nu * (nv + 1)).reshape(nu, nv + 1)[:, :-1].ravel()
                t = np.stack([k, k + nv + 1, k + nv + 2, k, k + nv + 2, k + 1], 1).reshape(-1, 3)
                I.append((t if way > 0 else t[:, ::-1]) + count)
                count += len(q)
                start += t.size
                lo, hi = np.minimum(lo, w.min(0)), np.maximum(hi, w.max(0))
        chunks.append([first, start - first, [round(float(x), 2) for x in (*lo, *hi)]])
    return [np.concatenate(a) for a in (P, N, U, K, T, I)] + [chunks]


def ground_at(x, y):
    return .05 * np.sin(x * .35) * np.cos(y * .30) * np.clip((np.hypot(x, y) - 3) / 6, 0, 1) * (np.abs(x) < HALF + 6)


# ---- light

def hidden(O, D, far=1e9):
    """Whether a ray from each point meets a box. O, D: n x 3."""
    out = np.zeros(len(O), bool)
    for c, s, a, *_ in BOXES:
        R = np.array([[np.cos(a), np.sin(a), 0], [-np.sin(a), np.cos(a), 0], [0, 0, 1]])
        o, d = (O - c) @ R.T, D @ R.T
        d = np.where(np.abs(d) < 1e-9, 1e-9, d)
        t1, t2 = (-np.array(s) / 2 - o) / d, (np.array(s) / 2 - o) / d
        a_, b_ = np.minimum(t1, t2).max(1), np.maximum(t1, t2).min(1)
        out |= (b_ > np.maximum(a_, 1e-3)) & (a_ < far) & (b_ > .02)
    return out


def sphere(n):
    i = np.arange(n) + .5
    z, a = 1 - 2 * i / n, np.pi * (1 + 5 ** .5) * i
    r = np.sqrt(1 - z * z)
    return np.stack([r * np.cos(a), r * np.sin(a), z], 1)


def light(P, N, hour, rays=96):
    """Light from the sky, light thrown back by the ground and walls, and fires. And whether the sun is seen."""
    sun, sky = np.array(SUN[hour]) / np.linalg.norm(SUN[hour]), dict(day=(.62, .74, .95), night=(.030, .045, .085))[hour]
    back = dict(day=(.30, .26, .21), night=(.012, .013, .018))[hour]
    O, E = P + N * .03, np.zeros((len(P), 3))
    for d in sphere(rays):
        k = np.maximum(N @ d, 0) * 4 / rays
        on = k > 0
        away = np.zeros(len(P), bool)
        if d[2] > 0:
            away[on] = ~hidden(O[on], np.tile(d, (on.sum(), 1)))
        E += k[:, None] * np.where(away[:, None], np.array(sky) * (.6 + .4 * abs(d[2])), back)
    for at, power in [(l, 2.4) for l in LAMPS] + [(BRAZIER, 3.4)]:
        d = np.array(at) + [0, 0, .25] - O
        r = np.linalg.norm(d, axis=1)
        k = np.maximum((N * d).sum(1) / r, 0) * power / (r * r + .15) * (.12 if hour == "day" else 1)
        on = k > .001
        seen = np.zeros(len(P))
        seen[on] = ~hidden(O[on], d[on] / r[on, None], r[on] - .7)
        E += (k * (.12 + .88 * seen))[:, None] * FIRE
    S = np.where(N @ sun > 0, ~hidden(O, np.tile(sun, (len(P), 1))), 0.)
    return E, S


def stored(E, S, scale):
    return np.round(np.c_[np.sqrt(np.clip(E / scale, 0, 1)), S] * 255).astype("u1")


def binary(path, tag, head, parts):
    """tag, length of the list, the list, then the numbers themselves, each starting at a multiple of four."""
    blob, at = bytearray(), {}
    for k, a in parts.items():
        blob.extend(b"\0" * (-len(blob) % 4))
        at[k] = len(blob)
        blob.extend(np.ascontiguousarray(a).tobytes())
    text = json.dumps(head(at)).encode()
    text += b" " * (-len(text) % 8)
    path.write_bytes(tag + struct.pack("<I", len(text)) + text + blob)


def main(out):
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    surfaces(out)
    P, N, U, K, T, I, chunks = stones()
    stone = np.zeros(len(P), [("p", "<f4", 3), ("n", "i1", 4), ("u", "<i2", 2), ("c", "u1", 4), ("f", "u1", 4)])
    stone["p"], stone["n"][:, :3], stone["n"][:, 3] = P, np.round(N * 127), K - 64
    stone["u"] = np.round(U / 32 * 32767)
    stone["c"][:, :3], stone["c"][:, 3] = np.round(T[:, None] * 255), 215
    # the ground, and which of cobble, earth or grass lies where
    size, d = HALF + 26, 1.
    ax = np.arange(-size, size + .1, d)
    n = len(ax)
    X, Y = np.meshgrid(ax, ax, indexing="ij")
    H = ground_at(X, Y)
    G = np.stack([X, Y, H], -1).reshape(-1, 3)
    floor = np.zeros(len(G), [("p", "<f4", 3), ("n", "i1", 4), ("c", "u1", 4)])
    gx, gy = np.gradient(H, d)
    gn = np.stack([-gx, -gy, np.ones_like(H)], -1).reshape(-1, 3)
    floor["p"], floor["n"][:, :3] = G, np.round(gn / np.linalg.norm(gn, axis=1, keepdims=True) * 127)
    r = np.hypot(X, Y).ravel()
    path = np.clip(1.6 - np.abs(X.ravel()) / 2.2, 0, 1) * (Y.ravel() > 0)
    floor["c"][:, 0] = np.clip(np.maximum(1.25 - np.maximum(r - 6, 0) / 3, path), 0, 1) * 255
    floor["c"][:, 1] = np.clip(1.5 - np.maximum(r - 9, 0) / 5, 0, 1) * 255
    k = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)[None]).ravel()
    tri = np.stack([k, k + n, k + n + 1, k, k + n + 1, k + 1], 1)
    box = [-HALF - 2, -HALF - 2, HALF + 2, HALF + 3]
    probe = dict(x=-HALF - 1, y=-HALF - 1, d=1.5, nx=21, ny=22, z0=.55, z1=1.65)
    solids = [[c[0], c[1], s[0] / 2, s[1] / 2, a, *([1] if hard == 2 else [])] for c, s, a, _, _, hard in BOXES if hard] + [[*TREE, .34]]
    head = lambda at: dict(stone=dict(verts=len(P), count=int(I.size), chunks=chunks, v=at["sv"], i=at["si"]),
                           floor=dict(verts=len(G), count=int(tri.size), chunks=[[0, int(tri.size), [-size, -size, -1, size, size, 1]]], box=box, layers=[L["cobble"], L["earth"], L["grass"]], v=at["fv"], i=at["fi"]),
                           height=dict(x=-size, y=-size, d=d, nx=n, ny=n, at=at["h"]), solids=solids, probe=probe)
    binary(out / "place.bin", b"ASHP", head, dict(sv=stone, si=I.astype("<u4"), fv=floor, fi=tri.astype("<u4"), h=H.astype("<f4")))

    # ---- plants
    g = np.random.default_rng(5)
    meshes, groups, parts = [], [], {}

    def plant(name, verts, tris, spots, **more):
        i = len(meshes)
        parts[f"v{i}"], parts[f"i{i}"], parts[f"s{i}"] = verts.astype("<f4"), tris.astype("<u4"), spots.astype("<f4")
        meshes.append((len(verts), tris.size))
        groups.append((name, len(spots), more))

    def spot(x, y, size, tall=1., sway=1., shade=(.7, .7, .7), sun=1., z=None):
        a = g.random() * 2 * np.pi
        return [x, y, ground_at(x, y) if z is None else z, size, np.cos(a), np.sin(a), tall, sway, *shade, sun]

    def cards(at, wide, tall, flat=0.):
        V, F = [], []
        for x, y, z, a, b in at:
            s, u = np.array([np.cos(a), np.sin(a), 0]) * wide / 2, np.array([-np.sin(a) * np.sin(b), np.cos(a) * np.sin(b), np.cos(b)]) * tall
            nrm = np.cross(s, u)
            nrm = nrm / np.linalg.norm(nrm) * (1 - flat) + np.array([0, 0, 1]) * flat
            c = np.array([x, y, z])
            F += [[len(V) + j for j in t] for t in ((0, 1, 2), (0, 2, 3))]
            V += [[*(c - s), *nrm, 0, 0], [*(c + s), *nrm, 1, 0], [*(c + s + u), *nrm, 1, 1], [*(c - s + u), *nrm, 0, 1]]
        return np.array(V), np.array(F)

    V, F = cards([(g.normal(0, .10), g.normal(0, .10), -.02, a, g.normal(0, .15)) for a in np.linspace(0, np.pi, 5, False)], .42, .34, .5)
    S = []
    while len(S) < 5200:
        x, y = g.uniform(-HALF - 14, HALF + 14, 2)
        if np.hypot(x, y) > 9 + g.random() * 3 and not (abs(x) < 3.4 and y > 0) and not any(abs(x - b[0][0]) < b[1][0] / 2 + .12 and abs(y - b[0][1]) < b[1][1] / 2 + .12 for b in BOXES):
            S.append(spot(x, y, g.uniform(.55, 1.15), shade=np.array([.72, .74, .66]) * g.uniform(.8, 1.15)))
    S = np.array(S)
    E, seen = light(np.c_[S[:, :2], S[:, 2] + .2], np.tile([0, 0, 1.], (len(S), 1)), "day", 24)
    S[:, 11] = seen
    plant("grass", V, F, S, tall=.34, radius=.4, layer=L["blade"], casts=False, stiff=1., through=.5, far=30, hue=[.95, 1., .85])

    def tube(a, b, ra, rb, sides=9):
        a, b = np.array(a, float), np.array(b, float)
        d_ = (b - a) / np.linalg.norm(b - a)
        s = np.cross(d_, [0, 1, 0] if abs(d_[1]) < .8 else [1, 0, 0])
        s /= np.linalg.norm(s)
        t = np.cross(d_, s)
        V, F = [], []
        for j, (c, rr) in enumerate(((a, ra), (b, rb))):
            for m in range(sides + 1):
                w = 2 * np.pi * m / sides
                o = s * np.cos(w) + t * np.sin(w)
                V.append([*(c + o * rr), *o, m / sides * 2, j * np.linalg.norm(b - a) * .5])
        for m in range(sides):
            F += [[m, m + 1, m + sides + 1], [m + 1, m + sides + 2, m + sides + 1]]
        return np.array(V), np.array(F)

    TV, TF, tips, cnt = [], [], [], 0

    def grow(a, way, long, thick, depth):
        nonlocal cnt
        b = a + way * long
        v, f = tube(a, b, thick, thick * .68)
        TV.append(v), TF.append(f + cnt)
        cnt += len(v)
        if depth < 2:
            tips.append(b)
        if depth:
            for _ in range(3 if depth > 1 else 4):
                w = way + g.normal(0, .55, 3) + [0, 0, .12]
                grow(b, w / np.linalg.norm(w), long * g.uniform(.62, .82), thick * .60, depth - 1)

    grow(np.array([0, 0, -.1]), np.array([.05, .03, 1.]), 1.9, .30, 4)
    plant("trunk", np.concatenate(TV), np.concatenate(TF), np.array([spot(*TREE, 1.)]), tall=5.5, radius=3.5, layer=L["bark"], casts=True, stiff=0., through=0., far=200, hue=[1, .95, .9])
    V, F = cards([(*(t + g.normal(0, .22, 3)), g.random() * 6.28, g.normal(0, .9)) for t in tips for _ in range(3)], .95, .95, .3)
    S = parts["s1"].copy()
    plant("leaves", V, F, S, tall=5.5, radius=3.5, layer=L["leaf"], casts=True, stiff=.5, through=.7, far=200, hue=[1., 1., .8])
    binary(out / "plants.bin", b"ASHG", lambda at: dict(meshes=[dict(verts=a, count=int(b), v=at[f"v{i}"], i=at[f"i{i}"]) for i, (a, b) in enumerate(meshes)],
                                                        groups=[dict(name=a, mesh=i, n=b, spots=at[f"s{i}"], **m) for i, (a, b, m) in enumerate(groups)]), parts)

    # ---- the light of every hour
    q = 256
    gx, gy = np.meshgrid(box[0] + (np.arange(q) + .5) / q * (box[2] - box[0]), box[1] + (np.arange(q) + .5) / q * (box[3] - box[1]))
    F = np.stack([gx, gy, ground_at(gx, gy)], -1).reshape(-1, 3)
    px, py = probe["x"] + np.arange(probe["nx"]) * probe["d"], probe["y"] + np.arange(probe["ny"]) * probe["d"]
    Q = np.array([[x, y, ground_at(x, y) + z] for z in (probe["z0"], probe["z1"]) for x in px for y in py])
    sides = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1.]])
    for hour, scale, power, colour in (("day", 1.6, 1.9, (1., .88, .72)), ("night", 1.3, .50, (.56, .72, 1.))):
        E, S = light(P, N, hour)
        Ef, Sf = light(F, np.tile([0, 0, 1.], (len(F), 1)), hour, 48)
        k = stored(Ef, Sf, scale).reshape(q, q, 4) / 255.
        k = cv2.GaussianBlur(k.astype("f4"), (0, 0), 1.2)
        cv2.imwrite(str(out / f"{hour}.webp"), cv2.cvtColor(np.round(k * 255).astype("u1"), cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 101])
        A = [stored(*light(Q, np.tile(s, (len(Q), 1)), hour, 48), scale) for s in sides]
        sun = np.array(SUN[hour]) / np.linalg.norm(SUN[hour])
        near = np.round(255 * ~hidden(Q, np.tile(sun, (len(Q), 1)))).astype("u1")
        binary(out / f"{hour}.bin", b"ASHL", lambda at: dict(verts=len(P), scale=scale, sunPower=power, sun=sun.tolist(), sunColor=colour, probes=at["probes"], probeBytes=len(Q) * 19),
               dict(stone=stored(E, S, scale), probes=np.concatenate([a[:, :3] for a in A] + [near[:, None]], 1)))
    torch = lambda p, w, h: dict(at=[p[0], p[1], p[2]], width=w, height=h)
    fires = [torch(p, .22, .55) for p in LAMPS] + [torch(BRAZIER, .50, .95)]
    fires = [dict(f, seed=i * 3.7, embers=12 if i == 4 else 0) for i, f in enumerate(fires)]
    lamp = lambda k: [dict(at=[p[0], p[1], p[2] + .3], power=(2.4 if i < 4 else 3.4) * k, color=FIRE.tolist(), radius=.14, seed=i) for i, p in enumerate(LAMPS + [BRAZIER])]
    day = dict(horizon=[.74, .70, .64], zenith=[.20, .40, .64], ambient=.30, fog=.0005, clouds=0, stars=0, wind=[.5, .3, 0], beam=.1, glare=.06, damp=.12, grade=[1.35, .55, .34, 1.12], lamps=lamp(.12), fires=fires)
    night = dict(horizon=[.115, .165, .255], zenith=[.020, .036, .085], ambient=.085, fog=.008, clouds=0, stars=.8, wind=[.7, .4, 0], beam=.3, glare=.3, damp=.62, grade=[2.1, .85, .32, .92], lamps=lamp(1.), fires=fires)
    (out / "world.json").write_text(json.dumps(dict(layers=len(NAMES), names=NAMES, hours=dict(day=day, night=night))))
    print(f"{len(P)} points of stone, {len(G)} of ground, {sum(b for _, b, _ in groups)} plants, light for day and night")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "world")
