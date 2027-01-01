import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackExpedition } from '../src/game/wire'
import { otherSiteColor, otherTown, townColor, townOwner } from '../src/view/frontierText'
import { playerColor, siteSeat, townSeat } from '../src/view/playerColors'

for (const mode of ['peace', 'war'] as const) {
  test(mode + ' · banners, map sectors and labels distinguish the other player from home and AI', () => {
    const game = new Battle(40, 1, {
      seed: 351, growth: true, adventure: true, opening: true, expedition: true, kingdoms: mode,
      plans: [defaultPlan(), defaultPlan()],
    }, true)
    const b = game.basin!, t = b.frontier!.towns.find(t => t.site >= 0)!
    Object.assign(game.captain(1), {x:t.x, y:t.y})
    b.sites[t.site].owner = 0
    b.realms!.advance()
    const home = game.asCaptain(1, () => unpackExpedition(pack(game)).basin!)
    const view = unpackExpedition(pack(game)).basin!
    const town = view.frontier!.towns[t.id], ai = {...town, owner:1 as const}
    assert.equal(otherTown(town,view.journey), mode)
    assert.equal(otherTown(town,home.journey), undefined)
    assert.equal(otherSiteColor(view,t.site), playerColor(1).base)
    assert.equal(otherSiteColor(home,t.site), playerColor(1).base)
    assert.equal(townColor(town,view.journey), playerColor(1).ink)
    assert.equal(townColor(town,view.journey), townColor(town,home.journey))
    for(const v of [view,home]){
      assert.equal(townSeat(town,v.journey),1)
      assert.equal(siteSeat(v,t.site),1)
    }
    assert.notEqual(townColor(town,view.journey), townColor(ai,view.journey))
    assert.notEqual(townOwner(town,view.journey), townOwner(town,home.journey))
    assert.notEqual(townOwner(town,view.journey), townOwner(ai,view.journey))
  })
}
