# Character Tools

Small tools that make a rigged character look more real. Each reads a `.glb`, changes one thing and writes a new `.glb`, so you can use one or all of them.

![The made-up test person before and after](before-and-after.jpg)

| Tool | What it does |
|---|---|
| `neck.py` | Automatic rigging often lets the upper arms pull on the neck, so it grows wide once the arms are lowered. This frees the neck, throat and collar from the arms. |
| `cloth.py` | Finds where a skirt, coat or sleeve tears in a stride or with raised arms, and gives those places a softer bend. |
| `hair.py` | Grows separate strands over hair that was modelled as one solid shape. They follow the carved locks and take their colour from the paint beneath. |
| `mouth.py` | Teeth, gums, a tongue and the dark of the mouth. The upper row follows the head, the lower row and the tongue follow the jaw. |
| `sway.js` | Cloth and hair on a spring in a browser game: they trail behind, swing past and settle. |

## Use it

Needs Python 3.10 or newer with `numpy` and `scipy`, and `opencv-python` if you mark the hair with a picture.

```sh
python3 neck.py  person.glb 1.glb
python3 cloth.py 1.glb 2.glb
python3 hair.py  2.glb 3.glb --material Hair          # or --mask hair.png, white where the paint shows hair
python3 mouth.py 3.glb 4.glb --at 0 1.64 .10          # where the lips meet, in the middle and at the front, in metres
```

Every tool lists its settings with `--help`. If your rig has unusual bone names, say which is which: `--bone jaw=Mandible`.

In a game loop:

```js
import { Sway } from "./sway.js";
const sway = new Sway();
const lag = sway.step(seconds, chestPosition);   // once a frame
```

Move each point of the cloth or hair by `lag` times how loose it is, from 0 at the seam or root to 1 at the free end. `hair.py` writes that number into the file as `_SWAY`. For cloth you make your own, for example by height below the waist. A quick turn on the spot does not move it, only a change of place does.

No character to hand? `python3 make_test_person.py person.glb` writes the made-up one in the picture.

## What to know first

- The mesh needs a skeleton, y up, facing +z, in metres. Files with Draco or meshopt compression, or with shape keys, are refused with a message.
- `hair.py` needs the hair to have its own material, or a mask. 12,000 strands add about 170,000 triangles, so use fewer (`--count`) for people in the distance. Look closely where hair lies on a collar: strands can catch there.
- `mouth.py` does not cut the lips open. They must already part and follow a jaw bone.
- `cloth.py` finds torn places by itself and mends most of them. `--from` and `--to` solve everything between two heights, which gives a stiffer, calmer skirt, but if the legs are part of the same mesh they are solved too and can come through the cloth.
- It changes how cloth bends. It is not a cloth simulation, and cloth can still pass through a leg.

## What was tested

- Every tool on the made-up person, with the tests in `tests/`, and the result opened and rendered in Blender's Python module.
- Earlier versions of the same methods are in *A Night of Whisperers*, running in the browser. These files were rewritten from those to work on any character.
- Not tested yet: Unity, Unreal Engine 5, and rigs from every program. Tell us what you find.

```sh
python3 tests/test_tools.py
npm test
```

## How we got here

These came out of making *A Night of Whisperers*, a browser game with an opening film, on Ashen Engine. What helped most:

1. **Look at faces and necks at full size, beside the original model from the same angle.** Small pictures hid the faults.
2. **Mend the bending before touching the shape.** Most of what looked like a bad model was a rig that tied the wrong parts together.
3. **Strands over solid hair, not instead of it.** The solid hair stays underneath, so no scalp shows and the outline stays the artist's.
4. **Let cloth and hair arrive late.** A small lag makes a walk look much less like a doll's.
5. **Check movement, not only stills.** Snapping from one frame to the next never shows in a single picture.

## Credits

- Built on [Ashen Engine](https://github.com/nkieswetter/ashen-engine) by Nick and [its Mac and Linux version](https://github.com/embwl0x/ashen-engine) by embw_l0x.
- `cloth.py` follows the paper *Robust Skin Weights Transfer via Weight Inpainting* by Rinat Abdrashitov, Kim Raichstat, Jared Monsen and David Hill (SIGGRAPH Asia 2023 Technical Communications). It is written anew from the paper.
- `hair.py` takes its idea from [mesh-2-hair](https://github.com/vibegameengine/mesh-2-hair) by VibeGameEngine (MIT). The code is our own.
- Written with AI assistance (Claude), directed by OriginForge Studio.

## Your work stays yours

There are no characters, voices or story from any game here, only the made-up test person. `.gitignore` keeps `.glb`, `.blend`, `.fbx` and `.png` files in this folder out of the repository.
