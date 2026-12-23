// Material tables shared by the packer (Tools/web/pack.mjs) and the game.
// surfaces: UV mapped things (bark, wood, masonry).  tex = file in tex/, tint, sat, vary = large-scale variation, top = moss / sand on upward faces, ns = normal strength, rough
const S = (tex, o = {}) => ({ tex, tint: [1, 1, 1], sat: 1, vary: .5, top: 0, uvs: 1, ns: 1, rough: .85, kind: 0, ...o });
export const SURF = {
  b_sakura: S('b_sakura', { vary: .4, top: .12 }), b_oak: S('b_oak', { top: .15 }), b_pine: S('b_pine', { vary: .4 }), b_palm: S('b_palm', { vary: .4 }),
  bamboo: S('bamboo', { ns: .6, rough: .45, kind: 3 }),
  w_red: S('w_red', { vary: .35, rough: .55 }), w_dark: S('w_planks', { tint: [.3, .22, .17], vary: .4 }), w_planks: S('w_planks'),
  w_green: S('w_red', { sat: 0, tint: [.5, 1.25, .85], vary: .35, rough: .55 }), w_blue: S('w_red', { sat: 0, tint: [.75, 1.25, 1.7], vary: .35, rough: .55 }),
  s_dark: S('r_granite', { tint: [.62, .63, .62], top: .42, vary: .6 }), s_wall: S('s_wall', { top: .3 }), s_slabs: S('s_slabs', { top: .12 }), s_brick: S('s_brick', { top: .1 }),
  s_sand: S('r_sandstone', { top: .3, tint: [1.05, 1, .95] }),
  p_plaster: S('p_plaster', { vary: .35 }), p_mud: S('p_plaster', { tint: [.86, .55, .34] }),
  tile: S('r_granite', { sat: .4, tint: [.33, .37, .42], vary: .7, ns: .4, rough: .5, kind: 1 }),      // kind 1: curved roof tiles drawn from the UVs
  clay: S('p_plaster', { tint: [.62, .27, .16], vary: .9, top: .12 }), thatch: S('w_planks', { tint: [1.2, 1, .6], sat: .7, uvs: 2, vary: .6 }),
  cloth: S('p_plaster', { tint: [.95, .92, .84], ns: .4, vary: .2 }), gold: S('p_plaster', { tint: [1, .62, .2], ns: .3, vary: .3, rough: .3 }),
  glow: S('p_plaster', { tint: [.9, .78, .6], ns: 0, vary: 0, kind: 2 }),                             // kind 2: lit windows and lamps
  glass: S('p_plaster', { tint: [.055, .07, .085], ns: 0, vary: .2, rough: .16 }),                       // window panes
};
export const SURF_IDS = Object.keys(SURF);

// leaves and flowers (alpha cards)
const L = (tex, o = {}) => ({ tex, hv: .3, tintB: [1.1, .95, .8], tint: [1, 1, 1], sat: 1, trans: .8, sway: .38, flut: .032, ...o });
export const LEAF = {
  f_sakura: L('f_sakura', { hv: .18, tintB: [1.05, .86, .92], trans: 1, sat: 1.06, tint: [1.12, 1.04, 1.08], flut: .026 }),
  f_maple: L('f_maple', { hv: .4, tintB: [1.15, .78, .5], trans: 1.25, sat: 1.05, tint: [1.2, 1.05, 1] }),
  f_broad: L('f_broad', { hv: .4, tintB: [1.15, 1.02, .62], trans: .62, tint: [.62, .72, .52], sat: .88 }),
  f_fir: L('f_fir', { hv: .25, tintB: [.9, 1, 1.05], trans: .45, tint: [1, 1.05, 1], flut: .012 }),
  f_cypress: L('f_fir', { hv: .2, trans: .4, tint: [.8, .95, .7], flut: .01 }),
  f_pine: L('f_pine', { hv: .25, trans: .5, flut: .012 }),
  f_bamboo: L('f_bamboo', { hv: .35, tintB: [1.2, 1.1, .55], trans: .8, sway: .62, tint: [.72, .8, .58], sat: .9 }),
  f_palm: L('f_palm', { hv: .25, trans: .9, sway: .4 }),
  f_fern: L('f_fern', { trans: .55, sway: .08, tint: [.6, .68, .5], sat: .85 }),
  f_shrub: L('f_shrub', { hv: .35, tintB: [1.15, 1.05, .65], trans: .5, sway: .1, tint: [.62, .7, .52], sat: .88 }),
  f_lavender: L('f_lavender', { hv: .2, sat: 1.15, trans: .7, sway: .08, flut: .01 }),
  f_poppy: L('f_poppy', { hv: .12, sat: 1.1, trans: 1.2, sway: .1 }), f_daisy: L('f_daisy', { hv: .1, trans: .9, sway: .1 }), f_blue: L('f_blue', { hv: .18, sat: 1.1, trans: .9, sway: .09 }),
  f_grass: L('f_grass', { trans: .8, sway: .16, tint: [.8, .85, .65], sat: .9 }), f_drygrass: L('f_drygrass', { hv: .25, trans: .7, sway: .14, tint: [.82, .86, .86], sat: .72 }),
  f_reed: L('f_reed', { hv: .25, trans: 1, sway: .3 }), f_lotus: L('f_lotus', { hv: .15, trans: .4, sway: .03, flut: .004, tint: [.55, .7, .5], sat: .85 }), f_lotusflower: L('f_lotusflower', { hv: .1, trans: .9, sway: .03, flut: .003 }),
};
export const LEAF_IDS = Object.keys(LEAF);

// rocks (triplanar).  scale: textures per metre, top layer grows where the slope allows it
const R = (tex, o = {}) => ({ tex, top: 'g_moss_grass', scale: .42, topAmt: .9, topSlope: .72, topScale: .5, topTint: [1, 1, 1], tint: [1, 1, 1], sat: 1, ns: 1, vary: .6, ...o });
export const ROCK = {
  g: R('r_granite', { topTint: [.9, 1, .8] }), alp: R('r_granite', { topAmt: .55, topSlope: .85, topTint: [.9, .95, .75], tint: [1.05, 1.03, 1] }), k: R('r_karst', { scale: .4, topAmt: .95, topSlope: .6 }),
  karst: R('r_karst', { scale: .07, topAmt: 1, topSlope: .16, topScale: .16, topTint: [.5, .66, .42], tint: [.92, .96, 1], sat: .7, vary: .8, ns: 1.2 }),
  s: R('r_sandstone', { scale: .35, top: 'g_sand', topAmt: .8, topSlope: .75, topScale: .4 }), mesa: R('r_sandstone', { scale: .05, top: 'g_sand', topAmt: .9, topSlope: .7, topScale: .08, vary: .7, ns: 1.2 }), arch: R('r_sandstone', { scale: .14, top: 'g_sand', topAmt: .7, topSlope: .8, topScale: .3 }),
};
export const rockKind = (mesh, region) => /karst/.test(mesh) ? 'karst' : /mesa/.test(mesh) ? 'mesa' : /arch|hoodoo/.test(mesh) ? 'arch' : /rock_k/.test(mesh) ? 'k' : /rock_s/.test(mesh) ? 's' : region === 'mountains' ? 'alp' : 'g';

// day states: az = degrees counter-clockwise from east, el = elevation of the sun; the fourth state is the night with a moon at maz / 34 deg
const st = (name, az, el, o = {}) => ({ name, az, el, sun: 1, col: [1, 1, 1], fog: .012, fall: .1, exp: 1, night: 0, sat: 1, wb: [1, 1, 1], ...o });
const night = (name, maz, o = {}) => st(name, maz, 34, { night: 1, sat: .86, wb: [.88, .97, 1.14], ...o });
export const REGIONS = {
  japan: { title: 'Япония', sub: 'сакура и тории над озером', line: 'последний лепесток', states: [st('Закат', 128, 12, { fog: .010 }), st('Полдень', 200, 52, { fog: .004 }), st('Рассвет', 20, 9, { fog: .016 }), night('Ночь', 70, { fog: .006 })], dir: 3,
    layers: ['g_moss_grass', 'g_path', 'r_granite', 'g_petals'], tints: [[1, 1, 1], [1.38, 1.34, 1.24], [1, 1, 1], [1, 1, 1]], scales: [.5, .6, .22, .6], macro: [1.12, 1, .8], wet: .25,
    grass: { root: [.018, .036, .008], a: [.09, .19, .03], b: [.2, .24, .05], dry: .05 }, water: { amp: .13, scatter: [.016, .03, .027], absorb: [.52, .21, .19], flow: [0, 0] }, drift: 'petal', step: 'grass', path: 'dirt', third: 'grass' },
  china: { title: 'Китай', sub: 'карстовые горы в тумане', line: 'каменные острова', states: [st('Туманное утро', 24, 14, { fog: .015, fall: .055 }), st('Полдень', 250, 56, { fog: .010, fall: .06 }), st('Закат', 165, 9, { fog: .012, fall: .06 }), night('Ночь', 100, { fog: .014, fall: .06 })], dir: 1,
    layers: ['g_moss_grass', 'g_path', 'r_karst', 'g_forest'], tints: [[.88, 1, .86], [1.12, 1.16, 1.14], [1, 1, 1], [.62, .72, .55]], scales: [.5, .6, .22, .6], macro: [1.12, 1, .8], wet: .3,
    grass: { root: [.014, .032, .01], a: [.065, .17, .04], b: [.14, .22, .06], dry: .04 }, water: { amp: .13, scatter: [.035, .07, .05], absorb: [.48, .19, .23], flow: [.05, .01] }, drift: 'pollen', step: 'grass', path: 'dirt', third: 'dirt' },
  europe: { title: 'Европа', sub: 'лаванда, маки, старая мельница', line: 'там, где легла трава', states: [st('Золотой час', 158, 12, { fog: .007 }), st('Полдень', 250, 54, { fog: .003 }), st('Рассвет', 15, 9, { fog: .016, fall: .08 }), night('Ночь', 110, { fog: .005 })], dir: 3,
    layers: ['g_meadow', 'g_path', 'r_granite', 'g_path'], tints: [[1, 1, 1], [1.46, 1.42, 1.3], [1, 1, 1], [.75, .68, .62]], scales: [.5, .6, .22, .6], macro: [1.12, 1, .8], wet: .25,
    grass: { root: [.025, .038, .008], a: [.1, .19, .035], b: [.22, .25, .07], dry: .12 }, water: { amp: .3, scatter: [.012, .02, .017], absorb: [.45, .21, .24], flow: [.3, .05] }, drift: 'pollen', step: 'grass', path: 'dirt', third: 'dirt' },
  mountains: { title: 'Горы', sub: 'озеро под снежными пиками', line: 'выше кромки леса', states: [st('Ясное утро', -14, 25, { fog: .005, fall: .07 }), st('Полдень', 250, 56, { fog: .003 }), st('Закат', 160, 11, { fog: .008, fall: .07 }), night('Ночь', 80, { fog: .004 })], dir: 1,
    layers: ['g_meadow', 'g_gravel', 'r_granite', 'g_snow'], tints: [[.86, .98, .82], [1, 1, 1], [1, 1, 1], [1, 1, 1]], scales: [.5, .6, .09, .25], macro: [1.12, 1, .8], wet: .3,
    grass: { root: [.02, .036, .01], a: [.09, .17, .04], b: [.19, .21, .07], dry: .1 }, water: { amp: .17, scatter: [.012, .06, .08], absorb: [.75, .15, .11], flow: [0, 0] }, drift: 'pollen', step: 'grass', path: 'stone', third: 'snow' },
  desert: { title: 'Пустыня', sub: 'дюны, руины и оазис', line: 'в тени дюны', states: [st('Закат', 152, 17, { fog: .006 }), st('Полдень', 250, 62, { fog: .003 }), st('Рассвет', 12, 13, { fog: .010 }), night('Звёздная ночь', 75, { fog: .003 })], dir: 3,
    layers: ['g_sand', 'g_sand', 'r_sandstone', 'g_meadow'], tints: [[1, 1, 1], [.8, .76, .72], [1, 1, 1], [1, 1, 1]], scales: [.35, .6, .22, .6], macro: [1.06, .96, .86], wet: .2, ripples: 1,
    grass: { root: [.03, .035, .01], a: [.13, .17, .04], b: [.25, .22, .08], dry: .25 }, water: { amp: .1, scatter: [.016, .05, .048], absorb: [.6, .19, .16], flow: [0, 0] }, drift: 'sand', step: 'sand', path: 'sand', third: 'grass' },
};
export const ORDER = Object.keys(REGIONS);
