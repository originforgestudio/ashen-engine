# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Writes a made-up person to try the tools on, built from simple shapes alone.

It is rigged the plain way, by how near each point lies to a bone, so it has the faults the tools mend: arms that pull on the
neck, and a skirt that tears in a stride.  python3 make_test_person.py person.glb
"""
import json
import struct
import sys

import numpy as np

BONES = dict(hips=(None, (0, .95, 0)), spine=("hips", (0, 1.1, 0)), chest=("spine", (0, 1.28, 0)), neck=("chest", (0, 1.47, 0)),
             head=("neck", (0, 1.56, .01)), jaw=("head", (0, 1.60, .02)))
for s, x in (("L", 1), ("R", -1)):
    BONES.update({f"upper_arm_{s}": ("chest", (x * .17, 1.42, 0)), f"forearm_{s}": (f"upper_arm_{s}", (x * .45, 1.42, 0)),
                  f"hand_{s}": (f"forearm_{s}", (x * .69, 1.42, 0)), f"thigh_{s}": ("hips", (x * .09, .92, 0)),
                  f"shin_{s}": (f"thigh_{s}", (x * .09, .5, 0)), f"foot_{s}": (f"shin_{s}", (x * .09, .08, 0))})
NAMES = list(BONES)
J = np.array([BONES[n][1] for n in NAMES], float)
PARENT = [NAMES.index(BONES[n][0]) if BONES[n][0] else -1 for n in NAMES]


def rod(X, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    t = np.clip(((X - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(X - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)


def egg(X, c, r):
    q = (X - np.array(c)) / np.array(r)
    l = np.linalg.norm(q, axis=-1)
    return (l - 1) * min(r)


def melt(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def body(X):
    d = melt(rod(X, (0, 1.0, 0), (0, 1.33, 0), .115, .125), egg(X, (0, 1.69, .01), (.078, .115, .095)), .02)
    d = melt(d, rod(X, (0, 1.40, 0), (0, 1.60, .01), .055, .05), .03)
    for x in (1, -1):
        d = melt(d, rod(X, (x * .10, 1.40, 0), (x * .45, 1.42, 0), .055, .042), .04)
        d = melt(d, rod(X, (x * .45, 1.42, 0), (x * .70, 1.42, 0), .042, .028), .02)
        d = melt(d, egg(X, (x * .765, 1.42, 0), (.095, .021, .042)), .015)
        d = melt(d, rod(X, (x * .09, .92, 0), (x * .09, .08, 0), .075, .045), .02)
        d = melt(d, rod(X, (x * .09, .05, -.02), (x * .09, .04, .13), .045, .03), .02)
    # a skirt from the waist to below the knee
    r, y = np.hypot(X[..., 0], X[..., 2] * 1.15), X[..., 1]
    skirt = np.maximum(np.abs(r - (.135 + (1.02 - y) * .16)) - .012, np.maximum(y - 1.02, .38 - y))
    return melt(d, skirt, .015)


def hair(X):
    turn = np.arctan2(X[..., 0], X[..., 2] - .01)
    cap = egg(X, (0, 1.70, -.005), (.092, .122, .108)) + .004 * np.cos(turn * 14)   # carved locks
    long = rod(X, (0, 1.68, -.05), (0, 1.46, -.075), .075, .055) + .004 * np.cos(X[..., 0] * 260)
    face = egg(X, (0, 1.655, .12), (.062, .085, .10))
    return np.maximum(melt(cap, long, .02), -face)


def surface(f, low, high, step):
    """The surface where f is zero, as squares turned into triangles (naive surface nets)."""
    axes = [np.arange(a, b, step) for a, b in zip(low, high)]
    X = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    V = f(X)
    inside, n = V < 0, np.array(V.shape) - 1
    total, count = np.zeros((*n, 3)), np.zeros(n)
    corner = lambda o: tuple(slice(o[k], o[k] + n[k]) for k in range(3))
    ends = [(np.array(o), k) for k in range(3) for o in np.ndindex(2, 2, 2) if not o[k]]
    for o, k in ends:
        q = o + np.eye(3, dtype=int)[k]
        a, b = V[corner(o)], V[corner(q)]
        cross = (a < 0) != (b < 0)
        t = np.where(cross, a / np.where(cross, a - b, 1), 0)
        total += np.where(cross[..., None], o + t[..., None] * np.eye(3)[k], 0)
        count += cross
    cell = count > 0
    number = np.full(n, -1)
    number[cell] = np.arange(cell.sum())
    P = (np.argwhere(cell) + total[cell] / count[cell][:, None]) * step + np.array(low)
    T = []
    for k in range(3):
        u, v = (k + 1) % 3, (k + 2) % 3
        e = np.eye(3, dtype=int)
        at = np.argwhere(inside[tuple(slice(None, -1) if a == k else slice(None) for a in range(3))] !=
                         inside[tuple(slice(1, None) if a == k else slice(None) for a in range(3))])
        at = at[(at[:, u] > 0) & (at[:, v] > 0) & (at[:, u] < n[u]) & (at[:, v] < n[v])]
        a, b, c, d = (number[tuple((at - o).T)] for o in (e[u] + e[v], e[v], 0 * e[0], e[u]))
        flip = ~inside[tuple(at.T)]
        for x, y, z in ((a, b, c), (a, c, d)):
            T.append(np.where(flip[:, None], np.stack([x, z, y], 1), np.stack([x, y, z], 1)))
    e = 1e-3
    N = np.stack([f(P + e * np.eye(3)[k]) - f(P - e * np.eye(3)[k]) for k in range(3)], 1)
    return P, N / np.linalg.norm(N, axis=1, keepdims=True), np.concatenate(T)


def near(P):
    """Bending from nothing but nearness to each bone, as a careless rig has it."""
    W = np.zeros((len(P), len(NAMES)))
    for i, n in enumerate(NAMES):
        kids = [J[k] for k, p in enumerate(PARENT) if p == i and NAMES[k] != "jaw"]
        end = np.mean(kids, 0) if kids else J[i] + ([0, .2, 0] if n == "head" else [0, 0, .06] if n in ("jaw",) else
                                                    [np.sign(J[i][0]) * .1, 0, 0] if n.startswith("hand") else [0, 0, .1])
        W[:, i] = 1 / np.maximum(rod(P, J[i], end, 0, 0), .01) ** 3
    W[:, NAMES.index("jaw")] = 0
    order = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, order, 1)
    return order.astype("u1"), (w / w.sum(1, keepdims=True)).astype("f4")


def write(path):
    j = dict(asset=dict(version="2.0", generator="Character Tools: a made-up test person"), scene=0, scenes=[dict(nodes=[0])],
             nodes=[dict(name="Test person", children=[1, 2])], meshes=[dict(name="Test person", primitives=[])], skins=[],
             materials=[dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[*c, 1.], metallicFactor=0., roughnessFactor=r))
                        for n, c, r in (("Body", (.55, .36, .27), .6), ("Hair", (.10, .045, .02), .5))], accessors=[], bufferViews=[])
    blob = bytearray()

    def add(v, kind, code, form, target=None):
        v = np.ascontiguousarray(np.asarray(v, kind))
        blob.extend(b"\0" * (-len(blob) % 4))
        j["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=v.nbytes, **(dict(target=target) if target else {})))
        blob.extend(v.tobytes())
        a = dict(bufferView=len(j["bufferViews"]) - 1, componentType=code, count=len(v), type=form)
        if form == "VEC3":
            a.update(min=v.min(0).tolist(), max=v.max(0).tolist())
        j["accessors"].append(a)
        return len(j["accessors"]) - 1

    for m, (f, low, high, step) in enumerate(((body, (-.88, -.02, -.32), (.88, 1.84, .32), .0105), (hair, (-.13, 1.36, -.17), (.13, 1.86, .13), .0055))):
        P, N, T = surface(f, low, high, step)
        i, w = near(P)
        U = np.stack([np.arctan2(P[:, 0], P[:, 2]) / (2 * np.pi) + .5, 1 - P[:, 1] / 1.9], 1)
        j["meshes"][0]["primitives"].append(dict(material=m, attributes=dict(
            POSITION=add(P, "<f4", 5126, "VEC3", 34962), NORMAL=add(N, "<f4", 5126, "VEC3", 34962), TEXCOORD_0=add(U, "<f4", 5126, "VEC2", 34962),
            JOINTS_0=add(i, "u1", 5121, "VEC4", 34962), WEIGHTS_0=add(w, "<f4", 5126, "VEC4", 34962)),
            indices=add(T.reshape(-1, 1), "<u4", 5125, "SCALAR", 34963)))
        print(j["materials"][m]["name"], len(P), "points", len(T), "triangles")
    j["nodes"].append(dict(name="Test person", mesh=0, skin=0))
    for k, n in enumerate(NAMES):
        p = PARENT[k]
        q = dict(name=n, translation=(J[k] - (J[p] if p >= 0 else 0)).tolist())
        kids = [2 + i for i, a in enumerate(PARENT) if a == k]
        j["nodes"].append({**q, **(dict(children=kids) if kids else {})})
    M = np.tile(np.eye(4), (len(NAMES), 1, 1))
    M[:, :3, 3] = -J
    j["skins"].append(dict(joints=[2 + k for k in range(len(NAMES))], skeleton=2, inverseBindMatrices=add(M.transpose(0, 2, 1).reshape(-1, 16), "<f4", 5126, "MAT4")))
    blob.extend(b"\0" * (-len(blob) % 4))
    j["buffers"] = [dict(byteLength=len(blob))]
    text = json.dumps(j).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0") + blob)


if __name__ == "__main__":
    write(sys.argv[1] if len(sys.argv) > 1 else "person.glb")
