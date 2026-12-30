# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Puts teeth, gums, a tongue and the dark of the mouth behind lips that can part.

The upper row belongs to the head, the lower row and the tongue to the jaw. The lips must already be cut open and follow the jaw.
python3 mouth.py person.glb out.glb --at 0 1.55 .09      where the lips meet, in the middle and at the front, in metres
"""
import numpy as np

from person import Person, options, unit

LOOKS = {"Enamel": ((.70, .63, .50), .3), "Enamel, further back": ((.50, .43, .32), .3), "Gums": ((.30, .085, .075), .42),
         "Dark of the mouth": ((.05, .014, .012), .8), "Tongue": ((.56, .17, .15), .34)}


class Part:
    def __init__(self):
        self.P, self.N, self.T = [], [], []

    def sheet(self, P, N):
        """A grid of points, rows by columns, whose faces look the way the normals do."""
        P, N = np.asarray(P, float), unit(np.asarray(N, float))
        r, c = P.shape[:2]
        i = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)[None]).ravel()
        T = np.concatenate([np.stack([i, i + 1, i + c], 1), np.stack([i + 1, i + c + 1, i + c], 1)])
        P, N = P.reshape(-1, 3), N.reshape(-1, 3)
        f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        T = np.where((f * N[T].sum(1)).sum(1)[:, None] < 0, T[:, [0, 2, 1]], T)
        self.T.append(T + sum(map(len, self.P)))
        self.P.append(P)
        self.N.append(N)


def row(up, bend):
    """One row of teeth, measured in metres for a mouth 54 mm wide. x to the side, y up, z back into the mouth."""
    out = {n: Part() for n in LOOKS}
    arch = lambda x: .0095 + (0 if up > 0 else .0022) + x * x * max(bend, 26) * .95 + 4e4 * x ** 4
    slope = lambda x: (arch(x + 1e-4) - arch(x - 1e-4)) / 2e-4
    wide = (.0084, .0066, .0074, .0066, .0062) if up > 0 else (.0054, .0058, .0066, .0066, .0064)
    tall = (.0098, .0088, .0098, .0082, .0076) if up > 0 else (.0080, .0082, .0092, .0080, .0074)
    edge = -.0066 if up > 0 else -.0022
    for side in (1, -1):
        x = .0001
        for n, w in enumerate(wide):
            a, gone = x, 0
            while gone < w:   # along the arch, not across it, so that those at the side stand edge on
                gone, x = gone + 1e-4 * np.hypot(1, slope(x)), x + 1e-4
            u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 7))
            X = (a + x) / 2 + u * (x - a) / 2 * (1 - .16 * v * v - .10 * np.maximum(0, .18 - v) / .18)
            round_, s = (1 - u ** 4) * .0009 * np.sin(np.pi * (.2 + .7 * v)), slope(X)
            l, point = np.hypot(1, s), {1: -.0005, 2: .0007}.get(n, 0)
            y = edge + up * (v * tall[n] + .0006 * u ** 4 * (1 - np.minimum(1, v * 4)) - point * (1 - v) * (1 - u * u))
            tooth = out["Enamel" if n < 3 else "Enamel, further back"]
            tooth.sheet(np.stack([side * (X + s / l * round_), y, arch(X) - round_ / l], 2),
                        np.stack([side * (s / l * .8 + u * .35), -up * (.25 - .3 * v), -1 / l], 2))
            X, deep = np.meshgrid((a + x) / 2 + np.linspace(-1, 1, 7) * (x - a) / 2 * .9, (0, .0032))
            tooth.sheet(np.stack([side * X, edge + up * (.0002 + deep * .25), arch(X) + deep], 2),
                        np.broadcast_to([0, -up, -.3], (*X.shape, 3)))
            x += .00008
    x, v = np.meshgrid(np.linspace(-.0225, .0225, 21), np.linspace(0, 1, 4))
    out["Gums"].sheet(np.stack([x, edge + up * (.0074 + v * .010 + .0007 * np.cos(x * 850)),
                                arch(np.abs(x)) - .0008 - .0010 * np.sin(v * 3.1) + .002 * v], 2), np.stack([x * 20, 0 * x, 0 * x - 1], 2))
    a, b = np.meshgrid(np.linspace(-.5, .5, 19) * np.pi * .98 + np.pi / 2, np.linspace(*((-.95, 1.5) if up > 0 else (-1.5, .1)), 11))
    X, Y, Z = np.cos(a) * np.cos(b), np.sin(b), np.sin(a) * np.cos(b)
    out["Dark of the mouth"].sheet(np.stack([X * (.0262 if up > 0 else .0248), -.002 + Y * .027, .021 + Z * .036], 2), -np.stack([X, Y, Z], 2))
    if up < 0:
        a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 15), np.linspace(-np.pi / 2, np.pi / 2, 13))
        X, Y, Z = np.cos(a) * np.cos(b), np.sin(a) * np.cos(b), np.sin(b)
        top = np.maximum(0, Y)
        out["Tongue"].sheet(np.stack([X * .0150, -.0082 + Y * .0062 + .0020 * (Z + .4) * top - .0016 * top * np.exp(-X * X * 40), .0325 + Z * .0185], 2),
                            np.stack([X * .5, Y, Z * .5], 2))
    return {n: (np.concatenate(q.P), np.concatenate(q.N), np.concatenate(q.T)) for n, q in out.items() if q.P}


def fill(p, at, half=.027, bend=26.):
    looks, count = {}, 0
    for bone, up in (("head", 1), ("jaw", -1)):
        D = np.zeros(len(p.names))
        D[p.bone(bone)] = 1
        for name, (P, N, T) in row(up, bend).items():
            if name not in looks:
                colour, rough = LOOKS[name]
                looks[name] = p.paint(name=name, doubleSided=name.startswith("Dark"),
                                      pbrMetallicRoughness=dict(baseColorFactor=[*colour, 1.], metallicFactor=0., roughnessFactor=rough))
            P = np.asarray(at) + P * [1, 1, -1] * (half / .027)
            p.grow(P, N * [1, 1, -1], T[:, [0, 2, 1]], np.tile(D, (len(P), 1)), looks[name])
            count += len(T)
    return count


if __name__ == "__main__":
    o = options(__doc__)
    o.add_argument("--at", type=float, nargs=3, required=True, metavar=("X", "Y", "Z"), help="where the lips meet, in the middle and at the front")
    o.add_argument("--half", type=float, default=.027, help="half the width of the mouth, in metres (0.027)")
    o.add_argument("--bend", type=float, default=26., help="how strongly the lips curve round the teeth: depth = bend * x * x (26)")
    o = o.parse_args()
    p = Person(o.source, o.mesh, o.bone)
    print(fill(p, o.at, o.half, o.bend), "triangles of teeth, gums and tongue")
    p.save(o.result)
