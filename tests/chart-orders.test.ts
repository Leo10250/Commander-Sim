import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { frontier, scoutPreview } from '../src/exploration'
import { tactics } from '../src/tactics'
import { legalPayload } from '../src/game/delivery'
import { CAMPS, foe, neutral, type Input } from '../src/game/model'
import { visibility } from '../src/game/vision'
import { cleanInput, pack, unpack } from '../src/game/wire'

for (const s of [0,1] as const) {
  test('A blind map click from seat ' + s + ' scouts without snapping to the hidden camp', () => {
    const { game, tick, b } = field()
    const f = unpack(pack(game, s))
    const target = CAMPS[foe(s)]
    assert.equal(visibility(f, s, target), 0)
    assert.equal(visibility(f, s, frontier(f,s)), 0)
    const p = scoutPreview(f, s, target)
    assert.equal(p.units.length, 3) // 10% of the 30 soldiers in the field
    assert(p.units.every(u => !u.guard))
    assert.equal(p.remaining, 27)
    assert.equal(p.order.review, undefined)
    tactics.clear()
    tactics.refresh(f, s)
    assert.deepEqual(tactics.click(target), p.order)
    tactics.clear()
    const cmd = { ...neutral(), dispatch: p.order }
    assert(legalPayload(cmd, cleanInput(cmd), 1))
    assert(game.receive(s, { cmd, id:1, sample:1, life:0, round:f.round, tick:f.tick }, cleanInput(cmd)))
    tick(3)
    const squad = b.teams[s].squads[0]
    assert(squad?.scout)
    assert.equal(squad.mission,'guard')
    assert.equal(squad.post,-1)
    assert.equal(squad.site,-1)
  })
}

test('Only a 10% scout creation can omit a destination review', () => {
  const { game } = field()
  const order = scoutPreview(unpack(pack(game)), 0, CAMPS[1]).order
  const allowed = (dispatch:Input['dispatch']) => {
    const cmd = { ...neutral(), dispatch }
    return legalPayload(cmd, cleanInput(cmd), 1)
  }
  assert(allowed(order))
  assert(!allowed({...order,scout:undefined}))
  assert(!allowed({...order,share:50}))
  assert(!allowed({...order,op:'retarget',stamp:1}))
  assert(!allowed({...order,slot:undefined}))
})
