import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { below, forgeAction, watches, watchCount } from '../src/game/foundry'
import { FORGE } from '../src/game/foundryMap'
import { Button, dist2, MARCH_SPEED, neutral, RUN_SPEED, type Vec } from '../src/game/model'
import { passOrder } from '../src/game/mountainPass'
import { deployTrial } from '../src/game/warTrial'

function start() {
  const scenario:Scenario = { growth:true, adventure:true, opening:true, plans:[defaultPlan(),defaultPlan()], seed:351 }
  const g = new Battle(40,1,scenario,true)
  const save = new CampaignSave(g,scenario,'beneath')
  deployTrial(g,'beneath')
  const b = g.basin!, s = b.journey!.pass!
  assert.ok(passOrder(b,'prepare') && passOrder(b,'field'))
  const p = s.expedition!
  const lineup = p.troops.map(u => u.slot)
  const options = watches(p)
  assert.ok(passOrder(b,'descent'))
  return {g,b,s,p,save,lineup,options}
}

test('The captain and companions fight on separate maps, survive a save and rejoin the original ranks', async () => {
  const {g,b,s,p,save,lineup,options} = start()
  const pick = options.find(q => q.leader.name === 'Aldric')!
  assert.ok(pick && pick.party.some(u => u.name === 'Mara'))
  assert.ok(!passOrder(b,{captain:-1}) && passOrder(b,{captain:pick.leader.slot}))
  const r = below(s)!
  assert.ok(p.troops.includes(pick.leader))
  assert.ok(pick.party.every(u => r.troops.includes(u) && !p.troops.includes(u)))
  assert.equal(p.troops.length+r.troops.length,lineup.length)
  assert.ok(watchCount(p) > 0)
  assert.equal(passOrder(b,'medicine'),false)
  assert.ok(passOrder(b,'command') && passOrder(b,{watch:'defend'}))
  assert.ok(passOrder(b,'command') && passOrder(b,{order:'hold'}))
  assert.equal(p.order,'follow')
  assert.equal(r.order,'hold')
  const west = p.foes.find(f => f.site==='west')!
  const before = dist2(west,west.home)
  for(let i=0;i<140;i++) g.advance(true)
  assert.ok(dist2(west,west.home)<before)
  assert.equal(p.siege?.command?.force?.order,'mine')
  assert.ok(p.foes.some(f=>f.detached&&f.site==='gate'&&dist2(f,p.hero)<dist2(f.home,p.hero)))
  assert.ok(!r.siege?.command)
  g.inputs[0] = {...neutral(),press:Button.rush,aim:-Math.PI/2}
  for(let i=0;i<12;i++) g.advance(true)
  assert.equal(r.hero.skills?.act,'rush')
  assert.ok(passOrder(b,'command'))
  const tick = p.tick, roomTick = r.tick
  g.advance(true)
  assert.equal(p.tick,tick)
  assert.equal(r.tick,roomTick)
  const {save:resumed} = await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const home = resumed.battle.basin!, pass = home.journey!.pass!, field = pass.expedition!, room = below(pass)!
  assert.equal(pass.depth?.captain,pick.leader.slot)
  assert.equal(pass.depth?.order,'defend')
  assert.equal(pass.panel,'command')
  assert.equal(room.order,'hold')
  assert.equal(room.tick,roomTick)
  assert.equal(field.tick,tick)
  assert.equal(room.hero.skills?.time,r.hero.skills?.time)
  assert.equal(room.hero.skills?.act,'rush')
  assert.deepEqual(room.troops.map(u => u.slot),r.troops.map(u => u.slot))
  assert.ok(passOrder(home,{watch:'intercept'}))
  for(let i=0;i<36;i++) resumed.battle.advance(true)
  assert.ok(room.hero.y<r.hero.y-150)
  for(let i=0;i<1400 && watchCount(field);i++) resumed.battle.advance(true)
  assert.equal(pass.depth?.waves.west,'broken')
  assert.equal(field.towers.find(t => t.site==='west')?.hp,0)
  assert.ok(field.troops.some(u => u.kills))
  assert.ok(passOrder(home,'withdraw') && passOrder(home,'ascend'))
  assert.equal(below(pass),undefined)
  assert.deepEqual(field.troops.slice(0,lineup.length).map(u=>u.slot),lineup)
  assert.ok(field.troops.every(u => !u.below) && !field.hero.below)
  assert.ok(passOrder(home,'descent') && passOrder(home,{captain:watches(field)[0].leader.slot}))
  assert.equal(watchCount(field),0)
  assert.ok(passOrder(home,'withdraw') && passOrder(home,'return'))
  assert.equal(pass.depth,undefined)
  assert.equal(pass.log?.outcome,'retreat')
  assert.equal(pass.log?.took,field.troops.filter(u => !u.local).length)
  assert.equal(new Set(field.troops.map(u=>u.slot)).size,field.troops.length)
})

test('A field officer covers the entrance while the companions walk the bridges, stop the vents and recover the ember', () => {
  const {g,b,s,p,lineup,options} = start()
  const pick = options.find(q => q.leader.local)!
  assert.ok(pick && passOrder(b,{captain:pick.leader.slot}))
  const r = below(s)!
  assert.deepEqual(r.troops.map(u=>u.name).sort(),['Aldric','Mara'])
  const casts = new Set<string>()
  const step = (dest:Vec, range:number, interact=false) => {
    const cmd = neutral(), h = r.hero
    const dx = dest.x-h.x, dy = dest.y-h.y
    if (dist2(dest,h)>range**2) {
      cmd.dx = Math.abs(dx) > Math.abs(dy)*.5 ? Math.sign(dx) : 0
      cmd.dy = Math.abs(dy) > Math.abs(dx)*.5 ? Math.sign(dy) : 0
      // Race to the cooling pump, then cross together once the vents stop.
      if(r.foundry?.pump&&r.troops.some(u=>u.hp&&dist2(u,h)>190**2)){
        const march=MARCH_SPEED/RUN_SPEED/Math.hypot(cmd.dx,cmd.dy)
        cmd.dx*=march
        cmd.dy*=march
      }
    }
    cmd.auto = true
    cmd.aim = Math.atan2(dy,dx)
    cmd.interact = interact
    if (r.warnings.some(w => w.impact-r.tick === 8)) cmd.press = Button.block
    g.inputs[0]=cmd
    g.advance(true)
    for (const u of r.troops) if (u.friend?.cast) casts.add(u.friend.gift)
  }
  const walk = (dest:Vec,action?:ReturnType<typeof forgeAction>) => {
    for(let i=0; i<60*48 && dist2(r.hero,dest)>38**2 && below(s);i++) step(dest,38)
    assert.ok(dist2(r.hero,dest)<=38**2, `stalled at ${r.hero.x},${r.hero.y} en route to ${dest.x},${dest.y}, HP ${r.hero.hp}`)
    if (action) {
      assert.equal(forgeAction(r),action)
      step(dest,38,true)
    }
  }
  walk(FORGE.hub)
  walk(FORGE.pump,'pump')
  assert.ok(r.foundry?.pump && s.depth?.waves.east)
  assert.ok(!r.warnings.some(w=>w.source==='vent'))
  walk(FORGE.hub)
  walk(FORGE.chain,'chain')
  walk(FORGE.hub)
  walk(FORGE.guardian,'guardian')
  assert.ok(r.troops.every(u=>u.hp && dist2(u,r.hero)<380**2), 'Follow pulls both friends out of earlier fights')
  for (let i=0;i<1900 && !r.foundry.ember && below(s);i++) step(r.boss,70)
  assert.ok(r.foundry.ember)
  walk(FORGE.lift,'lift')
  assert.equal(below(s),undefined)
  assert.ok(p.siege?.ember && p.siege.heart===3)
  assert.deepEqual(p.troops.slice(0,lineup.length).map(u=>u.slot),lineup)
  assert.ok(p.troops.some(u=>u.kills))
  assert.ok(casts.has('oath') && casts.has('volley'))
  assert.ok(passOrder(b,'withdraw') && passOrder(b,'return') && passOrder(b,'finish'))
  assert.ok(passOrder(b,'prepare') && passOrder(b,'field'))
  assert.ok(s.expedition?.siege?.ember && s.expedition.siege.heart===3)
})

test('A lethal hit returns the wounded party to the mine without ending the campaign or resetting the watch', () => {
  const {g,b,s,p,lineup,options} = start()
  assert.ok(passOrder(b,{captain:options[0].leader.slot}))
  const r = below(s)!
  r.hero.hp = 1
  r.warnings.push({kind:'volley', source:'vent', x:r.hero.x, y:r.hero.y, dir:0, arc:Math.PI*2,
    radius:96, at:r.tick, impact:r.tick+1})
  g.advance(true)
  assert.equal(below(s),undefined)
  assert.ok(p.hero.hp>0 && p.hero.hp<p.hero.max && p.hero.invulnerable)
  assert.equal(s.depth?.notice?.key,'wounded')
  assert.equal(p.outcome,undefined)
  assert.equal(g.outcome,null)
  assert.deepEqual(p.troops.map(u=>u.slot),lineup)
  const count = watchCount(p)
  assert.ok(count && passOrder(b,'descent') && passOrder(b,{captain:options[0].leader.slot}))
  assert.equal(watchCount(p),count)
  assert.ok(below(s)?.hero.hp)
})
