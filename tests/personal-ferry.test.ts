import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { crossingPlan, FERRY_SITE, updateCrossing } from '../src/game/ferry'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { PIERS, choices, expectPlot, worksOrder } from '../src/game/map'
import { previewMission } from '../src/game/mission'
import { SIDES, dist2, neutral } from '../src/game/model'
import { FieldIntel } from '../src/game/vision'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function ferry(banners = false) {
  const g = withEscorts(new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()],
  }, true))
  const b = g.basin!, team = b.teams[0], troops = b.units(0)
  if (banners) deployTrial(g, 'banners')
  else b.journey!.founded = true
  Object.assign(b.sites[FERRY_SITE], { owner: 0, contested: false, guarded: false })
  const frame = () => {
    const f = unpackExpedition(pack(g))
    new FieldIntel().project(f, 0)
    return f
  }
  const sail = () => {
    const h = g.heroes[0]
    Object.assign(h, PIERS[0])
    const plot = choices(b, 0).find(p => p.action === 'sail' && p.x === PIERS[0].x)!
    b.command(h, { ...neutral(), interact: true, expect: expectPlot(b, plot) }, 0)
  }
  const board = () => {
    for (let i = 0; i < 120; i++) {
      g.tick += 2
      updateCrossing(b, 0)
    }
    assert.equal(team.sailing, 0)
  }
  return { g, b, team, troops, frame, sail, board }
}

test('F at the dock leaves the other captain’s waiting banner and its orders intact', () => {
  const { g, b, team, troops, frame, sail, board } = ferry(true)
  const guard = { ...PIERS[0], mission: 'guard' as const, site: -1, post: -1 }
  for (const u of troops) if (u.hp) Object.assign(u, PIERS[u.captain ? 0 : 1])
  g.asCaptain(1, () => assert.equal(sendFieldOrder(b, 0, [2, 3], guard), 1))
  const waiting = g.asCaptain(1,()=>team.squads[0]!)
  const f = frame()
  assert.equal(crossingPlan(f.basin!, 0, f.armies[0]).reason, 'empty')
  sail()
  assert.equal(team.sailing, 0)
  assert.equal(team.squads[0],null)
  assert.equal(g.asCaptain(1,()=>team.squads[0]),waiting)

  // Two captains at the same pier must keep separate groups.
  for (const u of troops.slice(0, 2)) Object.assign(u, PIERS[0])
  assert.equal(sendFieldOrder(b, 0, [0, 1], guard), 1)
  sail()
  assert.equal(team.sailing, 1)
  const host=team.squads[0]
  g.asCaptain(1,()=>{
    assert.equal(team.squads[0],waiting)
    const f=frame(),units=f.armies[0]
    const plan=crossingPlan(f.basin!,0,units)
    assert.deepEqual(plan.party.map(u=>units.indexOf(u)),[2,3])
    sail()
    assert.equal(team.sailing,1)
    assert.equal(team.squads[0]?.left,2)
  })
  assert.equal(team.squads[0],host)
  board()
  for (const u of troops.slice(0, 2)) assert(dist2(u, PIERS[1]) < 100 ** 2)
  for (const u of troops.slice(2, 4)) assert.equal(dist2(u, PIERS[0]), 0)
  g.asCaptain(1,()=>{
    assert.equal(team.sailing,1)
    assert.equal(team.ferry,0)
    board()
  })
  for (const u of troops.slice(2, 4)) assert(dist2(u, PIERS[1]) < 100 ** 2)
})

test('Both co-rulers can ferry banner one on the same simulation ticks',()=>{
  const {g,b,team,troops,sail}=ferry()
  // Leave both docks clear. Ordinary guards would contest the crossing
  // on the first capture check, cancelling both departures.
  b.creatures=[]
  for(const u of b.units(1))u.hp=0
  const guard={...PIERS[0],mission:'guard' as const,site:-1,post:-1}
  const mobile=troops.filter(u=>u.hp)
  for(const u of mobile)Object.assign(u,PIERS[0])
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    assert.equal(sendFieldOrder(b,0,mobile.map(u=>u.slot),guard),1)
    sail()
    assert.equal(team.sailing,1)
    assert.equal(team.squads[0]?.left,2)
  })
  for(let i=0;i<260&&(team.sailing||g.partnerSailing);i++)g.advance()
  assert.equal(team.sailing,0)
  assert.equal(g.partnerSailing,0)
  for(const u of mobile)assert.ok(u.hp&&dist2(u,PIERS[1])<100**2,'failed to ferry slot '+u.slot)
})

for (const seat of SIDES) for (const key of ['B', 'M']) {
  test(key + ' previews and sends only the issuing captain’s troops · seat ' + seat, () => {
    const { g, b, team, troops, frame, board } = ferry()
    const yard = b.buildings.find(p => p.kind === 'yard' && p.owner === 1)!
    Object.assign(g.captain(seat), { x: yard.x, y: yard.y })
    // The unassigned troops nearest the boat belong to the other captain.
    for (const u of troops) if (u.hp)
      Object.assign(u, PIERS[0], { y: PIERS[0].y + (u.captain === seat ? 40 : 0) })
    g.asCaptain(seat, () => {
      const f = frame(), v = f.basin!, units = f.armies[0]
      const plan = crossingPlan(v, 0, units)
      const mine = troops.find(u => u.hp && u.captain === seat)!
      assert.deepEqual(plan.party.map(u => units.indexOf(u)), [mine.slot])
      if (key === 'B') {
        b.command(g.heroes[0], { ...neutral(), works: worksOrder(v, FERRY_SITE, 'sail') }, 0)
      } else {
        const preview = previewMission(f, 0, yard, 1, 15, 'send', 'ferry')
        assert.equal(preview.blocked, undefined)
        assert.deepEqual(preview.passage!.ids, [mine.slot])
        b.command(g.heroes[0], { ...neutral(), dispatch: preview.order }, 0)
      }
      assert.equal(team.sailing, 1)
      assert.deepEqual(troops.filter(u => u.group === 1).map(u => u.slot), [mine.slot])
    })
    g.asCaptain(seat,board)
    assert.ok(troops.some(u=>u.hp&&u.captain===seat&&dist2(u,PIERS[1])<100**2))
    for (const u of troops) if (u.hp && u.captain !== seat) assert.equal(dist2(u, PIERS[0]), 0)
  })
}
