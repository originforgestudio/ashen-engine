# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Makes the movements a player and a sword fighter need, for any skeleton, from a few poses each.

They are plain on purpose, so that a new character can walk and fight on the first day. Recorded movement looks better: put your own
in the same form. Each is {loop, fps, frames, q, h, speed}: q holds a turn for every bone and frame, in the space of the person (not of
the bone above), h the place of the hips. x is to the person's left, -y is where they look, z is up.
"""
import numpy as np

BONES = ("root hips spine chest neck head jaw uarmL farmL handL uarmR farmR handR thighL shinL footL thighR shinR footR "
         "cloakA cloakB sleeveL sleeveR").split()
B = {n: i for i, n in enumerate(BONES)}
PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 3, 10, 11, 1, 13, 14, 1, 16, 17, 3, 19, 8, 11]
EDGE = .336   # how far a held blade leans from the thumb to the fingers. stance.js has the same number

v = lambda *a: np.array(a, float)
unit = lambda a: a / max(np.linalg.norm(a), 1e-9)


def turn(axis, a):
    x, y, z = unit(np.asarray(axis, float))
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def body(yaw=0., lean=0., side=0.):
    """yaw to the left, lean forwards, side to the left."""
    return turn((0, 0, 1), yaw) @ turn((1, 0, 0), lean) @ turn((0, 1, 0), side)


def frame(a, b):
    a = unit(a)
    b = unit(b - a * (a @ b))
    return np.stack([a, b, np.cross(a, b)], 1)


def limb(J, a, b, c, top, end, pole):
    """Turns for two bones so that the third joint arrives at a place, bent towards the pole."""
    d, e = J[b] - J[a], J[c] - J[b]
    m, f, w = np.linalg.norm(d), np.linalg.norm(e), end - top
    l = np.clip(np.linalg.norm(w), abs(m - f) * 1.05, (m + f) * .998)
    w = unit(w)
    g = (m * m - f * f + l * l) / (2 * l)
    out = unit(pole - w * (pole @ w))
    mid = top + w * g + out * np.sqrt(max(m * m - g * g, 0))
    end = top + w * l
    n = unit(np.cross(unit(mid - top), out)) if abs(unit(mid - top) @ out) < .999 else np.cross(w, out)
    rest = np.cross(unit(d), pole_at_rest(J, a, c))
    F = lambda now, was: frame(now, n) @ frame(was, rest).T
    return F(mid - top, d), F(end - mid, e), end


def pole_at_rest(J, a, c):
    """Which way elbows and knees point in the pose the person was modelled in: knees forwards, elbows backwards."""
    return v(0, -1, 0) if a in (B["thighL"], B["thighR"]) else v(0, 1, 0)


class Poser:
    def __init__(self, J, grips):
        self.J, self.grips, self.k = J, grips, J[B["hips"]][2] / .95
        self.arm = (J[B["uarmL"]][2] - J[B["hips"]][2]) / .47
        self.ankle = {s: J[B["foot" + s]].copy() for s in "LR"}

    def make(self, hips=(0, 0, 0), pelvis=(0, 0, 0), waist=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), feet=None, right=None, blade=None,
             left=None, tip=None, elbow=.12):
        """One pose: turns for 23 bones and the place of the hips. hips: how far from standing. The rest are (yaw, lean, side)."""
        J, k = self.J, self.k
        R = np.tile(np.eye(3), (23, 1, 1))
        R[B["hips"]], R[B["spine"]], R[B["chest"]] = body(*pelvis), body(*waist), body(*chest)
        R[B["head"]] = R[B["jaw"]] = body(*head)
        R[B["neck"]] = body(*((np.array(chest) + head) / 2))
        R[B["cloakA"]] = body(chest[0], 0, 0)
        R[B["cloakB"]] = body((chest[0] + pelvis[0]) / 2, 0, 0)
        at = {B["hips"]: J[B["hips"]] + np.array(hips) * k}
        for i in range(2, 7):
            p = PARENT[i]
            at[i] = at[p] + R[p] @ (J[i] - J[p])
        for s, x in (("L", 1), ("R", -1)):
            t, n, f = B["thigh" + s], B["shin" + s], B["foot" + s]
            top = at[1] + R[1] @ (J[t] - J[1])
            step = (feet or {}).get(s, (x * .10 - self.ankle[s][0] / k, 0, 0, 0, 0))
            to = self.ankle[s] + v(*step[:3]) * k
            R[t], R[n], _ = limb(J, t, n, f, top, to, v(x * .12, -1, 0) @ turn((0, 0, 1), -step[3]))
            R[f] = body(step[3], step[4], 0)
            u, e, h = B["uarm" + s], B["farm" + s], B["hand" + s]
            top = at[3] + R[3] @ (J[u] - J[3])
            place, point = (right, blade) if s == "R" else (left, tip)
            to = v(x * .235, -.03, .905) if place is None else v(*place)
            to = v(to[0] * k, to[1] * k, J[1][2] + (to[2] - .95) * self.arm)
            R[u], R[e], end = limb(J, u, e, h, top, to, v(x * elbow, .8, -.5))
            R[B["sleeve" + s]] = R[e]
            G, low = self.grips[s], unit(end - (top + R[u] @ (J[e] - J[u])))
            if point is None:                          # an empty hand hangs on from the arm, palm to the body, thumb forwards
                R[h] = frame(low, v(-x * .2, -1, .1)) @ frame(np.array(G["e1"]), np.array(G["thumb"])).T
            else:                                      # a hand that holds: the blade says how it is turned
                b = unit(v(*point))
                g = unit(low - b * (low @ b))
                R[h] = frame(g * np.cos(EDGE) + b * np.sin(EDGE), b * np.cos(EDGE) - g * np.sin(EDGE)) @ frame(np.array(G["e1"]), np.array(G["thumb"])).T
        return R, at[1]


def numbers(R):
    """A turn as four numbers, x y z w."""
    t = np.trace(R)
    q = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1], 1 + t])
    if q[3] < .1:
        i = int(np.argmax(np.diag(R)))
        j, l = (i + 1) % 3, (i + 2) % 3
        q = np.zeros(4)
        q[i], q[j], q[l], q[3] = 1 + R[i, i] - R[j, j] - R[l, l], R[j, i] + R[i, j], R[l, i] + R[i, l], R[l, j] - R[j, l]
    return q / np.linalg.norm(q)


def bake(poses, loop, fps, **more):
    q = np.array([[numbers(r) for r in R] for R, _ in poses])
    for f in range(1, len(q)):
        q[f] *= np.where((q[f] * q[f - 1]).sum(1) < 0, -1, 1)[:, None]
    return dict(loop=loop, fps=fps, frames=len(poses), q=np.round(q * 32767).astype("<i2"), h=np.round(np.array([h for _, h in poses]) * 8000).astype("<i2"), **more)


# ---- walking and running

def stride(P, t, long, lift, drop, bounce, lean, swing, stay, bend):
    """One moment of a walk or run. stay: the share of the step a foot is on the ground."""
    feet, w = {}, 2 * np.pi * t
    for s, at in (("L", 0.), ("R", .5)):
        u = (t + at) % 1
        x = 1 if s == "L" else -1
        if u < stay:                                   # on the ground, going back under the body
            y, z, tilt = -long / 2 + long * u / stay, 0., np.interp(u / stay, [0, .15, .7, 1], [-.30, 0, 0, .55])
        else:
            a = (u - stay) / (1 - stay)
            y, z = long / 2 - long * (a * a * (3 - 2 * a)), lift * np.sin(np.pi * a) ** 1.2
            tilt = np.interp(a, [0, .35, .8, 1], [.55, .5, -.25, -.30])
        feet[s] = (x * .055 - P.ankle[s][0] / P.k, y, z + .07 * max(tilt, 0) + .02 * max(-tilt, 0), x * .06, tilt)
    c, d = np.cos(w), np.cos(2 * w)
    arm = lambda x: (x * (.235 - .05 * bend), .02 + x * c * swing, .905 + bend * .22 + .05 * abs(c) * (1 + bend))
    return P.make(hips=(.018 * np.sin(w), -.01, -drop + bounce * -np.cos(2 * (w - .5))), pelvis=(-.10 * c, lean * .4, .03 * np.sin(w)),
                  waist=(0, lean * .8, 0), chest=(.12 * c, lean, 0), head=(0, lean * .25, .01 * d), feet=feet, left=arm(1), right=arm(-1))


def common(P):
    out = {}
    still = lambda t: P.make(hips=(.012 * np.sin(2 * np.pi * t), 0, -.012), waist=(0, .02, 0), chest=(.02 * np.sin(2 * np.pi * t + 1), .03 + .012 * np.sin(4 * np.pi * t), 0),
                             head=(.05 * np.sin(2 * np.pi * t), .01, 0), feet=dict(L=(.0, 0, 0, .12, 0), R=(.0, 0, 0, -.12, 0)))
    out["stand"] = bake([still(t) for t in np.linspace(0, 1, 120, False)], "round", 30)
    # the ground passes under a foot by `long` in `stay` of a step: that is the speed at which nothing slides
    for name, n, fps, a in (("walk", 34, 31, dict(long=.80, lift=.085, drop=.045, bounce=.016, lean=.04, swing=.15, stay=.62, bend=.1)),
                            ("run", 22, 30, dict(long=.86, lift=.27, drop=.075, bounce=.035, lean=.17, swing=.24, stay=.36, bend=1.))):
        out[name] = bake([stride(P, i / n, **a) for i in range(n)], "round", fps, speed=round(a["long"] * P.k / a["stay"] * fps / n, 3))
    return out


# ---- fighting: right hand, blade, chest (yaw, lean), hips (side, forwards, down)

FEET = dict(L=(.03, -.20, 0, .10, 0), R=(-.03, .17, 0, -.65, 0))
KEYS = dict(
    ready=((-.10, -.34, 1.12), (.12, -.55, .82), (-.12, .08), (0, 0, -.075)),
    wind1=((-.30, -.14, 1.42), (-.40, .40, .82), (-.55, .02), (-.02, .05, -.09)), hit1=((-.02, -.50, 1.22), (.30, -.92, -.05), (.12, .16), (0, -.08, -.11)),
    end1=((.22, -.32, .95), (.82, -.35, -.45), (.50, .20), (.02, -.09, -.12)),
    wind2=((.16, -.26, 1.42), (.55, .30, .78), (.50, .02), (.02, .03, -.09)), hit2=((-.06, -.50, 1.20), (-.30, -.92, -.05), (-.05, .15), (0, -.08, -.11)),
    end2=((-.36, -.26, .96), (-.82, -.30, -.48), (-.45, .18), (-.02, -.09, -.12)),
    windC=((-.07, -.16, 1.70), (0, .62, .78), (-.12, -.06), (0, .06, -.06)), hitC=((-.05, -.50, 1.26), (.02, -.98, .12), (0, .20), (0, -.10, -.12)),
    endC=((-.04, -.42, .92), (.05, -.80, -.60), (.05, .34), (0, -.12, -.16)),
    windT=((-.26, -.10, 1.16), (.10, -.99, .06), (-.50, .06), (-.02, .06, -.11)), hitT=((-.05, -.58, 1.25), (.04, -.99, .03), (.15, .22), (0, -.14, -.14)),
    hitS=((0, -.50, 1.20), (.25, -.96, .02), (.10, .14), (0, -.08, -.11)), endS=((.28, -.32, 1.16), (.95, -.30, .05), (.55, .12), (.02, -.08, -.11)),
    hitZ=((-.10, -.50, 1.20), (-.25, -.96, .02), (-.05, .14), (0, -.08, -.11)), endZ=((-.38, -.28, 1.16), (-.95, -.30, .05), (-.50, .12), (-.02, -.08, -.11)),
    parry=((-.08, -.37, 1.18), (.22, -.38, .90), (-.05, .06), (0, .02, -.10)), parryD=((.10, -.37, 1.24), (.30, -.22, .93), (.15, .05), (0, .04, -.10)),
    parryL=((.12, -.36, 1.14), (.22, -.25, .94), (.20, .06), (0, .04, -.11)), parryR=((-.26, -.35, 1.18), (-.22, -.22, .95), (-.25, .05), (0, .04, -.10)),
    parryH=((-.20, -.34, 1.58), (.94, -.25, .22), (-.05, -.03), (0, .03, -.13)), parryF=((.04, -.36, 1.08), (.50, -.50, .70), (.10, .10), (0, .05, -.11)))
CUTS = dict(slash1=("wind1", "hit1", "end1", .27), slash2=("wind2", "hit2", "end2", .26), chop=("windC", "hitC", "endC", .37),
            thrust=("windT", "hitT", "hitT", .31), side1=("wind1", "hitS", "endS", .27), side2=("wind2", "hitZ", "endZ", .26))


def fighting(P):
    flat = lambda k: np.concatenate([np.array(a, float) for a in KEYS[k]])

    def pose(a, feet=FEET):
        yaw, lean = a[6], a[7]
        return P.make(hips=(a[8], a[9], a[10]), pelvis=(yaw * .35 - .2, lean * .3, 0), waist=(yaw * .65, lean * .7, 0), chest=(yaw, lean, 0), head=(yaw * .15, .05, 0),
                      feet=feet, right=a[:3], blade=unit(a[3:6]), left=(a[0] + .10, a[1] + .02, a[2] - .06), tip=unit(a[3:6]), elbow=.6)

    def line(keys, seconds, fps=60):
        """Through poses at given times, slow at both ends."""
        T, K = np.array([t for t, _ in keys]), np.array([k for _, k in keys])
        M = np.zeros_like(K)
        for i in range(1, len(K) - 1):
            M[i] = (K[i + 1] - K[i - 1]) / (T[i + 1] - T[i - 1])
        out = []
        for t in np.arange(0, seconds + 1e-6, 1 / fps):
            i = int(np.clip(np.searchsorted(T, t, "right") - 1, 0, len(T) - 2))
            d = T[i + 1] - T[i]
            u = np.clip((t - T[i]) / d, 0, 1)
            out.append((2 * u ** 3 - 3 * u ** 2 + 1) * K[i] + (u ** 3 - 2 * u ** 2 + u) * d * M[i] + (3 * u ** 2 - 2 * u ** 3) * K[i + 1] + (u ** 3 - u ** 2) * d * M[i + 1])
        return out

    out, R = {}, flat("ready")
    sway = lambda t: R + np.r_[0, 0, .008 * np.sin(4 * np.pi * t), 0, 0, 0, .03 * np.sin(2 * np.pi * t), 0, .012 * np.sin(2 * np.pi * t), 0, .006 * np.sin(4 * np.pi * t)]
    out["ready"] = bake([pose(sway(t)) for t in np.linspace(0, 1, 90, False)], "round", 30)
    for name, (a, b, c, hit) in CUTS.items():
        out[name] = bake([pose(k) for k in line([(0, flat(a)), (hit, flat(b)), (hit + .13, flat(c)), (hit + .24, flat(c)), (hit + .52, R)], hit + .52)], "once", 60)
    for a in ("wind1", "wind2", "windC", "windT", "parry", "parryD", "parryL", "parryR", "parryH", "parryF"):
        long = .46 if a[0] == "w" else .16
        out[a] = bake([pose(k) for k in line([(0, R), (long, flat(a)), (long + .3, flat(a))], long + .3)], "once", 60)
    low = R + np.r_[0, .04, -.10, 0, 0, 0, 0, .30, 0, .02, -.13]
    out["dash"] = bake([pose(k) for k in line([(0, R), (.12, low), (.28, low), (.48, R)], .48)], "once", 60)
    # knees give, then the whole body goes over backwards
    poses, k = [], P.k
    limp = R + np.r_[-.12, .16, -.22, -.4, -.3, -.9, -.1, .30, 0, .06, -.24]
    for t in np.arange(0, 1.4, 1 / 60):
        a = np.clip(t / .45, 0, 1)
        T, h = pose(R + (limp - R) * a * a * (3 - 2 * a))
        b = np.clip((t - .30) / .62, 0, 1) ** 2
        over = turn((1, 0, 0), -b * 1.50)
        heel = v(0, .16, .04) * k
        h = over @ (h - heel) + heel
        h[2] = max(h[2], .13 * k)
        poses.append((np.array([over @ r for r in T]), h))
    out["die"] = bake(poses, "once", 60)
    return out


def all_moves(J, grips):
    P = Poser(np.asarray(J, float), grips)
    return {**common(P), **fighting(P)}
