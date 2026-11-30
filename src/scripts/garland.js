// The Christmas garland: it draws itself along its vine around the wish lists, the toys arrive
// one at a time like guests at a surprise party, and then everything keeps living: gusts,
// fidgets, new curls unfurling, and a household of mice. The pointer or a finger stirs it all.
// ?still=1 turns motion off, as does the system's reduced-motion setting. ?speed=2 grows faster.
// ?clock=manual steps time with window.advance(seconds), for testing.
// The space-filling idea follows kevinraymond/florilegium (MIT); this code is our own.

const svg = document.querySelector('.stage > svg'), main = document.querySelector('main');
const stage = document.querySelector('.stage'), host = document.querySelector('.pieces');
const params = new URLSearchParams(location.search);
if (params.get('font') === 'serif') document.body.classList.add('serif');
if (+params.get('lists') > 0) [...main.querySelectorAll('section')].slice(+params.get('lists')).forEach(e => e.remove());
const SEED = +params.get('seed') || 1;
// How the cedar grows. amount: how often; size: along the swag; fine: how finely feathered;
// lace: share of extra-delicate fronds; trail: length off the loose ends.
// The default is the chosen blend; ?cedar=bold, lacy or trailing show the takes it came from.
const CEDAR = {
  bold: { amount: 1.5, size: 1.22, fine: .92, trail: 1.1 },
  lacy: { amount: 1.15, size: 1.05, fine: 1.45, trail: 1.1 },
  trailing: { amount: .7, size: .95, fine: 1.15, trail: 1.65 },
}[params.get('cedar')] || { amount: 1.38, size: 1.18, fine: .95, lace: .2, trail: 1.4 };
const THICK = +params.get('thick') || 1;
const WORDS = 'h1, h2, li, section > p';
const STILL = params.get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
let pieces = [], capturing = 0;
// Notes taken while drawing, so the garland can later draw itself in a natural order.
let phases = [], things = [], runs = new Map(), nesting = 0;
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

// The page's lettering, one box for each line, with a little breathing room.
function lettering(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  const left = element.tagName === 'LI' ? element.getBoundingClientRect().left : Infinity;
  return [...range.getClientRects()].filter(box => box.width > 1).map(box => ({
    left: Math.min(box.left, left) - 6, right: box.right + 6,
    top: box.top + scrollY - 3, bottom: box.bottom + scrollY + 3,
  }));
}

// Wishes sprout small tendrils, reaching from the nearest side of the garland toward their
// words with a trinket at the tip. Neighbouring wishes take turns, so it never forms a ladder.
function tendrils(sides, T) {
  const items = [...main.querySelectorAll('li')];
  const points = sides.flatMap(line => Array.from({ length: Math.ceil(line.length / 8) }, (_, i) => line.at(i * 8)));
  let style = 0, grown = 0, last = -1;
  const used = { '-1': -9, 1: -9 };   // the latest wish served from each side
  items.forEach((item, i) => {
    const box = lettering(item)[0];
    if (!box) return;   // nothing to reach for while the page is hidden
    const middle = (box.top + box.bottom) / 2;
    const near = side => points.filter(p => (p.x - W / 2) * side > 0 && Math.abs(p.y - (middle - T * .22)) < T * .3)
      .sort((a, b) => Math.abs(a.y - middle + T * .22) - Math.abs(b.y - middle + T * .22))[0];
    const choices = (i % 2 ? [1, -1] : [-1, 1]).filter(side => near(side) && i - used[side] > 1);
    for (const side of choices) {
      const from = near(side), inward = -side, r = T * .1;
      const edge = side < 0 ? box.left - r * 1.7 : box.right + r * 1.9;
      // Short enough to stay leafy, and ending at uneven distances from the words.
      const gap = Math.min((edge - from.x) * inward - T * rr(0, .35), T * rr(1.05, 1.45));
      if (gap < T * .5) continue;
      const tip = [from.x + inward * gap, middle + rr(-4, 4)];
      const at = curve([from.x, from.y], [from.x + inward * gap * .35, from.y - T * .14],
        [tip[0] - inward * gap * .35, tip[1] + T * .2], tip);
      if (![.4, .6, .8, 1].every(f => clear(...at(f).p, 3))) continue;
      cedar(u => at(u * .9), Math.max(T * .7, gap), pick(['#4d6b3c', '#718a66', '#8fa283', '#5f7f6e']), .95);
      wood(at, 2.8 * s, 1.1 * s);
      const [x, y] = tip;
      let kind = R() * (side < 0 ? 3 : 4) | 0;
      if (kind === last) kind = (kind + 1) % 3;
      last = kind;
      style++;
      if (kind === 0) bauble(x, y, r * rr(1, 1.4), style + i);
      else if (kind === 3) star(x, y, 8 * s, pick([4, 5, 7]));
      else if (kind === 2) { holly(x, y, T * .2); berries(x, y, 3.2 * s); }
      else if (kind === 1) {
        curl(tip, at(1).a, T * .5, side, 2 * s);
        for (const [dx, dy] of [[0, 0], [7, 4], [2, 8]]) {
          if (!clear(x + dx * s, y + dy * s, 5)) continue;
          circle(x + dx * s, y + dy * s, 3.6 * s, RED, INK, 1.1 * s);
        }
      }
      grown++;
      used[side] = i;
      break;
    }
  });
  return grown;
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
function planMoments(lines, hanging, bowSpots, centres, T) {
  const stems = lines.flatMap(line => Array.from({ length: Math.ceil(line.length / 10) }, (_, i) => ({ ...line.at(i * 10), line })));
  const plan = [];
  const crowd = (x, y) => Math.min(...stems.map(p => Math.hypot(x - p.x, y - p.y) - p.t * .5));
  // size: height in garland thicknesses. how: hung below the vine, sat in it, or perched on it.
  const want = (name, size, how, from = stems, drop = [.12, .5]) => {
    let best, score = -Infinity;
    const half = T * size * .5;
    for (const p of from) {
      const string = how === 'hang' ? rr(...drop) * T : 0;
      const x = p.x + (how === 'hang' ? rr(-.15, .15) * T : how === 'sit' ? Math.sign(p.x - W / 2) * T * .22 : 0);
      const y = how === 'hang' ? p.y + p.t * .3 + string + half : how === 'perch' ? p.y - p.t * .36 - half * .75 : p.y;
      if (x - half * .8 < 4 || x + half * .8 > W - 4 || y - half < 4 || !clear(x, y, half * (how === 'hang' ? 1.35 : .85))) continue;
      if (plan.some(m => Math.hypot(x - m.x, y - m.y) < (half + m.half) * 1.15)) continue;
      if ([...bowSpots, ...centres].some(([a, b]) => Math.hypot(x - a, y - b) < half + T * .36)) continue;
      const open = crowd(x, y);
      // Favour a stretch that has nothing yet, so the toys travel all the way down.
      const apart = Math.min(T * 3, ...plan.map(m => Math.hypot(x - m.x, y - m.y)));
      const value = apart * .6 + (how === 'sit' ? p.t + rr(0, T * .5)
        : Math.min(open, T * .5) * 2.2 + rr(0, T * .5) + (how === 'perch' && Math.abs(Math.sin(p.a)) < .4 ? T : 0));
      if (value > score) { score = value; best = { name, x, y, half, how, from: [p.x, p.y], tilt: rr(-.16, .16), style: R() * 12 | 0 }; }
    }
    if (best) plan.push(best);
  };
  const sides = stems.filter(p => Math.abs(p.x - W / 2) > W * .12);
  want('teddy', 1.25, 'sit', sides.filter(p => p.y > T * 3));
  want('bells', .7, 'hang');
  const hung = stems.filter(p => hanging.includes(p.line));
  // Stockings gather together, and cards trail along their own stretch.
  const some = (name, size, count, drop) => {
    for (let i = 0; i < count; i++) {
      const last = plan.filter(m => m.name === name).pop();
      const near = last ? hung.filter(p => Math.hypot(p.x - last.from[0], p.y - last.from[1]) < T * 2.4) : hung;
      want(name, size, 'hang', near.length ? near : hung, drop);
    }
  };
  some('stocking', .95, 3);
  some('card', .62, 4, [.3, .85]);
  want('bird', .72, 'perch');
  // The toy box, biggest first. Whatever finds no room stays packed away.
  for (const [name, size, how] of [
    ['horn', .92, 'perch'], ['jackbox', .86, 'perch'], ['trumpet', .8, 'hang'], ['train', .76, 'perch'],
    ['mitten', .7, 'hang'], ['drum', .68, 'sit'], ['skates', .72, 'hang'], ['lollipop', .7, 'sit'],
    ['parcel', .62, 'sit'], ['pinwheel', .66, 'sit'], ['yoyo', .8, 'hang'], ['ginger', .62, 'hang'],
    ['bobbles', .68, 'perch'], ['spinner', .54, 'perch'], ['parcel', .5, 'sit'], ['bobbles', .56, 'perch'],
  ]) want(name, size * 1.24, how, how === 'hang' ? hung : sides, [.1, .55]);
  const clearOfBows = stems.filter(p => bowSpots.every(([x, y]) => Math.hypot(p.x - x, p.y - y) > T * .9));
  for (let i = 0; i < 3; i++) want('cane', .6, 'sit', clearOfBows);
  return plan;
}

function drawMoments(plan, T) {
  let style = 0;
  for (const m of plan) {
    const scale = m.half * 2 / 100;
    const kind = m.how === 'hang' ? 'swing'
      : { teddy: 'breathe', train: 'chug', jackbox: 'pop', pinwheel: 'whirl', spinner: 'twirl', horn: 'toot', bobbles: 'boing', lollipop: 'wag', cane: 'wag' }[m.name] || 'hop';
    movable(kind, m.how === 'hang' ? m.from : [m.x, m.y + m.half * .85], () => {
    if (m.how === 'hang') {
      // Where each hanging thing is tied on.
      const tie = { bells: .6, trumpet: .24, mitten: .8, skates: .96, ginger: .82, yoyo: .96 }[m.name] || .92;
      const top = [m.x + (m.name === 'stocking' ? 8 * scale : m.name === 'mitten' ? -17 * scale : 0), m.y - m.half * tie];
      path(nib(m.from, [m.from[0] + rr(-10, 10), (m.from[1] + top[1]) / 2], top, 2.6 * s), INK);
      circle(...m.from, 3.2 * s, RED, INK, 1.2 * s);
    }
    jitterAt(m.x, m.y);
    const draw = {
      teddy, bells, horn, trumpet, drum, jackbox, train, mitten, lollipop, ginger, skates, yoyo, pinwheel, spinner,
      bird: cardinal, cane: candyCane, stocking: () => stocking(style), card: () => card(style),
      parcel: () => parcel(style), bobbles: () => bobbles(style),
    }[m.name];
    if (['stocking', 'card', 'parcel', 'bobbles'].includes(m.name)) style++;
    // Horns and birds face in toward the words.
    const faces = ['bird', 'horn', 'trumpet', 'train'].includes(m.name) && (m.name === 'train' ? m.x < W / 2 : m.x > W / 2);
    placed([m.x, m.y], scale, m.name === 'cane' ? rr(-.7, .7) : m.tilt, draw, faces ? -1 : 1);
    if (m.name === 'teddy') {        // greenery over its feet, so it nestles in
      const toward = Math.sign(W / 2 - m.x) || 1;
      for (const [dx, lift, turn] of [[-.62, .5, .1], [.55, .56, Math.PI - .1]]) {
        const at = sprout([m.x + dx * T * .8, m.y + lift * T * .85], turn, dx < 0 ? -1 : 1, T * .8, .35);
        cedar(at, T * .8, pick(['#4d6b3c', '#718a66', '#5f7f6e']), 1);
      }
    }
    }, m.name);
  }
}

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

// ---------- life: it draws itself, the party arrives, the mice move in ----------

const canvas = document.querySelector('.stage > canvas'), pen2d = canvas.getContext('2d');
const layer = name => document.querySelector('.' + name);
const SPACE = 'http://www.w3.org/2000/svg';
const MANUAL = params.get('clock') === 'manual';       // for testing: step with advance(seconds)
const PACE = +params.get('speed') || 1;                 // ?speed=2 grows twice as fast
const rand = (a, b) => a + Math.random() * (b - a);
const any = list => list[Math.random() * list.length | 0];
const limit = (v, most) => Math.max(-most, Math.min(most, v));
let T = 0, letters = [], samples = [], near, growth = null, grownBefore = false;
// What the reader has already seen, so resizing the window never starts the show over.
let furthest = 0;
const arrived = new Set();

// A drawing captured as markup, without touching the garland.
function sketch(work, x = 0, y = 0) {
  const kept = marks;
  marks = [];
  capturing++;
  jitterAt(x, y);
  work();
  const made = marks.join('');
  marks = kept;
  capturing--;
  return made;
}

// A small drawing on a layer of its own.
function sprite(where, markup, box) {
  const el = document.createElementNS(SPACE, 'svg');
  el.innerHTML = `<g>${markup}</g>`;
  layer(where).append(el);
  const [x, y, w, h] = box || (() => { const b = el.firstChild.getBBox(); return [b.x - 8, b.y - 8, b.width + 16, b.height + 16]; })();
  el.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  el.setAttribute('width', w);
  el.setAttribute('height', h);
  return { el, inner: el.firstChild, x, y, w, h };
}

const offLetters = (x, y, r) => letters.every(b => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)) > r);
const onScreen = (y, margin = 0) => y > scrollY - margin && y < scrollY + innerHeight + margin;

// ----- the vine as a map: how far along it everything lies -----

function survey(lines) {
  samples = [];
  const strands = lines.map(line => {
    const count = Math.max(2, Math.ceil(line.length / 7) + 1);
    return Array.from({ length: count }, (_, i) => {
      const p = line.at(line.length * i / (count - 1));
      const sample = { x: p.x, y: p.y, t: p.t, a: p.a, g: Infinity, links: [], at: null, events: [] };
      samples.push(sample);
      return sample;
    });
  });
  const cells = new Map(), key = (x, y) => (x >> 6) + ':' + (y >> 6);
  for (const p of samples) (cells.get(key(p.x, p.y)) || cells.set(key(p.x, p.y), []).get(key(p.x, p.y))).push(p);
  near = (x, y) => {
    let best, most = Infinity;
    for (let ring = 1; ring < 40 && !(best && most < (ring - 1) * 64); ring++)
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (ring > 1 && Math.max(Math.abs(i), Math.abs(j)) < ring) continue;
        for (const p of cells.get(((x >> 6) + i) + ':' + ((y >> 6) + j)) || []) {
          const d = Math.hypot(x - p.x, y - p.y);
          if (d < most) { most = d; best = p; }
        }
      }
    return best || samples[0];
  };
  const link = (a, b) => { const d = Math.hypot(a.x - b.x, a.y - b.y); a.links.push([b, d]); b.links.push([a, d]); };
  for (const strand of strands) for (let i = 1; i < strand.length; i++) link(strand[i - 1], strand[i]);
  for (const strand of strands) for (const end of [strand[0], strand[strand.length - 1]])
    for (const other of samples) if (other !== end && !strand.includes(other) && Math.hypot(end.x - other.x, end.y - other.y) < 12) link(end, other);
  // It sets off from the tip that reaches in from the top left, and follows the vine from there.
  let from = strands[0][strands[0].length - 1];
  for (let base = 0; from;) {
    from.g = base;
    const open = [from];
    while (open.length) {
      open.sort((a, b) => b.g - a.g);
      const p = open.pop();
      for (const [q, d] of p.links) if (p.g + d < q.g) { q.g = p.g + d; open.push(q); }
    }
    // Anything not joined on starts from its nearest grown neighbour.
    let next = null, gap = Infinity;
    for (const q of samples) if (q.g === Infinity)
      for (const p of samples) if (p.g < Infinity) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < gap) { gap = d; next = q; base = p.g + d; } }
    from = next;
  }
}

// ----- drawing itself -----

// Seconds each kind of thing waits after the vine has passed.
const WAIT = { vine: 0, back: .35, front: .7, mass: 1.25, curls: 1.1, frills: 1.35, trim: 1.6, centre: 1.8, bows: 2.2, reach: 2.4 };

function prepare() {
  const nodes = [...svg.querySelectorAll('path')].filter(node => !node.closest('clipPath'));
  const indices = marks.flatMap((mark, i) => mark.startsWith('<path') ? [i] : []);
  // Long lists make a tall canvas. Phones and tablets refuse very large ones, but a computer can
  // hold enough to stay sharp while it grows.
  const most = matchMedia('(pointer: coarse)').matches ? 15e6 : 48e6;
  const ratio = Math.min(devicePixelRatio, 2.5, Math.sqrt(most / (W * H)));
  canvas.width = Math.ceil(W * ratio);
  canvas.height = Math.ceil(H * ratio);
  canvas.style.width = canvas.width / ratio + 'px';
  canvas.style.height = canvas.height / ratio + 'px';
  canvas.hidden = false;
  const side = 192, across = Math.ceil(canvas.width / side), down = Math.ceil(canvas.height / side);
  const tiles = Array.from({ length: across * down }, (_, i) => ({ x: i % across * side, y: (i / across | 0) * side, els: [], top: -1, dots: [] }));
  const covering = (left, top, right, bottom, visit) => {
    for (let j = Math.max(0, top * ratio / side | 0); j <= Math.min(down - 1, bottom * ratio / side | 0); j++)
      for (let i = Math.max(0, left * ratio / side | 0); i <= Math.min(across - 1, right * ratio / side | 0); i++) visit(tiles[j * across + i]);
  };
  const base = new DOMMatrix();
  const placing = node => {
    let matrix = base;
    const clips = [], chain = [];
    for (let g = node.parentNode; g !== svg; g = g.parentNode) chain.unshift(g);
    for (const g of chain) {
      const own = g.transform.baseVal.consolidate();
      if (own) matrix = matrix.multiply(DOMMatrix.fromMatrix(own.matrix));
      const id = g.getAttribute('clip-path');
      if (id) clips.push({ matrix, path: new Path2D(svg.querySelector(`#${id.slice(5, -1)} path`).getAttribute('d')) });
    }
    return { matrix, clips };
  };

  let phaseAt = 0, thingAt = 0;
  const elements = [];
  nodes.forEach((node, order) => {
    const index = indices[order], d = node.getAttribute('d');
    while (phaseAt < phases.length - 1 && phases[phaseAt + 1][0] <= index) phaseAt++;
    while (thingAt < things.length && things[thingAt][1] <= index) thingAt++;
    const kind = phases[phaseAt][1], { matrix, clips } = placing(node);
    const box = node.getBBox(), stroke = node.getAttribute('stroke'), width = +node.getAttribute('stroke-width') || 1;
    const el = {
      order, d, matrix, clips, kind, stroke, width, fill: node.getAttribute('fill'),
      cap: node.getAttribute('stroke-linecap') || 'butt', alpha: +(node.getAttribute('opacity') ?? 1),
      reveal: kind === 'mass' || kind === 'vine', on: false, parts: null, shown: 0, tiles: [], full: null,
    };
    elements.push(el);
    covering(box.x - width - 1, box.y - width - 1, box.x + box.width + width + 1, box.y + box.height + width + 1, tile => { tile.els.push(el); el.tiles.push(tile); });
    if (el.reveal) { el.on = true; return; }
    const startOf = text => { const found = text.match(/M(-?[\d.]+) (-?[\d.]+)/); return found ? [+found[1], +found[2]] : [box.x, box.y]; };
    const schedule = ([x, y], wait, event) => {
      const p = near(x, y);
      p.events.push({ wait: wait + Math.min(170, Math.hypot(x - p.x, y - p.y)) * .0045, ...event });
    };
    const run = runs.get(index), thing = things[thingAt] && things[thingAt][0] <= index ? things[thingAt] : null;
    if (run) {                         // a curl or ribbon unwinds along its own length
      el.run = run;
      el.parts = run.steps;
      const p = startOf(d), long = Math.max(.7, box.width + box.height) / 170;
      for (let i = 1; i <= run.steps; i++) schedule(p, WAIT[kind] + long * i / run.steps, { el, count: i });
    } else if (thing) {                // an ornament is inked stroke by stroke
      thing.from ||= startOf(d);
      schedule(thing.from, WAIT[kind] + (index - thing[0]) / (thing[1] - thing[0]) * .55, { el });
    } else if (el.fill === 'none' && d.indexOf('M', 1) > 0) {   // needles sprout one at a time
      const strokes = d.split(/(?=M)/).map(text => ({ text, from: startOf(text) }));
      el.parts = strokes.length;
      el.grown = [];
      for (const part of strokes) schedule(part.from, WAIT[kind] + Math.random() * .15, { el, text: part.text });
    } else schedule(startOf(d), WAIT[kind], { el });
  });
  // The wash behind everything, and the stem, are uncovered along the vine.
  for (const p of samples) {
    p.reveals = { mass: false, vine: false };
    const reach = { mass: p.t * .75 + 17, vine: 11 };
    for (const kind of ['mass', 'vine']) {
      const dot = { p, kind, r: reach[kind], tiles: [] };
      covering(p.x - dot.r, p.y - dot.r, p.x + dot.r, p.y + dot.r, tile => { tile.dots.push(dot); dot.tiles.push(tile); });
      p.events.push({ wait: WAIT[kind], dot });
    }
  }
  const order = [...samples].sort((a, b) => a.g - b.g);
  growth = { ratio, side, tiles, elements, order, next: 0, front: furthest, restore: furthest, slots: new Map(), tick: Math.floor(T * 30), waiting: samples.reduce((n, p) => n + p.events.length, 0), dirty: new Set(), spark: 0 };
}

function paint(el, tile) {
  const g = pen2d, { ratio } = growth;
  g.save();
  for (const clip of el.clips) {
    const m = clip.matrix;
    g.setTransform(ratio * m.a, ratio * m.b, ratio * m.c, ratio * m.d, ratio * m.e, ratio * m.f);
    g.clip(clip.path);
  }
  if (el.reveal) {
    const open = new Path2D();
    for (const dot of tile.dots) if (dot.kind === el.kind && dot.p.reveals[el.kind]) { open.moveTo(dot.p.x + dot.r, dot.p.y); open.arc(dot.p.x, dot.p.y, dot.r, 0, TAU); }
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clip(open);
  }
  const m = el.matrix;
  g.setTransform(ratio * m.a, ratio * m.b, ratio * m.c, ratio * m.d, ratio * m.e, ratio * m.f);
  let shape;
  if (el.parts && el.shown < el.parts) {
    if (el.partialAt !== el.shown) { el.partial = new Path2D(el.run ? el.run.upto(el.shown) : el.grown.join('')); el.partialAt = el.shown; }
    shape = el.partial;
  } else shape = el.full ||= new Path2D(el.d);
  draw2d(g, el, shape);
  g.restore();
}

function draw2d(g, el, shape) {
  g.globalAlpha = el.alpha;
  if (el.fill && el.fill !== 'none') { g.fillStyle = el.fill; g.fill(shape); }
  if (el.stroke) { g.strokeStyle = el.stroke; g.lineWidth = el.width; g.lineCap = el.cap; g.stroke(shape); }
}

function grow(dt, budget) {
  if (!growth) return;
  const G = growth;
  // The vine's tip travels on while it is in sight, and hurries if the reader runs ahead.
  let ahead = 0;
  for (const p of samples) if (p.y < scrollY + innerHeight - 20 && p.g > ahead) ahead = p.g;
  ahead += 60;
  if (T > .3 && G.front < ahead) G.front = Math.min(ahead, G.front + dt * PACE * Math.max(270 * s, (ahead - G.front) / 1.8));
  let tip = null;
  furthest = Math.max(furthest, G.front);
  while (G.next < G.order.length && G.order[G.next].g <= G.front) {
    const p = G.order[G.next++], again = p.g <= G.restore;
    if (!again) tip = p;
    p.at = again ? -100 : T;
    for (const event of p.events) {
      const slot = Math.max(again ? 0 : Math.floor((T + event.wait / PACE) * 30), G.tick + 1);
      (G.slots.get(slot) || G.slots.set(slot, []).get(slot)).push({ ...event, p });
    }
  }
  if (tip && T > G.spark && onScreen(tip.y)) { G.spark = T + .09; sparkle(tip.x + rand(-9, 9), tip.y + rand(-12, 6)); }
  const changed = new Map();
  for (const now = Math.floor(T * 30); G.tick < now;) {
    const due = G.slots.get(++G.tick);
    if (!due) continue;
    G.slots.delete(G.tick);
    G.waiting -= due.length;
    for (const event of due) {
      if (event.dot) {
        event.p.reveals[event.dot.kind] = true;
        for (const tile of event.dot.tiles) G.dirty.add(tile);
        continue;
      }
      const el = event.el;
      const fresh = changed.get(el) || changed.set(el, []).get(el);
      el.on = true;
      if (event.text) { el.grown.push(event.text); fresh.push(event.text); el.shown++; }
      else if (event.count) el.shown = Math.max(el.shown, event.count);
    }
  }
  // Whatever lies on top is simply drawn; anything slipping underneath repaints its patch.
  for (const [el, fresh] of changed) {
    if (el.tiles.every(tile => !G.dirty.has(tile) && el.order >= tile.top)) {
      for (const tile of el.tiles) tile.top = el.order;
      if (fresh.length && !el.clips.length) {
        const m = el.matrix, k = G.ratio;
        pen2d.save();
        pen2d.setTransform(k * m.a, k * m.b, k * m.c, k * m.d, k * m.e, k * m.f);
        draw2d(pen2d, el, new Path2D(fresh.join('')));
        pen2d.restore();
      } else paint(el);
    } else for (const tile of el.tiles) G.dirty.add(tile);
  }
  const began = performance.now(), middle = (scrollY + innerHeight / 2) * G.ratio;
  for (const tile of [...G.dirty].sort((a, b) => Math.abs(a.y - middle) - Math.abs(b.y - middle))) {
    if (performance.now() - began > budget) break;
    pen2d.save();
    pen2d.setTransform(1, 0, 0, 1, 0, 0);
    pen2d.beginPath();
    pen2d.rect(tile.x, tile.y, G.side, G.side);
    pen2d.clip();
    pen2d.clearRect(tile.x, tile.y, G.side, G.side);
    tile.top = -1;
    for (const el of tile.els) if (el.on) { paint(el, tile); tile.top = el.order; }
    pen2d.restore();
    G.dirty.delete(tile);
  }
  // All grown: hand over to the crisp vector drawing and let the canvas go.
  if (G.next === G.order.length && !G.waiting && !G.dirty.size) finishGrowing();
}

function finishGrowing() {
  svg.style.visibility = 'visible';
  canvas.hidden = true;
  canvas.width = canvas.height = 0;
  growth = null;
  grownBefore = true;
}

// Has the garland arrived here, and been here a while?
const settled = (p, seconds) => !growth || (p.at !== null && T - p.at > seconds / PACE);

// ----- little flying things: sparkles, notes, snores, surprise marks -----

let motes = [];
function mote(markup, x, y, { vx = 0, vy = 0, life = 1, sway = 0, spin = 0, grow = 0 } = {}) {
  if (motes.length > 60) return;
  const it = sprite('motes', markup, [-24, -24, 48, 48]);
  motes.push({ ...it, px: x, py: y, vx, vy, life, age: 0, sway, spin, grow, seed: Math.random() * TAU });
}

const sparkle = (x, y) => mote(sketch(() => {
  const r = rand(3, 6.5);
  path(`M0 ${-r}Q1 -1 ${r} 0Q1 1 0 ${r}Q-1 1 ${-r} 0Q-1 -1 0 ${-r}Z`, GOLD, INK, .7);
}), x, y, { vy: rand(-14, -4), vx: rand(-8, 8), life: rand(.5, 1), spin: rand(-90, 90) });

function burst(x, y, reach) {
  const turn = rand(0, TAU), count = 5 + Math.random() * 3 | 0;
  for (let i = 0; i < count; i++) {
    const a = turn + i * TAU / count, color = any([INK, RED, GOLD, INK]);
    const px = x + Math.cos(a) * reach, py = y + Math.sin(a) * reach;
    if (offLetters(px, py, 14)) mote(sketch(() => path(nib(add([0, 0], a, -7), add([0, 0], a + .2, 0), add([0, 0], a, 8), 4), color)), px, py, { vx: Math.cos(a) * 34, vy: Math.sin(a) * 34, life: .55 });
  }
}

function sing(x, y, color) {
  if (offLetters(x + 14, y - 34, 18)) mote(sketch(() => note(0, 0, 4 * s, color), x, y), x, y, { vx: rand(4, 20), vy: rand(-34, -20), life: rand(1.3, 2), sway: 14 });
}

function snore(x, y) {
  if (offLetters(x + 10, y - 30, 18)) mote(sketch(() => line('M-5 -5Q0 -7 5 -5Q0 0 -5 5Q0 3 6 5', 1.7)), x, y, { vx: rand(4, 10), vy: -17, life: 2.4, sway: 7, grow: .5 });
}

function drift(dt) {
  motes = motes.filter(m => {
    m.age += dt;
    if (m.age > m.life) { m.el.remove(); return false; }
    const f = m.age / m.life;
    m.px += m.vx * dt;
    m.py += m.vy * dt;
    m.el.style.transform = `translate(${n(m.px + Math.sin(T * 4 + m.seed) * m.sway * f - 24)}px, ${n(m.py - 24)}px)`;
    m.el.style.opacity = Math.min(1, (1 - f) * 2.2, f * 8 + .2).toFixed(2);
    m.inner.setAttribute('transform', `rotate(${n(m.spin * m.age)}) scale(${(1 + m.grow * f).toFixed(2)})`);
    return true;
  });
}

// ----- the wind: gusts cross the page, and nothing feels them quite alike -----

let gusts = [], nextGust = 5;
function blow() {
  if (T > nextGust) {
    nextGust = T + rand(4, 11);
    gusts.push({ from: Math.random() < .5 ? 1 : -1, start: T, pace: rand(380, 800), power: rand(5, 15), long: rand(.35, .9) });
  }
  gusts = gusts.filter(g => T - g.start < W / g.pace + g.long * 3);
}
const windAt = x => gusts.reduce((sum, g) => {
  const late = (T - g.start - (g.from > 0 ? x : W - x) / g.pace) / g.long;
  return sum + g.from * g.power * Math.exp(-late * late) * (1 + .4 * Math.sin(T * 11 + x * .05));
}, 0);

// ----- the toys: a surprise party, then each with a mind of its own -----

let nextPop = 0;

function wake(piece, instantly) {
  const hangs = piece.kind === 'swing';
  const period = hangs ? rand(1.4, 2.9) : rand(.7, 1.15);
  Object.assign(piece, {
    state: instantly ? 'here' : 'hiding', age: 0,
    angle: 0, turn: 0, stiff: (TAU / period) ** 2, drag: hangs ? rand(.45, 1) : rand(2.2, 3.6), catches: hangs ? rand(.55, 1.35) : rand(.08, .22),
    squash: 0, spring: 0, bounce: rand(11, 17), lift: 0, rise: 0, flip: null, spin: 0, wheel: 0, shift: 0, push: 0,
    seeds: [rand(0, TAU), rand(0, TAU), rand(.5, 1.3), rand(.19, .47)], next: rand(1.5, 9), after: [], touched: 0, wrote: '',
    parts: {},
  });
  for (const node of piece.inner.querySelectorAll('g[class]')) {
    const box = node.getBBox();
    (piece.parts[node.classList[0]] ||= []).push({ node, cx: box.x + box.width / 2, cy: box.y + box.height / 2, v: 0, y: 0, wrote: '' });
  }
}

// What each thing gets up to. later(seconds, deed) strings the deeds out unevenly.
const later = (piece, wait, deed) => piece.after.push([T + wait, deed]);
const shove = (piece, much) => { piece.turn += much * piece.calm * (Math.random() < .5 ? -1 : 1); };
const hop = (piece, speed) => { piece.rise = -speed * Math.sqrt(piece.calm); piece.spring -= .9; };
const squish = (piece, much) => { piece.spring += much; };
const DEEDS = {
  teddy: p => { shove(p, rand(14, 30)); squish(p, rand(.4, .8)); for (let i = 0; i < 3; i++) later(p, .5 + i * rand(.6, .9), () => snore(p.x + 8, p.top + 8)); },
  mitten: p => { for (let i = 0; i < 3; i++) later(p, i * rand(.6, 1), () => snore(p.x - 2, p.top + 6)); shove(p, rand(10, 26)); },
  jackbox: p => { squish(p, 1.4); later(p, .28, () => { for (const j of p.parts.jester || []) j.v = -rand(190, 290); hop(p, rand(60, 110)); burst(p.x, p.top + 10, 18); }); },
  train: p => { let t = 0; for (let i = 0; i < 3 + Math.random() * 4; i++) later(p, t += rand(.16, .34), () => { p.push += (i % 2 ? -1 : 1) * rand(50, 100) * p.calm; shove(p, rand(8, 18)); }); },
  horn: p => { for (let i = 0; i < 1 + Math.random() * 3; i++) later(p, i * rand(.3, .55), () => { squish(p, 1.1); shove(p, 24); sing(p.x + p.reach * .6, p.top + 6, any([RED, '#4d6b3c', GOLD])); }); },
  drum: p => { let t = 0; for (let i = 0; i < 4 + Math.random() * 7; i++) later(p, t += any([.11, .11, .22, .34]), () => { const stick = (p.parts[i % 2 ? 'stickL' : 'stickR'] || [])[0]; if (stick) stick.v = -260; squish(p, .45); }); },
  bird: p => any([
    () => { hop(p, rand(110, 170)); later(p, rand(.45, .8), () => hop(p, rand(60, 120))); },
    () => { p.flip = { from: T, long: .35, turns: .5 }; },
    () => { for (let i = 0; i < 3; i++) later(p, i * rand(.17, .3), () => { p.turn += 95 * p.calm; }); },
    () => { for (let i = 0; i < 2 + Math.random() * 2; i++) later(p, i * .24, () => { squish(p, .7); sing(p.x, p.top + 6, RED); }); },
  ])(),
  pinwheel: p => { p.spin += rand(260, 900) * (Math.random() < .5 ? -1 : 1); },
  spinner: p => { p.flip = { from: T, long: rand(1.4, 2.4), turns: 3 + (Math.random() * 3 | 0) }; later(p, p.flip.long, () => shove(p, 60)); },
  bobbles: p => (p.parts.bob || []).forEach(bob => later(p, rand(0, .6), () => { bob.v += rand(90, 210) * (Math.random() < .5 ? -1 : 1) * p.calm; })),
  yoyo: p => { p.drop = { from: T, long: rand(1.1, 1.6), turns: 1 + (Math.random() * 2 | 0) }; },
  bells: p => { for (let i = 0; i < 5; i++) later(p, i * rand(.1, .17), () => { p.turn += (i % 2 ? -1 : 1) * 85 * p.calm; if (i % 2) sing(p.x + rand(-14, 14), p.top + p.reach, GOLD); }); },
  ginger: p => { for (let i = 0; i < 6; i++) later(p, i * rand(.2, .32), () => { p.turn += (i % 2 ? -1 : 1) * 100 * p.calm; if (i % 3 === 0) hop(p, 90); }); },
  parcel: p => { for (let i = 0; i < 2 + Math.random() * 3; i++) later(p, i * rand(.09, .2), () => { shove(p, 70); squish(p, rand(-.6, .8)); }); if (Math.random() < .5) later(p, .75, () => hop(p, rand(100, 150))); },
  stocking: p => { for (let i = 0; i < 3; i++) later(p, i * rand(.2, .4), () => { squish(p, rand(.6, 1.1)); shove(p, rand(14, 32)); }); },
  card: p => { if (Math.random() < .5) p.flip = { from: T, long: rand(.8, 1.3), turns: 1 }; else shove(p, rand(35, 70)); },
  bauble: p => { if (Math.random() < .3) p.flip = { from: T, long: rand(1, 1.8), turns: 1 + (Math.random() * 2 | 0) }; else shove(p, rand(18, 45)); },
  lollipop: p => { shove(p, rand(60, 110)); later(p, rand(.2, .5), () => shove(p, rand(40, 80))); },
  cane: p => { shove(p, rand(50, 100)); if (Math.random() < .4) hop(p, 90); },
  skates: p => { shove(p, rand(25, 60)); },
  trumpet: p => DEEDS.horn(p),
};

// Surprise! One at a time, never on a beat: a quick pair here, a held breath there.
function party() {
  if (T < nextPop) return;
  const ready = pieces.filter(p => p.state === 'hiding' && onScreen(p.y, -20) && settled(p.home, 2.4));
  if (!ready.length) return;
  const piece = any(ready), dice = Math.random();
  nextPop = T + (dice < .2 ? rand(.12, .24) : dice > .8 ? rand(1.3, 2.1) : rand(.45, .95)) * (ready.length > 9 ? .7 : 1) / PACE;
  arrived.add(pieces.indexOf(piece));
  piece.state = 'popping';
  piece.age = 0;
  piece.style = piece.kind === 'swing' ? any(['drop', 'drop', 'peek', 'spin']) : any(['peek', 'peek', 'spring', 'spin']);
}

const springy = f => f >= 1 ? 1 : 1 - Math.exp(-6.2 * f) * Math.cos(11.5 * f);

function entrance(piece, dt) {
  const before = piece.age, f = piece.age += dt;
  const passed = at => before < at && f >= at;
  let size = 1, wide = 1, lift = 0, tilt = 0;
  const arrive = () => {
    burst(piece.x, piece.y, piece.reach * 1.15);
    if (piece.kind === 'swing') piece.turn += (Math.random() < .5 ? -1 : 1) * rand(60, 150) * piece.calm;
    else { squish(piece, rand(.8, 1.5)); piece.turn += rand(-50, 50) * piece.calm; }
  };
  if (piece.style === 'peek') {          // a cautious look, a held breath, then out it jumps
    if (f < .75) { size = .5 * springy(f / .45); lift = 12; tilt = Math.sin(f * 17) * 9 * Math.max(0, f - .3); }
    else { size = .5 + .5 * springy((f - .75) / .75); lift = 12 * Math.max(0, 1 - (f - .75) * 7) - 20 * Math.sin(Math.min(1, (f - .75) * 2.6) * Math.PI) * piece.calm; }
    if (passed(.75)) arrive();
    if (f > 1.5) piece.state = 'here';
  } else if (piece.style === 'drop') {
    size = springy(f / .8);
    lift = -26 * Math.max(0, 1 - f * 3.5) * piece.calm;
    if (passed(.1)) arrive();
    if (f > .9) piece.state = 'here';
  } else if (piece.style === 'spin') {
    size = springy(f / .9);
    wide = Math.cos(Math.min(1, f / .8) ** .6 * TAU * 2);
    if (passed(.25)) arrive();
    if (f > .95) piece.state = 'here';
  } else {
    size = springy(f / .75);
    lift = 16 * Math.max(0, 1 - f * 4);
    if (passed(.14)) arrive();
    if (f > .8) piece.state = 'here';
  }
  return { size: Math.max(.001, size), wide, lift, tilt };
}

function stir(dt) {
  for (const piece of pieces) {
    if (piece.state === 'hiding' || !onScreen(piece.y, 120)) continue;
    const hangs = piece.kind === 'swing', calm = piece.calm, [a, b, fast, slow] = piece.seeds;
    const here = piece.state === 'here';
    if (here && T > piece.next) {
      piece.next = T + rand(4, 15);
      (DEEDS[piece.name] || DEEDS.bauble)(piece);
    }
    piece.after = piece.after.filter(([due, deed]) => { if (T < due) return true; deed(); return false; });
    // Restless air that comes and goes, plus whatever gust is passing.
    const restless = (Math.sin(T * fast * 2.3 + a) * Math.sin(T * slow + b) + .45 * Math.sin(T * slow * 3.1 + a * 2)) * (hangs ? 5.5 : 1.2);
    const lean = (restless + windAt(piece.x)) * piece.catches * calm;
    piece.turn += ((lean - piece.angle) * piece.stiff - piece.turn * piece.drag) * dt;
    piece.angle = limit(piece.angle + piece.turn * dt, (hangs ? 24 : 15) * Math.max(.3, calm));
    piece.spring += (-piece.squash * piece.bounce * piece.bounce - piece.spring * 6) * dt;
    piece.squash = limit(piece.squash + piece.spring * dt, .24);
    if (piece.lift < 0 || piece.rise < 0) {
      piece.rise += 700 * dt;
      piece.lift += piece.rise * dt;
      if (piece.lift >= 0) { piece.lift = 0; squish(piece, Math.min(1.8, piece.rise * .008)); piece.rise = 0; }
    }
    piece.push += (-piece.shift * 60 - piece.push * 5) * dt;
    piece.shift = limit(piece.shift + piece.push * dt, 16 * calm);

    const show = here ? { size: 1, wide: 1, lift: 0, tilt: 0 } : entrance(piece, dt);
    let wide = show.wide;
    if (piece.flip) {
      const f = (T - piece.flip.from) / piece.flip.long;
      // Half a turn leaves a thing facing the other way; whole turns bring it back.
      if (f >= 1) { if (piece.flip.turns === .5) piece.facing = -(piece.facing || 1); piece.flip = null; }
      else wide *= Math.cos((1 - (1 - f) ** 2) * TAU * piece.flip.turns);
    }
    wide *= piece.facing || 1;
    const breath = piece.name === 'teddy' || piece.name === 'mitten' ? Math.sin(T * 1.7 + a) * .018 : 0;
    const [px, py] = piece.pivot, tall = (1 + piece.squash + breath) * show.size, broad = (1 - piece.squash * .65) * show.size * wide;
    const pose = `translate(${n(px + piece.shift)} ${n(py + piece.lift + show.lift)}) rotate(${(piece.angle + show.tilt).toFixed(1)}) scale(${broad.toFixed(3)} ${tall.toFixed(3)}) translate(${n(-px)} ${n(-py)})`;
    if (pose !== piece.wrote) piece.inner.setAttribute('transform', piece.wrote = pose);
    if (piece.el.style.opacity !== '1') piece.el.style.opacity = 1;
    fiddle(piece, dt);
  }
}

// The moving parts inside a toy.
function fiddle(piece, dt) {
  const put = (part, pose) => { if (pose !== part.wrote) part.node.setAttribute('transform', part.wrote = pose); };
  const { parts, calm } = piece;
  for (const j of parts.jester || []) {
    j.v += (-j.y * 120 - j.v * 4) * dt;
    j.y = limit(j.y + j.v * dt, 30);
    put(j, `translate(0 ${n(j.y * calm + Math.sin(T * 3.1 + piece.seeds[0]) * 1.4)})`);
  }
  (parts.blades || []).forEach(blades => {
    piece.spin += (windAt(piece.x) * 55 + 35 - piece.spin) * .7 * dt;
    piece.wheel = (piece.wheel + piece.spin * dt) % 360;
    put(blades, `rotate(${n(piece.wheel)} 0 -12)`);
  });
  (parts.steam || []).forEach((puffed, i) => {
    const f = (T * .55 + i * .37 + piece.seeds[0]) % 1;
    put(puffed, `translate(${n((-6 - 22 * f) * calm + Math.sin(T * 3 + i) * 2)} ${n((10 - 36 * f) * calm)}) translate(${n(puffed.cx)} ${n(puffed.cy)}) scale(${(.45 + f * .95).toFixed(2)}) translate(${n(-puffed.cx)} ${n(-puffed.cy)})`);
    puffed.node.setAttribute('opacity', Math.min(1, Math.sin(f * Math.PI) * 1.8).toFixed(2));
  });
  (parts.notes || []).forEach(notes => put(notes, `translate(${n(Math.sin(T * 2.2) * 2.5)} ${n(Math.sin(T * 3.3) * 3 * calm)})`));
  for (const [name, hand, way] of [['stickL', [-42, -38], -1], ['stickR', [40, -42], 1]]) {
    for (const stick of parts[name] || []) {
      stick.v += (-stick.y * 420 - stick.v * 14) * dt;
      stick.y += stick.v * dt;
      put(stick, `rotate(${n(stick.y * way * 1.6)} ${hand[0]} ${hand[1]})`);
    }
  }
  (parts.bob || []).forEach((bob, i) => {
    bob.v += ((Math.sin(T * (1.3 + i * .5) + i * 2) * 5 + windAt(piece.x) * .5 - bob.y) * (22 + i * 8) - bob.v * 1.6) * dt;
    bob.y = limit(bob.y + bob.v * dt, 24 * calm);
    put(bob, `rotate(${n(bob.y)} 0 46)`);
  });
  for (const head of parts.head || []) put(head, `translate(0 ${n(Math.sin(T * 1.7 + piece.seeds[0]) * 1.6)}) rotate(${n(Math.sin(T * .6) * 4)} -2 -4)`);
  let drop = 0;
  if (piece.drop) {
    const f = (T - piece.drop.from) / piece.drop.long;
    if (f >= 1) piece.drop = null;
    else drop = Math.abs(Math.sin(f * Math.PI * piece.drop.turns)) * 34 * calm * calm;
  }
  for (const disc of parts.disc || []) put(disc, `translate(0 ${n(drop)}) rotate(${n(drop * 11 % 360)} 0 28)`);
  for (const thread of parts.thread || []) put(thread, `translate(0 6) scale(1 ${(1 + drop / 3).toFixed(2)}) translate(0 -6)`);
}

// ----- the mice -----

const COATS = [['#b9aca1', '#8b7d73'], ['#b99572', '#8a6a4c'], ['#e9ddc9', '#b6a48c'], ['#a4a3a9', '#76757d']];

// A face that peeks over the greenery, in one of several outfits.
function peekFace([coat, dark], wear) {
  group('ears', () => { for (const x of [-20, 20]) { puff(x, -26, 13, coat); pebble(x, -26, 6, '#e2b4a6', 1.4); } });
  inked([[-22, -8], [-10, -26], [11, -25], [23, -8], [14, 10], [0, 17], [-14, 10]], coat, { w: 2.4, amount: .8 });
  group('eyes', () => { for (const x of [-9, 9]) { circle(x, -8, 4.2, INK); circle(x - 1.4, -9.5, 1.4, CREAM); } });
  pebble(0, 3, 4.6, '#c9685f', 1.4);
  line('M-7 7l-22 -3M-7 10l-20 7M7 7l22 -5M7 10l21 7', 1.4);
  if (wear === 'cap') {
    inked([[-14, -24], [-4, -42], [14, -52], [34, -46], [40, -28], [31, -34], [20, -36], [14, -23]], RED, { w: 2, amount: .7 });
    line('M-3 -39q9 5 14 14M12 -50q6 8 7 15M30 -45q-2 6 -1 10', 3, CREAM);
    puff(40, -25, 6, CREAM);
  } else if (wear === 'bow') {
    for (const side of [-1, 1]) inked([[0, -25], [side * 15, -36], [side * 17, -20], [side * 5, -21]], RED, { w: 1.7, amount: .5, steps: 5 });
    pebble(0, -24, 4, RED, 1.4);
  } else {
    inked([[-18, 11], [0, 18], [18, 11], [20, 21], [0, 29], [-20, 21]], '#4d6b3c', { w: 2, amount: .6 });
    line('M-12 16l2 9M0 20v9M12 16l-2 9', 2.4, CREAM);
  }
  for (const x of [-18, 18]) inked([[x - 8, 26], [x - 5, 14], [x + 5, 14], [x + 8, 26]], coat, { w: 1.8, amount: .5, steps: 5 });
}

// A whole mouse, side on, facing right, with its feet at 0 0.
function scamperer([coat, dark], wear, load) {
  group('tail', () => line('M-30 -15C-52 -6 -60 -30 -76 -29C-92 -27 -90 -7 -76 -11C-69 -14 -73 -22 -79 -19', 3.4, dark));
  const leg = (name, x, color) => group(name, () => { line(`M${x} -14q-3 7 1 13h8`, 5, INK); line(`M${x} -14q-3 7 1 13h7`, 2.6, color); });
  leg('far1', -12, dark);
  leg('far2', 18, dark);
  inked([[-34, -14], [-27, -31], [-8, -40], [14, -36], [27, -24], [20, -9], [0, -5], [-24, -6]], coat, { w: 2.3, amount: .8, hatch: 11 });
  inked([[-14, -11], [4, -16], [19, -14], [13, -7], [-4, -6]], '#f2e8d6', { w: 1, amount: .5, off: 0 });
  leg('near1', -22, coat);
  leg('near2', 9, coat);
  if (load === 'bauble') group('load', () => { pebble(-9, -52, 14, RED, 2); line('M-21 -52q12 7 24 -1', 3, CREAM); line('M-9 -66v-5', 3, GOLD); });
  if (load === 'cane') group('load', () => { line('M-20 -28L-6 -68C-2 -80 14 -77 10 -65', 9, INK); line('M-20 -28L-6 -68C-2 -80 14 -77 10 -65', 6, CREAM); line('M-17 -40l7 1M-13 -51l7 1M-9 -62l7 1M1 -76l1 6', 3.2, RED); });
  if (load === 'parcel') group('load', () => { inked([[-27, -62], [4, -66], [7, -39], [-23, -36]], '#4d6b3c', { w: 2.2, amount: .6, steps: 5 }); line('M-11 -64l2 27M-25 -49l30 -4', 4, RED); puff(-11, -67, 5, RED); });
  group('head', () => {
    inked([[12, -36], [26, -48], [40, -42], [57, -28], [45, -19], [27, -17], [14, -22]], coat, { w: 2.3, amount: .6 });
    puff(21, -50, 12, coat);
    pebble(21, -50, 6, '#e2b4a6', 1.3);
    circle(39, -34, 3, INK);
    circle(38, -35.2, 1.1, CREAM);
    pebble(57, -28, 3.8, '#c9685f', 1.3);
    line('M47 -25l17 4M45 -23l12 10M48 -28l16 -6', 1.1);
    flick([39, -22], [44, -19], [49, -22], 2.2);
    if (wear === 'cap') group('trail', () => {
      inked([[28, -50], [18, -64], [-2, -66], [-20, -54], [-28, -40], [-14, -52], [0, -55], [13, -45]], RED, { w: 2, amount: .7 });
      line('M16 -62q-4 6 -3 13M0 -65q-5 5 -5 11M-16 -56q-3 4 -2 7', 3, CREAM);
      puff(-29, -39, 6, CREAM);
    });
  });
  if (wear === 'scarf') {
    group('trail', () => { inked([[14, -24], [-4, -30], [-26, -26], [-44, -36], [-40, -22], [-22, -15], [-2, -21], [14, -15]], '#4d6b3c', { w: 1.8, amount: .8 }); line('M-30 -28l3 9M-16 -26l2 8', 2.4, CREAM); });
    inked([[11, -34], [20, -32], [22, -15], [13, -16]], '#4d6b3c', { w: 1.8, amount: .4, steps: 4 });
  }
}

let peekers = [], runners = [], nextRun = 7, nextParade = 14, ribbonLine = null;

// Somewhere on top of the greenery that is clear of words, toys and other mice.
function hideout(visibleOnly) {
  const spots = samples.filter(p => (!visibleOnly || onScreen(p.y, -70)) && settled(p, 3)).map(p => ({ x: p.x, y: p.y - p.t * .34, p }))
    .filter(({ x, y }) => x > 50 && x < W - 50 && y > 80 && offLetters(x, y - 28, 46)
      && pieces.every(piece => Math.hypot(x - piece.x, y - 28 - piece.y) > piece.reach + 28)
      && peekers.every(m => !m.spot || Math.hypot(x - m.spot.x, y - m.spot.y) > 170));
  return spots.length ? any(spots) : null;
}

function makePeekers() {
  peekers = [['cap', 0], ['bow', 1], ['scarf', 2]].map(([wear, coat], i) => {
    const hole = document.createElement('div');
    hole.className = 'hole';
    layer('critters').append(hole);
    const face = sprite('critters', sketch(() => placed([46, 56], .8 * Math.max(.85, s), 0, () => peekFace(COATS[coat], wear)), coat, i), [0, 0, 92, 78]);
    hole.append(face.el);
    hole.style.display = 'none';
    return { hole, face, spot: null, up: 0, v: 0, want: 0, until: rand(2, 5) + i * 4, look: 0, next: 0, wrote: '' };
  });
}

function movePeeker(m, spot) {
  m.spot = spot;
  m.hole.style.display = spot ? 'block' : 'none';
  if (spot) Object.assign(m.hole.style, { left: spot.x - 46 + 'px', top: spot.y - 76 + 'px' });
}

function peekAbout(dt) {
  for (const m of peekers) {
    if (!m.want && T > m.until) {
      const spot = hideout(true);
      if (spot) { movePeeker(m, spot); m.want = 1; m.until = T + rand(3, 6); m.next = 0; }
      else m.until = T + 1.5;
    } else if (m.want && T > m.until) { m.want = 0; m.until = T + rand(3, 11); }
    if (!m.spot || (!m.want && m.up < .005 && Math.abs(m.v) < .05)) continue;
    m.v += ((m.want - m.up) * (m.want ? 130 : 260) - m.v * (m.want ? 11 : 26)) * dt;
    m.up = Math.max(0, m.up + m.v * dt);
    if (T > m.next) { m.next = T + rand(.45, 1.3); m.look = any([-1, 0, 1, 0]); }
    m.gaze = (m.gaze || 0) + (m.look - (m.gaze || 0)) * Math.min(1, dt * 9);
    const pose = `translate(${n(m.gaze * 3)} ${n((1 - m.up) * 80)}) rotate(${n(m.gaze * 8)} 46 60)`;
    if (pose !== m.wrote) m.face.inner.setAttribute('transform', m.wrote = pose);
    const [ears, eyes] = ['ears', 'eyes'].map(name => m.face.inner.querySelector('.' + name));
    eyes.setAttribute('transform', `translate(${n(m.gaze * 3.5)} 0)${(T * 1.3 + m.spot.x) % 4 < .13 ? ' translate(0 -7) scale(1 .15) translate(0 47)' : ''}`);
    ears.setAttribute('transform', `translate(0 ${n(Math.max(0, Math.sin(T * 19)) * ((T + m.spot.y) % 2.7 < .3 ? -2.5 : 0))})`);
  }
}

// Stretches of garland a mouse can run along without crossing the words.
function trails() {
  const found = [];
  let path = [];
  const close = () => { if (path.length > 22) found.push(path); path = []; };
  for (const p of samples) {
    const last = path[path.length - 1];
    let nx = -Math.sin(p.a), ny = Math.cos(p.a);
    if (ny > .25 || (Math.abs(ny) <= .25 && nx * (W / 2 - p.x) < 0)) { nx = -nx; ny = -ny; }
    const foot = { x: p.x + nx * p.t * .2, y: p.y + ny * p.t * .2, p };
    const fine = onScreen(foot.y, -30) && foot.x > -20 && foot.x < W + 20 && settled(p, 3.2) && offLetters(foot.x, foot.y - 18, 40);
    if (!fine || (last && Math.hypot(foot.x - last.x, foot.y - last.y) > 18)) close();
    if (fine) path.push(foot);
  }
  close();
  return found;
}

function release(route, { delay = 0, speed = rand(80, 150), wear, load, coat = any(COATS), pauses = true } = {}) {
  const k = .62 * Math.max(.8, s);
  const body = sprite('critters', sketch(() => scamperer(coat, wear, load), speed, delay), [-110, -90, 190, 104]);
  body.el.setAttribute('width', 190 * k);
  body.el.setAttribute('height', 104 * k);
  body.el.style.opacity = 0;
  const parts = Object.fromEntries(['tail', 'far1', 'far2', 'near1', 'near2', 'head', 'trail', 'load'].map(name => [name, body.inner.querySelector('.' + name)]));
  const m = { ...body, k, route, parts, at: 0, speed, base: speed, delay, size: 0, step: rand(0, 6), tilt: null, pause: 0, nextPause: pauses ? rand(.7, 2.2) : Infinity, startled: 0, hop: 0, long: 0, marks: [0] };
  for (let i = 1; i < route.length; i++) m.marks.push(m.long += Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y));
  runners.push(m);
  return m;
}

function sendMice() {
  if (T > nextParade) {
    const routes = trails().filter(r => r.length > 45);
    if (routes.length) {
      const route = any(routes), way = Math.random() < .5 ? route : [...route].reverse(), speed = rand(62, 78);
      const troupe = [['cap', null], ['scarf', null], [null, null]].map(([wear], i) => release(way, { delay: i * .95, speed, wear, coat: COATS[i], pauses: false }));
      const band = sprite('critters', `<path fill="none" stroke="${INK}" stroke-width="6.4" stroke-linecap="round"/><path fill="none" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>`, [0, 0, 1, 1]);
      ribbonLine = { ...band, troupe };
      nextParade = T + rand(28, 50);
    } else nextParade = T + 3;
  }
  if (T > nextRun) {
    const routes = runners.length < 3 ? trails() : [];
    nextRun = T + (routes.length ? rand(3.5, 8) : 2);
    if (routes.length) {
      let route = any(routes);
      const span = 24 + Math.random() * 50 | 0, from = Math.random() * Math.max(1, route.length - span) | 0;
      route = route.slice(from, from + span);
      if (Math.random() < .5) route.reverse();
      const load = any([null, null, 'bauble', 'cane', 'parcel']);
      release(route, { load, wear: any(load ? ['scarf', null] : ['cap', 'scarf', null]) });
    }
  }
}

function scamper(dt) {
  sendMice();
  runners = runners.filter(m => {
    if (m.delay > 0) { m.delay -= dt; return true; }
    const leaving = m.at >= m.long;
    m.size += ((leaving ? -1 : 1) * dt) / .3;
    m.size = Math.min(1, m.size);
    if (leaving && m.size <= 0) { m.el.remove(); m.gone = true; return false; }
    if (m.pause > 0) m.pause -= dt;
    else {
      m.at = Math.min(m.long, m.at + m.speed * dt);
      m.step += dt * m.speed * .17;
      if (T > m.startled && (m.nextPause -= dt) < 0) { m.pause = rand(.5, 1.5); m.nextPause = rand(1, 2.6); }
    }
    if (T > m.startled) m.speed = m.base;
    let i = 1;
    while (i < m.route.length - 1 && m.marks[i] < m.at) i++;
    const a = m.route[i - 1], b = m.route[i], f = Math.max(0, Math.min(1, (m.at - m.marks[i - 1]) / (m.marks[i] - m.marks[i - 1] || 1)));
    const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
    const heading = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    const back = Math.cos(heading / 180 * Math.PI) < -.05, wanted = back ? ((heading + 360) % 360) - 180 : heading;
    m.tilt = m.tilt === null || m.back !== back ? wanted : m.tilt + (wanted - m.tilt) * Math.min(1, dt * 8);
    m.back = back;
    m.x2 = x;
    m.y2 = y;
    m.hop = Math.max(0, m.hop - dt);
    const moving = m.pause <= 0, bob = moving ? Math.abs(Math.sin(m.step)) * -4 : 0, jump = Math.sin(Math.min(1, m.hop / .35) * Math.PI) * -22;
    m.el.style.transform = `translate(${n(x - 110 * m.k)}px, ${n(y - 90 * m.k)}px)`;
    m.el.style.opacity = Math.max(0, Math.min(1, m.size * 2)).toFixed(2);
    const grown = Math.max(.001, m.size);
    m.inner.setAttribute('transform', `translate(0 ${n(bob + jump)}) rotate(${n(m.tilt)}) scale(${((back ? -1 : 1) * grown).toFixed(2)} ${grown.toFixed(2)})`);
    const swing = moving ? Math.sin(m.step) * 34 : 0;
    const set = (name, pose) => m.parts[name]?.setAttribute('transform', pose);
    set('near1', `rotate(${n(swing)} -22 -14)`);
    set('far2', `rotate(${n(swing * .9)} 18 -14)`);
    set('near2', `rotate(${n(-swing)} 9 -14)`);
    set('far1', `rotate(${n(-swing * .9)} -12 -14)`);
    set('tail', `rotate(${n(Math.sin(T * (moving ? 11 : 2.6) + m.step) * (moving ? 9 : 13))} -30 -15)`);
    // Paused, it sniffs the air and peers about.
    set('head', `rotate(${n(moving ? Math.sin(m.step * 2) * 3 : -13 + Math.sin(T * 13) * 4 + Math.sin(T * 2.2) * 9)} 16 -26)`);
    set('trail', `rotate(${n(Math.sin(T * 9 + m.step) * (moving ? 6 : 2))} 12 -22)`);
    set('load', `translate(0 ${n(moving ? Math.sin(m.step * 2) * 2.5 : 0)})`);
    return true;
  });
  if (ribbonLine) {
    const holding = ribbonLine.troupe.filter(m => !m.gone && m.size > .6 && m.x2 !== undefined);
    if (ribbonLine.troupe.every(m => m.gone)) { ribbonLine.el.remove(); ribbonLine = null; return; }
    const ends = holding.map(m => [m.x2, m.y2 - 20 * m.k * 1.4]);
    let d = '';
    for (let i = 1; i < ends.length; i++) {
      const [p, q] = [ends[i - 1], ends[i]];
      d += `M${xy(p)}Q${n((p[0] + q[0]) / 2)} ${n((p[1] + q[1]) / 2 + 13 + Math.sin(T * 8 + i * 2) * 6)} ${xy(q)}`;
    }
    ribbonLine.el.style.overflow = 'visible';
    for (const strip of ribbonLine.inner.children) strip.setAttribute('d', d);
  }
}

// ----- new growth: curls and fronds keep unfurling, and in time make way -----

let shoots = [], nextShoot = 6;

function shoot(p, sideways) {
  const side = sideways || (Math.random() < .5 ? 1 : -1), a = p.a + side * (Math.PI / 2 + rand(-.5, .5));
  const from = add([p.x, p.y], a, p.t * .32);
  const frond = Math.random() < .35, long = (frond ? rand(34, 56) : rand(48, 92)) * Math.max(.8, s);
  const points = [from];
  let heading = a - side * .45;
  const winds = side * (Math.random() < .5 ? 1 : -1);
  for (let i = 0; i < 28; i++) {
    heading += winds * (.015 + (frond ? .06 : .46) * (i / 28) ** 2);
    points.push(add(points[i], heading, long / 28));
  }
  const clearOf = ([x, y]) => x > 10 && x < W - 10 && offLetters(x, y, frond ? 20 : 11);
  if (!points.every(clearOf)) return false;
  const end = points[28];
  if (pieces.some(piece => Math.hypot(end[0] - piece.x, end[1] - piece.y) < piece.reach)) return false;
  if (shoots.some(o => Math.hypot(end[0] - o.end[0], end[1] - o.end[1]) < 55)) return false;
  let made;
  if (frond) {
    const at = t => { const i = Math.min(27, Math.floor(t * 28)), q = points[i], r = points[i + 1]; return { p: mix(q, r, t * 28 - i), a: Math.atan2(r[1] - q[1], r[0] - q[0]) }; };
    made = sprite('shoots', sketch(() => {
      const blocks = keepOut, stream = R;
      keepOut = letters;
      R = rng(Math.random() * 1e9 | 0);
      cedar(at, long, pick(['#4d6b3c', '#718a66', '#8fa283', '#5f7f6e']), 1, .6);
      keepOut = blocks;
      R = stream;
    }, ...from));
    if (!made.inner.childElementCount) { made.el.remove(); return false; }
  } else {
    const bud = any(['berry', 'star', 'leaf', 'curl']);
    const trace = `M${points.map(xy).join('L')}`, half = `M${points.slice(0, 15).map(xy).join('L')}`;
    made = sprite('shoots', `<path class="stem" d="${trace}" fill="none" stroke="${INK}" stroke-width="${n(1.7 * s)}" stroke-linecap="round" pathLength="1"/><path class="stem" d="${half}" fill="none" stroke="${INK}" stroke-width="${n(3 * s)}" stroke-linecap="round" pathLength="1"/><g class="bud">${sketch(() => {
      const [x, y] = end;
      if (bud === 'berry') for (const [dx, dy] of [[0, 0], [7, 3], [2, 8]]) pebble(x + dx * s, y + dy * s, 4 * s, RED, 1.2 * s);
      else if (bud === 'star') { const tips = Array.from({ length: 10 }, (_, i) => add(end, i * Math.PI / 5, (i % 2 ? 3.4 : 9) * s)); inked(tips, GOLD, { w: 1.5 * s, amount: .5, steps: 3 }); }
      else if (bud === 'leaf') for (const turn of [-.8, .8]) inked([end, add(end, heading + turn - .35, 10 * s), add(end, heading + turn, 19 * s), add(end, heading + turn + .35, 10 * s)], any(HOLLY), { w: 1.5 * s, amount: .5, steps: 5 });
    }, ...end)}</g>`);
  }
  made.el.style.cssText = `left:${made.x}px;top:${made.y}px`;
  const stems = [...made.inner.querySelectorAll('.stem')], bud = made.inner.querySelector('.bud');
  shoots.push({ ...made, frond, from, end, stems, bud, age: 0, life: rand(22, 48), jolt: 0, seed: rand(0, TAU), wrote: '' });
  return true;
}

function sprouting(dt) {
  if (T > nextShoot) {
    nextShoot = T + rand(2.5, 5.5);
    const here = samples.filter(p => onScreen(p.y, -30) && settled(p, 3.5));
    if (here.length && shoots.length < 9) for (let tries = 0; tries < 12 && !shoot(any(here)); tries++);
  }
  shoots = shoots.filter(it => {
    it.age += dt;
    const left = it.life - it.age;
    if (left <= 0) { it.el.remove(); return false; }
    if (!onScreen(it.from[1], 150)) return true;
    const f = Math.min(1, it.age / 2.6, left / 1.8), eased = 1 - (1 - f) ** 2.4;
    it.jolt *= Math.exp(-dt * 2.5);
    const sway = (Math.sin(T * 1.4 + it.seed) * 2.6 + Math.sin(T * .53 + it.seed * 2) * 2 + windAt(it.from[0]) * .55 + Math.sin(T * 17) * it.jolt) * eased;
    const grown = it.frond ? Math.max(.001, eased) : 1;
    const pose = `translate(${xy(it.from)}) rotate(${sway.toFixed(1)}) scale(${grown.toFixed(3)}) translate(${xy([-it.from[0], -it.from[1]])})`;
    if (pose !== it.wrote) it.inner.setAttribute('transform', it.wrote = pose);
    if (!it.frond) {
      it.stems.forEach((stem, i) => { stem.style.strokeDasharray = `${Math.min(1, eased * (i ? 1.8 : 1)).toFixed(3)} 2`; stem.style.opacity = f > .02 ? 1 : 0; });
      const open = springy(Math.max(0, Math.min(it.age - 2.2, left - .7)) / .8);
      it.bud.setAttribute('transform', `translate(${xy(it.end)}) scale(${Math.max(.001, open).toFixed(3)}) translate(${xy([-it.end[0], -it.end[1]])})`);
    }
    return true;
  });
}

// ----- the reader's hand -----

let last = null, touchedGrowth = 0;
function brush(event) {
  if (STILL || !samples.length) return;
  const x = event.pageX, y = event.pageY;
  const vx = last && T - last.t < .3 ? x - last.x : 0, vy = last && T - last.t < .3 ? y - last.y : 0;
  last = { x, y, t: T };
  for (const piece of pieces) {
    if (piece.state !== 'here' || Math.hypot(x - piece.x, y - piece.y) > piece.reach * 1.15) continue;
    piece.turn += limit(vx * 5 + (x < piece.x ? 6 : -6), 90) * piece.calm;
    squish(piece, limit(Math.abs(vy) * .05 + .12, .5));
    if (T - piece.touched > 1.4) { piece.touched = T; (DEEDS[piece.name] || DEEDS.bauble)(piece); }
  }
  for (const m of peekers) {
    if (!m.spot) continue;
    const gap = Math.hypot(x - m.spot.x, y - m.spot.y + 26);
    // Seen: it ducks, and soon looks out from somewhere else.
    if (m.want && m.up > .7 && gap < 38) { burst(m.spot.x, m.spot.y - 30, 28); m.want = 0; m.until = T + rand(.7, 1.6); }
    else if (!m.want && m.up < .05 && gap < 80 && T > m.until - 2.5) { m.want = 1; m.until = T + 3; }
  }
  for (const m of runners) {
    if (m.x2 === undefined || T < m.startled || Math.hypot(x - m.x2, y - m.y2 + 16) > 52) continue;
    // Startled: it jumps, turns tail and hurries off.
    m.startled = T + 2.2;
    m.hop = .35;
    m.pause = 0;
    m.speed = m.base * 2.2;
    m.route = [...m.route].reverse();
    m.marks = m.marks.map(d => m.long - d).reverse();
    m.at = m.long - m.at;
    burst(m.x2, m.y2 - 26, 24);
  }
  for (const it of shoots) if (Math.hypot(x - it.end[0], y - it.end[1]) < 42) it.jolt = 9;
  // Touch the greenery and it answers with new growth.
  if (T > touchedGrowth) {
    const p = near(x, y);
    if (p && settled(p, 2.5) && Math.hypot(x - p.x, y - p.y) < p.t * .5 && (Math.abs(vx) + Math.abs(vy) > 2)) {
      sparkle(x + rand(-8, 8), y + rand(-8, 8));
      sparkle(x + rand(-14, 14), y + rand(-14, 14));
      if (shoots.length < 13) shoot(p, (x - p.x) * -Math.sin(p.a) + (y - p.y) * Math.cos(p.a) > 0 ? 1 : -1);
      touchedGrowth = T + .7;
    }
  }
}
addEventListener('pointermove', brush, { passive: true });
addEventListener('pointerdown', brush, { passive: true });
// Touch scrolling cancels pointer events, so fingers are followed separately.
addEventListener('touchmove', event => brush(event.touches[0]), { passive: true });

// ----- one clock for all of it -----

function step(dt, budget = 9) {
  T += dt;
  grow(dt, budget);
  blow();
  party();
  stir(dt);
  peekAbout(dt);
  scamper(dt);
  sprouting(dt);
  drift(dt);
}

let before = null;
function tick(now) {
  requestAnimationFrame(tick);
  if (!samples.length) return;
  let passed = Math.min(.25, (now - (before ?? now)) / 1000);
  before = now;
  for (; passed > .001; passed -= 1 / 30) step(Math.min(passed, 1 / 30), passed <= 1 / 30 + .001 ? 8 : 0);
}
window.advance = seconds => { for (let left = seconds; left > .001; left -= 1 / 30) step(Math.min(left, 1 / 30), Infinity); };

// Sets everything up after a fresh drawing.
function awaken(lines, found) {
  letters = found;
  for (const name of ['pieces', 'critters', 'shoots', 'motes']) layer(name).replaceChildren();
  motes = [];
  shoots = [];
  runners = [];
  peekers = [];
  ribbonLine = null;
  growth = null;
  survey(lines);
  layOut();
  if (STILL) {
    svg.style.visibility = 'visible';
    canvas.hidden = true;
    makePeekers();
    const m = peekers[0];
    movePeeker(m, hideout(false));
    return;
  }
  // After a resize, a garland that had finished growing simply stays.
  if (grownBefore) { svg.style.visibility = 'visible'; canvas.hidden = true; }
  else { svg.style.visibility = 'hidden'; prepare(); }
  makePeekers();
}
if (!STILL && !MANUAL) requestAnimationFrame(tick);

// Builds each moving thing as its own little drawing, placed exactly where it was drawn.
function layOut() {
  host.replaceChildren(...pieces.map(piece => {
    const el = document.createElementNS(SPACE, 'svg');
    el.innerHTML = `<g>${piece.markup}</g>`;
    piece.el = el;
    piece.inner = el.firstChild;
    return el;
  }));
  for (const piece of pieces) {
    const box = piece.inner.getBBox(), pad = 14;
    const x = box.x - pad, y = box.y - pad, w = box.width + pad * 2, h = box.height + pad * 2;
    for (const [name, value] of Object.entries({ width: w, height: h, viewBox: `${x} ${y} ${w} ${h}` })) piece.el.setAttribute(name, value);
    Object.assign(piece, { x: x + w / 2, y: y + h / 2, top: y + pad, reach: Math.max(w, h) * .38, home: near(...piece.pivot) });
    Object.assign(piece.el.style, { left: x + 'px', top: y + 'px', opacity: 0 });
    piece.el.classList.add('piece');
    // The gap to the nearest lettering decides how freely this piece may move.
    const room = Math.min(...letters.map(b => Math.hypot(Math.max(b.left - (box.x + box.width), 0, box.x - b.right), Math.max(b.top - (box.y + box.height), 0, box.y - b.bottom))));
    piece.calm = Math.max(.15, Math.min(1, room / 46));
    const seen = STILL || arrived.has(pieces.indexOf(piece));
    wake(piece, seen);
    if (seen) piece.el.style.opacity = 1;
  }
}

// A narrow screen leaves no room to meander beside a long list, so the list is broken between
// wishes into short passages, and the vine winds across at each break.
function split(narrow, T) {
  for (const list of main.querySelectorAll('section ul')) {
    const items = [...list.children];
    items.forEach(item => item.classList.remove('turn'));
    if (!narrow) continue;
    let tall = 0, count = 0;
    items.forEach((item, i) => {
      // At least two wishes either side of every break.
      if (count >= 2 && tall > T * 3.8 && items.length - i >= 2) {
        item.classList.add('turn');
        tall = count = 0;
      }
      tall += item.offsetHeight;
      count++;
    });
  }
}

function draw() {
  if (!main.querySelector('section')) return;   // no lists, nothing to grow around
  const start = performance.now();
  W = document.documentElement.clientWidth;
  s = Math.max(.64, Math.min(1.1, W / 1100));
  const T = 90 * s * THICK;   // thickness of the fullest parts
  // A wide screen sets the wishes in two columns; a narrow one winds the vine through them.
  const two = W >= 900;
  document.body.classList.toggle('two', two);
  document.body.style.setProperty('--list', Math.min(two ? 760 : 360, W - T * (two ? 3.6 : 1.95)) + 'px');
  T0 = T;
  const top = T * .95, sag = T * .82;
  main.style.paddingTop = top + sag + T * 1.12 + 'px';
  main.style.paddingBottom = T * 3 + 'px';
  main.style.setProperty('--gap', T * 3.6 + 'px');
  main.style.setProperty('--turn', T * 2.5 + 'px');
  split(!two, T);
  // The main growth stays out of one block per list; tendrils later slip between the lines.
  keepOut = [...main.querySelectorAll('section')].flatMap(section => {
    const passages = [[]];
    for (const element of section.querySelectorAll(WORDS)) {
      if (element.classList.contains('turn')) passages.push([]);
      passages[passages.length - 1].push(element);
    }
    return passages.map((words, i) => {
      const boxes = words.flatMap(lettering);
      return {
        left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)),
        top: Math.min(...boxes.map(b => b.top)) - 3, bottom: Math.max(...boxes.map(b => b.bottom)) + 3,
        within: i > 0,   // the crossing above it lies inside a list
      };
    });
  });
  H = Math.max(innerHeight, main.offsetHeight);
  R = rng(SEED * 977);
  marks = [];
  taken = [];
  balls = [];
  clips = 0;
  pieces = [];
  phases = [];
  things = [];
  runs = new Map();

  const ax = Math.max(T * .66, Math.min(...keepOut.map(b => b.left)) - T * 1.22), bx = W - ax;
  const first = keepOut[0], more = keepOut.length > 1, blocks = keepOut.length;
  // Irregular swells and pinches.
  const lumpy = (base, swells, neck) => {
    const p = rr(0, TAU), q = rr(0, TAU);
    return f => base * (neck + (1 - neck) * Math.abs(Math.cos(f * Math.PI * swells)) ** 1.5)
      * (1 + .22 * Math.sin(f * 19 + p) + .12 * Math.sin(f * 9 + q));
  };
  // Each tail ends in an outward flick; one is longer than the other.
  const tail = (x, side, length, from = top) => {
    const swell = lumpy(T, Math.max(1.5, length / (T * 2.6)), .55), at = (dx, f) => [x - side * T * dx, from + length * f];
    return strand([at(0, 0), at(.24, .32), at(0, .64), at(.28, .9), at(.85, .94)], f => swell(f) * (.96 - .42 * f));
  };
  const longer = Math.max(T * 2.6, Math.min(first.bottom - top + T * .2, T * 5.8));
  // With more lists, the left tail grows on into the winding vine instead.
  const tails = more ? [tail(bx, -1, longer * .7)] : [tail(ax, 1, longer), tail(bx, -1, longer * .7)];
  const dip = [W / 2, top + sag];
  const girth = lumpy(T, 1, .54);
  const half = (x, f0) => strand([[x, top], mix([x, top + sag * .8], dip, .42), dip], f => girth(f0 + f * .5 * (f0 ? -1 : 1)));
  const halves = [half(ax, 0), half(bx, 1)];
  // A sprig sweeps outward from each bow and curls up.
  const wing = (x, side) => strand([[x, top], [x - side * T * 1.15, top + T * .26], [x - side * T * 2.4, top - T * .18]], f => T * (.82 - .46 * f));
  const wings = [wing(ax, 1), wing(bx, -1)];

  // The winding vine: down one side of a list, round a bend, across above the next heading,
  // round another bend and down the other side. Each bow sits halfway round its bend.
  const bend = T * 1.35, turn = 1 - Math.SQRT1_2;
  // The point halfway round a bend at height y. inward points toward the words; rise is -1 on
  // the way into a crossing and 1 on the way out of one.
  const halfway = (x, y, inward, rise) => [x + inward * bend * turn, y + rise * bend * turn];
  // How far the vine may stray outward without leaving the page.
  const room = Math.min(1, ax / (T * 1.8));
  // A thickness that gathers into a couple of fat bunches at uneven places.
  const bunched = base => {
    const wave = lumpy(base, 2, .78);
    const bunches = [[rr(.14, .42), rr(.3, .62)], [rr(.56, .86), rr(.18, .5)]];
    return f => wave(f) + T * bunches.reduce((sum, [at, much]) => sum + much * Math.exp(-(((f - at) / .085) ** 2)), 0);
  };
  const drop = (x, side, joint, to, end) => {
    const from = joint[1], leave = from === top ? from : from + bend * .9;
    const arrive = to - bend * 1.1, span = arrive - leave;
    // It wanders out and drifts back, never the same way twice.
    const at = (f, near, far) => [x - side * T * rr(near, far) * room, leave + span * f];
    return strand([joint, ...(from === top ? [] : [[x - side * T * .06, from + bend * 1.1]]),
      at(.18, .35, .95), at(.42, -.08, .25), at(.66, .3, 1.05), at(.86, -.06, .2),
      [x - side * T * .05, arrive + bend * .12], end], bunched(T * .7));
  };
  const drops = [], crossings = [], finals = [];
  let side = 1, joint = [ax, top];
  for (const next of keepOut.slice(1)) {
    // The crossing tilts a little, arriving lower than it set off.
    // A crossing within a list is drawn smaller, to fit between two wishes.
    const k = next.within ? .66 : 1;
    const y = next.top - T * (next.within ? 1.4 : 1.9), [x0, x1] = side > 0 ? [ax, bx] : [bx, ax];
    const ya = y - T * .22 * k, yb = y + T * .22 * k;
    const a = halfway(x0, ya, side, -1), b = halfway(x1, yb, -side, 1);
    drops.push(drop(x0, side, joint, ya, a));
    // Two uneven drapes with a lift between them, instead of one tidy swag.
    const middle = [W / 2 + rr(-.45, .45) * T, y + rr(.04, .34) * T * k], thick = bunched(T * .74 * k);
    const arm = (node, x, level, inward, f0) => strand(
      [node, [x + inward * bend, level + rr(-.08, .22) * T * k],
        [mix([x + inward * bend, 0], [middle[0], 0], rr(.4, .66))[0], y + rr(.5, .86) * T * k], middle],
      f => thick(f0 + f * .5 * (f0 ? -1 : 1)));
    crossings.push({ nodes: [a, b], middle, k, halves: side > 0
      ? [arm(a, x0, ya, side, 0), arm(b, x1, yb, -side, 1)]
      : [arm(b, x1, yb, -side, 0), arm(a, x0, ya, side, 1)] });
    side = -side;
    joint = b;
  }
  if (more) {
    // The last stretch runs on past the final list and flicks outward.
    const x = side > 0 ? ax : bx, from = joint[1] - bend * turn;
    const length = keepOut[keepOut.length - 1].bottom - from + T * .7;
    const swell = bunched(T * .8), at = (dx, f) => [x - side * T * dx * room, from + length * f];
    finals.push(strand([joint, [x - side * T * .06, from + bend * 1.1], at(rr(.3, .8), .42), at(rr(-.1, .15), .64),
      at(rr(.3, .7), .86), at(1.05, .95)], f => swell(f) * (1 - .4 * f)));
  }
  const lines = [...wings, ...tails, ...halves, ...crossings.flatMap(c => c.halves), ...drops, ...finals];
  const ends = [...wings, ...tails, ...finals];

  // Their own random streams, and a box for every line of lettering, so the words stay clear.
  const letters = [...main.querySelectorAll(WORDS)].flatMap(lettering);
  const borrow = (seed, work) => {
    const blocks = keepOut, stream = R;
    keepOut = letters;
    R = rng(seed);
    const result = work();
    keepOut = blocks;
    R = stream;
    return result;
  };
  const hanging = [...wings, ...halves, ...crossings.flatMap(c => c.halves), ...finals, ...tails];
  const moments = params.get('moments') === '0' ? [] : borrow(SEED * 5303, () => planMoments(lines, hanging,
    [[ax, top], [bx, top], ...crossings.flatMap(c => c.nodes)],
    [dip, ...crossings.map(c => c.middle)], T));
  const reserved = moments.map(m => [m.x, m.y, m.half * 1.05]);
  let frilled = 0;

  for (const line of lines) line.least = T * .6;
  phase('mass');
  for (const line of lines) mass(line, 6 * s, 12 * s, .34, 'rgba(80,56,28,.09)', 0);
  for (const line of lines) mass(line, 0, 0, .19, MASS, .5);
  phase('back');
  greenery(lines, 0, .22, 1.02);
  greenery(lines, 1, .29, .9);
  phase('vine');
  for (const line of lines) vine(line, T);
  phase('curls');

  // Tendrils curl off the vine, and each loose end gets a big one.
  for (const line of lines)
    for (let d = line.length * .15; d < line.length * .92; d += T * rr(1.5, 2.4)) {
      const p = line.at(d), side = R() < .5 ? 1 : -1, out = p.a + side * Math.PI / 2;
      const end = curl([p.x, p.y], p.a + side * rr(.6, 1.2), T * rr(.95, 1.4), side, 2.4 * s);
      if (!end) continue;
      const trinket = R();
      if (trinket < .35) star(...end, rr(4.5, 8) * s, pick([4, 5, 7]));
      else if (trinket < .6) for (let i = 1; i < 4; i++) {
        const [x, y] = add(end, out, i * 6.5 * s);
        if (clear(x, y, 5)) circle(x, y, (3.4 - i * .65) * s, i % 2 ? RED : INK);
      }
    }
  for (const line of ends) {
    const p = line.at(line.length), turn = p.x < W / 2 ? 1 : -1;
    curl([p.x, p.y], p.a, T * 1.2, turn, 2.6 * s);
    curl([p.x, p.y], p.a - turn * .7, T * .7, -turn, 1.8 * s);
  }

  phase('frills');
  if (params.get('frills') !== '0')
    frilled = borrow(SEED * 6151, () => frills(lines, reserved, 2 + blocks * 4, T));

  phase('front');
  greenery(lines, 2, .42, .8);
  // Cedar draws from its own random stream, so nothing else in the garland moves.
  const shared = R;
  R = rng(SEED * 3571);
  trailCedar(lines, T, ends);
  R = shared;

  phase('centre');
  // The centrepiece claims its room first: holly behind one big spiral bauble.
  const [mx, my] = dip;
  holly(mx, my - T * .16, T * .52);
  taken = [];
  bauble(mx, my + T * .1, T * .33, 0);
  for (const x of [ax, bx]) claim(x, top, T * .34);   // keep the bows uncovered
  // Each crossing gets a smaller centrepiece of its own.
  crossings.forEach(({ nodes, middle: [x, low], k }, i) => {
    const others = taken;
    taken = [];
    holly(x, low - T * .14 * k, T * .42 * k);
    taken = [];
    bauble(x, low + T * .07 * k, T * .25 * k, i % 2 ? 0 : 4);
    taken = [...others, ...taken, ...nodes.map(([bx0, by0]) => [bx0, by0, T * .32])];
  });

  phase('trim');
  taken.push(...reserved);   // ornaments leave room for the moments
  const full = p => p.t > T * .62;
  // Visits points along the vine, with the spot just upstream where a stalk can join it.
  const scatter = (gap, visit) => {
    for (const line of lines)
      for (let d = line.length * .94; d > T * .35; d -= T * gap * rr(.7, 1.3)) visit(line.at(d), line.at(d - T * .24));
  };
  const near = (p, spread) => add([p.x, p.y], p.a + Math.PI / 2, rr(-spread, spread) * p.t);

  scatter(1.25, (p, root) => { if (full(p)) holly(...near(p, .26), p.t * rr(.34, .42), root); });
  scatter(1.35, (p, root) => { if (full(p)) cone(...near(p, .3), p.t * rr(.42, .56), rr(-.7, .7), root); });
  let style = R() * 7 | 0;
  scatter(.95, (p, root) => {
    const [x, y] = near(p, .3), r = p.t * rr(.16, .25);
    if (p.t <= T * .55 || !bauble(x, y, r, style, null, root)) return;
    style++;
  });
  scatter(1.15, (p, root) => { if (p.t > T * .5) berries(...near(p, .4), p.t * .048, root); });

  // Bead strings loop across the front.
  const along = (i, f) => halves[i].at(halves[i].length * f);
  beads(along(0, .1), along(0, .82), T * .38, 3.9 * s);
  beads(along(1, .82), along(1, .1), T * .34, 3.9 * s);

  crossings.forEach(({ halves: [left, right], k }) => {
    beads(left.at(left.length * .12), left.at(left.length * .85), T * .26 * k, 3.7 * s);
    beads(right.at(right.length * .85), right.at(right.length * .12), T * .24 * k, 3.7 * s);
  });

  // Ornaments dangling on their own strings.
  for (const [line, f, drop, r] of [[halves[0], .3, .82, .17], [halves[0], .72, .62, .13], [halves[1], .46, .9, .18]]) {
    const p = line.at(line.length * f);
    const x = p.x + rr(-5, 5), tie = [p.x, p.y + p.t * .2];
    movable('swing', tie, () => bauble(x, p.y + T * drop, T * r, style++, tie));
  }
  for (const line of ends) {
    const p = line.at(line.length * .88);
    const tie = [p.x, p.y + p.t * .15];
    movable('swing', tie, () => bauble(p.x, p.y + T * .66, T * .15, style++, tie));
  }
  crossings.forEach(({ halves, k }, i) => {
    const line = halves[i % 2], p = line.at(line.length * .5);
    const tie = [p.x, p.y + p.t * .2];
    movable('swing', tie, () => bauble(p.x, p.y + T * .72 * k, T * .15 * k, style++, tie));
  });

  phase('bows');
  bow(ax, top - T * .04, T / 108, 0);
  bow(bx, top - T * .04, T / 118, .12);
  crossings.forEach(({ nodes, k }) => {
    const [left, right] = [...nodes].sort((p, q) => p[0] - q[0]);
    // Each bow leans with its bend.
    bow(left[0], left[1] - T * .02, T * k / 140, left === nodes[0] ? .22 : -.18);
    bow(right[0], right[1] - T * .02, T * k / 140, right === nodes[0] ? -.12 : .28);
  });

  phase('reach');
  let grown = 0;
  if (params.get('tendrils') !== '0') {
    // Their own random stream, and a box for every line of lettering.
    const blocks = keepOut, stream = R;
    keepOut = [...main.querySelectorAll(WORDS)].flatMap(lettering);
    R = rng(SEED * 7919);
    grown = tendrils([...(more ? [] : tails.slice(0, 1)), tails[tails.length - 1], ...drops, ...finals], T);
    keepOut = blocks;
    R = stream;
  }

  borrow(SEED * 8429, () => drawMoments(moments, T));

  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.innerHTML = marks.join('');
  stage.style.height = H + 'px';
  awaken(lines, letters);
  window.stats = { tendrils: grown, frills: frilled, moments: moments.map(m => m.name).join(' '), ms: Math.round(performance.now() - start), width: W, height: H, shapes: svg.querySelectorAll('path').length };
}

let resizing, width;
addEventListener('resize', () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => { if (innerWidth !== width) { width = innerWidth; draw(); } }, 200);
});
document.fonts.load('27px Hand').finally(() => { width = innerWidth; draw(); });
