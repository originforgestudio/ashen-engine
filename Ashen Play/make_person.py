# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Turns a rigged character (.glb) into the four files the engine reads, with movements made by moves.py.

python3 make_person.py person.glb world/person              writes person.bin, person_c.webp (colour), person_n.webp (bumps), person_r.webp (roughness, metal)
python3 make_person.py person.glb world/person --bone uarm_l=MyArm --cloth 1.0 .4      cloth hangs looser from this height down to that one
"""
import json
import pathlib
import struct
import sys

import cv2
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "Character Tools"))
import person as reader  # noqa: E402
from moves import BONES, all_moves  # noqa: E402

side = lambda part, l, r: {part + "_l": [n.format(*l) for n in _names[part]], part + "_r": [n.format(*r) for n in _names[part]]}
_names = {   # {0}: l or r, {1}: left or right
    "uarm": ["upperarm{0}", "{1}arm", "{1}upperarm", "{0}upperarm", "armupper{0}"], "farm": ["forearm{0}", "lowerarm{0}", "{1}forearm", "{1}lowerarm", "{0}forearm"],
    "hand": ["hand{0}", "{1}hand", "{0}hand", "wrist{0}"], "thigh": ["thigh{0}", "{1}upleg", "{1}upperleg", "upperleg{0}", "{0}thigh", "{1}thigh"],
    "shin": ["shin{0}", "calf{0}", "{1}leg", "{1}lowerleg", "lowerleg{0}", "{0}calf"], "foot": ["foot{0}", "{1}foot", "{0}foot", "ankle{0}"]}
for _p in _names:
    reader.NAMES.update(side(_p, ("l", "left"), ("r", "right")))
reader.NAMES.update(hips=["hips", "pelvis", "hip"], spine=["spine", "spine01", "spine1", "abdomen"])
turn = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)   # y up, facing +z  ->  z up, facing -y


def skeleton(p):
    """The 23 joints, and which of them each bone of the file goes to."""
    main = {"hips": "hips", "spine": "spine", "chest": "chest", "neck": "neck", "head": "head", "jaw": "jaw"}
    main.update({part + s: f"{part}_{s.lower()}" for part in _names for s in "LR"})
    at = {k: p.bone(w, need=k not in ("jaw", "neck")) for k, w in main.items()}
    J, own = np.zeros((23, 3)), {}
    for k, b in at.items():
        if b is not None:
            J[BONES.index(k)] = turn(p.J[b])
            own.setdefault(b, BONES.index(k))
    i = BONES.index
    if at["neck"] is None:
        J[i("neck")] = J[i("chest")] * .3 + J[i("head")] * .7
    if at["jaw"] is None:
        J[i("jaw")] = J[i("head")] + [0, -.02, .04]
    J[i("cloakA")], J[i("cloakB")] = J[i("chest")] + [0, .08, .10], J[i("hips")] + [0, .14, 0]
    J[i("sleeveL")], J[i("sleeveR")] = J[i("handL")], J[i("handR")]
    to = np.zeros(len(p.names), int)   # fingers go to the hand, twist bones to their arm: always the nearest known bone above
    for b in range(len(p.names)):
        a = b
        while a >= 0 and a not in own:
            a = p.parent[a]
        to[b] = own.get(a, i("hips"))
    return J, to


def grips(P, W, J):
    """How each hand closes: e1 along the fingers, e3 out of the palm, thumb. Reads the shape of the hand itself."""
    out = {}
    for s, x in (("L", 1), ("R", -1)):
        h, f = BONES.index("hand" + s), BONES.index("farm" + s)
        d = P[W[:, h] > .6] - J[h]
        if len(d) < 8:
            raise SystemExit(f"Hand {s} has too few points that belong to it")
        axes = np.linalg.svd(d - d.mean(0), full_matrices=False)[2]
        e1 = axes[0] * np.sign(axes[0] @ (J[h] - J[f]) or 1)
        e3 = axes[2] * np.sign(axes[2] @ np.array([-x * .8, 0, -1.]) or 1)      # palms look down, or at the body
        e2 = np.cross(e3, e1)
        long = float((d @ e1).max())
        start = long * .5
        angle = float(np.clip((long - start) / .0325, 2.5, 3.9))
        round_ = (long - start) / angle
        flat = (d @ e1 > start * .7) & (d @ e1 < start * 1.15)
        out[s] = dict(e1=e1.tolist(), e2=e2.tolist(), e3=e3.tolist(), thumb=(e2 if e2[1] < 0 else -e2).tolist(), u0=start, L=long, R=round_, angle=angle,
                      at=(e1 * start + e3 * round_).tolist(), mid=float((d @ e3)[flat].mean()) if flat.any() else 0.)
    return out


def paint(p, size=512):
    """One picture for the whole person: every material gets a strip of it. Gives the three pictures and the new places in them."""
    mats, U = p.j.get("materials", []), p.U.copy()
    used = sorted({q.get("material", -1) for q in p.mesh["primitives"]})
    n = 1 << int(np.ceil(np.log2(max(len(used), 1))))
    C, N, R = np.full((size, size * n, 3), 200, "u1"), np.full((size, size * n, 3), (128, 128, 255), "u1"), np.full((size, size * n, 3), (255, 200, 0), "u1")

    def picture(ref, srgb=True):
        if ref is None:
            return None
        im = p.j["images"][p.j["textures"][ref["index"]]["source"]]
        if "bufferView" not in im:
            raise SystemExit("Pictures have to be inside the .glb")
        b = p.j["bufferViews"][im["bufferView"]]
        a = cv2.imdecode(np.frombuffer(bytes(p.blob[b.get("byteOffset", 0):b.get("byteOffset", 0) + b["byteLength"]]), "u1"), cv2.IMREAD_COLOR)
        return cv2.resize(a[..., ::-1], (size, size), interpolation=cv2.INTER_AREA)

    for k, m in enumerate(used):
        m = mats[m] if m >= 0 else {}
        b = m.get("pbrMetallicRoughness", {})
        at = slice(k * size, (k + 1) * size)
        c = np.array(b.get("baseColorFactor", [1, 1, 1, 1])[:3])
        a = picture(b.get("baseColorTexture"))
        linear = np.ones((1, 1, 3)) if a is None else (a / 255.) ** 2.2
        C[:, at] = np.clip((linear * c) ** (1 / 2.2) * 255, 0, 255)
        a = picture(m.get("normalTexture"))
        if a is not None:
            N[:, at] = a
        a = picture(b.get("metallicRoughnessTexture"))
        rough, metal = b.get("roughnessFactor", 1.), b.get("metallicFactor", 1.)
        R[:, at, 1] = rough * 255 if a is None else a[..., 1] * rough
        R[:, at, 2] = metal * 255 if a is None else a[..., 2] * metal
    for k, q in enumerate(p.mesh["primitives"]):
        s = slice(p.start[k], p.start[k + 1])
        u = U[s]
        u = np.where((u < 0) | (u > 1), u % 1, u)
        U[s, 0] = (used.index(q.get("material", -1)) + .004 + u[:, 0] * .992) / n
        U[s, 1] = 1 - u[:, 1]
    return (C, N, R), U


def convert(p, out, cloth=None):
    J, to = skeleton(p)
    P, N = turn(p.P), turn(p.N)
    P[:, 2] -= (floor := P[:, 2].min())
    J[1:, 2] -= floor
    W = np.zeros((len(P), 23))
    np.add.at(W.T, to, p.D.T)
    loose = np.zeros(len(P))
    for k, q in enumerate(p.mesh["primitives"]):   # what hair.py wrote
        if "_SWAY" in q["attributes"]:
            loose[p.start[k]:p.start[k + 1]] = p.read(q["attributes"]["_SWAY"])[:, 0] * .35
    if cloth:
        legs = W[:, [BONES.index(b) for b in ("hips", "thighL", "thighR", "shinL", "shinR")]].sum(1)
        r = np.hypot(np.abs(P[:, 0]) - J[BONES.index("shinL"), 0], P[:, 1])   # not the legs themselves
        loose = np.maximum(loose, reader.ramp(-cloth[0], -cloth[1], -P[:, 2]) * legs * reader.ramp(.085, .13, r) * .6)
    order = np.argsort(-W, 1, kind="stable")[:, :4]
    w = np.take_along_axis(W, order, 1)
    w = np.floor(w / w.sum(1, keepdims=True) * 255 + 1e-6).astype(int)
    w[:, 0] += 255 - w.sum(1)
    (C, B_, R), U = paint(p)
    rec = np.zeros(len(P), [("p", "<i2", 4), ("n", "i1", 4), ("u", "<u2", 2), ("b", "u1", 4), ("w", "u1", 4)])
    rec["p"][:, :3], rec["p"][:, 3] = np.round(P * 8000), np.round(loose * 8000)
    rec["n"][:, :3], rec["n"][:, 3] = np.round(reader.unit(N) * 127), 112
    rec["u"], rec["b"], rec["w"] = np.round(U.clip(0, 1) * 65535), order, w
    wide, blob = len(P) > 65535, bytearray()

    def put(a):
        blob.extend(b"\0" * (-len(blob) % 4))
        at = len(blob)
        blob.extend(np.ascontiguousarray(a).tobytes())
        return at

    G = grips(P, W, J)
    head = dict(name=pathlib.Path(out).name, height=round(float(P[:, 2].max()), 3), J=np.round(J, 4).tolist(), grips=G, moves={},
                lods=[dict(verts=len(P), tris=len(p.T), v=put(rec), i=put(p.T.astype("<u4" if wide else "<u2")), wide=wide)])
    for name, m in all_moves(J, G).items():
        head["moves"][name] = {**m, "q": put(m["q"]), "h": put(m["h"])}
    text = json.dumps(head).encode()
    text += b" " * (-len(text) % 8)
    with open(f"{out}.bin", "wb") as f:
        f.write(b"ASHN" + struct.pack("<I", len(text)) + text + blob)
    for end, a in (("c", C), ("n", B_), ("r", R)):
        cv2.imwrite(f"{out}_{end}.webp", a[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 95])
    return head


if __name__ == "__main__":
    o = reader.options(__doc__)
    o.add_argument("--cloth", type=float, nargs=2, metavar=("TOP", "HEM"), help="cloth is fixed at TOP and loosest at HEM, heights in metres")
    o = o.parse_args()
    h = convert(reader.Person(o.source, o.mesh, o.bone), o.result.removesuffix(".bin"), o.cloth)
    print(f"{h['height']} m tall, {h['lods'][0]['tris']} triangles, {len(h['moves'])} movements")
