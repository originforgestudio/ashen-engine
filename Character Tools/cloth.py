# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Gives clothes a softer bend where the rig tears or creases them.

The person is put through a few test poses. Where the cloth tears, the bending is thrown away and solved again from what lies
around it. After R. Abdrashitov, K. Raichstat, J. Monsen and D. Hill, "Robust Skin Weights Transfer via Weight Inpainting",
SIGGRAPH Asia 2023 Technical Communications. Written anew from the paper; none of its code is used.

python3 cloth.py person.glb out.glb                      finds the torn places by itself
python3 cloth.py person.glb out.glb --from .4 --to .9    and solves everything between these heights, in metres, as well
"""
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as sl
from scipy.spatial import cKDTree

from neck import lowered
from person import Person, about, options


def joined(p):
    """The mesh without its paint seams: corners in the same place count as one."""
    _, first, of = np.unique(np.round(p.P / p.size * 2e4).astype(int), axis=0, return_index=True, return_inverse=True)
    of = of.ravel()
    t = of[p.T]
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
    return first, of, e[e[:, 0] != e[:, 1]]


def trials(p):
    """Arms down, arms high, and a long step each way."""
    down = lowered(p)
    l, r = p.bone("arm_l"), p.bone("arm_r")
    a, b = p.bone("leg_l"), p.bone("leg_r")
    side = np.sign(p.J[l][0] - p.J[r][0])
    step = lambda s: {**down, a: about([1, 0, 0], .6 * s), b: about([1, 0, 0], -.6 * s)}
    return [down, {l: about([0, 0, 1], side * .9), r: about([0, 0, 1], -side * .9)}, step(1), step(-1)]


def stretch(p, D, P, E):
    """The most every edge grows in any of the poses."""
    was = np.maximum(np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1), 1e-4 * p.size)
    out = np.ones(len(E))
    for q in trials(p):
        V = p.pose(q, P, D)
        out = np.maximum(out, np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1) / was)
    return out


def solve(P, E, D, unsure):
    """What is certain stays. The rest gets the smoothest bending that fits it."""
    n, w = len(P), 1 / np.maximum(np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1), 1e-3)
    A = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr()
    # a loose piece that is unsure all over has nothing to go by, and stays as it is
    _, piece = sp.csgraph.connected_components(A, False)
    unsure = unsure & (np.bincount(piece, ~unsure) > 0)[piece]
    f, g = np.where(unsure)[0], np.where(~unsure)[0]
    if not len(f):
        return D, unsure
    L = sp.identity(n) - sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1e-9)) @ A
    Q = (L.T @ L + 1e-3 * L + 1e-3 * L.T + 1e-9 * sp.identity(n)).tocsr()
    bones = np.where(D[g].sum(0) > 0)[0]
    X = np.zeros((len(f), D.shape[1]))
    X[:, bones] = np.reshape(sl.splu(Q[f][:, f].tocsc()).solve(-(Q[f][:, g] @ D[g][:, bones])), (len(f), -1))
    X = np.maximum(X, 0)
    D = D.copy()
    D[f] = X / np.maximum(X.sum(1, keepdims=True), 1e-9)
    return D, unsure


def soften(p, low=None, high=None, tear=1.8, reach=.03):
    first, of, E = joined(p)
    P, D = p.P[first], p.D[first]
    r = stretch(p, D, P, E)
    torn = np.zeros(len(P), bool)
    torn[E[r > tear].ravel()] = True
    unsure = torn.copy()
    if torn.any():
        unsure |= cKDTree(P[torn]).query(P, distance_upper_bound=reach * p.size)[0] < np.inf
    if low is not None or high is not None:
        unsure |= (P[:, 1] > (-np.inf if low is None else low)) & (P[:, 1] < (np.inf if high is None else high))
    new, unsure = solve(P, E, D, unsure)
    return new[of], unsure, r, stretch(p, new, P, E)


if __name__ == "__main__":
    o = options(__doc__)
    o.add_argument("--from", dest="low", type=float, help="solve everything above this height too")
    o.add_argument("--to", dest="high", type=float, help="and below this one")
    o.add_argument("--tear", type=float, default=1.8, help="an edge that grows this many times is torn (1.8)")
    o.add_argument("--reach", type=float, default=.03, help="how far round a tear to solve, in metres (0.03)")
    o = o.parse_args()
    p = Person(o.source, o.mesh, o.bone)
    D, unsure, was, now = soften(p, o.low, o.high, o.tear, o.reach)
    p.bend(D)
    print(f"solved {unsure.sum()} points. torn edges: {(was > o.tear).sum()} before, {(now > o.tear).sum()} now. "
          f"worst: x{was.max():.1f} before, x{now.max():.1f} now")
    p.save(o.result)
