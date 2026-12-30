# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Finds where every frame of a shot lies on a picture of its set, so new people can stand in the old camera move.
"""
import argparse

import cv2
import numpy as np

from pictures import Marks, frames


def track(shots, still, curve=0, least=12):
    """curve 0 keeps every frame's own measure. 3 to 5 draws one calm curve through them all, for a camera on a slide or a zoom."""
    still, n, M = Marks(still, 6000), [], []
    for i, f in shots:
        A, k = Marks(f).onto(still)
        if A is not None and k >= least:
            n.append(i)
            M.append(A)
    if len(n) < 2:
        raise SystemExit("too few frames match the picture")
    n, M = np.array(n), np.array(M)
    every = np.arange(shots[0][0], shots[-1][0] + 1)
    out = np.tile(np.eye(3), (len(every), 1, 1))
    worst = 0
    for r in range(2):
        for c in range(3):
            v = M[:, r, c]
            if curve:
                t = (n - n[0]) / max(1, n[-1] - n[0])
                p = np.polyfit(t, v, min(curve, len(n) - 1))
                out[:, r, c] = np.polyval(p, (every - n[0]) / max(1, n[-1] - n[0]))
                if c == 2:
                    worst = max(worst, np.abs(np.polyval(p, t) - v).max())
            else:
                out[:, r, c] = np.interp(every, n, v)
    return every, out, len(n), worst


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("film")
    a.add_argument("set", help="the picture of the set, for example from empty_set.py")
    a.add_argument("out", help="for example shot.npz")
    a.add_argument("--first", type=int, default=0)
    a.add_argument("--last", type=int)
    a.add_argument("--curve", type=int, default=0, help="3 to 5: one calm curve instead of every frame's own measure")
    a = a.parse_args()
    still = cv2.imread(a.set)
    shots = list(frames(a.film, a.first, a.last))
    if still is None or not shots:
        raise SystemExit("cannot open the picture, or no frames there")
    n, M, used, worst = track(shots, still, a.curve)
    np.savez(a.out, frame=n, place=M)
    print(f"{used} of {len(shots)} frames matched" + (f", the curve is at most {worst:.1f} pixels off" if a.curve else ""))


if __name__ == "__main__":
    main()
