// BENCH_VIEWS=1, 2 and 3 rotate the order of the same three real views.
// Both armies hold. Run separately from the advance/melee input benchmark.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

function observeShare() {
  const share = document.querySelector('.chart-share strong')
  window.addEventListener(
    'keydown',
    (event) => {
      const probe = window.bench.phase
      if (probe?.name !== 'chart' || !['ArrowUp', 'ArrowDown'].includes(event.code)) return
      const sample = {
        key: event.code,
        start: event.timeStamp,
        dispatch: performance.now(),
        old: share.textContent,
      }
      probe.keys.push(sample)
      const observer = new MutationObserver(() => {
        const next = share.textContent
        if (sample.old === next) return
        sample.dom = performance.now()
        sample.state = next
        observer.disconnect()
        requestAnimationFrame(() => {
          sample.nextFrame = performance.now()
        })
      })
      observer.observe(share, { childList: true, characterData: true, subtree: true })
      setTimeout(() => observer.disconnect(), 500)
    },
    true,
  )
}

export async function measureViews({ views, both, counters, shot, record, summarize }) {
  const results = {}
  const names = ['wide', 'chart', 'near']
  const press = (key) => both((p) => p.keyboard.press(key))
  await both((p) => p.waitForFunction(() => /^19:/.test(document.querySelector('.timer')?.textContent)))
  await press('2')
  await both((p) => p.locator('[data-order=hold][aria-pressed=true]').waitFor())
  await both((p) => p.evaluate(observeShare))
  for (let i = 0; i < 3; i++) {
    const name = names[(i + views - 1) % 3]
    if (name === 'chart') {
      await press('m')
      await both((p) => p.locator('#overview').waitFor())
    } else {
      for (let j = 0; j < 11; j++) await press(name === 'wide' ? 'Minus' : 'Equal')
    }
    await delay(510)
    await record(name + '-start')
    const before = await counters()
    await both((p) =>
      p.evaluate((name) => {
        window.renderStats.read()
        window.bench.begin(name)
      }, name),
    )
    const start = performance.now()
    if (name === 'chart') {
      for (let n = 0; n < 12; n++) {
        await delay(Math.max(0, start + 300 + n * 590 - performance.now()))
        await press(n % 2 ? 'ArrowDown' : 'ArrowUp')
      }
    }
    await delay(Math.max(0, start + 7350 - performance.now()))
    const raw = await both((p) =>
      p.evaluate(() => {
        window.bench.end()
        return {
          phase: window.bench.samples.at(-1),
          render: window.renderStats.read(),
          chart: !document.querySelector('#overview').hidden,
          held: document.querySelector('[data-order=hold]').getAttribute('aria-pressed'),
        }
      }),
    )
    const after = await counters()
    await record(name + '-end')
    await shot(name)
    results[name] = raw.map(({ phase, render, chart, held }, seat) => {
      assert.equal(held, 'true')
      assert.equal(chart, name === 'chart')
      assert(render.world?.n && render.hud?.n)
      if (chart) {
        assert(render.overview?.n)
        assert.equal(phase.keys.length, 12)
      } else {
        assert(name === 'wide' ? render.scale < 0.63 : render.scale > 1.9)
      }
      const metrics = summarize([{ ...phase, before: before[seat], after: after[seat] }])
      console.log(name, seat, render.scale, metrics.frameMs, metrics.missed, render.overview)
      return { metrics, render, phase }
    })
    if (name === 'chart') {
      await press('Escape')
      await both((p) => p.locator('#overview').waitFor({ state: 'hidden' }))
    }
  }
  return results
}
