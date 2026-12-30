# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Makes everything the courtyard needs, in the folder world: the place, its light, and a made-up person mended with the Character Tools.

python3 build.py                          with the made-up person
python3 build.py my-character.glb         with your own rigged character
"""
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
TOOLS = HERE.parent / "Character Tools"


def run(tool, *args):
    subprocess.run([sys.executable, str(tool), *map(str, args)], check=True)


run(HERE / "make_world.py", HERE / "world")
with tempfile.TemporaryDirectory() as t:
    if len(sys.argv) > 1:
        run(HERE / "make_person.py", sys.argv[1], HERE / "world" / "person", *sys.argv[2:])
    else:
        a, b, c, d, e = (f"{t}/{n}.glb" for n in "abcde")
        run(TOOLS / "make_test_person.py", a)
        run(TOOLS / "neck.py", a, b)
        run(TOOLS / "cloth.py", b, c)
        run(TOOLS / "hair.py", c, d, "--material", "Hair", "--count", 5000)
        run(HERE / "make_person.py", d, HERE / "world" / "person", "--cloth", 1.0, .4)
print("Now start a small server in this folder, for example  python3 -m http.server 8000  and open http://localhost:8000")
