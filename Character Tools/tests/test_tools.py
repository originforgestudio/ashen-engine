# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Runs every tool on the made-up person.  python3 tests/test_tools.py"""
import pathlib
import re
import subprocess
import sys
import tempfile
import unittest

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
from person import Person  # noqa: E402


class Tools(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.dir.cleanup)
        cls.run_("make_test_person.py", cls.at("start"))

    @classmethod
    def at(cls, name):
        return str(pathlib.Path(cls.dir.name, name + ".glb"))

    @staticmethod
    def run_(tool, *args):
        r = subprocess.run([sys.executable, str(HERE / tool), *map(str, args)], capture_output=True, text=True)
        if r.returncode:
            raise AssertionError(r.stderr or r.stdout)
        return r.stdout

    def sound(self, p):
        self.assertTrue(np.isfinite(p.P).all() and np.isfinite(p.D).all())
        np.testing.assert_allclose(p.D.sum(1), 1, atol=1e-3)
        self.assertLess(p.T.max(), len(p.P))

    def test_saving_changes_nothing(self):
        a = Person(self.at("start"))
        a.save(self.at("same"))
        b = Person(self.at("same"))
        for k in ("P", "N", "U", "T", "D"):
            np.testing.assert_allclose(getattr(a, k), getattr(b, k), atol=1e-6)

    def test_neck(self):
        before, after = map(float, re.search(r"x([\d.]+) before, x([\d.]+) now", self.run_("neck.py", self.at("start"), self.at("neck"))).groups())
        self.assertGreater(before, 1.1)
        self.assertLess(after, 1.03)
        a, b = Person(self.at("start")), Person(self.at("neck"))
        self.sound(b)
        np.testing.assert_allclose(a.P, b.P, atol=1e-6)   # standing still, nothing moves

    def test_cloth(self):
        said = self.run_("cloth.py", self.at("start"), self.at("cloth"), "--from", .35, "--to", 1.0)
        before, after = map(int, re.search(r"torn edges: (\d+) before, (\d+) now", said).groups())
        self.assertGreater(before, 500)
        self.assertLess(after, before / 10)
        self.sound(Person(self.at("cloth")))

    def test_cloth_by_itself(self):
        said = self.run_("cloth.py", self.at("start"), self.at("found"))
        before, after = map(int, re.search(r"torn edges: (\d+) before, (\d+) now", said).groups())
        self.assertLess(after, before * .65)
        self.sound(Person(self.at("found")))

    def test_hair(self):
        self.run_("hair.py", self.at("start"), self.at("hair"), "--material", "Hair", "--count", 1500)
        a, b = Person(self.at("start")), Person(self.at("hair"))
        self.sound(b)
        new = b.P[len(a.P):]
        self.assertGreater(len(new), 10000)
        d = np.linalg.norm(new[::50, None] - a.P[None, ::3], axis=2).min(1)
        self.assertLess(d.max(), .06)   # no strand flies off
        t = b.T[b.part == b.part.max()]
        front = np.cross(b.P[t[:, 1]] - b.P[t[:, 0]], b.P[t[:, 2]] - b.P[t[:, 0]])
        self.assertGreater(((front * b.N[t].sum(1)).sum(1) >= -1e-12).mean(), .99)   # lit from the right side
        acc = b.j["accessors"][b.mesh["primitives"][-1]["attributes"]["_SWAY"]]
        self.assertEqual((acc["count"], acc["type"]), (len(new), "SCALAR"))

    def test_mouth(self):
        self.run_("mouth.py", self.at("start"), self.at("mouth"), "--at", 0, 1.64, .10)
        a, b = Person(self.at("start")), Person(self.at("mouth"))
        self.sound(b)
        new, D = b.P[len(a.P):], b.D[len(a.P):]
        self.assertLess(np.abs(new - [0, 1.64, .10]).max(), .07)
        self.assertTrue(set(D.argmax(1)) == {b.bone("head"), b.bone("jaw")})

    def test_wrong_name_is_explained(self):
        with self.assertRaisesRegex(AssertionError, "There are: Body, Hair"):
            self.run_("hair.py", self.at("start"), self.at("x"), "--material", "Wig")


if __name__ == "__main__":
    unittest.main()
