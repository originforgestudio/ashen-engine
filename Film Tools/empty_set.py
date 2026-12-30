# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Takes the people out of a shot: lays every frame of a slow camera move on one wide picture and keeps the usual value at each place.
"""
import argparse
import pathlib

import cv2
import numpy as np

from pictures import Marks, frames


def line_up(shots, least=12):
    """Where each frame lies on the first one. Each is matched to the one before it."""
    M, last = [np.eye(3)], Marks(shots[0][1])
    for i, f in shots[1:]:
        now = Marks(f)
        A, n = now.onto(last)
        if A is None or n < least:
            raise SystemExit(f"frame {i} does not match the frame before it ({n} points). Is there a cut? Try a smaller --step.")
        M.append(M[-1] @ A)
        last = now
    return np.array(M)


def empty(shots, M, dark=.45):
    """The wide picture, and what to put before every matrix so nothing lies left of or above it."""
    h, w = shots[0][1].shape[:2]
    corners = np.array([[m @ [x, y, 1] for x in (0, w) for y in (0, h)] for m in M])[..., :2]
    x0, y0 = np.floor(corners.min((0, 1)))
    x1, y1 = np.ceil(corners.max((0, 1)))
    W, H, n = int(x1 - x0), int(y1 - y0), len(shots)
    if n * W * H * 3 > 6e9:
        raise SystemExit("that needs too much memory: take fewer frames with a larger --step")
    T = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1.]])
    S, V = np.zeros((n, H, W, 3), np.uint8), np.zeros((n, H, W), bool)
    for j, (_, f) in enumerate(shots):
        m = (T @ M[j])[:2]
        S[j] = cv2.warpAffine(f, m, (W, H))
        V[j] = cv2.warpAffine(np.full((h, w), 255, np.uint8), m, (W, H)) > 250
    out = np.zeros((H, W, 3), np.uint8)
    for y in range(0, H, 64):
        s, v = S[:, y:y + 64], V[:, y:y + 64]
        k = v.sum(0)
        bright = s.astype(np.int16).sum(3)
        bright[~v] = 9999
        order = np.argsort(bright, 0)
        pick = np.clip(((k - 1) * dark).round().astype(int), 0, n - 1)[None]   # a whole pixel of one frame, so nothing goes soft
        out[y:y + 64] = np.take_along_axis(s, np.take_along_axis(order, pick, 0)[..., None], 0)[0] * (k > 0)[..., None]
    return out, T


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("film")
    a.add_argument("out", help="the empty picture, for example set.png. Where each frame lies on it goes beside it as set.npz")
    a.add_argument("--first", type=int, default=0, help="first frame")
    a.add_argument("--last", type=int, help="the frame after the last one")
    a.add_argument("--step", type=int, default=4, help="take every so many frames")
    a.add_argument("--dark", type=float, default=.45, help=".5 keeps the middle value, less leans to the darker ones and so away from rain and sparks")
    a = a.parse_args()
    shots = list(frames(a.film, a.first, a.last, a.step))
    if len(shots) < 3:
        raise SystemExit("needs at least three frames")
    M = line_up(shots)
    out, T = empty(shots, M, a.dark)
    cv2.imwrite(a.out, out)
    np.savez(pathlib.Path(a.out).with_suffix(".npz"), frame=[i for i, _ in shots], place=T @ M)
    print(f"{len(shots)} frames on a picture of {out.shape[1]} by {out.shape[0]}")


if __name__ == "__main__":
    main()
