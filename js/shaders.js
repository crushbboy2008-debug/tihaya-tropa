// GLSL.  world space: metres, x east, y north, z up
export const HEAD = `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DArrayShadow; precision highp sampler3D;
layout(std140) uniform F { mat4 uVP; mat4 uSM[3]; vec4 uCam; vec4 uSun; vec4 uSunC; vec4 uSH[9]; vec4 uFog; vec4 uW4; vec4 uSplit; vec4 uWind; vec4 uScr; vec4 uMisc; vec4 uLP[6]; vec4 uLQ[6]; };
// uCam xyz, time | uSun direction to the light, night | uSunC colour, shaft strength | uFog density, falloff, air, - | uW4 weights of the four day states | uSplit cascade ends, 1/size | uScr size, tan(fov/2), aspect | uMisc lamps, clip below water, cascades, -
#define sat(x) clamp(x, 0., 1.)
const float PI = 3.14159265;
`;
// shared lighting for everything drawn in the world
const LIGHT = `
uniform highp sampler2DArrayShadow uShad; uniform sampler2D uAir, uNoi;
vec3 ambient(vec3 n) { return max(vec3(0.), uSH[0].rgb + uSH[1].rgb * n.y + uSH[2].rgb * n.z + uSH[3].rgb * n.x + uSH[4].rgb * n.x * n.y + uSH[5].rgb * n.y * n.z + uSH[6].rgb * (3. * n.z * n.z - 1.) + uSH[7].rgb * n.x * n.z + uSH[8].rgb * (n.x * n.x - n.y * n.y)); }
float cas(int c, vec3 P) { vec3 q = (uSM[c] * vec4(P, 1.)).xyz * .5 + .5; if (q.z > 1. || any(lessThan(q.xy, vec2(.002))) || any(greaterThan(q.xy, vec2(.998)))) return 1.; float t = uSplit.w, l = float(c), s = 0.;
#if TAPS > 4
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uShad, vec4(q.xy + vec2(x, y) * t * 1.1, l, q.z)); return s / 9.;
#else
  s += texture(uShad, vec4(q.xy + vec2(-.4, .9) * t, l, q.z)); s += texture(uShad, vec4(q.xy + vec2(.9, .4) * t, l, q.z)); s += texture(uShad, vec4(q.xy + vec2(.4, -.9) * t, l, q.z)); s += texture(uShad, vec4(q.xy + vec2(-.9, -.4) * t, l, q.z)); return s * .25;
#endif
}
float shadow(vec3 P, vec3 N, float d) { // three cascades with a soft hand-over; beyond them only the baked horizon counts
  float g = 1. - sat(dot(N, uSun.xyz)); if (d < uSplit.x) { float a = cas(0, P + N * (.02 + .05 * g)), f = smoothstep(uSplit.x * .82, uSplit.x, d); return f > 0. ? mix(a, cas(1, P + N * (.06 + .16 * g)), f) : a; }
  if (d < uSplit.y) { float a = cas(1, P + N * (.06 + .16 * g)), f = smoothstep(uSplit.y * .85, uSplit.y, d); return f > 0. ? mix(a, cas(2, P + N * (.2 + .5 * g)), f) : a; }
  if (d < uSplit.z) return mix(cas(2, P + N * (.2 + .5 * g)), 1., smoothstep(uSplit.z * .8, uSplit.z, d)); return 1.; }
vec3 lamps(vec3 P, vec3 N, float wrap) { vec3 s = vec3(0.); int n = int(uMisc.x); for (int i = 0; i < n; i++) { vec3 d = uLP[i].xyz - P; float q = dot(d, d), r = uLP[i].w, a = sat(1. - q * q / (r * r * r * r)); s += uLQ[i].rgb * a * a / (q + .35) * sat((dot(N, d) / sqrt(q + .001) + wrap) / (1. + wrap)); } return s; }
vec3 airAt(vec3 d, float lod) { d.z = max(d.z, .012); return textureLod(uAir, vec2(atan(d.y, d.x) * .15915494 + .5, asin(clamp(d.z, -1., 1.)) * .31830989 + .5), lod).rgb; }
vec4 fogAt(vec3 P) { vec3 d = P - uCam.xyz; float L = length(d); d /= L; float k = uFog.y, z = k * d.z * L, f = uFog.x * exp(-k * max(uCam.z, 0.)) * L * (abs(z) > 1e-3 ? (1. - exp(-z)) / z : 1.) + L * uFog.z; return vec4(airAt(d, 2.5), exp(-f)); }
vec3 fogged(vec3 c, vec3 P) { vec4 f = fogAt(P); return c * f.a + f.rgb * (1. - f.a); }
vec3 desat(vec3 c, float s) { float l = dot(c, vec3(.3, .59, .11)); return max(vec3(0.), mix(vec3(l), c, s)); }
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d); }
// backlit thin leaves and blades: wrapped front light, light that comes through, and the glow towards the sun
vec3 leafLight(vec3 c, vec3 sub, vec3 N, vec3 V, vec3 P, float ao, float sh) { float nl = dot(N, uSun.xyz), vl = sat(-dot(V, uSun.xyz)); vec3 s = c * sat((nl + .25) / 1.25) + sub * (sat((-nl + .5) / 1.5) * .55 + pow(vl, 5.) * 1.1); return s * uSunC.rgb * sh + (c + sub * .25) * (ambient(N) * ao + lamps(P, N, .6)); }
`;
export const WIND = `
vec3 wind(vec3 P, float W, float ph, float sway, float flut) { float T = uCam.w; vec2 D = vec2(.853, .522); float g = sin(dot(P.xy, D) * .11 - T * .95) * .5 + .5; g = g * g * .75 + .25 * (sin(dot(P.xy, vec2(-.3, .9)) * .31 - T * 1.7) * .5 + .5); float w = W * W; ph *= 6.283; vec3 s = vec3(D, -.18) * (.35 + g) * w * sway; return s + vec3(sin(T * 3.7 + ph + P.x * 1.3), sin(T * 4.3 + ph * 1.7 + P.y * 1.5), sin(T * 5.1 + ph * 2.3)) * flut * W * (.3 + g); }
`;
export const FULL = `out vec2 vU; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vU = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

// ------------------------------------------------------------------ sky: atmosphere, clouds, stars
const ATMO = `
uniform vec3 uL; uniform vec4 uAt; // light direction | intensity, mie amount, base glow, -
const float RG = 6360e3, RT = 6440e3; const vec3 BR = vec3(5.8, 13.56, 33.1) * 1e-6, BO = vec3(.65, 1.881, .085) * 1e-6;
float far(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c; return q < 0. ? -1. : -b + sqrt(q); }
vec2 dens(float h) { return vec2(exp(-h / 8000.), exp(-h / 1200.)); }
vec3 ext(vec2 d) { return BR * d.x + BO * d.x + 4.4e-6 * uAt.y * d.y; }
vec3 toSun(vec3 p, vec3 l) { float t = far(p, l, RT), g = dot(p, l), hh = dot(p, p) - g * g; if (g < 0. && hh < RG * RG * .99985) return vec3(0.); vec2 s = vec2(0.); for (int i = 0; i < 8; i++) { float a = (float(i) + .5) / 8.; s += dens(length(p + l * t * a * a) - RG) * 2. * a / 8.; } return exp(-ext(s * t)); }
vec3 sky(vec3 d) { d.z = max(d.z, .004); d = normalize(d); vec3 o = vec3(0., 0., RG + 60.); float T = far(o, d, RT), mu = dot(d, uL), g = .78; float pr = .0596831 * (1. + mu * mu), pm = .1193662 * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5)); vec2 od = vec2(0.); vec3 s = vec3(0.); float t0 = 0.;
  for (int i = 0; i < 30; i++) { float a = float(i + 1) / 30., t = T * a * a, dt = t - t0; vec3 p = o + d * (t0 + dt * .5); vec2 q = dens(length(p) - RG); od += q * dt; vec3 tr = exp(-ext(od)), l = toSun(p, uL); s += tr * dt * (l * (BR * q.x * pr + 4e-6 * uAt.y * q.y * pm) + (BR * q.x + 4e-6 * uAt.y * q.y) * (.012 + .05 * l)); t0 = t; } return s * uAt.x + uAt.z * vec3(.35, .55, 1.); }
`;
export const AIR = { vs: FULL, fs: ATMO + `in vec2 vU; out vec4 o; void main() { float a = (vU.x - .5) * 6.2831853, e = (vU.y - .5) * PI; o = vec4(sky(vec3(cos(e) * cos(a), cos(e) * sin(a), sin(e))), 1.); }` };
// clouds are marched once per day state into a dome texture, strip by strip
export const DOME = { vs: FULL, fs: `uniform sampler2D uAir; uniform sampler3D uD; uniform vec4 uCl; uniform vec3 uCc;` + ATMO + `in vec2 vU; out vec4 o; // uCl: coverage, seed, amount of sun, ambient
float hg(float m, float g) { return .0795775 * (1. - g * g) / pow(1. + g * g - 2. * g * m, 1.5); }
const float C0 = 1500., C1 = 3300.;
float den(vec3 p, float h, bool fine) { vec2 w = p.xy + uCl.y * vec2(3100., 1700.); float cov = textureLod(uD, vec3(w / 21000., .37), 0.).r * .65 + textureLod(uD, vec3(w / 9000., .71), 0.).r * .35; cov = sat((cov - .5) * 2.4 + uCl.x); float pr = smoothstep(0., .1, h) * smoothstep(1., .25 + .3 * cov, h); float b = textureLod(uD, vec3(w, p.z * 1.25) / 4300., 0.).r; float d = sat((b * pr - (1. - cov)) / max(cov, .05)); if (fine && d > 0.) { float e = textureLod(uD, vec3(w, p.z) / 1150., 0.).g * .65 + textureLod(uD, vec3(w, p.z) / 420., 0.).g * .35; d = sat(d - (1. - e) * .42 * (1. - d * .6)); } return d; }
void main() { float a = (vU.x - .5) * 6.2831853, e = vU.y * vU.y * PI * .5; vec3 d = vec3(cos(e) * cos(a), cos(e) * sin(a), sin(e)); vec3 bg = textureLod(uAir, vec2(vU.x, e * .31830989 + .5), 0.).rgb; float T = 1.; vec3 c = vec3(0.);
  if (e > .012) { vec3 O = vec3(0., 0., RG); float t0 = far(O, d, RG + C0), t1 = far(O, d, RG + C1), mu = dot(d, uL), ph = mix(hg(mu, .66), hg(mu, -.15), .5) * 4.2 + .32; t1 = min(t1, t0 + 9000.); float n = float(STEPS), dt = (t1 - t0) / n, j = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); float dist = 0., w = 0.;
    for (float i = 0.; i < n; i++) { float t = t0 + (i + j) * dt; vec3 p = d * t; float h = (length(p + O) - RG - C0) / (C1 - C0); float q = den(p, h, true); if (q > .004) { float s = 0., st = 90.; vec3 l = p; for (int k = 0; k < 5; k++) { l += uL * st; float hh = (length(l + O) - RG - C0) / (C1 - C0); if (hh > 1.) break; s += den(l, hh, k < 2) * st; st *= 1.7; } float be = exp(-s * .011) * .72 + exp(-s * .0022) * .28, pw = 1. - .55 * exp(-q * 5.); vec3 L = uCc * (be * pw * ph * uCl.z) + textureLod(uAir, vec2(vU.x, .92), 3.).rgb * (.45 + .75 * h) * uCl.w; float x = exp(-q * dt * .013); c += T * (1. - x) * L; dist += T * (1. - x) * t; w += T * (1. - x); T *= x; if (T < .015) break; } }
    if (w > 0.) { float f = exp(-pow(dist / w / 26000., 1.3)); c = mix(bg * w, c, f); } }
  o = vec4(bg * T + c, 1. - T); }` };
export const SKY = { vs: `out vec3 vD; uniform mat4 uIV; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vec4 q = uIV * vec4(p, 1., 1.); vD = q.xyz / q.w - uCam.xyz; gl_Position = vec4(p, .9999999, 1.); }`, fs: LIGHT + `in vec3 vD; out vec4 o; uniform sampler2D uDome, uDome2; uniform vec4 uMix; uniform vec3 uDisc; // uMix.x dome blend, y stars, z disc size, w moon
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 stars(vec3 d) { vec3 a = abs(d); vec2 u; float f; if (a.z > a.x && a.z > a.y) { u = d.xy / a.z; f = 1.; } else if (a.x > a.y) { u = d.yz / a.x; f = 2. + sign(d.x); } else { u = d.xz / a.y; f = 5. + sign(d.y); } vec3 s = vec3(0.); for (int i = 0; i < 3; i++) { float k = 34. * (float(i) * .9 + 1.); vec2 p = u * k + f * 31.7 + float(i) * 17., c = floor(p), q = fract(p) - .5; float r = h2(c); vec2 j = vec2(h2(c + 3.3), h2(c + 7.1)) - .5; float b = pow(h2(c + 1.7), 9.) * 5. + .12, l = length(q - j * .7); s += smoothstep(.1, 0., l) * step(.45, r) * b * (.75 + .25 * sin(uCam.w * (2. + r * 4.) + r * 90.)) * mix(vec3(1., .82, .66), vec3(.7, .82, 1.), h2(c + 5.5)); } float m = exp(-pow(dot(d, normalize(vec3(.55, -.6, .5))) * 4.2, 2.)); vec2 z = d.xy * .62 + d.z * .4; return s + m * texture(uNoi, z * .8).r * texture(uNoi, z * 2.3).g * vec3(.5, .55, .75) * .45; }
vec3 shoot(vec3 d) { vec3 s = vec3(0.); for (int i = 0; i < 2; i++) { float ti = uCam.w / 8. + float(i) * .53, id = floor(ti), f = fract(ti) * 8. / .85; if (f > 1.) continue; float a = h2(vec2(id, 3.1 + float(i))) * 6.2832, e = .45 + .5 * h2(vec2(id, 9.7)); vec3 p = vec3(cos(e) * cos(a), cos(e) * sin(a), sin(e)), q = normalize(cross(p, vec3(h2(vec2(id, 1.3)) - .5, h2(vec2(id, 5.9)) - .5, .4))); float u = dot(d, q), v = dot(d, cross(p, q)), hd = f * .4, l = smoothstep(hd - .17, hd, u) * step(u, hd); s += vec3(.85, .93, 1.) * l * l * smoothstep(.0021, .0003, abs(v)) * sin(f * PI) * step(0., dot(d, p)); } return s; }
void main() { vec3 d = normalize(vD); float e = asin(clamp(d.z, -1., 1.)); vec2 u = vec2(atan(d.y, d.x) * .15915494 + .5, sqrt(max(e, 0.) / (PI * .5))); vec4 a = textureLod(uDome, u, 0.); if (uMix.x > 0.) a = mix(a, textureLod(uDome2, u, 0.), uMix.x); vec3 c = a.rgb; float cl = 1. - a.a, m = dot(d, uSun.xyz); float hz = smoothstep(-.004, .02, d.z);
  if (uMix.y > 0.) c += (stars(d) + shoot(d) * 9.) * uMix.y * cl * smoothstep(0., .22, d.z); float r = acos(clamp(m, -1., 1.)); float k = smoothstep(uMix.z, uMix.z * .82, r); vec3 disc = uDisc; if (uMix.w > 0.) { vec3 X = normalize(cross(uSun.xyz, vec3(0., 0., 1.))), Y = cross(X, uSun.xyz); vec2 q = vec2(dot(d, X), dot(d, Y)) / uMix.z; disc *= mix(1., .55 + .75 * texture(uNoi, q * .21 + .4).r * texture(uNoi, q * .5).g * 1.6, uMix.w); }
  c += disc * k * cl * cl * hz; if (d.z < .03) c = mix(airAt(d, 2.5), c, smoothstep(-.01, .03, d.z)); o = vec4(c, 1.); }` };

// ------------------------------------------------------------------ terrain
const NOI = `vec4 noi(vec2 p) { return texture(uNoi, p); }`;
export const TERRAIN = { vs: `in vec3 aP; in vec4 aN, aU, aC; out vec3 vP, vN; out vec4 vM; out float vS; uniform mat4 uLVP;
#ifdef SHADOW
void main() { gl_Position = uLVP * vec4(aP, 1.); }
#else
void main() { vP = aP; vN = aN.xyz; vM = aU; vS = dot(aC, uW4); gl_Position = uVP * vec4(aP, 1.); }
#endif`, fs: `
#ifdef SHADOW
void main() {}
#else
` + LIGHT + NOI + `in vec3 vP, vN; in vec4 vM; in float vS; out vec4 o; uniform sampler2DArray uTC, uTN; uniform sampler2D uGm; uniform vec4 uSc, uTi[4], uMac, uGr[2]; uniform float uWet;
vec3 nn(vec4 t) { return vec3(t.xy * 2. - 1., 0.); }
void main() { if (uMisc.y > .5 && vP.z < -.03) discard; vec3 N = normalize(vN), V = uCam.xyz - vP; float D = length(V); V /= D; vec2 p = vec2(vP.x, -vP.y); float fa = sat((D - 15.) / 120.); vec4 q1 = noi(p * .0026), q2 = noi(p * .0162 + .31); float m = q1.r, m2 = q2.g;
  vec2 u0 = p * uSc.x, r0 = mat2(.8, .6, -.6, .8) * u0 * .23; vec4 h0 = texture(uTN, vec3(u0, 0.)); vec3 c = mix(texture(uTC, vec3(u0, 0.)).rgb, texture(uTC, vec3(r0, 0.)).rgb, .3 + fa * .45) * uTi[0].rgb * mix(vec3(1.), uMac.rgb, sat((m - .3) * 1.6)) * (.78 + .44 * m2); float h = h0.b; vec3 off = nn(h0);
  vec2 g = texture(uGm, vP.xy / 768. + .5).rg; float wr = 0., wg = 0., wb = 0.; vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 px = vec2(dx.x, -dx.y), py = vec2(dy.x, -dy.y);
  if (vM.b > .02) { vec2 u = p * uSc.w; vec4 t = textureGrad(uTN, vec3(u, 3.), px * uSc.w, py * uSc.w); wb = sat((vM.b - .5) * 2.4 + .5 + (t.b - h) * .8 + (m2 - .5) * .7) * step(.02, vM.b); vec3 a = mix(textureGrad(uTC, vec3(u, 3.), px * uSc.w, py * uSc.w).rgb, textureGrad(uTC, vec3(u * .21 + .37, 3.), px * uSc.w * .21, py * uSc.w * .21).rgb, .25 + fa * .45) * uTi[3].rgb * (.85 + .3 * m2); c = mix(c, a, wb); h = mix(h, t.b, wb); off = mix(off, nn(t), wb); }
  float gd = g.r * (1. - wb * .75); vec3 gc = mix(uGr[0].rgb, uGr[1].rgb, sat(m * .8 + (m2 - .5) * .6)); c = mix(c, gc * (.62 + .5 * m2), gd * mix(.5, .82, fa));
  if (vM.g > .02) { vec3 q = vec3(p, -vP.z) * uSc.z, tw = pow(abs(N), vec3(4.)); tw /= tw.x + tw.y + tw.z; vec3 qx = vec3(px, -dx.z) * uSc.z, qy = vec3(py, -dy.z) * uSc.z; vec4 nx = textureGrad(uTN, vec3(q.yz, 2.), qx.yz, qy.yz), ny = textureGrad(uTN, vec3(q.xz, 2.), qx.xz, qy.xz), nz = textureGrad(uTN, vec3(q.xy, 2.), qx.xy, qy.xy); float kh = nx.b * tw.x + ny.b * tw.y + nz.b * tw.z; wg = sat((vM.g - .5) * 3. + .5 + (kh - .5) * .9 + (m2 - .5) * .6) * step(.02, vM.g);
    vec3 k = textureGrad(uTC, vec3(q.yz, 2.), qx.yz, qy.yz).rgb * tw.x + textureGrad(uTC, vec3(q.xz, 2.), qx.xz, qy.xz).rgb * tw.y + textureGrad(uTC, vec3(q.xy, 2.), qx.xy, qy.xy).rgb * tw.z; vec3 k2 = textureGrad(uTC, vec3(q.yz * .17, 2.), qx.yz * .17, qy.yz * .17).rgb * tw.x + textureGrad(uTC, vec3(q.xz * .17, 2.), qx.xz * .17, qy.xz * .17).rgb * tw.y + textureGrad(uTC, vec3(q.xy * .17, 2.), qx.xy * .17, qy.xy * .17).rgb * tw.z; k = mix(k, k2, .3 + fa * .4) * uTi[2].rgb * (.75 + .5 * m2);
    c = mix(c, k, wg); h = mix(h, kh, wg); vec3 a = nn(nx), b = nn(ny), e = nn(nz); off = mix(off, vec3(0., a.x, -a.y) * tw.x + vec3(b.x, 0., -b.y) * tw.y + vec3(e.xy, 0.) * tw.z, wg); }
  if (vM.r > .02) { vec2 u = p * uSc.y; vec4 t = textureGrad(uTN, vec3(u, 1.), px * uSc.y, py * uSc.y); wr = sat((vM.r - .5) * 2.6 + .5 + (t.b - h) * .7 + (m2 - .5) * .5) * step(.02, vM.r); vec2 r = mat2(.8, .6, -.6, .8) * u * .27; vec3 b = mix(textureGrad(uTC, vec3(u, 1.), px * uSc.y, py * uSc.y).rgb, textureGrad(uTC, vec3(r, 1.), px * uSc.y * .27, py * uSc.y * .27).rgb, .25 + fa * .4) * uTi[1].rgb * (.82 + .36 * m2); c = mix(c, b, wr); h = mix(h, t.b, wr); off = mix(off, nn(t), wr); }
  if (uMac.w > 0.) { float wv = noi(p * .044).r * 9., ph = p.x * 21. + p.y * 9. + wv, am = .62 * sat(1.2 - D / 30.) * sat(1. - wg) * sat(N.z * 3. - 1.8) * (.4 + .6 * m2); off.xy += vec2(.92, .39) * (cos(ph) + .35 * cos(ph * 2. + 1.)) * am * .32; c *= 1. + sin(ph) * am * .06; }
  float wet = sat((uWet - vP.z + (m2 - .5) * .25) / .45); c *= mix(1., .42, wet); off.y = -off.y; off.z = -off.z; vec3 No = normalize(N + off * .9 * mix(1., .4, fa)); float ao = mix(1., .55 + .45 * h, .6) * vM.a; c *= mix(.7, 1., vM.a);
  gd *= (1. - wr) * (1. - wg); float sh = vS * shadow(vP, N, D); if (D > uSplit.y) sh *= mix(1., smoothstep(.35, .95, vM.a), smoothstep(uSplit.y, uSplit.z, D)); float nl = dot(No, uSun.xyz); vec3 L = uSunC.rgb * sh; float vl = sat(-dot(V, uSun.xyz));
  vec3 r = c * (L * mix(sat(nl), sat((nl + .3) / 1.3), gd) + ambient(No) * ao + lamps(vP, No, .1)); r += c * vec3(1.05, 1.1, .6) * L * gd * (.16 + .75 * pow(vl, 5.));
  float gl = mix(.55, .22, wet), sp = ggx(sat(dot(No, normalize(V + uSun.xyz))), gl) * (.03 + .05 * wet) * sat(nl); r += L * sp * (1. - gd); o = vec4(fogged(r, vP), 1.); }
#endif` };

// ------------------------------------------------------------------ instanced meshes: SURF (props, bark), LEAF (cards), ROCK (triplanar)
export const MESH = { vs: WIND + `in vec4 aP, aN, aC; in vec2 aU; in vec4 iA, iB; uniform float uExt; uniform mat4 uLVP; uniform vec4 uMat[72]; uniform vec2 uSpin; out vec3 vP, vN, vO; out vec2 vT; out vec4 vC; flat out ivec2 vI; out vec2 vF; // iA position, scale | iB yaw, random, fade, light behind the horizon
void main() { int id = int(aP.w * 32767. + .5); vec3 p = aP.xyz * uExt, n0 = aN.xyz;
#ifdef SURF
  mat2 Sp = mat2(uSpin.x, uSpin.y, -uSpin.y, uSpin.x); p.xz = Sp * p.xz; n0.xz = Sp * n0.xz;
#endif
  float c = cos(iB.x), s = sin(iB.x); mat2 R = mat2(c, s, -s, c); vec3 q = vec3(R * p.xy, p.z) * iA.w + iA.xyz; vec3 n = vec3(R * n0.xy, n0.z);
#ifdef LEAF
  vec4 w = uMat[id * 3 + 2]; q += wind(iA.xyz, aC.r, aC.g + iB.y, w.x, w.y) * uWind.z;
#endif
#ifdef SURF
  if (id == 4 || (aC.r < .98 && iB.w >= 0.)) q += wind(iA.xyz, aC.r, .3, id == 4 ? .62 : .38, 0.) * uWind.z * (id < 5 ? 1. : 0.);
#endif
  vP = q; vN = n; vO = p; vT = aU * 32.; vC = aC; vI = ivec2(id, 0); vF = iB.zw; vI.y = int(iB.y * 255.);
#ifdef SHADOW
  gl_Position = uLVP * vec4(q, 1.);
#else
  gl_Position = uVP * vec4(q, 1.);
#endif
}`, fs: LIGHT + `in vec3 vP, vN, vO; in vec2 vT; in vec4 vC; flat in ivec2 vI; in vec2 vF; uniform vec4 uMat[72];
#ifdef BAKE
layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;
#else
out vec4 o;
#endif
uniform sampler2DArray uLeaf, uTC, uTN, uSC, uSN; uniform vec4 uRk[5];
#ifdef LEAF
float leafA(out vec4 t) { t = texture(uLeaf, vec3(vT, uMat[vI.x * 3].a)); float l = textureQueryLod_(vT); float a = t.a * (1. + max(l, 0.) * .28); return a; }
#endif
vec4 nt(vec4 t) { return vec4(t.xy * 2. - 1., 0., t.b); }
void main() {
#ifdef LEAF
  float R = float(vI.y) / 255.; vec4 A = uMat[vI.x * 3], B = uMat[vI.x * 3 + 1], C = uMat[vI.x * 3 + 2]; vec2 dx = dFdx(vT) * 512., dy = dFdy(vT) * 512.; float lod = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))); vec4 t = texture(uLeaf, vec3(vT, A.a)); float a = t.a * (1. + lod * .22);
#ifdef SHADOW
  if (a < .4) discard; }
#else
#ifndef BAKE
  { vec3 fn = cross(dFdx(vP), dFdy(vP)); float gz = abs(dot(normalize(fn + 1e-9), normalize(uCam.xyz - vP))); a *= smoothstep(.06, .3, gz); } // a card seen edge-on would smear into long streaks
  a = (a - .42) / max(fwidth(a), .0001) + .5; a = min(sat(a), vF.x); if (a < .02) discard;
#else
  if (a < .4) discard; a = 1.;
#endif
  vec3 c = t.rgb; float v = fract(R * 7.13), h = (vC.a - .5) * 2., h2 = (v - .5) * 2., hv = B.a; c *= 1. + hv * (.35 * h + .45 * h2); c = mix(c, c * B.rgb, sat(.5 + .35 * h + h2 * .5) * hv); c = desat(c * A.rgb, C.w); float ao = mix(1., vC.b, .75); c *= mix(.55, 1., ao);
#ifdef BAKE
  o = vec4(c, 1.); o1 = vec4(normalize(vN) * .5 + .5, C.z * .5 * mix(.5, 1., ao)); }
#else
  if (uMisc.y > .5 && vP.z < -.03) discard; vec3 V = uCam.xyz - vP; float D = length(V); V /= D; vec3 N = normalize(vN); if (dot(N, V) < -.25) N = normalize(N + V * .5); float sh = vF.y * shadow(vP, N * .6, D); vec3 r = leafLight(c, c * C.z * mix(.5, 1., ao), N, V, vP, ao, sh); o = vec4(fogged(r, vP), a); }
#endif
#endif
#elif defined(SHADOW)
}
#else
  vec3 N = normalize(vN), V = uCam.xyz - vP; float D = length(V); V /= D; vec3 c; float ao = 1., ro = .9; vec3 em = vec3(0.);
#ifdef ROCK
  // uRk: scale top amount slope topScale | topTint sat | tint vary | ns
  vec3 P = vec3(vP.x, -vP.y, -vP.z) * uRk[0].x, w = pow(abs(N), vec3(5.)); w /= w.x + w.y + w.z; float fa = sat(D / 90.) * .55 + .25, m = texture(uNoi, vec2(vP.x, -vP.y) * .024 + vP.z * .016).r; vec4 nx = texture(uTN, vec3(P.yz, 2.)), ny = texture(uTN, vec3(P.xz, 2.)), nz = texture(uTN, vec3(P.xy, 2.));
  c = mix(texture(uTC, vec3(P.yz, 2.)).rgb * w.x + texture(uTC, vec3(P.xz, 2.)).rgb * w.y + texture(uTC, vec3(P.xy, 2.)).rgb * w.z, texture(uTC, vec3(P.yz * .213 + .3, 2.)).rgb * w.x + texture(uTC, vec3(P.xz * .213 + .3, 2.)).rgb * w.y + texture(uTC, vec3(P.xy * .213 + .3, 2.)).rgb * w.z, fa) * uRk[2].rgb; c = desat(c * mix(1., .6 + .8 * m, uRk[2].a), uRk[1].a);
  vec2 a = nx.xy * 2. - 1., b = ny.xy * 2. - 1., e = nz.xy * 2. - 1.; vec3 of = vec3(0., a.x, -a.y) * w.x + vec3(b.x, 0., -b.y) * w.y + vec3(e, 0.) * w.z; of.yz = -of.yz; vec3 n2 = normalize(N + of * uRk[3].x * mix(1., .6, fa)); float h = nx.b * w.x + ny.b * w.y + nz.b * w.z; float up = sat((mix(N.z, n2.z, .45) - uRk[0].z) * 5. + (m - .5) * 2.2 + (.5 - h) * .9) * uRk[0].y; vec2 q = vec2(vP.x, -vP.y) * uRk[0].w; vec3 tc = mix(texture(uTC, vec3(q, 0.)).rgb, texture(uTC, vec3(q * .19, 0.)).rgb, .4) * uRk[1].rgb; c = mix(c, tc, up); ao = mix(1., .5 + .5 * h, .7 * (1. - up)) * mix(.5, 1., vC.b); c *= mix(.75, 1., ao); N = normalize(mix(n2, normalize(N + vec3(e.x, -e.y, 0.) * .15), up)); ro = mix(.75, .95, up);
#else
  vec4 A = uMat[vI.x * 3], B = uMat[vI.x * 3 + 1], C = uMat[vI.x * 3 + 2]; int kind = int(C.y + .5); vec2 uv = vT * B.z; float m = texture(uNoi, vec2(vP.x + vP.z * .6, -vP.y) * .075).r; vec4 tn = vec4(.5, .5, .6, 1.); vec3 g1 = dFdx(vP), g2 = dFdy(vP);
  if (kind == 1) { vec2 k = vec2(fract(vT.x + .5) - .5, fract(vT.y)); float far1 = sat(1. - length(fwidth(vT)) * 1.6), co = cos(k.x * 6.2831853); c = texture(uSC, vec3(vT * .22, A.a)).rgb * A.rgb * (.8 + .5 * texture(uNoi, floor(vec2(vT.x + .5, vT.y)) * .137).b); ao = mix(.8, mix(.42, 1., smoothstep(-.9, .4, co)) * mix(.62, 1., smoothstep(0., .16, k.y)), far1); vec3 T = normalize(cross(vec3(0., 0., 1.), N) + 1e-4), Bn = cross(N, T); vec2 d1 = dFdx(vT), d2 = dFdy(vT); float dt = d1.x * d2.y - d2.x * d1.y; vec3 X = (g1 * d2.y - g2 * d1.y) * sign(dt); X = normalize(X - N * dot(X, N) + 1e-5); N = normalize(N + X * sin(k.x * 6.2831853) * .75 * far1 * step(-.45, co)); c = desat(c, B.x); ro = .5; }
  else { c = texture(uSC, vec3(uv, A.a)).rgb * A.rgb; tn = texture(uSN, vec3(uv, A.a)); c = desat(c, B.x) * mix(1., .62 + .76 * m, B.y); vec2 d1 = dFdx(uv), d2 = dFdy(uv); float dt = d1.x * d2.y - d2.x * d1.y; vec3 T = (g1 * d2.y - g2 * d1.y) * sign(dt), S = (g2 * d1.x - g1 * d2.x) * sign(dt); float il = inversesqrt(max(max(dot(T, T), dot(S, S)), 1e-20)); float up = 0.; if (C.x > 0.) { up = sat((N.z - mix(1.05, .1, C.x)) * 3. + (m - .5) * 2.4 + (tn.b - .5) * .8) * sat(C.x * 4.); c = mix(c, texture(uTC, vec3(vP.x * .6, -vP.y * .6, 0.)).rgb, up); } vec2 q = (tn.xy * 2. - 1.) * B.w * (1. - up * .6); N = normalize(N + (T * q.x + S * q.y) * il); ao = mix(.45, 1., vC.b) * mix(1., .55 + .45 * tn.b, .6); ro = mix(C.z + (.5 - tn.b) * .3, .92, up); }
  c *= mix(.7, 1., ao); if (kind == 2) { float f = .9 + .1 * sin(uCam.w * 7. + vP.x) * sin(uCam.w * 11.3 + vP.y); em = vec3(1., .5, .19) * (.12 + .7 * uSun.w * f); }
#endif
#ifdef BAKE
  o = vec4(c, 1.); o1 = vec4(normalize(vN) * .5 + .5, 0.); }
#else
  if (uMisc.y > .5 && vP.z < -.03) discard; if (!gl_FrontFacing && dot(N, V) < 0.) N = -N; float sh = vF.y * shadow(vP, normalize(vN), D), nl = dot(N, uSun.xyz); vec3 L = uSunC.rgb * sh; vec3 r = c * (L * sat(nl) + ambient(N) * ao + lamps(vP, N, .15)) + em; float al = ro * ro; r += L * ggx(sat(dot(N, normalize(V + uSun.xyz))), max(al, .06)) * .04 * sat(nl) * ao; o = vec4(fogged(r, vP), vF.x); }
#endif
#endif
`.replace(/#ifdef LEAF\nfloat leafA[\s\S]*?#endif\n/, '') };

// ------------------------------------------------------------------ far trees: eight baked views on a card
export const IMP = { vs: `in vec2 aP; in vec4 iA, iB; uniform vec4 uCell; uniform vec4 uBox; uniform vec2 uRng; uniform mat4 uLVP; uniform vec3 uFace; out vec2 vT; out vec3 vP; out vec4 vF; flat out vec2 vR; // uCell: x step, y0, y step | uBox: half width, height, base
void main() { vec3 c = iA.xyz; vec2 d = uCam.xy - c.xy; float D = length(d);
#ifdef SHADOW
  vec2 f = uFace.xy; float fd = 1.; float hide = 0.;
#else
  vec2 f = d / max(D, .01); float fd = smoothstep(uRng.x - 5., uRng.x + 5., D); float hide = fd <= 0. ? 1. : 0.;
#endif
  float a = atan(f.y, f.x) - iB.x, k = floor(a / .78539816 + .5); k = mod(k, 8.); vec2 r = vec2(-f.y, f.x); float w = uBox.x * iA.w, h = uBox.y * iA.w; vec3 p = c + vec3(r * (aP.x * 2. - 1.) * w, uBox.z * iA.w + aP.y * h); vP = p; vT = vec2((k + mix(.01, .99, aP.x)) * uCell.x, uCell.y + mix(.01, .99, aP.y) * uCell.z); vF = vec4(fd, iB.w, aP.y, iB.y); vR = vec2(cos(iB.x), sin(iB.x));
#ifdef SHADOW
  gl_Position = uLVP * vec4(p, 1.);
#else
  gl_Position = hide > 0. ? vec4(0., 0., 9., 1.) : uVP * vec4(p, 1.);
#endif
}`, fs: LIGHT + `in vec2 vT; in vec3 vP; in vec4 vF; flat in vec2 vR; out vec4 o; uniform sampler2D uIA, uIN; void main() { vec4 t = texture(uIA, vT);
#ifdef SHADOW
  if (t.a < .4) discard; }
#else
  vec2 dx = dFdx(vT) * 2048., dy = dFdy(vT) * 2048.; float lod = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))), a = t.a * (1. + lod * .3); a = min(sat((a - .4) / max(fwidth(a), .0001) + .5), vF.x); if (a < .02 || (uMisc.y > .5 && vP.z < -.03)) discard; vec4 n = texture(uIN, vT) / max(t.a, .05); vec3 c = t.rgb / max(t.a, .05), N = n.xyz * 2. - 1.; N = normalize(vec3(vR.x * N.x - vR.y * N.y, vR.y * N.x + vR.x * N.y, N.z)); vec3 V = normalize(uCam.xyz - vP); float D = distance(uCam.xyz, vP); c *= .86 + .28 * vF.w; float ao = mix(.62, 1., vF.z), sh = vF.y; if (D < uSplit.z) sh *= shadow(vP, N, D); else sh *= mix(.72, 1., vF.z); o = vec4(fogged(leafLight(c, c * n.a * 2., N, V, vP, ao, sh), vP), a); }
#endif` };

// ------------------------------------------------------------------ grass: tiles of blades that follow the walker
export const GRASS = { vs: WIND + `in vec4 aP; in vec4 aC; in vec4 iA; uniform sampler2D uHm, uGm; uniform vec4 uG; uniform vec4 uGw; out vec3 vP, vN; out vec4 vC; out float vS; // aP root xy in the tile, side, t | aC random | iA tile corner, size, light | uG reach, density, blade width, lod
float hm(vec2 p, out vec3 n) { float N = uGw.x; vec2 q = (p / 768. + .5) * N - .5; ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i); float a = texelFetch(uHm, i, 0).r, b = texelFetch(uHm, i + ivec2(1, 0), 0).r, c = texelFetch(uHm, i + ivec2(0, 1), 0).r, d = texelFetch(uHm, i + ivec2(1, 1), 0).r, s = N / 768.; n = normalize(vec3(-(mix(b - a, d - c, f.y)) * s, -(mix(c - a, d - b, f.x)) * s, 1.)); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
void main() { vec2 r = iA.xy + aP.xy * iA.z; float D = distance(r, uCam.xy), q = aC.x; vec4 g = textureLod(uGm, r / 768. + .5, 0.); float keep = g.r * uG.y * mix(1., .1, smoothstep(.12, .85, D / uG.x)) * smoothstep(uG.x, uG.x * .8, D), k = smoothstep(q, q + .06, keep); if (k <= .02) { gl_Position = vec4(0., 0., 9., 1.); vP = vN = vec3(0.); vC = vec4(0.); vS = 0.; return; }
  vec3 n; float z = hm(r, n), t = aP.w, h = g.g * 1.6 * mix(.2, .46, aC.y) * k * (1. + .25 * smoothstep(.3, 1., D / uG.x)), a = aC.z * 6.2832, l = mix(.15, 1., fract(aC.y * 7.7)) * .8; vec2 f = vec2(cos(a), sin(a)); float w = uG.z * (1. - pow(t, 1.6)) * .5 * (1. + 4.5 * smoothstep(.1, 1., D / uG.x)); vec3 p = vec3(r + f * l * h * t * t + vec2(-f.y, f.x) * aP.z * w, z - .03 + h * (t - .18 * l * t * t));
  vec2 vd = normalize(uCam.xy - r + .001); p.xy += vec2(-vd.y, vd.x) * aP.z * w * .5; p += wind(vec3(r, z), t * min(h * 2.6, 1.2), aC.w, .11, .016) * uWind.z; vP = p; vN = normalize(n + vec3(f * .28 * (aC.w - .5), 0.) + vec3(f, 0.) * -.12 * t); vC = vec4(t, aC.w, aC.z, D); vS = iA.w; gl_Position = uVP * vec4(p, 1.); }`, fs: LIGHT + `in vec3 vP, vN; in vec4 vC; in float vS; out vec4 o; uniform vec4 uGr[2], uGr2; void main() { vec2 p = vec2(vP.x, -vP.y); float m = texture(uNoi, p * .0026).r, m2 = texture(uNoi, p * .0162 + .31).g, t = vC.x, v = fract(vC.y * 5.31 + vC.z); vec3 tip = mix(uGr[0].rgb, uGr[1].rgb, sat(m * .7 + (m2 - .5) * .6 + (v - .5) * .5)), c = mix(uGr2.rgb, tip, smoothstep(0., .85, t + .25 * sat(vC.w / 40.))); c *= .8 + .4 * vC.y; c = mix(c, vec3(.32, .26, .11), step(1. - uGr2.a, fract(vC.y * 13.7)) * t); vec3 V = uCam.xyz - vP; float D = length(V); V /= D; vec3 N = normalize(vN); float ao = mix(mix(.35, 1., t), 1., sat(D / 60.) * .5), sh = vS * shadow(vP, N, D); o = vec4(fogged(leafLight(c, c * vec3(1.05, 1.1, .55) * (.25 + .75 * t) * .9, N, V, vP, ao, sh), vP), 1.); }` };

// ------------------------------------------------------------------ water, waterfall, particles
export const WATER = { vs: `in vec2 aP; uniform vec3 uPl; out vec3 vP; void main() { vP = vec3(uPl.xy + aP * uPl.z, 0.); gl_Position = uVP * vec4(vP, 1.); }`, fs: LIGHT + `in vec3 vP; out vec4 o; uniform sampler2D uWN, uRefl, uHm; uniform vec4 uWa, uAb, uSca, uGw; // uWa flow xy, amplitude, reflection on | uAb absorb, sun visibility
vec2 wn(float s, vec2 v, float k) { return (texture(uWN, vP.xy * s + uCam.w * v + uWa.xy * uCam.w * s).xy * 2. - 1.) * k; }
void main() { if (uMisc.y > .5) discard; vec3 V = uCam.xyz - vP; float D = length(V); V /= D; float dep = 6.; vec2 q = vP.xy / 768. + .5; if (all(greaterThan(q, vec2(.002))) && all(lessThan(q, vec2(.998)))) { vec2 f = q * uGw.x - .5; ivec2 i = ivec2(floor(f)); f -= vec2(i); dep = -mix(mix(texelFetch(uHm, i, 0).r, texelFetch(uHm, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHm, i + ivec2(0, 1), 0).r, texelFetch(uHm, i + ivec2(1, 1), 0).r, f.x), f.y); }
  float fa = sat(1.15 - D / 400.); vec2 n = wn(.031, vec2(.004, .003), .5) + wn(.083, vec2(-.007, .006), .6) + wn(.21, vec2(.013, -.011), .5) + wn(.57, vec2(-.02, -.017), .35) * sat(1.4 - D / 60.); float calm = .35 + .65 * texture(uNoi, vP.xy * .002 + uCam.w * .0012).r; n *= uWa.z * calm * mix(.35, 1., fa); vec3 N = normalize(vec3(n, 1.)); float nv = sat(dot(N, V)), F = .02 + .98 * pow(1. - max(nv, .02), 5.); F = min(F, .92);
  vec3 R = reflect(-V, N); R.z = abs(R.z) + .01; vec3 rf = airAt(normalize(R), 1.); if (uWa.w > .5) { vec2 u = gl_FragCoord.xy / uScr.xy; u += n * vec2(.35, .9) * min(1., 14. / D + .22); rf = texture(uRefl, clamp(u, .002, .998)).rgb; }
  float len = max(dep, 0.) * (1. + .75 / max(V.z, .22)); vec3 T = exp(-uAb.rgb * len); float sh = uAb.a * shadow(vP, vec3(0., 0., 1.), D); vec3 L = uSunC.rgb * sh, body = uSca.rgb * (ambient(vec3(0., 0., 1.)) * 1.6 + L * max(uSun.z, .12) * 1.9) / (uAb.rgb * .55 + .1) * (1. - T); float sp = ggx(sat(dot(N, normalize(V + uSun.xyz))), .011 + .004 * sat(D / 80.)); vec3 c = rf * F + body * (1. - F) + min(L * sp * F * .5, vec3(60.)); float al = 1. - dot(T, vec3(.33)) * (1. - F), e = smoothstep(.0, .07, dep); al *= e; c *= e; vec4 f = fogAt(vP); o = vec4(c * f.a + f.rgb * (1. - f.a) * al, al); }` };
export const FALL = { vs: `in vec4 aP, aN, aC; in vec2 aU; uniform vec4 uAtp; uniform float uExt; out vec3 vP; out vec2 vT; out vec4 vC; void main() { vP = aP.xyz * uExt + uAtp.xyz; vT = aU * 32.; vC = aC; gl_Position = uVP * vec4(vP, 1.); }`, fs: LIGHT + `uniform vec4 uAtp; in vec3 vP; in vec2 vT; in vec4 vC; out vec4 o; void main() { if (uMisc.y > .5 && vP.z < 0.) discard; vec2 u = vT * vec2(5., 3.5); float a = texture(uNoi, vec2(u.x * .29, (u.y * .55 + uCam.w * 1.35) * .125)).r, b = texture(uNoi, vec2(u.x * .76 + a * .12, (u.y * 1.1 + uCam.w * 2.1) * .125)).g; float e = smoothstep(0., .22, vT.x) * smoothstep(1., .78, vT.x), A = sat((a * .7 + b * .8 - .38) * 2.4) * e * vC.a; vec3 c = vec3(.82, .89, .93) * (.6 + .5 * b) * (uSunC.rgb * uAtp.w * .5 + ambient(vec3(0., -.5, .85))); vec4 f = fogAt(vP); o = vec4((c * f.a + f.rgb * (1. - f.a)) * A, A); }` };
export const DRIFT = { vs: `in vec4 aP; in vec4 aC; uniform vec4 uD0, uD1, uD2; out vec2 vT, vK; out vec4 vR; out vec3 vP; // aP corner, atlas | aC random | uD0 velocity, box | uD1 swirl spin size up | uD2 tint, kind
void main() { vec3 R = aC.xyz; float t = uCam.w, L = uD0.w; vec3 s = vec3(sin(t * (.7 + R.x) + R.y * 40.), cos(t * (.6 + R.y) + R.x * 40.), .35 * sin(t * 1.3 + R.z * 40.)) * uD1.x, c = R * L + uD0.xyz * t * (.65 + .7 * fract(R.x * 9.7 + R.y * 3.1)) + s; c = uCam.xyz + (fract((c - uCam.xyz) / L) - .5) * L; c.z += uD1.w; float a = t * uD1.y * (.5 + R.y) + R.z * 50., b = t * uD1.y * .73 * (.5 + R.x) + R.x * 60.; vec3 X = vec3(cos(a), sin(a), 0.), Y = vec3(-sin(a) * cos(b), cos(a) * cos(b), sin(b)); float d = distance(c, uCam.xyz); if (uD2.w > .5) { vec3 v = normalize(c - uCam.xyz); X = normalize(cross(v, vec3(0., 0., 1.))); Y = cross(X, v); } float z = uD1.z * (.6 + .8 * fract(R.z * 17.3)) * smoothstep(.6, 2.2, d) * smoothstep(L * .5, L * .36, d); vP = c + (X * (aP.x - .5) + Y * (aP.y - .5)) * z; vT = (floor(vec2(R.x * 7., R.y * 7.) - 3. * floor(vec2(R.x * 7., R.y * 7.) / 3.)) + .04 + aP.xy * .92) / 3.; vK = aP.xy; vR = vec4(R, d); gl_Position = uVP * vec4(vP, 1.); }`, fs: LIGHT + `in vec2 vT, vK; in vec4 vR; in vec3 vP; out vec4 o; uniform vec4 uD2, uD3; uniform sampler2D uA; void main() { if (uMisc.y > .5) discard; vec3 V = normalize(uCam.xyz - vP); float a; vec3 c = uD2.rgb; vec3 li = uSunC.rgb * (.35 + .9 * pow(sat(-dot(V, uSun.xyz)), 4.)) * shadow(vP, vec3(0.), vR.w) + ambient(vec3(0., 0., 1.));
  if (uD2.w < .5) { vec4 t = texture(uA, vT); a = t.a; if (a < .3) discard; c = c * t.rgb * li; a = sat(a * 1.5); } else if (uD2.w < 1.5) { a = pow(sat(1. - 2. * length(vK - .5)), 1.6) * uD3.x; c *= li; } else { float p = pow(sat(sin(uCam.w * (1. + vR.x * 2.) + vR.y * 40.)), 3.) * uSun.w; float l = length(vK - .5) * 2.; a = 0.; c *= (pow(sat(1. - l), 3.) * 1.2 + smoothstep(.22, .05, l) * 5.) * p * uD3.x; o = vec4(c, 0.); return; } o = vec4(c * a, a); }` };

// ------------------------------------------------------------------ post
export const DOWN = { vs: FULL, fs: `in vec2 vU; out vec4 o; uniform sampler2D uA; uniform vec4 uP; void main() { vec2 t = uP.xy; vec3 a = texture(uA, vU + t * vec2(-1., -1.)).rgb, b = texture(uA, vU + t * vec2(1., -1.)).rgb, c = texture(uA, vU + t * vec2(-1., 1.)).rgb, d = texture(uA, vU + t * vec2(1., 1.)).rgb, e = texture(uA, vU).rgb; if (uP.z > 0.) { a /= 1. + max(a.r, max(a.g, a.b)) * uP.z; b /= 1. + max(b.r, max(b.g, b.b)) * uP.z; c /= 1. + max(c.r, max(c.g, c.b)) * uP.z; d /= 1. + max(d.r, max(d.g, d.b)) * uP.z; e /= 1. + max(e.r, max(e.g, e.b)) * uP.z; } vec3 s = e * .5 + (a + b + c + d) * .125; if (uP.z > 0.) s /= max(1. - max(s.r, max(s.g, s.b)) * uP.z, .02); o = vec4(max(s, 0.), 1.); }` };
export const UP = { vs: FULL, fs: `in vec2 vU; out vec4 o; uniform sampler2D uA; uniform vec4 uP; void main() { vec2 t = uP.xy; vec3 s = texture(uA, vU).rgb * 4.; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5707963; vec2 d = vec2(cos(a), sin(a)); s += texture(uA, vU + d * t).rgb * 2.; s += texture(uA, vU + (d + vec2(-d.y, d.x)) * t).rgb; } o = vec4(s / 16. * uP.z, 1.); }` };
// sun shafts: march through the shadow cascades at a quarter of the resolution, 4x4 ordered pattern, removed again by the 4x4 blur
export const VOL = { vs: FULL, fs: `uniform highp sampler2DArrayShadow uShad; uniform sampler2D uA; uniform mat4 uIV; in vec2 vU; out vec4 o; void main() { float z = texture(uA, vU).r; vec4 q = uIV * vec4(vU * 2. - 1., z * 2. - 1., 1.); vec3 P = q.xyz / q.w, d = P - uCam.xyz; float L = length(d), M = min(L, uSplit.z * .75); d /= L; ivec2 c = ivec2(gl_FragCoord.xy) & 3; float j = float(((c.x ^ c.y) & 1) * 8 + (c.y & 1) * 4 + ((c.x ^ c.y) & 2) * 1 + ((c.y & 2) >> 1)) / 16. + .03, s = 0.; const float n = float(STEPS); for (float i = 0.; i < n; i++) { float a = (i + j) / n, t = M * a * a, w = 2. * a * M / n; vec3 p = uCam.xyz + d * t; int k = t < uSplit.x * .9 ? 0 : t < uSplit.y * .9 ? 1 : 2; vec3 r = (uSM[k] * vec4(p, 1.)).xyz * .5 + .5; float v = r.z > 1. ? 1. : texture(uShad, vec4(r.xy, float(k), r.z)); s += v * w * exp(-max(p.z, 0.) * uFog.y); } float m = dot(d, uSun.xyz), g = .62, ph = .0795775 * (1. - g * g) / pow(1. + g * g - 2. * g * m, 1.5) + .012; o = vec4(uSunC.rgb * s * ph * uSunC.w, 1.); }` };
export const VBLUR = { vs: FULL, fs: `in vec2 vU; out vec4 o; uniform sampler2D uB; uniform vec4 uP; void main() { vec3 s = vec3(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += texture(uB, vU + (vec2(x, y) - 1.5) * uP.xy).rgb; o = vec4(s / 16., 1.); }` };
export const FINAL = { vs: FULL, fs: `in vec2 vU; out vec4 o; uniform sampler2D uA, uB, uC; uniform vec4 uP, uQ, uWb; // uP exposure bloom vignette saturation | uQ fade, shafts, sharpen, -
vec3 aces(vec3 c) { c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; vec3 a = c * (c + .0245786) - .000090537, b = c * (.983729 * c + .432951) + .238081; return sat(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b)); }
void main() { vec3 c = texture(uA, vU).rgb; if (uQ.z > 0.) { vec2 t = 1. / uScr.xy; vec3 b = (texture(uA, vU + vec2(t.x, 0.)).rgb + texture(uA, vU - vec2(t.x, 0.)).rgb + texture(uA, vU + vec2(0., t.y)).rgb + texture(uA, vU - vec2(0., t.y)).rgb) * .25; c = max(c + clamp((c - b) * uQ.z, -c * .35, c * .35), 0.); } c += texture(uC, vU).rgb * uQ.y; c = mix(c, texture(uB, vU).rgb, uP.y); c *= uWb.rgb; vec2 q = (vU - .5) * vec2(1.1, 1.); c *= mix(1., smoothstep(1.05, .2, dot(q, q) * 1.9), uP.z); c = aces(c * uP.x); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(l), c, uP.w)); c = mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(.41667)) - .055, step(.0031308, c)); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); o = vec4(c * uQ.x + (n - .5) / 255., 1.); }` };

// ------------------------------------------------------------------ noise textures made on the spot
export const NOISE2 = { vs: FULL, fs: `in vec2 vU; out vec4 o; float h(vec2 p, float P, float s) { p = mod(p, P); return fract(sin(dot(p + s, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p, float P, float s) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h(i, P, s), h(i + vec2(1., 0.), P, s), f.x), mix(h(i + vec2(0., 1.), P, s), h(i + vec2(1.), P, s), f.x), f.y); }
float fb(vec2 u, float P, float s) { float a = .5, r = 0., w = 0.; for (int i = 0; i < 6; i++) { r += a * vn(u * P + s * .37, P, s); w += a; P *= 2.; a *= .52; s += 7.3; } return sat((r / w - .5) * 1.75 + .5); }
void main() { o = vec4(fb(vU, 4., 1.3), fb(vU, 8., 23.7), fb(vU, 16., 51.1), fb(vU, 5., 77.9)); }` };
export const NOISE3 = { vs: FULL, fs: `in vec2 vU; out vec4 o; uniform float uZ; vec3 h3(vec3 p, float P) { p = mod(p, P); p = fract(p * vec3(.1031, .1030, .0973) + .13); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float wo(vec3 p, float P) { p *= P; vec3 i = floor(p), f = fract(p); float d = 9.; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(x, y, z), r = g + h3(i + g, P) - f; d = min(d, dot(r, r)); } return 1. - min(sqrt(d), 1.); }
float vn(vec3 p, float P) { p *= P; vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = 0.; for (int k = 0; k < 8; k++) { vec3 g = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1), w = mix(1. - f, f, g); a += h3(i + g, P).x * w.x * w.y * w.z; } return a; }
void main() { vec3 p = vec3(vU, uZ); float pf = vn(p, 4.) * .5 + vn(p, 8.) * .27 + vn(p, 16.) * .15 + vn(p, 32.) * .08, w = wo(p, 5.) * .6 + wo(p, 11.) * .28 + wo(p, 21.) * .12, w2 = wo(p, 8.) * .6 + wo(p, 16.) * .27 + wo(p, 30.) * .13; o = vec4(sat((w + pf * (1. - w) - .5) * 2.1), sat((w2 - .2) * 1.6), pf, 1.); }` };
export const FUJI = { vs: `in vec3 aP, aN; in float aC; out vec3 vP, vN; out float vC; void main() { vP = aP; vN = aN; vC = aC; gl_Position = uVP * vec4(aP, 1.); }`, fs: LIGHT + `in vec3 vP, vN; in float vC; out vec4 o; void main() { if (uMisc.y > .5 && vP.z < 0.) discard; vec3 N = normalize(vN); float m = texture(uNoi, vP.xy / 2600.).r, f = smoothstep(650., 150., vP.z + (m - .5) * 260.); vec3 c = mix(vec3(.075, .085, .13) * (.7 + .6 * m), vec3(.035, .05, .045), f); c = mix(c, vec3(.82, .86, .95), vC); float nl = dot(N, uSun.xyz); vec3 r = c * (uSunC.rgb * sat(nl) + ambient(N)); o = vec4(fogged(r, vP), 1.); }` };
