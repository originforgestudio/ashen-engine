// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
import assert from "node:assert/strict";
import test from "node:test";
import { Sway } from "../sway.js";

const walk = (s, fps, seconds, pace, from = 0) => {
  let o;
  for (let i = 0; i <= Math.round(seconds * fps); i++) o = s.step(1 / fps, [0, 1, from + pace * i / fps]);
  return o;
};

test("trails behind a walker by its reach", () => {
  const o = walk(new Sway(), 60, 4, 1.4);
  assert.ok(Math.abs(o[2] + 1.4 * .115) < .003, String(o));
});
test("swings past and settles after a stop", () => {
  const s = new Sway();
  walk(s, 60, 3, 1.4);
  let most = -1, o;
  for (let i = 0; i < 240; i++) most = Math.max(most, (o = s.step(1 / 60, [0, 1, 4.2]))[2]);
  assert.ok(most > .01 && Math.abs(o[2]) < .002, `${most} ${o}`);
});
test("is much the same at 30 and 144 frames a second", () => {
  const [a, b] = [30, 144].map(f => walk(new Sway(), f, .5, 1.4)[2]);
  assert.ok(Math.abs(a - b) < .02, `${a} ${b}`);
});
test("never goes further than a fast run allows", () => {
  const s = new Sway();
  let most = 0;
  for (let i = 0; i < 600; i++) most = Math.max(most, Math.abs(s.step(1 / 60, [0, 1, i / 60 * 8])[2]));
  assert.ok(most < 3.2 * .115 * 1.7, String(most));
});
test("a jump to another place, or a broken number, starts it afresh", () => {
  const s = new Sway();
  walk(s, 60, 1, 1.4);
  assert.deepEqual(s.step(1 / 60, [50, 1, 0]), [0, 0, 0]);
  s.step(1 / 60, [NaN, 1, 0]);
  s.step(1 / 60, [50, 1, 0]);
  assert.ok(s.step(1 / 60, [50, 1, 0]).every(Number.isFinite));
});
test("a paused clock changes nothing", () => assert.deepEqual(new Sway().step(0, [1, 2, 3]), [0, 0, 0]));
