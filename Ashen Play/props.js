// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Builds small things from simple shapes: swords, torches, goblets.
// Long names were given back to the parts of this file; short ones inside them are left from the game it was cut out of.

import { cross, unit } from "./math.js";

export let seed = 7;

export const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const Shape = class {
  constructor() {
    ((this.P = []),
      (this.N = []),
      (this.U = []),
      (this.C = []),
      (this.B = []),
      (this.W = []),
      (this.I = []),
      (this.cells = []),
      (this.m = t => t),
      (this.t = t => t));
  }
  cell(t, o = 0.8, a = 0, n = 0.12) {
    return (
      this.cells.push({
        rgb: t,
        rough: o,
        metal: a,
        grain: n,
      }),
      this.cells.length - 1
    );
  }
  vert(t, o, a, n = 0.5, s = 0.5, r = 0, l = null) {
    (this.P.push(this.m(t)), this.N.push(unit(this.t(o))));
    let h = c => 1 - Math.abs(1 - (((c % 2) + 2) % 2));
    return (
      this.U.push([(a + 0.1 + 0.8 * h(n)) / 8, 0.05 + 0.9 * h(s)]),
      this.C.push(r),
      this.B.push(l ? l[0] : [0, 0, 0, 0]),
      this.W.push(l ? l[1] : [1, 0, 0, 0]),
      this.P.length - 1
    );
  }
  tri(...t) {
    this.I.push(...t);
  }
  lathe(
    t,
    o,
    a,
    { at: n = [0, 0, 0], sx: s = 1, sy: r = 1, from: l = 0, to: h = Math.PI * 2, lean: c = 0, skip: u = null, sag: d = 0 } = {},
  ) {
    let v = 0,
      m = t.map((w, y) => (y ? (v += Math.hypot(w[0] - t[y - 1][0], w[1] - t[y - 1][1])) : 0)),
      f = o + 1,
      p = this.P.length;
    t.forEach(([w, y], M) => {
      let k = t[Math.max(0, M - 1)],
        E = t[Math.min(t.length - 1, M + 1)],
        g = E[0] - k[0],
        T = E[1] - k[1],
        x = Math.hypot(g, T) || 1;
      for (let _ = 0; _ <= o; _++) {
        let b = l + ((h - l) * _) / o,
          F = Math.cos(b),
          R = Math.sin(b),
          P =
            1 +
            ((d * M) / t.length) * (Math.sin(b * 3 + 1) * 0.5 + Math.sin(b * 5 + 2.6) * 0.35 + Math.sin(b * 9 + M * 0.5) * 0.22);
        this.vert(
          [n[0] + w * F * s * P, n[1] + w * R * r * P + c * y, n[2] + y],
          [(F * T) / x / s, (R * T) / x / r, -g / x],
          a,
          (_ / o) * 2.99,
          m[M] * 4,
        );
      }
    });
    for (let w = 0; w < t.length - 1; w++)
      for (let y = 0; y < o; y++) {
        if (u && u((y + 0.5) / o, (t[w][1] + t[w + 1][1]) / 2)) continue;
        let M = p + w * f + y;
        this.tri(M, M + 1, M + f, M + 1, M + f + 1, M + f);
      }
    return this;
  }
  rod(t, o, a, n, s, r, l = !0) {
    let h = unit([o[0] - t[0], o[1] - t[1], o[2] - t[2]]),
      c = unit(cross(h, Math.abs(h[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])),
      u = cross(h, c),
      d = this.P.length,
      v = Math.hypot(o[0] - t[0], o[1] - t[1], o[2] - t[2]);
    for (let [m, f, p] of [
      [t, a, 0],
      [o, n, v],
    ])
      for (let w = 0; w <= s; w++) {
        let y = (w / s) * Math.PI * 2,
          M = Math.cos(y),
          k = Math.sin(y),
          E = [0, 1, 2].map(g => c[g] * M + u[g] * k);
        this.vert(
          [0, 1, 2].map(g => m[g] + E[g] * f),
          E,
          r,
          w / s,
          p * 5,
        );
      }
    for (let m = 0; m < s; m++) {
      let f = d + m,
        p = f + s + 1;
      this.tri(f, f + 1, p, f + 1, p + 1, p);
    }
    if (l)
      for (let [m, f, p] of [
        [t, a, -1],
        [o, n, 1],
      ]) {
        if (f < 0.003) continue;
        let w = h.map(E => E * p),
          y = this.vert(m, w, r),
          M = null,
          k = null;
        for (let E = 0; E <= s; E++) {
          let g = (E / s) * Math.PI * 2,
            T = Math.cos(g),
            x = Math.sin(g),
            _ = this.vert(
              [0, 1, 2].map(b => m[b] + (c[b] * T + u[b] * x) * f),
              w,
              r,
            );
          (k !== null && this.tri(y, k, _), (k = _));
        }
      }
    return this;
  }
  ball(t, o, a, n = [1, 1, 1], s = 10) {
    let r = this.P.length,
      l = s + 1,
      h = Math.max(4, s >> 1);
    for (let c = 0; c <= h; c++)
      for (let u = 0; u <= s; u++) {
        let d = (c / h) * Math.PI,
          v = (u / s) * Math.PI * 2,
          m = [Math.sin(d) * Math.cos(v), Math.sin(d) * Math.sin(v), Math.cos(d)];
        this.vert(
          [t[0] + m[0] * o * n[0], t[1] + m[1] * o * n[1], t[2] + m[2] * o * n[2]],
          [m[0] / n[0], m[1] / n[1], m[2] / n[2]],
          a,
          (u / s) * 2,
          c / h,
        );
      }
    for (let c = 0; c < h; c++)
      for (let u = 0; u < s; u++) {
        let d = r + c * l + u;
        this.tri(d, d + 1, d + l, d + 1, d + l + 1, d + l);
      }
    return this;
  }
  face(t, o) {
    let a = unit(
        cross(
          t[1].map((s, r) => s - t[0][r]),
          t[2].map((s, r) => s - t[0][r]),
        ),
      ),
      n = t.map((s, r) => this.vert(s, a, o, r * 0.3, r * 0.2));
    for (let s = 1; s < t.length - 1; s++) this.tri(n[0], n[s], n[s + 1]);
    return this;
  }
  box(t, o, a) {
    let [n, s, r] = t,
      [l, h, c] = o.map(d => d / 2),
      u = (d, v, m) => [n + d * l, s + v * h, r + m * c];
    for (let d of [
      [
        [1, -1, -1],
        [1, 1, -1],
        [1, 1, 1],
        [1, -1, 1],
      ],
      [
        [-1, 1, -1],
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, 1],
      ],
      [
        [1, 1, -1],
        [-1, 1, -1],
        [-1, 1, 1],
        [1, 1, 1],
      ],
      [
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
        [-1, -1, 1],
      ],
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ],
      [
        [-1, 1, -1],
        [1, 1, -1],
        [1, -1, -1],
        [-1, -1, -1],
      ],
    ])
      this.face(
        d.map(v => u(...v)),
        a,
      );
    return this;
  }
  done(t, { worn: o = !1, look: a, picture: n = null } = {}) {
    let s = this.P.length,
      r = new ArrayBuffer(s * 24),
      l = new DataView(r),
      h = f => Math.max(-32767, Math.min(32767, Math.round(f * 8e3)));
    for (let f = 0; f < s; f++) {
      let p = f * 24,
        w = this.P[f],
        y = this.N[f],
        M = this.U[f];
      for (let g = 0; g < 3; g++) (l.setInt16(p + g * 2, h(w[g]), !0), l.setInt8(p + 8 + g, Math.round(y[g] * 127)));
      (l.setInt16(p + 6, h(this.C[f]), !0),
        l.setInt8(p + 11, 118),
        l.setUint16(p + 12, Math.round(Math.max(0, Math.min(1, M[0])) * 65535), !0),
        l.setUint16(p + 14, Math.round(Math.max(0, Math.min(1, M[1])) * 65535), !0));
      let k = this.W[f].map(g => Math.round(Math.max(0, g) * 255)),
        E = k.indexOf(Math.max(...k));
      k[E] += 255 - k.reduce((g, T) => g + T, 0);
      for (let g = 0; g < 4; g++) (l.setUint8(p + 16 + g, this.B[f][g]), l.setUint8(p + 20 + g, k[g]));
    }
    let c = 64,
      u = f => {
        let p = new ImageData(c * 8, c);
        for (let w = 0; w < c; w++)
          for (let y = 0; y < c * 8; y++) {
            let M = this.cells[Math.min(this.cells.length - 1, (y / c) | 0)],
              k = f(M, y % c, w);
            for (let E = 0; E < 4; E++) p.data[(w * c * 8 + y) * 4 + E] = k[E];
          }
        return p;
      },
      d = n
        ? t.image(n, !0)
        : t.image(
            u((f, p, w) => {
              let y = 1 + f.grain * ((chance() - 0.5) * 1.3 + 0.8 * Math.sin(p * 0.9 + Math.sin(w * 0.31) * 2) * 0.5);
              return [...f.rgb.map(M => Math.min(255, Math.max(0, M * 255 * y))), 255];
            }),
            !0,
          ),
      v = t.image(u(f => [255, 255 * Math.min(1, f.rough * (0.9 + chance() * 0.2)), 255 * f.metal, 255])),
      m = t.image(u(f => [128 + (chance() - 0.5) * 60 * f.grain, 128 + (chance() - 0.5) * 60 * f.grain, 255, 255]));
    return t.item(new Uint8Array(r), s > 65535 ? new Uint32Array(this.I) : new Uint16Array(this.I), {
      paint: d,
      bump: m,
      finish: v,
      worn: o,
      look: a,
    });
  }
};

export const inHand = (e, t, o = -1, a = 0.42) => {
  if (t && t.at) {
    let c = t,
      u = Math.cos(a * 0.8),
      d = Math.sin(a * 0.8),
      v = [0, 1, 2].map(p => c.thumb[p] * u + c.e1[p] * d),
      m = [0, 1, 2].map(p => c.e1[p] * u - c.thumb[p] * d),
      f = c.e3;
    return (
      (e.t = p => [0, 1, 2].map(w => m[w] * p[0] + v[w] * p[1] + f[w] * p[2])),
      (e.m = p => {
        let w = e.t(p);
        return [w[0] + c.at[0], w[1] + c.at[1], w[2] + c.at[2]];
      }),
      e
    );
  }
  let n = Math.cos(a),
    s = Math.sin(a),
    r = t ? [o, 0, 0] : [0, 0, -1],
    l = c => {
      let u = c[1] * n + c[0] * s,
        d = -c[1] * s + c[0] * n;
      return [r[0] * d + c[2] * (t ? 0 : 1), -u, r[2] * d + c[2] * (t ? 1 : 0)];
    },
    h = t ? [o * 0.085, -0.005, -0.025] : [o * -0.02, -0.015, -0.085];
  return (
    (e.m = c => {
      let u = l(c);
      return [u[0] + h[0], u[1] + h[1], u[2] + h[2]];
    }),
    (e.t = l),
    e
  );
};

export const STEEL = [0.62, 0.64, 0.67];

export const IRON = [0.16, 0.165, 0.18];

export const LEATHER = [0.17, 0.09, 0.045];

export const WOOD = [0.3, 0.18, 0.09];

export const BRASS = [0.6, 0.42, 0.16];

export const props = {
  sword(e, t, o = -1, { len: a = 0.84, steel: n = STEEL, grip: s = LEATHER, metal: r = BRASS } = {}) {
    let l = inHand(new Shape(), t, o),
      h = l.cell(n, 0.3, 1, 0.05),
      c = l.cell(s, 0.8, 0, 0.3),
      u = l.cell(r, 0.42, 1, 0.08),
      d = 0.024,
      v = 0.0042,
      m = 0.07,
      f = m + a,
      p = (y, M, k) => [M, y, k],
      w = [
        [m, d, v],
        [m + a * 0.5, d * 0.86, v * 0.85],
        [f - 0.1, d * 0.66, v * 0.7],
        [f, 0.001, 6e-4],
      ];
    for (let y = 0; y < w.length - 1; y++) {
      let [M, k, E] = w[y],
        [g, T, x] = w[y + 1];
      for (let _ of [1, -1])
        for (let b of [1, -1]) {
          let F = [p(M, 0, _ * E), p(M, b * k, 0), p(g, b * T, 0), p(g, 0, _ * x)];
          l.face(_ * b > 0 ? F : F.reverse(), h);
        }
    }
    l.box([0, m - 0.008, 0], [0.19, 0.016, 0.02], u);
    for (let y of [-0.095, 0.095]) l.ball([y, m - 0.008, 0], 0.013, u);
    l.rod([0, m - 0.015, 0], [0, -0.075, 0], 0.0135, 0.0125, 8, c);
    for (let y = 0; y < 6; y++) l.rod([0, m - 0.025 - y * 0.02, 0], [0, m - 0.03 - y * 0.02, 0], 0.015, 0.015, 8, c, !1);
    return (l.ball([0, -0.092, 0], 0.024, u, [1, 0.8, 0.62]), l.done(e));
  },
  spear(e, t, o = -1) {
    let a = inHand(new Shape(), t, o, 0),
      n = a.cell(WOOD, 0.8, 0, 0.2),
      s = a.cell(STEEL, 0.32, 1, 0.05);
    (a.rod([0, -1.1, 0], [0, 1.12, 0], 0.014, 0.013, 7, n), a.rod([0, 1.08, 0], [0, 1.2, 0], 0.017, 0.012, 7, s));
    let r = 1.2,
      l = 1.27,
      h = 1.45;
    for (let c of [1, -1])
      for (let u of [1, -1])
        for (let [d, v, m, f] of [
          [r, l, 0.01, 0.032],
          [l, h, 0.032, 0.001],
        ]) {
          let p = [
            [0, d, c * 0.006],
            [u * m, d, 0],
            [u * f, v, 0],
            [0, v, c * 0.003],
          ];
          a.face(c * u > 0 ? p : p.reverse(), s);
        }
    return a.done(e);
  },
  torch(e, t, o = 1) {
    let a = inHand(new Shape(), t, o, 0.25),
      n = a.cell(WOOD, 0.85, 0, 0.25),
      s = a.cell([0.09, 0.06, 0.04], 0.95, 0, 0.5),
      r = a.cell(IRON, 0.5, 1);
    (a.rod([0, -0.16, 0], [0, 0.36, 0], 0.016, 0.021, 8, n),
      a.rod([0, 0.34, 0], [0, 0.5, 0], 0.036, 0.043, 9, s),
      a.rod([0, 0.345, 0], [0, 0.36, 0], 0.041, 0.041, 9, r, !1),
      a.rod([0, 0.47, 0], [0, 0.485, 0], 0.046, 0.046, 9, r, !1));
    let l = a.done(e);
    return ((l.tip = a.m([0, 0.54, 0])), l);
  },
  goblet(e, t, o = -1, a = !1) {
    let n = inHand(new Shape(), t, o, 0),
      s = a ? n.cell([0.66, 0.46, 0.17], 0.36, 1, 0.06) : n.cell([0.4, 0.39, 0.37], 0.5, 0.9, 0.1),
      r = n.cell([0.16, 0.02, 0.03], 0.2, 0, 0.02),
      l = n.m,
      h = n.t;
    return (
      (n.t = c => h([c[0], c[2], c[1]])),
      (n.m = t?.at
        ? c => {
            let u = h([c[0], c[2] - 0.055, c[1]]);
            return [u[0] + t.at[0], u[1] + t.at[1], u[2] + t.at[2]];
          }
        : c => l([c[0], c[2] - 0.055, c[1]])),
      a
        ? n.lathe(
            [
              [0.002, 0],
              [0.034, 0.002],
              [0.03, 0.01],
              [0.009, 0.022],
              [0.009, 0.06],
              [0.026, 0.078],
              [0.04, 0.105],
              [0.041, 0.14],
              [0.038, 0.14],
              [0.036, 0.108],
              [0, 0.09],
            ],
            14,
            s,
          )
        : n.lathe(
            [
              [0.002, 0],
              [0.036, 0.001],
              [0.038, 0.05],
              [0.036, 0.105],
              [0.033, 0.105],
              [0.033, 0.01],
              [0, 0.008],
            ],
            14,
            s,
          ),
      n.lathe(
        [
          [0.034, a ? 0.128 : 0.088],
          [0, a ? 0.128 : 0.088],
        ],
        14,
        r,
      ),
      n.done(e)
    );
  },
};
