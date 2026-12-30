// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// A person with 23 bones: mixes movements, looks at things, talks, and lets cloth and cloak hang.
// Long names were given back to the parts of this file; short ones inside them are left from the game it was cut out of.

export const PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 3, 10, 11, 1, 13, 14, 1, 16, 17, 3, 19, 8, 11];

export const BONES = 23;

export const BONE = Object.fromEntries(
  "root hips spine chest neck head jaw uarmL farmL handL uarmR farmR handR thighL shinL footL thighR shinR footR cloakA cloakB sleeveL sleeveR"
    .split(" ")
    .map((e, t) => [e, t]),
);

export const below = e => {
  let t = [e];
  for (let o = e + 1; o < BONES; o++) t.includes(PARENT[o]) && t.push(o);
  return t;
};

export const HEAD = below(BONE.head);

export const NECK = below(BONE.neck);

export const UPPER = [0, 0, 0.35, 0.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0.8, 0.3, 1, 1];

export async function readPerson(e, t, o) {
  let [a, ...n] = await Promise.all([o(`${t}.bin`), o(`${t}_c.webp`), o(`${t}_n.webp`), o(`${t}_r.webp`)]),
    s = new DataView(a).getUint32(4, !0),
    r = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 8, s))),
    l = 8 + s;
  for (let w of r.lods) ((w.v += l), (w.i += l));
  let [h, c, u] = await Promise.all(
      n.map(w =>
        createImageBitmap(
          new Blob([w], {
            type: "image/webp",
          }),
          {
            imageOrientation: "flipY",
            premultiplyAlpha: "none",
            colorSpaceConversion: "none",
          },
        ),
      ),
    ),
    d = r.lods[r.lods.length - 1],
    v = new DataView(a),
    m = new Float32Array(d.verts * 3);
  for (let w = 0; w < d.verts; w++) for (let y = 0; y < 3; y++) m[w * 3 + y] = v.getInt16(d.v + w * 24 + y * 2, !0) / 8e3;
  let f = new Uint8Array(d.verts);
  for (let w = 0; w < d.verts; w++) {
    let y = -1;
    for (let M = 0; M < 4; M++) {
      let k = v.getUint8(d.v + w * 24 + 20 + M);
      k > y && ((y = k), (f[w] = v.getUint8(d.v + w * 24 + 16 + M)));
    }
  }
  let p = {
    name: t,
    rest: m,
    part: f,
    height: r.height,
    J: r.J,
    lods: r.lods.map(w => e.body(a, w)),
    paint: e.image(h, !0),
    bump: e.image(c),
    finish: e.image(u),
    moves: {},
    fix: r.fix,
    mouth: r.mouth,
    grips: r.grips,
    drape: r.drape,
    fall: true,
    cloak: r.cloak,
    look: [1.25, 1, 0.35, 0.92],
    raw: {
      bin: a,
      lods: r.lods.map(w => ({
        ...w,
      })),
    },
  };
  for (let w of [h, c, u]) w.close?.();
  for (let [w, y] of Object.entries(r.moves))
    p.moves[w] = {
      ...y,
      q: new Int16Array(a.slice(l + y.q, l + y.q + y.frames * BONES * 8)),
      h: new Int16Array(a.slice(l + y.h, l + y.h + y.frames * 6)),
    };
  return p;
}

export const Body = class {
  constructor(t, { at: o = [0, 0, 0], heading: a = 0, move: n = "stand", start: s = 0 } = {}) {
    ((this.model = t),
      (this.at = [...o]),
      (this.heading = a),
      (this.t = s),
      (this.mix = {
        [n]: 1,
      }),
      (this.phase = 0),
      (this.q = new Float32Array(BONES * 4)),
      (this.h = [0, 0, 0]),
      (this.R = new Float32Array(BONES * 9)),
      (this.P = new Float32Array(BONES * 3)),
      (this.matrices = new Float32Array(BONES * 12)),
      (this.lag = [0, 0, 0, 0]),
      (this.slow = [0, 0, 0]),
      (this.last = null),
      (this.gaze = [0, 0]),
      (this.heed = 0),
      this.pose());
  }
  sample(t, o, a, n) {
    let s = this.model.moves[t],
      r = s.frames,
      l = Math.floor(o),
      h = o - l,
      c;
    s.loop === "round" ? ((l = ((l % r) + r) % r), (c = (l + 1) % r)) : ((l = Math.min(l, r - 1)), (c = Math.min(l + 1, r - 1)));
    let u = s.q,
      d = this.q;
    for (let m = 0; m < BONES; m++) {
      let f = (l * BONES + m) * 4,
        p = (c * BONES + m) * 4,
        w = 0;
      for (let g = 0; g < 4; g++) w += u[f + g] * u[p + g];
      let y = w < 0 ? -1 : 1,
        M = [];
      for (let g = 0; g < 4; g++) M[g] = (u[f + g] * (1 - h) + y * u[p + g] * h) / 32767;
      let k = 0;
      if (!n) for (let g = 0; g < 4; g++) k += M[g] * d[m * 4 + g];
      let E = k < 0 ? -a : a;
      for (let g = 0; g < 4; g++) d[m * 4 + g] = (n ? 0 : d[m * 4 + g]) + E * M[g];
    }
    let v = (s.reach ?? 1) / 8e3;
    for (let m = 0; m < 3; m++) this.h[m] = (n ? 0 : this.h[m]) + a * (s.h[l * 3 + m] * (1 - h) + s.h[c * 3 + m] * h) * v;
  }
  play(t, { fade: o = 0.18, hold: a = !1, speed: n = 1, part: s = null, start: r = 0, then: l = null } = {}) {
    let h = this.act,
      c = h && h.w > 0.05 && !s && !h.part ? h.w : 0;
    return (
      c &&
        (this.from = {
          q: this.pure?.slice() ?? this.q.slice(),
          h: [...(this.pureH ?? this.h)],
          k: 0,
          d: Math.max(0.04, o),
        }),
      (this.act = {
        move: t,
        t: r,
        w: c > 0.5 ? 1 : c,
        fade: o,
        hold: a,
        speed: n,
        part: s,
        then: l,
        out: !1,
      }),
      this
    );
  }
  stop(t = 0.3) {
    this.act && ((this.act.out = !0), (this.act.fade = t));
  }
  update(t) {
    if (((this.t += t), this.from && ((this.from.k += t / this.from.d), this.from.k >= 1 && (this.from = null)), this.act)) {
      let s = this.act,
        r = this.model.moves[s.move];
      ((s.t = Math.max(0, s.t + t * s.speed)),
        r && r.loop === "once" && !s.hold && s.t * r.fps > r.frames - 1 - s.fade * r.fps && (s.out = !0),
        (s.w += ((s.out ? -1 : 1) * t) / s.fade),
        s.w >= 1 && (s.w = 1),
        s.w <= 0 && s.out && ((this.act = null), s.then?.()));
    }
    let o = this.model.moves,
      a = 0,
      n = 0;
    for (let s in this.mix) ((a += this.mix[s]), o[s].loop === "round" && (n += this.mix[s]));
    if (n > 0) {
      let s = 0;
      for (let r in this.mix) o[r].loop === "round" && (s += (this.mix[r] / n) * (o[r].fps / o[r].frames) * (this.pace ?? 1));
      this.phase = (this.phase + t * s) % 1;
    }
    if (this.model.fall) {
      // cloth on a damped spring
      if (this.last && t > 0) {
        let c = Math.cos(this.heading),
          h = Math.sin(this.heading),
          P = this.P,
          k = BONE.chest * 3,
          z = this.size ?? 1,
          w = [
            this.at[0] + z * (c * P[k] - h * P[k + 1]),
            this.at[1] + z * (h * P[k] + c * P[k + 1]),
            (this.at[2] || 0) + z * P[k + 2],
          ],
          s = [0, 1, 2].map(d => ((this.at[d] || 0) - (this.last[d] || 0)) / t),
          e = 1 - Math.exp(-t * 5),
          b = this.beat ?? w;
        for (let d = 0; d < 3; d++) this.slow[d] += (s[d] - this.slow[d]) * e;
        let l = Math.hypot(...this.slow),
          v = w.map((x, d) => (x - b[d]) / t),
          g = Math.hypot(...v),
          S = (this.swing ??= [0, 0, 0, 0, 0, 0]);
        this.beat = w;
        if (!(g < 12) || !S.every(Number.isFinite)) (S.fill(0), (v = [0, 0, 0]), (g = 0));
        let m = Math.min(1, 3.2 / (g || 1)) * 0.115,
          n = Math.max(1, Math.ceil(t * 90)),
          q = t / n;
        if (t > 0.2) ((n = 1), (q = 1 / 90));
        for (let y = 0; y < n; y++)
          for (let d = 0; d < 3; d++) {
            let to = -v[d] * m * (d === 2 ? 0.5 : 1);
            ((S[3 + d] += (90 * (to - S[d]) - 7.5 * S[3 + d]) * q), (S[d] += S[3 + d] * q));
          }
        this.lag = [S[0], S[1], Math.min(0.1, (l || 0) * 0.022) + S[2], Math.min(2, l || 0)];
      }
    } else {
      if (this.last && t > 0) {
        let s = [0, 1, 2].map(c => (this.at[c] - this.last[c]) / t),
          r = 1 - Math.exp(-t * 5);
        for (let c = 0; c < 3; c++) this.slow[c] += (s[c] - this.slow[c]) * r;
        let l = Math.hypot(...this.slow),
          h = Math.min(1, 3.2 / (l || 1)) * 0.115;
        this.lag = [-this.slow[0] * h, -this.slow[1] * h, Math.min(0.1, l * 0.022), Math.min(2, l)];
      }
    }
    ((this.last = [...this.at]), this.pose(a));
  }
  pose(t = 1) {
    let o = !0,
      a = this.model.moves;
    for (let p in this.mix) {
      let w = this.mix[p] / t;
      if (w < 0.001) continue;
      let y = a[p],
        M;
      if (y.loop === "round") M = this.phase * y.frames;
      else {
        let k = y.frames - 1,
          E = (this.t * y.fps) % (2 * k);
        M = E > k ? 2 * k - E : E;
      }
      (this.sample(p, M, w, o), (o = !1));
    }
    if (this.act) {
      let p = this.act,
        w = a[p.move];
      if (w) {
        let y = w.frames - 1,
          M = p.t * w.fps,
          k = p.w * p.w * (3 - 2 * p.w),
          E =
            w.loop === "once" ? Math.min(M, y) : w.loop === "round" ? M % w.frames : (b => (b > y ? 2 * y - b : b))(M % (2 * y)),
          g = this.q.slice(),
          T = [...this.h];
        this.sample(p.move, E, 1, !0);
        let x = this.q;
        for (let b = 0; b < BONES; b++) {
          let F = p.part ? k * (p.part[b] ?? 0) : k,
            R = 0;
          for (let z = 0; z < 4; z++) R += x[b * 4 + z] * g[b * 4 + z];
          let P = R < 0 ? -1 : 1;
          for (let z = 0; z < 4; z++) x[b * 4 + z] = g[b * 4 + z] * (1 - F) + P * x[b * 4 + z] * F;
        }
        let _ = p.part ? k * (p.part[1] ?? 0) : k;
        for (let b = 0; b < 3; b++) this.h[b] = T[b] * (1 - _) + this.h[b] * _;
      }
    }
    if (this.from) {
      let p = this.from,
        w = p.k * p.k * (3 - 2 * p.k),
        y = this.q;
      for (let M = 0; M < BONES; M++) {
        let k = 0;
        for (let g = 0; g < 4; g++) k += y[M * 4 + g] * p.q[M * 4 + g];
        let E = k < 0 ? -1 : 1;
        for (let g = 0; g < 4; g++) y[M * 4 + g] = E * p.q[M * 4 + g] * (1 - w) + y[M * 4 + g] * w;
      }
      for (let M = 0; M < 3; M++) this.h[M] = p.h[M] * (1 - w) + this.h[M] * w;
    }
    if (((this.pure ??= new Float32Array(BONES * 4)).set(this.q), (this.pureH = [...this.h]), this.only)) {
      this.h = [0, 0, 0];
      for (let p = 0; p < BONES * 4; p++) this.q[p] = p % 4 === 3 ? 1 : 0;
    }
    let n = this.q,
      s = this.R,
      r = this.P,
      l = this.model.J;
    for (let p = 0; p < BONES; p++) {
      let w = n[p * 4],
        y = n[p * 4 + 1],
        M = n[p * 4 + 2],
        k = n[p * 4 + 3],
        E = 1 / Math.hypot(w, y, M, k);
      ((w *= E), (y *= E), (M *= E), (k *= E));
      let g = p * 9;
      ((s[g] = 1 - 2 * (y * y + M * M)),
        (s[g + 1] = 2 * (w * y - M * k)),
        (s[g + 2] = 2 * (w * M + y * k)),
        (s[g + 3] = 2 * (w * y + M * k)),
        (s[g + 4] = 1 - 2 * (w * w + M * M)),
        (s[g + 5] = 2 * (y * M - w * k)),
        (s[g + 6] = 2 * (w * M - y * k)),
        (s[g + 7] = 2 * (y * M + w * k)),
        (s[g + 8] = 1 - 2 * (w * w + y * y)));
    }
    if (this.heed > 0.004) {
      let p = g => Math.atan2(-s[g * 9 + 1], s[g * 9 + 4]),
        w = p(BONE.chest),
        y = p(BONE.head),
        M = Math.atan2(Math.sin(this.gaze[0] - w), Math.cos(this.gaze[0] - w)),
        k = w + Math.max(-0.92, Math.min(0.92, M)),
        E = Math.atan2(Math.sin(k - y), Math.cos(k - y)) * this.heed;
      (this.turn(NECK, E * 0.42, this.gaze[1] * 0.4), this.turn(HEAD, E * 0.58, this.gaze[1] * 0.6));
    }
    (this.mouth > 0.01 &&
      (this.jawdrop(this.mouth * (this.model.mouth ? this.model.mouth.swing || 0.135 : 0.3)),
      this.turn(HEAD, 0, (this.mouth - 0.35) * 0.05)),
      this.tuck && this.tuck(this),
      this.edit && this.edit(this),
      r.set(this.h, 0),
      r.set(this.h, 3));
    for (let p = 2; p < BONES; p++) {
      let w = PARENT[p],
        y = l[p][0] - l[w][0],
        M = l[p][1] - l[w][1],
        k = l[p][2] - l[w][2];
      for (let E = 0; E < 3; E++)
        r[p * 3 + E] = r[w * 3 + E] + s[w * 9 + E * 3] * y + s[w * 9 + E * 3 + 1] * M + s[w * 9 + E * 3 + 2] * k;
    }
    ((this.mantle || this.model.cloak) && this.hang(), this.model.drape && this.sleeves());
    let h = this.size ?? 1,
      c = Math.cos(this.heading) * h,
      u = Math.sin(this.heading) * h,
      d = this.matrices,
      [v, m, f] = this.at;
    for (let p = 0; p < BONES; p++) {
      let w = p * 9,
        y = p * 12,
        M = l[p],
        k = this.head && (p === 5 || p === 6) ? this.head : 1;
      for (let x = 0; x < 3; x++) {
        let _ = s[w + x] * k,
          b = s[w + 3 + x] * k,
          F = s[w + 6 + x] * k * h;
        ((d[y + x] = c * _ - u * b), (d[y + 4 + x] = u * _ + c * b), (d[y + 8 + x] = F));
      }
      let E = r[p * 3],
        g = r[p * 3 + 1],
        T = r[p * 3 + 2] * h;
      ((d[y + 3] = v + c * E - u * g - (d[y] * M[0] + d[y + 1] * M[1] + d[y + 2] * M[2])),
        (d[y + 7] = m + u * E + c * g - (d[y + 4] * M[0] + d[y + 5] * M[1] + d[y + 6] * M[2])),
        (d[y + 11] = f + T - (d[y + 8] * M[0] + d[y + 9] * M[1] + d[y + 10] * M[2])));
    }
  }
  hang() {
    let t = this.R,
      o = this.P,
      a = this.model.J,
      n = BONE.cloakA,
      s = BONE.cloakB,
      r = Math.atan2(t[n * 9 + 3], t[n * 9]),
      l = Math.cos(r),
      h = Math.sin(r),
      c = [l, h, 0],
      u = [-h, l, 0],
      d = 0,
      v = 0,
      m = (M, k) => {
        let E = Math.cos(k),
          g = Math.sin(k),
          T = [];
        for (let _ = 0; _ < 3; _++)
          for (let b = 0; b < 3; b++)
            T.push(
              c[_] * c[b] + u[_] * (E * u[b] - g * (b === 2 ? 1 : 0)) + (_ === 2 ? 1 : 0) * (g * u[b] + E * (b === 2 ? 1 : 0)),
            );
        let x = t.slice(M * 9, M * 9 + 9);
        for (let _ = 0; _ < 3; _++)
          for (let b = 0; b < 3; b++) t[M * 9 + _ * 3 + b] = T[_ * 3] * x[b] + T[_ * 3 + 1] * x[3 + b] + T[_ * 3 + 2] * x[6 + b];
      },
      f = () => {
        let M = [0, 1, 2].map(k => a[s][k] - a[n][k]);
        for (let k = 0; k < 3; k++)
          o[s * 3 + k] = o[n * 3 + k] + t[n * 9 + k * 3] * M[0] + t[n * 9 + k * 3 + 1] * M[1] + t[n * 9 + k * 3 + 2] * M[2];
      };
    for (let [M, k] of [
      [BONE.hips, 0.195],
      [BONE.spine, 0.185],
    ]) {
      let E = [0, 1, 2].map(x => o[M * 3 + x] - o[n * 3 + x]),
        g = -h * E[0] + l * E[1],
        T = -E[2];
      T > 0.1 && (v = Math.max(v, Math.atan2(g + k - 0.115, T)));
    }
    ((v = Math.min(0.8, v)), v > 0.004 && (m(n, v), f()));
    let p = [o[s * 3], o[s * 3 + 1], o[s * 3 + 2]];
    for (let [M, k] of [
      [BONE.thighL, BONE.shinL],
      [BONE.shinL, BONE.footL],
      [BONE.thighR, BONE.shinR],
      [BONE.shinR, BONE.footR],
    ])
      for (let E of [0.55, 1]) {
        let g = [0, 1, 2].map(F => o[M * 3 + F] + (o[k * 3 + F] - o[M * 3 + F]) * E - p[F]),
          T = l * g[0] + h * g[1],
          x = -h * g[0] + l * g[1],
          _ = -g[2];
        if (_ < 0.12 || Math.abs(T) > 0.36) continue;
        let b = 0.075 - 2 * T * T;
        d = Math.max(d, Math.atan2(x + (k === BONE.footL || k === BONE.footR ? 0.1 : 0.115) - b, _));
      }
    d = Math.min(d, 1);
    let w = Math.max(0, Math.min(0.1, this.t - (this.hemT ?? -9)));
    this.hemT = this.t;
    let y = this.hem === void 0 ? 1 : 1 - Math.exp(-w * (d > this.hem ? 26 : 6));
    ((this.hem = (this.hem ?? 0) + (d - (this.hem ?? 0)) * y),
      !(this.hem < 0.005) && (m(n, this.hem * (v > 0.1 ? 0.1 : 0.22)), m(s, this.hem), f()));
  }
  sleeves() {
    let R = this.R,
      J = this.model.J;
    for (let [f, h, s, g] of [
      [BONE.farmL, BONE.handL, BONE.sleeveL, 1],
      [BONE.farmR, BONE.handR, BONE.sleeveR, -1],
    ]) {
      let d = [0, 1, 2].map(k => J[h][k] - J[f][k]),
        l = Math.hypot(...d),
        a = [0, 1, 2].map(k => (R[f * 9 + k * 3] * d[0] + R[f * 9 + k * 3 + 1] * d[1] + R[f * 9 + k * 3 + 2] * d[2]) / l),
        q = Math.hypot(a[0], a[1]),
        x = a[0],
        y = a[1] - 0.4 * Math.max(0, 1 - q),
        m = Math.hypot(x, y) || 1;
      ((x /= m), (y /= m));
      // the rest pose has the arm straight out to the side: g is that side
      R.set([x * g, -y * g, 0, y * g, x * g, 0, 0, 0, 1], s * 9);
    }
  }
  jawdrop(a) {
    let c = this.R,
      h = BONE.head * 9,
      d = BONE.jaw * 9,
      C = Math.cos(a),
      S = Math.sin(a);
    for (let m = 0; m < 3; m++) {
      let x = c[h + m * 3],
        y = c[h + m * 3 + 1],
        z = c[h + m * 3 + 2];
      ((c[d + m * 3] = x), (c[d + m * 3 + 1] = y * C + z * S), (c[d + m * 3 + 2] = z * C - y * S));
    }
  }
  turn(t, o, a) {
    let n = Math.cos(o),
      s = Math.sin(o),
      r = Math.cos(a),
      l = Math.sin(a),
      h = [n, -s * r, s * l, s, n * r, -n * l, 0, l, r],
      c = this.R;
    for (let u of t) {
      let d = u * 9,
        v = c.slice(d, d + 9);
      for (let m = 0; m < 3; m++)
        for (let f = 0; f < 3; f++) c[d + m * 3 + f] = h[m * 3] * v[f] + h[m * 3 + 1] * v[3 + f] + h[m * 3 + 2] * v[6 + f];
    }
  }
  joint(t) {
    let o = this.size ?? 1,
      a = BONE[t] * 3,
      n = Math.cos(this.heading) * o,
      s = Math.sin(this.heading) * o,
      r = this.P;
    return [this.at[0] + n * r[a] - s * r[a + 1], this.at[1] + s * r[a] + n * r[a + 1], this.at[2] + r[a + 2] * o];
  }
  point(t, o) {
    let a = this.matrices,
      n = t * 12;
    return [0, 1, 2].map(s => a[n + s * 4] * o[0] + a[n + s * 4 + 1] * o[1] + a[n + s * 4 + 2] * o[2] + a[n + s * 4 + 3]);
  }
  feet() {
    let t = this.joint("footL"),
      o = this.joint("footR"),
      a = this.joint("hips");
    return [
      [t[0], t[1], 0.22, 0.55 * Math.max(0, 1 - (t[2] - this.at[2]) * 3)],
      [o[0], o[1], 0.22, 0.55 * Math.max(0, 1 - (o[2] - this.at[2]) * 3)],
      [a[0], a[1], 0.46, 0.42],
    ];
  }
  lookAt(t, o, a = 4, n = 1.05) {
    let s = this.joint("head"),
      r = t[0] - s[0],
      l = t[1] - s[1],
      h = Math.atan2(r, -l) - this.heading;
    h = Math.atan2(Math.sin(h), Math.cos(h));
    let c = Math.abs(h) > n * 1.7,
      u = c ? 0 : Math.max(-n, Math.min(n, h)),
      d = c ? 0 : Math.max(-0.4, Math.min(0.5, Math.atan2(s[2] - t[2], Math.hypot(r, l)))),
      v = 1 - Math.exp(-o * a);
    return (
      (this.heed += (1 - this.heed) * v),
      (this.gaze[0] += (u - this.gaze[0]) * v),
      (this.gaze[1] += (d - this.gaze[1]) * v),
      h
    );
  }
};

export async function readMoves(e, t) {
  let o = new DataView(t).getUint32(4, !0),
    a = JSON.parse(new TextDecoder().decode(new Uint8Array(t, 8, o))),
    n = 8 + o;
  for (let [s, r] of Object.entries(a))
    e.moves[s] = {
      ...r,
      q: new Int16Array(t, n + r.q, r.frames * BONES * 4),
      h: new Int16Array(t, n + r.h, r.frames * 3),
    };
  return e;
}
