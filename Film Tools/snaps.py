# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Finds moments where something snaps from one frame to the next, which no single picture shows.
"""
import argparse

import cv2
import numpy as np

from pictures import film, frames


def snaps(shots, box=None, width=480):
    """For each pair of frames, how much larger the change is than the usual change around it. 1 is usual."""
    last, d = None, []
    for _, f in shots:
        if box:
            x0, y0, x1, y1 = box
            f = f[y0:y1, x0:x1]
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        if g.shape[1] > width:
            g = cv2.resize(g, (width, max(1, g.shape[0] * width // g.shape[1])), interpolation=cv2.INTER_AREA)
        g = g.astype(np.float32)
        if last is not None:
            d.append(np.abs(g - last).mean())
        last = g
    d = np.array(d)
    return np.array([d[i] / (np.median(d[max(0, i - 4):i + 5]) + .05) for i in range(len(d))])


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("film")
    a.add_argument("--box", type=int, nargs=4, metavar=("X0", "Y0", "X1", "Y1"), help="look only here, for example at one person. Small snaps drown in a whole picture")
    a.add_argument("--over", type=float, default=2.5, help="how many times the usual change counts as a snap")
    a = a.parse_args()
    fps = film(a.film)[1]
    r = snaps(frames(a.film), a.box)
    hits = [i for i in np.argsort(-r) if r[i] > a.over][:20]
    for i in sorted(hits):
        print(f"frame {i + 1}, {(i + 1) / fps:.2f} s: {r[i]:.1f} times the usual change")
    print(f"{len(hits)} found in {len(r) + 1} frames. A cut to another shot counts as one too.")


if __name__ == "__main__":
    main()
