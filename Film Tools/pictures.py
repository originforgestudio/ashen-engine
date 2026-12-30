# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""What the film tools share: reading frames, light instead of paint values, and lining two pictures up."""
import cv2
import numpy as np


def film(path):
    c = cv2.VideoCapture(str(path))
    if not c.isOpened():
        raise SystemExit(f"cannot open {path}")
    return c, c.get(cv2.CAP_PROP_FPS), int(c.get(cv2.CAP_PROP_FRAME_COUNT))


def frames(path, first=0, last=None, step=1):
    """Frame number and picture, one at a time. Counts from the start, because jumping into a film can land on the wrong frame."""
    c, _, _ = film(path)
    i = 0
    while last is None or i < last:
        if not c.grab():
            break
        if i >= first and (i - first) % step == 0:
            yield i, c.retrieve()[1]
        i += 1
    c.release()


def light(x):
    """From stored picture values (0 to 1) to amounts of light, where adding and mixing look right."""
    return np.power(np.clip(x, 0, 1), 2.2)


def paint(x):
    return np.power(np.clip(x, 0, 1), 1 / 2.2)


def save(path, im, seed=0):
    """Writes light as an 8 bit picture. A little noise in the rounding keeps skies from showing bands."""
    im = paint(im) * 255 + np.random.default_rng(seed).random(im.shape) - .5
    if not cv2.imwrite(str(path), im.round().clip(0, 255).astype(np.uint8)):
        raise SystemExit(f"cannot write {path}")


class Marks:
    """Points of a picture that can be found again in another one."""
    sift = None

    def __init__(self, im, count=2500):
        g = cv2.createCLAHE(3., (8, 8)).apply(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY))
        self.k, self.d = cv2.SIFT_create(count).detectAndCompute(g, None)

    def onto(self, other):
        """The slide, turn and zoom that lays this picture on the other, as 3 by 3 numbers, and how many points agree."""
        if self.d is None or other.d is None or len(other.d) < 2:
            return None, 0
        m = [p[0] for p in cv2.BFMatcher().knnMatch(self.d, other.d, 2) if len(p) == 2 and p[0].distance < .75 * p[1].distance]
        if len(m) < 6:
            return None, 0
        a = np.float32([self.k[x.queryIdx].pt for x in m])
        b = np.float32([other.k[x.trainIdx].pt for x in m])
        M, ok = cv2.estimateAffinePartial2D(a, b, ransacReprojThreshold=2.5, maxIters=6000)
        return (None, 0) if M is None else (np.vstack([M, [0, 0, 1]]), int(ok.sum()))
