// Example: node bench/browser-summary.mjs baseline baseline-repeat
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const here = fileURLToPath(new URL('../.local/v1/', import.meta.url))
const runs = process.argv.slice(2)
assert.ok(runs.length && runs.every((run) => /^[a-z0-9-]+$/.test(run)))
for (const size of [100, 250]) {
  const samples = await Promise.all(
    runs.map(async (run) =>
      JSON.parse(await readFile(resolve(here, 'web-' + run, size + '-samples.json'), 'utf8')),
    ),
  )
  for (const [index, client] of ['host', 'guest'].entries()) {
    const phases = samples.flatMap((run) => run[index])
    const costs = phases.filter((row) => row.before && row.after)
    const frames = phases.flatMap((row) => row.frames.slice(1).map((time, i) => time - row.frames[i]))
    const keys = phases.flatMap((row) => row.keys).filter((k) => k.nextFrame !== undefined)
    const percentile = (items, pct) =>
      items.toSorted((a, b) => a - b)[Math.ceil(pct * items.length) - 1].toFixed(1)
    const pair = (items) => percentile(items, 0.5) + ' / ' + percentile(items, 0.95)
    const perFrame = (name) =>
      (
        (1000 * costs.reduce((sum, row) => sum + row.after[name] - row.before[name], 0)) /
        costs.reduce((sum, row) => sum + row.frames.length - 1, 0)
      ).toFixed(2)
    console.log({
      size,
      client,
      frames: frames.length,
      fps: ((1000 * frames.length) / frames.reduce((a, b) => a + b)).toFixed(2),
      frameMs: pair(frames),
      maxFrameMs: percentile(frames, 1),
      taskMs: perFrame('TaskDuration'),
      scriptMs: perFrame('ScriptDuration'),
      pins: keys.length,
      sent: phases.reduce((n, row) => n + row.keys.length, 0),
      domMs: pair(keys.map((k) => k.dom - k.start)),
      nextFrameMs: pair(keys.map((k) => k.nextFrame - k.start)),
    })
  }
}
