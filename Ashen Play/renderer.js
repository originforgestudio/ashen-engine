// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Draws the scene: Renderer is the whole picture, Place is ground, walls and plants with their stored light.
// After Ashen Core by Nick and embw_l0x's Studio Film and Studio Crew releases, made to run live in a browser.
// Long names were given back to the parts of this file; short ones inside them are left from the game it was cut out of.

import {
  COMPOSE_F,
  CORNER_F,
  DOWN_F,
  DUST_F,
  DUST_V,
  EMBER_F,
  EMBER_V,
  FINISH_F,
  FLAME_F,
  FLAME_V,
  FLOOR_F,
  FLOOR_V,
  LAMP_PERSON_V,
  LAMP_SOLID_V,
  LENS_F,
  LIT_F,
  MIRROR_F,
  NEAR_F,
  NOTHING_F,
  PANO_F,
  PERSON_F,
  PERSON_V,
  PLACE_UNITS,
  PLANT_F,
  PLANT_SHADOW_F,
  PLANT_SHADOW_V,
  PLANT_V,
  RAYS_F,
  SCREEN_UNITS,
  SCREEN_V,
  SETTLE_F,
  SKY_F,
  SOFTEN_F,
  SOLID_F,
  SOLID_V,
  STONE_F,
  STONE_SHADOW_V,
  STONE_V,
  SUN_PERSON_V,
  SUN_SOLID_V,
  UP_F,
} from "./shaders.js";
import { TAU, add, cross, dot, halton, len, matrix, sub, times, unit } from "./math.js";

export function planes(e) {
  let t = n => [e[n], e[n + 4], e[n + 8], e[n + 12]],
    o = t(3),
    a = [];
  for (let n = 0; n < 3; n++) {
    let s = t(n);
    a.push(
      o.map((r, l) => r + s[l]),
      o.map((r, l) => r - s[l]),
    );
  }
  return a;
}

export const inView = (e, t) => {
  for (let o of e) {
    let a = o[0] > 0 ? t[3] : t[0],
      n = o[1] > 0 ? t[4] : t[1],
      s = o[2] > 0 ? t[5] : t[2];
    if (o[0] * a + o[1] * n + o[2] * s + o[3] < 0) return !1;
  }
  return !0;
};

export const Place = class {
  constructor(t, o, a = "") {
    let n = t.gl,
      s = new DataView(o).getUint32(4, !0),
      r = (this.meta = JSON.parse(new TextDecoder().decode(new Uint8Array(o, 8, s)))),
      l = 8 + s;
    ((this.engine = t), (this.name = a), (this.lights = {}), (this.plants = []));
    let h = (c, u, d) => {
      let v = n.createVertexArray(),
        m = n.createBuffer(),
        f = n.createBuffer();
      (n.bindVertexArray(v),
        n.bindBuffer(n.ARRAY_BUFFER, m),
        n.bufferData(n.ARRAY_BUFFER, new Uint8Array(o, l + c.v, c.verts * d), n.STATIC_DRAW));
      for (let [p, w, y, M, k] of u) (n.enableVertexAttribArray(p), n.vertexAttribPointer(p, w, n[y], M, d, k));
      return (
        n.bindBuffer(n.ELEMENT_ARRAY_BUFFER, f),
        n.bufferData(n.ELEMENT_ARRAY_BUFFER, new Uint32Array(o.slice(l + c.i, l + c.i + c.count * 4)), n.STATIC_DRAW),
        n.bindVertexArray(null),
        {
          vao: v,
          count: c.count,
          chunks: c.chunks,
        }
      );
    };
    ((this.stone = h(
      r.stone,
      [
        [0, 3, "FLOAT", !1, 0],
        [1, 4, "BYTE", !0, 12],
        [2, 2, "SHORT", !0, 16],
        [5, 4, "UNSIGNED_BYTE", !0, 20],
        [6, 4, "UNSIGNED_BYTE", !0, 24],
      ],
      28,
    )),
      (this.floor = h(
        r.floor,
        [
          [0, 3, "FLOAT", !1, 0],
          [1, 4, "BYTE", !0, 12],
          [5, 4, "UNSIGNED_BYTE", !0, 16],
        ],
        20,
      )),
      (this.box = r.floor.box),
      (this.probe = r.probe),
      (this.height = r.height),
      this.height &&
        (this.heights = new Float32Array(o.slice(l + this.height.at, l + this.height.at + this.height.nx * this.height.ny * 4))),
      (this.solids = r.solids || []),
      (this.shown = !0));
  }
  light(t, o, a) {
    let n = this.engine.gl,
      s = new DataView(o).getUint32(4, !0),
      r = JSON.parse(new TextDecoder().decode(new Uint8Array(o, 8, s))),
      l = 8 + s,
      h = n.createBuffer();
    (n.bindBuffer(n.ARRAY_BUFFER, h), n.bufferData(n.ARRAY_BUFFER, new Uint8Array(o, l, r.verts * 4), n.STATIC_DRAW));
    let c = n.createTexture();
    (n.activeTexture(n.TEXTURE12),
      n.bindTexture(n.TEXTURE_2D, c),
      n.texStorage2D(n.TEXTURE_2D, Math.floor(Math.log2(Math.max(a.width, a.height))) + 1, n.RGBA8, a.width, a.height),
      n.texSubImage2D(n.TEXTURE_2D, 0, 0, 0, n.RGBA, n.UNSIGNED_BYTE, a),
      n.generateMipmap(n.TEXTURE_2D));
    for (let [u, d] of [
      [n.TEXTURE_MIN_FILTER, n.LINEAR_MIPMAP_LINEAR],
      [n.TEXTURE_MAG_FILTER, n.LINEAR],
      [n.TEXTURE_WRAP_S, n.CLAMP_TO_EDGE],
      [n.TEXTURE_WRAP_T, n.CLAMP_TO_EDGE],
    ])
      n.texParameteri(n.TEXTURE_2D, u, d);
    this.lights[t] = {
      ...r,
      buffer: h,
      floor: c,
      probes: new Uint8Array(o.slice(l + r.probes, l + r.probes + r.probeBytes)),
    };
  }
  use(t) {
    let o = this.engine.gl,
      a = (this.now = this.lights[t]);
    (o.bindVertexArray(this.stone.vao),
      o.bindBuffer(o.ARRAY_BUFFER, a.buffer),
      o.enableVertexAttribArray(8),
      o.vertexAttribPointer(8, 4, o.UNSIGNED_BYTE, !0, 4, 0),
      o.bindVertexArray(null),
      (this.state = t));
  }
  feel(t, o = new Float32Array(19)) {
    let a = this.probe,
      n = this.now;
    if ((o.fill(0), !n)) return o;
    let s = Math.max(0, Math.min(a.nx - 1.001, (t[0] - a.x) / a.d)),
      r = Math.max(0, Math.min(a.ny - 1.001, (t[1] - a.y) / a.d)),
      l = t[2] - this.ground(t[0], t[1]),
      h = Math.max(0, Math.min(0.999, (l + 0.9 - a.z0) / (a.z1 - a.z0))),
      c = Math.floor(s),
      u = Math.floor(r),
      d = s - c,
      v = r - u,
      m = 0;
    for (let f = 0; f < 8; f++) {
      let p = c + (f & 1),
        w = u + ((f >> 1) & 1),
        y = f >> 2,
        M = (y * a.nx + p) * a.ny + w,
        k = M * 19;
      if (!n.probes[k + 18] && !n.probes[k] && !n.probes[k + 12]) continue;
      let E = (f & 1 ? d : 1 - d) * ((f >> 1) & 1 ? v : 1 - v) * (y ? h : 1 - h) + 1e-4;
      m += E;
      for (let g = 0; g < 18; g++) {
        let T = n.probes[k + g] / 255;
        o[g] += E * T * T * n.scale;
      }
      o[18] += (E * n.probes[k + 18]) / 255;
    }
    if (m > 0) for (let f = 0; f < 19; f++) o[f] /= m;
    return o;
  }
  knows(t) {
    let o = this.probe;
    return t[0] > o.x - 1 && t[1] > o.y - 1 && t[0] < o.x + o.d * o.nx && t[1] < o.y + o.d * o.ny;
  }
  ground(t, o) {
    let a = this.height;
    if (!a) return 0;
    let n = Math.max(0, Math.min(a.nx - 1.001, (t - a.x) / a.d)),
      s = Math.max(0, Math.min(a.ny - 1.001, (o - a.y) / a.d)),
      r = Math.floor(n),
      l = Math.floor(s),
      h = n - r,
      c = s - l,
      u = this.heights,
      d = a.ny;
    return (
      (u[r * d + l] * (1 - h) + u[(r + 1) * d + l] * h) * (1 - c) + (u[r * d + l + 1] * (1 - h) + u[(r + 1) * d + l + 1] * h) * c
    );
  }
  plant(t, o, a) {
    let n = this.engine.gl,
      s = n.createVertexArray(),
      r = n.createBuffer(),
      l = n.createBuffer(),
      h = n.createBuffer();
    (n.bindVertexArray(s), n.bindBuffer(n.ARRAY_BUFFER, r), n.bufferData(n.ARRAY_BUFFER, t.v, n.STATIC_DRAW));
    for (let [w, y, M] of [
      [0, 3, 0],
      [1, 3, 12],
      [2, 2, 24],
    ])
      (n.enableVertexAttribArray(w), n.vertexAttribPointer(w, y, n.FLOAT, !1, 32, M));
    (n.bindBuffer(n.ELEMENT_ARRAY_BUFFER, l), n.bufferData(n.ELEMENT_ARRAY_BUFFER, t.i, n.STATIC_DRAW));
    let c = a.cell ?? 14,
      u = new Map();
    for (let w = 0; w < o.length / 12; w++) {
      let y = Math.floor(o[w * 12] / c) + "," + Math.floor(o[w * 12 + 1] / c);
      (u.get(y) ?? u.set(y, []).get(y)).push(w);
    }
    let d = new Float32Array(o.length),
      v = [],
      m = 0;
    for (let w of u.values()) {
      let y = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9],
        M = m;
      for (let k of w) {
        d.set(o.subarray(k * 12, k * 12 + 12), m * 12);
        let E = (a.radius ?? 1) * o[k * 12 + 3],
          g = a.tall * o[k * 12 + 3] * o[k * 12 + 6];
        for (let T = 0; T < 2; T++)
          ((y[T] = Math.min(y[T], o[k * 12 + T] - E)), (y[T + 3] = Math.max(y[T + 3], o[k * 12 + T] + E)));
        ((y[2] = Math.min(y[2], o[k * 12 + 2] - 0.2)), (y[5] = Math.max(y[5], o[k * 12 + 2] + g)), m++);
      }
      v.push([M, m - M, y]);
    }
    (n.bindBuffer(n.ARRAY_BUFFER, h), n.bufferData(n.ARRAY_BUFFER, d, a.name === "aloft" ? n.DYNAMIC_DRAW : n.STATIC_DRAW));
    for (let w of [9, 10, 11]) (n.enableVertexAttribArray(w), n.vertexAttribDivisor(w, 1));
    n.bindVertexArray(null);
    let f = [];
    for (let w = 0; w < o.length / 12; w++) f.push([o[w * 12], o[w * 12 + 1], o[w * 12 + 3]]);
    let p = {
      vao: s,
      stand: f,
      count: t.i.length,
      wide: t.i instanceof Uint32Array,
      chunks: v,
      ...a,
      spots: h,
    };
    return (this.plants.push(p), p);
  }
  copies(t, o, a) {
    let n = this.engine.gl;
    (n.bindVertexArray(t.vao), n.bindBuffer(n.ARRAY_BUFFER, t.spots));
    for (let [s, r] of [
      [9, 0],
      [10, 16],
      [11, 32],
    ])
      n.vertexAttribPointer(s, 4, n.FLOAT, !1, 48, o * 48 + r);
    n.drawElementsInstanced(n.TRIANGLES, t.count, t.wide ? n.UNSIGNED_INT : n.UNSIGNED_SHORT, 0, a);
  }
  chunks(t, o) {
    let a = this.engine.gl;
    a.bindVertexArray(t.vao);
    let n = -1,
      s = 0,
      r = 0,
      l = () => {
        (s && (a.drawElements(a.TRIANGLES, s, a.UNSIGNED_INT, n * 4), (r += s)), (s = 0));
      };
    for (let [h, c, u] of t.chunks) {
      if (!inView(o, u)) {
        (l(), (n = -1));
        continue;
      }
      n >= 0 && n + s === h ? (s += c) : (l(), (n = h), (s = c));
    }
    return (l(), r / 3);
  }
  shadows(t, o, a, n) {
    if (!this.shown) return;
    let s = this.engine.gl;
    (t("stoneShadow"), this.chunks(this.stone, o));
    let r = null;
    for (let l of this.plants)
      if (!(!l.casts || l.off)) {
        ((r ??= t("plantShadow")), s.uniform4f(r.plant, l.layer ?? -1, l.tall, l.stiff ?? 1, l.through ?? 0.5));
        for (let [h, c, u] of l.chunks)
          Math.hypot((u[0] + u[3]) / 2 - a[0], (u[1] + u[4]) / 2 - a[1]) < n + 12 && inView(o, u) && this.copies(l, h, c);
      }
  }
  draw(t, o, a) {
    if (!this.shown || !this.now) return 0;
    let n = this.engine,
      s = n.gl,
      r = this.now,
      l = 0,
      h = t("floor");
    if (
      (s.activeTexture(s.TEXTURE12),
      s.bindTexture(s.TEXTURE_2D, r.floor),
      s.uniform4f(h.bake, r.scale, r.sunPower, this.lampsToo ?? 0, this.farSun ?? 1),
      s.uniform4f(h.floorBox, ...this.box),
      s.uniform4f(h.layers, ...this.meta.floor.layers, n.light.damp ?? 0),
      (h = t("stone")),
      s.uniform4f(h.bake, r.scale, r.sunPower, this.lampsToo ?? 0, r.flicker ?? 0),
      h["drops[0]"])
    ) {
      let c = new Float32Array(24);
      ((this.drops ?? []).slice(-6).forEach((u, d) => c.set([u.at[0], u.at[1], u.age, u.k], d * 4)),
        s.uniform4fv(h["drops[0]"], c));
    }
    (s.disable(s.CULL_FACE), (l += this.chunks(this.stone, o)), (h = t("floor")), (l += this.chunks(this.floor, o)), (h = null));
    for (let c of this.plants)
      if (!c.off) {
        ((h ??= t("plant")),
          s.uniform4f(h.bake, r.scale, r.sunPower, this.lampsToo ?? 0, 0),
          s.uniform4f(h.plant, c.layer ?? -1, c.tall, c.stiff ?? 1, c.through ?? 0.5),
          s.uniform4f(h.hue, ...(c.hue ?? [1, 1, 1]), c.sky ?? 1));
        for (let [u, d, v] of c.chunks) {
          let m = Math.hypot(Math.max(v[0] - a[0], 0, a[0] - v[3]), Math.max(v[1] - a[1], 0, a[1] - v[4]));
          m > (c.far ?? 60) || m < (c.near ?? 0) || !inView(o, v) || (this.copies(c, u, d), (l += (c.count / 3) * d));
        }
      }
    return l;
  }
};

export const LAMPS = 16;

export const FEET = 32;

export const VIEW_MATRICES = 76 + LAMPS * 8 + 8 + FEET * 4 + 4;

export const VIEW_SIZE = VIEW_MATRICES + 48;

export const SUN_MAP = 2048;

export const LAMP_MAP = [2048, 512];

export const PEOPLE = 96;

export const Renderer = class {
  constructor(t, o = {}) {
    ((this.canvas = t),
      (this.options = {
        samples: 4,
        scale: 1,
        ...o,
      }));
    let a = (this.gl = t.getContext("webgl2", {
      antialias: !1,
      alpha: !1,
      depth: !1,
      stencil: !1,
      powerPreference: "high-performance",
      preserveDrawingBuffer: !!o.keep,
    }));
    if (!a) throw new Error("This browser has no WebGL 2. Try the newest Safari, Chrome or Edge.");
    if (!a.getExtension("EXT_color_buffer_float") && !a.getExtension("EXT_color_buffer_half_float"))
      throw new Error("This graphics chip cannot draw the wide range of light the engine needs.");
    (a.getExtension("OES_texture_float_linear"), (this.aniso = a.getExtension("EXT_texture_filter_anisotropic")));
    let n = a.getInternalformatParameter(a.RENDERBUFFER, a.RGBA16F, a.SAMPLES);
    ((this.samples = Math.min(this.options.samples, n?.length ? n[0] : a.getParameter(a.MAX_SAMPLES))),
      (this.p = {}),
      (this.view = new Float32Array(VIEW_SIZE)),
      (this.ubo = a.createBuffer()),
      a.bindBuffer(a.UNIFORM_BUFFER, this.ubo),
      a.bufferData(a.UNIFORM_BUFFER, VIEW_SIZE * 4, a.DYNAMIC_DRAW));
    let s = (l, h, c) => (this.p[l] = this.program(l, h, c));
    (s("solid", SOLID_V, SOLID_F),
      s("person", PERSON_V, PERSON_F),
      s("sunSolid", SUN_SOLID_V, NOTHING_F),
      s("sunPerson", SUN_PERSON_V, NOTHING_F),
      s("lampPerson", LAMP_PERSON_V, NOTHING_F),
      s("lampSolid", LAMP_SOLID_V, NOTHING_F),
      s("pano", SCREEN_V, PANO_F),
      s("sky", SCREEN_V, SKY_F),
      s("flame", FLAME_V, FLAME_F),
      s("ember", EMBER_V, EMBER_F),
      s("dust", DUST_V, DUST_F),
      s("down", SCREEN_V, DOWN_F),
      s("up", SCREEN_V, UP_F));
    for (let [l, h] of Object.entries({
      near: NEAR_F,
      corner: CORNER_F,
      soften: SOFTEN_F,
      lit: LIT_F,
      mirror: MIRROR_F,
      compose: COMPOSE_F,
      settle: SETTLE_F,
      lens: LENS_F,
      finish: FINISH_F,
    }))
      s(l, SCREEN_V, h);
    (s("rays", SCREEN_V, RAYS_F),
      s("stone", STONE_V, STONE_F),
      s("floor", FLOOR_V, FLOOR_F),
      s("plant", PLANT_V, PLANT_F),
      s("stoneShadow", STONE_SHADOW_V, NOTHING_F),
      s("plantShadow", PLANT_SHADOW_V, PLANT_SHADOW_F),
      (this.places = []),
      (this.empty = a.createVertexArray()),
      this.grain());
    let r = (l, h, c, u) => {
      let d = a.createTexture();
      (a.bindTexture(l, d),
        u ? a.texStorage3D(l, 1, a.DEPTH_COMPONENT24, h, c, u) : a.texStorage2D(l, 1, a.DEPTH_COMPONENT24, h, c));
      for (let [v, m] of [
        [a.TEXTURE_MIN_FILTER, a.LINEAR],
        [a.TEXTURE_MAG_FILTER, a.LINEAR],
        [a.TEXTURE_COMPARE_MODE, a.COMPARE_REF_TO_TEXTURE],
        [a.TEXTURE_COMPARE_FUNC, a.LEQUAL],
        [a.TEXTURE_WRAP_S, u ? a.REPEAT : a.CLAMP_TO_EDGE],
        [a.TEXTURE_WRAP_T, a.CLAMP_TO_EDGE],
      ])
        a.texParameteri(l, v, m);
      return d;
    };
    ((this.sunMap = r(a.TEXTURE_2D, SUN_MAP, SUN_MAP)),
      (this.sunTarget = a.createFramebuffer()),
      a.bindFramebuffer(a.FRAMEBUFFER, this.sunTarget),
      a.framebufferTexture2D(a.FRAMEBUFFER, a.DEPTH_ATTACHMENT, a.TEXTURE_2D, this.sunMap, 0),
      a.drawBuffers([a.NONE]),
      (this.lampMap = r(a.TEXTURE_2D_ARRAY, ...LAMP_MAP, 2)),
      (this.lampTarget = [0, 1].map(l => {
        let h = a.createFramebuffer();
        return (
          a.bindFramebuffer(a.FRAMEBUFFER, h),
          a.framebufferTextureLayer(a.FRAMEBUFFER, a.DEPTH_ATTACHMENT, this.lampMap, 0, l),
          a.drawBuffers([a.NONE]),
          h
        );
      })),
      (this.skyMap = this.texture(1024, 256, a.RGBA16F)),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_WRAP_S, a.REPEAT),
      (this.skyTarget = this.target(this.skyMap)),
      (this.skyAge = 1e9),
      (this.clear = this.image(new ImageData(4, 4))),
      (this.cloudMap = null),
      (this.bones = a.createTexture()),
      a.bindTexture(a.TEXTURE_2D, this.bones),
      a.texStorage2D(a.TEXTURE_2D, 1, a.RGBA32F, 69, PEOPLE),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_MIN_FILTER, a.NEAREST),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_MAG_FILTER, a.NEAREST),
      (this.bonesWas = a.createTexture()),
      a.bindTexture(a.TEXTURE_2D, this.bonesWas),
      a.texStorage2D(a.TEXTURE_2D, 1, a.RGBA32F, 69, PEOPLE),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_MIN_FILTER, a.NEAREST),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_MAG_FILTER, a.NEAREST),
      (this.boneWas = new Float32Array(276 * PEOPLE)),
      (this.shot = 0),
      (this.age = 0),
      (this.put = [1, 1, 1, 0]),
      (this.crisp = 0.16),
      (this.glow = 0.085),
      (this.lens = null),
      (this.boneData = new Float32Array(276 * PEOPLE)),
      (this.grade = [1, 0.75, 0.22, 1.12]),
      (this.fade = [0, 0, 0, 0]),
      (this.solids = []),
      (this.people = []),
      (this.fires = []),
      (this.lamps = []),
      (this.light = {
        sun: [0.4, 0.7, 0.6],
        power: 2,
        color: [1, 0.86, 0.67],
        ambient: 0.39,
        fog: 0.009,
        horizon: [0.62, 0.69, 0.68],
        zenith: [0.1, 0.23, 0.36],
        stars: 0,
        clouds: 0,
        wind: [0.25, 0.1, 0],
      }),
      this.size(t.width, t.height));
  }
  program(t, o, a) {
    let n = this.gl,
      s = n.createProgram(),
      r = [];
    for (let [u, d] of [
      [n.VERTEX_SHADER, o],
      [n.FRAGMENT_SHADER, a],
    ]) {
      let v = n.createShader(u);
      (n.shaderSource(v, d), n.compileShader(v), n.attachShader(s, v), r.push([v, d]));
    }
    if (
      ([
        "aPoint",
        "aNormal",
        "aUv",
        "aBone",
        "aWeight",
        "aColor",
        "aFinish",
        "aKind",
        "aLight",
        "aSpot",
        "aTurn",
        "aShade",
      ].forEach((u, d) => n.bindAttribLocation(s, d, u)),
      n.linkProgram(s),
      !n.getProgramParameter(s, n.LINK_STATUS))
    ) {
      let u = "";
      for (let [d, v] of r) {
        let m = n.getShaderInfoLog(d);
        if (m) {
          u += m;
          for (let f of [...m.matchAll(/\d+:(\d+)/g)].slice(0, 4))
            u += `
  ${f[1]}: ${
    v.split(`
`)[f[1] - 1]
  }`;
        }
      }
      throw new Error(`Shader ${t}: ${n.getProgramInfoLog(s)}
${u}`);
    }
    let l = {};
    for (let u = 0; u < n.getProgramParameter(s, n.ACTIVE_UNIFORMS); u++) {
      let d = n.getActiveUniform(s, u),
        v = n.getUniformLocation(s, d.name);
      v && (l[d.name] = v);
    }
    let h = n.getUniformBlockIndex(s, "View");
    (h !== n.INVALID_INDEX && n.uniformBlockBinding(s, h, 0), n.useProgram(s));
    let c = {
      cells: 0,
      sunMap: 1,
      lampMap: 2,
      skyMap: 3,
      bones: 4,
      paint: 5,
      bump: 6,
      finish: 7,
      from: 8,
      picture: 8,
      glow: 9,
      beams: 9,
      cloudMap: 5,
      ...PLACE_UNITS,
      ...SCREEN_UNITS,
    };
    for (let u in c) l[u] && n.uniform1i(l[u], c[u]);
    return {
      p: s,
      u: l,
    };
  }
  grain() {
    let t = this.gl,
      o = 32,
      a = new Uint8Array(o * o * o),
      n = 1234567;
    for (let r = 0; r < a.length; r++)
      ((n = (Math.imul(n ^ (n >>> 15), 2246822519) + 2654435769) | 0), (a[r] = (n ^ (n >>> 13)) & 255));
    let s = (this.cells = t.createTexture());
    (t.bindTexture(t.TEXTURE_3D, s),
      t.texStorage3D(t.TEXTURE_3D, 1, t.R8, o, o, o),
      t.pixelStorei(t.UNPACK_ALIGNMENT, 1),
      t.texSubImage3D(t.TEXTURE_3D, 0, 0, 0, 0, o, o, o, t.RED, t.UNSIGNED_BYTE, a),
      t.pixelStorei(t.UNPACK_ALIGNMENT, 4));
    for (let r of [t.TEXTURE_WRAP_S, t.TEXTURE_WRAP_T, t.TEXTURE_WRAP_R]) t.texParameteri(t.TEXTURE_3D, r, t.REPEAT);
    (t.texParameteri(t.TEXTURE_3D, t.TEXTURE_MIN_FILTER, t.LINEAR),
      t.texParameteri(t.TEXTURE_3D, t.TEXTURE_MAG_FILTER, t.LINEAR));
  }
  texture(t, o, a) {
    let n = this.gl,
      s = n.createTexture();
    (n.bindTexture(n.TEXTURE_2D, s), n.texStorage2D(n.TEXTURE_2D, 1, a, t, o));
    for (let [r, l] of [
      [n.TEXTURE_MIN_FILTER, n.LINEAR],
      [n.TEXTURE_MAG_FILTER, n.LINEAR],
      [n.TEXTURE_WRAP_S, n.CLAMP_TO_EDGE],
      [n.TEXTURE_WRAP_T, n.CLAMP_TO_EDGE],
    ])
      n.texParameteri(n.TEXTURE_2D, r, l);
    return s;
  }
  target(t) {
    let o = this.gl,
      a = o.createFramebuffer();
    return (
      o.bindFramebuffer(o.FRAMEBUFFER, a),
      o.framebufferTexture2D(o.FRAMEBUFFER, o.COLOR_ATTACHMENT0, o.TEXTURE_2D, t, 0),
      a
    );
  }
  image(t, o) {
    let a = this.gl,
      n = a.createTexture(),
      s = t.width,
      r = t.height;
    return (
      a.bindTexture(a.TEXTURE_2D, n),
      a.texStorage2D(a.TEXTURE_2D, Math.floor(Math.log2(Math.max(s, r))) + 1, o ? a.SRGB8_ALPHA8 : a.RGBA8, s, r),
      a.texSubImage2D(a.TEXTURE_2D, 0, 0, 0, s, r, a.RGBA, a.UNSIGNED_BYTE, t),
      a.generateMipmap(a.TEXTURE_2D),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_MIN_FILTER, a.LINEAR_MIPMAP_LINEAR),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_WRAP_S, a.REPEAT),
      a.texParameteri(a.TEXTURE_2D, a.TEXTURE_WRAP_T, a.REPEAT),
      this.aniso && a.texParameterf(a.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4),
      n
    );
  }
  dome(t) {
    let o = this.gl,
      a = this.image(t);
    return (o.texParameteri(o.TEXTURE_2D, o.TEXTURE_WRAP_T, o.CLAMP_TO_EDGE), a);
  }
  size(t, o) {
    let a = this.gl;
    if (((t = Math.max(16, Math.round(t))), (o = Math.max(16, Math.round(o))), this.w === t && this.h === o)) return;
    ((this.w = t),
      (this.h = o),
      (this.age = 0),
      this.old && (this.old.t.forEach(m => a.deleteTexture(m)), this.old.f.forEach(m => a.deleteFramebuffer(m))));
    let n = (this.old = {
        t: [],
        f: [],
      }),
      s = (m, f, p, w, y) => {
        let M;
        if (y) {
          ((M = a.createTexture()), a.bindTexture(a.TEXTURE_2D, M), a.texStorage2D(a.TEXTURE_2D, y, p, m, f));
          for (let [k, E] of [
            [a.TEXTURE_MIN_FILTER, a.LINEAR_MIPMAP_LINEAR],
            [a.TEXTURE_MAG_FILTER, a.LINEAR],
            [a.TEXTURE_WRAP_S, a.CLAMP_TO_EDGE],
            [a.TEXTURE_WRAP_T, a.CLAMP_TO_EDGE],
          ])
            a.texParameteri(a.TEXTURE_2D, k, E);
        } else M = this.texture(m, f, p);
        if (w) for (let k of [a.TEXTURE_MIN_FILTER, a.TEXTURE_MAG_FILTER]) a.texParameteri(a.TEXTURE_2D, k, a.NEAREST);
        return (n.t.push(M), M);
      },
      r = (...m) => {
        let f = this.target(m[0]);
        return (n.f.push(f), f);
      },
      l = m => {
        (a.bindFramebuffer(a.FRAMEBUFFER, m),
          a.framebufferTexture2D(a.FRAMEBUFFER, a.DEPTH_ATTACHMENT, a.TEXTURE_2D, this.depth, 0));
      };
    ((this.sheets = [
      s(t, o, a.RGBA16F, 1),
      s(t, o, a.RGBA16F, 1),
      s(t, o, a.RGB10_A2, 1),
      s(t, o, a.RGBA8, 1),
      s(t, o, a.RG16F, 1),
    ]),
      (this.depth = s(t, o, a.DEPTH_COMPONENT24, 1)),
      (this.main = r(this.sheets[0])),
      this.sheets.forEach((m, f) => a.framebufferTexture2D(a.FRAMEBUFFER, a.COLOR_ATTACHMENT0 + f, a.TEXTURE_2D, m, 0)),
      l(this.main),
      a.drawBuffers(this.sheets.map((m, f) => a.COLOR_ATTACHMENT0 + f)));
    let h = a.checkFramebufferStatus(a.FRAMEBUFFER);
    if (h !== a.FRAMEBUFFER_COMPLETE) throw new Error("The picture buffer could not be made (" + h + ")");
    ((this.picture = s(t, o, a.RGBA16F)),
      (this.pictureTarget = r(this.picture)),
      (this.lateTarget = r(this.picture)),
      l(this.lateTarget),
      (this.past = [0, 1].map(() => {
        let m = s(t, o, a.RGBA16F);
        return {
          t: m,
          f: r(m),
        };
      })),
      (this.shown = s(t, o, a.RGBA16F)),
      (this.shownTarget = r(this.shown)));
    let c = (this.hw = Math.max(2, Math.ceil(t / 2))),
      u = (this.hh = Math.max(2, Math.ceil(o / 2)));
    ((this.nearMap = s(c, u, a.getExtension("EXT_color_buffer_float") ? a.R32F : a.R16F, 1)),
      (this.nearTarget = r(this.nearMap)),
      (this.corner = [0, 1].map(() => {
        let m = s(c, u, a.R8, 1);
        return {
          t: m,
          f: r(m),
        };
      })),
      (this.litMap = s(c, u, a.RGBA16F, 0, Math.floor(Math.log2(Math.max(c, u))) + 1)),
      (this.litTarget = r(this.litMap)),
      (this.seenMap = s(c, u, a.RGBA16F, 1)),
      (this.seenTarget = r(this.seenMap)),
      (this.blooms = []));
    let d = t,
      v = o;
    for (let m = 0; m < 6; m++) {
      ((d = Math.max(2, d >> 1)), (v = Math.max(2, v >> 1)));
      let f = s(d, v, a.RGBA16F);
      this.blooms.push({
        t: f,
        f: r(f),
        w: d,
        h: v,
      });
    }
    ((this.beam = s(this.blooms[1].w, this.blooms[1].h, a.RGBA16F)), (this.beamTarget = r(this.beam)));
  }
  layers(t, o) {
    let a = this.gl,
      n = (s, r) => {
        let l = s[0].width,
          h = a.createTexture();
        return (
          a.activeTexture(a.TEXTURE10),
          a.bindTexture(a.TEXTURE_2D_ARRAY, h),
          a.texStorage3D(a.TEXTURE_2D_ARRAY, Math.log2(l) + 1, r, l, l, s.length),
          s.forEach((c, u) => a.texSubImage3D(a.TEXTURE_2D_ARRAY, 0, 0, 0, u, l, l, 1, a.RGBA, a.UNSIGNED_BYTE, c)),
          a.generateMipmap(a.TEXTURE_2D_ARRAY),
          a.texParameteri(a.TEXTURE_2D_ARRAY, a.TEXTURE_MIN_FILTER, a.LINEAR_MIPMAP_LINEAR),
          a.texParameteri(a.TEXTURE_2D_ARRAY, a.TEXTURE_MAG_FILTER, a.LINEAR),
          this.aniso && a.texParameterf(a.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8),
          h
        );
      };
    ((this.paints = n(t, a.SRGB8_ALPHA8)), (this.bumps = n(o, a.RGBA8)));
  }
  solid(t, o, a = {}) {
    let n = this.gl,
      s = n.createVertexArray(),
      r = n.createBuffer();
    (n.bindVertexArray(s), n.bindBuffer(n.ARRAY_BUFFER, r), n.bufferData(n.ARRAY_BUFFER, t, n.STATIC_DRAW));
    let l = 36;
    (n.enableVertexAttribArray(0),
      n.vertexAttribPointer(0, 3, n.FLOAT, !1, l, 0),
      n.enableVertexAttribArray(1),
      n.vertexAttribPointer(1, 4, n.SHORT, !0, l, 12),
      n.enableVertexAttribArray(5),
      n.vertexAttribPointer(5, 4, n.UNSIGNED_SHORT, !0, l, 20),
      n.enableVertexAttribArray(6),
      n.vertexAttribPointer(6, 4, n.UNSIGNED_BYTE, !0, l, 28),
      n.enableVertexAttribArray(7),
      n.vertexAttribPointer(7, 1, n.FLOAT, !1, l, 32));
    let h = {
      vao: s,
      count: o,
      shadow: o,
      ...a,
    };
    return (this.solids.push(h), h);
  }
  body(t, o) {
    let a = this.gl,
      n = a.createVertexArray(),
      s = a.createBuffer(),
      r = a.createBuffer(),
      l = 24;
    (a.bindVertexArray(n),
      a.bindBuffer(a.ARRAY_BUFFER, s),
      a.bufferData(a.ARRAY_BUFFER, new Uint8Array(t, o.v, o.verts * l), a.STATIC_DRAW),
      a.enableVertexAttribArray(0),
      a.vertexAttribPointer(0, 4, a.SHORT, !1, l, 0),
      a.enableVertexAttribArray(1),
      a.vertexAttribPointer(1, 4, a.BYTE, !0, l, 8),
      a.enableVertexAttribArray(2),
      a.vertexAttribPointer(2, 2, a.UNSIGNED_SHORT, !0, l, 12),
      a.enableVertexAttribArray(3),
      a.vertexAttribIPointer(3, 4, a.UNSIGNED_BYTE, l, 16),
      a.enableVertexAttribArray(4),
      a.vertexAttribPointer(4, 4, a.UNSIGNED_BYTE, !0, l, 20),
      a.bindBuffer(a.ELEMENT_ARRAY_BUFFER, r));
    let h = o.wide,
      c = o.tris * 3;
    return (
      a.bufferData(a.ELEMENT_ARRAY_BUFFER, h ? new Uint32Array(t, o.i, c) : new Uint16Array(t, o.i, c), a.STATIC_DRAW),
      a.bindVertexArray(null),
      {
        vao: n,
        count: c,
        type: h ? a.UNSIGNED_INT : a.UNSIGNED_SHORT,
      }
    );
  }
  render(t, o, a = [0, 0, 0], n = null) {
    let s = this.gl,
      r = this.light,
      l = this.view,
      h = this.w / this.h,
      c = unit(r.sun),
      u = matrix.look(o.eye, o.at),
      d = matrix.lens(o.fov, h, o.near ?? 0.1, o.far ?? 160),
      v = matrix.mul(d, u);
    this.vp = v;
    let m = this.wasCam,
      f = unit(sub(o.at, o.eye));
    ((!m || len(sub(m.eye, o.eye)) > 1.3 || dot(m.ahead, f) < 0.88 || Math.abs(m.fov - o.fov) > 7) &&
      ((this.age = 0), (this.wasVp = null)),
      (this.wasCam = {
        eye: [...o.eye],
        ahead: f,
        fov: o.fov,
      }));
    let p = n ? n[0] : this.shot++ % 16,
      w = ((halton(p + 1, 2) - 0.5) * 2) / this.w,
      y = ((halton(p + 1, 3) - 0.5) * 2) / this.h,
      M = d.slice();
    ((M[8] -= w), (M[9] -= y));
    let k = matrix.mul(M, u),
      E = this.wasVp ?? v,
      g = o.shade ?? 13,
      T = add(a, [0, 0, 1]),
      x = 60,
      _ = matrix.look(add(T, times(c, x)), T),
      b = (2 * g) / SUN_MAP,
      F = [_[12], _[13]];
    ((_[12] = Math.round(F[0] / b) * b), (_[13] = Math.round(F[1] / b) * b));
    let R = matrix.mul(matrix.box(-g, g, -g, g, 1, x * 2), _),
      P = this.lamps
        .map((I, tt) => ({
          l: I,
          i: tt,
          d: Math.hypot(I.at[0] - a[0], I.at[1] - a[1]) / Math.sqrt(I.power),
        }))
        .sort((I, tt) => (tt.l.live ? 1 : 0) - (I.l.live ? 1 : 0) || I.d - tt.d)
        .slice(0, LAMPS);
    (l.fill(0), l.set(k, 0), l.set(matrix.inverse(k), 16), l.set(R, 32));
    let z = 48,
      U = (...I) => {
        (l.set(I, z), (z += 4));
      };
    (U(...o.eye, t),
      U(...c, r.power),
      U(...r.color, r.ambient),
      U(...r.horizon, r.fog),
      U(...r.zenith, P.length),
      U(this.w, this.h, r.clouds, r.stars),
      U(...r.wind, 0),
      P.forEach(({ l: I, i: tt }, pt) => {
        let Dt = I.seed ?? tt,
          re = I.steady
            ? 1
            : 1 +
              0.09 * Math.sin(t * 11.3 + Dt * 2.1) +
              0.07 * Math.sin(t * 17.9 + Dt * 4.4) +
              0.05 * Math.sin(t * 29.1 + Dt * 1.3),
          Vt = I.at;
        l.set(
          [
            Vt[0] + (I.steady ? 0 : 0.018 * Math.sin(t * 13 + Dt)),
            Vt[1] + (I.steady ? 0 : 0.018 * Math.cos(t * 11 + Dt)),
            Vt[2] + (I.steady ? 0 : 0.03 * Math.sin(t * 9 + Dt * 3)),
            I.fill ? -(I.radius ?? 0.5) : (I.radius ?? 0.12),
          ],
          z + pt * 4,
        );
        let te = I.power * re;
        l.set([I.color[0] * te, I.color[1] * te, I.color[2] * te, pt < 2 && !I.plain ? pt : -1], z + 64 + pt * 4);
      }));
    {
      let I = Math.tan((o.fov * Math.PI) / 360),
        tt = [u[0], u[4], u[8]],
        pt = [u[1], u[5], u[9]];
      (l.set(v, VIEW_MATRICES),
        l.set(E, VIEW_MATRICES + 16),
        l.set([I * h, I, o.near ?? 0.1, o.far ?? 160, ...tt, w, ...pt, y, ...f, n ? n[0] : this.shot], VIEW_MATRICES + 32));
    }
    let S = z + 128;
    l.set([r.beam ?? 0, r.glare ?? 0, this.lampsToo ? P.length : P.filter(I => I.l.live).length, 0], S + 8 + FEET * 4);
    let C = P.slice(0, 2);
    C.forEach(({ l: I }, tt) => {
      let pt = Math.atan2(o.eye[1] - I.at[1], o.eye[0] - I.at[0]);
      l.set([pt + Math.PI * 0.93, I.reach ?? 14, 0, 0], S + tt * 4);
    });
    let X = this.people
        .filter(I => I.shown !== !1)
        .map(I => ({
          p: I,
          d: Math.hypot(I.at[0] - o.eye[0], I.at[1] - o.eye[1]),
        }))
        .sort((I, tt) => I.d - tt.d),
      L = 0;
    for (let { p: I } of X)
      for (let tt of I.feet?.() ?? [[I.at[0], I.at[1], 0.34, 0.62]]) L < FEET && I.at[2] < 0.4 && l.set(tt, S + 8 + 4 * L++);
    (s.bindBuffer(s.UNIFORM_BUFFER, this.ubo),
      s.bufferSubData(s.UNIFORM_BUFFER, 0, l),
      s.bindBufferBase(s.UNIFORM_BUFFER, 0, this.ubo),
      X.forEach(({ p: I }, tt) => {
        ((I.row = tt), this.boneData.set(I.matrices, tt * 276));
        let pt =
          !I.kept ||
          (n ? n[0] > 0 : !1) ||
          I.keptAt !== this.pictures ||
          Math.hypot(I.matrices[3] - I.kept[3], I.matrices[7] - I.kept[7]) > 1;
        (this.boneWas.set(pt ? I.matrices : I.kept, tt * 276),
          (I.kept ??= new Float32Array(I.matrices.length)).set(I.matrices),
          (I.keptAt = (this.pictures ?? 0) + 1));
      }),
      (this.pictures = (this.pictures ?? 0) + 1));
    let N = (I, tt, pt) => {
      (s.activeTexture(s.TEXTURE0 + I), s.bindTexture(tt, pt));
    };
    (X.length &&
      (N(4, s.TEXTURE_2D, this.bones),
      s.texSubImage2D(s.TEXTURE_2D, 0, 0, 0, 69, X.length, s.RGBA, s.FLOAT, this.boneData.subarray(0, X.length * 276)),
      N(13, s.TEXTURE_2D, this.bonesWas),
      s.texSubImage2D(s.TEXTURE_2D, 0, 0, 0, 69, X.length, s.RGBA, s.FLOAT, this.boneWas.subarray(0, X.length * 276))),
      N(0, s.TEXTURE_3D, this.cells),
      s.disable(s.BLEND),
      s.disable(s.DEPTH_TEST),
      s.depthMask(!0));
    let D = I => {
        let tt = this.p[I];
        return (s.useProgram(tt.p), tt.u);
      },
      G = () => {
        (s.bindVertexArray(this.empty), s.drawArrays(s.TRIANGLES, 0, 3));
      };
    ((t < this.skyAge || t - this.skyAge > 0.5) &&
      ((this.skyAge = t),
      N(3, s.TEXTURE_2D, null),
      N(5, s.TEXTURE_2D, this.cloudMap ?? this.clear),
      s.bindFramebuffer(s.FRAMEBUFFER, this.skyTarget),
      s.viewport(0, 0, 1024, 256),
      D("pano"),
      G()),
      this.paints && (N(10, s.TEXTURE_2D_ARRAY, this.paints), N(11, s.TEXTURE_2D_ARRAY, this.bumps)),
      s.enable(s.DEPTH_TEST),
      s.depthFunc(s.LEQUAL),
      s.enable(s.POLYGON_OFFSET_FILL),
      s.polygonOffset(1.5, 3),
      N(1, s.TEXTURE_2D, null),
      N(2, s.TEXTURE_2D_ARRAY, null),
      s.bindFramebuffer(s.FRAMEBUFFER, this.sunTarget),
      s.viewport(0, 0, SUN_MAP, SUN_MAP),
      s.clearDepth(1),
      s.clear(s.DEPTH_BUFFER_BIT),
      D("sunSolid"));
    for (let I of this.solids) I.shadow && (s.bindVertexArray(I.vao), s.drawArrays(s.TRIANGLES, 0, I.shadow));
    for (let I of this.extras ?? []) I.shadow?.(D);
    let V = planes(R);
    for (let I of this.places) I.shadows(D, V, a, g);
    let B = D("sunPerson");
    for (let { p: I } of X) Math.hypot(I.at[0] - a[0], I.at[1] - a[1]) < g + 2 && this.person(I, B, 1);
    (s.disable(s.POLYGON_OFFSET_FILL),
      C.forEach(({ l: I }, tt) => {
        if (
          (s.bindFramebuffer(s.FRAMEBUFFER, this.lampTarget[tt]),
          s.viewport(0, 0, ...LAMP_MAP),
          s.clear(s.DEPTH_BUFFER_BIT),
          I.plain)
        )
          return;
        let pt = D("lampPerson");
        s.uniform1i(pt.lamp, tt);
        for (let { p: Dt } of X) {
          let re = Dt.at[0] - I.at[0],
            Vt = Dt.at[1] - I.at[1],
            te = Math.hypot(re, Vt);
          if (te > (I.reach ?? 14)) continue;
          s.uniform3f(pt.centre, Dt.at[0], Dt.at[1], Dt.at[2] + 1);
          let pr = l[S + tt * 4],
            Pa = Math.atan2(Vt, re) - pr;
          ((Pa -= TAU * Math.floor((Pa + Math.PI) / TAU)),
            s.uniform1f(pt.turn, 0),
            this.person(Dt, pt, 1),
            Math.abs(Pa) > Math.PI - Math.min(1.5, 0.7 / te) && (s.uniform1f(pt.turn, Pa > 0 ? -2 : 2), this.person(Dt, pt, 1)));
        }
      }),
      N(1, s.TEXTURE_2D, this.sunMap),
      N(2, s.TEXTURE_2D_ARRAY, this.lampMap),
      N(3, s.TEXTURE_2D, this.skyMap));
    for (let I of [5, 6, 7, 8, 9, 12, 14, 15]) N(I, s.TEXTURE_2D, null);
    (N(13, s.TEXTURE_2D, this.bonesWas),
      s.bindFramebuffer(s.FRAMEBUFFER, this.main),
      s.viewport(0, 0, this.w, this.h),
      s.clearColor(0, 0, 0, 0),
      s.clear(s.COLOR_BUFFER_BIT | s.DEPTH_BUFFER_BIT),
      (B = D("person")));
    let W = 0,
      Z = this.places.find(I => I.shown && I.now),
      K = unit(sub(o.at, o.eye)),
      q = Math.tan((o.fov * Math.PI) / 360) * Math.hypot(1, h);
    for (let { p: I, d: tt } of X) {
      let pt = sub(add(I.at, [0, 0, 0.9]), o.eye),
        Dt = dot(pt, K);
      if (Dt < -1.4 || len(cross(pt, K)) > Dt * q + 1.6) continue;
      W++;
      let re = I.model;
      if (Z && Z.knows(I.at)) {
        let Vt = Z.feel(I.at, (I.felt ??= new Float32Array(19)));
        if (!I.soft) I.soft = Vt.slice();
        else for (let te = 0; te < 19; te++) I.soft[te] += (Vt[te] - I.soft[te]) * 0.15;
        (s.uniform3fv(B["amb[0]"], I.soft.subarray(0, 18)), s.uniform4f(B.kept, I.soft[18], 1, 0, 0));
      } else ((I.soft = null), s.uniform4f(B.kept, Z?.farSun ?? 1, 0, 0, 0));
      (N(5, s.TEXTURE_2D, re.paint),
        N(6, s.TEXTURE_2D, re.bump),
        N(7, s.TEXTURE_2D, re.finish),
        s.uniform4f(B.look, ...(I.look ?? re.look)),
        s.uniform4f(B.dye, ...(I.dye ?? [0, 0, 0, 0])),
        s.uniform1f(B.moving, tt < 544 / o.fov ? 1 : 0),
        s.uniform4f(B.burn, ...(I.burn ?? [0, 0, 0, 0])),
        s.uniform1f(B.veins, I.veins ?? 0),
        this.person(I, B, tt > ((I.coarse ?? 15) * 30) / o.fov ? 1 : 0, tt));
    }
    if (this.solids.length) {
      D("solid");
      for (let I of this.solids) (s.bindVertexArray(I.vao), s.drawArrays(s.TRIANGLES, 0, I.count));
    }
    this.paints && (N(10, s.TEXTURE_2D_ARRAY, this.paints), N(11, s.TEXTURE_2D_ARRAY, this.bumps));
    let ot = planes(k);
    this.tris = 0;
    for (let I of this.places) this.tris += I.draw(D, ot, o.eye);
    for (let I of this.extras ?? []) I.draw?.(D);
    (N(5, s.TEXTURE_2D, this.cloudMap ?? this.clear),
      D("sky"),
      G(),
      this.assemble(D, G, N),
      s.bindFramebuffer(s.FRAMEBUFFER, this.lateTarget),
      s.viewport(0, 0, this.w, this.h),
      s.enable(s.DEPTH_TEST),
      N(5, s.TEXTURE_2D, null),
      s.enable(s.BLEND),
      s.blendFunc(s.ONE, s.ONE_MINUS_SRC_ALPHA),
      s.depthMask(!1),
      s.bindVertexArray(this.empty));
    for (let I of this.extras ?? []) I.late?.(D);
    (s.bindVertexArray(this.empty), this.flames(D));
    let rt = this.fires;
    B = D("ember");
    for (let I of rt)
      I.embers &&
        (s.uniform4f(B.at, ...I.at, I.seed ?? 0),
        s.uniform4f(B.size, I.width ?? 0.34, I.rise ?? 3.2, 0, 1),
        s.drawArrays(s.POINTS, 0, I.embers));
    (this.dust && (D("dust"), s.drawArrays(s.POINTS, 0, this.dust)),
      s.depthMask(!0),
      s.disable(s.BLEND),
      s.disable(s.DEPTH_TEST));
    let Et = dot(unit(sub(o.at, o.eye)), c);
    if ((r.beam ?? 0) > 0 && Et > 0.05) {
      let I = k,
        tt = [c[0], c[1], c[2]],
        pt = I[3] * tt[0] + I[7] * tt[1] + I[11] * tt[2],
        Dt = (I[0] * tt[0] + I[4] * tt[1] + I[8] * tt[2]) / pt,
        re = (I[1] * tt[0] + I[5] * tt[1] + I[9] * tt[2]) / pt,
        Vt = this.blooms[1];
      ((B = D("rays")),
        s.bindFramebuffer(s.FRAMEBUFFER, this.beamTarget),
        s.viewport(0, 0, Vt.w, Vt.h),
        N(8, s.TEXTURE_2D, this.picture),
        s.uniform4f(B.at, Dt * 0.5 + 0.5, re * 0.5 + 0.5, r.beam * Math.min(1, (Et - 0.05) * 2.2), t),
        G(),
        s.bindFramebuffer(s.FRAMEBUFFER, this.pictureTarget),
        s.viewport(0, 0, this.w, this.h),
        s.enable(s.BLEND),
        s.blendFunc(s.ONE, s.ONE),
        (B = D("up")),
        N(8, s.TEXTURE_2D, this.beam),
        s.uniform2f(B.px, 1 / Vt.w, 1 / Vt.h),
        s.uniform1f(B.part, 1),
        G(),
        s.disable(s.BLEND));
    }
    let jt = this.picture,
      Qt = o.sharp ?? (this.lens ? len(sub(o.at, o.eye)) : 0),
      ho = this.lens?.stop ?? 2.4;
    if (this.lens) {
      let I = 12 / Math.tan((o.fov * Math.PI) / 360),
        tt = Math.max(Qt, 0.4) * 1e3;
      ((B = D("lens")),
        s.bindFramebuffer(s.FRAMEBUFFER, this.shownTarget),
        N(12, s.TEXTURE_2D, this.sheets[4]),
        N(8, s.TEXTURE_2D, jt),
        N(7, s.TEXTURE_2D, this.nearMap),
        s.uniform4f(
          B.focus,
          Qt,
          ((I / ho) * I) / (tt - I) / 24,
          Qt ? (this.lens.most ?? 0.016) : 0,
          n ? 0 : (this.lens.shutter ?? 0.5),
        ),
        s.uniform4f(B.shape, h, n ? n[0] : this.shot % 64, this.lite && !n ? 13 : 30, 0),
        G(),
        (jt = this.shown));
    }
    let _a = this.past[(this.side ??= 0)],
      fo = this.past[1 - this.side];
    if (
      ((B = D("settle")),
      s.bindFramebuffer(s.FRAMEBUFFER, fo.f),
      s.viewport(0, 0, this.w, this.h),
      N(9, s.TEXTURE_2D, jt),
      N(8, s.TEXTURE_2D, _a.t),
      N(12, s.TEXTURE_2D, this.sheets[4]),
      N(5, s.TEXTURE_2D, this.depth),
      s.uniform4f(
        B.keep,
        n ? n[0] / (n[0] + 1) : this.age ? Math.min(this.age / (this.age + 1), this.hold ?? 0.9) : 0,
        n ? 1 : 0,
        0,
        0,
      ),
      G(),
      (this.side = 1 - this.side),
      this.age++,
      (this.wasVp = v),
      (this.drawn = W),
      (this.triangles = X.length),
      n && n[0] < n[1] - 1)
    )
      return;
    let se = fo.t;
    B = D("down");
    let Fa = {
      t: se,
      w: this.w,
      h: this.h,
    };
    (this.blooms.forEach((I, tt) => {
      (s.bindFramebuffer(s.FRAMEBUFFER, I.f),
        s.viewport(0, 0, I.w, I.h),
        N(8, s.TEXTURE_2D, Fa.t),
        s.uniform2f(B.px, 1 / Fa.w, 1 / Fa.h),
        s.uniform1f(B.first, tt ? 0 : 1),
        G(),
        (Fa = I));
    }),
      (B = D("up")),
      s.enable(s.BLEND),
      s.blendFunc(s.ONE, s.ONE));
    for (let I = this.blooms.length - 1; I > 0; I--) {
      let tt = this.blooms[I],
        pt = this.blooms[I - 1];
      (s.bindFramebuffer(s.FRAMEBUFFER, pt.f),
        s.viewport(0, 0, pt.w, pt.h),
        N(8, s.TEXTURE_2D, tt.t),
        s.uniform2f(B.px, 1 / tt.w, 1 / tt.h),
        s.uniform1f(B.part, 0.85),
        G());
    }
    (s.disable(s.BLEND),
      s.bindFramebuffer(s.FRAMEBUFFER, null),
      s.viewport(0, 0, this.canvas.width, this.canvas.height),
      (B = D("finish")),
      N(8, s.TEXTURE_2D, se),
      N(9, s.TEXTURE_2D, this.blooms[0].t),
      s.uniform4f(B.grade, this.grade[0], this.grade[1] * 0.16, this.grade[2], this.grade[3]),
      s.uniform4f(B.fade, ...this.fade),
      s.uniform1f(B.time, t),
      s.uniform1f(B.crisp, this.crisp),
      G());
  }
  assemble(t, o, a) {
    let n = this.gl,
      [s, r, l, h] = this.sheets,
      c = d => {
        n.bindFramebuffer(n.FRAMEBUFFER, d);
      },
      u;
    (n.disable(n.DEPTH_TEST),
      n.bindVertexArray(this.empty),
      n.viewport(0, 0, this.hw, this.hh),
      a(7, n.TEXTURE_2D, null),
      a(13, n.TEXTURE_2D, null),
      a(14, n.TEXTURE_2D, null),
      a(15, n.TEXTURE_2D, null),
      a(8, n.TEXTURE_2D, null),
      a(5, n.TEXTURE_2D, this.depth),
      c(this.nearTarget),
      t("near"),
      o(),
      a(7, n.TEXTURE_2D, this.nearMap),
      a(6, n.TEXTURE_2D, l),
      c(this.corner[0].f),
      t("corner"),
      o(),
      a(8, n.TEXTURE_2D, this.corner[0].t),
      c(this.corner[1].f),
      t("soften"),
      o(),
      a(9, n.TEXTURE_2D, s),
      a(10, n.TEXTURE_2D, r),
      c(this.litTarget),
      t("lit"),
      o(),
      this.fires.length &&
        (n.enable(n.BLEND),
        n.blendFunc(n.ONE, n.ONE_MINUS_SRC_ALPHA),
        this.flames(t),
        n.disable(n.BLEND),
        n.bindVertexArray(this.empty)),
      a(15, n.TEXTURE_2D, this.litMap),
      n.activeTexture(n.TEXTURE15),
      n.generateMipmap(n.TEXTURE_2D),
      c(this.seenTarget),
      this.lite ? (n.clearColor(0, 0, 0, 0), n.clear(n.COLOR_BUFFER_BIT)) : (t("mirror"), o()),
      a(11, n.TEXTURE_2D, h),
      a(13, n.TEXTURE_2D, this.corner[1].t),
      a(14, n.TEXTURE_2D, this.seenMap),
      c(this.pictureTarget),
      n.viewport(0, 0, this.w, this.h),
      (u = t("compose")),
      n.uniform4f(u.put, ...this.put),
      o());
    for (let d of [6, 9, 10, 11, 13, 14, 15]) a(d, n.TEXTURE_2D, null);
  }
  flames(t) {
    let o = this.gl,
      a = t("flame"),
      n = this.wasCam.eye,
      s = r => Math.hypot(r.at[0] - n[0], r.at[1] - n[1]);
    o.bindVertexArray(this.empty);
    for (let r of this.fires.filter(l => (l.height ?? 1) > 0.01).sort((l, h) => s(h) - s(l)))
      (o.uniform4f(a.at, ...r.at, r.seed ?? 0),
        o.uniform4f(a.size, r.width ?? 0.34, r.height ?? 1, 0, 0),
        o.drawArrays(o.TRIANGLE_STRIP, 0, 4));
  }
  still(t, o, a, n = 16) {
    this.age = 0;
    for (let s = 0; s < n; s++) this.render(t, o, a, [s, n]);
    ((this.age = 0), (this.wasVp = null));
  }
  person(t, o, a, n) {
    let s = this.gl,
      r = t.model.lods[Math.min(a, t.model.lods.length - 1)];
    if (
      (s.uniform1i(o.who, t.row), s.uniform4f(o.lag, ...t.lag), s.uniform4f(o.shift, 0, 0, 0, 1.85 - t.model.height), !t.only)
    ) {
      let l = n !== void 0 && !this.open;
      (l && s.enable(s.CULL_FACE),
        s.bindVertexArray(r.vao),
        s.drawElements(s.TRIANGLES, r.count, r.type, 0),
        l && s.disable(s.CULL_FACE));
    }
    if (t.items && !(n > 60))
      for (let l of t.items) {
        if (l.off || (n === void 0 && l.small)) continue;
        let h = l.mesh,
          c = t.model.J[l.bone ?? 0],
          u = l.at ?? [0, 0, 0];
        if (
          (h.worn
            ? s.uniform4f(o.shift, 0, 0, 0, -9)
            : (s.uniform4f(o.shift, c[0] + u[0], c[1] + u[1], c[2] + u[2], -9),
              s.vertexAttribI4ui(3, l.bone, 0, 0, 0),
              s.vertexAttrib4f(4, 1, 0, 0, 0)),
          n !== void 0)
        ) {
          for (let [d, v] of [
            [5, h.paint],
            [6, h.bump],
            [7, h.finish],
          ])
            (s.activeTexture(s.TEXTURE0 + d), s.bindTexture(s.TEXTURE_2D, v));
          (s.uniform4f(o.look, ...(h.look ?? [1, 0, 1, 0.95])), s.uniform4f(o.dye, ...(l.dye ?? [0, 0, 0, 0])));
        }
        (s.bindVertexArray(h.vao), s.drawElements(s.TRIANGLES, h.count, h.type, 0));
      }
  }
  item(t, o, { paint: a, bump: n, finish: s, worn: r = !1, look: l } = {}) {
    let h = this.gl,
      c = h.createVertexArray(),
      u = h.createBuffer(),
      d = h.createBuffer(),
      v = 24;
    return (
      h.bindVertexArray(c),
      h.bindBuffer(h.ARRAY_BUFFER, u),
      h.bufferData(h.ARRAY_BUFFER, t, h.STATIC_DRAW),
      h.enableVertexAttribArray(0),
      h.vertexAttribPointer(0, 4, h.SHORT, !1, v, 0),
      h.enableVertexAttribArray(1),
      h.vertexAttribPointer(1, 4, h.BYTE, !0, v, 8),
      h.enableVertexAttribArray(2),
      h.vertexAttribPointer(2, 2, h.UNSIGNED_SHORT, !0, v, 12),
      r &&
        (h.enableVertexAttribArray(3),
        h.vertexAttribIPointer(3, 4, h.UNSIGNED_BYTE, v, 16),
        h.enableVertexAttribArray(4),
        h.vertexAttribPointer(4, 4, h.UNSIGNED_BYTE, !0, v, 20)),
      h.bindBuffer(h.ELEMENT_ARRAY_BUFFER, d),
      h.bufferData(h.ELEMENT_ARRAY_BUFFER, o, h.STATIC_DRAW),
      h.bindVertexArray(null),
      {
        vao: c,
        count: o.length,
        type: o instanceof Uint32Array ? h.UNSIGNED_INT : h.UNSIGNED_SHORT,
        paint: a,
        bump: n,
        finish: s,
        worn: r,
        look: l,
      }
    );
  }
};
