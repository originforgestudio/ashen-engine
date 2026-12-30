# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Grows separate strands over hair that was modelled as one solid shape.

The strands follow the carved locks, take their colour from the painted hair beneath them, and move with the head.
The idea is from mesh-2-hair (https://github.com/vibegameengine/mesh-2-hair, MIT). The code is our own.

python3 hair.py person.glb out.glb --material Hair
python3 hair.py person.glb out.glb --mask hair.png      a picture laid out like the paint, white where there is hair
"""
import numpy as np
from scipy.spatial import cKDTree

from person import Person, options, unit

STEPS = 7


def chosen(p, material=None, mask=None):
    """Which triangles are hair."""
    if mask:
        import cv2
        im = cv2.imread(mask, cv2.IMREAD_GRAYSCALE)
        if im is None:
            raise SystemExit(f"Can't read {mask}")
        h, w = im.shape
        u = p.U[p.T].mean(1) % 1
        return im[np.minimum((u[:, 1] * h).astype(int), h - 1), np.minimum((u[:, 0] * w).astype(int), w - 1)] > 127
    names = [p.j.get("materials", [{}])[q["material"]].get("name", "") if "material" in q else "" for q in p.mesh["primitives"]]
    if material not in names:
        raise SystemExit(f"No part has a material called {material}. There are: {', '.join(names)}")
    return np.isin(p.part, [i for i, n in enumerate(names) if n == material])


def average(tree, at, k, reach):
    d, i = tree.query(at, k)
    return i, np.exp(-(d / reach) ** 2)


def locks(S, N, tree, crown, size):
    """The way the hair runs: along a lock the surface bends least. Where it is plain, down and away from the crown."""
    k = min(48, len(S))
    i, w = average(tree, S, k, .007 * size)
    dp, dn = S[i] - S[:, None], N[i] - N[:, None]
    w = w * ((N[i] * N[:, None]).sum(2) > 0)
    a = np.cross(N, [0, 1, 0.])
    a = np.where(np.linalg.norm(a, axis=1, keepdims=True) < 1e-3, [1, 0, 0], a)
    a = unit(a)
    b = np.cross(N, a)
    X = np.stack([(dp * a[:, None]).sum(2), (dp * b[:, None]).sum(2)], 2)
    G = np.einsum("nki,nkj,nk->nij", X, X, w) + np.eye(2) * 1e-9
    H = np.linalg.solve(G, np.einsum("nki,nkj,nk->nij", X, dn, w))
    ev, vc = np.linalg.eigh(np.einsum("nij,nkj->nik", H, H))
    sure, bend = (ev[:, 1] - ev[:, 0]) / (ev[:, 1] + ev[:, 0] + 1e-9), np.sqrt(np.maximum(ev[:, 1], 0))
    D = vc[:, :1, 0] * a + vc[:, 1:, 0] * b
    away = S - crown
    away[:, 1] = 0
    pull = unit(away) * .35 + [0, -1, 0]
    pull = unit(pull - N * (pull * N).sum(1, keepdims=True))
    M = np.einsum("ni,nj->nij", D, D) * (sure * bend / max(np.median(bend), 1e-9))[:, None, None]
    M += .22 * np.einsum("ni,nj->nij", pull, pull)
    for reach in (.009, .012):
        i, w = average(tree, S, min(60, len(S)), reach * size)
        w = w * ((N[i] * N[:, None]).sum(2) > .2)
        M = np.einsum("nkij,nk->nij", M[i], w) / w.sum(1)[:, None, None]
    D = np.linalg.eigh(M)[1][:, :, 2]
    D = unit(D - N * (D * N).sum(1, keepdims=True))
    return D * np.where((D * pull).sum(1) < 0, -1, 1)[:, None]


def grow(p, hair, count=12000, length=.085, thick=.00072, seed=11):
    g, size, T = np.random.default_rng(seed), p.size, p.T[hair]
    if not len(T):
        raise SystemExit("Nothing here is marked as hair")
    area = np.linalg.norm(np.cross(p.P[T[:, 1]] - p.P[T[:, 0]], p.P[T[:, 2]] - p.P[T[:, 0]]), axis=1)
    # points spread evenly over the hair
    k = g.choice(len(T), 26000, p=area / area.sum())
    u, v = g.random((2, len(k)))
    u, v = np.where(u + v > 1, 1 - u, u), np.where(u + v > 1, 1 - v, v)
    B = np.stack([1 - u - v, u, v], 1)[..., None]
    S, N = (p.P[T[k]] * B).sum(1), unit((p.N[T[k]] * B).sum(1))
    tree, crown = cKDTree(S), S[S[:, 1].argmax()]
    F = locks(S, N, tree, crown, size)
    # a softer hull above the locks, so that strands bridge the grooves instead of running down into them
    i, w = average(tree, S, 90, .010 * size)
    w = w * ((N[i] * N[:, None]).sum(2) > -.1)
    M = unit((N[i] * w[..., None]).sum(1))
    h = np.where(w > .05, ((S[i] - S[:, None]) * M[:, None]).sum(2), 0)
    h = np.clip(np.percentile(h, 84, axis=1), 0, .013 * size)
    H = S + M * ((h[i] * w).sum(1) / w.sum(1))[:, None]
    # walk every strand down over that hull
    r = g.choice(len(S), count, replace=count > len(S))
    at, way = S[r].copy(), F[r].copy()
    long = np.clip(g.normal(length, length * .35, count), length * .35, length * 1.9) * size
    loose, layer = g.random(count) < .10, np.where(g.random(count) < .75, g.uniform(.55, 1, count), g.uniform(0, .4, count))[:, None]
    phase, wave = g.random((count, 2)) * 6.28, np.where(loose, .0045, .0022) * g.random(count) * size
    C, out, along, keep = [], [], [], np.full(count, STEPS + 1)
    for s in range(STEPS + 1):
        d, i = tree.query(at, 10)
        w = 1 / (d + .0012 * size) ** 2
        w /= w.sum(1, keepdims=True)
        n = unit(((N[i] * (1 - layer[:, None]) + M[i] * layer[:, None]) * w[..., None]).sum(1))
        on = ((S[i] * (1 - layer[:, None]) + H[i] * layer[:, None]) * w[..., None]).sum(1)
        keep = np.where((d[:, 0] > .020 * size) & (keep > s), s, keep)
        a = s / STEPS
        at = at + n * ((on - at) * n).sum(1, keepdims=True)
        f = (F[i] * w[..., None]).sum(1)
        f = .55 * way + .45 * f * np.where((f * way).sum(1) < 0, -1, 1)[:, None]
        way = unit(f - n * (f * n).sum(1, keepdims=True))
        lift = (.0004 + np.where(loose, .015, .0025) * a ** 1.5 * (.4 + .6 * np.abs(np.cos(phase[:, 0] * 3)))) * size
        C.append(at + n * lift[:, None] + np.cross(n, way) * (wave * np.sin(phase[:, 1] + a * long / size * 89) * a)[:, None])
        out.append(n)
        along.append(way)
        at = at + way * (long / STEPS)[:, None]
    ok = keep > 4
    C, out, along = (np.stack(q, 1)[ok] for q in (C, out, along))
    r, keep, n = r[ok], keep[ok], int(ok.sum())
    # every strand is a thin ribbon, turned about its own length so that some always face the eye
    a = np.linspace(0, 1, STEPS + 1)[None]
    turn = g.normal(0, .75, n)[:, None] + (a - .5) * g.normal(0, 1.2, n)[:, None]
    side = np.cross(out, along)
    across = side * np.cos(turn)[..., None] + out * np.sin(turn)[..., None]
    end = np.clip(keep - 1, 1, STEPS)[:, None]
    half = thick / 2 * size * g.uniform(.7, 1.35, n)[:, None] * np.clip(a / .10, .15, 1) * np.sqrt(np.clip(1 - a * STEPS / end, 0, 1))
    P = np.stack([C - across * half[..., None], C + across * half[..., None]], 2).reshape(-1, 3)
    L = unit(out + side * g.normal(0, .35, n)[:, None, None] + along * g.normal(0, .12, n)[:, None, None])
    first = np.arange(n)[:, None, None] * 2 * (STEPS + 1) + np.arange(STEPS)[None, :, None] * 2
    I = (first + np.array([0, 1, 2, 2, 1, 3]))[np.arange(STEPS)[None] < end].reshape(-1, 3)
    # the front of every ribbon looks outwards, or programs would light it from the wrong side
    front, L = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), np.repeat(L, 2, 1).reshape(-1, 3)
    I = np.where((front * L[I].sum(1)).sum(1)[:, None] < 0, I[:, [0, 2, 1]], I)
    # bending from the hair beneath, colour from one spot of it, and how freely each point may swing
    used = np.unique(T)
    under = used[cKDTree(p.P[used]).query(C.reshape(-1, 3))[1]]
    U = np.repeat((p.U[T[k[r]]] * B[r]).sum(1), 2 * (STEPS + 1), 0)
    return P, L, I, p.D[np.repeat(under, 2)], U, np.repeat(np.repeat(a ** 1.5, n, 0), 2, 1).ravel(), n


if __name__ == "__main__":
    o = options(__doc__)
    q = o.add_mutually_exclusive_group(required=True)
    q.add_argument("--material", help="the material the hair is made of")
    q.add_argument("--mask", help="a picture that is white where the paint shows hair")
    o.add_argument("--count", type=int, default=12000, help="how many strands (12000)")
    o.add_argument("--length", type=float, default=.085, help="how long, in metres (0.085)")
    o.add_argument("--seed", type=int, default=11)
    o = o.parse_args()
    p = Person(o.source, o.mesh, o.bone)
    hair = chosen(p, o.material, o.mask)
    P, N, I, D, U, sway, n = grow(p, hair, o.count, o.length, seed=o.seed)
    old = p.mesh["primitives"][int(np.bincount(p.part[hair]).argmax())].get("material")
    look = dict(p.j["materials"][old]) if old is not None else {}
    look.pop("normalTexture", None)   # its bumps belong to the solid shape
    look.update(name="Hair strands", doubleSided=True)
    p.grow(P, N, I, D, p.paint(**look), U, {"_SWAY": sway})
    print(f"{n} strands, {len(I)} triangles")
    p.save(o.result)
