// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Sound in space, with rooms that echo. A sound file that is missing is simply not heard.
// Long names were given back to the parts of this file; short ones inside them are left from the game it was cut out of.

export const Sound = class {
  constructor(t) {
    ((this.read = t), (this.buf = {}), (this.loops = {}), (this.duck = 1), (this.volume = 1), (this.missing = new Set()));
  }
  async start() {
    let t = (this.c = new (window.AudioContext || window.webkitAudioContext)());
    (t.state !== "running" && t.resume(), (this.master = t.createGain()));
    let o = t.createDynamicsCompressor(),
      a = t.createGain();
    ((o.threshold.value = -3),
      (o.knee.value = 3),
      (o.ratio.value = 20),
      (o.attack.value = 0.003),
      (o.release.value = 0.12),
      (a.gain.value = 0.944),
      this.master.connect(o),
      o.connect(a),
      a.connect(t.destination));
    let n = l => {
      let h = t.createGain();
      return ((h.gain.value = l), h.connect(this.master), h);
    };
    ((this.air = n(1)), (this.voices = n(1.25)), (this.hits = n(1)));
    let s = t.createDynamicsCompressor(),
      r = t.createGain();
    ((s.threshold.value = -14),
      (s.knee.value = 8),
      (s.ratio.value = 4),
      (s.attack.value = 0.004),
      (s.release.value = 0.16),
      (r.gain.value = 0.78),
      this.voices.disconnect(),
      this.voices.connect(s),
      s.connect(r),
      r.connect(this.master),
      (this.rooms = {}));
    for (let [l, h, c, u] of [
      ["yard", 1.1, 3600, 0.16],
      ["hall", 1.6, 2600, 0.26],
      ["wood", 1.5, 1900, 0.15],
      ["house", 0.5, 4200, 0.16],
    ]) {
      let d = Math.floor(t.sampleRate * h),
        v = t.createBuffer(2, d, t.sampleRate);
      for (let p = 0; p < 2; p++) {
        let w = v.getChannelData(p),
          y = 0,
          M = Math.exp((-2 * Math.PI * c) / t.sampleRate);
        for (let k = 0; k < d; k++) {
          let E = k / d;
          ((y = (Math.random() * 2 - 1) * Math.pow(1 - E, 3.2) * (k < 300 ? k / 300 : 1) * (1 - M) + y * M), (w[k] = y * 2.2));
        }
      }
      let m = t.createConvolver();
      m.buffer = v;
      let f = t.createGain();
      ((f.gain.value = 0),
        m.connect(f),
        f.connect(this.master),
        (this.rooms[l] = {
          r: m,
          g: f,
          wet: u,
        }));
    }
    this.room("yard");
  }
  room(t) {
    if (((this.now = t), !!this.c))
      for (let [o, a] of Object.entries(this.rooms)) a.g.gain.setTargetAtTime(o === t ? a.wet : 0, this.c.currentTime, 0.15);
  }
  async load(t) {
    await Promise.all(
      t.map(async o => {
        if (!this.buf[o])
          try {
            this.buf[o] = await this.c.decodeAudioData(await this.read(`sound/${o}.mp3`));
          } catch {
            this.missing.add(o);
          }
      }),
    );
  }
  length(t) {
    return this.buf[t]?.duration ?? 1.2;
  }
  where(t, o, a) {
    let n = this.c.createPanner();
    return (
      (n.panningModel = "equalpower"),
      (n.distanceModel = "inverse"),
      (n.refDistance = o),
      (n.rolloffFactor = a),
      (n.positionX.value = t[0]),
      (n.positionY.value = t[1]),
      (n.positionZ.value = t[2]),
      n
    );
  }
  ear(t, o) {
    let a = this.c?.listener;
    if (!a) return;
    let n = [o[0] - t[0], o[1] - t[1], o[2] - t[2]],
      s = Math.hypot(...n) || 1;
    a.positionX
      ? ((a.positionX.value = t[0]),
        (a.positionY.value = t[1]),
        (a.positionZ.value = t[2]),
        (a.forwardX.value = n[0] / s),
        (a.forwardY.value = n[1] / s),
        (a.forwardZ.value = n[2] / s),
        (a.upX.value = 0),
        (a.upY.value = 0),
        (a.upZ.value = 1))
      : (a.setPosition(...t), a.setOrientation(...n.map(r => r / s), 0, 0, 1));
  }
  play(
    t,
    {
      vol: o = 1,
      rate: a = 1,
      at: n = null,
      near: s = 2.5,
      fall: r = 1,
      low: l = 0,
      delay: h = 0,
      bus: c = "hits",
      wet: u = 1,
    } = {},
  ) {
    let d = this.c,
      v = this.buf[t];
    if (!d || !v) return null;
    let m = d.createBufferSource(),
      f = d.createGain();
    ((m.buffer = v), (m.playbackRate.value = a), (f.gain.value = o));
    let p = m;
    if (l) {
      let y = d.createBiquadFilter();
      ((y.type = "lowpass"), (y.frequency.value = l), p.connect(y), (p = y));
    }
    if ((p.connect(f), (p = f), n)) {
      let y = this.where(n, s, r);
      (p.connect(y), (p = y), (m.panner = y));
    }
    p.connect(this[c]);
    let w = this.rooms[this.now];
    if (w && u) {
      let y = d.createGain();
      ((y.gain.value = u), p.connect(y), y.connect(w.r));
    }
    return (m.start(d.currentTime + h), (m.level = f), m);
  }
  loop(t, o, { at: a = null, near: n = 3, fall: s = 1.2, fade: r = 1, rate: l = 1, id: h = t, low: c = 0 } = {}) {
    let u = this.c;
    if (!u) return;
    let d = this.loops[h];
    if (!d) {
      if (!o || !this.buf[t]) return;
      let v = u.createBufferSource(),
        m = u.createGain();
      ((v.buffer = this.buf[t]), (v.loop = !0), (v.playbackRate.value = l), (m.gain.value = 0));
      let f = v;
      if (c) {
        let w = u.createBiquadFilter();
        ((w.type = "lowpass"), (w.frequency.value = c), f.connect(w), (f = w));
      }
      (f.connect(m), (f = m));
      let p = null;
      (a && ((p = this.where(a, n, s)), f.connect(p), (f = p)),
        f.connect(this.air),
        v.start(0, Math.random() * v.buffer.duration * 0.7),
        (d = this.loops[h] =
          {
            s: v,
            g: m,
            p,
            vol: 0,
          }));
    }
    if (
      (a && d.p && ((d.p.positionX.value = a[0]), (d.p.positionY.value = a[1]), (d.p.positionZ.value = a[2])),
      d.vol !== o &&
        ((d.vol = o),
        d.g.gain.cancelScheduledValues(u.currentTime),
        d.g.gain.setTargetAtTime(o, u.currentTime, Math.max(0.01, r / 3)),
        !o))
    ) {
      let v = d.s;
      (delete this.loops[h],
        setTimeout(
          () => {
            try {
              v.stop();
            } catch {}
          },
          r * 1600 + 300,
        ));
    }
  }
  quiet(t = 1, o = []) {
    for (let a of Object.keys(this.loops))
      o.includes(a) ||
        this.loop(a, 0, {
          fade: t,
          id: a,
        });
  }
  hush(t, o = 0.25) {
    this.c && this.air.gain.setTargetAtTime(t, this.c.currentTime, o);
  }
  mouth(t) {
    let o = this.buf[t];
    if (!o) return null;
    if (o.lips) return o.lips;
    let a = o.getChannelData(0),
      n = Math.floor(o.sampleRate / 60),
      s = new Float32Array(Math.ceil(a.length / n)),
      r = 0;
    for (let h = 0; h < s.length; h++) {
      let c = 0;
      for (let u = h * n; u < Math.min(a.length, (h + 1) * n); u++) c += a[u] * a[u];
      ((s[h] = Math.sqrt(c / n)), (r = Math.max(r, s[h])));
    }
    let l = 0;
    for (let h = 0; h < s.length; h++) {
      let c = Math.min(1, Math.pow(s[h] / (r * 0.62 + 1e-6), 0.8));
      ((l += (c - l) * (c > l ? 0.55 : 0.3)), (s[h] = l));
    }
    return (o.lips = s);
  }
};
