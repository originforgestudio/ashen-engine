# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Fills a hole in a picture with matching pieces of the same picture. Works from a small copy up to full size.
"""
import argparse

import cv2
import numpy as np


def smooth(im, known):
    """Fills what is not known (0) softly from what is around it."""
    h, w = known.shape
    if min(h, w) <= 2 or known.min() > .999:
        mean = (im * known[..., None]).sum((0, 1)) / max(known.sum(), 1e-6)
        return np.where(known[..., None] > .5, im, mean).astype(np.float32)
    half = (w // 2, h // 2)
    k = cv2.resize(known, half, interpolation=cv2.INTER_AREA)
    small = cv2.resize(im * known[..., None], half, interpolation=cv2.INTER_AREA) / np.maximum(k, 1e-6)[..., None]
    up = cv2.resize(smooth(small, np.minimum(1, k * 2)), (w, h), interpolation=cv2.INTER_CUBIC)
    return im * known[..., None] + up * (1 - known[..., None])


def fill(im, hole, ban=None, levels=5, R=3, seed=0, rounds=6):
    """im: picture. hole: 1 where it must be filled. ban: 1 where no piece may be taken from, such as a face."""
    rng = np.random.default_rng(seed)
    I, M = im.astype(np.float32), (hole > 0).astype(np.float32)
    B = np.zeros_like(M) if ban is None else (ban > 0).astype(np.float32)
    if not M.any():
        return I
    sizes = []
    for _ in range(levels):
        sizes.append((I, M > .02, B > .02))
        half = (I.shape[1] // 2, I.shape[0] // 2)
        if min(half) < 8 * R:
            break
        known = cv2.resize(1 - M, half, interpolation=cv2.INTER_AREA)
        I = cv2.resize(I * (1 - M)[..., None], half, interpolation=cv2.INTER_AREA) / np.maximum(known, 1e-3)[..., None]
        M, B = 1 - known, cv2.resize(B, half, interpolation=cv2.INTER_AREA)
    dy, dx = (a.ravel() for a in np.mgrid[-R:R + 1, -R:R + 1])
    around = np.ones((2 * R + 1,) * 2, np.uint8)
    cur = found = None
    for I, M, B in sizes[::-1]:
        H, W = M.shape
        cur = smooth(I, (~M).astype(np.float32)) if cur is None else np.where(M[..., None], cv2.resize(cur, (W, H), interpolation=cv2.INTER_CUBIC), I)
        edge = np.ones((H, W), bool)
        edge[R:-R, R:-R] = False
        bad = (cv2.dilate((M | B).astype(np.uint8), around) > 0) | edge       # no piece may be taken from here
        sy, sx = np.nonzero(~bad)
        if len(sy) < 50:
            continue
        ty, tx = np.nonzero((cv2.dilate(M.astype(np.uint8), around) > 0) & ~edge)
        where = np.full((H, W), -1)
        where[ty, tx] = np.arange(len(ty))
        if found is None:
            j = rng.integers(0, len(sy), len(ty))
            fy, fx = sy[j], sx[j]
        else:                                                                 # begin with what the smaller copy found
            h, w = found[0].shape
            py, px = np.minimum(ty // 2, h - 1), np.minimum(tx // 2, w - 1)
            fy, fx = np.clip(found[0][py, px] * 2 + ty % 2, R, H - R - 1), np.clip(found[1][py, px] * 2 + tx % 2, R, W - R - 1)
            q = bad[fy, fx]
            j = rng.integers(0, len(sy), q.sum())
            fy[q], fx[q] = sy[j], sx[j]
        for _ in range(rounds if W < 1000 else 3):
            want = cur[ty[:, None] + dy, tx[:, None] + dx]
            cost = lambda y, x: ((cur[y[:, None] + dy, x[:, None] + dx] - want) ** 2).sum((1, 2))
            c = cost(fy, fx)

            def better(y, x, ok, fy, fx, c):
                y, x = np.where(ok, y, fy), np.where(ok, x, fx)
                n = cost(y, x)
                u = n < c
                return np.where(u, y, fy), np.where(u, x, fx), np.where(u, n, c)

            for st in (8, 4, 2, 1):                                           # what suits the neighbour may suit me
                for ay, ax in ((0, st), (st, 0), (0, -st), (-st, 0)):
                    ny, nx = ty + ay, tx + ax
                    g = np.where((ny >= 0) & (ny < H) & (nx >= 0) & (nx < W), where[np.clip(ny, 0, H - 1), np.clip(nx, 0, W - 1)], -1)
                    y, x = np.clip(fy[g] - ay, R, H - R - 1), np.clip(fx[g] - ax, R, W - R - 1)
                    fy, fx, c = better(y, x, (g >= 0) & ~bad[y, x], fy, fx, c)
            r = max(H, W)
            while r > 1:                                                      # and chance, near and far
                y = np.clip(fy + rng.integers(-r, r + 1, len(fy)), R, H - R - 1)
                x = np.clip(fx + rng.integers(-r, r + 1, len(fx)), R, W - R - 1)
                fy, fx, c = better(y, x, ~bad[y, x], fy, fx, c)
                r //= 3
            total, weight = np.zeros((H, W, 3)), np.zeros((H, W))
            wt = np.exp(-c / (2 * np.percentile(c, 75) + 1e-6)) + 1e-4
            for a, b in zip(dy, dx):
                np.add.at(total, (ty + a, tx + b), cur[fy + a, fx + b] * wt[:, None])
                np.add.at(weight, (ty + a, tx + b), wt)
            cur = np.where(M[..., None], (total / np.maximum(weight, 1e-9)[..., None]).astype(np.float32), I)
        found = np.mgrid[0:H, 0:W]
        found[0][ty, tx], found[1][ty, tx] = fy, fx
    y, x = np.nonzero(M)                                                      # whole pixels from the best piece, so nothing goes soft
    g = where[y, x] if len(sy) >= 50 else np.full(len(y), -1)
    k = g >= 0
    cur[y[k], x[k]] = .35 * cur[y[k], x[k]] + .65 * cur[fy[g[k]], fx[g[k]]]
    return cur


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("picture")
    a.add_argument("hole", help="a picture of the same size, white where it must be filled")
    a.add_argument("out")
    a.add_argument("--ban", help="a picture, white where no piece may be taken from")
    a = a.parse_args()
    im, hole = cv2.imread(a.picture), cv2.imread(a.hole, 0)
    ban = cv2.imread(a.ban, 0) if a.ban else None
    if im is None or hole is None or (a.ban and ban is None):
        raise SystemExit("cannot open one of the pictures")
    if hole.shape != im.shape[:2] or (ban is not None and ban.shape != hole.shape):
        raise SystemExit("the pictures are not the same size")
    cv2.imwrite(a.out, np.clip(fill(im, hole > 127, None if ban is None else ban > 127), 0, 255).round().astype(np.uint8))


if __name__ == "__main__":
    main()
