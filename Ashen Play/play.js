// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Playing: tasks that take time, walking and running, walls, the camera behind the shoulder, keyboard, mouse and gamepad.
import { game } from "./game.js";
import { Body, BONE } from "./body.js";
import { holds } from "./hands.js";
import { apart, clamp, ease, mix, ramp, wrap } from "./math.js";

// ---- tasks: functions that wait. Write them with function* and yield* wait(2)

export function start(make, ...rest) {
  const run = typeof make === "function" ? make(...rest) : make, task = { run, over: false };
  run.next(0);
  game.tasks.push(task);
  return task;
}
export const stop = task => { if (task) task.over = true; };
export function* wait(seconds) { for (let t = 0; t < seconds; ) t += yield; }
export function* until(test, most = 1e9) { for (let t = 0; !test() && t < most; ) t += yield; }

// ---- people

export function add(model, { at = [0, 0], heading = 0, base = "stand", items = [], dye = null, size = 1, role = "" } = {}) {
  const p = new Body(model, { at: [at[0], at[1], game.now.ground(at[0], at[1])], heading, move: base, start: Math.random() * 20 });
  Object.assign(p, { items: [], base, role, dye, size, turnTo: heading, v: 0, real: 0, goal: null });
  for (const [bone, mesh] of items) p.items.push({ bone: BONE[bone], mesh });
  game.people.push(p);
  game.engine.people.push(p);
  return p;
}
export function remove(p) {
  for (const list of [game.people, game.engine.people]) if (list.includes(p)) list.splice(list.indexOf(p), 1);
  if (game.player === p) game.player = null;
}
export const face = (p, to) => { p.turnTo = Math.atan2(to[0] - p.at[0], -(to[1] - p.at[1])); };

export function* walkTo(p, places, { speed = 1.35, near = 0.12 } = {}) {
  for (const [i, to] of places.entries()) {
    const last = i === places.length - 1;
    for (let t = 0; apart(p.at, to) > (last ? near : 0.45) && t < 40; ) {
      Object.assign(p, { goal: to, goalSpeed: speed, goalLast: last });
      t += yield;
    }
  }
  p.goal = null;
}

/** Goes along with the player: beside them on a straight way, behind them in a turn, and out of their path. */
export function follow(p, { side = 1, gap = 1.15 } = {}) {
  let calm = 0, trail = [], moving = false;
  p.think = seconds => {
    const l = game.player;
    if (!l || l === p) return;
    const walks = l.real > 0.25, turning = Math.abs(wrap(l.turnTo - l.heading)) > 0.4;
    calm = clamp(calm + (walks && !turning ? seconds / 1.5 : -seconds * 2), 0, 1);
    const f = [Math.sin(l.heading), -Math.cos(l.heading)], s = [Math.cos(l.heading), Math.sin(l.heading)];
    const spot = (across, back) => [l.at[0] - f[0] * back + s[0] * across, l.at[1] - f[1] * back + s[1] * across];
    let to = spot(side * mix(1.55, gap, calm), mix(1.55, 0.42, calm));
    if (blocked(to[0], to[1], 0.3, true)) to = spot(-side * 1.5, 0.4);
    if (blocked(to[0], to[1], 0.3, true)) to = spot(0, 1.4);
    if (!trail.length || apart(trail.at(-1), l.at) > 0.8) trail.push([l.at[0], l.at[1]]);
    const far = apart(p.at, to);
    if (far > 3.4) while (trail.length > 1 && apart(trail[0], p.at) < 1.1) trail.shift();
    else trail = trail.slice(-1);
    moving = (walks || apart(p.at, l.at) > 2.3 || apart(p.at, l.at) < 0.8) && far > (moving ? 0.3 : 0.75);
    p.goal = moving ? (far > 3.4 ? trail[0] : to) : null;
    p.goalLast = far < 3.4;
    p.goalSpeed = clamp(l.real * 0.97 + (far - 0.55) * 1.05, 0.5, 4.7);
  };
  p.watch = () => (game.player && apart(p.at, game.player.at) < 4 ? game.player : null);
}

/** Blends standing, walking and running so that the feet keep up with the ground. */
export function gait(p, seconds, speed) {
  const moves = p.model.moves, size = p.size, walk = moves.walk?.speed || 1.3, run = moves.run?.speed || 3;
  const armed = !!(p.steel && p.duel && !p.duel.dead);
  const go = armed ? 0 : ramp(0.05, 0.5, speed), fast = moves.run ? (armed ? ramp(2.15, 2.9, speed) : ramp(2.1, 2.9, speed / size)) : 0;
  const want = armed ? { [p.base]: 1 - fast, run: fast } : { [p.base]: 1 - go, walk: go * (1 - fast), run: go * fast };
  const k = 1 - Math.exp(-seconds * 11);
  let sum = 0;
  for (const m of new Set([...Object.keys(p.mix), ...Object.keys(want)])) {
    const w = mix(p.mix[m] ?? 0, want[m] ?? 0, k);
    if (w < 0.004 && !want[m]) delete p.mix[m];
    else sum += p.mix[m] = w;
  }
  for (const m in p.mix) p.mix[m] /= sum;
  p.pace = clamp(speed / (mix(armed ? run : walk, run, fast) * size), armed ? 0.6 : 0.45, 1.9);
}

function others(p, room, push) {
  for (const o of game.people) {
    if (o === p || o.ghost || Math.abs(o.at[2] - p.at[2]) > 1) continue;
    const x = p.at[0] - o.at[0], y = p.at[1] - o.at[1], d = Math.hypot(x, y);
    if (d < room && d > 1e-4) push(x / d, y / d, room - d);
  }
}

function movePerson(p, seconds) {
  p.think?.(seconds);
  if (p !== game.player && !p.driven) {
    let speed = 0;
    if (p.goal) {
      const far = apart(p.goal, p.at);
      face(p, p.goal);
      speed = p.goalSpeed * (p.goalLast ? clamp(far / 0.7 + 0.25, 0.35, 1) : 1) * (Math.abs(wrap(p.turnTo - p.heading)) > 1.2 ? 0.35 : 1);
    }
    p.v = mix(p.v, speed, 1 - Math.exp(-seconds * 6));
    if (p.v > 0.03) {
      p.at[0] += Math.sin(p.heading) * p.v * seconds;
      p.at[1] -= Math.cos(p.heading) * p.v * seconds;
      keepOut(p, 0.28);
      others(p, 0.56, (x, y, deep) => {   // step round somebody, not through them
        const way = -Math.sin(p.heading) * y - Math.cos(p.heading) * x >= 0 ? 1 : -1, k = deep * Math.min(1, seconds * 14);
        p.at[0] += (x - y * way * 0.7) * k;
        p.at[1] += (y + x * way * 0.7) * k;
      });
    }
    p.at[2] = game.now.ground(p.at[0], p.at[1]);
    p.heading += clamp(wrap(p.turnTo - p.heading) * (1 - Math.exp(-seconds * 7)), -5 * seconds, 5 * seconds);
    gait(p, seconds, p.v);
  }
  holds(game.engine, p); // hands close round what is in them
  const watched = typeof p.watch === "function" ? p.watch() : p.watch;
  if (watched) p.lookAt(Array.isArray(watched) ? watched : watched.joint("head"), seconds, 4);
  else p.heed *= Math.exp(-seconds * 3);
  p.update(seconds);
}

function movePlayer(p, seconds) {
  const k = game.keys, view = game.view, was = [...p.at];
  let x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + game.stick[0];
  let y = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - game.stick[1];
  let push = Math.hypot(x, y);
  if (push > 1) (x /= push), (y /= push), (push = 1);
  if (game.hold) push = 0;
  const speed = push * (k.ShiftLeft || k.ShiftRight || game.sprint ? 4.2 : p.faceTo != null ? 1.7 : 2.2);
  p.v = mix(p.v, speed, 1 - Math.exp(-seconds * (speed > p.v ? 7 : 10)));
  if (push > 0.05) {
    const f = [Math.sin(view.yaw), -Math.cos(view.yaw)];
    p.turnTo = Math.atan2(f[0] * y + f[1] * x, -(f[1] * y - f[0] * x));
  }
  p.heading += wrap((p.faceTo ?? p.turnTo) - p.heading) * (1 - Math.exp(-seconds * (p.faceTo != null ? 9 : 12)));
  const way = p.faceTo != null ? p.turnTo : p.heading;
  p.at[0] += Math.sin(way) * p.v * seconds;
  p.at[1] -= Math.cos(way) * p.v * seconds;
  keepOut(p, 0.3);
  // held up by a corner: find the way round it
  if (push > 0.05 && p.v > 0.6 && (p.at[0] - was[0]) * Math.sin(p.turnTo) - (p.at[1] - was[1]) * Math.cos(p.turnTo) < 0.45 * p.v * seconds) {
    const free = (a, d) => !blocked(was[0] + Math.sin(a) * d, was[1] - Math.cos(a) * d, 0.31, true), side = p.round ?? 1;
    const a = [0.35, 0.6, 0.85, 1.1, 1.35].flatMap(t => [side * t, -side * t]).find(t => free(p.turnTo + t, 0.3) && free(p.turnTo + t, 0.65));
    if (a !== undefined) {
      p.round = Math.sign(a);
      p.at[0] = was[0] + Math.sin(p.turnTo + a) * p.v * seconds * 0.85;
      p.at[1] = was[1] - Math.cos(p.turnTo + a) * p.v * seconds * 0.85;
      keepOut(p, 0.3);
    }
  }
  others(p, 0.58, (x, y, deep) => { p.at[0] += x * deep; p.at[1] += y * deep; });
  if (game.bounds) for (const i of [0, 1]) p.at[i] = clamp(p.at[i], game.bounds[i * 2], game.bounds[i * 2 + 1]);
  p.at[2] = game.now.ground(p.at[0], p.at[1]);
  p.real = mix(p.real, seconds > 0 ? apart(p.at, was) / seconds : 0, 1 - Math.exp(-seconds * 10));
  gait(p, seconds, p.real);
}

// ---- walls. A solid is [x, y, radius] or [x, y, half width, half depth, turn, low]; nothing low blocks a view

const CELL = 4, cell = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
export function sortSolids(place) {
  place.grid = new Map();
  for (const s of place.solids) {
    const r = (s[3] ? Math.hypot(s[2], s[3]) : s[2]) + 1;
    for (let x = Math.floor((s[0] - r) / CELL); x <= Math.floor((s[0] + r) / CELL); x++)
      for (let y = Math.floor((s[1] - r) / CELL); y <= Math.floor((s[1] + r) / CELL); y++) {
        const k = x * 4096 + y;
        if (!place.grid.has(k)) place.grid.set(k, []);
        place.grid.get(k).push(s);
      }
  }
}
const nearby = (x, y) => game.now.grid?.get(cell(x, y)) ?? [];

export function keepOut(p, room) {
  for (let again = 0; again < 2; again++)
    for (const s of nearby(p.at[0], p.at[1])) {
      const x = p.at[0] - s[0], y = p.at[1] - s[1];
      if (s[3]) {
        const c = Math.cos(s[4]), n = Math.sin(s[4]), a = c * x + n * y, b = c * y - n * x;
        const da = s[2] + room - Math.abs(a), db = s[3] + room - Math.abs(b);
        if (da <= 0 || db <= 0) continue;
        const ma = da < db ? Math.sign(a) * da : 0, mb = da < db ? 0 : Math.sign(b) * db;
        p.at[0] += c * ma - n * mb;
        p.at[1] += n * ma + c * mb;
      } else {
        const d = Math.hypot(x, y), deep = s[2] + room - d;
        if (deep > 0 && d > 1e-5) (p.at[0] += (x / d) * deep), (p.at[1] += (y / d) * deep);
      }
    }
}
export function blocked(x, y, room = 0.1, low = false) {
  return nearby(x, y).some(s => {
    if (!low && s[5]) return false;
    const dx = x - s[0], dy = y - s[1];
    if (!s[3]) return Math.hypot(dx, dy) < s[2] + room;
    const c = Math.cos(s[4]), n = Math.sin(s[4]);
    return Math.abs(c * dx + n * dy) < s[2] + room && Math.abs(c * dy - n * dx) < s[3] + room;
  });
}

// ---- the camera

const drift = (t, k) => Math.sin(t * 0.71 * k + k) * 0.5 + Math.sin(t * 1.27 * k + k * 2.1) * 0.32 + Math.sin(t * 2.3 * k + k * 0.7) * 0.18;

function camera(seconds) {
  const v = game.view, rad = Math.PI / 180, p = game.player;
  if (game.shot) {   // a film camera, held by hand
    const s = game.shot;
    s.t = (s.t ?? 0) + seconds;
    const c = s.at(clamp(s.t / s.length, 0, 1)), hand = 0.006 * (c.hand ?? 1) * Math.hypot(...c.at.map((a, i) => a - c.eye[i]));
    const at = c.at.map((a, i) => a + drift(game.t, [1, 1.3, 1.7][i]) * hand);
    return { near: 0.06, far: 420, shade: 14, focus: c.at, fov: 30, ...c, at };
  }
  if (!p) return { eye: v.eye, at: v.at, fov: 45, far: 400, shade: 18, focus: v.at };
  v.yaw = wrap(v.yaw - game.look[0] * 0.12 * rad);
  v.pitch = clamp(v.pitch + game.look[1] * 0.12, -15, 55);
  game.look = [0, 0];
  const f = [Math.sin(v.yaw), -Math.cos(v.yaw)], s = [f[1], -f[0]], up = Math.sin(v.pitch * rad), flat = Math.cos(v.pitch * rad);
  const to = [p.at[0], p.at[1], p.at[2] + 1.3 * p.size], k = 1 - Math.exp(-seconds * 12);
  v.pivot = v.pivot && apart(v.pivot, to) < 6 ? v.pivot.map((q, i) => mix(q, to[i], k)) : to;
  const fast = ramp(2.8, 4, p.real), want = v.reach * (1 + 0.12 * fast);
  const spot = d => [v.pivot[0] - f[0] * flat * d + s[0] * v.side * Math.min(1, d), v.pivot[1] - f[1] * flat * d + s[1] * v.side * Math.min(1, d), v.pivot[2] + up * d];
  let far = want;
  for (let d = 0.3; d <= want; d += 0.12) {
    const [x, y] = spot(d);
    if (blocked(x, y, 0.16)) { far = Math.max(0.55, d - 0.22); break; }
  }
  v.out = mix(v.out, far, 1 - Math.exp(-seconds * (far < v.out ? 22 : 3.2)));
  const eye = spot(v.out);
  eye[2] = Math.max(eye[2] + 0.16, game.now.ground(eye[0], eye[1]) + 0.28);
  const at = [v.pivot[0] + f[0] * 3 + s[0] * v.side, v.pivot[1] + f[1] * 3 + s[1] * v.side, v.pivot[2] + 0.1 - up * 1.65];
  at[0] += drift(game.t, 1.1) * (0.006 + 0.02 * fast);
  at[2] += drift(game.t, 1.6) * (0.006 + 0.02 * fast) + (Math.random() - 0.5) * game.shake;
  return { eye, at, fov: v.fov + 5 * fast, near: 0.08, far: 420, shade: 19, focus: [p.at[0] + f[0] * 5, p.at[1] + f[1] * 5, p.at[2]] };
}

/** Where a place in the world is on the screen, or null when it is out of sight. */
export function onScreen(spot) {
  const c = game.camera, d = spot.map((v, i) => v - c.eye[i]), a = c.at.map((v, i) => v - c.eye[i]), l = Math.hypot(...a), n = a.map(v => v / l);
  const h = Math.hypot(n[0], n[1]) || 1, r = [n[1] / h, -n[0] / h, 0], u = [r[1] * n[2], -r[0] * n[2], r[0] * n[1] - r[1] * n[0]];
  const by = q => d[0] * q[0] + d[1] * q[1] + d[2] * q[2], deep = by(n), k = Math.tan((c.fov * Math.PI) / 360) * deep;
  const x = by(r) / k / (innerWidth / innerHeight), y = by(u) / k;
  return deep < 0.3 || Math.abs(x) > 1.05 || Math.abs(y) > 1.05 ? null : [((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight];
}

/** A film shot: the camera glides from one place to another while the player waits. */
export function* shot(length, from, to) {
  const line = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  game.shot = { length, at: t => ({ eye: line(from.eye, to.eye, ease(t)), at: line(from.at, to.at, ease(t)), fov: mix(from.fov ?? 30, to.fov ?? from.fov ?? 30, ease(t)) }) };
  yield* wait(length);
  game.shot = null;
}

// ---- keyboard, mouse, gamepad

export function listen(canvas) {
  const lock = () => { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} };
  const mine = ["Space", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  addEventListener("keydown", e => {
    if (mine.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    game.keys[e.code] = game.press[e.code] = true;
    if (e.code === "KeyQ") game.keys.Block = true;
  });
  addEventListener("keyup", e => {
    game.keys[e.code] = false;
    if (e.code === "KeyQ") game.keys.Block = false;
  });
  addEventListener("blur", () => { game.keys = {}; });
  canvas.addEventListener("mousedown", e => {
    if (!game.playing) return;
    if (document.pointerLockElement !== canvas) lock();
    if (e.button === 0) game.press.Attack = true;
    if (e.button === 2) game.keys.Block = true;
  });
  addEventListener("mouseup", e => { if (e.button === 2) game.keys.Block = false; });
  addEventListener("contextmenu", e => e.preventDefault());
  addEventListener("mousemove", e => {
    if (document.pointerLockElement !== canvas && !game.playing) return;
    game.look[0] += clamp(e.movementX, -160, 160);
    game.look[1] += clamp(e.movementY, -160, 160);
  });
}

const down = {};
function gamepad(seconds) {
  const pad = navigator.getGamepads?.().find?.(p => p?.connected);
  game.stick = [0, 0];
  if (!pad) return;
  const axis = n => (Math.abs(pad.axes[n] ?? 0) < 0.16 ? 0 : pad.axes[n]), held = n => !!pad.buttons[n]?.pressed;
  game.stick = [axis(0), axis(1)];
  game.look[0] += axis(2) * 1250 * seconds;
  game.look[1] += axis(3) * 790 * seconds;
  game.sprint = held(10) || held(6);
  for (const [n, name] of [[0, "Space"], [2, "KeyE"], [7, "Attack"], [5, "Attack"]]) {
    if (held(n) && !down[n]) game.press[name] = true;
    down[n] = held(n);
  }
  if (held(4) !== !!down.guard) game.keys.Block = down.guard = held(4);
}

// ---- one step of the game, and the loop that makes them

export function step(seconds) {
  seconds = Math.min(seconds, 0.06);
  gamepad(seconds);
  seconds *= game.rate;
  game.t += seconds;
  for (const task of [...game.tasks]) {
    if (task.over) continue;
    try {
      task.over = !!task.run.next(seconds).done;
    } catch (e) {
      task.over = true;
      console.error("a task stopped:", e);
    }
  }
  game.tasks = game.tasks.filter(t => !t.over);
  game.each?.(seconds);
  if (game.player && !game.shot && game.playing) movePlayer(game.player, seconds);
  for (const p of game.people) movePerson(p, seconds);
  game.shake *= Math.exp(-seconds * 6);
  game.camera = camera(seconds);
  game.sound.ear(game.camera.eye, game.camera.at);
  game.press = {};
}

export function draw() {
  for (const p of game.people) p.shown = !p.hidden && (!!game.shot || apart(p.at, game.camera.eye) > (p === game.player ? 0.42 : 0.85));
  game.engine.render(game.t, game.camera, game.camera.focus);
}

/** Runs the game, and draws fewer dots when the computer can't keep up. */
export function loop() {
  const canvas = game.engine.canvas;
  let scale = 0.8, slow = 16, last = 0, count = 0;
  const fit = () => {
    const dots = Math.min(devicePixelRatio || 1, 2), k = dots * scale * Math.min(1, Math.sqrt(24e5 / (innerWidth * innerHeight * dots * dots)));
    canvas.width = Math.round(innerWidth * k);
    canvas.height = Math.round(innerHeight * k);
    game.engine.size(canvas.width, canvas.height);
  };
  const frame = now => {
    requestAnimationFrame(frame);
    const seconds = last ? (now - last) / 1000 : 0.016;
    last = now;
    if (game.byHand) return;   // a test makes the steps itself
    slow = mix(slow, Math.min(seconds * 1000, 100), 0.06);
    if (++count > 90) {
      const better = slow > 23 ? Math.max(0.45, scale - 0.1) : slow < 17.6 ? Math.min(1, scale + 0.05) : scale;
      if (better !== scale) (scale = better), fit();
      count = 0;
    }
    step(seconds);
    draw();
  };
  addEventListener("resize", fit);
  fit();
  requestAnimationFrame(frame);
}
