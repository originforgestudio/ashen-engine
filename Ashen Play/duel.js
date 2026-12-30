// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Sword fighting. Blows land when the steel meets, a guard can be broken, a late guard opens the other one up, and nobody crowds in.
//
//   const fight = duel({ mine: [hero, friend], foes: [a, b], centre: [0, 0], radius: 8 });
//   yield* until(() => fight.over);     // fight.won says how it ended
//
// Everybody needs the moves named in BLOWS, and ready, run, parry, dash and die.
import { game } from "./game.js";
import { face, gait, keepOut, onScreen, start, wait } from "./play.js";
import { closest, meeting, shove, takeSword } from "./stance.js";
import { apart, clamp, mix, wrap } from "./math.js";

// hit and end in seconds; reach in metres; way: where the blow goes, to the side, forwards, up
export const BLOWS = {
  slash1: { hit: 0.27, end: 0.62, reach: 2.35, hurt: 1, arc: 1.25, step: 0.85, way: [0.85, 0.45, -0.45], guard: "parryD", wind: "wind1", bind: 1.22 },
  slash2: { hit: 0.26, end: 0.62, reach: 2.35, hurt: 1, arc: 1.35, step: 0.8, way: [-0.85, 0.45, -0.45], guard: "parryR", wind: "wind2" },
  chop: { hit: 0.37, end: 0.78, reach: 2.4, hurt: 1.6, arc: 0.8, step: 1, way: [0, 0.55, -0.85], guard: "parryH", wind: "windC" },
  thrust: { hit: 0.31, end: 0.76, reach: 2.65, hurt: 1.4, arc: 0.75, step: 1.25, way: [0.95, 0.3, 0.05], guard: "parryF", wind: "windT" },
  side1: { hit: 0.27, end: 0.62, reach: 2.35, hurt: 1, arc: 1.3, step: 0.75, way: [0.95, 0.3, 0], guard: "parryL", wind: "wind1" },
  side2: { hit: 0.26, end: 0.62, reach: 2.35, hurt: 1, arc: 1.3, step: 0.75, way: [-0.95, 0.3, 0], guard: "parryR", wind: "wind2" },
};

const NEAR = 1.28;   // metres between two people as a blow lands: about an arm and a blade

const far = (a, b) => apart(a.at, b.at);
const off = (a, b) => Math.abs(wrap(Math.atan2(b.at[0] - a.at[0], -(b.at[1] - a.at[1])) - a.heading));
const pick = list => list[Math.floor(Math.random() * list.length)];
const sound = (name, of, opts) => game.sound.play(name + Math.floor(Math.random() * of), { near: 4, ...opts });
const pushFrom = (p, from, k, spread = 0) => {
  const a = Math.atan2(p.at[0] - from.at[0], p.at[1] - from.at[1]) + (Math.random() - 0.5) * spread;
  p.duel.push = [Math.sin(a) * k, Math.cos(a) * k];
};

/** Slow motion for a moment. */
export const slow = (rate, seconds) => {
  game.rate = rate;
  start(function* () {
    yield* wait(seconds * rate);
    game.rate = 1;
  });
};

/** Sparks, and the light they throw. */
export function sparks(at, power = 1) {
  const light = { at, power: 5 * power, color: [1, 0.8, 0.5], live: true, plain: true, steady: true, radius: 0.1 };
  const fire = { at: [at[0], at[1], at[2] - 0.3], width: 0.5, height: 0.001, embers: 46, rise: 0.8, seed: Math.random() * 50 };
  const { lamps, fires } = game.engine, drop = (list, x) => list.includes(x) && list.splice(list.indexOf(x), 1);
  lamps.unshift(light);
  fires.push(fire);
  start(function* () {
    for (let t = 0; t < 0.16; ) (t += yield), (light.power = 5 * power * (1 - t / 0.16));
    drop(lamps, light);
    yield* wait(0.1);
    drop(fires, fire);
  });
}

// a blow that meets something stops dead for a moment, and may spring back
function jar(p, seconds, back = false) {
  const act = p.act;
  if (!act) return;
  act.speed = 0.02;
  start(function* () {
    yield* wait(seconds);
    if (p.act !== act) return;
    act.speed = back ? -1.25 : 1;
    if (!back) return;
    yield* wait(0.13);
    if (p.act === act) Object.assign(act, { speed: 0.25, out: true, fade: 0.24 });
  });
}

function stun(p, seconds) {
  Object.assign(p.duel, { blow: null, guard: false, state: "stun", t: 0, long: seconds });
  if (p.act && (!p.act.hold || p.act.root)) p.stop(0.18);
  p.steel.wantTwo = 0;
}

function leap(p, from, k) {
  Object.assign(p.duel, { blow: null, guard: false, safe: 0.75, state: "hurt", t: -0.1 });
  p.play("dash", { fade: 0.05 });
  p.act.root = true;
  pushFrom(p, from, k, 0.9);
}

function fall(p) {
  Object.assign(p.steel, { wantTwo: 0, wantOff: null });
  Object.assign(p.duel, { dead: true, state: "dead", blow: null, guard: false });
  Object.assign(p, { ghost: true, goal: null, watch: null });
  p.play("die", { fade: 0.1, hold: true, speed: 1.15 });
  p.act.root = true;
  game.sound.play("thud1", { at: p.at, near: 4, delay: 0.75, rate: 0.7 });
}

/** Starts a blow. */
export function strike(p, name, at, { late = 0 } = {}) {
  Object.assign(p.duel, { blow: { name, t: late, done: false, at }, state: "blow", guard: false });
  p.play(name, { fade: late ? 0.05 : 0.08, start: late });
  p.act.root = true;
  p.steel.wantTwo = 1;
  sound("swish", 3, { at: p.at, vol: 0.55, rate: 0.86 + Math.random() * 0.18, delay: Math.max(0, BLOWS[name].hit - late - 0.13) });
}

function lands(a, b, blow) {
  const d = b.duel, mine = a === game.player;
  if (d.dead || far(a, b) > blow.reach || off(a, b) > blow.arc || d.safe > 0) return;
  const c = Math.cos(a.heading), s = Math.sin(a.heading), way = [c * blow.way[0] + s * blow.way[1], s * blow.way[0] - c * blow.way[1], blow.way[2]];
  const met = a.duel.blow?.met ?? (a.steel.blade && b.steel.blade ? closest(a.steel.blade, b.steel.blade) : null);
  const middle = met?.q ?? a.joint("chest").map((v, i) => (v + b.joint("chest")[i]) / 2);
  if (d.guard && off(b, a) < 1.25) {
    sound("clang", 3, { at: b.at, vol: 0.95, rate: 0.94 + Math.random() * 0.14 });
    sparks(middle);
    game.shake = Math.max(game.shake, 0.03);
    shove(b, way, blow.hurt, { twist: Math.sign(blow.way[0]) * 0.5, drop: 0.22 * blow.hurt });
    shove(a, [-way[0], -way[1]], 0.55);
    const heavy = a.duel.blow?.heavy;
    jar(a, 0.055, true);
    d.shocked = 0.22;
    if (heavy) {                                  // a heavy blow breaks the guard
      pushFrom(b, a, 2.7);
      start(function* () { yield* wait(0.05); if (!d.dead) stun(b, 1.1); });
      slow(0.45, 0.22);
    } else if (game.t - d.since < 0.32) {         // guarded in the last moment: the attacker stands open
      a.duel.blow = null;
      start(function* () { yield* wait(0.06); if (!a.duel.dead) stun(a, 1.25); });
      if (b === game.player) slow(0.35, 0.32);
    } else {
      pushFrom(b, a, 1.2);
      if (mine) Object.assign(a.duel, { blow: null, state: "hurt", t: 0 });
      else d.wait = Math.min(d.wait, 0.3);
    }
    return;
  }
  const open = mine && d.state === "stun";
  if (open) slow(0.3, 0.3);
  d.hp -= blow.hurt * (open ? 2 : 1);
  sound("thud", 2, { at: b.at });
  sparks(middle, 0.5);
  pushFrom(b, a, 1.8);
  shove(b, way, 1.75 * blow.hurt, { twist: Math.sign(blow.way[0]) * 0.8, drop: 0.35 * blow.hurt });
  jar(a, blow.hurt > 1.3 ? 0.075 : 0.05);
  Object.assign(d, { guard: false, blow: null, quiet: 0 });
  if (b === game.player || mine) game.shake = Math.max(game.shake, b === game.player ? 0.07 : 0.035);
  if (d.hp <= 0) return fall(b);
  d.took = game.t - d.tookAt < 2.4 ? d.took + 1 : 1;
  d.tookAt = game.t;
  if (b !== game.player && d.took >= 2) {         // twice in a row: get away from here
    d.took = 0;
    leap(b, a, 8);
    d.wait = 0.5 + Math.random() * 0.5;
    return;
  }
  d.safe = Math.max(d.safe, 0.16);
  if (d.hp <= 1.2 || blow.hurt > 1.3) stun(b, 0.9);
  else {
    if (b.act && !b.act.hold) b.stop(0.12);
    Object.assign(d, { state: "hurt", t: 0 });
  }
}

export function duel({ mine, foes, centre, radius = 8, life = 7, foeLife = 6, bars = null }) {
  const all = [...mine, ...foes], other = p => (foes.includes(p) ? mine : foes).filter(o => !o.duel.dead);
  const nearest = (p, list) => list.reduce((a, b) => (!a || far(p, b) < far(p, a) ? b : a), null);
  const before = { bounds: game.bounds, reach: game.view.reach, side: game.view.side };
  const fight = (game.fight = { over: false, won: false, all, closest: () => nearest(game.player, other(game.player)) });
  let next = 0, sinceBlow = 0, asked = null;

  for (const p of all) {
    const hp = foes.includes(p) ? foeLife : life;
    p.edit = null;
    takeSword(p);
    p.duel = { hp, most: hp, state: "ready", t: Math.random(), since: 0, safe: 0, wait: 1 + Math.random() * 1.5, side: pick([-1, 1]), foe: foes.includes(p), took: 0, tookAt: -9, shocked: 0, quiet: 9, dash: 0 };
    Object.assign(p, { act: null, goal: null, think: null, watch: null, mix: { ready: 1 }, base: "ready", v: 0, driven: p !== game.player });
    face(p, nearest(p, foes.includes(p) ? mine : foes).at);
    p.heading = p.turnTo;
  }
  Object.assign(game.view, { reach: 3.3, side: 1.05 });
  game.bounds = [centre[0] - radius, centre[0] + radius, centre[1] - radius, centre[1] + radius];
  const tags = bars && all.map(p => {
    const tag = document.createElement("div");
    tag.className = "life" + (p.duel.foe ? " foe" : "");
    tag.innerHTML = "<b></b><i><s></s></i>";
    bars.append(tag);
    return [p, tag];
  });

  // who is about to hit this one
  const threat = p => all.filter(o => !o.duel.dead && o.duel.foe !== p.duel.foe && far(p, o) < 3.4 &&
    ((o.duel.blow && !o.duel.blow.done && o.duel.blow.at === p) || (o.duel.state === "wind" && o.duel.on === p))).sort((a, b) => far(p, a) - far(p, b))[0];

  function everybody(p, seconds) {
    const d = p.duel, st = p.steel;
    d.t += seconds;
    d.safe -= seconds;
    d.wait -= seconds;
    if (d.push) {
      p.at[0] += d.push[0] * seconds;
      p.at[1] += d.push[1] * seconds;
      d.push = d.push.map(v => v * Math.exp(-seconds * 11));
      if (Math.hypot(...d.push) < 0.05) d.push = null;
      keepOut(p, 0.28);
    }
    if (d.dead) return;
    d.shocked = Math.max(0, d.shocked - seconds);
    st.wantSlump = d.state === "stun" ? 1 : 0;
    st.wantOff = d.shocked > 0 ? st.wantOff : null;
    if (d.guard) {
      const from = threat(p), blow = from?.duel.blow, move = from ? BLOWS[blow?.name ?? from.duel.next].guard : "parry";
      if (d.shocked <= 0 && p.act?.move !== move) {
        p.play(move, { fade: from ? 0.1 : 0.16, hold: true });
        Object.assign(p.act, { root: true, guard: true });
      }
      // the guard goes to where the other blade is
      if (blow && !blow.done && blow.t > BLOWS[blow.name].hit - 0.15 && st.blade && from.steel.blade) {
        const gap = closest(from.steel.blade, st.blade);
        if (gap.far < 0.9) {
          const to = st.off.map((v, i) => v + gap.d[i]), k = Math.min(1, 0.36 / (Math.hypot(...to) || 1));
          st.wantOff = to.map(v => v * k);
        }
      }
    }
    if (d.blow) {
      const b = d.blow, blow = BLOWS[b.name];
      b.t += seconds;
      if (b.at && !b.at.duel.dead && b.t < blow.hit) {   // step in, so that the blow arrives
        face(p, b.at.at);
        const go = clamp((far(p, b.at) - ((b.at.duel.guard && blow.bind) || NEAR)) / Math.max(0.05, blow.hit - 0.05 - b.t), 0, blow.step / blow.hit);
        p.at[0] += Math.sin(p.turnTo) * go * seconds;
        p.at[1] -= Math.cos(p.turnTo) * go * seconds;
      }
      let late = false;
      if (!b.done && b.at?.duel.guard && b.t > blow.hit - 0.17 && b.t < blow.hit + 0.05 && far(p, b.at) < blow.reach + 0.3) {
        const m = meeting(p.steel, b.at.steel);
        if (m) {
          Object.assign(b, { t: blow.hit, met: m.m });
          if (p.act) p.act.t = Math.max(0, p.act.t - m.back * seconds);
        } else late = b.t >= blow.hit && b.t < blow.hit + 0.045;
      }
      if (!b.done && b.t >= blow.hit && !late) {
        b.done = true;
        for (const o of other(p)) lands(p, o, blow);
      }
      if (b.t >= blow.end && d.blow === b) Object.assign(d, { blow: null, state: "ready" });
    }
    if ((d.state === "hurt" && d.t > 0.38) || (d.state === "stun" && d.t > d.long)) d.state = "ready";
    p.at[2] = game.now.ground(p.at[0], p.at[1]);
  }

  function player(p, seconds) {
    const d = p.duel, view = game.view, keys = game.keys;
    if (game.press.Attack) asked = "blow";
    if (game.press.KeyE) asked = "heavy";
    if (game.press.Space) asked = "dash";
    d.quiet += seconds;
    d.dash -= seconds;
    sinceBlow += seconds;
    if (d.quiet > 4) d.hp = Math.min(d.most, d.hp + seconds * 0.55);
    if (asked === "dash" && d.state !== "stun" && d.dash <= 0) {
      asked = null;
      Object.assign(d, { blow: null, guard: false, state: "dash", t: 0, dash: 0.62, safe: 0.36 });
      p.play("dash", { fade: 0.05 });
      p.act.root = true;
      const x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + game.stick[0], y = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - game.stick[1];
      const f = [Math.sin(view.yaw), -Math.cos(view.yaw)], l = Math.hypot(x, y);
      const to = l > 0.2 ? [(f[0] * y + f[1] * x) / l, (f[1] * y - f[0] * x) / l] : [-Math.sin(p.heading), Math.cos(p.heading)];
      d.push = [to[0] * 11, to[1] * 11];
    }
    if (d.state === "dash" && d.t > 0.36) d.state = "ready";
    const can = d.state === "ready" || (d.state === "blow" && d.blow && d.blow.t > BLOWS[d.blow.name].hit + 0.1);
    if ((asked === "blow" || asked === "heavy") && can && !d.guard) {
      const heavy = asked === "heavy";
      asked = null;
      const aim = p.real > 0.6 ? p.turnTo : view.yaw;
      const at = nearest(p, other(p).filter(o => far(p, o) < 4.2 && Math.abs(wrap(Math.atan2(o.at[0] - p.at[0], -(o.at[1] - p.at[1])) - aim)) < 1.7));
      if (sinceBlow > 1.25) next = 0;
      const name = heavy ? "chop" : at && far(p, at) > 2.7 ? "thrust" : ["slash1", "slash2", "side1", "chop"][next % 4];
      next = heavy ? 0 : next + 1;
      sinceBlow = 0;
      if (at) face(p, at.at), (p.heading += wrap(p.turnTo - p.heading) * 0.8);
      strike(p, name, at);
      d.blow.heavy = heavy;
    }
    const guard = !!keys.Block && d.state === "ready" && d.dash <= 0.1;
    if (guard && !d.guard) d.since = game.t;
    if (!guard && d.guard && p.act?.guard) p.stop(0.18);
    d.guard = guard;
    const o = fight.closest(), runs = keys.ShiftLeft || keys.ShiftRight || game.sprint;
    p.faceTo = o && far(p, o) < (p.faceTo != null ? 5.2 : 4.4) && (!runs || guard) ? Math.atan2(o.at[0] - p.at[0], -(o.at[1] - p.at[1])) : null;
    game.hold = d.state !== "ready" || d.guard;
  }

  function rest(p, seconds) {
    const d = p.duel;
    if (d.dead) return;
    if (!d.on || d.on.duel.dead || (d.t > 6 && d.state === "ready")) (d.on = nearest(p, other(p))), (d.t = 0);
    const at = d.on;
    let x = 0, y = 0;
    if (at && d.state !== "stun") {
      face(p, at.at);
      p.heading += clamp(wrap(p.turnTo - p.heading) * (1 - Math.exp(-seconds * 8)), -6 * seconds, 6 * seconds);
    }
    if (at && d.state === "ready") {
      const l = Math.max(0.05, far(p, at)), f = [(at.at[0] - p.at[0]) / l, (at.at[1] - p.at[1]) / l];
      const busy = all.some(o => o !== p && o.duel.foe === d.foe && o.duel.on === at && ["blow", "wind"].includes(o.duel.state)); // one at a time
      const go = clamp((l - (d.wait < 0.4 && !busy ? 1.9 : 2.9)) * 1.6, -1.5, 2.7);
      x = f[0] * go;
      y = f[1] * go;
      if (l < 4.2) {   // circle
        x -= f[1] * d.side * 0.55;
        y += f[0] * d.side * 0.55;
        if (Math.random() < seconds * 0.25) d.side *= -1;
      }
      const blow = at.duel.blow;
      if (!blow) d.judged = false;
      else if (!blow.done && l < 2.8 && blow.t < 0.16 && !d.judged) {
        d.judged = true;
        if (Math.random() < (d.foe ? 0.42 : 0.75) + (game.t - d.tookAt < 1.2 ? 0.22 : 0)) Object.assign(d, { guard: true, since: game.t - 1, open: 0.7 });
      }
      if (d.wait <= 0 && l < 2.6 && !busy && !d.guard) {   // draw back first, so that it can be seen coming
        const big = Math.random() < 0.25;
        Object.assign(d, { state: "wind", t: 0, next: big ? "chop" : pick(["slash1", "slash2", "slash1", "slash2", "thrust", "side1", "side2"]) });
        d.need = !d.foe ? 0.12 : big ? 0.55 : 0.44;
        p.play(BLOWS[d.next].wind, { fade: 0.12, hold: true, speed: 0.46 / d.need });
        p.act.root = true;
      }
    }
    if (d.guard && (d.open -= seconds) <= 0) {
      d.guard = false;
      if (p.act?.guard) p.stop(0.18);
      d.wait = Math.min(d.wait, 0.25);
    }
    if (d.state === "wind" && d.t > d.need) {
      strike(p, d.next, at, { late: 0.1 });
      d.wait = 1.5 + Math.random() * 1.6;
    }
    const home = [centre[0] - p.at[0], centre[1] - p.at[1]], out = Math.hypot(...home);
    if (out > radius * 0.55) {
      const k = Math.min(1.1, (out - radius * 0.55) * 0.5) / out;
      x += home[0] * k;
      y += home[1] * k;
    }
    for (const o of all) {
      const l = far(p, o);
      if (o !== p && !o.duel.dead && l < 1.05 && l > 1e-3) (x += ((p.at[0] - o.at[0]) / l) * 1.6), (y += ((p.at[1] - o.at[1]) / l) * 1.6);
    }
    p.at[0] = clamp(p.at[0] + x * seconds, game.bounds[0], game.bounds[1]);
    p.at[1] = clamp(p.at[1] + y * seconds, game.bounds[2], game.bounds[3]);
    keepOut(p, 0.28);
    p.v = mix(p.v, Math.hypot(x, y), 1 - Math.exp(-seconds * 8));
    gait(p, seconds, p.v);
  }

  function apartFrom(seconds) {   // a sword's length between any two who fight each other
    for (const a of foes) for (const b of mine) {
      if (a.duel.dead || b.duel.dead) continue;
      const bind = (p, o) => o.duel.guard && p.duel.blow && !p.duel.blow.done && BLOWS[p.duel.blow.name].bind;
      const l = Math.max(0.05, far(a, b)), k = Math.min((bind(a, b) || bind(b, a) || 1.52) - l, seconds * 2.6) * 0.5;
      if (k <= 0) continue;
      const x = (b.at[0] - a.at[0]) / l, y = (b.at[1] - a.at[1]) / l;
      (a.at[0] -= x * k), (a.at[1] -= y * k), (b.at[0] += x * k), (b.at[1] += y * k);
    }
  }

  function show() {
    for (const [p, tag] of tags ?? []) {
      const d = p.duel, head = p.joint("head"), spot = game.camera && !d.dead && onScreen([head[0], head[1], head[2] + 0.4]);
      tag.classList.toggle("on", !!spot);
      if (!spot) continue;
      tag.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)`;
      tag.querySelector("s").style.width = Math.max(0, (d.hp / d.most) * 100) + "%";
      tag.firstChild.textContent = d.foe && d.state === "wind" && d.on === game.player ? "!" : d.foe && d.state === "stun" ? "⚔" : "";
    }
  }

  const each = game.each;
  const done = won => {
    Object.assign(fight, { over: true, won });
    game.each = each;
    game.hold = false;
    game.bounds = before.bounds;
    Object.assign(game.view, { reach: before.reach, side: before.side });
    for (const [, tag] of tags ?? []) tag.remove();
    for (const p of all) {
      p.faceTo = null;
      if (p.duel.dead) continue;
      Object.assign(p, { driven: false, edit: null, steel: null, base: "stand", duel: null });
      p.stop(0.3);
    }
    game.fight = null;
  };
  game.each = seconds => {
    each?.(seconds);
    show();
    if (!game.playing) return;
    for (const p of all) everybody(p, seconds);
    apartFrom(seconds);
    if (game.player && !game.player.duel.dead) player(game.player, seconds);
    for (const p of all) if (p !== game.player) rest(p, seconds);
    if (!foes.some(p => !p.duel.dead)) done(true);
    else if (game.player ? game.player.duel.dead : !mine.some(p => !p.duel.dead)) done(false);
  };
  return fight;
}
