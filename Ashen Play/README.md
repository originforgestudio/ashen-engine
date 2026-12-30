# Ashen Play

A small playable world in the browser: walk, run and look round, with walls that stop you, a friend who comes along, day and night, and a sword fight. No game engine to install and no libraries, only WebGL 2 and plain JavaScript.

![The courtyard by day and a fight by night, with made-up people](courtyard.jpg)

It is the working part of *A Night of Whisperers*, a browser game made on Ashen Engine, with the game itself taken out. The courtyard, the people and their movements here are all made by the scripts in this folder.

## Try it

Needs Python 3.10 or newer with `numpy`, `scipy` and `opencv-python`, and a browser with WebGL 2.

```sh
python3 build.py                 # about half a minute, makes the folder world
python3 -m http.server 8000      # then open http://localhost:8000
```

W A S D walks, Shift runs, the mouse looks round. In a fight: left click strikes, E is a heavy blow that breaks a guard, right click or Q guards, Space dodges. A guard raised in the last moment opens the other one up. A gamepad works too.

## With your own character

```sh
python3 build.py my-character.glb --cloth 1.0 0.4
```

The file needs a skeleton, y up, facing +z, in metres, without Draco or meshopt compression. `--cloth` says between which two heights a skirt or coat hangs loose. If your rig has unusual bone names, add `--bone hand_l=MyHand`. The movements are worked out from the length of your character's own arms and legs, so nothing has to be recorded. Mend necks, cloth and hair first with the [Character Tools](../Character%20Tools/README.md).

## What is in it

| File | What it does |
|---|---|
| `renderer.js`, `shaders.js` | Draws the place, the people, shadows, sky, fire, grass and glow |
| `body.js`, `hands.js`, `stance.js` | Bends a body, mixes movements, puts hands on things and feet on the ground |
| `play.js` | People who walk, walls, the camera, keys, mouse, gamepad, filmed shots, and tasks that wait |
| `duel.js` | The sword fight |
| `load.js`, `props.js`, `sound.js`, `game.js`, `math.js` | Loading, a sword and other things to hold, sound from where it happens, shared state, arithmetic |
| `demo.js`, `index.html` | The courtyard. Read this one first |
| `make_world.py`, `make_person.py`, `moves.py`, `build.py` | Make the place and its light, a person, and the 22 movements |

A scene is a function that waits:

```js
start(function* () {
  yield* walkTo(guard, [[6, -8], [6, 2]]);
  yield* wait(2);
  yield* shot(4, { eye: [9, -9, 4], at: [0, 4, 1.4], fov: 42 }, { eye: [4, 3, 2], at: [0, 9, 1.2], fov: 32 });
});
```

Lengths are metres and z is up. Every binary file begins with four letters (`ASHP` place, `ASHL` light, `ASHG` plants, `ASHN` person), the length of a JSON head, the head, and then the numbers it names. The writers in `make_world.py` and `make_person.py` show each one.

## What to know first

- The renderer, bodies and sound survived only in a packed form. The names that other files use were given back, but inside them many names are one letter long.
- The fight has no sounds, because none are included. `game.sound` plays what you load into it, and stays silent about the rest.
- The movements are simple, made from a few poses. Recorded ones look better, and `make_person.py` is the place to add them.
- Walls are upright boxes and circles, and the ground is one height at each place. There are no stairs to go under.

## What was tested

`npm install && npm test` plays the courtyard in Chrome with nobody at the keys. It checks that walking follows the keys, walls hold, the friend keeps up, feet do not slide, the blade reaches the other person, fights end, and a blade knocked back leaves the body whole. Set `CHROME` if yours is not at `/usr/bin/google-chrome`, and `SEED` for a different fight.

It ran on Linux in Chrome without a graphics card. Not measured here: speed on a real card, Safari, Firefox and phones.

## Credits

- Changed from [Ashen Engine](https://github.com/nkieswetter/ashen-engine) by Nick, by way of the Studio Film and Studio Crew releases of [embw_l0x](https://github.com/embwl0x/ashen-engine). Apache License 2.0.
- The walking, camera, fighting and the making of worlds and people are by OriginForge Studio, written with AI assistance (Claude).

No characters, voices, story, places, recorded movements or sounds from the game are here.
