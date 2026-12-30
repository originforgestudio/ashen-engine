// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// A courtyard, four dummies, a walk and a fight. A small example of how the parts go together.
import { game } from "./game.js";
import { grip } from "./hands.js";
import { loadPerson, openWorld, setHour } from "./load.js";
import { add, draw, follow, listen, loop, remove, shot, start, step, until, wait, walkTo } from "./play.js";
import { duel } from "./duel.js";
import { props } from "./props.js";
import { trails } from "./stance.js";

const $ = id => document.getElementById(id);
const say = (text, seconds = 5) => {
  $("say").textContent = text;
  $("say").classList.add("on");
  clearTimeout(say.later);
  say.later = setTimeout(() => $("say").classList.remove("on"), seconds * 1000);
};
let world, dummy, sword;

function clear() {
  game.tasks = [];
  game.each = game.fight = game.shot = null;
  game.hold = false;
  game.rate = 1;
  for (const p of [...game.people]) remove(p);
  $("tags").innerHTML = "";
}

const looks = { hero: [0.55, 0.75, 1.1, 0.7], friend: [0.6, 1.0, 0.65, 0.7], foe: [1.15, 0.5, 0.42, 0.75], foe2: [0.5, 0.42, 0.42, 0.75] };
const armed = who => ({ dye: looks[who], items: [["handR", sword]], role: who });

function* walk() {
  setHour(world, "day");
  game.player = add(dummy, { at: [-1, 11.5], heading: 0, dye: looks.hero, role: "hero" });
  follow(add(dummy, { at: [0.4, 12], dye: looks.friend, role: "friend" }));
  const guard = add(dummy, { at: [-6, 2], dye: looks.foe2, role: "guard" });
  start(function* () { for (;;) { yield* walkTo(guard, [[-6, -8], [6, -8], [6, 2], [-6, 2]]); yield* wait(2); } });
  game.view.yaw = 0;
  yield* shot(5, { eye: [9, -9, 4.5], at: [0, 4, 1.4], fov: 42 }, { eye: [4, 3, 2.1], at: [-0.5, 11, 1.2], fov: 32 });
  say("Walk about. Your friend comes along.");
}

function* fight() {
  setHour(world, "night");
  game.player = add(dummy, { at: [-1, 1.5], ...armed("hero") });
  const friend = add(dummy, { at: [1.6, 2], ...armed("friend") }), a = add(dummy, { at: [-1.4, -4.5], ...armed("foe") }), b = add(dummy, { at: [1.8, -5], ...armed("foe2") });
  game.view.yaw = 0;
  const f = duel({ mine: [game.player, friend], foes: [a, b], centre: [0, -1.5], radius: 7, bars: $("tags") });
  say("Strike, guard late to open them up, and break a guard with E.", 7);
  yield* until(() => f.over);
  yield* wait(1.5);
  say(f.won ? "The courtyard is yours." : "You fell. Press Escape and try again.", 8);
}

export function begin(scene) {
  clear();
  $("menu").style.display = "none";
  game.playing = true;
  start(scene === "night" ? fight : walk);
}

async function main() {
  world = await openWorld($("view"), "world");
  Object.assign(game, { engine: world.engine, now: world.place });
  setHour(world, "day");
  dummy = await loadPerson(world.engine, "world/person");
  sword = props.sword(world.engine, grip(dummy, "R"));
  trails(world.engine);
  listen($("view"));
  await game.sound.start().catch(() => {});
  Object.assign(game.view, { eye: [9, -9, 4.5], at: [0, 4, 1.4] });
  for (const scene of ["day", "night"]) {
    $(scene).disabled = false;
    $(scene).onclick = () => { $("view").requestPointerLock?.()?.catch?.(() => {}); begin(scene); };
  }
  $("state").textContent = "Ready";
  addEventListener("keydown", e => { if (e.code === "Escape") { game.playing = false; $("menu").style.display = ""; } });
  loop();
  Object.assign(window, { play: { game, begin, step, draw, ready: true } }); // for the test, and for looking round in the console
}
main().catch(e => { console.error(e); $("state").textContent = e.message; window.play = { failed: String(e.stack ?? e) }; });
