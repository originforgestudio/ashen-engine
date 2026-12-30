// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// What is going on right now. Every other file reads and changes this one object.
import { Sound } from "./sound.js";

export const read = async path => {
  const answer = await fetch(path);
  if (!answer.ok) throw Error(`${path} could not be read`);
  return answer.arrayBuffer();
};

export const game = {
  t: 0, // seconds of play
  rate: 1, // 0.3 is slow motion
  engine: null, // the Renderer
  now: null, // the Place
  sound: new Sound(name => read(`world/${name}`)),
  people: [],
  player: null,
  tasks: [],
  playing: false,
  hold: false, // the player may not walk
  keys: {}, // held down
  press: {}, // pressed since the last frame
  look: [0, 0], // how far the mouse moved
  stick: [0, 0],
  bounds: null, // [x0, x1, y0, y1] keeps the player inside
  shake: 0,
  shot: null, // a film camera: {length, at(share) -> {eye, at, fov}}
  view: { yaw: Math.PI, pitch: 12, reach: 4.2, out: 4.2, side: 0.42, fov: 50, eye: [0, 0, 2], at: [0, 1, 1.4], pivot: null },
  camera: null,
  fight: null,
  each: null, // called every frame with the seconds that passed
  onStep: null, // called when a planted foot moves: (person, place, speed)
};
