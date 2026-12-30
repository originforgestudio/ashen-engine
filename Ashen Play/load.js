// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Fetches a place, its light, its plants and its people. README.md says what is in the files.
import { read } from "./game.js";
import { Place, Renderer } from "./renderer.js";
import { readPerson } from "./body.js";
import { sortSolids } from "./play.js";

const picture = async (path, more) =>
  createImageBitmap(new Blob([await read(path)], { type: "image/webp" }), { premultiplyAlpha: "none", colorSpaceConversion: "none", ...more });

const parts = data => {
  const long = new DataView(data).getUint32(4, true);
  return [JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, long))), 8 + long];
};

/** Opens a world folder: {engine, place, info}. */
export async function openWorld(canvas, folder) {
  const engine = new Renderer(canvas), info = JSON.parse(new TextDecoder().decode(await read(`${folder}/world.json`)));
  const numbers = [...Array(info.layers).keys()];
  engine.layers(await Promise.all(numbers.map(n => picture(`${folder}/c${n}.webp`))), await Promise.all(numbers.map(n => picture(`${folder}/n${n}.webp`))));
  const place = new Place(engine, await read(`${folder}/place.bin`), "place");
  for (const hour of Object.keys(info.hours)) place.light(hour, await read(`${folder}/${hour}.bin`), await picture(`${folder}/${hour}.webp`));
  const plants = await read(`${folder}/plants.bin`), [list, at] = parts(plants);
  for (const { mesh, spots, n, ...rest } of list.groups) {
    const m = list.meshes[mesh];
    place.plant({ v: new Float32Array(plants, at + m.v, m.verts * 8), i: new Uint32Array(plants, at + m.i, m.count) }, new Float32Array(plants, at + spots, n * 12), rest);
  }
  engine.places.push(place);
  sortSolids(place);
  return { engine, place, info };
}

/** Day, dusk or night, as far as the place has light for it. */
export function setHour({ engine, place, info }, hour) {
  const kept = place.lights[hour], { grade, lamps = [], fires = [], ...air } = info.hours[hour];
  place.use(hour);
  engine.light = { ...engine.light, ...air, sun: kept.sun, power: kept.sunPower, color: kept.sunColor };
  engine.grade = grade;
  engine.lamps = lamps.map(l => ({ ...l, live: true }));
  engine.fires = fires.map(f => ({ ...f }));
  place.lampsToo = false; // walls already remember the lamps that never move
  engine.skyAge = 1e9;
}

export const loadPerson = (engine, path) => readPerson(engine, path, read);
