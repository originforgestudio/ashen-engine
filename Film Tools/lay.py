# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Lays filmed people over a picture of the set, with shade at their feet, haze, mist, rain, light and grain.
"""
import argparse
import pathlib

import cv2
import numpy as np

from pictures import light, save


class Air:
    """What hangs and falls between the camera and the people, for one size of picture. Colours are red, green, blue."""

    def __init__(self, W, H, seed=5):
        self.W, self.H, self.seed = W, H, seed
        self.y, self.x = np.mgrid[0:H, 0:W].astype(np.float32)
        k = H / 804
        self.sheets = [(self.sheet(900, 34 * k, 1, 1), 46 * k, .050), (self.sheet(260, 80 * k, 1, 2), 92 * k, .075), (self.sheet(40, 170 * k, 3, 3), 170 * k, .055)]
        m = np.random.default_rng(seed).random((H // 4, W // 2)).astype(np.float32)
        m = cv2.GaussianBlur(m, (0, 0), 38 * k)
        self.fog = cv2.resize((m - m.min()) / (m.max() - m.min()), (W * 2, H))

    def sheet(self, count, length, thick, seed, slant=.10):
        """Drops at one distance, on a tile two pictures high that slides down and joins itself."""
        W, H2, g = self.W, self.H * 2, np.random.default_rng([self.seed, seed])
        t = np.zeros((H2, W), np.float32)
        for _ in range(count):
            x, y, l, b = g.random() * W, g.random() * H2, length * (.6 + .8 * g.random()), float(.35 + .65 * g.random())
            for up in (0, H2) if y + l > H2 else (0,):
                cv2.line(t, (int(x * 8), int((y - up) * 8)), (int((x - slant * l) * 8), int((y - up + l) * 8)), b, thick, cv2.LINE_AA, 3)
        return cv2.GaussianBlur(t, (0, 0), .7 if thick == 1 else 1.6)

    def rain(self, im, i, k=1., color=(.74, .86, 1.)):
        for t, speed, a in self.sheets:
            im = im + (np.roll(t, int(i * speed) % (2 * self.H), 0)[:self.H] * a * k)[..., None] * np.float32(color)[::-1]
        return im

    def mist(self, im, i, k=.1, color=(.12, .165, .24), speed=1.2):
        """Drifts sideways and lies lower in the picture."""
        f = np.roll(self.fog, int(i * speed), 1)[:, :self.W] * k * (self.y / self.H)
        return im * (1 - f[..., None]) + np.float32(color)[::-1] * f[..., None]

    def glow(self, im, x, y, radius, color, strength):
        d = ((self.x - x) ** 2 + (self.y - y) ** 2) / radius ** 2
        return im + np.float32(color)[::-1] * (strength / (1 + d) ** 2)[..., None]

    def grain(self, im, i, k=.017):
        """Film grain, stronger where it is bright, new on every frame and the same each time the frame is made."""
        n = cv2.GaussianBlur(np.random.default_rng([self.seed, i]).normal(size=(self.H, self.W)).astype(np.float32), (0, 0), .8) * k
        return im + n[..., None] * (.4 + im)

    def shade(self, im, a, k=.55, top=.53):
        """The dark on the ground under whoever stands on it, only below this part of the picture."""
        s = 16 * self.H / 804
        m = cv2.GaussianBlur(np.roll(a[..., 0], int(s), 0), (0, 0), s * 2.2, sigmaY=s * .8)
        return im * (1 - k * m * np.clip((self.y / self.H - top) / .07, 0, 1))[..., None]


def people(path, W, H):
    """Colour as light, and how solid each pixel is. The colours are taken as not yet multiplied by that, as Blender writes them."""
    r = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if r is None or r.ndim != 3 or r.shape[2] != 4:
        raise SystemExit(f"{path} has no see-through background")
    r = r.astype(np.float32) / np.iinfo(r.dtype).max
    c, a = light(r[..., :3]), r[..., 3:]
    if r.shape[:2] != (H, W):
        ca = cv2.resize(c * a, (W, H), interpolation=cv2.INTER_AREA if r.shape[1] > W else cv2.INTER_LINEAR)
        a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA if r.shape[1] > W else cv2.INTER_LINEAR)[..., None]
        c = ca / np.maximum(a, 1e-4)
    return c, a


def over(im, c, a, haze=.05, color=(.12, .165, .24)):
    """People far off take some of the colour of the air, or they look cut out."""
    return im * (1 - a) + (c * (1 - haze) + np.float32(color)[::-1] * haze) * a


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("set", help="the picture of the set")
    a.add_argument("people", help="a folder of numbered .png files with a see-through background, as stage.py writes them")
    a.add_argument("out", help="a folder for the finished frames")
    a.add_argument("--place", help="the .npz of empty_set.py or track.py: the set then moves as it did in the old shot")
    a.add_argument("--size", type=int, nargs=2, help="picture size, needed with --place")
    a.add_argument("--rain", type=float, default=0)
    a.add_argument("--mist", type=float, default=0)
    a.add_argument("--haze", type=float, default=.05)
    a.add_argument("--shade", type=float, default=.55)
    a.add_argument("--grain", type=float, default=.017)
    a.add_argument("--glow", type=float, nargs=7, action="append", default=[], metavar=("X", "Y", "RADIUS", "R", "G", "B", "S"), help="in pixels. Can be given again")
    a = a.parse_args()
    bg = cv2.imread(a.set)
    files = sorted(pathlib.Path(a.people).glob("[0-9]*.png"))
    if bg is None or not files:
        raise SystemExit("cannot open the set, or no numbered .png files for the people")
    bg = light(bg.astype(np.float32) / 255)
    place = None
    if a.place:
        z = np.load(a.place)
        place = dict(zip(z["frame"].tolist(), z["place"]))
        if not a.size:
            raise SystemExit("--place needs --size")
    W, H = a.size or bg.shape[1::-1]
    if place is None and (W, H) != bg.shape[1::-1]:
        bg = cv2.resize(bg, (W, H), interpolation=cv2.INTER_AREA)
    air, out = Air(W, H), pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for f in files:
        i, im = int(f.stem), bg
        if place is not None:
            if i not in place:
                raise SystemExit(f"frame {i} has no place on the set: run track.py for every frame")
            im = cv2.warpAffine(bg, place[i][:2], (W, H), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE).clip(0)
        c, s = people(f, W, H)
        im = over(air.shade(im, s, a.shade), c, s, a.haze)
        for x, y, r, *color, k in a.glow:
            im = air.glow(im, x, y, r, color, k)
        im = air.rain(air.mist(im, i, a.mist), i, a.rain)
        save(out / f.name, air.grain(im, i, a.grain), i)
    print(len(files), "frames")


if __name__ == "__main__":
    main()
