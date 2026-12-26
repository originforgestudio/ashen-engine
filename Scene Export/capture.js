// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Records a scene while it plays: everybody's bones, what they hold and wear, the cameras, the lamps and the plants.
window.capture = {
  begin() {
    const C = this; C.f = 0; C.people = new Map(); C.lamps = new Map(); C.cam = []; C.meshes = new Map(); C.pics = new Map(); C.shot = null; C.shots = 0;
    C.step = () => {
      if (!C.f) { const L = G.e.light; C.where = { place: G.now.name, state: G.now.state, sun: { to: [...L.sun], power: L.power, color: [...L.color] }, sky: { horizon: L.horizon, zenith: L.zenith, ambient: L.ambient }, plants: G.now.plants.filter(p => !p.off && !p.gone && p.src && !['tracks', 'aloft'].includes(p.name)).map(p => ({ name: p.name, layer: p.layer, hue: [...p.hue], v: b64(p.src.mesh.v), i: b64(p.src.mesh.i), wide: p.src.mesh.i instanceof Uint32Array, spots: b64(p.src.spots) })) }; }
      const f = C.f++;
      for (const p of G.people) {
        let r = C.people.get(p); if (!r) C.people.set(p, r = { model: p.model.name.split('/').pop(), role: p.role, only: !!p.only, size: p.size ?? 1, head: p.head ?? 1, dye: p.dye ?? null, look: p.model.look, J: p.model.J, first: f, q: [], at: [], seen: [], items: new Map() });
        const Q = new Int16Array(23 * 4), R = p.R; for (let b = 0; b < 23; b++) { const m = PARENT[b], L = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) L[i * 3 + j] = m < 0 || b === 1 ? R[b * 9 + i * 3 + j] : R[m * 9 + i] * R[b * 9 + j] + R[m * 9 + 3 + i] * R[b * 9 + 3 + j] + R[m * 9 + 6 + i] * R[b * 9 + 6 + j]; const q = quat(L); for (let k = 0; k < 4; k++) Q[b * 4 + k] = Math.round(q[k] * 32767); }
        r.q.push(Q); r.at.push(p.at[0], p.at[1], p.at[2], p.heading, p.P[3], p.P[4], p.P[5]); r.seen.push(p.hidden === true ? 0 : 1); r.last = f;
        for (const t of p.items ?? []) { if (t.off && !r.items.has(t)) continue; let i = r.items.get(t); if (!i) r.items.set(t, i = { mesh: C.mesh(t.mesh), bone: t.bone ?? 0, at: t.at ?? [0, 0, 0], dye: t.dye ?? null, worn: !!t.mesh.worn, on: [] }); if (!t.off) i.on.push(f); }
      }
      for (const l of G.e.lamps) { if (l === G.rim || l.fill) continue; let r = C.lamps.get(l); if (!r) C.lamps.set(l, r = { color: [...l.color], first: f, at: [], power: [] }); r.at.push(...l.at); r.power.push(l.power); }
      const c = G.camera; if (G.shots !== C.shot || !C.cam.length) { C.shot = G.shots; C.shots++; } C.cam.push([C.shots, G.shots ? 1 : 0, ...c.eye, ...c.at, c.fov]);
    };
  },
  mesh(m) { if (this.meshes.has(m)) return this.meshes.get(m).id; const s = m.src, o = { id: this.meshes.size, v: b64(s.v), i: b64(s.idx), wide: s.idx instanceof Uint32Array, worn: !!s.o.worn, look: s.o.look ?? null, paint: this.pic(s.o.paint), finish: this.pic(s.o.finish) }; this.meshes.set(m, o); return o.id; },
  pic(t) { if (!t?.src) return null; if (this.pics.has(t)) return this.pics.get(t).id; const c = document.createElement('canvas'), s = t.src; c.width = s.width; c.height = s.height; const x = c.getContext('2d'); s instanceof ImageData ? x.putImageData(s, 0, 0) : x.drawImage(s, 0, 0); const o = { id: this.pics.size, png: c.toDataURL('image/png').split(',')[1] }; this.pics.set(t, o); return o.id; },
  end() {
    const P = [...this.people.values()].map(r => { const q = new Int16Array(r.q.length * 92); r.q.forEach((x, i) => q.set(x, i * 92)); return { ...r, q: b64(q), at: b64(new Float32Array(r.at)), items: [...r.items.values()] }; });
    return { fps: this.fps, frames: this.f, ...this.where, cam: this.cam, lamps: [...this.lamps.values()], people: P, meshes: [...this.meshes.values()], pics: [...this.pics.values()] };
  },
};
const PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 3, 10, 11, 1, 13, 14, 1, 16, 17, 3, 19, 8, 11];
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const quat = m => { const t = m[0] + m[4] + m[8]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; } const l = Math.hypot(...q) || 1; return q.map(x => x / l); };
