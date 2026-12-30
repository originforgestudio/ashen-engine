# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Tries every tool on a film made up here: a camera that slides over a wall while a ball crosses it.  python3 tests/test_film.py"""
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
import wave

import cv2
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
from pictures import frames  # noqa: E402

W, H, N = 480, 200, 40


def wall():
    g = np.random.default_rng(1)
    im = np.full((240, 700, 3), 110, np.uint8)
    for _ in range(900):
        x, y, s = g.integers(0, 700), g.integers(0, 240), g.integers(4, 22)
        cv2.rectangle(im, (int(x), int(y)), (int(x + s), int(y + s // 2)), g.integers(40, 200, 3).tolist(), -1)
    return cv2.GaussianBlur(im, (0, 0), .8)


def slide(i):
    return 10 + 4 * i, 12 + .4 * i


class Film(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        t = tempfile.TemporaryDirectory()
        cls.addClassCleanup(t.cleanup)
        cls.d = pathlib.Path(t.name)
        cls.wall, g = wall(), np.random.default_rng(2)
        sr = 16000
        cls.sr, s = sr, np.arange(int(sr * N / 24)) / sr
        cls.voice = np.sin(2 * np.pi * 180 * s[:sr // 2]) * np.sin(np.pi * s[:sr // 2] * 4) ** 2 * .5 + g.normal(size=sr // 2) * .01
        mix = np.sin(2 * np.pi * 330 * s) * .1
        mix[8000:8000 + sr // 2] += cls.voice
        for n, x in (("voice", cls.voice), ("mix", mix)):
            with wave.open(str(cls.d / f"{n}.wav"), "wb") as w:
                w.setparams((1, 2, sr, 0, "NONE", ""))
                w.writeframes((x * 32000).astype("<i2").tobytes())
        p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "24", "-i", "-", "-i", str(cls.d / "mix.wav"),
                              "-c:v", "libx264", "-crf", "8", "-pix_fmt", "yuv420p", "-c:a", "aac", str(cls.d / "old.mp4")], stdin=subprocess.PIPE)
        for i in range(N):
            x, y = slide(i)
            f = cv2.warpAffine(cls.wall, np.float32([[1, 0, -x], [0, 1, -y]]), (W, H))
            cv2.circle(f, (30 + 11 * i, 110), 26, (30, 30, 220), -1)
            if i == 25:
                f = np.roll(f, 14, 1)                                         # the fault snaps.py has to find
            p.stdin.write(f.tobytes())
        p.stdin.close()
        assert p.wait() == 0

    def run_(self, tool, *args, fails=False):
        r = subprocess.run([sys.executable, str(HERE / tool), *map(str, args)], capture_output=True, text=True)
        self.assertEqual(bool(r.returncode), fails, r.stderr + r.stdout)
        return r.stdout + r.stderr

    def test_empty_set_and_track(self):
        d = self.d
        self.run_("empty_set.py", d / "old.mp4", d / "set.png", "--last", 24, "--step", 2)
        got = cv2.imread(str(d / "set.png")).astype(float)
        x, y = slide(0)
        want = cv2.warpAffine(self.wall, np.float32([[1, 0, -x], [0, 1, -y]]), got.shape[1::-1]).astype(float)
        seen = got.sum(2) > 0
        off = np.abs(got - want).mean(2)[seen]
        self.assertLess(np.median(off), 8)
        self.assertLess((off > 60).mean(), .02)                               # no ball left
        self.run_("track.py", d / "old.mp4", d / "set.png", d / "t.npz", "--last", 24)
        z = np.load(d / "t.npz")
        np.testing.assert_allclose(z["place"][:, 0, 2] - z["place"][0, 0, 2], 4 * np.arange(24), atol=1)
        self.run_("track.py", d / "old.mp4", d / "set.png", d / "c.npz", "--last", 24, "--curve", 3)
        np.testing.assert_allclose(np.load(d / "c.npz")["place"][:, 0, 2] - z["place"][0, 0, 2], 4 * np.arange(24), atol=1)

    def test_fill(self):
        y, x = np.mgrid[0:160, 0:240]
        im = np.repeat((128 + 90 * np.sign(np.sin(x / 4) * np.sin(y / 4)))[..., None], 3, 2).astype(np.uint8)
        hole = np.zeros((160, 240), np.uint8)
        hole[60:100, 90:140] = 255
        broken = im.copy()
        broken[hole > 0] = (0, 0, 255)
        for n, p in (("b", broken), ("h", hole)):
            cv2.imwrite(str(self.d / f"{n}.png"), p)
        self.run_("fill.py", self.d / "b.png", self.d / "h.png", self.d / "f.png")
        got = cv2.imread(str(self.d / "f.png")).astype(int)
        self.assertTrue((got[hole == 0] == im[hole == 0]).all())
        inside = got[hole > 0]
        self.assertGreater(inside.std(), 50)                                  # a pattern, not a grey patch
        self.assertLess(np.abs(inside[:, 0] - inside[:, 2]).max(), 12)        # and no red left
        self.assertLess(np.abs(got - im)[hole > 0].mean(), 45)

    def test_lay_and_join(self):
        d = self.d
        cv2.imwrite(str(d / "wall.png"), self.wall[:H, :W])
        (d / "people").mkdir()
        for i in range(10, 14):
            r = np.zeros((H, W, 4), np.uint16)
            r[40:190, 200:260] = (0, 65535, 0, 65535)
            cv2.imwrite(str(d / f"people/{i:05d}.png"), r)
        self.run_("lay.py", d / "wall.png", d / "people", d / "new", "--rain", 1, "--mist", .2, "--glow", 60, 60, 20, 1, .5, .1, 1)
        a = cv2.imread(str(d / "new/00010.png"))
        self.assertGreater(a[100, 230, 1], 230)
        self.assertLess(a[100, 230, 2], 120)
        self.assertGreater(a[60, 60, 2], self.wall[60, 60, 2])
        self.run_("lay.py", d / "wall.png", d / "people", d / "again", "--rain", 1, "--mist", .2, "--glow", 60, 60, 20, 1, .5, .1, 1)
        self.assertTrue((a == cv2.imread(str(d / "again/00010.png"))).all())
        self.assertIn("4 new frames", self.run_("join.py", d / "old.mp4", d / "new", d / "out.mp4", "--preset", "veryfast"))
        old, new = ([f.astype(int) for _, f in frames(d / n)] for n in ("old.mp4", "out.mp4"))
        self.assertEqual(len(new), N)
        for i in (0, 9, 14, 39):
            self.assertLess(np.abs(old[i] - new[i]).mean(), 4)
        self.assertLess(np.abs(new[10] - a).mean(), 6)
        sound = [subprocess.run(["ffmpeg", "-v", "error", "-i", str(d / n), "-map", "0:a", "-c", "copy", "-f", "md5", "-"], capture_output=True, text=True).stdout for n in ("old.mp4", "out.mp4")]
        self.assertTrue(sound[0])
        self.assertEqual(*sound)
        self.run_("join.py", d / "old.mp4", d / "new", d / "old.mp4", fails=True)

    def test_voice(self):
        self.run_("voice.py", "mouth", self.d / "voice.wav", self.d / "m.json")
        m = json.loads((self.d / "m.json").read_text())
        self.assertEqual(len(m), 12)
        self.assertGreater(max(m), .8)
        self.assertLess(m[6], .35)                                            # the voice is silent half way
        self.assertTrue(self.run_("voice.py", "find", self.d / "voice.wav", self.d / "mix.wav").startswith("0.500 s"))

    def test_snaps(self):
        out = self.run_("snaps.py", self.d / "old.mp4", "--over", 1.4)
        self.assertRegex(out, r"frame 2[56],")
        self.assertRegex(out, r"\n[12] found")

    def test_stage(self):
        try:
            import bpy  # noqa: F401
        except ImportError:
            self.skipTest("bpy is not installed")
        person = self.d / "p.glb"
        self.run_(HERE.parent / "Character Tools" / "make_test_person.py", person)
        self.run_("stage.py", person, self.d / "s", "--size", 160, 90, "--samples", 2)
        a = cv2.imread(str(self.d / "s/00000.png"), cv2.IMREAD_UNCHANGED)
        self.assertEqual((a.shape, a.dtype), ((90, 160, 4), np.dtype(np.uint16)))
        solid = (a[..., 3] > 60000).mean()
        self.assertTrue(.03 < solid < .5, solid)


if __name__ == "__main__":
    unittest.main()
