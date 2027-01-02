// A timing-only worker build of the same opening used by pressure.ts.
// No extra post-start inputs, simulation speed changes or combat hooks.
import assert from 'node:assert/strict'
import { stats } from './link-probe.mjs'

export const siegePlugin = {
  name: 'start-late-assault',
  enforce: 'pre',
  transform(src, id) {
    if (!id.replaceAll('\\', '/').endsWith('/game/runner.ts')) return
    const start = /battle = new Battle\(msg\.size, msg\.round, msg\.scenario\)/
    assert(start.test(src))
    return (
      "import { prepareSiege, startSiege } from '../../bench/pressure-setup';\n" +
      src.replace(
        start,
        (s) =>
          s +
          `
        prepareSiege(battle, false)
        startSiege(battle.basin!)
        for (const s of [0, 1] as const) {
          const b = battle.basin!
          b.teams[s].ground = b.onGround(s)
          b.expeditions.preview(s)
          b.disruption.settle(s)
        }
      `,
      )
    )
  },
}

export async function siege({ both, h, g, shot, phase, report, state, shaped, check, read }) {
  const open = await both((p) => p.evaluate(() => window.linkProbe.opening))
  for (const row of open) {
    assert.equal(row.tick, 37500)
    assert.deepEqual(row.count, [300, 300])
    assert.equal(row.squads, 6)
    assert.equal(row.buildings, 123)
    assert.equal(row.creatures, 204)
    assert.equal(row.event, 'blood')
  }
  // The host takes the widest view. The guest zooms into the melee.
  // The game runs throughout. Exercise the normal Pin / unpin commands.
  await both(async (p, i) => {
    for (let step = 0; step < 12; step++) await p.keyboard.press(i ? 'Equal' : 'Minus')
  })
  await shot('meeting')
  await both((p) => p.evaluate(() => window.renderStats.read()))
  await phase(shaped ? 'target' : 'siege-direct', shaped ? 100 : 0, shaped ? 8 : 0)
  const render = await both((p) => p.evaluate(() => window.renderStats.read()))
  const { start, end } = report.phases[0]
  const frames = await both(async (p) => {
    const { rendered } = await read(p)
    const stamps = rendered.map(([at]) => at).filter((t) => t >= start && t < end)
    const intervals = stamps.slice(1).map((t, i) => t - stamps[i])
    const raf = stats(intervals)
    const slow = intervals.filter((dt) => dt > 50).length
    assert(raf?.n > 200)
    check(raf.p95 <= 20 && slow < intervals.length * 0.01, 'siege frame interval budget')
    return { raf, slow }
  })
  assert.equal(render.length, 2)
  assert(render[0].scale < render[1].scale)
  for (const data of render) {
    assert(data.world && data.hud && data.decode)
    check(data.decode.values[1] <= 1.5, 'siege decode p95')
  }
  await h.waitForFunction(() => window.linkProbe.last.tick >= 38120)
  const endFrame = await both(state)
  const phaseData = report.worker.find((row) => row.advance?.n >= 500)
  assert(phaseData, 'no 10-second worker sample')
  check(phaseData.encode.values[1] <= 2, 'siege encode p95')
  await h.keyboard.press('m')
  await h
    .locator('#overview')
    .waitFor({ timeout: 1500 })
    .catch(() => {})
  await shot('review')
  const chart = await h.locator('#overview').isVisible()
  if (chart) await h.keyboard.press('m')
  await g.keyboard.press('k')
  report.siege = { shaped, open, endFrame, render, frames, chart }
}
