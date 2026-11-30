// The Christmas tree, drawn in a web worker: a dinky fir on December 1 that grows grand and is
// trimmed day by day until the star on the 25th. Designed in sketches/christmas/tree.html.
// The first part is the garland's pen, copied from garland.js; the two could share one file.
const params = new URLSearchParams(location.search);
let pieces = [], capturing = 0, phases = [], things = [], runs = new Map(), nesting = 0;
const CEDAR = {
  bold: { amount: 1.5, size: 1.22, fine: .92, trail: 1.1 },
  lacy: { amount: 1.15, size: 1.05, fine: 1.45, trail: 1.1 },
  trailing: { amount: .7, size: .95, fine: 1.15, trail: 1.65 },
}[params.get('cedar')] || { amount: 1.38, size: 1.18, fine: .95, lace: .2, trail: 1.4 };
const phase = name => phases.push([marks.length, name]);
const TAU = Math.PI * 2;
const INK = '#1c1713', CREAM = '#fbf5e6', RED = '#bd2c25', DEEP = '#7d1b17', GOLD = '#d3a548';
// Holly in rich spruce greens, set off by pale pastel sage.
const HOLLY = ['#34542f', '#46693c', '#58795a'], PASTELS = ['#c3d6bb', '#d7e2c9', '#aec7ae'];
const PALE_HOLLY = params.get('holly') !== 'veins';   // ?holly=veins drops the pale leaves behind
// Soft body color under the pen work, from the deepest foliage to the front.
const TONES = [['#8fa283', '#718a66'], ['#4d6b3c', '#7c9468'], ['#cfdcb8', '#b3c79c', '#97ae82']];
const MASS = '#455c37', BARK = '#4a3123';
const PEN = '#233019';   // a green-black pen, softer than ink on the foliage

let R, W, H, s, T0, keepOut, marks, clips, taken, balls;

// mulberry32: one seed, one garland.
const rng = a => () => {
  a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const rr = (a, b) => a + R() * (b - a);
const pick = list => list[R() * list.length | 0];

// True when a circle stays off the words.
const clear = (x, y, r = 3) => keepOut.every(box => Math.hypot(
  Math.max(box.left - x, 0, x - box.right),
  Math.max(box.top - y, 0, y - box.bottom)) > r);
const allClear = (points, r) => points.every(([x, y]) => clear(x, y, r));

// Claims a spot for a trimming, so they nestle together without piling up.
function claim(x, y, r) {
  if (taken.some(([a, b, c]) => Math.hypot(x - a, y - b) < (r + c) * .78)) return false;
  taken.push([x, y, r]);
  return true;
}

// ---------- drawing in SVG ----------

const n = v => Math.round(v * 10) / 10;
const xy = ([x, y]) => `${n(x)} ${n(y)}`;
const add = ([x, y], angle, d) => [x + Math.cos(angle) * d, y + Math.sin(angle) * d];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function path(d, fill = 'none', stroke, width, extra = '') {
  marks.push(`<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${n(width)}"` : ''}${extra}/>`);
}

const circle = (x, y, r, fill, stroke, width) =>
  path(`M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`, fill, stroke, width);

// A pen stroke: thick where the nib lands, fine where it lifts.
function nib(a, c, b, width) {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
  return `M${xy(add(a, angle, width / 2))}Q${xy(add(c, angle, width / 4))} ${xy(b)}Q${xy(add(c, angle, -width / 4))} ${xy(add(a, angle, -width / 2))}Z`;
}

// A flourish that winds tighter as it goes. Left out entirely if it would meet the words.
function curl(from, a, len, turn, width, color = INK) {
  const steps = 30, line = [from];
  for (let i = 0; i < steps; i++) {
    a += turn * (.02 + .52 * (i / steps) ** 2);
    line.push(add(line[i], a, len / steps));
  }
  if (!allClear(line)) return;
  const edge = side => line.map((p, i) => {
    const q = line[Math.min(steps, i + 1)], o = line[Math.max(0, i - 1)];
    return add(p, Math.atan2(q[1] - o[1], q[0] - o[0]) + Math.PI / 2, side * width / 2 * (1 - i / steps * .75));
  });
  const [one, two] = [edge(1), edge(-1)], upto = k => `M${[...one.slice(0, k + 1), ...two.slice(0, k + 1).reverse()].map(xy).join('L')}Z`;
  path(upto(steps), color);
  if (!capturing) runs.set(marks.length - 1, { steps, upto });
  return line[steps];
}

// ---------- branches: all of them grow out of the vine ----------

// A curve that reports both position and direction along its length.
const curve = (a, b, c, d) => t => {
  const u = 1 - t;
  const p = [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
  const q = [0, 1].map(i => u * u * (b[i] - a[i]) + 2 * u * t * (c[i] - b[i]) + t * t * (d[i] - c[i]));
  return { p, a: Math.atan2(q[1], q[0]) };
};

// A woody stroke that thins from root to tip.
function wood(at, from, to, color = BARK) {
  const left = [], right = [];
  for (let i = 0; i <= 10; i++) {
    const { p, a } = at(i / 10), half = (from + (to - from) * i / 10) / 2;
    left.push(add(p, a + Math.PI / 2, half));
    right.unshift(add(p, a - Math.PI / 2, half));
  }
  path(`M${[...left, ...right].map(xy).join('L')}Z`, color);
}

// A branch sets off along its parent's direction, then bends outward and sags.
function sprout(root, heading, side, len, spread) {
  const out = heading + side * spread;
  const end = add(add(root, heading, len * .4), out, len * .64);
  end[1] += len * .1;
  return curve(root, add(root, heading, len * .36), add(end, out, -len * .3), end);
}

const roomFor = at => [.25, .5, .75, 1].every(f => clear(...at(f).p, 5));

// Soft needles: each is a plump rounded stroke with a fine pen line over it.
function bristle(at, len, layer, tone, { gap, long, lean, bend, droop, soft }) {
  const needles = [];
  const needle = (root, a, arc, l) => {
    const tip = add(root, a - arc, l);
    tip[1] += l * droop;
    if (clear(...tip, 4)) needles.push([root, add(root, a + arc * .6, l * .55), tip]);
  };
  const step = gap * [1.05, 1.15, 1.3][layer] * s / len;
  for (let f = rr(.03, .1); f < .96; f += step) {
    for (const side of [-1, 1]) {
      const { p, a } = at(Math.min(1, f + (side > 0 ? step / 2 : 0)));
      needle(p, a + side * lean * rr(.8, 1.2), side * bend * rr(.6, 1.3), long * (1 - f * .35) * rr(.82, 1.14));
    }
  }
  const { p, a } = at(1);
  for (const turn of [-.34, 0, .34]) needle(p, a + turn, turn * bend, long * .7);
  if (!needles.length) return;
  const stroke = (drop, color, width) => path(needles.map(([a, c, b]) =>
    `M${n(a[0])} ${n(a[1] + drop)}Q${n(c[0])} ${n(c[1] + drop)} ${n(b[0])} ${n(b[1] + drop)}`).join(''),
    'none', color, width * s, ' stroke-linecap="round"');
  stroke(0, tone, soft);
  stroke(s, layer ? PEN : '#506845', layer ? 1.05 : .9);
}

// Sizes follow the garland more than the branch, as on a real tree.
const reach = (len, share) => Math.min(len * share, T0 * share * .8);

// Pine: long, flowing needles that droop.
function pine(at, len, layer) {
  // Darker than its neighbours in front, so the textures stand apart.
  const tone = layer === 2 ? pick(['#3f5f34', '#5d7d5c', '#6d8447']) : pick(TONES[layer]);
  bristle(at, len, layer, tone, { gap: 4.8, long: reach(len, .48), lean: .6, bend: .34, droop: .22, soft: layer ? 3.4 : 2.8 });
  wood(at, 3 * s, .5 * s);
}

// Fir: a fluffy brush of short needles on side twigs.
function fir(at, len, layer) {
  const tone = pick(TONES[layer]), texture = { gap: 5, long: reach(len, .22), lean: .88, bend: .18, droop: .06, soft: layer ? 4.4 : 3.6 };
  [.18, .42].forEach((f, i) => {
    const { p, a } = at(f), long = len * .52 * (1 - f * .5);
    const twig = sprout(p, a, i ? -1 : 1, long, rr(.6, .9));
    if (!roomFor(twig)) return;
    bristle(twig, long, layer, tone, texture);
    wood(twig, 1.6 * s, .4 * s);
  });
  bristle(at, len, layer, tone, texture);
  wood(at, 3 * s, .5 * s);
}

// Plume: soft, swooping locks, the storybook one.
function plume(at, len, layer) {
  const tone = pick(TONES[layer]), swoop = (Math.cos(at(.5).a) >= 0 ? 1 : -1) * rr(.5, .95);
  const lock = (root, a, l, turn) => {
    const middle = add(root, a, l * .55), tip = add(middle, a + turn, l * .5);
    const out = a + turn * .5 - Math.sign(turn) * Math.PI / 2, wide = l * .22;
    const outer = add(middle, out, wide), inner = add(middle, out, -wide * .12);
    const from = add(root, out, wide * .2), back = add(root, out, -wide * .2);
    if (![outer, inner, tip].every(point => clear(...point))) return;
    path(`M${xy(from)}Q${xy(outer)} ${xy(tip)}Q${xy(inner)} ${xy(back)}Z`, tone, PEN, (layer ? 1.05 : .6) * s);
    if (layer) path(nib(add(root, a, l * .12), add(middle, out, wide * .36), mix(middle, tip, rr(.35, .7)), 1.6 * s), PEN);
  };
  wood(at, 3 * s, .5 * s);
  for (let i = 0; i < 6; i++) {
    const f = i / 6 * .72, side = i % 2 ? 1 : -1, { p, a } = at(f);
    lock(p, a + side * rr(.3, .7) - swoop * .25, len * rr(.42, .58) * (1 - f * .25), swoop * rr(.7, 1.25));
  }
  const { p, a } = at(.74);
  lock(p, a - swoop * .2, len * .56, swoop);
}

// Cedar: a flat, lacy frond. Branchlets fan forward from the twig, each feathered again.
function cedar(at, len, color, fine, broad = 1) {
  let d = '';
  const sprig = (root, bend, tip, width) => {
    if (clear(...tip, 3) && clear(...root, 3)) d += nib(root, bend, tip, width * s);
  };
  const branchlet = (root, a, side, long) => {
    const bend = add(root, a + side * .16, long * .55), tip = add(root, a - side * .16, long);
    const thin = Math.sqrt(fine);
    sprig(root, bend, tip, 3.8 / thin);
    for (const f of fine > 1.2 ? [.15, .3, .45, .6, .74] : [.2, .42, .63]) {
      const from = mix(mix(root, bend, f), mix(bend, tip, f), f), reach = long * .42 * (1 - f * .6);
      for (const turn of [-1, 1]) {
        const out = a - side * .16 * f + turn * rr(.55, .75);
        sprig(from, add(from, out + turn * .12, reach * .55), add(from, out - turn * .14, reach), 3 / thin);
      }
    }
  };
  let side = R() < .5 ? 1 : -1;
  for (let f = .08; f < .86; f += rr(6.5, 8.5) * s / len / fine ** .6) {
    const { p, a } = at(f);
    side = -side;
    branchlet(p, a + side * rr(.55, .82), side, len * .46 * broad * (1 - f * .62));
  }
  const { p, a } = at(.82);
  branchlet(p, a, side, len * .26 * broad);
  if (!d) return;
  // The pen goes down first, so only the frond's outer edge shows a line.
  path(d, PEN, PEN, 1.7 * s, ' stroke-linejoin="round"');
  path(d, color);
  wood(at, 2.2 * s, .4 * s);
}

// Lays cedar over the needles, and lets it trail loosely off every open end.
function trailCedar(lines, T, ends) {
  const greens = ['#4d6b3c', '#718a66', '#8fa283', '#b3c79c', '#7c9468', '#5d7d5c', '#5f7f6e', '#6d8447', '#39532f'];
  const lay = (p, turn, len, colors = greens) => {
    const at = sprout([p.x, p.y], p.a, Math.sign(turn) || 1, len, Math.abs(turn));
    if (!roomFor(at)) return;
    const color = pick(colors);
    // Now and then a finer frond, for a little delicacy.
    cedar(at, len, color, CEDAR.lace && R() < CEDAR.lace ? 1.45 : CEDAR.fine);
  };
  for (const line of lines) {
    let side = 1;
    for (let d = line.length * .86; d > T * .3; d -= T * rr(.55, .85) / CEDAR.amount) {
      const p = line.at(d);
      side = -side;
      lay(p, side * rr(.25, .7), Math.max(p.t, T * .6) * rr(.9, 1.25) * CEDAR.size, ['#8fa283', '#b3c79c', '#7c9468', '#718a66', '#9fb7a2', '#5f7f6e', '#6d8447', '#4d6b3c', '#39532f']);
    }
  }
  // Loose ends: the side sprigs and the tails.
  for (const line of ends)
    for (const [back, turn, long] of [[.16, -.5, .9], [.1, .45, 1], [.02, .06, 1.15]])
      lay(line.at(line.length * (1 - back)), turn, T * long * CEDAR.trail);
}

// One leaf, its edge either smoothly round or sharp like holly.
function leaf(base, angle, len, wide, fill, spiky, vein = INK) {
  const at = (x, y) => add(add(base, angle, x), angle + Math.PI / 2, y);
  const w = u => wide * Math.sin(Math.max(0, Math.min(1, u)) * Math.PI);
  const edge = [at(0, 0)];
  let d = `M${xy(edge[0])}`;
  for (const side of [-1, 1])
    for (let i = 1; i <= 4; i++) {
      const t = side < 0 ? i / 4 : 1 - i / 4, mid = side < 0 ? t - .125 : t + .125;
      const c = at(mid * len, side * w(mid) * (spiky ? .45 : 1.14)), p = at(t * len, side * w(t) * (spiky ? 1.35 : 1));
      d += `Q${xy(c)} ${xy(p)}`;
      edge.push(c, p);
    }
  if (!allClear(edge)) return;
  path(d + 'Z', fill, INK, 1.3 * s);
  let veins = nib(at(0, 0), at(len * .5, wide * .14), at(len * .9, 0), 2 * s);
  for (let i = 1; i < 5; i++) {
    const x = i * len / 5.4;
    for (const side of [-1, 1])
      veins += nib(at(x, 0), at(x + len * .09, side * wide * .26), at(x + len * .15, side * w(x / len + .12) * .66), 1.2 * s);
  }
  path(veins, vein);
}

// ---------- the line the garland hangs along ----------

function strand(points, thick) {
  const fine = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(o => points[Math.max(0, Math.min(points.length - 1, i + o))]);
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      fine.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
  }
  fine.push(points[points.length - 1]);
  const along = [0];
  for (let i = 1; i < fine.length; i++)
    along.push(along[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const length = along[along.length - 1];
  const at = d => {
    let i = 1;
    while (i < fine.length - 1 && along[i] < d) i++;
    const [x0, y0] = fine[i - 1], [x, y] = fine[i], f = Math.max(0, Math.min(1, d / length));
    return { x, y, a: Math.atan2(y - y0, x - x0), f, t: thick(f) };
  };
  return { length, at, least: 0 };
}

// One continuous soft mass behind everything, its edge toothed the way the needles run.
function mass(line, dx, dy, girth, fill, tooth = 1) {
  const sides = [[], []];
  for (let d = 0; d <= line.length; d += 9 * s) {
    const p = line.at(d);
    [1, -1].forEach((side, i) => {
      const out = p.a + side * Math.PI / 2;
      sides[i].push(add([p.x + dx, p.y + dy], out, p.t * girth * .72),
        add(add([p.x + dx, p.y + dy], out, p.t * girth * (tooth ? rr(1.05, 1.4) : .8)), p.a, 8 * s * tooth));
    });
  }
  const outline = [...sides[0], ...sides[1].reverse()].filter(point => clear(...point));
  path(`M${outline.map(xy).join('L')}Z`, fill);
}

// Two stems twisting round each other: the source of every branch.
function vine(line, T) {
  for (const phase of [0, Math.PI]) {
    const left = [], right = [];
    for (let d = 0; d <= line.length; d += 5 * s) {
      const p = line.at(d), sway = Math.sin(d / (T * .3) + phase) * T * .055;
      const point = add([p.x, p.y], p.a + Math.PI / 2, sway), half = (4.6 - 3.4 * d / line.length) * s / 2;
      if (!clear(...point, 5)) break;
      left.push(add(point, p.a + Math.PI / 2, half));
      right.unshift(add(point, p.a - Math.PI / 2, half));
    }
    if (left.length > 1) path(`M${[...left, ...right].map(xy).join('L')}Z`, BARK);
  }
}

function greenery(lines, layer, gap, size) {
  for (const line of lines) {
    let side = 1, texture, patch = 0;
    // Tip first, so each branch covers where the next one down joins the vine.
    for (let d = line.length * .97; d > 0;) {
      const p = line.at(d), body = Math.max(p.t, line.least);
      side = -side;
      const len = body * rr(.72, 1.08) * size;
      const at = sprout([p.x, p.y], p.a, side, len, rr(.3, 1.05));
      if (patch-- <= 0) {
        texture = pick([pine, fir, plume].filter(next => next !== texture));
        patch = 1 + R() * 3 | 0;
      }
      if (roomFor(at)) texture(at, len, layer);
      d -= body * gap * rr(.75, 1.25);
    }
  }
}

// ---------- trimmings ----------

// ---------- a loose pen: wobbling outlines that swell and thin, as a hand draws them ----------

// Wobble has its own dice, seeded by where a thing sits, so it never disturbs the layout.
let J = rng(1);
const jitterAt = (x, y) => { J = rng(Math.imul(Math.round(x * 8) + 7919, 2654435761) ^ Math.round(y * 8)); };
const shake = much => (J() - .5) * 2 * much;

// A smooth line through a few guiding points.
function spline(points, closed = true, steps = 7) {
  const count = points.length, line = [];
  const get = i => points[closed ? (i + count) % count : Math.max(0, Math.min(count - 1, i))];
  for (let i = 0; i < count - (closed ? 0 : 1); i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(o => get(i + o));
    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      line.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)));
    }
  }
  if (!closed) line.push(points[count - 1]);
  return line;
}

// The direction pointing out of a line at each point.
function outward(line, closed) {
  const count = line.length;
  let area = 0;
  for (let i = 0; i < count; i++) area += line[i][0] * line[(i + 1) % count][1] - line[(i + 1) % count][0] * line[i][1];
  return line.map((p, i) => {
    const q = line[closed ? (i + 1) % count : Math.min(count - 1, i + 1)], o = line[closed ? (i + count - 1) % count : Math.max(0, i - 1)];
    return Math.atan2(q[1] - o[1], q[0] - o[0]) + (area > 0 ? -1 : 1) * Math.PI / 2;
  });
}

function loose(line, amount, closed = true) {
  const out = outward(line, closed), one = J() * TAU, two = J() * TAU;
  return line.map((p, i) => add(p, out[i], amount * (.65 * Math.sin(i * .42 + one) + .35 * Math.sin(i * 1.07 + two))));
}

const poly = (line, close = true) => `M${line.map(xy).join('L')}${close ? 'Z' : ''}`;

// Ink that presses harder underneath and lifts here and there.
function pen(line, width, closed = true) {
  const out = outward(line, closed), count = line.length, phase = J() * TAU, swells = 2 + J() * 3;
  const edges = [[], []];
  line.forEach((p, i) => {
    const weight = closed ? 1 + .7 * Math.max(0, .35 * Math.cos(out[i]) + .85 * Math.sin(out[i])) : 1.25 - 1.1 * Math.abs(i / (count - 1) - .45);
    const half = width * weight * (.24 + .23 * Math.abs(Math.sin(phase + i / count * swells * Math.PI)));
    edges[0].push(add(p, out[i], half));
    edges[1].push(add(p, out[i], -half));
  });
  return closed ? poly(edges[0]) + poly(edges[1].reverse()) : poly([...edges[0], ...edges[1].reverse()]);
}

// Quick pen strokes gathering on the shadowed side.
function hatching(line, length, width) {
  const out = outward(line, true);
  let d = '';
  for (let i = 0; i < line.length; i += 2) {
    if (.55 * Math.cos(out[i]) + .83 * Math.sin(out[i]) < .72) continue;
    const from = add(line[i], out[i], -width * .4), to = add(from, out[i] + Math.PI + .55, length * (.5 + J() * .7));
    d += nib(from, add(mix(from, to, .5), out[i], -length * .12), to, width);
  }
  return d;
}

// Tufts of fur or fluff flicking off an outline.
function tufts(line, every, length, width) {
  const out = outward(line, true);
  let d = '';
  for (let i = 0; i < line.length; i += every) {
    const from = add(line[i], out[i], -length * .25), lean = out[i] + .7 + shake(.35);
    d += nib(from, add(from, lean - .35, length * .65), add(from, lean, length * (.8 + J() * .6)), width);
  }
  path(d, INK);
}

// A whole drawn shape: color a touch off its lines, shading, then the pen.
function inked(points, fill, { w = 2.2, amount = .9, off = 1.2, hatch = 0, closed = true, steps = 7 } = {}) {
  const line = loose(spline(points, closed, steps), amount, closed);
  if (fill) path(poly(line.map(([x, y]) => [x + off * .7, y + off * .5])), fill);
  if (hatch) path(hatching(line, hatch, w * .62), INK, null, 0, ' opacity=".7"');
  path(pen(line, w, closed), INK);
  return line;
}

// Draws something onto a layer of its own, so it can move without repainting the rest.
function movable(kind, pivot, work, name = 'bauble') {
  const still = marks;
  marks = [];
  capturing++;
  work();
  capturing--;
  if (marks.length) pieces.push({ kind, name, pivot, markup: marks.join('') });
  marks = still;
}

// Names a part of a drawing that moves within its piece.
function group(name, work) {
  marks.push(`<g class="${name}">`);
  work();
  marks.push('</g>');
}

// Everything drawn inside stays within the outline.
function within(line, draw) {
  const id = 'c' + clips++;
  marks.push(`<clipPath id="${id}"><path d="${poly(line)}"/></clipPath><g clip-path="url(#${id})">`);
  draw();
  marks.push('</g>');
}

// ---------- trimmings ----------

function star(x, y, r, points = 5) {
  if (!clear(x, y, r * 1.25 + 3)) return;
  const tips = [];
  for (let i = 0; i < points * 2; i++) {
    const a = i * Math.PI / points - Math.PI / 2 + rr(-.1, .1);
    tips.push(add([x, y], a, r * (i % 2 ? .36 : rr(.85, 1.25))));
  }
  jitterAt(x, y);
  const edge = tips.flatMap((p, i) => [0, .25, .5, .75].map(f => mix(p, tips[(i + 1) % tips.length], f)));
  const line = loose(edge, r * .05);
  path(poly(line), GOLD);
  path(pen(line, 1.5 * s), INK);
}

// A lumpy little round thing: berries and beads.
function pebble(x, y, r, fill, width) {
  const around = Array.from({ length: 6 }, (_, i) => add([x, y], i * TAU / 6 + shake(.2), r * (1 + shake(.16))));
  const line = inked(around, fill, { w: width, amount: r * .03, off: .7, steps: 4 });
  path(nib([x - r * .55, y + r * .05], [x - r * .5, y - r * .55], [x + r * .05 + shake(r * .1), y - r * .55], r * .26), CREAM);
  return line;
}

function berries(x, y, r, root) {
  if (!clear(x, y, r * 4.8) || balls.some(([a, b, c]) => Math.hypot(x - a, y - b) < c + r * 2)) return;
  if (root) stalk(root, [x, y - r * 2.6], 2.4);
  const bunch = Array.from({ length: 4 + R() * 5 | 0 }, (_, i) => [x + (i % 3 - 1) * r * 1.5 + rr(-2.5, 2.5), y + (i / 3 | 0) * r * 1.35 + rr(-2.5, 2.5), r * rr(.75, 1.15)]);
  path(bunch.map(([bx, by]) => nib([x, y - r * 2.6], [bx, y - r * 1.4], [bx, by], 2 * s)).join(''), INK);
  jitterAt(x, y);
  for (const [bx, by, br] of bunch) pebble(bx, by, br, RED, 1.4 * s);
}

// A stalk joining a trimming to the vine.
function stalk(root, [x, y], width = 3) {
  const a = root.a, reach = Math.hypot(x - root.x, y - root.y);
  wood(curve([root.x, root.y], add([root.x, root.y], a, reach * .5), mix([root.x, root.y], [x, y], .7), [x, y]), width * s, 1.4 * s);
}

// Holly: the little pop of green.
function holly(x, y, size, root) {
  if (!claim(x, y, size * .8)) return;
  if (root) stalk(root, [x, y]);
  const start = rr(0, TAU);
  // Pale leaves peek out between the dark ones. Fixed sizes leave the rest of the garland unmoved.
  if (PALE_HOLLY)
    for (let i = 0; i < 3; i++)
      leaf([x, y], start + (i + .5) * TAU / 3, size * .96, size * .27, PASTELS[i], true, '#6d8a62');
  for (let i = 0; i < 3; i++)
    leaf([x, y], start + i * TAU / 3 + rr(-.35, .35), size * rr(.85, 1.15), size * rr(.28, .34), HOLLY[i], true, PASTELS[0]);
  berries(x, y, size * .13);
}

function cone(x, y, len, lean, root) {
  if (!clear(x, y, len * .7) || !claim(x, y, len * .4)) return;
  if (root) stalk(root, add([x, y], lean - Math.PI / 2, 0));
  const at = (dx, dy) => add(add([x, y], lean, dx), lean + Math.PI / 2, dy);
  path(`M${xy(at(0, -len * .52))}C${xy(at(len * .46, -len * .42))} ${xy(at(len * .34, len * .4))} ${xy(at(0, len * .54))}C${xy(at(-len * .34, len * .4))} ${xy(at(-len * .46, -len * .42))} ${xy(at(0, -len * .52))}Z`, '#33261a', INK, 1.4 * s);
  // Tip first, so each higher row of scales overlaps the one below.
  for (let row = 5; row >= 0; row--) {
    const t = row / 5, half = len * .34 * Math.sin(.55 + t * 2.15), yy = (t - .52) * len * .86;
    const across = Math.max(2, Math.round(half / len * 9));
    for (let i = 0; i < across; i++) {
      const u = (i + .5) / across * 2 - 1, h = len * rr(.15, .18) * (1 - Math.abs(u) * .18);
      const cx = u * half, cy = yy + (1 - u * u) * len * .05, turn = lean - u * .85;
      const q = (a, b) => xy(add(add(at(cx, cy), turn, a * h), turn + Math.PI / 2, b * h));
      path(`M${q(-.75, -.35)}C${q(-.8, .45)} ${q(-.25, .75)} ${q(0, 1.2)}C${q(.25, .75)} ${q(.8, .45)} ${q(.75, -.35)}Q${q(0, .1)} ${q(-.75, -.35)}Z`, u < .1 ? '#c3a371' : '#87693f', INK, 1.15 * s);
      path(`M${q(-.4, .45)}Q${q(-.1, .65)} ${q(0, .98)}`, 'none', '#f0dfba', 1.2 * s);
    }
  }
}

const PAINT = [[RED, CREAM], [CREAM, RED], [RED, CREAM], [CREAM, INK]];

function bauble(x, y, r, style, tie, root) {
  const tall = style % 7 === 3 ? 1.26 : 1;
  if (!clear(x, y, r * tall + 5) || !clear(x, y - r * tall - r * .4, 5) || !claim(x, y, r)) return false;
  if (root) stalk(root, [x, y - r * tall * .8]);
  if (tie) {
    path(nib(tie, [x + rr(-12, 12), (tie[1] + y) / 2], [x, y - r * tall - r * .3], 2.2 * s), INK);
    curl([x, y - r * tall - r * .3], rr(-2.5, -.6), r * 1.6, R() < .5 ? 1 : -1, 1.7 * s);
  }
  const [base, mark] = PAINT[style % PAINT.length], top = y - r * tall;
  const P = (dx, dy) => xy([x + dx * r, y + dy * r]);
  jitterAt(x, y);
  const point = style % 5 === 2 && tall === 1;
  const around = Array.from({ length: 9 }, (_, i) => {
    const a = -Math.PI / 2 + i * TAU / 9, grow = 1 + shake(.075) + (Math.sin(a) > .5 ? .05 : 0);
    return [x + Math.cos(a) * r * grow, y + Math.sin(a) * r * tall * grow];
  });
  if (point) around.splice(5, 0, [x + r * shake(.2), y + r * 1.42]);
  const body = loose(spline(around), r * .018);
  balls.push([x, y, r * tall]);
  path(poly(body.map(([a, b]) => [a + 1.3 * s, b + .8 * s])), base);
  const stroke = (points, width) => path(poly(loose(spline(points, false), r * .035, false), false), 'none', mark, width * r, ' stroke-linecap="round"');
  const band = (at, dip, width) => stroke([[x - r * 1.2, y + (at - dip) * r], [x, y + (at + dip) * r], [x + r * 1.2, y + (at - dip * 1.3) * r]], width);
  within(body, () => {
    const kind = style % 7;
    if (kind === 0) {                    // a hand-wound spiral
      stroke(Array.from({ length: 22 }, (_, i) => add([x - r * .16, y - r * .08], i * .86, r * i / 21 * 1.05)), .13);
    } else if (kind === 1) {             // wavy stripes
      for (const o of [-.48, .04, .55])
        stroke(Array.from({ length: 7 }, (_, i) => [x + (i / 3 - 1) * r * 1.1, y + (o + (i % 2 ? .13 : -.08) + shake(.04)) * r]), .15);
    } else if (kind === 2) {             // freckles of different sizes
      for (let row = -2; row <= 2; row++)
        for (let col = -2; col <= 2; col++)
          circle(x + (col + (row & 1) * .5 + shake(.14)) * r * .56, y + (row + shake(.14)) * r * .5, r * (.09 + J() * .08), mark);
    } else if (kind === 3) {             // ribs
      for (const w of [-.75, -.2, .38, .86])
        stroke([[x, y - r * tall], [x + w * r * .95, y - r * .3], [x + w * r, y + r * .45], [x + w * r * .2, y + r * tall]], .085);
    } else if (kind === 4) {             // belt of stars
      band(.02, .18, .56);
      for (let i = -1; i <= 1; i++) star(x + i * r * .56, y + r * (.2 - Math.abs(i) * .12), r * .22);
    } else if (kind === 5) {             // curls between two bands
      band(-.5, .14, .1);
      band(.56, .18, .1);
      for (let i = -1; i <= 1; i++)
        stroke(Array.from({ length: 9 }, (_, k) => add([x + i * r * .6, y + r * .07], k * .95 + i, r * k / 8 * .24)), .075);
    } else {                             // zigzags
      for (const o of [-.3, .34])
        stroke(Array.from({ length: 7 }, (_, i) => [x + (i / 3 - 1) * r * 1.05, y + (o + (i % 2 ? .2 : -.08) + shake(.05)) * r]), .12);
    }
    path(`M${P(1.05, -.5)}C${P(.7, .7)} ${P(-.2, tall * .92)} ${P(-.9, .62)}L${P(-1, 2)}L${P(1.5, 2)}Z`, 'rgba(35,14,10,.18)');
    path(hatching(body, r * .62, 1.25 * s), INK, null, 0, ' opacity=".8"');
  });
  path(pen(body, Math.min(2.4 * s, r * .15)), INK);
  path(nib([x - r * .7, y + r * .12], [x - r * .72, y - r * .58], [x - r * .16, y - r * tall * .7], r * .16), CREAM);
  path(nib([x - r * .66, y + r * .34], [x - r * .62, y + r * .42], [x - r * .54, y + r * .48], r * .09), CREAM);
  const lean = shake(.1);
  inked([[x - r * .28, top + r * .06], [x - r * (.24 - lean), top - r * .27], [x + r * (.2 + lean), top - r * .32], [x + r * .28, top + r * .03], [x, top - r * .02]],
    GOLD, { w: 1.5 * s, amount: r * .008, off: .5, steps: 5 });
  curl([x + lean * r, top - r * .3], -Math.PI / 2 - .5 + lean * 3, r * .95, 1, 1.5 * s);
  return true;
}

function ribbon([x, y], drift, len, wide) {
  const at = (a, b) => [x + a * drift, y + b * len];
  const middle = spline([at(-.05, 0), at(-.28, .28), at(.5, .5), at(.3, .74), at(.98, .93)], false, 6);
  const turn = outward(middle, false), phase = J() * TAU;
  const half = i => wide * (.28 + .3 * Math.abs(Math.cos(phase + i / middle.length * 5.5)));
  const left = middle.map((p, i) => add(p, turn[i], half(i))), right = middle.map((p, i) => add(p, turn[i], -half(i)));
  const end = middle.length - 1, notch = mix(middle[end], middle[end - 4], .8);
  const edge = loose([...left, notch, ...right.reverse()], wide * .03);
  if (!allClear(edge)) return;
  path(poly(edge.map(([a, b]) => [a + .9, b + .6])), RED);
  path(nib(middle[1], mix(middle[6], left[6], .4), middle[12], wide * .34) + nib(middle[end - 3], mix(middle[end - 9], right[right.length - 1 - (end - 9)], .4), middle[end - 14], wide * .26), DEEP);
  path(pen(edge, 1.7 * s), INK);
}

function bow(x, y, k, lean) {
  jitterAt(x, y);
  ribbon([x - 9 * k, y + 5 * k], -34 * k, 136 * k, 20 * k);
  ribbon([x + 3 * k, y + 7 * k], 30 * k, 104 * k, 18 * k);
  // Four loops, no two alike, sagging under their own weight.
  for (const [side, size, lift] of [[-1, 1.05, -.12 + lean], [1, .86, -.55 + lean], [-1, .62, .62], [1, .72, .34]]) {
    const turn = (a, b) => add([x, y], Math.atan2(b + shake(3), a * side) + lift * side, Math.hypot(a + shake(3), b) * size * k);
    const outline = [turn(0, -5), turn(16, -24), turn(40, -46), turn(68, -42), turn(80, -18), turn(70, 12), turn(46, 24), turn(20, 14), turn(0, 7)];
    if (!allClear(outline)) continue;
    inked(outline, RED, { w: 2.2 * s, amount: .8 * k, hatch: 13 * k });
    inked([turn(17, -3), turn(34, -22), turn(56, -29), turn(64, -13), turn(50, 2), turn(30, 3)], DEEP, { w: 1.3 * s, amount: .8 * k, off: .8 });
    let folds = '';
    for (const [from, via, to] of [[[3, -5], [9, -17], [27, -28]], [[5, -1], [13, -8], [24, -12]], [[5, 4], [14, 11], [28, 11]], [[72, 6], [68, -1], [62, -3]]])
      folds += nib(turn(...from), turn(...via), turn(...to), 3 * k);
    path(folds, INK);
    path(nib(turn(30, -34), turn(54, -43), turn(70, -27), 3.4 * k), '#f3b3a0');
  }
  const knot = [[-11, -9], [1, -15], [12, -7], [10, 11], [-2, 17], [-12, 7]].map(([a, b]) => [x + a * k, y + b * k]);
  inked(knot, RED, { w: 2.1 * s, amount: .5 * k, hatch: 8 * k });
  path([-4, 3].map(o => nib([x + o * k, y - 9 * k], [x + (o + 4) * k, y], [x + (o - 2) * k, y + 11 * k], 2.4 * k)).join(''), INK);
}

// A loose string of beads looping across the front.
function beads(a, b, sag, r) {
  const control = [(a.x + b.x) / 2, Math.max(a.y, b.y) + sag];
  const on = t => mix(mix([a.x, a.y], control, t), mix(control, [b.x, b.y], t), t);
  const line = Array.from({ length: 41 }, (_, i) => on(i / 40));
  if (!allClear(line, r * 2)) return;
  jitterAt(a.x, a.y);
  path(pen(loose(line, 1.4 * s, false), 1.6 * s, false), INK);
  const count = Math.hypot(b.x - a.x, b.y - a.y) / (r * 2.6) | 0;
  for (let i = 1; i < count; i++) {
    const [x, y] = on(i / count);
    const size = r * (i % 5 ? .88 : 1.35);
    pebble(x + shake(1.2 * s), y + shake(1.2 * s), size, i % 5 === 0 ? GOLD : i % 2 ? RED : CREAM, 1.25 * s);
  }
}

// ---------- the open space: Seussian frills ----------

// A meandering line: it heads off one way, sways, and winds up tight at the end.
function meander(from, heading, length, sway, curlUp, steps = 48) {
  const line = [from], phase = rr(0, TAU), waves = rr(1.1, 1.9);
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const a = heading + sway * Math.sin(phase + t * waves * Math.PI) * (1 - t) + curlUp * 5.2 * t ** 3;
    line.push(add(line[i], a, length / steps * (1.15 - .55 * t * t)));
  }
  const at = f => {
    const i = Math.max(0, Math.min(steps - 1, Math.floor(f * steps)));
    const [x0, y0] = line[i], [x1, y1] = line[i + 1], k = f * steps - i;
    return { p: [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k], a: Math.atan2(y1 - y0, x1 - x0) };
  };
  return { line, at };
}

// A band along a line, with a width that varies along it.
function band(line, width, fill, stroke) {
  const sides = [1, -1].map(side => line.map((p, i) => {
    const q = line[Math.min(line.length - 1, i + 1)], o = line[Math.max(0, i - 1)];
    return add(p, Math.atan2(q[1] - o[1], q[0] - o[0]) + Math.PI / 2, side * width(i / (line.length - 1)) / 2);
  }));
  const upto = k => `M${[...sides[0].slice(0, k + 1), ...sides[1].slice(0, k + 1).reverse()].map(xy).join('L')}Z`;
  path(upto(line.length - 1), fill, stroke, 1.4 * s);
  if (!capturing) runs.set(marks.length - 1, { steps: line.length - 1, upto });
}

function frill(kind, from, target, T) {
  const heading = Math.atan2(target[1] - from[1], target[0] - from[0]);
  const reach = Math.hypot(target[0] - from[0], target[1] - from[1]);
  const turn = R() < .5 ? 1 : -1;
  for (let tries = 0, scale = 1.25; tries < 4; tries++, scale *= .8) {
    const curlUp = kind === 1 ? turn * rr(1.1, 1.35) : turn * rr(.7, 1);
    const { line, at } = meander(from, heading - turn * .35, reach * scale + T * .35, rr(.5, 1), curlUp);
    if (!allClear(line, 5) || line.some(([x]) => x < 6 || x > W - 6)) continue;
    if (kind === 0) {                // a ribbon that twists as it goes
      const twist = rr(0, TAU);
      band(line, f => T * .12 * (.18 + .82 * Math.abs(Math.cos(twist + f * 10))) * (1 - f * .45), RED, INK);
      band(line.slice(4, 34), f => T * .035 * Math.max(0, Math.sin(twist + f * 9)), DEEP);
    } else if (kind === 1) {         // a frond of cedar curling over at its tip
      cedar(at, reach * scale + T * .35, pick(['#4d6b3c', '#718a66', '#8fa283', '#5f7f6e']), 1.1, .5);
      curl(line[line.length - 1], at(1).a, T * .45, turn, 2 * s);
    } else {                         // an ink flourish with its own little curls
      band(line, f => 3.4 * s * (1 - f * .8), INK);
      for (const f of [.3, .56]) {
        const { p, a } = at(f);
        curl(p, a - turn * 1.2, T * rr(.35, .6) * (1 - f * .4), -turn, 2 * s);
      }
      const end = line[line.length - 1];
      if (R() < .5) star(...end, rr(6, 9) * s, pick([4, 5, 7]));
      else circle(...end, 4.2 * s, RED, INK, 1.2 * s);
    }
    return true;
  }
  return false;
}

// Finds the roomiest spots near the vine and sends a frill out into each.
function frills(lines, reserved, count, T) {
  const stems = lines.flatMap(line => Array.from({ length: Math.ceil(line.length / 14) }, (_, i) => line.at(i * 14)));
  const used = [...reserved];
  // Each spot is measured once against the vine, the page edges and the words.
  const spots = Array.from({ length: 520 }, () => [rr(0, W), rr(0, H)]).map(([x, y]) => {
    let open = Math.min(x, W - x), near = Infinity;
    for (const p of stems) {
      const d = Math.hypot(x - p.x, y - p.y);
      near = Math.min(near, d);
      open = Math.min(open, d - p.t * .5);
    }
    for (const b of keepOut)
      open = Math.min(open, Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)));
    return { x, y, open, near };
  }).filter(spot => spot.open >= T * .36 && spot.near <= T * 2.1);
  let grown = 0;
  for (let tries = 0; grown < count && tries < count * 3; tries++) {
    let best, most = T * .36;
    for (const { x, y, open } of spots) {
      const roomHere = Math.min(open, ...used.map(([a, b, r]) => Math.hypot(x - a, y - b) - r));
      if (roomHere < T * .36) continue;
      const score = Math.min(roomHere, T) * rr(.6, 1.2);
      if (score > most) { most = score; best = [x, y]; }
    }
    if (!best) break;
    const from = stems.reduce((a, b) => Math.hypot(best[0] - a.x, best[1] - a.y) < Math.hypot(best[0] - b.x, best[1] - b.y) ? a : b);
    if (frill(grown % 3, [from.x, from.y], best, T)) grown++;
    used.push([...best, T * .75]);
  }
  return grown;
}

// ---------- little moments, each drawn about 100 units tall ----------

const placed = ([x, y], scale, tilt, draw, flip = 1) => {
  marks.push(`<g transform="translate(${n(x)} ${n(y)}) rotate(${n(tilt * 57.3)}) scale(${(scale * flip).toFixed(3)} ${scale.toFixed(3)})">`);
  draw();
  marks.push('</g>');
};
const line = (d, width = 2.4, color = INK) => path(d, 'none', color, width, ' stroke-linecap="round"');
const flick = (a, c, b, width = 3, color = INK) => path(nib(a, c, b, width), color);

// A well-loved bear: lopsided, long in the arm, half asleep.
function teddy() {
  const fur = '#ad7843', pale = '#ecd6ab';
  const furry = (points, every = 3) => tufts(inked(points, fur, { w: 2.2, amount: 1.1, hatch: 11 }), every, 5.5, 1.5);
  furry([[-20, 28], [-36, 31], [-52, 44], [-48, 55], [-33, 56], [-17, 49], [-8, 38]]);
  furry([[10, 34], [27, 31], [44, 37], [54, 49], [42, 57], [26, 52], [12, 47]]);
  furry([[-6, -8], [14, -4], [26, 14], [28, 34], [10, 46], [-12, 45], [-27, 31], [-22, 8]]);
  inked([[-6, 12], [8, 13], [14, 27], [5, 39], [-10, 36], [-14, 23]], pale, { w: 1.6, amount: .8 });
  line('M-2 22l5 5M2 21l-4 6', 1.5);
  for (const [x, y] of [[-40, 46], [41, 47]]) {
    inked([[x - 8, y - 4], [x + 1, y - 8], [x + 9, y - 2], [x + 6, y + 7], [x - 5, y + 6]], pale, { w: 1.7, amount: .5, steps: 5 });
    line(`M${x - 5} ${y - 7}l1 4M${x + 9} ${y + 4}l-4 -1M${x - 7} ${y + 8}l3 -4`, 1.3);
  }
  furry([[-15, 0], [-31, 5], [-45, 20], [-51, 35], [-41, 41], [-31, 29], [-20, 18], [-12, 13]]);
  furry([[15, 1], [32, 0], [47, 9], [56, 24], [46, 30], [36, 19], [22, 15], [13, 11]]);
  furry([[-17, -39], [-30, -50], [-43, -43], [-42, -28], [-30, -21], [-20, -27]], 2);
  furry([[11, -45], [18, -62], [33, -64], [39, -51], [31, -38], [20, -37]], 2);
  inked([[-32, -41], [-37, -36], [-33, -29], [-27, -33]], pale, { w: 1.2, amount: .4, steps: 5 });
  inked([[23, -55], [31, -56], [31, -47], [25, -44]], pale, { w: 1.2, amount: .4, steps: 5 });
  furry([[-20, -38], [-6, -50], [11, -48], [23, -35], [22, -19], [9, -8], [-9, -7], [-23, -20]]);
  inked([[-13, -23], [-1, -29], [13, -24], [12, -13], [1, -8], [-11, -13]], pale, { w: 1.8, amount: .7 });
  inked([[-5, -25], [2, -27], [8, -23], [3, -18], [-2, -19]], INK, { w: 1, amount: .3, off: 0, steps: 5 });
  line('M2 -18q-1 7 -8 5M2 -18q3 8 9 3', 1.8);
  for (const [x, y] of [[-10, -32], [11, -34]]) {   // eyes shut, dozing happily
    flick([x - 6, y - 1], [x, y + 6], [x + 6, y - 2], 2.8);
    line(`M${x - 3} ${y + 2}l-2 3M${x + 1} ${y + 2.5}v3.5`, 1.2);
    line(`M${x - 4} ${y - 7}q4 -4 9 -1`, 1.5);
  }
  line('M-3 -50q-3 -9 4 -11M2 -49q2 -8 9 -7', 1.7);
  const scarf = inked([[-19, -10], [-2, -5], [19, -14], [23, -6], [6, 4], [-8, 5], [-20, -2]], RED, { w: 2.4, amount: .6 });
  const tail = inked([[5, 1], [15, 8], [13, 20], [24, 28], [33, 24], [31, 36], [19, 38], [5, 26], [6, 14], [-2, 5]], RED, { w: 2.4, amount: .8 });
  within(scarf, () => { for (const x of [-13, -1, 12]) line(`M${x} -16q5 11 0 24`, 3.4, CREAM); });
  within(tail, () => { for (const y of [9, 20, 31]) line(`M-6 ${y}q18 8 42 -7`, 3.4, CREAM); });
  line('M31 33l9 3M29 36l5 8M25 37l1 9', 2);
}

// A long, saggy stocking whose toe curls right back over.
function stocking(style) {
  const [base, mark, patch] = [[RED, CREAM, '#4d6b3c'], [CREAM, RED, RED], ['#4d6b3c', CREAM, RED]][style % 3];
  if (style % 3 !== 1) placed([8, -52], .62, .35, candyCane);
  else inked([[-16, -46], [-18, -70], [-2, -73], [4, -46]], '#4d6b3c', { w: 2.2 });
  const outline = [[-15, -38], [15, -40], [12, -14], [18, 9], [26, 22], [39, 25], [49, 18], [50, 9], [44, 8], [42, 14], [37, 8], [42, -1], [55, -1], [64, 13], [60, 32], [45, 47], [18, 54], [-6, 47], [-19, 30], [-16, 9], [-21, -15]];
  const body = inked(outline, base, { w: 2.4, amount: .9 });
  within(body, () => {
    if (style % 3 === 0) for (const y of [-22, -4, 14, 33]) line(`M-30 ${y + 3}q22 ${shake(5) + 9} 46 -4t52 -8`, 6 + shake(1.5), mark);
    else if (style % 3 === 1)
      for (let y = -24; y < 56; y += 13)
        for (let x = -18; x < 62; x += 15) circle(x + shake(5), y + shake(4), 2.2 + J() * 2.4, mark);
    else for (const y of [-20, 2, 26]) line(`M-26 ${y}l9 -8l8 10l10 -11l8 10l9 -9l10 8l12 -10l14 9`, 3.6, mark);
    path(hatching(body, 15, 2), INK, null, 0, ' opacity=".7"');
  });
  path(pen(body, 2.4), INK);
  inked([[-17, 29], [-4, 29], [4, 40], [-3, 49], [-15, 40]], patch, { w: 2, amount: .6 });
  line('M-14 26l-2 5M-3 26l1 6M5 37l-5 3M3 49l-4 -4', 1.5);
  const cuff = inked([[-23, -50], [-9, -58], [4, -52], [17, -58], [25, -47], [21, -33], [11, -37], [3, -27], [-7, -35], [-18, -29], [-25, -39]], CREAM, { w: 2.6, amount: 1.4 });
  tufts(cuff, 5, 4.5, 1.6);
  line('M12 -56C26 -72 4 -80 2 -67C1 -61 9 -60 9 -65', 2.2);
}

// A bent card with a quick drawing on it, clipped by a crooked peg.
function card(style) {
  const bow = shake(4);
  inked([[-31, -36], [-2, -41 + bow], [30, -34], [28, -2], [33, 35], [2, 41 - bow], [-32, 36], [-28, 1]], CREAM, { w: 2.1, amount: .7, hatch: 8 });
  const sky = ['#cddcd2', '#2f4a5c', '#f1d9a8', '#5d7d5c'][style % 4];
  const view = inked([[-23, -29], [1, -32], [23, -27], [22, 0], [25, 28], [0, 31], [-24, 28], [-21, 0]], sky, { w: 1.5, amount: .6, off: 0 });
  within(view, () => {
    if (style % 4 === 0) {             // a droopy tree that curls at the top
      for (const [y, w] of [[24, 22], [12, 17], [0, 12]])
        inked([[-w, y + 4], [-w * .4, y - 4], [-1, y - 14], [w * .45, y - 3], [w, y + 7], [w * .3, y + 1], [-w * .35, y + 7]], '#39532f', { w: 1.4, amount: .6, steps: 5 });
      line('M0 -13C-2 -27 13 -27 11 -19C10 -15 5 -17 7 -20', 2.2, '#39532f');
      for (const [x, y] of [[-8, 1], [7, 12], [-9, 20], [5, 22]]) circle(x, y, 2.4, RED, INK, .9);
    } else if (style % 4 === 1) {      // a crooked little house in the snow
      inked([[-28, 22], [-6, 12], [12, 20], [28, 16], [28, 34], [-28, 34]], CREAM, { w: 1.2, amount: .5, steps: 5 });
      inked([[-13, 18], [-11, 0], [1, -9], [14, 2], [11, 20], [0, 19]], RED, { w: 1.4, amount: .5, steps: 4 });
      inked([[-19, 4], [-3, -15], [1, -17], [20, 5], [10, 1], [0, -9], [-10, 1]], CREAM, { w: 1.3, amount: .5, steps: 4 });
      line('M8 -7l4 -12l6 3l-3 12', 1.6);
      line('M15 -18C8 -26 22 -28 17 -33', 1.6, CREAM);
      line('M-6 6h5v7h-5zM3 5h5v7h-5z', 2.6, GOLD);
      for (let i = 0; i < 7; i++) circle(shake(22), -24 + shake(8), 1 + J() * 1.2, CREAM);
    } else if (style % 4 === 2) {      // one great wobbly bauble
      line('M1 -32q-5 10 0 18', 1.4);
      const ball = inked([[0, -13], [14, -6], [17, 9], [6, 22], [-10, 20], [-17, 6], [-12, -8]], RED, { w: 1.8, amount: .7 });
      within(ball, () => { line('M-20 2q12 14 22 3t20 -6', 3, CREAM); line('M-18 14q10 9 20 2t18 -5', 2.6, CREAM); });
      line('M1 -15C-9 -23 5 -29 8 -21', 1.4);
    } else {                           // a hand-drawn snowflake
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + shake(.15), end = add([0, 0], a, 17 + shake(4));
        line(`M0 0Q${xy(add([0, 0], a + .2, 10))} ${xy(end)}`, 2.2, CREAM);
        circle(...end, 2.2, CREAM);
        for (const turn of [-.85, .85]) line(`M${xy(add([0, 0], a, 10))}L${xy(add(add([0, 0], a, 10), a + turn, 6))}`, 1.8, CREAM);
      }
    }
  });
  inked([[-6, -50], [5, -52], [3, -33], [-4, -31]], '#c99b63', { w: 1.8, amount: .4, steps: 5 });
  line('M-6 -41l11 -2', 1.5);
}

// A candy cane that never was quite straight.
function candyCane() {
  const middle = spline([[-7, 44], [-13, 20], [-6, -2], [-12, -22], [-3, -39], [13, -40], [21, -27], [14, -17]], false, 8);
  const out = outward(middle, false);
  const sides = [1, -1].map(side => middle.map((p, i) => add(p, out[i], side * 6.2)));
  const edge = loose([...sides[0], ...[...sides[1]].reverse()], .7);
  path(poly(edge), CREAM);
  within(edge, () => {
    for (let i = 2; i < middle.length - 4; i += 6 + (J() * 3 | 0))
      path(poly([sides[0][i], sides[0][i + 3], sides[1][i + 1], sides[1][i - 2]]), RED, RED, 1.6);
    path(hatching(edge, 7, 1.4), INK, null, 0, ' opacity=".6"');
  });
  path(pen(edge, 2.3), INK);
}

function bells() {
  const bell = (x, y, tilt) => placed([x, y], 1, tilt, () => {
    inked([[-3, -25], [-12, -19], [-12, -4], [-17, 8], [-29, 11], [-27, 19], [-13, 16], [1, 20], [17, 18], [28, 23], [28, 13], [17, 8], [12, -5], [9, -20], [2, -27]], GOLD, { w: 2.2, amount: .8, hatch: 11 });
    inked([[-5, 20], [3, 19], [7, 27], [0, 33], [-7, 27]], GOLD, { w: 2, amount: .4, steps: 5 });
    line('M-19 9q18 9 37 2', 1.7);
    flick([-8, -16], [-11, -4], [-16, 6], 3.6, CREAM);
  });
  bell(-18, 9, .42);
  bell(17, 17, -.27);
  line('M-17 -15C-10 -30 -4 -32 0 -35C8 -30 8 -18 15 -8', 2.2);
  inked([[0, -34], [-11, -46], [-25, -45], [-22, -29], [-9, -25]], RED, { w: 2.2, amount: .9, hatch: 6 });
  inked([[0, -34], [9, -49], [24, -42], [19, -29], [7, -28]], RED, { w: 2.2, amount: .9, hatch: 6 });
  inked([[-4, -38], [5, -37], [4, -29], [-4, -29]], RED, { w: 2, amount: .3, steps: 5 });
  flick([-2, -30], [-10, -18], [-4, -8], 5, RED);
  flick([2, -30], [14, -22], [10, -12], 4, RED);
}

// A tall-crested bird on knobbly legs, thinking about things.
function cardinal() {
  line('M-5 22q-6 8 -1 18l-8 4M-6 40l8 3M9 21q7 9 2 18l-8 5M11 39l9 2', 2.4);
  for (const [to, bend] of [[[-56, 24], [-40, 3]], [[-51, 36], [-36, 22]], [[-58, 10], [-42, -8]]])
    flick([-17, 11], bend, to, 9, DEEP);
  line('M-56 24q-9 3 -6 -5M-58 10q-10 -2 -4 -8', 1.8);
  const body = inked([[-24, 3], [-12, -7], [2, -6], [9, -22], [22, -29], [31, -17], [24, -4], [28, 12], [17, 23], [-4, 27], [-20, 18]], RED, { w: 2.2, amount: .9, hatch: 11 });
  tufts(body, 6, 4, 1.4);
  inked([[-15, 7], [-2, -2], [13, 3], [11, 13], [-5, 18], [-22, 24], [-12, 14]], DEEP, { w: 2, amount: .7 });
  for (const [a, b] of [[[8, -46], [17, -41]], [[17, -51], [28, -42]], [[29, -45], [34, -37]]]) flick([17, -27], b, a, 5, RED);
  line('M8 -46q-8 -2 -5 4M17 -51q-2 -9 6 -6', 1.6);
  inked([[27, -20], [37, -20], [49, -11], [38, -11], [41, -6], [28, -8]], GOLD, { w: 2, amount: .4, steps: 5 });
  inked([[13, -20], [18, -25], [25, -22], [23, -15], [16, -14]], CREAM, { w: 1.4, amount: .3, off: 0, steps: 5 });
  circle(21, -18, 2.2, INK);
  flick([11, -21], [19, -27], [28, -22], 3.4);
}

// ---------- the toy box ----------

// A bendy pipe of any thickness: horns, springs of brass, crooked sticks.
function tube(points, wide, fill, outline = 1.9) {
  const middle = spline(points, false, 8), out = outward(middle, false);
  const sides = [1, -1].map(side => middle.map((p, i) => add(p, out[i], side * wide / 2)));
  const edge = loose([...sides[0], ...[...sides[1]].reverse()], .5);
  path(poly(edge), fill);
  path(pen(edge, outline), INK);
}

// A little puff of music.
function note(x, y, size, color) {
  inked([[x - size, y], [x, y - size * .7], [x + size, y - size * .2], [x, y + size * .7]], color, { w: 1.3, amount: .2, off: 0, steps: 4 });
  line(`M${x + size * .8} ${y - 2}Q${x + size * 1.5} ${y - size * 2} ${x + size * .7} ${y - size * 2.8}q${size * 1.8} ${size * .2} ${size * 1.6} ${size * 1.6}`, 1.7);
}

// A fuzzy ball.
function puff(x, y, r, color) {
  const ball = inked(Array.from({ length: 7 }, (_, i) => add([x, y], i * TAU / 7, r * (1 + shake(.14)))), color, { w: 1.7, amount: .6, hatch: r * .6, steps: 5 });
  tufts(ball, 3, r * .38, 1.3);
}

// A horn that takes the long way round.
function horn() {
  tube([[-46, 20], [-26, 26], [-2, 18], [12, -2], [4, -22], [-16, -22], [-20, -4], [-6, 8], [16, 10], [30, 2]], 8, GOLD);
  const bell = inked([[24, 6], [27, -9], [36, -24], [50, -37], [57, -24], [56, -2], [46, 15], [35, 12]], GOLD, { w: 2.2, amount: .7, hatch: 12 });
  inked([[44, -30], [52, -24], [53, -6], [47, 6], [41, -7], [40, -21]], '#8a5f22', { w: 1.6, amount: .5 });
  inked([[-52, 16], [-44, 14], [-43, 27], [-52, 25]], GOLD, { w: 1.8, amount: .3, steps: 4 });
  for (const [x, y] of [[-4, -24], [8, -20]]) { tube([[x, y], [x + 2, y - 11]], 4, GOLD, 1.3); pebble(x + 2, y - 13, 3.4, RED, 1.2); }
  line('M-13 -20q2 -6 8 -6M-30 22l9 2', 1.5, CREAM);
  group('notes', () => {
    note(34, -46, 4, RED);
    note(56, -48, 3, '#4d6b3c');
  });
}

// Three bells on one windpipe: the more the merrier.
function trumpet() {
  for (const [points, x, y, turn] of [[[[-8, 2], [10, -8], [14, -26], [28, -30]], 34, -31, -.2], [[[-8, 4], [12, 8], [26, 0], [40, 4]], 46, 5, .1], [[[-10, 6], [2, 22], [12, 34], [24, 32]], 30, 31, .45]]) {
    tube(points, 5.5, GOLD, 1.6);
    placed([x, y], 1, turn, () => {
      inked([[-8, -4], [2, -8], [11, -15], [14, 0], [10, 15], [1, 8], [-8, 4]], GOLD, { w: 1.9, amount: .5, hatch: 6 });
      inked([[9, -10], [13, 0], [9, 10], [6, 0]], '#8a5f22', { w: 1.3, amount: .3, steps: 4 });
    });
  }
  tube([[-50, -6], [-38, 4], [-22, 7], [-6, 3]], 7, GOLD);
  inked([[-56, -10], [-49, -14], [-45, -2], [-53, 1]], GOLD, { w: 1.6, amount: .3, steps: 4 });
  for (const x of [-34, -24, -14]) { tube([[x, 5], [x - 1, -9]], 3.6, GOLD, 1.2); pebble(x - 1, -11, 3.2, RED, 1.1); }
  inked([[-30, 11], [-14, 12], [-18, 26], [-23, 19], [-30, 28]], RED, { w: 1.8, amount: .6, steps: 5 });
}

// A drum with sticks that have seen some use.
function drum() {
  const body = inked([[-31, -10], [-12, -4], [13, -5], [31, -12], [28, 12], [29, 27], [2, 35], [-29, 27], [-27, 10]], RED, { w: 2.4, amount: .8, hatch: 11 });
  within(body, () => line('M-32 -5L-19 28L-7 1L6 31L18 0L27 26L34 -4', 2.4, CREAM));
  line('M-30 24q30 16 59 -1M-31 -9q30 16 62 -2', 3.4, GOLD);
  inked([[-32, -12], [-14, -22], [13, -23], [32, -13], [14, -4], [-13, -3]], CREAM, { w: 2.2, amount: .7 });
  group('stickL', () => { tube([[-42, -38], [-18, -26], [4, -13]], 3.6, '#c99b63', 1.3); pebble(-43, -39, 6, CREAM, 1.5); });
  group('stickR', () => { tube([[40, -42], [20, -28], [-3, -14]], 3.6, '#c99b63', 1.3); pebble(41, -43, 6, CREAM, 1.5); });
}

// A grinning fellow on a spring.
function jackbox() {
  inked([[-25, 8], [-44, -6], [-38, -17], [-17, 3]], '#4d6b3c', { w: 2, amount: .6 });
  group('jester', () => tube([[-2, 12], [-12, 4], [9, -1], [-8, -8], [10, -13], [2, -19]], 3.4, GOLD, 1.2));
  const box = inked([[-25, 9], [-2, 5], [23, 7], [24, 27], [27, 45], [1, 47], [-23, 46], [-22, 27]], '#4d6b3c', { w: 2.4, amount: .8, hatch: 11 });
  within(box, () => { line('M-30 15q30 6 60 -3M-30 40q30 6 60 -4', 4, RED); });
  star(1, 28, 9);
  group('jester', () => {
  inked([[-13, -28], [-28, -38], [-34, -24], [-22, -38], [-8, -46]], RED, { w: 1.9, amount: .6 });
  inked([[13, -42], [30, -52], [34, -36], [26, -44], [18, -30]], '#4d6b3c', { w: 1.9, amount: .6 });
  pebble(-34, -22, 4.5, GOLD, 1.2);
  pebble(35, -33, 4.5, GOLD, 1.2);
  inked([[-12, -36], [3, -47], [16, -38], [15, -23], [3, -16], [-10, -22]], '#f1dcc0', { w: 2.1, amount: .6 });
  for (const x of [-4, 9]) { circle(x, -33, 2.2, INK); flick([x - 5, -37], [x, -42], [x + 5, -38], 2.4); }
  pebble(3, -27, 4, RED, 1.2);
  flick([-7, -24], [3, -13], [13, -26], 3.4);
  inked([[-14, -17], [-6, -21], [0, -14], [6, -21], [16, -18], [11, -11], [4, -13], [-1, -7], [-7, -13]], CREAM, { w: 1.7, amount: .4, steps: 4 });
  });
}

// A little engine puffing curls of steam.
function train() {
  for (const [x, y, r] of [[-30, -45, 7], [-14, -52, 5], [-2, -45, 3.5]])
    group('steam', () => inked(Array.from({ length: 6 }, (_, i) => add([x, y], i * TAU / 6, r * (1 + shake(.3)))), CREAM, { w: 1.4, amount: .5, steps: 5 }));
  inked([[-30, -10], [-8, -13], [12, -11], [13, 8], [11, 23], [-12, 24], [-33, 21], [-36, 5]], '#4d6b3c', { w: 2.3, amount: .7, hatch: 9 });
  line('M-22 -10q-3 16 0 33M-6 -12q-3 17 0 35', 3, GOLD);
  inked([[-26, -11], [-34, -31], [-23, -35], [-12, -32], [-17, -12]], RED, { w: 2, amount: .5, steps: 5 });
  inked([[9, -25], [24, -29], [37, -26], [35, 0], [37, 23], [10, 23], [11, 0]], RED, { w: 2.3, amount: .7, hatch: 9 });
  inked([[3, -26], [20, -38], [43, -29], [36, -24], [22, -30]], '#4d6b3c', { w: 2, amount: .5, steps: 5 });
  inked([[17, -19], [29, -21], [30, -6], [18, -5]], '#f1d9a8', { w: 1.6, amount: .4, steps: 4 });
  line('M-36 12l-12 14M-34 19l-9 11M-48 28l14 1', 2.2);
  for (const [x, y, r] of [[-23, 29, 9], [-2, 30, 8], [26, 26, 14]]) {
    pebble(x, y, r, '#3a2e26', 1.8);
    pebble(x, y, r * .38, GOLD, 1.1);
  }
}

// A parcel tied with far too much ribbon.
function parcel(style) {
  const [paper, mark, tie] = [[RED, CREAM, '#4d6b3c'], ['#4d6b3c', CREAM, RED], [CREAM, RED, RED]][style % 3];
  const box = inked([[-31, -12], [-2, -17], [29, -15], [27, 9], [31, 33], [0, 37], [-28, 34], [-27, 10]], paper, { w: 2.5, amount: .8, hatch: 12 });
  within(box, () => {
    if (style % 2) for (let y = -8; y < 40; y += 12) for (let x = -26; x < 34; x += 13) circle(x + shake(4), y + shake(3), 1.6 + J() * 2, mark);
    else for (let x = -40; x < 40; x += 14) line(`M${x} -20q9 28 18 62`, 3.2, mark);
    line('M3 -22q-6 30 1 64M-36 9q36 9 72 -3', 7, tie);
  });
  inked([[2, -16], [-14, -39], [-30, -34], [-24, -20], [-8, -16]], tie, { w: 2, amount: .9, hatch: 6 });
  inked([[3, -16], [14, -42], [31, -33], [24, -20], [10, -15]], tie, { w: 2, amount: .9, hatch: 6 });
  pebble(2, -17, 5.5, tie, 1.8);
  line('M6 -14C24 -8 32 -2 36 10', 1.5);
  inked([[33, 8], [45, 13], [41, 27], [31, 21]], CREAM, { w: 1.5, amount: .4, steps: 4 });
}

// Someone small is asleep in a mitten.
function mitten() {
  line('M18 -14C38 -22 42 0 28 2C20 3 21 -7 29 -7', 2.6, '#8b7d73');
  const hand = inked([[-22, -8], [20, -10], [20, 8], [34, 2], [40, 12], [30, 24], [18, 28], [6, 42], [-14, 42], [-24, 26]], RED, { w: 2.5, amount: .9, hatch: 12 });
  within(hand, () => line('M-28 14l9 -7l9 8l10 -8l9 8l10 -8l9 8M-28 30l9 -7l9 8l10 -8l9 8l10 -8', 3, CREAM));
  group('head', () => {
  for (const x of [-18, 11]) { puff(x, -34, 9.5, '#a99a8f'); pebble(x, -34, 4.4, '#e2b4a6', 1.1); }
  inked([[-17, -25], [-6, -36], [8, -33], [13, -20], [2, -9], [-10, -9], [-20, -16]], '#b9aca1', { w: 2, amount: .7 });
  for (const x of [-9, 5]) flick([x - 4, -23], [x, -18], [x + 4, -24], 2.4);
  pebble(-2, -15, 3.2, '#c9685f', 1.1);
  line('M-8 -13l-16 -2M-8 -10l-14 5M5 -13l15 -4M5 -10l15 3', 1.1);
  });
  const cuff = inked([[-25, -10], [-12, -14], [0, -8], [12, -15], [24, -9], [20, 3], [8, -1], [-4, 4], [-16, -1], [-25, 3]], CREAM, { w: 2.1, amount: 1.2 });
  tufts(cuff, 5, 3.5, 1.3);
  for (const x of [-15, 13]) inked([[x - 5, -10], [x, -14], [x + 5, -10], [x, -6]], '#b9aca1', { w: 1.4, amount: .4, steps: 4 });
}

// A lollipop bigger than it has any right to be.
function lollipop() {
  tube([[-1, 2], [7, 20], [2, 34], [9, 48]], 4.6, CREAM, 1.5);
  const disc = inked(Array.from({ length: 9 }, (_, i) => add([-3, -20], i * TAU / 9, 27 * (1 + shake(.07)))), CREAM, { w: 2.5, amount: .6 });
  within(disc, () => {
    const swirl = spline(Array.from({ length: 28 }, (_, i) => add([-3, -20], i * .78, i * 1.15)), false, 5);
    path(poly(swirl, false), 'none', RED, 6.5, ' stroke-linecap="round"');
    path(hatching(disc, 12, 1.6), INK, null, 0, ' opacity=".6"');
  });
  path(pen(disc, 2.4), INK);
  inked([[3, 12], [-14, 5], [-13, 20]], '#4d6b3c', { w: 1.8, amount: .5, steps: 5 });
  inked([[5, 13], [22, 8], [19, 23]], '#4d6b3c', { w: 1.8, amount: .5, steps: 5 });
  pebble(4, 13, 3.8, '#4d6b3c', 1.4);
}

// A gingerbread person, mid-wave.
function ginger() {
  const body = inked([[-8, -12], [-26, -24], [-34, -14], [-17, 0], [-14, 15], [-28, 34], [-16, 43], [0, 26], [13, 44], [27, 35], [15, 15], [17, 1], [35, 2], [34, -11], [10, -12], [18, -26], [13, -41], [-3, -46], [-16, -36], [-15, -22]], '#bd7a3d', { w: 2.4, amount: .8, hatch: 8 });
  within(body, () => line('M-34 -21l7 7l-7 5M35 -5l-8 -2l5 12M-27 31l8 -2l1 11M26 33l-9 -3v11', 2.6, CREAM));
  for (const x of [-7, 7]) { circle(x, -31, 3, CREAM); circle(x + .6, -30, 1.7, INK); }
  line('M-8 -22q8 8 17 -2', 2.6, CREAM);
  pebble(0, -3, 4, RED, 1.2);
  pebble(1, 10, 3.6, '#4d6b3c', 1.2);
  inked([[0, -13], [-12, -18], [-11, -7]], RED, { w: 1.4, amount: .3, steps: 4 });
  inked([[1, -13], [13, -19], [12, -8]], RED, { w: 1.4, amount: .3, steps: 4 });
}

// A pair of skates tied together by their laces.
function skates() {
  line('M-18 -16C-14 -40 -4 -44 0 -48C6 -42 14 -34 18 -10', 1.7, RED);
  const skate = (x, y, tilt, color) => placed([x, y], 1, tilt, () => {
    inked([[-13, -22], [2, -24], [4, -5], [17, 3], [23, 12], [20, 19], [-12, 20], [-14, 0]], color, { w: 2.2, amount: .7, hatch: 8 });
    line('M-9 -17l9 5M-10 -11l11 4M-1 -18l-8 7M1 -10l-10 6', 1.5);
    line('M-8 20v8M13 20v8', 2.4);
    line('M-17 29Q4 33 21 28C34 24 34 12 26 13C21 14 23 20 27 19', 2.8, '#7d8a90');
  });
  skate(-19, 5, .24, CREAM);
  skate(17, 15, -.3, RED);
  puff(0, -47, 5, '#4d6b3c');
}

// A yo-yo on a string with ideas of its own.
function yoyo() {
  line('M0 -50C10 -38 -14 -34 -5 -24C4 -16 -12 -16 -6 -24C0 -32 16 -16 3 -6C-4 0 0 4 0 8', 1.6);
  group('thread', () => line('M0 6V9', 1.6));
  group('disc', () => {
  const disc = inked(Array.from({ length: 8 }, (_, i) => add([0, 28], i * TAU / 8, 21 * (1 + shake(.08)))), '#4d6b3c', { w: 2.4, amount: .6, hatch: 10 });
  within(disc, () => path(poly(spline(Array.from({ length: 20 }, (_, i) => add([-1, 27], i * .85, i * .95)), false, 5), false), 'none', CREAM, 3.6));
  pebble(0, 28, 4.6, RED, 1.6);
  });
}

// A pinwheel waiting for a breeze.
function pinwheel() {
  tube([[0, -8], [5, 16], [-2, 34], [3, 49]], 4, '#c99b63', 1.4);
  group('blades', () => {
    for (let i = 0; i < 5; i++)
      placed([0, -12], 1, i * TAU / 5, () => inked([[0, 0], [-4, -20], [8, -35], [27, -33], [17, -25], [14, -12]], [RED, CREAM, '#4d6b3c'][i % 3], { w: 1.9, amount: .6, hatch: 6, steps: 5 }));
  });
  pebble(0, -12, 5.5, GOLD, 1.7);
}

// A spinning top, still going.
function spinner() {
  line('M-44 18q8 13 24 17M42 12q-5 14 -20 21M-40 -2q-5 8 -3 15', 1.6);
  const body = inked([[-29, -6], [-17, -17], [1, -20], [20, -17], [31, -4], [19, 13], [8, 27], [1, 44], [-8, 26], [-19, 12]], RED, { w: 2.4, amount: .7, hatch: 11 });
  within(body, () => { line('M-34 -6q34 15 68 -2', 6, CREAM); line('M-28 9q28 13 56 -2', 4.5, '#4d6b3c'); line('M-18 22q18 9 36 -2', 3.4, GOLD); });
  tube([[0, -19], [-4, -30], [1, -39]], 5, '#c99b63', 1.4);
  pebble(1, -42, 7, GOLD, 1.7);
}

// Three bobbles on springy stalks, of no known species.
function bobbles(style) {
  const colors = style % 2 ? [RED, CREAM, '#4d6b3c'] : [GOLD, RED, CREAM];
  [['M0 46C-18 34 6 20 -12 12C-34 2 -10 -8 -24 -20', -24, -26, 12],
    ['M0 46C14 30 -10 14 6 0C22 -14 -6 -18 8 -32', 9, -39, 10],
    ['M0 46C8 22 30 40 26 20C22 2 40 14 32 0', 31, -7, 13]].forEach(([stem, x, y, r], i) => {
    group('bob', () => {
      line(stem, 2.6);
      puff(x, y, r, colors[i]);
      line(`M${x - r * .5} ${y - r * .1}q${r * .5} ${r * .6} ${r} 0`, 1.8, colors[(i + 1) % 3]);
    });
  });
  line('M-12 24q-14 2 -13 -9M14 30q13 6 18 -3', 1.6);
}

// Picks a fitting place for each moment: off the words, on the page, not on one another.
// Each ornament is remembered as one thing, so it gets inked in a single flourish.
const asOne = draw => (...args) => {
  const from = marks.length;
  nesting++;
  const made = draw(...args);
  nesting--;
  if (!nesting && !capturing && marks.length > from) things.push([from, marks.length]);
  return made;
};
star = asOne(star);
berries = asOne(berries);
holly = asOne(holly);
cone = asOne(cone);
bauble = asOne(bauble);
bow = asOne(bow);
beads = asOne(beads);


// ================ the tree ================

const SEED = 1;
// The day being drawn.
let today = 25;
const CX = 500, APEX = 232, BASE = 1176, RIM = 1250, FLOOR = 1374;
const FRAME = [-76, 40, 1152, 1400];

// What arrives each day. The whole tree is laid out at once and later things are only hidden, so
// nothing ever shifts from one day to the next.
const DAYS = [
  'a dinky little fir', 'a few more twigs', 'it begins to fill out', 'thicker and taller', 'branching out',
  'spreading its skirts', 'nearly grand', 'full grown', 'the first lights', 'lit to the very top',
  'golden garlands', 'red glass baubles', 'golden baubles', 'pinecones and holly', 'ropes of pearls',
  'velvet bows', 'swirling ribbons', 'painted baubles', 'the keepsakes', 'a tartan skirt',
  'the first presents', 'poinsettia blooms', 'more presents', 'candles and toys', 'the star',
];
// How big the tree stands while it is still growing.
const GROWTH = [.46, .54, .63, .72, .81, .89, .95];
// Drawn from one day on, and optionally only until another. The work always happens, so the dice
// fall the same way every day; what isn't due yet is then left out.
function on(day, work, until = 99) {
  const from = marks.length;
  work();
  if (today < day || today > until) marks.length = from;
}
function grown(work) {
  const k = GROWTH[today - 1] || 1;
  marks.push(`<g transform="translate(${CX} ${RIM}) scale(${k}) translate(${-CX} ${-RIM})">`);
  work();
  marks.push('</g>');
}

// ---------- the shape of it ----------

const height = y => Math.max(0, Math.min(1, (BASE - y) / (BASE - APEX)));
// The trunk wanders, more so toward the top.
const middle = y => { const u = height(y); return CX + 40 * Math.sin(u * 4.2) * (.3 + u * .7); };
// Broad at the foot, with a little lumpiness.
const half = y => { const v = Math.max(0, Math.min(1, (y - APEX) / (BASE - APEX))); return 40 + 386 * v ** .84; };
// Where the grown tree's top ends: standing up, a touch askew, and not much above the boughs.
const TIP = () => [middle(APEX) + 6, APEX - 42];
let limbs, tiers;

// ---------- the evergreen ----------

function bough(points, thick, tip = .4) {
  const phase = rr(0, TAU);
  const line = strand(points, f => thick * (1.04 - (1.04 - tip) * f) * (1 + .13 * Math.sin(f * 15 + phase)));
  line.least = T0 * .46;
  return line;
}
function keep(lines) { limbs.push(...lines); return lines; }

// Boughs of one skirt. Each casts a shadow on the skirt below, so the layers read without gaps.
function foliage(lines, ends = [], shade = true) {
  // The shadow stops short of the tips, where it would show against the paper.
  if (shade) for (const line of lines) mass({ length: line.length * .66, at: line.at }, 0, 24, .22, 'rgba(16,28,12,.3)', 0);
  for (const line of lines) mass(line, 0, 3, .14, MASS, .5);
  greenery(lines, 0, .22, 1.04);
  greenery(lines, 1, .29, .92);
  for (const line of lines) vine(line, T0 * .8);
  greenery(lines, 2, .42, .82);
  trailCedar(lines, T0, ends);
}

// A dark heart behind the boughs, with soft fronds over it so it never shows as a flat patch.
function heart(top, wide) {
  const left = [], right = [];
  for (let y = top, i = 0; y <= BASE - 60; y += 15, i++) {
    left.push([middle(y) - half(y) * wide - (i % 2 ? rr(6, 16) : 0), y + (i % 2 ? 9 : 0)]);
    right.unshift([middle(y) + half(y) * wide + (i % 2 ? rr(6, 16) : 0), y + (i % 2 ? 9 : 0)]);
  }
  path(poly([...left, ...right]), MASS);
  for (let y = top + 20, side = 1; y < BASE - 90; y += 11, side = -side) {
    const root = [middle(y) + rr(-1, 1) * half(y) * wide * .9, y - 24], long = rr(70, 112);
    cedar(sprout(root, Math.PI / 2 - side * rr(.35, 1.1), side, long, .3), long, pick(['#4d6b3c', '#39532f', '#5f7f6e', '#5d7d5c']), .95);
  }
}

// One bough of a skirt: it leaves the trunk high, sweeps down and out, and lifts its tip.
// k runs from -1 (far left) through 0 (straight down the front) to 1 (far right).
function skirtBough(y, w, k, thick) {
  const x = middle(y - 130), side = Math.sign(k), far = Math.abs(k);
  const low = y > 1130 ? -44 : 0;   // the front of the lowest skirt stops short of the tub
  if (!k) return bough([[middle(y - 170), y - 172], [x + rr(-18, 18), y - 92], [x + rr(-26, 26), y - 20 + low * .6], [x + rr(-30, 30), y + 18 + low]], thick, .55);
  const end = k * w * rr(.96, 1.05), drop = (1 - far) * 22 + rr(-10, 10);
  return bough([[x + k * 12, y - 150], [x + end * .4, y - 76 + drop], [x + end * .75, y - 12 + drop], [x + end * .97, y + 18 + drop],
    [x + end * 1.08, y + 14 - far ** 3 * 24 + drop]], thick, .38);
}

function grandTree() {
  const rows = [1172, 1052, 930, 808, 686, 564, 446];
  rows.forEach((y, i) => {
    const w = half(y), thick = T0 * (1.18 - i * .062), low = i < 4;
    // The days a skirt's boughs arrive: its middle first, then outward.
    const plan = [[[0], 3], [[-.28, .3], 4], [[-.62, .64], low ? 5 : 6], [[-1, 1], low ? 6 : 7]];
    // Outer boughs go down first, so the front ones overlap them.
    for (const [ks, day] of [...plan].reverse()) on(day, () => {
      const lines = keep(ks.map(k => skirtBough(y + rr(-12, 12), w, k, thick * (Math.abs(k) === 1 ? 1 : .94))));
      foliage(lines, Math.abs(ks[ks.length - 1]) === 1 ? lines : []);
      if (Math.abs(ks[ks.length - 1]) === 1) lines.forEach((line, n) => {
        if ((i + n) % 2) return;
        const p = line.at(line.length), side = n ? 1 : -1;
        curl([p.x + side * 8, p.y - 8], -Math.PI / 2 + side * .8, T0 * (1.55 - i * .09), side, 5, '#33261a');
      });
    });
    // Last, a few boughs between the skirts to make it truly full.
    if (i < 6) on(8, () => foliage(keep([-.82, -.45, .47, .84].map(k => skirtBough(y - 62 + rr(-14, 14), w * .9, k, thick * .7)))));
    tiers.push({ x: middle(y - 130), y, w });
  });
  // The crown: a last little skirt, and the tip that climbs, leans and flops over.
  on(5, () => foliage(keep([-1, -.4, .42, 1].map(k => skirtBough(350, half(350) * 1.06, k, T0 * .74)))));
  const m = middle(APEX), [tx, ty] = TIP();
  const stem = [[middle(APEX + 150), APEX + 152], [middle(APEX + 76), APEX + 70]];
  on(8, () => foliage(keep([bough([...stem, [m + 2, APEX + 6], [tx, ty]], T0 * .98, .26)]), [], false));
  // Its own dice, so lifting the head moves nothing else.
  const dice = R;
  R = rng(SEED * 1811);
  on(5, () => foliage([bough([...stem, [m + 8, APEX - 12], [m + 54, APEX - 62], [m + 100, APEX - 50]], T0 * .98, .3)], [], false), 7);
  R = dice;
}

// The dinky little fir it all starts from: a few thin, drooping boughs and a head too heavy to hold up.
function sapling() {
  const twig = (y, side, long, thick) => {
    const x = middle(y), end = side * long;
    const line = strand([[x, y], [x + end * .42, y - 16 + rr(-10, 10)], [x + end * .78, y + 14], [x + end, y + 60 + rr(-10, 14)]], f => thick * (1 - .55 * f));
    line.least = T0 * .24;
    wood(f => { const q = line.at(line.length * f); return { p: [q.x, q.y], a: q.a }; }, 14, 2.5);
    greenery([line], 1, .62, .86);
    greenery([line], 2, .78, .78);
  };
  const m = middle(APEX);
  const set = (day, list) => on(day, () => list.forEach(([y, side, much]) => twig(y, side, half(y) * much, T0 * .62)), 7);
  set(1, [[1130, -1, .74], [1010, 1, .86], [880, -1, .68], [756, 1, .72], [630, -1, .76], [520, 1, .7], [410, -1, .8]]);
  set(2, [[1104, 1, .66], [950, -1, .8], [820, 1, .58], [690, -1, .62], [460, 1, .56], [342, 1, .8]]);
  // Its drooping head.
  on(1, () => {
    const line = strand([[middle(APEX + 120), APEX + 120], [m + 6, APEX + 6], [m + 60, APEX - 58], [m + 132, APEX - 46], [m + 166, APEX + 26]], f => T0 * (.66 - .3 * f));
    line.least = T0 * .24;
    greenery([line], 1, .5, .8);
    greenery([line], 2, .7, .72);
  }, 4);
}

function trunk() {
  const m = middle(APEX), [tx, ty] = TIP();
  const way = (points, thick) => {
    const line = strand(points, () => 1);
    const side = k => Array.from({ length: 121 }, (_, i) => {
      const f = i / 120, q = line.at(line.length * f);
      return add([q.x, q.y], q.a + k * Math.PI / 2, (thick + (4 - thick) * f) / 2);
    });
    path(poly([...side(1), ...side(-1).reverse()]), BARK);
  };
  const points = [[CX, RIM + 40]];
  for (let y = BASE - 40; y > APEX; y -= 105) points.push([middle(y), y]);
  // Thin and drooping at first, then stouter, and finally straight to the top.
  on(1, () => way([...points, [m + 6, APEX + 4], [m + 60, APEX - 58], [m + 130, APEX - 46], [m + 166, APEX + 26]], 38), 4);
  on(5, () => way([...points, [m + 8, APEX - 12], [m + 44, APEX - 60]], 78), 7);
  on(8, () => way([...points, [m + 2, APEX + 4], [tx, ty + 8]], 78));
}

// ---------- trimmings ----------

function glow(x, y, r, color, strength) {
  circle(x, y, r, color, null, 0);
  marks[marks.length - 1] = marks[marks.length - 1].replace('/>', ` opacity="${strength}"/>`);
}

// A warm little light.
function twinkle(x, y) {
  glow(x, y, 19, '#ffc43d', .26);
  glow(x, y, 10.5, '#ffd25a', .55);
  circle(x, y, 4.8, '#fff6cc', '#8a560f', 1.2);
}

// A string of beads draped in scallops.
function beadLine(points, color, size = 5.4) {
  const line = spline(points, false, 16);
  jitterAt(...points[0]);
  path(pen(loose(line, 1, false), 1.5, false), INK);
  let gone = 0, count = 0;
  for (let i = 1; i < line.length; i++) {
    gone += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (gone < size * 2.55) continue;
    gone = 0;
    pebble(line[i][0], line[i][1], count++ % 6 ? size : size * 1.38, color, 1.25);
  }
}
const garland = ({ x, y, w }, color, size, lift) => beadLine([[x - w * .9, y - 34 - lift], [x - w * .62, y + 6 - lift], [x - w * .34, y - 24 - lift],
  [x - w * .02 + rr(-14, 14), y + 18 - lift], [x + w * .32, y - 22 - lift], [x + w * .62, y + 8 - lift], [x + w * .9, y - 30 - lift]], color, size);

// A glass bauble in one of three silly shapes, hung from a curl of wire.
function glass(x, y, r, color, shape) {
  jitterAt(x, y);
  path(nib([x + shake(7), y - r * 2.1], [x + shake(9), y - r * 1.6], [x, y - r * 1.25], 1.7), INK);
  curl([x + shake(3), y - r * 2.05], -2.1 + shake(.5), r * 1.15, J() < .5 ? 1 : -1, 1.5);
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + i * TAU / 10, grow = 1 + shake(.06);
    let px = Math.cos(a) * r * grow, py = Math.sin(a) * r * grow;
    if (shape === 1 && py > 0) { py *= 1.5; px *= 1 - py / (r * 3.4); }          // drawn out like a drop
    if (shape === 2) { px *= 1.18; py *= .86; }                                   // squat
    return [x + px, y + py];
  });
  const body = inked(points, color, { w: 2, amount: r * .015, off: 1.1, steps: 6 });
  balls.push([x, y, r]);
  within(body, () => {
    path(`M${n(x + r * 1.3)} ${n(y - r * .5)}C${n(x + r * .7)} ${n(y + r * .8)} ${n(x - r * .3)} ${n(y + r)} ${n(x - r * 1.2)} ${n(y + r * .55)}L${n(x - r * 1.3)} ${n(y + r * 2)}L${n(x + r * 1.6)} ${n(y + r * 2)}Z`, 'rgba(40,10,5,.24)');
  });
  path(nib([x - r * .66, y + r * .1], [x - r * .68, y - r * .55], [x - r * .12, y - r * .7], r * .2), '#fffaf0');
  circle(x - r * .52, y + r * .34, r * .08, '#fffaf0');
  inked([[x - r * .26, y - r * .92], [x - r * .2, y - r * 1.27], [x + r * .22, y - r * 1.3], [x + r * .28, y - r * .94]], GOLD, { w: 1.3, amount: .2, off: .3, steps: 3 });
}

function poinsettia(x, y, r) {
  const start = rr(0, TAU);
  for (let i = 0; i < 3; i++) leaf([x, y], start + .5 + i * TAU / 3, r * 1.35, r * .34, HOLLY[i], false, PASTELS[0]);
  for (let i = 0; i < 7; i++) leaf([x, y], start + i * TAU / 7 + rr(-.15, .15), r * rr(1, 1.2), r * .3, i % 2 ? RED : '#a52620', false, '#7d1b17');
  for (let i = 0; i < 5; i++) leaf([x, y], start + .35 + i * TAU / 5, r * .62, r * .2, '#d8463a', false, '#8f1f1a');
  jitterAt(x, y);
  for (let i = 0; i < 6; i++) pebble(...add([x, y], i * TAU / 5, i ? r * .17 : 0), r * .1, i % 2 ? GOLD : '#f0d36a', 1);
}

function candle(x, y, color) {
  jitterAt(x, y);
  const lean = shake(4);
  glow(x + lean, y - 36, 28, '#ffcf5c', .24);
  glow(x + lean, y - 36, 14, '#ffdc7a', .42);
  const wax = inked([[x - 6, y + 6], [x + 6, y + 6], [x + 5 + lean, y - 25], [x - 5 + lean, y - 25]], color, { w: 1.8, amount: .35, off: .5, steps: 4 });
  within(wax, () => { for (let i = -1; i < 4; i++) path(nib([x - 9, y - 22 + i * 10], [x, y - 19 + i * 10], [x + 10, y - 27 + i * 10], 2.6), color === CREAM ? RED : CREAM); });
  inked([[x + lean, y - 52], [x + 7 + lean, y - 36], [x + 4.6 + lean, y - 28], [x - 4.6 + lean, y - 28], [x - 6 + lean, y - 36]], '#f4a92c', { w: 1.3, amount: .3, off: .3, steps: 5 });
  circle(x + lean, y - 33, 3, '#fff3bd');
  inked([[x - 15, y + 4], [x + 15, y + 4], [x + 8, y + 13], [x - 8, y + 13]], GOLD, { w: 1.7, amount: .5, off: .4, steps: 4 });
}

// A broad wired ribbon, edged in gold, twisting as it falls.
function swirl(points, wide) {
  const line = spline(points, false, 18), turn = outward(line, false), phase = rr(0, TAU);
  const w = i => { const f = i / line.length; return wide * (.28 + .72 * Math.abs(Math.cos(phase + f * Math.PI * 3))) * Math.min(1, .15 + f * 5, .15 + (1 - f) * 5); };
  const left = line.map((p, i) => add(p, turn[i], w(i) / 2)), right = line.map((p, i) => add(p, turn[i], -w(i) / 2));
  jitterAt(...points[0]);
  path(poly([...left, ...right.slice().reverse()]), RED);
  path(poly(line.map((p, i) => add(p, turn[i], w(i) * .06)), false), 'none', DEEP, wide * .16, ' stroke-linecap="round" opacity=".85"');
  for (const edge of [left, right]) {
    path(poly(edge, false), 'none', GOLD, 2.8, ' stroke-linejoin="round" stroke-linecap="round"');
    path(pen(edge, 1.5, false), INK);
  }
}

// A wrapped box, never quite square, with a bow far too big for it.
function gift(x, bottom, w, h, paper, tie, kind, lean) {
  jitterAt(x, bottom);
  const at = (a, b) => [x + a * w + lean * b * h, bottom - b * h];
  const box = inked([at(-.45, 0), at(0, -.015), at(.45, .01), at(.5, .5), at(.55, 1), at(0, 1.03), at(-.55, .98), at(-.49, .48)], paper, { w: 2.6, amount: .8, off: 1.2, hatch: 13 });
  const mark = paper === CREAM || paper === GOLD ? RED : CREAM;
  within(box, () => {
    if (kind === 0) for (let i = -4; i <= 4; i++) line(`M${xy(at(i * .24, -.1))}Q${xy(at(i * .24 + .16, .5))} ${xy(at(i * .24, 1.1))}`, w * .07, mark);
    else if (kind === 1) for (let b = .12, row = 0; b < 1; b += .24, row++) for (let a = -.45; a < .55; a += .2) circle(...at(a + (row % 2) * .08, b), 2.4 + J() * 3.4, mark);
    else if (kind === 2) for (let b = .1; b < 1.1; b += .22) line(`M${xy(at(-.6, b))}L${xy(at(-.36, b + .09))}L${xy(at(-.12, b))}L${xy(at(.12, b + .09))}L${xy(at(.36, b))}L${xy(at(.6, b + .09))}`, 4.2, mark);
    else for (let i = 0; i < 9; i++) { const [px, py] = at(rr(-.45, .45), rr(.1, .9)); line(`M${n(px - 7)} ${n(py)}L${n(px + 7)} ${n(py)}M${n(px)} ${n(py - 7)}L${n(px)} ${n(py + 7)}M${n(px - 5)} ${n(py - 5)}L${n(px + 5)} ${n(py + 5)}M${n(px - 5)} ${n(py + 5)}L${n(px + 5)} ${n(py - 5)}`, 2.2, mark); }
    line(`M${xy(at(rr(-.1, .05), -.05))}Q${xy(at(.04, .5))} ${xy(at(0, 1.1))}`, Math.max(8, w * .13), tie);
  });
  inked([at(-.6, .86), at(.02, .88), at(.6, .87), at(.58, 1.04), at(0, 1.07), at(-.59, 1.03)], paper, { w: 2.3, amount: .7, off: .7 });
  const [kx, ky] = at(0, 1.07), size = Math.min(1.5, w / 90);
  for (const side of [-1, 1]) {
    inked([[kx, ky], [kx + side * 16 * size, ky - 26 * size], [kx + side * 36 * size, ky - 25 * size], [kx + side * 34 * size, ky - 8 * size], [kx + side * 13 * size, ky - 1]], tie, { w: 2.1, amount: .8, off: .8, hatch: 7 });
    curl([kx + side * 4, ky + 2], side > 0 ? .5 : Math.PI - .5, 46 * size, side, 4.2, tie);
  }
  pebble(kx, ky - 3 * size, 7 * size, tie, 1.8);
}

// ---------- hanging it all ----------

// 0 at the top of the tree, 1 at its foot.
const depth = y => (y - APEX) / (BASE - APEX);

// Finds an open spot on a bough and claims it, so trimmings spread themselves evenly.
function spot(r, from = .02, to = 1.02) {
  const perches = limbs.flatMap(line => Array.from({ length: Math.ceil(line.length / 12) }, (_, i) => line.at(i * 12 + 6)))
    .filter(p => depth(p.y) >= from && depth(p.y) <= to);
  for (let tries = 0; perches.length && tries < 320; tries++) {
    const p = pick(perches), x = p.x + rr(-14, 14), y = p.y + rr(-.12, .34) * p.t;
    if (claim(x, y, r)) return [x, y];
  }
}
const spots = (count, r, work, from, to) => {
  for (let i = 0; i < count; i++) { const at = spot(r, from, to); if (at) work(...at, i); }
};

// One of the garland's trinkets, hung by a loop.
function hang(draw, size, from, to) {
  const at = spot(size * .5, from, to);
  if (!at) return;
  const [x, y] = at, top = [x + rr(-6, 6), y - size * .7];
  jitterAt(x, y);
  path(nib(top, [x + rr(-9, 9), y - size * .56], [x, y - size * .44], 2.4), INK);
  circle(...top, 3.4, RED, INK, 1.2);
  placed([x, y], size / 100, rr(-.18, .18), draw);
}

// Where the velvet bows sit: both tips of every other skirt.
const bowSpots = () => tiers.flatMap(({ x, y, w }, i) => i % 2 ? [] : [-1, 1].map(side => [x + side * w * .86, y - 26, side, i]));

function trim() {
  const [tx, ty] = TIP();
  // Places spoken for: the star, and the bows.
  taken.push([tx, ty - 28, 82], [tx, ty + 44, 34]);
  const knots = bowSpots();
  for (const [x, y] of knots) taken.push([x, y, 30]);

  // Lights, spread evenly along the boughs.
  const lit = [];
  for (let i = 0; i < 2600; i++) {
    const line = pick(limbs), p = line.at(rr(.12, .98) * line.length), x = p.x + rr(-9, 9), y = p.y + rr(-.05, .3) * p.t;
    if (lit.every(([a, b]) => Math.hypot(x - a, y - b) > 70)) lit.push([x, y]);
  }
  on(9, () => lit.forEach(([x, y]) => { if (depth(y) >= .54) twinkle(x, y); }));
  on(10, () => lit.forEach(([x, y]) => { if (depth(y) < .54) twinkle(x, y); }));
  on(11, () => tiers.forEach((tier, i) => { if (!(i % 2)) garland(tier, GOLD, 5.8, 0); }));
  on(15, () => tiers.forEach((tier, i) => { if (i % 2) garland(tier, CREAM, 5.4, 0); }));
  on(17, () => knots.forEach(([x, y, side, i]) => {
    const long = 150 - i * 8;
    for (const lean of [-1, 1]) {
      const reach = long * (lean === side ? 1 : .66), way = lean * 16;
      swirl([[x, y + 6], [x + way * 2.2, y + reach * .3], [x + way * .2, y + reach * .55], [x + way * 2.1, y + reach * .8], [x + way * .9, y + reach]], 18);
    }
  }));
  on(16, () => knots.forEach(([x, y, side, i]) => bow(x, y, .54 - i * .02, side * .14)));

  // The largest things claim their places first.
  on(22, () => spots(5, 72, (x, y) => poinsettia(x, y, rr(36, 44)), .3, .96));
  on(19, () => {
    hang(cardinal, 96, .02, .24);
    hang(bells, 86, .16, .4);
    hang(() => stocking(1), 112, .66, 1);
    hang(() => stocking(2), 104, .52, .86);
    hang(mitten, 96, .32, .62);
    hang(trumpet, 100, .56, .9);
    hang(ginger, 74, .7, 1);
    hang(() => card(0), 66, .4, .66);
    hang(() => card(2), 66, .72, 1);
  });
  on(24, () => spots(7, 50, (x, y, i) => candle(x, y, i % 2 ? CREAM : RED), .14, 1));
  const size = y => 13 + 10 * Math.max(0, depth(y));
  on(12, () => spots(18, 46, (x, y, i) => glass(x, y, size(y) * rr(.92, 1.1), i % 3 === 2 ? '#8f1f28' : RED, i % 6 === 5 ? 1 : 0), .06));
  on(13, () => spots(14, 42, (x, y, i) => glass(x, y, size(y) * rr(.82, 1), i % 4 === 3 ? '#eedfb2' : GOLD, i % 4 === 1 ? 1 : 0), .06));
  let style = R() * 7 | 0;
  on(18, () => spots(7, 40, (x, y) => {
    taken.pop();   // the bauble claims its own room
    if (bauble(x, y, size(y), style, [x + rr(-4, 4), y - size(y) * 2.5])) style++;
  }, .1));
  on(14, () => {
    spots(7, 34, (x, y) => { taken.pop(); cone(x, y, rr(42, 56), rr(-.5, .5)); }, .14);
    spots(5, 36, (x, y) => { taken.pop(); holly(x, y, rr(34, 42)); }, .1);
    spots(7, 18, (x, y) => berries(x, y, 4.6), .08);
  });
}

// The crown: a star standing on the very top, tied on with a bow.
function crown() {
  const [x, top] = TIP(), y = top - 34;
  glow(x, y, 112, '#ffcf5c', .13);
  glow(x, y, 78, '#ffd66e', .24);
  for (const [a, turn, len] of [[-2.75, -1, 104], [-.39, 1, 104], [2.55, -1, 72], [.59, 1, 72]]) curl(add([x, y], a, 44), a, len, turn, 4.4, INK);
  curl([x - 8, top + 34], 2.5, 112, -1, 5, RED);
  curl([x + 8, top + 34], .64, 112, 1, 5, RED);
  bow(x, top + 36, .56, 0);
  star(x, y, 68, 7);
  star(x, y, 30, 5);
  circle(x, y, 8, '#fff3bd', INK, 1.5);
}

// ---------- at the foot ----------

function tub() {
  const top = RIM - 8, body = loose(spline([[CX - 108, top + 8], [CX, top + 18], [CX + 108, top], [CX + 92, top + 70], [CX + 70, FLOOR], [CX, FLOOR + 7], [CX - 74, FLOOR - 2], [CX - 88, top + 66]]), 1.4);
  jitterAt(CX, top);
  path(poly(body), RED);
  within(body, () => {
    for (let x = -130; x < 140; x += 46) path(poly([[CX + x, top - 20], [CX + x + 21, top - 20], [CX + x + 4, FLOOR + 30], [CX + x - 15, FLOOR + 30]]), CREAM);
    path(hatching(body, 46, 1.6), INK, null, 0, ' opacity=".75"');
  });
  path(pen(body, 3.4), INK);
  inked([[CX - 126, top - 10], [CX - 40, top + 2], [CX + 56, top], [CX + 126, top - 16], [CX + 120, top + 14], [CX + 28, top + 30], [CX - 70, top + 27], [CX - 124, top + 15]], '#4d6b3c', { w: 3, amount: 1.1, hatch: 12 });
  on(8, () => bow(CX, top + 24, .7, .1));
}

function skirt() {
  const top = RIM + 54, wide = 390;
  const edge = [[CX - 156, top + 6], [CX - 40, top + 12], [CX + 60, top + 4], [CX + 156, top], [CX + 292, top + 30], [CX + wide, FLOOR - 6]];
  const scallops = 12;
  for (let i = 1; i <= scallops * 2; i++) edge.push([CX + wide - i * wide / scallops, FLOOR + (i % 2 ? 28 : 4) + Math.sin(i / 3) * 3]);
  edge.push([CX - 292, top + 34]);
  jitterAt(CX, top);
  const body = loose(spline(edge, true, 5), 1.2);
  path(poly(body), RED);
  within(body, () => {
    for (let i = -9; i <= 9; i++) {
      const from = [CX + i * 17, top - 20], to = [CX + i * 76, FLOOR + 44];
      path(nib(from, mix(from, to, .5), to, 30), '#35542f', null, 0, ' opacity=".82"');
      path(`M${xy([from[0] + 12, from[1]])}L${xy([to[0] + 40, to[1]])}`, 'none', GOLD, 2.4);
    }
    path(`M${CX - wide - 20} ${FLOOR - 8}Q${CX} ${FLOOR - 4} ${CX + wide + 20} ${FLOOR - 8}L${CX + wide + 20} ${FLOOR + 60}L${CX - wide - 20} ${FLOOR + 60}Z`, CREAM);
    path(hatching(body, 40, 1.5), INK, null, 0, ' opacity=".55"');
  });
  path(pen(body, 3), INK);
}

function presents() {
  const put = (day, x, y, w, h, ...rest) => on(day, () => gift(CX + x, FLOOR + y, w, h, ...rest));
  // A few first,
  put(21, -318, 12, 82, 64, RED, '#35542f', 1, -.06);
  put(21, 300, 10, 72, 82, '#35542f', RED, 0, .07);
  put(21, -184, 24, 58, 44, CREAM, RED, 2, .05);
  put(21, 182, 26, 64, 42, GOLD, '#35542f', 3, -.04);
  // then more, the back ones first.
  put(23, -412, -2, 72, 94, '#35542f', GOLD, 3, .08);
  put(23, 408, 0, 78, 66, RED, CREAM, 2, -.08);
  put(23, 98, 32, 56, 70, CREAM, RED, 3, .06);
  put(23, -92, 34, 62, 58, '#8f1f28', GOLD, 0, -.1);
  put(23, 6, 40, 70, 36, '#35542f', CREAM, 1, 0);
}

function toys() {
  const put = (x, y, size, draw, tilt = 0, flip = 1) => { jitterAt(x, size); placed([x, y - size * .43], size / 100, tilt, draw, flip); };
  on(24, () => {
    put(CX - 252, FLOOR + 38, 112, teddy, -.05);
    put(CX + 244, FLOOR + 36, 68, drum);
    put(CX + 400, FLOOR + 40, 86, train, 0, -1);
  });
}

// The picture is cropped to the tree as it stands that day, so a small tree leaves no tall gap.
function drawTree() {
  W = FRAME[2]; H = FRAME[3]; s = 1; T0 = 76;
  R = rng(SEED * 977 + 25);
  keepOut = []; marks = []; taken = []; balls = []; clips = 0; limbs = []; tiers = [];
  path(`M${CX - 470} ${FLOOR + 20}Q${CX} ${FLOOR + 68} ${CX + 470} ${FLOOR + 16}Q${CX} ${FLOOR - 4} ${CX - 470} ${FLOOR + 20}Z`, 'rgba(80,56,28,.14)');
  grown(trunk);
  tub();
  on(20, skirt);
  grown(() => {
    on(4, () => heart(APEX + 190, .3));
    on(7, () => heart(APEX + 330, .52));
    sapling();
    grandTree();
    trim();
    on(25, crown);
  });
  presents();
  toys();
  const k = GROWTH[today - 1] || 1;
  const top = today === 25 ? FRAME[1] : Math.round(today < 8 ? RIM - (RIM - 130) * k - 44 : 100);
  return { top, width: FRAME[2], height: FRAME[1] + FRAME[3] - top };
}

// Paints the drawing's marks onto a canvas, so the page never has to handle the shapes itself.
// It understands only what the pen above writes: paths, moved groups and clipped groups.
function paint({ top, width, height }, pixels) {
  // Phones refuse very large canvases.
  const k = Math.min(pixels / width, Math.sqrt(15e6 / (width * height)));
  const canvas = new OffscreenCanvas(Math.round(width * k), Math.round(height * k)), g = canvas.getContext('2d');
  g.setTransform(k, 0, 0, k, -FRAME[0] * k, -top * k);
  g.miterLimit = 4;
  const read = (mark, name) => { const at = mark.indexOf(` ${name}="`); return at < 0 ? null : mark.slice(at + name.length + 3, mark.indexOf('"', at + name.length + 3)); };
  for (const mark of marks) {
    if (mark.startsWith('<path')) {
      const shape = new Path2D(read(mark, 'd')), fill = read(mark, 'fill'), stroke = read(mark, 'stroke');
      g.globalAlpha = +(read(mark, 'opacity') ?? 1);
      if (fill && fill !== 'none') { g.fillStyle = fill; g.fill(shape); }
      const wide = +(read(mark, 'stroke-width') ?? 1);
      if (stroke && wide > 0) {
        g.strokeStyle = stroke;
        g.lineWidth = wide;
        g.lineCap = read(mark, 'stroke-linecap') || 'butt';
        g.lineJoin = read(mark, 'stroke-linejoin') || 'miter';
        g.stroke(shape);
      }
    } else if (mark.startsWith('<clipPath')) {
      g.save();
      g.clip(new Path2D(read(mark, 'd')));
    } else if (mark.startsWith('<g')) {
      g.save();
      for (const [, move, values] of (read(mark, 'transform') || '').matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) {
        const [a, b = move === 'scale' ? a : 0] = values.trim().split(/[ ,]+/).map(Number);
        if (move === 'translate') g.translate(a, b);
        else if (move === 'scale') g.scale(a, b);
        else g.rotate(a * Math.PI / 180);
      }
    } else if (mark === '</g>') g.restore();
  }
  return canvas.transferToImageBitmap();
}

// Asked for a day, answers with a picture of that day's tree, about as many pixels wide as asked.
// Both the drawing and the painting happen here, so the page itself never stalls.
onmessage = ({ data: { day, pixels } }) => {
  today = day;
  const size = drawTree(), answer = { day, caption: DAYS[day - 1], width: size.width, height: size.height };
  if (typeof OffscreenCanvas === 'function') {
    answer.bitmap = paint(size, pixels);
    postMessage(answer, [answer.bitmap]);
  } else {
    // An older browser: hand over the vector drawing and let the page show it.
    const box = `${FRAME[0]} ${size.top} ${size.width} ${size.height}`;
    postMessage({ ...answer, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="${box}">${marks.join('')}</svg>` });
  }
};
