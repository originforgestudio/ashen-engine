// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// How somebody stands with a sword: both hands on it, feet that stay where they are put, blows that shake the body, and where two blades meet.
// Long names were given back to the parts of this file; short ones inside them are left from the game it was cut out of.

import { BONE } from "./body.js";
import { ARM, grip, reach } from "./hands.js";
import { carry, clamp, cross, dot, frame, len, mix, plus, ramp, rotate, sub, unit, wrap } from "./math.js";
import { game } from "./game.js";
import { VIEW } from "./shaders.js";

export const LEG = {
  L: [BONE.thighL, BONE.shinL, BONE.footL],
  R: [BONE.thighR, BONE.shinR, BONE.footR],
};

export const ABOVE_WAIST = [BONE.chest, BONE.neck, BONE.head, BONE.jaw, ...ARM.L, ...ARM.R, BONE.cloakA];

export const WAIST = [BONE.spine];

export const CLOAK = [BONE.cloakB];

export const SKULL = [BONE.head, BONE.jaw];

export const HANDS_APART = 0.135;

export function lean(e, t, o) {
  let a = len(o);
  if (a < 1e-4) return;
  let [n, s, r] = [o[0] / a, o[1] / a, o[2] / a],
    l = Math.cos(a),
    h = Math.sin(a),
    c = 1 - l,
    u = [
      c * n * n + l,
      c * n * s - h * r,
      c * n * r + h * s,
      c * n * s + h * r,
      c * s * s + l,
      c * s * r - h * n,
      c * n * r - h * s,
      c * s * r + h * n,
      c * r * r + l,
    ];
  for (let d of t) {
    let v = d * 9,
      m = e.slice(v, v + 9);
    for (let f = 0; f < 3; f++)
      for (let p = 0; p < 3; p++) e[v + f * 3 + p] = u[f * 3] * m[p] + u[f * 3 + 1] * m[3 + p] + u[f * 3 + 2] * m[6 + p];
  }
}

export const edge = e => (e.edge ??= [0, 1, 2].map(t => e.thumb[t] * Math.cos(0.336) + e.e1[t] * Math.sin(0.336)));

export const gripFrame = (e, t, o) => carry(frame(t, o), frame(edge(e), e.e1));

export const about = (e, t) => {
  let o = Math.cos(t),
    a = Math.sin(t);
  return [o * e[0] - a * e[1], a * e[0] + o * e[1], e[2]];
};

export function joints(e) {
  let t = e.model.J,
    o = e.R,
    a = [e.h[0], e.h[1], e.h[2]],
    n = plus(a, rotate(o, BONE.hips, sub(t[BONE.spine], t[BONE.hips]))),
    s = plus(n, rotate(o, BONE.spine, sub(t[BONE.chest], t[BONE.spine]))),
    r = {
      H: a,
      ch: s,
    };
  for (let l of "LR") {
    let [h, c, u] = ARM[l],
      d = plus(s, rotate(o, BONE.chest, sub(t[h], t[BONE.chest]))),
      v = plus(d, rotate(o, h, sub(t[c], t[h]))),
      m = plus(v, rotate(o, c, sub(t[u], t[c])));
    r[l] = {
      U: d,
      E: v,
      W: m,
    };
    let [f, p, w] = LEG[l],
      y = plus(a, rotate(o, BONE.hips, sub(t[f], t[BONE.hips]))),
      M = plus(y, rotate(o, f, sub(t[p], t[f]))),
      k = plus(M, rotate(o, p, sub(t[w], t[p])));
    r["leg" + l] = {
      T: y,
      K: M,
      A: k,
    };
  }
  return r;
}

export function setArm(e, t, o, a, n, s) {
  let r = reach(e.model.J, t, o, a, s),
    [l, h, c, u] = ARM[t];
  (e.R.set(r[0], l * 9), e.R.set(r[1], h * 9), e.R.set(n, c * 9), e.R.set(r[1], u * 9));
}

export function setLeg(e, t, o, a, n, s) {
  let r = e.model.J,
    l = e.R,
    [h, c, u] = LEG[t],
    d = sub(r[c], r[h]),
    v = sub(r[u], r[c]),
    m = len(d),
    f = len(v),
    p = sub(s, o),
    w = unit(p),
    y = clamp(len(p), Math.abs(m - f) * 1.05, (m + f) * 0.998),
    M = (m * m - f * f + y * y) / (2 * y),
    k = Math.sqrt(Math.max(m * m - M * M, 0)),
    E = [(o[0] + n[0]) / 2, (o[1] + n[1]) / 2, (o[2] + n[2]) / 2],
    g = plus(sub(a, E), [t === "L" ? 0.02 : -0.02, -0.14, 0]),
    T = unit(plus(g, w, -dot(g, w))),
    x = plus(plus(o, w, M), T, k),
    _ = plus(o, w, y),
    b = unit(sub(x, o)),
    F = unit(sub(_, x)),
    R = cross(F, b);
  R = len(R) > 0.001 ? unit(R) : [-1, 0, 0];
  let P = unit(d),
    z = unit(v),
    U = [0, -1, 0];
  (l.set(carry(frame(b, R), frame(P, cross(P, U))), h * 9), l.set(carry(frame(F, R), frame(z, cross(z, U))), c * 9));
}

export function takeSword(e) {
  let t = (e.steel = {
    t: e.t,
    two: 1,
    wantTwo: 1,
    off: [0, 0, 0],
    wantOff: null,
    a: [0, 0, 0],
    v: [0, 0, 0],
    h: [0, 0, 0],
    hv: [0, 0, 0],
    feet: null,
    plant: 1,
    trail: [],
    blade: null,
  });
  return (
    (e.edit = o => {
      let a = clamp(o.t - t.t, 0, 0.05);
      t.t = o.t;
      let n = o.model.J,
        s = o.R,
        r = o.size ?? 1,
        l = 15,
        h = 0.42;
      for (let E = 0; E < 3; E++)
        ((t.v[E] += (-l * l * t.a[E] - 2 * h * l * t.v[E]) * a),
          (t.a[E] += t.v[E] * a),
          (t.hv[E] += (-121 * t.h[E] - 2 * 0.7 * 11 * t.hv[E]) * a),
          (t.h[E] += t.hv[E] * a));
      if (
        (Math.abs(t.a[0]) + Math.abs(t.a[1]) + Math.abs(t.a[2]) > 0.002 &&
          (lean(
            s,
            WAIST,
            t.a.map(E => E * 0.45),
          ),
          lean(s, ABOVE_WAIST, t.a),
          lean(
            s,
            CLOAK,
            t.a.map(E => E * 0.8),
          ),
          lean(
            s,
            SKULL,
            t.a.map((E, g) => -E * 0.3 + t.v[g] * 0.012),
          )),
        (o.h[0] += t.h[0]),
        (o.h[1] += t.h[1]),
        (o.h[2] += Math.min(0, t.h[2])),
        (t.slump = mix(t.slump ?? 0, t.wantSlump ?? 0, Math.min(1, a * (t.wantSlump ? 9 : 5)))),
        t.slump > 0.01)
      ) {
        let E = t.slump,
          g = Math.sin(o.t * 7.3) * 0.05;
        (lean(s, WAIST, [0.14 * E, g * E * 0.5, 0]),
          lean(s, ABOVE_WAIST, [0.4 * E, g * E, g * E]),
          lean(s, CLOAK, [0.16 * E, g * E * 0.5, g * E]),
          lean(s, SKULL, [0.1 * E, 0, 0]),
          (o.h[2] -= 0.085 * E),
          (o.h[1] += 0.05 * E));
      }
      let c = joints(o),
        u = clamp((o.mix.run ?? 0) + (o.mix.walk ?? 0), 0, 1),
        d = o.act && !o.act.out && ["die", "dash"].includes(o.act.move);
      if (
        ((t.plant += ((d || u > 0.5 ? 0 : 1) - t.plant) * Math.min(1, a * 12)),
        a > 0 && step(o, t, c, a, r),
        t.plant > 0.02 && t.feet)
      ) {
        let E = {
            L: 0,
            R: 0,
          },
          g = {};
        for (let x of "LR") {
          let _ = t.feet[x],
            b = about(sub(_.now, o.at), -o.heading).map(S => S / r),
            F = c["leg" + x].A;
          g[x] = [
            mix(F[0], b[0], t.plant),
            mix(F[1], b[1], t.plant),
            mix(F[2], Math.max(b[2] + _.ankle, F[2] * _.clip), t.plant),
          ];
          let R = LEG[x],
            P = (len(sub(n[R[1]], n[R[0]])) + len(sub(n[R[2]], n[R[1]]))) * 0.985,
            z = sub(g[x], c["leg" + x].T),
            U = Math.hypot(z[0], z[1]);
          len(z) > P && U < P && (E[x] = -z[2] - Math.sqrt(P * P - U * U));
        }
        let T = clamp(Math.max(E.L, E.R), 0, 0.16);
        if (((t.sink = mix(t.sink ?? 0, T, Math.min(1, a * 14))), t.sink > 0.001)) {
          o.h[2] -= t.sink;
          let x = c;
          c = joints(o);
          for (let _ of "LR") c["leg" + _].A = x["leg" + _].A;
        }
        for (let x of "LR") {
          let _ = c["leg" + x],
            b = t.feet[x];
          setLeg(o, x, _.T, _.K, _.A, g[x]);
          let F = LEG[x][2],
            R = wrap(b.yaw - o.heading - b.own) * t.plant;
          (Math.abs(R) > 0.01 && lean(s, [F], [0, 0, R]),
            b.u < 1 && lean(s, [F], about([0.42 * Math.sin(Math.PI * b.u) * (1 - b.u * 0.8), 0, 0], b.yaw - o.heading)));
        }
      }
      let v = o.model.open ?? o.model,
        m = grip(v, "R"),
        f = grip(v, "L"),
        p = Math.min(1, a * (t.wantOff ? 20 : 7));
      for (let E = 0; E < 3; E++) t.off[E] += ((t.wantOff?.[E] ?? 0) - t.off[E]) * p;
      let w = about(t.off, -o.heading);
      if (len(w) > 0.004) {
        let { U: E, E: g, W: T } = c.R;
        (setArm(
          o,
          "R",
          E,
          plus(T, w),
          [...s.slice(BONE.handR * 9, BONE.handR * 9 + 9)],
          plus(sub(g, [(E[0] + T[0]) / 2, (E[1] + T[1]) / 2, (E[2] + T[2]) / 2]), [-0.1, 0.03, -0.1]),
        ),
          (c = joints(o)));
      }
      t.two += (t.wantTwo - t.two) * Math.min(1, a * 9);
      let y = rotate(s, BONE.handR, edge(m)),
        M = plus(c.R.W, rotate(s, BONE.handR, m.at));
      if (((t.bl = y), (t.hilt = M), t.two > 0.03)) {
        let { U: E, E: g, W: T } = c.L,
          x = unit(sub(M, E)),
          _,
          b,
          F = plus(sub(g, [(E[0] + T[0]) / 2, (E[1] + T[1]) / 2, (E[2] + T[2]) / 2]), [0.12, 0.03, -0.12]),
          R = plus(M, y, -HANDS_APART);
        for (let P = 0; P < 3; P++) {
          ((_ = gripFrame(f, y, x)),
            (b = sub(R, [
              _[0] * f.at[0] + _[1] * f.at[1] + _[2] * f.at[2],
              _[3] * f.at[0] + _[4] * f.at[1] + _[5] * f.at[2],
              _[6] * f.at[0] + _[7] * f.at[1] + _[8] * f.at[2],
            ])));
          let z = reach(n, "L", E, b, F);
          x = unit([
            z[1][0] * (n[BONE.handL][0] - n[BONE.farmL][0]) +
              z[1][1] * (n[BONE.handL][1] - n[BONE.farmL][1]) +
              z[1][2] * (n[BONE.handL][2] - n[BONE.farmL][2]),
            z[1][3] * (n[BONE.handL][0] - n[BONE.farmL][0]) +
              z[1][4] * (n[BONE.handL][1] - n[BONE.farmL][1]) +
              z[1][5] * (n[BONE.handL][2] - n[BONE.farmL][2]),
            z[1][6] * (n[BONE.handL][0] - n[BONE.farmL][0]) +
              z[1][7] * (n[BONE.handL][1] - n[BONE.farmL][1]) +
              z[1][8] * (n[BONE.handL][2] - n[BONE.farmL][2]),
          ]);
        }
        if (t.two > 0.97) setArm(o, "L", E, b, _, F);
        else {
          let P = ARM.L.map(z => s.slice(z * 9, z * 9 + 9));
          (setArm(o, "L", E, [mix(T[0], b[0], t.two), mix(T[1], b[1], t.two), mix(T[2], b[2], t.two)], _, F),
            t.two < 0.5 && s.set(P[2], BONE.handL * 9));
        }
      }
      t.before = t.blade;
      let k = E => {
        let g = about(
          E.map(T => T * r),
          o.heading,
        );
        return [g[0] + o.at[0], g[1] + o.at[1], g[2] + o.at[2]];
      };
      if (((t.blade = [k(plus(M, y, 0.06)), k(plus(M, y, 0.92))]), a > 0)) {
        let E = [0, 1, 2].map(x => t.blade[0][x] * 0.55 + t.blade[1][x] * 0.45),
          g = t.trail[t.trail.length - 1],
          T = g ? Math.hypot(...sub(t.blade[1], g.e)) / Math.max(0.001, game.t - g.t) : 0;
        (t.trail.push({
          m: E,
          e: t.blade[1],
          t: game.t,
          k: ramp(5.5, 13, T),
        }),
          t.trail.length > 14 && t.trail.shift());
      }
    }),
    t
  );
}

export function step(e, t, o, a, n) {
  let s = m => {
      let f = LEG[m][2] * 9;
      return Math.atan2(e.R[f + 3], e.R[f]);
    },
    r = m => {
      let f = o["leg" + m].A,
        p = about([f[0] * n, f[1] * n, 0], e.heading),
        w = e.at[0] + p[0],
        y = e.at[1] + p[1];
      return [w, y, game.now.ground(w, y)];
    };
  if (!t.feet || t.plant < 0.05) {
    t.feet = {};
    for (let m of "LR")
      t.feet[m] = {
        now: r(m),
        from: null,
        to: null,
        u: 1,
        yaw: e.heading + s(m),
        own: s(m),
        ankle: e.model.J[LEG[m][2]][2],
        clip: 0,
        rest: 0,
      };
    t.was = [...e.at];
    return;
  }
  let l = [(e.at[0] - t.was[0]) / a, (e.at[1] - t.was[1]) / a],
    h = Math.hypot(...l);
  ((t.was = [...e.at]),
    (t.vel = [mix(t.vel?.[0] ?? 0, l[0], Math.min(1, a * 14)), mix(t.vel?.[1] ?? 0, l[1], Math.min(1, a * 14))]));
  let c = null,
    u = 0;
  for (let m of "LR") {
    let f = t.feet[m];
    if (((f.own = s(m)), (f.goal = r(m)), (f.rest += a), f.u < 1)) {
      f.u = Math.min(1, f.u + a / f.d);
      let w = f.u * f.u * (3 - 2 * f.u),
        y = [f.goal[0] + t.vel[0] * 0.09, f.goal[1] + t.vel[1] * 0.09, f.goal[2]];
      (f.u < 0.8 && (f.to = y),
        (f.now = [
          mix(f.from[0], f.to[0], w),
          mix(f.from[1], f.to[1], w),
          mix(f.from[2], f.to[2], w) + f.lift * Math.sin(Math.PI * f.u),
        ]),
        (f.yaw = f.y0 + wrap(e.heading + f.own - f.y0) * w),
        f.u >= 1 && ((f.rest = 0), (f.now[2] = f.to[2]), game.onStep?.(e, f.now, h)));
      continue;
    }
    let p =
      Math.hypot(f.goal[0] - f.now[0], f.goal[1] - f.now[1]) + Math.max(0, Math.abs(wrap(e.heading + f.own - f.yaw)) - 0.3) * 0.3;
    p > u && ((u = p), (c = m));
  }
  if (!c) return;
  let d = t.feet[c],
    v = t.feet[c === "L" ? "R" : "L"];
  ((u > 0.13 && v.u >= 1 && v.rest > 0.03) || (u > 0.34 && (v.u >= 1 || v.u > 0.55))) &&
    ((d.from = [...d.now]),
    (d.to = [...d.goal]),
    (d.y0 = d.yaw),
    (d.u = 0),
    (d.d = clamp(0.27 - h * 0.035 - u * 0.08, 0.15, 0.27)),
    (d.lift = 0.035 + 0.09 * Math.min(0.6, u)));
}

export function meeting(e, t, o = 0.085) {
  if (!e?.blade || !e.before || !t?.blade) return null;
  let a = t.before ?? t.blade,
    n = (r, l, h) => [mix(r[0], l[0], h), mix(r[1], l[1], h), mix(r[2], l[2], h)],
    s = null;
  for (let r = 1; r <= 8; r++) {
    let l = r / 8,
      h = closest(
        [n(e.before[0], e.blade[0], l), n(e.before[1], e.blade[1], l)],
        [n(a[0], t.blade[0], l), n(a[1], t.blade[1], l)],
      );
    if (h.far < o)
      return {
        back: 1 - l,
        m: h,
      };
    (!s || h.far < s.m.far) &&
      (s = {
        back: 1 - l,
        m: h,
      });
  }
  return s && s.m.far < o * 1.5 ? s : null;
}

export function shove(e, t, o, { twist: a = 0, drop: n = 0 } = {}) {
  let s = e.steel;
  if (!s) return;
  let r = about([t[0], t[1], 0], -e.heading);
  ((s.v[0] += -r[1] * o * 5.2),
    (s.v[1] += r[0] * o * 5.2),
    (s.v[2] += a * o * 5),
    (s.hv[0] += r[0] * o * 0.55),
    (s.hv[1] += r[1] * o * 0.55),
    (s.hv[2] -= n * o));
}

export function closest(e, t) {
  let o = sub(e[1], e[0]),
    a = sub(t[1], t[0]),
    n = sub(e[0], t[0]),
    s = dot(o, o),
    r = dot(o, a),
    l = dot(a, a),
    h = dot(o, n),
    c = dot(a, n),
    u = s * l - r * r,
    d = u > 1e-6 ? clamp((r * c - l * h) / u, 0, 1) : 0,
    v = clamp((r * d + c) / l, 0, 1);
  d = clamp((r * v - h) / s, 0, 1);
  let m = plus(e[0], o, d),
    f = plus(t[0], a, v);
  return {
    p: m,
    q: f,
    d: sub(m, f),
    s: d,
    t: v,
    far: len(sub(m, f)),
  };
}

export const TRAIL = 0.062;

export const TRAIL_POINTS = 1440;

export function trails(e) {
  let t = e.gl;
  e.p.streak ??= e.program(
    "streak",
    VIEW + "in vec3 aPoint; in vec2 aUv; out vec2 vUv; void main() { vUv = aUv; gl_Position = camera * vec4(aPoint, 1.); }",
    VIEW +
      "in vec2 vUv; out vec4 o; void main() { float a = vUv.x * vUv.x * vUv.x * smoothstep(0., .9, vUv.y) * (1. - .55 * smoothstep(.93, 1., vUv.y)); vec3 c = mix(horizon.rgb * horizon.rgb * 1.6, vec3(.60, .66, .76), .55) * .62; o = vec4(c * a * .24, a * .06); }",
  );
  let o = new Float32Array(TRAIL_POINTS * 5),
    a = t.createBuffer(),
    n = t.createVertexArray();
  (t.bindVertexArray(n),
    t.bindBuffer(t.ARRAY_BUFFER, a),
    t.bufferData(t.ARRAY_BUFFER, o.byteLength, t.DYNAMIC_DRAW),
    t.enableVertexAttribArray(0),
    t.vertexAttribPointer(0, 3, t.FLOAT, !1, 20, 0),
    t.enableVertexAttribArray(2),
    t.vertexAttribPointer(2, 2, t.FLOAT, !1, 20, 12),
    t.bindVertexArray(null));
  let s = (r, l, h, c, u) =>
    [0, 1, 2].map(
      d =>
        0.5 *
        (2 * l[d] +
          (h[d] - r[d]) * u +
          (2 * r[d] - 5 * l[d] + 4 * h[d] - c[d]) * u * u +
          (3 * l[d] - r[d] - 3 * h[d] + c[d]) * u * u * u),
    );
  (e.extras ??= []).push({
    late(r) {
      let l = 0,
        h = (c, u, d) => {
          ((o[l++] = c[0]), (o[l++] = c[1]), (o[l++] = c[2]), (o[l++] = u), (o[l++] = d));
        };
      for (let c of game.people) {
        let u = c.steel;
        if (!u?.blade || c.shown === !1) continue;
        let d = u.trail;
        for (; d.length && game.t - d[0].t > TRAIL;) d.shift();
        if (d.length < 3) continue;
        let v = [];
        for (let m = 0; m < d.length - 1; m++) {
          let f = d[Math.max(0, m - 1)],
            p = d[m],
            w = d[m + 1],
            y = d[Math.min(d.length - 1, m + 2)];
          for (let M = 0; M < 4; M++) {
            let k = M / 4;
            v.push([
              s(f.m, p.m, w.m, y.m, k),
              s(f.e, p.e, w.e, y.e, k),
              1 - (game.t - (p.t + (w.t - p.t) * k)) / TRAIL,
              p.k + (w.k - p.k) * k,
            ]);
          }
        }
        for (let m = 0; m < v.length - 1 && l < o.length - 30; m++) {
          let [f, p, w, y] = v[m],
            [M, k, E, g] = v[m + 1],
            T = Math.max(0, w) * y,
            x = Math.max(0, E) * g;
          (h(f, T, 0), h(p, T, 1), h(M, x, 0), h(p, T, 1), h(k, x, 1), h(M, x, 0));
        }
      }
      l &&
        (r("streak"),
        t.bindBuffer(t.ARRAY_BUFFER, a),
        t.bufferSubData(t.ARRAY_BUFFER, 0, o.subarray(0, l)),
        t.bindVertexArray(n),
        t.drawArrays(t.TRIANGLES, 0, l / 5),
        t.bindVertexArray(e.empty));
    },
  });
}
