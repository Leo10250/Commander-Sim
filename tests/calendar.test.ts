import assert from 'node:assert/strict'
import test from 'node:test'
import { Calendar, catastrophe, localEncounter, quiet } from '../src/game/calendar'
import { ARMY_DURATION, EVENTS, type EventName } from '../src/game/content'
import { neutral } from '../src/game/model'
import { cleanInput, pack, unpack, unpackSolo } from '../src/game/wire'
import { battleClock } from '../src/view/insight'
import { field } from './fixture'

test('solo expansion keeps encounters and orders running past the room deadline until a camp falls', () => {
  const { game, hero, b } = field(40, {}, undefined, 351, true)
  game.tick = ARMY_DURATION * 60 - 1
  game.advance(true)
  game.advance(true)
  assert.equal(game.outcome, null)
  assert(b.event)
  const frame = pack(game)
  assert.equal(battleClock(unpackSolo(frame)), '20:00')
  assert.throws(() => unpack(frame))

  const cmd = { ...neutral(), order: 'hold' as const }
  const packet = { cmd, round: game.round, tick: game.tick, life: hero.life, sample: 1, id: 1 }
  assert(game.receive(0, packet, cleanInput(cmd, true)))
  game.advance(true)
  assert.equal(hero.order, 'hold')
  game.camps[1] = 0
  game.advance(true)
  assert.equal(unpackSolo(pack(game)).outcome, 0)

  for (const solo of [true, false]) {
    const { game: timed } = field(40, {}, undefined, 351, solo ? undefined : true)
    timed.tick = ARMY_DURATION * 60 - 1
    timed.advance(solo)
    assert.equal(timed.outcome, 'draw')
  }
})

test('2,048 full calendars preserve both quiet periods and late encounters', () => {
  const early = new Set<EventName>(),
    late = new Set<EventName>()
  const counts = [0, 0, 0, 0, 0, 0, 0],
    cat = [0, 0]
  let small = 0,
    large = 0
  for (let seed = 0; seed < 2048; seed++) {
    let value = (seed * 2654435761) >>> 0
    const clock = new Calendar(() => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296)
    let lastMinor = 0
    let previous = -quiet,
      major = 0,
      n = 0,
      c = 0,
      last = 0,
      j = 0
    for (let sec = 0; sec < 1200; sec++) {
      const e = clock.due(sec, false)
      if (!e) continue
      assert.equal(e.serial, ++j)
      assert(sec - previous >= quiet)
      previous = sec + e.warning + e.duration
      assert(previous < 1200)
      if (sec >= 480) late.add(e.name)
      else early.add(e.name)
      if (localEncounter(e.name)) {
        if (lastMinor)
          assert(sec - lastMinor >= 60 && sec - lastMinor <= 120, `gap ${sec - lastMinor}, seed ${seed}`)
        lastMinor = sec
        small++
        assert(e.warning >= 7 && e.warning <= 10)
        continue
      }
      if (catastrophe(e.name)) {
        assert(sec >= 450)
        c++
      }
      assert(e.warning >= 12 && e.warning <= 16)
      if (major) assert(sec - major >= 164 && sec - major <= 218)
      major = sec
      last = sec
      if (sec + e.warning <= 900) n++
      large++
    }
    assert(c <= 1)
    assert(last >= 912)
    assert(n >= 3 && n <= 5)
    counts[n]++
    cat[c]++
  }
  assert(cat[0] > 0 && cat[1] > 0)
  assert.deepEqual([...late].sort(), [...EVENTS].sort())
  for (const key of ['blood', 'orcs', 'migration'] as const) assert(early.has(key))
  console.log({ counts, cat, small, large })
})
test('intro practice keeps the opening local while human rooms share a seeded draw', () => {
  for (const intro of [true, false]) {
    const { b, game, tick } = field()
    b.wild.intro = intro
    game.tick = 75 * 60 - 2
    tick(2)
    assert(b.event && !b.event.active)
    assert(localEncounter(b.event.name))
    if (intro) assert.equal(b.event.name, 'wolves')
  }
})
