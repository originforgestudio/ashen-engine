# Film Tools

Small tools for putting new people into a shot that is already filmed, and for checking the result. They came out of remaking the opening film of *A Night of Whisperers*. No part of that film is here.

![An empty set, and the same set with a made-up person, mist and rain laid over it](before-and-after.jpg)

| Tool | What it does |
|---|---|
| `empty_set.py` | Takes the people out of a slow camera move and gives you the empty set as one wide picture |
| `fill.py` | Fills a hole in a picture with matching pieces of the same picture |
| `track.py` | Finds where every frame lies on that wide picture, so new people can stand in the old camera move |
| `stage.py` | Films a `.glb` with Blender's Cycles on a see-through background |
| `lay.py` | Lays the people over the set, with shade at their feet, haze, mist, rain, light and grain |
| `voice.py` | From a recorded voice: how far the mouth is open on each frame, and where the recording sits in a finished film |
| `join.py` | Puts the new frames into the old film and leaves the sound untouched |
| `snaps.py` | Finds moments where something jumps from one frame to the next |

## Use it

Needs Python 3.10 or newer with `numpy` and `opencv-python`, `ffmpeg` for `join.py`, and `bpy` for `stage.py`.

```sh
python3 empty_set.py old.mp4 set.png --first 120 --last 220
python3 track.py old.mp4 set.png shot.npz --first 120 --last 220 --curve 4
python3 stage.py person.glb people --first 120 --frames 100 --size 1920 804
python3 lay.py set.png people new --place shot.npz --size 1920 804 --rain 1 --mist .3
python3 join.py old.mp4 new out.mp4
python3 snaps.py out.mp4 --box 600 100 1100 800
```

Frames are named by their number in the film, which is what `--first` is for. Every tool lists its settings with `--help`.

## What to know first

- `empty_set.py` needs each place to be free of people in more than half of the frames that show it. What stays is a smear: paint it white in a mask and use `fill.py`.
- It lines pictures up with slides, turns and zooms. A camera that walks past things close by needs another method.
- `stage.py` does not follow the old camera by itself. Set `--eye`, `--at` and `--fov` until the floor agrees with the set.
- `snaps.py` also reports cuts. Look at one person at a time with `--box`, since a small jump drowns in a whole picture.
- `voice.py` reads 16 bit `.wav`.

## What was tested

`python3 tests/test_film.py` tries every tool on a film it makes up itself. The tools were rewritten from ones made for a single film, so your shots will find things ours did not. Tell us what you find.

## Credits

- Made by OriginForge Studio, written with AI assistance (Claude). Apache License 2.0.
- `fill.py` uses the idea of [PatchMatch](https://gfx.cs.princeton.edu/pubs/Barnes_2009_PAR/) by Connelly Barnes, Eli Shechtman, Adam Finkelstein and Dan B Goldman. The code is our own.
