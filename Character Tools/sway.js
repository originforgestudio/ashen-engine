// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// Cloth and hair on a damped spring: they trail behind a person, swing past, and settle.
//
//   const sway = new Sway();
//   const [x, y, z] = sway.step(seconds, chestPosition);     // once a frame, in the units of the world
//
// Move every point of the cloth or hair by that much times how loose it is, from 0 at the seam or root to 1 at the free end.
// hair.py writes that number into the file as _SWAY.
export class Sway {
  constructor({ stiffness = 90, damping = 7.5, reach = .115, fast = 3.2, upright = .5 } = {}) {
    Object.assign(this, { stiffness, damping, reach, fast, upright });
    this.reset();
  }

  reset() {   // after a cut, or when somebody is put elsewhere
    this.offset = [0, 0, 0];
    this.speed = [0, 0, 0];
    this.last = null;
  }

  step(seconds, at) {
    if (!(seconds > 0)) return [...this.offset];
    const last = this.last ?? at, way = at.map((v, i) => (v - last[i]) / seconds), pace = Math.hypot(...way);
    this.last = [...at];
    if (!(pace < 12)) {   // nobody runs this fast: it was a jump to another place
      this.reset();
      this.last = [...at];
      return [0, 0, 0];
    }
    // the spring pulls towards a place behind the movement, at most fast * reach away
    const most = Math.min(1, this.fast / (pace || 1)) * this.reach;
    const time = Math.min(seconds, .2), parts = Math.max(1, Math.ceil(time * 90)), q = time / parts;
    for (let n = 0; n < parts; n++) for (let i = 0; i < 3; i++) {
      const to = -way[i] * most * (i === 1 ? this.upright : 1);   // y is up
      this.speed[i] += (this.stiffness * (to - this.offset[i]) - this.damping * this.speed[i]) * q;
      this.offset[i] += this.speed[i] * q;
    }
    return [...this.offset];
  }
}
