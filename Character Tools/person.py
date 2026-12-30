# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Reads a rigged person from a .glb and writes it back. Shared by the other tools.

A person here is one skinned mesh: y is up, the face looks along +z, the units are metres, as glTF asks.
"""
import json
import os
import re
import struct

import numpy as np

KIND = {5120: "i1", 5121: "u1", 5122: "i2", 5123: "u2", 5125: "u4", 5126: "f4"}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}

# How often-used rigs name the bones these tools need. Spaces, dots, underscores and prefixes are ignored.
NAMES = {
    "head": ["head"],
    "neck": ["neck", "neck1", "neck01"],
    "jaw": ["jaw", "jawbone", "lowerjaw"],
    "chest": ["upperchest", "spine2", "spine03", "chest", "spine1", "spine02", "spine"],
    "arm_l": ["upperarml", "leftarm", "leftupperarm", "lupperarm", "armupperl", "larm"],
    "arm_r": ["upperarmr", "rightarm", "rightupperarm", "rupperarm", "armupperr", "rarm"],
    "leg_l": ["thighl", "leftupleg", "leftupperleg", "upperlegl", "lthigh", "leftthigh"],
    "leg_r": ["thighr", "rightupleg", "rightupperleg", "upperlegr", "rthigh", "rightthigh"],
}


def plain(name):
    return re.sub(r"[^a-z0-9]", "", name.split(":")[-1].lower())


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def ramp(a, b, x):
    """0 below a, 1 above b, and a soft climb between."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Person:
    def __init__(self, path, mesh=None, bones=None):
        with open(path, "rb") as f:
            data = f.read()
        if data[:4] != b"glTF":
            raise SystemExit(f"{path} is not a .glb file")
        size = struct.unpack("<I", data[12:16])[0]
        self.j = json.loads(data[20:20 + size])
        self.blob = bytearray(data[28 + size:])
        if any("draco" in e.lower() or "meshopt" in e.lower() for e in self.j.get("extensionsRequired", [])):
            raise SystemExit("This file is compressed (Draco or meshopt). Export it without compression first.")
        found = [n for n in self.j["nodes"] if "skin" in n and "mesh" in n]
        if mesh:
            found = [n for n in found if mesh in (n.get("name"), self.j["meshes"][n["mesh"]].get("name"))]
        if not found:
            raise SystemExit("No skinned mesh" + (f" called {mesh}" if mesh else "") + " in this file")
        corners = lambda n: sum(self.j["accessors"][p["attributes"]["POSITION"]]["count"]
                                for p in self.j["meshes"][n["mesh"]]["primitives"])
        self.node = max(found, key=corners)
        self.mesh = self.j["meshes"][self.node["mesh"]]
        skin = self.j["skins"][self.node["skin"]]
        self.names = [self.j["nodes"][i].get("name", str(i)) for i in skin["joints"]]
        if "inverseBindMatrices" in skin:
            inverse = self.read(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        else:
            inverse = np.tile(np.eye(4), (len(self.names), 1, 1))
        self.rest = np.linalg.inv(inverse.astype(float))
        self.J = self.rest[:, :3, 3]
        place = {n: k for k, n in enumerate(skin["joints"])}
        above = {c: i for i, n in enumerate(self.j["nodes"]) for c in n.get("children", [])}
        self.parent = []
        for i in skin["joints"]:
            while i in above and above[i] not in place:
                i = above[i]
            self.parent.append(place[above[i]] if i in above else -1)
        self.given = dict(b.split("=", 1) for b in bones or [])
        # all parts of the mesh as one: corners, normals, places in the paint, bending
        P, N, U, D, T, part, self.start, count = [], [], [], [], [], [], [], 0
        for k, p in enumerate(self.mesh["primitives"]):
            a = p["attributes"]
            if p.get("mode", 4) != 4:
                raise SystemExit("The mesh has to be made of plain triangles")
            if "targets" in p:
                raise SystemExit("Shape keys are not supported yet. Remove them, or run this before adding them.")
            v = self.read(a["POSITION"]).astype(float)
            t = self.read(p["indices"]).astype(int).reshape(-1, 3) if "indices" in p else np.arange(len(v)).reshape(-1, 3)
            d = np.zeros((len(v), len(self.names)))
            for s in range(8):
                if f"JOINTS_{s}" in a:
                    q, w = self.read(a[f"JOINTS_{s}"]).astype(int), self.read(a[f"WEIGHTS_{s}"])
                    for c in range(4):
                        np.add.at(d, (np.arange(len(v)), q[:, c]), w[:, c])
            P.append(v)
            D.append(d / np.maximum(d.sum(1, keepdims=True), 1e-9))
            N.append(self.read(a["NORMAL"]).astype(float) if "NORMAL" in a else normals(v, t))
            U.append(self.read(a["TEXCOORD_0"]).astype(float) if "TEXCOORD_0" in a else np.zeros((len(v), 2)))
            T.append(t + count)
            part.append(np.full(len(t), k))
            self.start.append(count)
            count += len(v)
        self.start.append(count)
        self.P, self.N, self.U, self.D = map(np.concatenate, (P, N, U, D))
        self.T, self.part = np.concatenate(T), np.concatenate(part)
        self.size = float(np.ptp(self.P[:, 1])) / 1.75   # 1 for somebody of 1.75 m

    def read(self, i):
        a = self.j["accessors"][i]
        if "sparse" in a or "bufferView" not in a:
            raise SystemExit("Sparse data is not supported. Export the file again without it.")
        view, kind, w = self.j["bufferViews"][a["bufferView"]], np.dtype("<" + KIND[a["componentType"]]), WIDE[a["type"]]
        at, step = view.get("byteOffset", 0) + a.get("byteOffset", 0), view.get("byteStride", kind.itemsize * w)
        out = np.ndarray((a["count"], w), kind, bytes(self.blob[at:at + step * (a["count"] - 1) + kind.itemsize * w]),
                         strides=(step, kind.itemsize)).copy()
        if a.get("normalized"):
            out = np.maximum(out / float(np.iinfo(kind).max), -1)
        return out

    def bone(self, what, need=True):
        """The number of a bone by what it is: head, neck, jaw, chest, arm_l, arm_r, leg_l, leg_r."""
        tidy = [plain(n) for n in self.names]
        for n in [plain(self.given[what])] if what in self.given else NAMES[what]:
            if n in tidy:
                return tidy.index(n)
        if need:
            raise SystemExit(f"Can't tell which bone is the {what}. Say so with --bone {what}=NAME. "
                             f"The bones are: {', '.join(self.names)}")

    def below(self, *tops):
        """These bones and everything that hangs from them."""
        out = set(tops)
        for _ in self.names:
            out |= {i for i, p in enumerate(self.parent) if p in out}
        return sorted(out)

    def pose(self, turns, P=None, D=None):
        """Where the corners go when bones turn about their joints. turns: bone -> 3 x 3 turn, in the space of the mesh."""
        P, D = self.P if P is None else P, self.D if D is None else D
        M = [None] * len(self.names)

        def move(i):
            if M[i] is None:
                own = np.eye(4)
                if i in turns:
                    own[:3, :3], own[:3, 3] = turns[i], self.J[i] - turns[i] @ self.J[i]
                M[i] = own if self.parent[i] < 0 else move(self.parent[i]) @ own
            return M[i]

        M = np.array([move(i) for i in range(len(self.names))])
        A = np.einsum("nb,bij->nij", D, M)
        return np.einsum("nij,nj->ni", A[:, :3, :3], P) + A[:, :3, 3]

    # ---- writing

    def add(self, values, kind, form, normalized=False, target=34962, span=False):
        values = np.ascontiguousarray(np.asarray(values, dtype="<" + kind))
        self.blob += b"\0" * (-len(self.blob) % 4)
        self.j["bufferViews"].append(dict(buffer=0, byteOffset=len(self.blob), byteLength=values.nbytes, target=target))
        self.blob += values.tobytes()
        a = dict(bufferView=len(self.j["bufferViews"]) - 1, componentType={v: k for k, v in KIND.items()}[kind],
                 count=len(values), type=form)
        if normalized:
            a["normalized"] = True
        if span:
            a["min"], a["max"] = [float(v) for v in values.min(0)], [float(v) for v in values.max(0)]
        self.j["accessors"].append(a)
        return len(self.j["accessors"]) - 1

    def four(self, D):
        """The four strongest bones of every corner, adding up to exactly one."""
        i = np.argsort(-D, 1, kind="stable")[:, :4]
        if i.shape[1] < 4:
            i = np.pad(i, ((0, 0), (0, 4 - i.shape[1])))
        w = np.take_along_axis(D, i, 1)
        w[:, D.shape[1]:] = 0
        w /= w.sum(1, keepdims=True)
        q = np.floor(w * 65535 + 1e-6).astype(int)
        q[:, 0] += 65535 - q.sum(1)
        return np.where(q > 0, i, 0).astype("u2"), q.astype("u2")

    def bend(self, D):
        """Gives the whole mesh this new bending."""
        self.D = D / D.sum(1, keepdims=True)
        for k, p in enumerate(self.mesh["primitives"]):
            i, w = self.four(self.D[self.start[k]:self.start[k + 1]])
            for s in range(1, 8):
                p["attributes"].pop(f"JOINTS_{s}", None), p["attributes"].pop(f"WEIGHTS_{s}", None)
            p["attributes"].update(JOINTS_0=self.add(i, "u2", "VEC4"), WEIGHTS_0=self.add(w, "u2", "VEC4", True))

    def grow(self, P, N, T, D, material, U=None, more=None):
        """Adds a new part to the mesh, on the same bones."""
        i, w = self.four(D)
        a = dict(POSITION=self.add(P, "f4", "VEC3", span=True), NORMAL=self.add(unit(N), "f4", "VEC3"),
                 JOINTS_0=self.add(i, "u2", "VEC4"), WEIGHTS_0=self.add(w, "u2", "VEC4", True))
        if U is not None:
            a["TEXCOORD_0"] = self.add(U, "f4", "VEC2")
        for name, v in (more or {}).items():
            a[name] = self.add(np.reshape(v, (-1, 1)), "f4", "SCALAR")
        self.mesh["primitives"].append(dict(attributes=a, indices=self.add(np.reshape(T, (-1, 1)), "u4", "SCALAR", target=34963),
                                            material=material))

    def paint(self, **k):
        self.j.setdefault("materials", []).append(k)
        return len(self.j["materials"]) - 1

    def save(self, path):
        # only what is still in use goes into the new file
        j, used = self.j, {}
        spots = [(p["attributes"], n) for m in j["meshes"] for p in m["primitives"] for n in p["attributes"]]
        spots += [(p, "indices") for m in j["meshes"] for p in m["primitives"] if "indices" in p]
        spots += [(t, n) for m in j["meshes"] for p in m["primitives"] for t in p.get("targets", []) for n in t]
        spots += [(s, "inverseBindMatrices") for s in j.get("skins", []) if "inverseBindMatrices" in s]
        spots += [(s, n) for a in j.get("animations", []) for s in a["samplers"] for n in ("input", "output")]
        for holder, n in spots:
            holder[n] = used.setdefault(holder[n], len(used))
        j["accessors"] = [j["accessors"][i] for i in used]
        views, blob, kept = {}, bytearray(), []
        holders = [h for h in j["accessors"] + j.get("images", []) if "bufferView" in h]
        for h in holders:
            i = h["bufferView"]
            if i not in views:
                v = dict(j["bufferViews"][i])
                blob += b"\0" * (-len(blob) % 4)
                at = v.get("byteOffset", 0)
                piece = self.blob[at:at + v["byteLength"]]
                v["byteOffset"], views[i] = len(blob), len(kept)
                blob += piece
                kept.append(v)
            h["bufferView"] = views[i]
        blob += b"\0" * (-len(blob) % 4)
        j["bufferViews"], j["buffers"], self.blob = kept, [dict(byteLength=len(blob))], blob
        text = json.dumps(j, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)))
            f.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
        print(f"{os.path.basename(path)}: {os.path.getsize(path) / 1e6:.1f} MB")


def normals(P, T):
    n, f = np.zeros_like(P), np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3):
        np.add.at(n, T[:, k], f)
    return unit(n)


def about(axis, angle):
    x, y, z = unit(np.asarray(axis, float))
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(angle) * K + (1 - np.cos(angle)) * K @ K


def options(text):
    import argparse
    p = argparse.ArgumentParser(description=text)
    p.add_argument("source", help="the rigged person, a .glb")
    p.add_argument("result", help="the .glb to write")
    p.add_argument("--mesh", help="which skinned mesh, if the file has several (otherwise the largest)")
    p.add_argument("--bone", action="append", metavar="WHAT=NAME", help="name a bone the tool can't find, such as jaw=Bip01_Jaw")
    return p
