# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Frees the neck, throat and collar from the arms.

Automatic rigging often lets the upper arms pull on the neck. With the arms lowered the neck then grows wide.
python3 neck.py person.glb out.glb
"""
import numpy as np

from person import Person, about, options, ramp


def lowered(p):
    """Turns that let both arms hang down, whatever pose the person was modelled in."""
    out = {}
    for a in ("arm_l", "arm_r"):
        b = p.bone(a)
        kids = [i for i, q in enumerate(p.parent) if q == b]
        d = p.J[kids[0]] - p.J[b] if kids else np.array([np.sign(p.J[b][0]), 0, 0.])
        out[b] = about([0, 0, 1], -np.sign(d[0]) * max(0, np.arctan2(d[1], abs(d[0])) + np.radians(78)))
    return out


def width(p, D):
    """How much wider the neck is with the arms down than it was modelled."""
    a, b, k = p.J[p.bone("neck")], p.J[p.bone("head")], p.size
    m = (np.abs(p.P[:, 0] - a[0]) < .085 * k) & (np.abs(p.P[:, 2] - a[2]) < .10 * k) & (p.P[:, 1] > a[1] - .03 * k) & (p.P[:, 1] < b[1] + .02 * k)
    if not m.any():
        return 1.
    return float(np.abs(p.pose(lowered(p), p.P[m], D[m])[:, 0] - a[0]).mean() / np.abs(p.P[m][:, 0] - a[0]).mean())


def free(p):
    neck, head, chest, left, right = (p.bone(b) for b in ("neck", "head", "chest", "arm_l", "arm_r"))
    arms, D, k = p.below(left, right), p.D.copy(), p.size
    middle, shoulder = (p.J[left] + p.J[right]) / 2, abs(p.J[left][0] - p.J[right][0]) / 2
    inside = 1 - ramp(.55 * shoulder, 1.05 * shoulder, np.abs(p.P[:, 0] - middle[0]))
    high = ramp(middle[1] - .16 * k, middle[1] - .04 * k, p.P[:, 1])
    take = D[:, arms] * (inside * high)[:, None]
    D[:, arms] -= take
    take, up = take.sum(1), ramp(p.J[neck][1] - .02 * k, p.J[head][1], p.P[:, 1])
    D[:, neck] += take * up
    D[:, chest] += take * (1 - up)
    return D, take > .004


if __name__ == "__main__":
    o = options(__doc__).parse_args()
    p = Person(o.source, o.mesh, o.bone)
    before, (D, changed) = width(p, p.D), free(p)
    p.bend(D)
    print(f"neck with the arms down: x{before:.2f} before, x{width(p, p.D):.2f} now, {changed.sum()} points changed")
    p.save(o.result)
