// the game around the picture: menu, loading, the walk itself, settings
import { Renderer, QUALITY } from './render.js'; import { loadRegion } from './world.js'; import { REGIONS, ORDER } from './mats.js'; import { Walker, Input } from './walk.js'; import { Sound } from './sound.js'; import { clamp, lerp } from './gl.js';

const $ = id => document.getElementById(id), body = document.body, wait = ms => new Promise(r => setTimeout(r, ms));
const phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 2 && /Macintosh/.test(navigator.userAgent));
const save = (() => { let d = {}; try { d = JSON.parse(localStorage.getItem('tropa') || '{}') || {}; } catch { } return { d, put(o) { Object.assign(d, o); try { localStorage.setItem('tropa', JSON.stringify(d)); } catch { } } }; })();
QUALITY.forEach((q, i) => { q.phone = phone; q.ground = phone ? [512, 512, 1024][i] : [512, 1024, 1024][i]; if (phone) q.dpr = [1.25, 1.6, 2][i]; });

const snd = new Sound(), cv = $('view'), R = new Renderer(cv, phone); let W = null, cur = null, qi = clamp(save.d.q ?? (phone ? 0 : 1), 0, 2) | 0, state = 0, busy = false, menu = true, engine = null, dead = false;
snd.musicOn = save.d.music ?? true; snd.soundOn = save.d.sound ?? true;

// ---------------------------------------------------------------- words on the screen
let tT = 0, tH = 0, tI = 0;
const toast = (s, ms = 2600) => { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(tT); tT = setTimeout(() => $('toast').classList.remove('on'), ms); };
const hint = (s, ms = 9000) => { clearTimeout(tH); if (!s) return $('hint').classList.remove('on'); $('hint').textContent = s; $('hint').classList.add('on'); tH = setTimeout(() => $('hint').classList.remove('on'), ms); };
const title = r => { const t = $('title'); t.children[0].textContent = r.title; t.children[1].textContent = r.line; t.classList.add('on'); clearTimeout(tI); tI = setTimeout(() => t.classList.remove('on'), 5200); };
const message = (h, p, b, f) => { const m = $('msg'); m.querySelector('b').textContent = h; m.querySelector('p').textContent = p; const k = m.querySelector('button'); k.textContent = b || ''; k.hidden = !b; k.onclick = () => { m.classList.remove('on'); f && f(); }; m.classList.add('on'); };

// ---------------------------------------------------------------- steering
const walker = new Walker({ step: (k, l) => snd.step(k, l), edge: () => toast('Дальше только ветер. Тропа зовёт обратно', 4200) });
const input = new Input($('pad'), !phone, {
  key(c) { snd.unlock(); if (busy || dead) return; const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(c); if (n >= 0) return go(ORDER[n]); if (c === 'Escape') { if (menu) { if (W) openMenu(false); } else openMenu(true); return; } if (menu) return; if (c === 'KeyT') nextTime(); if (c === 'KeyM') setMusic(!snd.musicOn, true); if (c === 'KeyG') setQuality((qi + 1) % 3); if (c === 'KeyH') body.classList.toggle('quiet'); },
  free() { if (!busy) openMenu(true); },
  touched() { body.classList.add('touch'); snd.unlock(); },
  joy(j, r) { const e = $('joy'), i = e.firstElementChild; if (!j) { e.classList.remove('on', 'run'); e.style.left = e.style.top = i.style.transform = ''; return; } const d = Math.hypot(j.x - j.ox, j.y - j.oy), k = Math.min(1, r / Math.max(d, 1)); e.style.setProperty('--d', r * 2 + 'px'); e.style.left = j.ox + 'px'; e.style.top = j.oy + 'px'; i.style.transform = `translate(${(j.x - j.ox) * k}px,${(j.y - j.oy) * k}px)`; e.classList.add('on'); e.classList.toggle('run', d > r * 1.2); },
});
if (phone) { body.classList.add('touch'); input.touch = true; }
const press = (id, f, up) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); snd.unlock(); if (busy || menu) return; try { b.setPointerCapture(e.pointerId); } catch { } f(b); }); if (up) for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => up(b)); };
press('bJump', () => { input.jump = true; }); press('bSit', () => { input.sit = true; }); press('bZoom', b => { input.zoom = 1; b.classList.add('on'); }, b => { input.zoom = 0; b.classList.remove('on'); });
press('bTime', () => nextTime()); press('bMusic', () => setMusic(!snd.musicOn, true)); press('bMenu', () => openMenu(true));
document.addEventListener('pointerlockchange', () => body.classList.toggle('lock', !!document.pointerLockElement));
for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault(), { passive: false });

// ---------------------------------------------------------------- menu
const cards = ORDER.map((r, i) => { const G = REGIONS[r], b = document.createElement('button'), im = new Image(), d = document.createElement('div'), n = document.createElement('b'), s = document.createElement('span'); im.src = `ui/card_${r}.webp`; im.alt = ''; im.draggable = false; n.textContent = G.title; s.textContent = G.sub; d.append(n, s); b.append(im, d); b.onclick = () => { snd.unlock(); go(r); }; b.onpointerenter = b.onfocus = () => back(r); $('cards').append(b); return { r, b, s }; });
const bgs = {}; function back(r) { if (bgs.now === r) return; bgs.now = r; if (!bgs[r]) { const i = new Image(); i.src = `ui/bg_${r}.webp`; i.alt = ''; $('bg').append(i); bgs[r] = i; } const i = bgs[r]; const on = () => { if (bgs.now === r) for (const k of ORDER) bgs[k] && bgs[k].classList.toggle('on', k === r); }; i.complete ? requestAnimationFrame(on) : i.onload = on; }
$('cards').addEventListener('scroll', () => { const m = innerWidth / 2; let d = 1e9, r = null; for (const c of cards) { const q = c.b.getBoundingClientRect(), e = Math.abs(q.left + q.width / 2 - m); if (e < d) { d = e; r = c.r; } } if (r && $('cards').scrollWidth > innerWidth + 8) back(r); }, { passive: true });
$('keys').innerHTML = (phone ? [['Левый палец', 'идти, дальше от центра быстрее'], ['Правый палец', 'смотреть вокруг'], ['Глаз', 'вглядеться вдаль']] : [['WASD', 'идти'], ['Shift', 'быстрее'], ['Пробел', 'прыжок'], ['C', 'присесть'], ['Правая кнопка мыши', 'вглядеться'], ['T', 'время суток'], ['M', 'музыка'], ['H', 'скрыть надписи'], ['Esc', 'меню']]).map(([a, b]) => `<em><b>${a}</b> ${b}</em>`).join(' ');
const names = ['Быстрая', 'Красивая', 'Максимальная']; names.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { snd.unlock(); setQuality(i); }; $('quality').append(b); });
const show = () => { [...$('quality').children].forEach((b, i) => b.setAttribute('aria-pressed', i === qi)); $('sMusic').setAttribute('aria-pressed', snd.musicOn); $('sSound').setAttribute('aria-pressed', snd.soundOn); $('bMusic').classList.toggle('mute', !snd.musicOn); cards.forEach(c => { const h = W && c.r === cur; c.b.classList.toggle('here', !!h); c.s.textContent = h ? 'продолжить прогулку' : REGIONS[c.r].sub; }); };
function setMusic(on, say) { snd.toggle('music', on); save.put({ music: on }); show(); if (say) toast(on ? 'Музыка играет' : 'Музыка выключена'); }
$('sMusic').onclick = () => { snd.unlock(); setMusic(!snd.musicOn); }; $('sSound').onclick = () => { snd.unlock(); snd.toggle('sound', !snd.soundOn); save.put({ sound: snd.soundOn }); show(); };
const de = document.documentElement, canFull = !!(de.requestFullscreen || de.webkitRequestFullscreen), full = () => document.fullscreenElement || document.webkitFullscreenElement;
const setFull = on => { try { const p = on ? (de.requestFullscreen ? de.requestFullscreen({ navigationUI: 'hide' }) : de.webkitRequestFullscreen()) : (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (p && p.catch) p.catch(() => { }); } catch { } };
if (!canFull) $('sFull').hidden = true; $('sFull').onclick = () => setFull(!full()); for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => $('sFull').setAttribute('aria-pressed', !!full()));
function openMenu(on) { if (menu === on) return; menu = on; body.classList.toggle('menu', on); input.live = !on; input.clear(); if (on) { body.classList.remove('quiet'); if (document.pointerLockElement) document.exitPointerLock(); show(); } else { input.catch(); $('pad').focus && document.activeElement && document.activeElement.blur(); } $('hud').setAttribute('aria-hidden', on); }

// ---------------------------------------------------------------- going somewhere
let lock = null; const awake = async () => { try { if (navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { } };
const loader = (r, f) => { const l = $('load'); if (r) { l.querySelector('b').textContent = REGIONS[r].title; l.querySelector('span').textContent = REGIONS[r].sub; l.querySelector('.pic').style.backgroundImage = `url(ui/bg_${r}.webp)`; } l.querySelector('u').style.transform = `scaleX(${f})`; };
async function fadeTo(v, ms) { const a = R.fade, t0 = performance.now(); for (;;) { const k = clamp((performance.now() - t0) / ms); R.fade = lerp(a, v, k); if (k >= 1) return; await wait(12); } }
let paused = true;
async function go(r) {
  if (busy || dead) return; if (W && r === cur) { if (menu) { openMenu(false); title(REGIONS[r]); } return; } busy = true; $('msg').classList.remove('on'); if (phone && canFull && !full()) setFull(true); awake(); loader(r, .02); $('load').classList.add('on'); snd.leave(); input.live = false; input.clear(); const t0 = performance.now();
  try {
    await wait(380); paused = true; R.fade = 0; if (W) { W.free(); W = null; } await engine; const w = await loadRegion(r, QUALITY[qi], f => loader(null, .03 + f * .8)); loader(null, .86); await wait(30); await R.enter(w); loader(null, .92); await wait(30); W = w; cur = r; state = r === save.d.r ? clamp(save.d.s | 0, 0, 3) : 0; await R.setState(state); loader(null, 1); walker.place(w); save.put({ r, s: state }); snd.region(r, w.J); snd.night(state === 3 ? 1 : 0); fps.reset(); paused = false; last = 0; body.classList.add('walked'); openMenu(false); menu = false; show(); await wait(120); $('load').classList.remove('on'); fadeTo(1, 1500); title(REGIONS[r]);
    if (!save.d.told || !phone && !document.pointerLockElement) { hint(phone ? 'Левый палец ведёт, правый смотрит вокруг' : 'Щёлкните по картинке и смотрите мышью, идти — WASD', 9000); save.put({ told: 1 }); }
    stats.load = Math.round(performance.now() - t0);
  } catch (e) { console.error(e); W = null; cur = null; $('load').classList.remove('on'); body.classList.remove('walked'); menu = false; openMenu(true); message('Не получилось открыть это место', /загрузил|fetch|network/i.test(e.message || '') ? 'Проверьте интернет и попробуйте ещё раз.' : 'Попробуйте ещё раз или выберите графику «Быстрая».', 'Попробовать ещё раз', () => go(r)); }
  busy = false;
}
async function nextTime() { if (busy || !W) return; busy = true; const n = (state + W.RG.dir) % 4; await fadeTo(0, 420); paused = true; await wait(20); state = n; await R.setState(n); snd.night(n === 3 ? 1 : 0); save.put({ s: n }); paused = false; last = 0; toast(W.RG.states[n].name); busy = false; fadeTo(1, 900); }
async function setQuality(i, why) {
  if (busy || dead) return; if (i === qi) return; busy = true; qi = i; save.put({ q: i }); show(); const w = W; if (w) await fadeTo(0, 300); paused = true; R.scale = 1; engine = (async () => { await engine; R.build(QUALITY[qi]); await R.init(); })(); if (w) toast(why || 'Графика: ' + names[i].toLowerCase(), 6000);
  try { await engine; if (w) { await R.enter(w); await R.setState(state); fps.reset(); paused = false; last = 0; fadeTo(1, 700); toast(why || 'Графика: ' + names[i].toLowerCase()); } } catch (e) { fail(e); } busy = false;
}

// ---------------------------------------------------------------- every frame
const stats = { fps: 0, load: 0, ms: 0 };
const fps = { // keeps the walk smooth: a slow device gets a softer picture first, then simpler graphics
  reset() { this.t = 0; this.n = 0; this.good = 0; this.hold = 1.2; this.bad = 0; },
  add(d) { if (d > .25) return; if (this.hold > 0) { this.hold -= d; return; } this.t += d; this.n++; if (this.t < 1.1) return; const f = stats.fps = this.n / this.t; this.t = this.n = 0; if (f < 41 && R.scale > .56) { R.scale = Math.max(.55, R.scale * clamp(Math.sqrt(f / 50), .74, .92)); this.top = R.scale; R.sized(); this.good = 0; this.hold = .4; } else if (f < 23 && R.scale <= .56 && qi > 0 && ++this.bad > 3) { this.bad = 0; setQuality(qi - 1, 'Графика упрощена, чтобы шлось плавно'); } else if (f > 57 && R.scale < 1) { if (++this.good > 5 * (this.raised || 1)) { this.raised = (this.raised || 1) * 2; R.scale = Math.min(1, R.scale * 1.1); R.sized(); this.good = 0; this.hold = .4; } } else this.good = 0; },
}; fps.reset();
let last = 0, clock = 0, odd = 0; const none = { f: 0, r: 0, run: 0, yaw: 0, pitch: 0, zoom: 0, jump: false, sit: false };
function tick(now) {
  requestAnimationFrame(tick); if (paused || !W || dead || document.hidden) { last = 0; return; } if (menu && !busy && (odd ^= 1)) return; const d = last ? (now - last) / 1000 : 1 / 60; last = now; if (!menu) fps.add(d); const dt = Math.min(d, .05); clock += dt; input.sens = lerp(1, .4, walker.zoomA);
  const cam = walker.step(dt, menu ? none : input.read(dt)); try { const a = performance.now(); R.frame(game.cam || cam, clock); stats.ms = lerp(stats.ms, performance.now() - a, .1); } catch (e) { fail(e); } snd.near(cam.x, cam.y, cam.yaw);
}
let rs = 0; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { if (R.scene && !dead) R.sized(); }, 140); });
document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden); last = 0; fps.hold = 1; if (!document.hidden && W) awake(); });
for (const n of ['pointerdown', 'keydown', 'touchend']) addEventListener(n, () => snd.unlock(), { passive: true });
function fail(e) { console.error(e); if (dead) return; dead = true; message('Картинка остановилась', 'Видеокарта устройства не справилась. Обновите страницу и выберите графику «Быстрая».', 'Обновить', () => location.reload()); }
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!dead) { save.put({ q: Math.max(0, qi - 1) }); fail(new Error('context lost')); } });

export const game = window.game = { R, get W() { return W; }, walker, input, snd, stats, go, nextTime, setQuality, openMenu, cam: null, get state() { return { cur, state, menu, busy, paused, qi, dead, scale: R.scale, fade: R.fade }; } };
back(ORDER.includes(save.d.r) ? save.d.r : 'japan'); show(); snd.menu();
if (innerHeight > innerWidth) { const c = cards.find(c => c.r === bgs.now); if (c) $('cards').scrollLeft = c.b.offsetLeft - (innerWidth - c.b.offsetWidth) / 2; }
if (!R.ok) { dead = true; message('Здесь прогулка не откроется', 'Браузер не умеет рисовать такую графику (нужен WebGL 2). Попробуйте свежий Chrome, Safari, Firefox или Edge.'); } else { R.build(QUALITY[qi]); engine = R.init(); engine.catch(fail); requestAnimationFrame(tick); }
