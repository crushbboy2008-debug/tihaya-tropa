// music, the sound of the place, water and footsteps (Web Audio)
import { getBytes, V } from './world.js';
import { clamp } from './gl.js';

const FILES = { menu: 'mus_menu' };
const VOL = { music: .62, place: .55, water: .8, step: .17 };
// footsteps are felt more than heard: [loudness, where the brightness ends (Hz)] for every ground
const SOFT = { grass: [1, 1250], dirt: [1, 1000], sand: [.95, 1100], stone: [.9, 850], wood: [.85, 800], snow: [.95, 1300], water: [.68, 1400] };

class Track { // one sound that goes on forever: the next copy starts over the end of the last one
  constructor(S, name, vol, { over = 3, gap = 0 } = {}) { Object.assign(this, { S, name, vol, over, gap, next: -1, live: [], dead: false }); this.g = S.ctx.createGain(); this.g.gain.value = 0; this.pan = S.ctx.createStereoPanner ? S.ctx.createStereoPanner() : null; if (this.pan) { this.g.connect(this.pan); this.out = this.pan; } else this.out = this.g; }
  async start(bus, sec = 3) { this.out.connect(bus); const b = await this.S.buffer(this.name); if (this.dead || !b) return; this.b = b; this.next = this.S.ctx.currentTime + .05; this.to(this.vol, sec); this.tick(); }
  to(v, sec) { const p = this.g.gain, t = this.S.ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + sec); }
  tick() {
    const c = this.S.ctx, t = c.currentTime; if (!this.b || this.dead || this.next < 0 || this.next > t + 1) return;
    const s = c.createBufferSource(), e = c.createGain(), d = this.b.duration, o = Math.min(this.over, d / 3), a = Math.max(this.next, t); s.buffer = this.b; s.connect(e); e.connect(this.g);
    if (o > 0) { e.gain.setValueAtTime(this.live.length || this.again ? 0 : 1, a); e.gain.linearRampToValueAtTime(1, a + o); e.gain.setValueAtTime(1, a + d - o); e.gain.linearRampToValueAtTime(0, a + d); }
    s.start(a); s.onended = () => { this.live = this.live.filter(x => x !== s); e.disconnect(); }; this.live.push(s); this.again = true; this.next = a + d - o + this.gap;
  }
  stop(sec = 2) { this.dead = true; this.to(0, sec); setTimeout(() => { for (const s of this.live) try { s.stop(); } catch { } this.out.disconnect(); this.b = null; }, sec * 1000 + 200); }
}

export class Sound {
  constructor() { this.ctx = null; this.cache = new Map(); this.tracks = {}; this.water = []; this.steps = {}; this.musicOn = true; this.soundOn = true; this.k = -1; }
  unlock() { // browsers let a page make sounds only after a tap or a key
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C(); try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
      const m = this.ctx.createDynamicsCompressor(); m.threshold.value = -9; m.ratio.value = 5; m.connect(this.ctx.destination); this.music = this.ctx.createGain(); this.fx = this.ctx.createGain(); this.music.gain.value = this.musicOn ? 1 : 0; this.fx.gain.value = this.soundOn ? 1 : 0; this.music.connect(m); this.fx.connect(m);
      setInterval(() => { for (const t of [...Object.values(this.tracks), ...this.water.map(w => w.t)]) t && t.tick(); }, 250);
      for (const f of this.wait || []) f(); this.wait = null;
    }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => { });
  }
  when(f) { if (this.ctx) f(); else (this.wait || (this.wait = [])).push(f); }
  sleep(on) { if (!this.ctx) return; if (on) this.ctx.suspend().catch(() => { }); else this.ctx.resume().catch(() => { }); }
  async buffer(name) { // only what is playing now stays in memory
    if (this.cache.has(name)) return this.cache.get(name); const p = (async () => { try { const b = await getBytes(`audio/${name}.mp3?v=${V}`); return await new Promise((ok, no) => { const r = this.ctx.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ok, no); if (r && r.catch) r.catch(no); }); } catch (e) { console.warn('sound', name, e.message || e); this.cache.delete(name); return null; } })(); this.cache.set(name, p); return p;
  }
  forget(keep) { for (const k of [...this.cache.keys()]) if (/^(mus|amb)_/.test(k) && !keep.includes(k)) this.cache.delete(k); }
  set(which, name, vol, bus, o, sec) { const T = this.tracks, old = T[which]; if (old && old.name === name) return old; if (old) old.stop(2.2); T[which] = null; if (!name) return null; const t = T[which] = new Track(this, name, vol, o); t.start(bus, sec); return t; }
  menu() { this.when(() => { this.set('music', FILES.menu, VOL.music, this.music, { over: 0, gap: 7 }, 3); this.forget([FILES.menu]); }); }
  region(name, J) {
    this.wait = null; this.when(() => { this.forget(['mus_' + name, 'amb_' + name, 'amb_night']); this.set('music', 'mus_' + name, VOL.music, this.music, { over: 0, gap: 9 }, 5); this.set('day', 'amb_' + name, 0, this.fx, {}, 3); for (const w of this.water) w.t.stop(1.5); this.water = J.sounds.map(s => { const t = new Track(this, s.n, 0, { over: 2 }); t.start(this.fx, .1); return { ...s, t }; }); this.k = -1; });
  }
  leave() { if (!this.ctx) return; for (const k of ['music', 'day', 'night']) this.set(k, null); for (const w of this.water) w.t.stop(1.2); this.water = []; }
  night(v) { if (!this.ctx || this.k === v) return; this.k = v; const T = this.tracks, base = VOL.place; if (T.day) { T.day.vol = base * (v ? .25 : 1); T.day.to(T.day.vol, 3); } if (v && !T.night) this.set('night', 'amb_night', base, this.fx, {}, 3); else if (!v && T.night) this.set('night', null); }
  near(x, y, yaw) { // water sounds louder when we come closer, from the side where it is
    if (!this.ctx) return; const t = this.ctx.currentTime; for (const w of this.water) { const dx = w.p[0] - x, dy = w.p[1] - y, d = Math.hypot(dx, dy), v = Math.pow(clamp(1 - d / w.r), 1.7) * w.v * VOL.water; w.t.vol = v; w.t.g.gain.setTargetAtTime(v, t, .25); if (w.t.pan) w.t.pan.pan.setTargetAtTime(clamp((Math.sin(yaw) * dx - Math.cos(yaw) * dy) / Math.max(d, 4), -1, 1) * .6, t, .2); }
  }
  async step(kind, loud = 1) {
    if (!this.ctx || !this.soundOn || this.ctx.state !== 'running') return; const b = await this.buffer('step_' + kind); if (!b) return; let i = Math.floor(Math.random() * 6); if (i === this.lastStep) i = (i + 1) % 6; this.lastStep = i;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), t = c.currentTime + .005, [q, f] = SOFT[kind] || SOFT.dirt, v = VOL.step * q * loud * (.72 + Math.random() * .38);
    s.buffer = b; s.playbackRate.value = .88 + Math.random() * .12; lp.type = 'lowpass'; lp.Q.value = -3; lp.frequency.value = f * (.85 + Math.random() * .3); hp.type = 'highpass'; hp.Q.value = -3; hp.frequency.value = 110; // no hiss, no thump
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .035); g.gain.setValueAtTime(v, t + .16); g.gain.linearRampToValueAtTime(0, t + .43); s.connect(lp); lp.connect(hp); hp.connect(g); g.connect(this.fx); s.start(t, i * .5, .46);
  }
  toggle(which, on) { this[which + 'On'] = on; const g = this[which === 'music' ? 'music' : 'fx']; if (g && g.gain) { const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(on ? 1 : 0, t, .35); } }
}
