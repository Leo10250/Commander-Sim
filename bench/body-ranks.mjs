// A late version of the two-commander drill in tests/bash-style.spec.ts.
// Selection and timing use the actual browser controls, with no input
// helper in the worker. The Auto player never opens the skill panel.
import assert from 'node:assert/strict'

export async function rankExchange({ h, g, both, shot, at, combo }) {
  const wait = { timeout: 2400 }
  // Keep keyboard aim throughout the exchange, including after I closes.
  await h.keyboard.press('i')
  for (let i = 0; i < 3; i++) await h.keyboard.press('ArrowRight')
  await h.keyboard.press('ArrowUp')
  await h.locator('[data-bash=thrust][aria-pressed=true]').waitFor(wait)
  await shot('thrust-review')
  await h.keyboard.press('Enter')
  await both((p) => p.waitForFunction(() => window.p1f.basin.teams[0].bashStyle === 'thrust', null, wait))
  await h.keyboard.press('Escape')
  assert(await h.locator('#skill-info').isHidden())
  await Promise.all([g.keyboard.down('k'), h.keyboard.press('j')])
  try {
    await g.waitForFunction(() => window.p1f.basin.teams[1].riposte > window.p1f.tick, null, wait)
    if (combo) {
      await g.keyboard.press('r')
      await g.waitForFunction(() => window.p1f.basin.teams[1].rallyStrike > window.p1f.tick, null, wait)
    }
    await shot('primed')
    await g.keyboard.down('a')
  } finally {
    await g.keyboard.up('k')
  }
  try {
    const hit = await h.waitForFunction((kind) => window.p1f.releases.find(
      (e) => e.side === 1 && e.technique === kind,
    ), combo ? 3 : 1, wait)
    const e = await hit.jsonValue()
    console.log('Parry result', JSON.stringify(e))
    assert.equal(e.variant, 'slash')
    assert(e.riposte)
    assert.equal(!!e.secondary, combo)
    if (combo) assert.notDeepEqual(e.secondary, e.riposte)
    assert.equal(e.amount, combo ? 128 : 102)
    await shot('riposte')
  } finally {
    await g.keyboard.up('a')
  }
  if (!combo) {
    const t = await g.evaluate(() => window.p1f.basin.teams[1])
    assert.equal(t.mastery, 1)
    assert.deepEqual(t.promotions[0].slice(1), [3, 'parry'])
    assert(t.horn < 100)
    await g.locator('.fighter .promotion').waitFor(wait)
    await shot('parry')
  }
  assert(await g.locator('#skill-info').isHidden())
  await h.keyboard.press('q')
  await h.locator('[data-skill=bash][data-state=cooling]').waitFor(wait)
  await shot('thrust')
  await at(h, 160)
}
