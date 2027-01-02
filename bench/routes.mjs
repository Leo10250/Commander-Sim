// Inspect the proposed roads in docs/alder-basin.svg. No game or dependencies required.
// Road weights are design targets in infantry seconds. Capturing a site is optional on transit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../docs/alder-basin.svg', import.meta.url), 'utf8');
// The diagram uses one straight or quadratic segment per road. Also measure lengths
// so a second test can assume a uniform walking speed instead of target times.
const ends = new Map();
function endpoint(node, x, y) {
  if (ends.has(node)) assert.deepEqual(ends.get(node), [x, y]);
  ends.set(node, [x, y]);
}
const roads = [...svg.matchAll(/data-road="(\w+) (\w+) (\d+)" d="([^"]+)"/g)]
  .map(([, from, to, cost, shape]) => {
    assert.match(shape, /^M\d+ \d+(L\d+ \d+|Q\d+ \d+ \d+ \d+)$/);
    const coords = shape.match(/\d+/g).map(Number);
    const [x, y] = coords;
    const [u, v] = coords.slice(-2);
    endpoint(from, x, y);
    endpoint(to, u, v);
    const [cx, cy] = coords.length === 6 ? coords.slice(2, 4) : [(x + u) / 2, (y + v) / 2];
    let px = x, py = y, length = 0;
    for (let step = 1; step <= 64; step++) {
      const t = step / 64, s = 1 - t;
      const qx = s*s*x + 2*s*t*cx + t*t*u, qy = s*s*y + 2*s*t*cy + t*t*v;
      length += Math.hypot(qx - px, qy - py);
      px = qx;
      py = qy;
    }
    return { from, to, cost: Number(cost), length };
  });
const sites = ['Ashwick', 'Bramble', 'Keep', 'Ferry'];
const nodes = [...new Set(roads.flatMap(({ from, to }) => [from, to]))];
assert.equal(nodes.length, 14);
assert.equal(roads.length, 26);
assert.equal(new Set(roads.map(({ from, to }) => [from, to].sort().join('-'))).size, roads.length);
assert(roads.every(r => r.cost > 0));
assert([...sites, 'West', 'East'].every(n => nodes.includes(n)));

function distance(start, goal, excluded = [], edges = roads) {
  const pending = new Set(nodes.filter(n => !excluded.includes(n)));
  const d = new Map(nodes.map(n => [n, n === start ? 0 : Infinity]));
  while (pending.size) {
    const n = [...pending].reduce((a, b) => d.get(a) < d.get(b) ? a : b);
    if (n === goal || d.get(n) === Infinity) return d.get(n);
    pending.delete(n);
    for (const { from, to, cost } of edges) {
      const next = n === from ? to : n === to ? from : null;
      if (pending.has(next)) d.set(next, Math.min(d.get(next), d.get(n) + cost));
    }
  }
  return Infinity;
}

const metric = (a, b, edges = roads) =>
  distance(a, b, ['West', 'East'].filter(c => c !== a && c !== b), edges);
const lengths = roads.map(r => ({ ...r, cost: r.length }));
const pace = metric('West', 'East', lengths) / metric('West', 'East');
const uniform = lengths.map(r => ({ ...r, cost: r.length / pace }));
const rounded = n => Math.round(n * 10) / 10;
const openings = {};
for (const start of ['West', 'East']) {
  openings[start] = {};
  openings[start + ' uniform'] = {};
  for (const s of sites) {
    const otherSites = sites.filter(o => o !== s);
    const otherCamp = start === 'West' ? 'East' : 'West';
    const direct = distance(start, s, [...otherSites, otherCamp]);
    assert(Number.isFinite(direct), 'Site requires passing another objective');
    openings[start][s] = direct;
    openings[start + ' uniform'][s] = rounded(distance(start, s, [...otherSites, otherCamp], uniform));
  }
}
console.log('Fastest approach without passing another objective (seconds)');
console.table(openings);
assert.deepEqual(Object.values(openings.West), [
  openings.East.Bramble, openings.East.Ashwick, openings.East.Keep, openings.East.Ferry,
]);

const pairs = sites.flatMap((a, i) => sites.slice(i + 1).map(b => [a, b]));
// One party captures two neutral sites. Both capture orders are allowed.
function sweep(a, b, edges) {
  const d = (u, v) => metric(u, v, edges);
  const orders = [[a, b], [b, a]];
  const firstDamage = orders.map(([u, v]) => d('West', u) + 6 + d(u, v) + 6 + d(v, 'East'));
  return Math.min(...firstDamage);
}
// Two groups leave at t=0, one for each site. The first to the enemy camp
// may have to wait for the other capture. Neither party gets the ferry bonus.
function split(a, b, edges) {
  const d = (u, v) => metric(u, v, edges);
  const readyA = d('West', a) + 6, readyB = d('West', b) + 6;
  const arrival = Math.min(readyA + d(a, 'East'), readyB + d(b, 'East'));
  return Math.max(readyA, readyB, arrival);
}
console.log('Earliest possible HQ assault after two captures, in seconds with no fighting');
console.table(pairs.map(([a, b]) => ({
  pair: a + ' + ' + b, one: sweep(a, b, roads), split: split(a, b, roads),
  uniformOne: rounded(sweep(a, b, uniform)), uniformSplit: rounded(split(a, b, uniform)),
})));

const bypass = distance('West', 'East', sites);
const worstClosure = Math.max(...roads.map(r => distance('West', 'East', sites, roads.filter(e => e !== r))));
assert(Number.isFinite(worstClosure));
console.log({ nodes: nodes.length, roads: roads.length, bypass, worstClosure });
for (const blocked of nodes) {
  if (['West', 'East'].includes(blocked)) continue;
  for (const home of ['West', 'East']) {
    for (const site of sites.filter(s => s !== blocked)) {
      const other = home === 'West' ? 'East' : 'West';
      assert(Number.isFinite(distance(home, site, [blocked, other])), 'Single point of failure: ' + blocked);
    }
  }
}
console.log('All remaining sites reachable from both camps after closing any one non-camp node.');

// A ferry carries one detached group between the piers. This is a scenario, not a default road.
const sailing = [...roads, { from: 'SW', to: 'SE', cost: 8 }];
console.log('Southern pier transit', {
  walk: metric('SW', 'SE'), boat: metric('SW', 'SE', sailing),
  normalCampToCamp: metric('West', 'East'), viaReadyFerry: metric('West', 'East', sailing),
});
