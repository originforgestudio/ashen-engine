// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Small sums with vectors, turns and 4 x 4 matrices. x is to the side, y goes away from the face, z is up; a turn is 9 numbers, row by row.
export const TAU = Math.PI * 2;
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => t * t * (3 - 2 * t);
export const ramp = (from, to, v) => ease(clamp((v - from) / (to - from), 0, 1));
export const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const add = plus;
export const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = v => Math.hypot(...v);
export const unit = v => {
  const l = len(v) || 1;
  return v.map(x => x / l);
};
export const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); // seen from above

/** The turn whose first column is a and whose second is as near to b as it can be. */
export const frame = (a, b) => {
  b = unit(plus(b, a, -dot(b, a)));
  const c = cross(a, b);
  return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
};
/** The turn that carries frame b onto frame a. */
export const carry = (a, b) => {
  const out = Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) out[i * 3 + j] = a[i * 3] * b[j * 3] + a[i * 3 + 1] * b[j * 3 + 1] + a[i * 3 + 2] * b[j * 3 + 2];
  return out;
};
/** Turns v by the turn number n in a list of them. */
export const rotate = (turns, n, v) => {
  const k = n * 9;
  return [0, 3, 6].map(r => turns[k + r] * v[0] + turns[k + r + 1] * v[1] + turns[k + r + 2] * v[2]);
};
/** Evenly scattered numbers between 0 and 1. */
export const halton = (n, base) => {
  let part = 1, sum = 0;
  for (; n > 0; n = Math.floor(n / base)) sum += (part /= base) * (n % base);
  return sum;
};

export const matrix = {
  mul(a, b, out = new Float32Array(16)) {
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return out;
  },
  look(eye, at) {
    const f = unit(sub(at, eye)), s = unit(cross(f, Math.abs(f[2]) > 0.999 ? [0, 1, 0] : [0, 0, 1])), u = cross(s, f);
    return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]);
  },
  lens(fov, wide, near, far) {
    const k = 1 / Math.tan((fov * Math.PI) / 360);
    return new Float32Array([k / wide, 0, 0, 0, 0, k, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, (-2 * far * near) / (far - near), 0]);
  },
  box(l, r, b, t, n, f) {
    return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  },
  inverse(m) {
    const rows = [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => m[c * 4 + r]).concat([0, 1, 2, 3].map(c => +(c === r))));
    for (let c = 0; c < 4; c++) {
      let p = c;
      for (let r = c + 1; r < 4; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[p][c])) p = r;
      [rows[c], rows[p]] = [rows[p], rows[c]];
      const k = rows[c][c];
      rows[c] = rows[c].map(v => v / k);
      for (let r = 0; r < 4; r++) if (r !== c) { const q = rows[r][c]; rows[r] = rows[r].map((v, i) => v - q * rows[c][i]); }
    }
    return new Float32Array(16).map((_, i) => rows[i % 4][4 + (i >> 2)]);
  },
};
