# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Two things from a recorded voice: how far the mouth is open on each frame, and where a recording sits in a finished film.
Reads and writes .wav.
"""
import argparse
import json
import wave

import numpy as np


def read(path):
    with wave.open(str(path)) as w:
        n, wide, sr = w.getnchannels(), w.getsampwidth(), w.getframerate()
        d = w.readframes(w.getnframes())
    if wide != 2:
        raise SystemExit(f"{path}: save it as 16 bit first")
    return np.frombuffer(d, "<i2").reshape(-1, n).mean(1) / 32768, sr


def loud(x, n):
    return np.sqrt(np.convolve(x * x, np.ones(n) / n, "same"))


def mouth(x, sr, fps=24):
    """0 closed to 1 open, one number a frame. Loudness opens it. Bright sounds such as s, t and i keep it narrower than an open a."""
    n = max(1, int(sr * .0104))
    r = loud(x, n)
    if r.max() < 1e-5:
        return np.zeros(int(np.ceil(len(x) / sr * fps)))
    level = np.clip(r / np.percentile(r[r > r.max() * .05], 92), 0, 1.1)
    bright = loud(np.diff(x, prepend=x[0]) * sr / 48000, n) / (r + 1e-4)
    m = level ** .8 * np.clip(1.25 - bright * 1.1, .25, 1)
    at = (np.arange(int(np.ceil(len(x) / sr * fps))) / fps + .02) * sr        # a touch early, as a mouth is
    half = max(1, int(sr * .00625))
    c = np.concatenate([[0], np.cumsum(m)])
    a, b = np.clip(at - half, 0, len(m) - 1).astype(int), np.clip(at + half, 1, len(m)).astype(int)
    e = (c[b] - c[a]) / np.maximum(1, b - a)
    return np.clip(np.convolve(np.pad(e, 1, mode="edge"), [.25, .5, .25], "valid") * 1.15, 0, 1)


def find(x, mix, sr):
    """Seconds into the mix where the recording starts, and how sure that is, 0 to 1. Works under music, since it compares changes."""
    x, mix = np.diff(x), np.diff(mix)
    if len(x) > len(mix):
        raise SystemExit("the recording is longer than the film")
    n = 1 << int(np.ceil(np.log2(len(mix) + len(x))))
    c = np.fft.irfft(np.fft.rfft(mix, n) * np.conj(np.fft.rfft(x, n)), n)[:len(mix) - len(x) + 1]
    s = np.concatenate([[0], np.cumsum(mix * mix)])
    r = c / np.sqrt((s[len(x):] - s[:len(mix) - len(x) + 1]) * (x @ x) + 1e-9)
    k = int(np.argmax(r))
    return k / sr, float(r[k])


def main():
    a = argparse.ArgumentParser(description=__doc__)
    do = a.add_subparsers(dest="do", required=True)
    m = do.add_parser("mouth", help="writes a list of numbers from 0 to 1, one for each frame")
    m.add_argument("voice")
    m.add_argument("out", help=".json")
    m.add_argument("--fps", type=float, default=24)
    f = do.add_parser("find", help="says where a recording starts in the sound of a film")
    f.add_argument("voice")
    f.add_argument("film_sound")
    a = a.parse_args()
    x, sr = read(a.voice)
    if a.do == "mouth":
        with open(a.out, "w") as o:
            json.dump([round(float(v), 3) for v in mouth(x, sr, a.fps)], o)
    else:
        mix, sr2 = read(a.film_sound)
        if sr != sr2:
            raise SystemExit("save both with the same number of samples a second first")
        t, sure = find(x, mix, sr)
        print(f"{t:.3f} s, score {sure:.2f}" + ("" if sure > .3 else ", too low to trust"))


if __name__ == "__main__":
    main()
