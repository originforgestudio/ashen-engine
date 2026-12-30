// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Plays the courtyard in Chrome without anybody at the keys, checks what happens, and leaves pictures in tests/out.
//   CHROME=/usr/bin/google-chrome npm test          python3 build.py has to have run once
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = fileURLToPath(new URL("..", import.meta.url)), out = join(root, "tests/out"), only = process.argv[2];
mkdirSync(out, { recursive: true });
const kinds = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
const server = createServer((ask, answer) => {
  const file = normalize(join(root, decodeURIComponent(ask.url.split("?")[0]).replace(/\/$/, "/index.html")));
  try {
    if (!file.startsWith(root)) throw 0;
    const data = readFileSync(file);
    answer.writeHead(200, { "content-type": kinds[extname(file)] ?? "application/octet-stream" }).end(data);
  } catch {
    answer.writeHead(404).end();
  }
});
await new Promise(done => server.listen(0, done));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", protocolTimeout: 300000,
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const faults = [];
let failed = 0;

async function open() {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(seed => {          // the same chances on every run
    let a = seed;
    Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, Number(process.env.SEED ?? 1));
  await page.setViewport({ width: 800, height: 450 });
  page.on("pageerror", e => faults.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) faults.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForFunction("window.play", { timeout: 240000 });
  assert.equal(await page.evaluate("window.play.failed"), undefined);
  await page.evaluate(() => { play.game.byHand = true; play.go = (seconds, each) => { for (let i = 0; i < seconds * 30; i++) { each?.(i / 30); play.step(1 / 30); } }; });
  return page;
}
async function picture(page, name) {
  const data = await page.evaluate(() => { for (let i = 0; i < 3; i++) { play.step(0.0005); play.draw(); } return document.getElementById("view").toDataURL("image/jpeg", 0.9); });
  writeFileSync(join(out, name + ".jpg"), Buffer.from(data.split(",")[1], "base64"));
}
async function test(name, work) {
  if (only && !name.includes(only)) return;
  const page = await open();
  faults.length = 0;
  try {
    await work(page);
    assert.deepEqual(faults, []);
    console.log("ok   ", name);
  } catch (e) {
    failed++;
    console.log("FAIL ", name, "\n", e.message);
  }
  await page.close();
}

await test("walk: goes where the keys say, stops at walls, and a friend comes along", async page => {
  await page.evaluate(() => { play.begin("day"); play.go(2.5); });
  await picture(page, "walk-1");
  const a = await page.evaluate(() => {
    const { game } = play;
    play.go(3);
    const from = [...game.player.at];
    game.keys.KeyW = true;
    play.go(3);
    const walked = Math.hypot(game.player.at[0] - from[0], game.player.at[1] - from[1]), mix = { ...game.player.mix };
    return { walked, mix, friend: Math.hypot(game.people[1].at[0] - game.player.at[0], game.people[1].at[1] - game.player.at[1]) };
  });
  await picture(page, "walk-2");
  assert.ok(a.walked > 5 && a.walked < 7, `walked ${a.walked}`);
  assert.ok(a.mix.walk > 0.8, JSON.stringify(a.mix));
  assert.ok(a.friend < 3, `friend is ${a.friend} m away`);
  const b = await page.evaluate(() => { const { game } = play; game.keys.ShiftLeft = true; play.go(1.2); const run = game.player.mix.run; play.go(7); return { run, at: [...game.player.at] }; });
  assert.ok(b.run > 0.8, `run ${b.run}`);
  assert.ok(b.at[1] > -13.7, `through the wall: ${b.at}`);
  await picture(page, "walk-3");
});

await test("feet: do not slide while walking", async page => {
  const slide = await page.evaluate(() => {
    const { game } = play;
    play.begin("day");
    play.go(6);
    game.keys.KeyW = true;
    play.go(1.5);
    let far = 0, n = 0, last = null;
    for (let i = 0; i < 60; i++) {
      play.step(1 / 60);
      const l = game.player.joint("footL"), r = game.player.joint("footR"), low = l[2] < r[2] ? ["L", l] : ["R", r];
      if (last && last[0] === low[0]) (far += Math.hypot(low[1][0] - last[1][0], low[1][1] - last[1][1])), n++;
      last = low;
    }
    return far / n * 60;
  });
  assert.ok(slide < 0.7, `the standing foot moves ${slide.toFixed(2)} m/s`);
});

await test("duel: guards, strikes, falls, and somebody wins", async page => {
  await page.evaluate(() => { play.begin("night"); play.go(1.2); });
  await picture(page, "duel-1");
  const seen = await page.evaluate(() => {
    const { game } = play, f = game.fight, seen = { blows: 0, guards: 0, stuns: 0, steel: 0, nearest: 9, t: 0 };
    let was = {};
    for (let i = 0; i < 30 * 90 && !f.over; i++) {
      const me = game.player, foe = f.closest();
      if (foe) {
        game.view.yaw = Math.atan2(foe.at[0] - me.at[0], -(foe.at[1] - me.at[1]));
        const d = Math.hypot(foe.at[0] - me.at[0], foe.at[1] - me.at[1]);
        seen.nearest = Math.min(seen.nearest, d);
        game.keys.KeyW = d > 2.2;
        const danger = f.all.some(p => p.duel.foe && p.duel.on === me && ["wind", "blow"].includes(p.duel.state));
        game.keys.Block = danger;
        if (!danger && d < 2.6 && i % 12 === 0) game.press[i % 48 ? "Attack" : "KeyE"] = true;
      }
      play.step(1 / 30);
      f.all.forEach((p, n) => {
        const s = p.duel?.state;
        if (s === "blow" && was[n] !== "blow") seen.blows++;
        if (s === "stun" && was[n] !== "stun") seen.stuns++;
        if (p.duel?.shocked === 0.22) seen.guards++;
        if (p.steel?.blade && ![...p.steel.blade[1]].every(Number.isFinite)) seen.steel++;
        was[n] = s;
      });
      seen.t = i / 30;
    }
    return { ...seen, over: f.over, won: f.won };
  });
  console.log("      ", JSON.stringify(seen));
  await picture(page, "duel-3");
  assert.ok(seen.over && seen.blows > 3 && seen.guards > 0 && seen.stuns > 0 && seen.steel === 0, JSON.stringify(seen));
  assert.ok(seen.nearest > 0.8, `came as near as ${seen.nearest}`);
});

await test("strike: the blade reaches the other one when the blow lands", async page => {
  const far = await page.evaluate(() => {
    const { game } = play;
    play.begin("night");
    play.go(0.5);
    const me = game.player, foe = game.people[2];
    for (const p of game.people) if (p !== me) p.duel.wait = 99;
    foe.at = [me.at[0], me.at[1] - 1.9, 0];
    me.heading = me.turnTo = game.view.yaw = 0;
    game.press.Attack = true;
    let near = 9;
    for (let i = 0; i < 160; i++) {
      foe.duel.judged = true;                          // no guard this time
      play.step(1 / 240);
      const c = foe.joint("chest");
      for (const k of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) near = Math.min(near, Math.hypot(...me.steel.blade[0].map((v, j) => v + (me.steel.blade[1][j] - v) * k - c[j])));
    }
    return { near, hp: foe.duel.hp, most: foe.duel.most };
  });
  assert.ok(far.near < 0.3 && far.hp < far.most, JSON.stringify(far));
});

await test("spring back: a blow sent backwards past its start leaves the body whole", async page => {
  const whole = await page.evaluate(() => {
    const { game } = play;
    play.begin("night");
    play.go(0.5);
    const me = game.player;
    for (const p of game.people) p.duel.wait = 99;
    me.play("slash1", { start: 0.03 });
    me.act.speed = -1.25;
    for (let i = 0; i < 12; i++) {
      play.step(1 / 60);
      if (![...me.joint("handR"), ...me.steel.blade[1]].every(Number.isFinite)) return false;
    }
    return true;
  });
  assert.ok(whole);
});

await browser.close();
server.close();
if (failed) process.exit(1);
