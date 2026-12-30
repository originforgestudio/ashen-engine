// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Arms that reach a point, and hands that close round what they hold.
// Long names were given back to the parts of this file; short ones inside them are left from the game it was cut out of.

import { BONE } from "./body.js";
import { carry, clamp, cross, dot, frame, len, plus, sub, unit } from "./math.js";

export const ARM = {
  L: [BONE.uarmL, BONE.farmL, BONE.handL, BONE.sleeveL],
  R: [BONE.uarmR, BONE.farmR, BONE.handR, BONE.sleeveR],
};

export function reach(e, t, o, a, n, s, r, l = null) {
  let [h, c, u] = ARM[t],
    d = sub(e[c], e[h]),
    v = sub(e[u], e[c]),
    m = len(d),
    f = len(v),
    p = unit(d),
    w = unit(v),
    y = [0, -1, 0],
    M = sub(a, o),
    k = len(M),
    E = unit(M);
  k = clamp(k, Math.abs(m - f) * 1.05, (m + f) * 0.998);
  let g = (m * m - f * f + k * k) / (2 * k),
    T = Math.sqrt(Math.max(m * m - g * g, 0)),
    x = unit(plus(n, E, -dot(n, E))),
    _ = plus(plus(o, E, g), x, T),
    b = plus(o, E, k),
    F = unit(sub(_, o)),
    R = unit(sub(b, _)),
    P = cross(F, R);
  P = len(P) > 0.001 ? unit(P) : unit(cross(F, x));
  let z = carry(frame(F, P), frame(p, cross(p, y))),
    U = carry(frame(R, P), frame(w, cross(w, y))),
    S = s ? carry(frame(unit(s), r), l ? frame(l.e1, l.thumb) : frame(w, y)) : U;
  return [z, U, S, U];
}

export function axes(e, t) {
  let o = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let n of e) {
    let s = [n[0] - t[0], n[1] - t[1], n[2] - t[2]];
    for (let r = 0; r < 3; r++) for (let l = 0; l < 3; l++) o[r][l] += s[r] * s[l];
  }
  let a = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let n = 0; n < 40; n++) {
    let s = 0,
      r = 1;
    for (let [u, d] of [
      [0, 2],
      [1, 2],
    ])
      Math.abs(o[u][d]) > Math.abs(o[s][r]) && ((s = u), (r = d));
    if (Math.abs(o[s][r]) < 1e-14) break;
    let l = 0.5 * Math.atan2(2 * o[s][r], o[s][s] - o[r][r]),
      h = Math.cos(l),
      c = Math.sin(l);
    for (let u = 0; u < 3; u++) {
      let d = o[u][s],
        v = o[u][r];
      ((o[u][s] = h * d + c * v), (o[u][r] = -c * d + h * v));
    }
    for (let u = 0; u < 3; u++) {
      let d = o[s][u],
        v = o[r][u];
      ((o[s][u] = h * d + c * v), (o[r][u] = -c * d + h * v));
    }
    for (let u = 0; u < 3; u++) {
      let d = a[u][s],
        v = a[u][r];
      ((a[u][s] = h * d + c * v), (a[u][r] = -c * d + h * v));
    }
  }
  return [0, 1, 2].sort((n, s) => o[s][s] - o[n][n]).map(n => [a[0][n], a[1][n], a[2][n]]);
}

export const HAND = {
  L: [BONE.handL, BONE.farmL, -1],
  R: [BONE.handR, BONE.farmR, 1],
};

export const share = (e, t, o) => {
  let a = 0;
  for (let n = 0; n < 4; n++) e.getUint8(t + 16 + n) === o && (a += e.getUint8(t + 20 + n));
  return a / 255;
};

export function grip(e, t, { start: o = 0.5 } = {}) {
  if (((e.grips ??= {}), e.grips[t])) return e.grips[t];
  let { bin: a, lods: n } = e.raw,
    s = n[0],
    r = new DataView(a, s.v, s.verts * 24),
    [l, h, c] = HAND[t],
    u = e.J[l],
    d = [];
  for (let R = 0; R < s.verts; R++) {
    let P = R * 24;
    share(r, P, l) > 0.6 && d.push([r.getInt16(P, !0) / 8e3, r.getInt16(P + 2, !0) / 8e3, r.getInt16(P + 4, !0) / 8e3]);
  }
  let v = [0, 1, 2].map(R => d.reduce((P, z) => P + z[R], 0) / d.length),
    m = unit(u.map((R, P) => R - e.J[h][P])),
    f = axes(d, v),
    p = f[0],
    w = f[2];
  (dot(p, m) < 0 && (p = p.map(R => -R)), (Math.abs(w[0]) > 0.2 ? w[0] * c : -w[1]) < 0 && (w = w.map(R => -R)));
  let M = cross(w, p),
    k = 0;
  for (let R of d)
    k = Math.max(
      k,
      dot(
        R.map((P, z) => P - u[z]),
        p,
      ),
    );
  let E = o * k,
    g = Math.max(2.5, Math.min(3.9, (k - E) / 0.0325)),
    T = (k - E) / g,
    x = [0, 1, 2].map(R => p[R] * E + w[R] * T),
    _ = 0,
    b = 0;
  for (let R of d) {
    let P = R.map((U, S) => U - u[S]),
      z = dot(P, p);
    z > E * 0.7 && z < E * 1.15 && ((_ += dot(P, w)), b++);
  }
  let F = M[1] < 0 ? M : M.map(R => -R);
  return (e.grips[t] = {
    e1: p,
    e2: M,
    e3: w,
    thumb: F,
    u0: E,
    L: k,
    R: T,
    angle: g,
    at: x,
    mid: b ? _ / b : 0,
  });
}

export function curl(e, t, o, a) {
  let n = grip(e, a),
    s = new DataView(t),
    [r] = HAND[a],
    l = e.J[r],
    h = n.L - n.u0;
  for (let c = 0; c < o; c++) {
    let u = c * 24;
    if (share(s, u, r) < 0.4) continue;
    let v = [s.getInt16(u, !0) / 8e3 - l[0], s.getInt16(u + 2, !0) / 8e3 - l[1], s.getInt16(u + 4, !0) / 8e3 - l[2]],
      m = dot(v, n.e1);
    if (m <= n.u0) continue;
    let f = dot(v, n.e2),
      p = dot(v, n.e3),
      w = n.angle * Math.min(1, (m - n.u0) / h),
      y = n.R - (p - n.mid),
      M = n.u0 + y * Math.sin(w),
      k = n.R - y * Math.cos(w) + n.mid,
      E = Math.sin(w),
      g = Math.cos(w);
    for (let P = 0; P < 3; P++) s.setInt16(u + P * 2, Math.round((l[P] + n.e1[P] * M + n.e2[P] * f + n.e3[P] * k) * 8e3), !0);
    let T = [s.getInt8(u + 8) / 127, s.getInt8(u + 9) / 127, s.getInt8(u + 10) / 127],
      x = dot(T, n.e1),
      _ = dot(T, n.e3),
      b = dot(T, n.e2),
      F = x * g - _ * E,
      R = x * E + _ * g;
    for (let P = 0; P < 3; P++)
      s.setInt8(u + 8 + P, Math.round(Math.max(-1, Math.min(1, n.e1[P] * F + n.e2[P] * b + n.e3[P] * R)) * 127));
  }
}

export function fist(e, t, o) {
  let a = t.open ?? t;
  if (!o || !a.raw) return a;
  let n = (a.shut ??= {});
  if (n[o]) return n[o];
  let { bin: s, lods: r } = a.raw,
    l = Object.create(a);
  return (
    (l.open = a),
    (l.lods = r.map(h => {
      let c = s.slice(h.v, h.v + h.verts * 24);
      for (let f of o) curl(a, c, h.verts, f);
      let u = h.tris * 3 * (h.wide ? 4 : 2),
        d = s.slice(h.i, h.i + u),
        v = new Uint8Array(c.byteLength + (-c.byteLength & 3) + d.byteLength);
      v.set(new Uint8Array(c), 0);
      let m = c.byteLength + (-c.byteLength & 3);
      return (
        v.set(new Uint8Array(d), m),
        e.body(v.buffer, {
          ...h,
          v: 0,
          i: m,
        })
      );
    })),
    (n[o] = l)
  );
}

export function holds(e, t) {
  let o = "";
  if (t.items)
    for (let a of t.items)
      a.off ||
        (a.bone === BONE.handL && !o.includes("L") && (o = "L" + o), a.bone === BONE.handR && !o.includes("R") && (o += "R"));
  (t.fists !== void 0 && !t.openHands && (o = [...new Set([...(t.fists + o)])].sort().join("")),
    t.held !== o && ((t.held = o), (t.model = fist(e, t.model, o))));
}
