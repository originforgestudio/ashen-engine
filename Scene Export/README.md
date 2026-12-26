# Scene Export

Takes a played scene out of a game and writes one `.glb` for Blender, Unity and Unreal Engine 5. The scene arrives in parts you can open and change: buildings, plants, people with bones and their movement, what they hold and wear, every camera, the sun and the lamps.

Built on [Ashen Engine](https://github.com/nkieswetter/ashen-engine) by Nick and [its Mac and Linux version](https://github.com/embwl0x/ashen-engine) by embw_l0x.

This works on **played scenes** of a browser game. For sculptures, figures and films made inside Ashen, use embw_l0x's own export: `./run.sh agent export NAME` ([MODELS.md](../MODELS.md)).

## Where it stands

| Program | State |
|---|---|
| Blender 5.0 | Works |
| Unity with glTFast | Not tested yet |
| Unreal Engine 5 | Not tested yet |

**It reads one game's scene format for now:** the one behind *A Night of Whisperers*, the game it was written for. That game's files are not in this repository, so you can't run the recorder on your own project without changing it. Reading Ashen's own scenes is not done yet.

## Help test it

[`test-scene/Test scene.glb`](test-scene) is a small stand-in made of wooden dummies. It is laid out like a real export: 23-bone people, walking and waving, cups in their hands, two lamps, a sun and two cameras.

- **Unity:** Window > Package Manager > + > Add package by name > `com.unity.cloud.gltfast`, then drag the file into Assets.
- **Unreal Engine 5:** File > Import Into Level.
- **Blender:** File > Import > glTF 2.0.

What we'd like to know: which version you used, whether all three dummies move, whether the cups stay in their hands, whether the cameras and lamps arrived, and how bright it is.

## Use it

Needs Chrome, Node, and Python with `numpy` and `opencv-python`.

```sh
npm install
node record.mjs GAME_FOLDER SCENES.json arrival arrival.json
python3 export.py GAME_FOLDER arrival.json "Arrival.glb"
blender -b -P to_blend.py -- "Arrival.glb"      # optional: a .blend with sky and camera cuts
```

`SCENES.json` says where a scene starts, how long it lasts, where the player walks and who gets the fullest detail. See `scenes.example.json`. `--bounds x0 x1 y0 y1` keeps only that part of the place.

## What stays behind

Sound, flames, sparks and magic, water movement, fog, the drawn sky, and the rules of the game. The light is real lamps and a sun, so each program shows its own version of the mood.

## Your work stays yours

Apart from the wooden test scene, there are no models, voices or scenes here. `.gitignore` keeps `.glb`, `.blend`, `.fbx` and recordings out of the repository.
