// Standalone CPU experiment. Run with Node.js 22+ using node bench/siege.mjs.
// No renderer, real network, commander abilities, or complete match rules.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const width = 128, height = 80, cells = width * height;
const cx = width / 2, cy = height / 2;
const hz = 30, steps = hz * 30, breach = hz * 15;
const cell = (x, y) => Math.floor(x) + Math.floor(y) * width;
const neighbors = [-1, 1, -width, width];

// One reverse breadth-first search per destination, shared by the whole army.
function routes(walls, goal) {
  const next = new Int32Array(cells).fill(-1);
  const queue = new Int32Array(cells);
  queue[0] = next[goal] = goal;
  let end = 1;
  for (let i = 0; i < end; i++) {
    const here = queue[i];
    for (const delta of neighbors) {
      const from = here + delta;
      if (!walls[from] && next[from] === -1) {
        next[from] = here;
        queue[end++] = from;
      }
    }
  }
  return next;
}

function battle(perSide, seed) {
  const n = perSide * 2;
  const blocked = new Uint8Array(cells);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const edge = !x || !y || x === width - 1 || y === height - 1;
      const wall = x === cx && Math.abs(y - cy) > 2;
      const tower = Math.abs(Math.abs(x - cx) - 10) < 3 && Math.abs(Math.abs(y - cy) - 7) < 3;
      blocked[cell(x, y)] = edge || wall || tower;
    }
  }
  const head = new Int32Array(cells), link = new Int32Array(n);
  const x = new Float32Array(n), y = x.slice(), vx = x.slice(), vy = x.slice();
  const hp = new Uint8Array(n), cooldown = hp.slice(), team = hp.slice(), spear = hp.slice();
  const packet = new Int16Array(n * 6);
  const timings = [];
  let fields, hits = 0, deaths = 0, bytes = 0, checksum = 0, peak = 0;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  function spawn(i, first) {
    const rank = i % perSide;
    team[i] = Number(i >= perSide);
    spear[i] = rank % 2;
    x[i] = cx + 0.5 + (team[i] ? 1 : -1) * (first ? 2 + Math.floor(rank / 32) * 0.65 : 25 + random());
    y[i] = cy + 0.5 + (rank % 32 - 15.5) * 0.65 + random() * 0.1;
    if (blocked[cell(x[i], y[i])]) y[i] = cy + random();
    hp[i] = 100;
    cooldown[i] = Math.floor(random() * 15);
  }
  for (let i = 0; i < n; i++) spawn(i, true);
  for (let tick = 0; tick < steps; tick++) {
    const start = performance.now();
    if (tick === 0 || tick === breach) {
      // Script the objective change so each workload has the same schedule.
      if (tick === breach) {
        for (let y = cy - 8; y <= cy + 8; y++) blocked[cell(cx, y)] = 0;
      }
      fields = [1, -1].map(dir => routes(blocked, cell(cx + dir * (tick ? 22 : 0), cy)));
    }
    head.fill(-1);
    let atGate = 0;
    for (let i = 0; i < n; i++) {
      const here = cell(x[i], y[i]);
      link[i] = head[here];
      head[here] = i;
      if (Math.abs(x[i] - cx - 0.5) < 5 && Math.abs(y[i] - cy - 0.5) < 5) atGate++;
    }
    peak = Math.max(peak, atGate);
    for (let i = 0; i < n; i++) {
      const here = cell(x[i], y[i]);
      const next = fields[team[i]][here];
      if (next < 0) throw new Error('Unreachable objective');
      let dx = next % width + 0.5 - x[i], dy = Math.floor(next / width) + 0.5 - y[i];
      let px = 0, py = 0, target = -1, closest = (spear[i] ? 0.98 : 0.64) ** 2;
      for (let r = -width; r <= width; r += width) {
        for (let k = here + r - 1; k <= here + r + 1; k++) {
          for (let j = head[k]; j !== -1; j = link[j]) {
            if (j === i) continue;
            const a = x[i] - x[j], b = y[i] - y[j], d = a * a + b * b;
            if (team[i] !== team[j] && d < closest) {
              target = j;
              closest = d;
            }
            if (d < 0.36 && d > 0) {
              const push = 9 * (0.6 / Math.sqrt(d) - 1);
              px += a * push;
              py += b * push;
            }
          }
        }
      }
      if (cooldown[i]) cooldown[i]--;
      if (target >= 0) {
        dx = dy = 0;
        if (!cooldown[i]) {
          hp[target] = Math.max(0, hp[target] - (spear[i] ? 25 : 20));
          cooldown[i] = spear[i] ? 24 : 16;
          hits++;
        }
      }
      const speed = 2.8 / Math.max(0.5, Math.hypot(dx, dy));
      vx[i] = dx * speed + px;
      vy[i] = dy * speed + py;
    }
    for (let i = 0; i < n; i++) {
      if (!hp[i]) {
        deaths++;
        spawn(i, false);
        vx[i] = vy[i] = 0;
      } else {
        const nx = x[i] + Math.min(4, Math.max(-4, vx[i])) / hz;
        const ny = y[i] + Math.min(4, Math.max(-4, vy[i])) / hz;
        if (!blocked[cell(nx, y[i])]) x[i] = nx;
        if (!blocked[cell(x[i], ny)]) y[i] = ny;
      }
      if (tick % 2 === 0) {
        const j = 6 * i;
        packet[j] = x[i] * 128;
        packet[j + 1] = y[i] * 128;
        packet[j + 2] = vx[i] * 64;
        packet[j + 3] = vy[i] * 64;
        packet[j + 4] = hp[i];
        packet[j + 5] = cooldown[i];
      }
    }
    if (tick % 2 === 0) {
      bytes += packet.byteLength;
      checksum += packet[(tick * 17) % packet.length];
    }
    timings.push(performance.now() - start);
  }
  assert(hits > 0 && deaths > 0 && peak > 0 && checksum > 0);
  assert.equal(bytes, n * 12 * steps / 2);
  return { timings, peak, hits, deaths, kBps: bytes * hz / steps / 1000 };
}

const round = n => Number(n.toFixed(3));
const results = [];
for (const perSide of [250, 1000]) {
  battle(perSide, 0); // Warm up outside the measurements.
  const runs = [1, 2, 3].map(seed => battle(perSide, seed));
  const ms = runs.flatMap(r => r.timings).sort((a, b) => a - b);
  results.push({
    perSide, updates: ms.length, p95_ms: round(ms[Math.ceil(ms.length * 0.95) - 1]),
    worst_ms: round(ms.at(-1)), maxBreach_ms: round(Math.max(...runs.map(r => r.timings[breach]))),
    peakAtGate: Math.max(...runs.map(r => r.peak)),
    hits: runs.reduce((n, r) => n + r.hits, 0),
    deaths: runs.reduce((n, r) => n + r.deaths, 0),
    fullState_kBps_perPlayer: runs[0].kBps,
  });
}
console.table(results);
