// thin WebGL2 layer: context, programs, textures, targets
export let gl = null, caps = {};
// fixed texture units, so that programs never fight over bindings
export const UNIT = { uShad: 0, uAir: 1, uNoi: 2, uTC: 3, uTN: 4, uGm: 5, uLeaf: 6, uSC: 7, uSN: 8, uDome: 9, uDome2: 10, uRefl: 11, uWN: 12, uIA: 13, uIN: 14, uHm: 15, uA: 9, uB: 10, uC: 11, uD: 12, uVol: 6 };
export function initGL(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const f = gl.getExtension('EXT_color_buffer_float'), h = gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); const an = gl.getExtension('EXT_texture_filter_anisotropic'); caps.par = gl.getExtension('KHR_parallel_shader_compile');
  caps.aniso = an ? Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0; caps.anisoE = an && an.TEXTURE_MAX_ANISOTROPY_EXT; caps.half = !!(f || h); caps.hdr = f ? gl.R11F_G11F_B10F : gl.RGBA16F; caps.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const s = caps.half ? gl.getInternalformatParameter(gl.RENDERBUFFER, caps.hdr, gl.SAMPLES) : null; caps.samples = s && s.length ? Math.min(4, s[0]) : 0; return caps.half ? gl : null;
}
const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
const pending = [];
export function prog(name, head, vs, fs, defs = '') {
  const d = '#version 300 es\n' + defs.split(' ').filter(Boolean).map(x => '#define ' + x.replace('=', ' ') + '\n').join(''), p = gl.createProgram(), v = sh(gl.VERTEX_SHADER, d + '#define VS\n' + head + vs), f = sh(gl.FRAGMENT_SHADER, d + '#define FS\n' + head + fs); gl.attachShader(p, v); gl.attachShader(p, f);
  ['aP', 'aN', 'aU', 'aC', 'iA', 'iB', 'iC'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); const o = { p, v, f, name, u: null }; pending.push(o); return o;
}
export const ready = () => !caps.par || pending.every(o => o.u || gl.getProgramParameter(o.p, caps.par.COMPLETION_STATUS_KHR));
export function finish() { // look the uniforms up once everything is linked
  let bad = '';
  for (const o of pending.splice(0)) {
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { const L = gl.getShaderInfoLog(o.v) + '\n' + gl.getShaderInfoLog(o.f) + '\n' + gl.getProgramInfoLog(o.p); bad += 'shader ' + o.name + ': ' + L.trim().slice(0, 500) + '\n'; continue; }
    o.u = {}; gl.useProgram(o.p); const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i), k = a.name.replace(/\[0\]$/, ''), l = gl.getUniformLocation(o.p, a.name); if (!l) continue; o.u[k] = l; if (k in UNIT) gl.uniform1i(l, UNIT[k]); }
    const b = gl.getUniformBlockIndex(o.p, 'F'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(o.p, b, 0);
  } if (bad) throw new Error(bad);
}
export function bind(unit, target, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); }
export function tex(target, w, h, ifmt, fmt, type, data = null, { d = 0, lin = true, mips = false, wrap = gl.CLAMP_TO_EDGE, wrapS, aniso = false, levels } = {}) {
  const t = gl.createTexture(); bind(UNIT.uD, target, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); const L = levels || (mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1);
  if (d) { gl.texStorage3D(target, L, ifmt, w, h, d); if (data) gl.texSubImage3D(target, 0, 0, 0, 0, w, h, d, fmt, type, data); } else { gl.texStorage2D(target, L, ifmt, w, h); if (data) gl.texSubImage2D(target, 0, 0, 0, w, h, fmt, type, data); }
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, L > 1 ? (lin ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST) : lin ? gl.LINEAR : gl.NEAREST); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST); gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrapS || wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap); if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap);
  if (aniso && caps.aniso) gl.texParameterf(target, caps.anisoE, caps.aniso); if (mips && data) gl.generateMipmap(target); return t;
}
export function target(w, h, ifmt, { depth = false, lin = true } = {}) { // colour texture + optional depth renderbuffer
  const [fmt, type] = ifmt === gl.R11F_G11F_B10F ? [gl.RGB, gl.HALF_FLOAT] : ifmt === gl.RGBA16F ? [gl.RGBA, gl.HALF_FLOAT] : ifmt === gl.R8 ? [gl.RED, gl.UNSIGNED_BYTE] : [gl.RGBA, gl.UNSIGNED_BYTE];
  const o = { w, h, t: tex(gl.TEXTURE_2D, w, h, ifmt, fmt, type, null, { lin }), f: gl.createFramebuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0);
  if (depth) { o.d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, o.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.d); } return o;
}
export const freeTarget = o => { if (!o) return; gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); if (o.d) gl.deleteRenderbuffer(o.d); };
export const buf = (data, target = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };

// ---- small math (column-major 4x4)
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const persp = (fy, as, n, f) => { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
export const ortho = (x0, x1, y0, y1, n, f) => new Float32Array([2 / (x1 - x0), 0, 0, 0, 0, 2 / (y1 - y0), 0, 0, 0, 0, -2 / (f - n), 0, -(x1 + x0) / (x1 - x0), -(y1 + y0) / (y1 - y0), -(f + n) / (f - n), 1]);
export const look = (e, f, up) => { const z = norm(f).map(v => -v), x = norm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };
export const invert = m => { const o = new Float32Array(16), b = []; const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m; b[0] = a00 * a11 - a01 * a10; b[1] = a00 * a12 - a02 * a10; b[2] = a00 * a13 - a03 * a10; b[3] = a01 * a12 - a02 * a11; b[4] = a01 * a13 - a03 * a11; b[5] = a02 * a13 - a03 * a12; b[6] = a20 * a31 - a21 * a30; b[7] = a20 * a32 - a22 * a30; b[8] = a20 * a33 - a23 * a30; b[9] = a21 * a32 - a22 * a31; b[10] = a21 * a33 - a23 * a31; b[11] = a22 * a33 - a23 * a32; const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]); o[0] = (a11 * b[11] - a12 * b[10] + a13 * b[9]) * d; o[1] = (a02 * b[10] - a01 * b[11] - a03 * b[9]) * d; o[2] = (a31 * b[5] - a32 * b[4] + a33 * b[3]) * d; o[3] = (a22 * b[4] - a21 * b[5] - a23 * b[3]) * d; o[4] = (a12 * b[8] - a10 * b[11] - a13 * b[7]) * d; o[5] = (a00 * b[11] - a02 * b[8] + a03 * b[7]) * d; o[6] = (a32 * b[2] - a30 * b[5] - a33 * b[1]) * d; o[7] = (a20 * b[5] - a22 * b[2] + a23 * b[1]) * d; o[8] = (a10 * b[10] - a11 * b[8] + a13 * b[6]) * d; o[9] = (a01 * b[8] - a00 * b[10] - a03 * b[6]) * d; o[10] = (a30 * b[4] - a31 * b[2] + a33 * b[0]) * d; o[11] = (a21 * b[2] - a20 * b[4] - a23 * b[0]) * d; o[12] = (a11 * b[7] - a10 * b[9] - a12 * b[6]) * d; o[13] = (a00 * b[9] - a01 * b[7] + a02 * b[6]) * d; o[14] = (a31 * b[1] - a30 * b[3] - a32 * b[0]) * d; o[15] = (a20 * b[3] - a21 * b[1] + a22 * b[0]) * d; return o; };
// frustum planes from a view-projection matrix; test of a sphere
export const planes = m => [[3, 0, 1], [3, 0, -1], [3, 1, 1], [3, 1, -1], [3, 2, 1], [3, 2, -1]].map(([a, b, s]) => { const p = [0, 1, 2, 3].map(k => m[k * 4 + a] + s * m[k * 4 + b]), l = Math.hypot(p[0], p[1], p[2]); return p.map(v => v / l); });
export const inside = (P, x, y, z, r) => { for (let i = 0; i < 5; i++) { const p = P[i]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; } return true; };
