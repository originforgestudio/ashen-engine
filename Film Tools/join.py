# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Puts new frames into an old film and leaves the rest, and the sound, as they were. Needs ffmpeg.
"""
import argparse
import pathlib
import subprocess

import cv2

from pictures import film, frames


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("film")
    a.add_argument("new", help="a folder with the new frames, named by their number in the film: 00120.png is frame 120")
    a.add_argument("out")
    a.add_argument("--quality", type=int, default=18, help="lower is better and larger")
    a.add_argument("--preset", default="slow")
    a = a.parse_args()
    if pathlib.Path(a.out).resolve() == pathlib.Path(a.film).resolve():
        raise SystemExit("write to another file: the old film is read while the new one is made")
    c, fps, total = film(a.film)
    W, H = int(c.get(cv2.CAP_PROP_FRAME_WIDTH)), int(c.get(cv2.CAP_PROP_FRAME_HEIGHT))
    c.release()
    new = {int(f.stem): f for f in pathlib.Path(a.new).glob("[0-9]*.png")}
    p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", f"{fps:.6f}", "-i", "-", "-i", a.film,
                          "-map", "0:v", "-map", "1:a?", "-c:a", "copy", "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p",
                          "-c:v", "libx264", "-preset", a.preset, "-crf", str(a.quality), "-colorspace", "bt709", "-color_trc", "bt709", "-color_primaries", "bt709", "-color_range", "tv",
                          "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    used = 0
    for i, f in frames(a.film):
        if i in new:
            f = cv2.imread(str(new.pop(i)))
            if f is None or f.shape != (H, W, 3):
                p.kill()
                raise SystemExit(f"new frame {i} is not {W} by {H}")
            used += 1
        p.stdin.write(f.tobytes())
    p.stdin.close()
    if p.wait():
        raise SystemExit("ffmpeg failed")
    print(f"{used} new frames" + (f", {len(new)} not used because the film has no such frame" if new else ""))


if __name__ == "__main__":
    main()
