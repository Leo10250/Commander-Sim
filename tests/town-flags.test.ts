import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { townBanner } from '../src/view/frontierArt'
import { playerColor } from '../src/view/playerColors'

const flags = [{ shape:1, pattern:3, emblem:0 }, { shape:2, pattern:1, emblem:5 }]
const options:Scenario = { seed:351, growth:true, adventure:true, opening:true, plans:[defaultPlan(),defaultPlan()] }

test('Solo and shared towns adopt the founding flag and keep old saves and NPC flags intact', () => {
  for (const shared of [false, true]) {
    const game = new Battle(40, 1, { ...options, expedition:shared || undefined }, true)
    const town = game.basin!.frontier!.towns[0]
    town.owner = 0
    const snapshot = () => (shared ? unpackExpedition : unpackSolo)(pack(game)).basin!.journey
    const before = townBanner(town, snapshot())
    assert.equal(before?.shared, shared ? true : undefined)
    assert.equal(before?.design, undefined)
    game.basin!.journey!.founding!.flag = flags[0]
    const journey = snapshot()
    assert.deepEqual(townBanner(town, journey), { dye:playerColor(0), shared, design:flags[0], rival:false })
    for (const owner of [-1,1] as const) assert.equal(townBanner({ ...town, owner }, journey), undefined)
  }
})

test('A captured town flies the same national flag for both players, even at war', () => {
  for (const kingdoms of ['peace','war'] as const) {
    const game = new Battle(40, 1, { ...options, expedition:true, kingdoms }, true)
    const b = game.basin!, town = b.frontier!.towns.find(t => t.site >= 0)!
    for (const seat of [0,1] as const) game.asCaptain(seat, () => { b.journey!.founding!.flag = flags[seat] })
    Object.assign(game.captain(1), { x:town.x, y:town.y })
    b.sites[town.site].owner = 0
    b.realms!.advance()
    for (const seat of [0,1] as const) {
      const view = game.asCaptain(seat, () => unpackExpedition(pack(game)).basin!)
      assert.deepEqual(townBanner(view.frontier!.towns[town.id], view.journey), {
        dye:playerColor(1), design:flags[1], shared:false, rival:seat===0 && kingdoms==='war',
      })
    }
  }
})
