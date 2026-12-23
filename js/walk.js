// the one who walks: movement, collisions, head; and the ways to steer: keys, mouse, fingers
import { clamp, lerp } from './gl.js';

const EYE = 1.66, SIT = .92, WALK = 2.15, RUN = 5.2, EDGE = 445, DEEP = -1.2, ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Walker {
  constructor(on) { this.on = on; this.x = this.y = this.z = this.yaw = this.pitch = 0; this.reset(); }
  reset() { Object.assign(this, { vx: 0, vy: 0, vz: 0, air: 0, sit: false, sitA: 0, zoomA: 0, bob: 0, phase: 0, walked: 0, land: 0, landA: 0, clock: 0, ground: true, edge: 0, eye: null, kind: 0, sx: 0, sy: 0 }); }
  place(W) { this.reset(); this.W = W; let [x, y, yaw] = W.J.start; const [d, p] = W.near(x, y); if (d < 8 && d > 1.2) [x, y] = p; this.x = x; this.y = y; this.yaw = yaw; this.pitch = 0; this.z = W.floor(x, y, W.H(x, y) + .4)[0]; }
  can(x, y) { // [height of the floor, its kind], or null when we cannot stand there
    const W = this.W, z = this.z, f = W.floor(x, y, z), h = f[0]; if (h - z > .5 && this.ground) return null; if (h - z > .25 && !this.ground) return null;
    if (!f[1]) { if (h < DEEP && h < z) return null; if (h > z + .004) { const e = .35, gx = W.H(x + e, y) - W.H(x - e, y), gy = W.H(x, y + e) - W.H(x, y - e); if (Math.hypot(gx, gy) / (2 * e) > 1.2) return null; } }
    return W.blocked(x, y, Math.max(z, h)) ? null : f;
  }
  move(dx, dy) { // straight on, or sliding along whatever is in the way
    const d = Math.hypot(dx, dy); if (d < 1e-6) return true; if (this.W.blocked(this.x, this.y, this.z)) { const c = this.W.blocked(this.x, this.y, this.z); if (Array.isArray(c)) { const n = Math.hypot(this.x - c[0], this.y - c[1]) || 1; this.x += (this.x - c[0]) / n * .03; this.y += (this.y - c[1]) / n * .03; } else { this.x += dx; this.y += dy; return true; } }
    for (const a of [0, .3, -.3, .6, -.6, .9, -.9, 1.2, -1.2, 1.45, -1.45]) { const k = Math.cos(a), c = k * k, s = Math.sin(a) * k, x = this.x + dx * c - dy * s, y = this.y + dx * s + dy * c; if (this.can(x, y)) { this.x = x; this.y = y; return true; } }
    return false;
  }
  step(dt, I) {
    const W = this.W; this.clock += dt; this.yaw += I.yaw; this.pitch = clamp(this.pitch + I.pitch, -1.45, 1.45); if (this.yaw > Math.PI) this.yaw -= 2 * Math.PI; if (this.yaw < -Math.PI) this.yaw += 2 * Math.PI;
    let f = I.f, r = I.r, m = Math.hypot(f, r); if (m > 1) { f /= m; r /= m; m = 1; } if (m > .05 || I.jump) this.sit = false; if (I.sit) this.sit = !this.sit;
    const wet = clamp((-.02 - this.z) / 1.15), sp = lerp(WALK, RUN, I.run) * (1 - wet * .55), c = Math.cos(this.yaw), s = Math.sin(this.yaw); let tx = (c * f + s * r) * sp, ty = (s * f - c * r) * sp;
    const far = Math.max(Math.abs(this.x), Math.abs(this.y)); this.edge -= dt; if (far > EDGE) { const k = clamp((far - EDGE) / 4, 0, 1.6) * sp, l = Math.hypot(this.x, this.y); tx -= this.x / l * k; ty -= this.y / l * k; if (far > EDGE + 1 && this.edge < 0) { this.edge = 14; this.on.edge(); } }
    this.vx = ease(this.vx, tx, this.ground ? 9 : 2, dt); this.vy = ease(this.vy, ty, this.ground ? 9 : 2, dt);
    const ox = this.x, oy = this.y, n = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vy) * dt / .1)); for (let i = 0; i < n; i++) if (!this.move(this.vx * dt / n, this.vy * dt / n)) { this.vx *= .5; this.vy *= .5; break; }
    const sx = this.x - ox, sy = this.y - oy, real = Math.min(7, Math.hypot(sx, sy) / Math.max(dt, 1e-4)); let [h, kind] = W.floor(this.x, this.y, this.z); this.kind = kind;
    if (this.ground && I.jump) { this.ground = false; this.vz = 4.1; this.air = 0; }
    if (this.ground) { if (h < this.z - .55) { this.ground = false; this.vz = 0; this.air = 0; } else this.z = h; } else { this.air += dt; this.vz -= 11 * dt; this.z += this.vz * dt; if (this.z <= h && this.vz <= 0) { this.z = h; this.ground = true; if (this.air > .25) { this.land = Math.min(1, -this.vz / 6); this.foot(1.25); } } }
    // head
    const go = clamp(real / WALK, 0, 1.6); if (this.ground) { const L = lerp(1.04, 1.75, clamp((real - WALK) / (RUN - WALK))); this.walked += real * dt; this.phase += real * dt / L; if (this.walked > L) { this.walked = 0; this.foot(real > 3.4 ? 1.15 : 1); } }
    this.land = ease(this.land, 0, 7, dt); this.landA = ease(this.landA, this.land, 16, dt); this.sitA = ease(this.sitA, this.sit ? 1 : 0, 2.4, dt); this.bob = ease(this.bob, this.ground ? go : 0, 5, dt); this.zoomA = ease(this.zoomA, I.zoom, 4, dt);
    this.eye = this.eye === null || Math.abs(this.eye - this.z) > 3 ? this.z : ease(this.eye, this.z, this.ground ? 13 : 40, dt);
    const p = this.phase * Math.PI, side = Math.sin(p) * .013 * this.bob, up = Math.sin(p * 2) * .015 * this.bob + Math.sin(this.clock * 1.25) * .0045;
    return { x: this.x + Math.sin(this.yaw) * side, y: this.y - Math.cos(this.yaw) * side, z: this.eye + lerp(EYE, SIT, this.sitA) + up - this.landA * .11, yaw: this.yaw, pitch: this.pitch, zoom: lerp(1, .36, this.zoomA) };
  }
  foot(loud) { const W = this.W, G = W.RG; let k; if (this.kind === 1) k = 'stone'; else if (this.kind === 2) k = 'wood'; else if (this.z < -.06) k = 'water'; else if (W.mask(this.x, this.y, 2) > .5) k = G.third; else if (W.mask(this.x, this.y, 1) > .6) k = G.step === 'sand' ? 'sand' : 'stone'; else k = W.near(this.x, this.y)[0] < 1.9 ? G.path : G.step; this.on.step(k, loud); }
}

export class Input {
  constructor(pad, canLock, on) {
    this.k = new Set(); this.dx = this.dy = 0; this.sx = this.sy = 0; this.jump = this.sit = false; this.runA = 0; this.zoom = 0; this.joy = null; this.view = null; this.drag = null; this.pad = pad; this.on = on; this.live = false; this.touch = false;
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.repeat) { if (this.live && e.code === 'Space') e.preventDefault(); return; } this.k.add(e.code); if (this.live && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault(); if (this.live) { if (e.code === 'Space') this.jump = true; if (e.code === 'KeyC') this.sit = true; } on.key(e.code, e); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.clear()); addEventListener('contextmenu', e => { if (this.live || e.target.closest('#pad')) e.preventDefault(); });
    // mouse: looks around while it is caught by the page; where that is not allowed, by dragging
    const locked = () => document.pointerLockElement === pad; this.locked = locked; document.addEventListener('pointerlockchange', () => { if (!locked()) { this.zoom = 0; if (this.was && this.live) on.free(); } this.was = locked(); });
    document.addEventListener('mousemove', e => { if (!this.live || (!locked() && !this.drag)) return; const x = e.movementX, y = e.movementY; if (Math.abs(x) > 350 || Math.abs(y) > 350) return; const s = .0021 * this.sens; this.dx -= x * s; this.dy -= y * s; });
    this.catch = () => { if (!canLock || this.touch || locked()) return; try { const p = pad.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch { } };
    pad.addEventListener('pointerdown', e => { if (!this.live) return; e.preventDefault(); if (e.pointerType === 'mouse') { if (e.button === 2) this.zoom = 1; else { this.drag = true; this.catch(); } return; } this.finger(e); });
    addEventListener('mouseup', e => { if (e.button === 2) this.zoom = 0; else this.drag = null; });
    pad.addEventListener('pointermove', e => { const j = this.joy, v = this.view; if (j && e.pointerId === j.id) { j.x = e.clientX; j.y = e.clientY; const R = this.radius, dx = j.x - j.ox, dy = j.y - j.oy, d = Math.hypot(dx, dy), m = R * 1.45; if (d > m) { j.ox += dx * (1 - m / d); j.oy += dy * (1 - m / d); } on.joy(j, R); } else if (v && e.pointerId === v.id) { const s = .0048 * this.sens * clamp(620 / Math.min(innerWidth, innerHeight), .8, 1.5); this.dx -= (e.clientX - v.x) * s; this.dy -= (e.clientY - v.y) * s; v.x = e.clientX; v.y = e.clientY; } });
    const up = e => { if (this.joy && e.pointerId === this.joy.id) { this.joy = null; on.joy(null); } if (this.view && e.pointerId === this.view.id) this.view = null; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, up);
  }
  get radius() { return clamp(Math.min(innerWidth, innerHeight) * .15, 46, 74); }
  finger(e) { this.touch = true; try { this.pad.setPointerCapture(e.pointerId); } catch { } if (e.clientX < innerWidth * .46 && !this.joy) { this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }; this.on.joy(this.joy, this.radius); } else if (!this.view) this.view = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.on.touched(); }
  clear() { this.k.clear(); this.joy = this.view = this.drag = null; this.zoom = 0; this.dx = this.dy = this.sx = this.sy = 0; this.jump = this.sit = false; this.on.joy(null); }
  sens = 1;
  read(dt) { // what the walker should do in this frame
    const K = this.k, h = (...c) => c.some(x => K.has(x)) ? 1 : 0; let f = h('KeyW', 'ArrowUp') - h('KeyS', 'ArrowDown'), r = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'), run = h('ShiftLeft', 'ShiftRight'); const j = this.joy; if (j) { const R = this.radius, x = (j.x - j.ox) / R, y = (j.oy - j.y) / R, d = Math.hypot(x, y); if (d > .12) { const m = Math.min(1, (d - .12) / .8) / d; r += x * m; f += y * m; } if (d > 1.2) run = 1; }
    this.runA = ease(this.runA, run, 2.6, dt); const q = 1 - Math.exp(-dt * (this.touch ? 22 : 45)); this.sx += this.dx; this.sy += this.dy; this.dx = this.dy = 0; const yaw = this.sx * q, pitch = this.sy * q; this.sx -= yaw; this.sy -= pitch; const o = { f, r, run: this.runA, yaw, pitch, zoom: this.zoom, jump: this.jump, sit: this.sit }; this.jump = this.sit = false; return o;
  }
}
