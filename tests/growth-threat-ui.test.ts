import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { SIDES } from '../src/game/model'
import { packSeats, unpack } from '../src/game/wire'
import { language, zh } from '../src/i18n'
import { eventNotice } from '../src/view/progress'

test('both seats and a fresh rejoin show the frozen Blood Moon warning, then live counts in EN and ZH', t => {
  const previous = zh
  Object.defineProperty(globalThis, 'document', { value: { documentElement: {} }, configurable: true })
  t.after(() => {
    language(previous)
    Reflect.deleteProperty(globalThis, 'document')
  })
  for (const [at, count, rank] of [[239, 48, 1], [479, 100, 2], [480, 200, 3]]) {
    const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 127, growth: true })
    const b = game.basin!
    game.tick = at * 60
    b.wild.schedule('blood', 2)
    for (let i = 0; i < 120; i++) {
      if (i === 2 || i === 60) {
        const frames = packSeats(game).map(unpack)
        assert.deepEqual(frames[0].basin!.event, frames[1].basin!.event)
        for (const s of SIDES) {
          language(s === 1)
          const text = eventNotice(frames[s], s)!
          assert.equal(text.title, s ? '血月 · 尸群 ' + count : 'Blood Moon (Horde ' + count + ')')
          assert.equal(text.when, s ? '预警 · 河道与两翼 · ' + (i === 2 ? 2 : 1) + '秒' :
            'Incoming in ' + (i === 2 ? 2 : 1) + 's (River & flanks)')
          assert.equal(text.hint, s ? '威胁 ' + rank + '/3 · 击杀召尸者，阻止增援' :
            'Threat ' + rank + '/3 · Hunt callers to stop reinforcements')
        }
      }
      game.advance()
      game.fx.length = 0
    }
    const zombie = b.creatures.find(m => m.kind === 'zombie')!
    b.wild.damage(zombie, 9999, 0)
    const frames = packSeats(game).map(unpack)
    for (const s of SIDES) {
      language(s === 1)
      const text = eventNotice(frames[s], s)!
      assert.equal(text.title, s ? '血月降临 · 可见尸群 ' + (count - 1) : 'Blood Moon rises (In sight ' + (count - 1) + ')')
      assert.doesNotMatch(text.when, /Incoming|预警/)
      assert.match(text.hint, s ? /击杀召尸者（余 4）/ : /Slay callers \(4\)/)
    }
  }
})
