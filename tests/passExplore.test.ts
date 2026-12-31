import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { passOrder } from '../src/game/mountainPass'
import { passGoal } from '../src/game/passBattle'
import { TRAILS, type Trail } from '../src/game/passExplore'
import { RIVER, SITES } from '../src/game/passRegion'
import { deployTrial } from '../src/game/warTrial'

function start(){
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  const save=new CampaignSave(g,scenario,'explore')
  deployTrial(g,'explore')
  const b=g.basin!,s=b.journey!.pass!
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  return {g,b,s,save,p:s.expedition!}
}

function visit(g:Battle,k:Trail){
  Object.assign(g.basin!.journey!.pass!.expedition!.hero,TRAILS[k])
  // Allow one survey while the player is close, before opening a conversation.
  for(let i=0;i<10;i++)g.advance(true)
}

test('The ferry takes nearby followers past the bridge, leaves a held company in place and cannot move supplies',()=>{
  const {g,b,p}=start()
  assert.ok(!p.outpost&&!p.bridge&&!p.village)
  assert.ok(p.troops.length>=40&&!p.troops.some(u=>u.name))
  assert.equal(passOrder(b,'meet'),false)
  visit(g,'refuge')
  assert.ok(passOrder(b,'meet')&&passOrder(b,'accept'))
  assert.ok(p.explore!.hints.ferry&&!p.explore!.seen.ferry)
  const distant=p.troops.find(u=>u.kind==='shield')!
  Object.assign(p.hero,TRAILS.ferry)
  for(const u of p.troops)if(u!==distant)Object.assign(u,TRAILS.ferry)
  assert.ok(passOrder(b,{order:'hold',kind:'archer'}))
  assert.ok(passOrder(b,'meet')&&passOrder(b,'accept'))
  assert.ok(p.hero.x>RIVER.x+RIVER.half)
  assert.ok(p.troops.some(u=>u.kind==='archer'))
  for(const u of p.troops)assert.equal(u.x>RIVER.x,u.kind!=='archer'&&u!==distant)
  assert.equal(p.orders.archer?.order,'hold')
  assert.equal(passGoal(p),'pen')
  assert.ok(!p.bridge&&p.ballista.hp>0)
  // Even a liberated village needs an open road to receive a wagon.
  p.pen=p.village=true
  g.advance(true)
  assert.equal(p.support?.phase,undefined)
  assert.ok(passOrder(b,'route')&&passOrder(b,'supplyRoad'))
  assert.ok(p.explore!.road)
  p.outpost=true
  g.advance(true)
  assert.equal(p.support?.phase,undefined)
  p.bridge=true
  p.ballista.hp=0
  for(let i=0;i<10;i++)g.advance(true)
  assert.equal(p.explore!.road,undefined)
  assert.equal(p.support?.phase,'march')
})

test('Sella’s account survives reading, saving, tracking a rumor and returning to the pass',async()=>{
  const {g,b,s,save,p}=start()
  const initial=p.explore!.charted.filter(Boolean).length
  assert.ok(initial>0&&initial<p.explore!.charted.length)
  p.outpost=p.bridge=p.pen=p.village=true
  visit(g,'sella')
  const book=p.explore!
  assert.ok(book.seen.sella&&!book.used.sella&&!book.hints.lake)
  assert.ok(book.charted.filter(Boolean).length>initial)
  assert.ok(passOrder(b,'route'))
  assert.equal(passOrder(b,{track:'lake'}),false)
  assert.ok(passOrder(b,'resume'))
  assert.ok(passOrder(b,'meet'))
  assert.equal(s.panel,'encounter')
  const tick=p.tick
  g.advance(true)
  assert.equal(p.tick,tick)
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const home=resumed.battle.basin!,pass=home.journey!.pass!,q=pass.expedition!
  assert.equal(pass.panel,'encounter')
  assert.deepEqual(q.explore!.charted,book.charted)
  assert.ok(passOrder(home,'accept'))
  assert.ok(q.explore!.used.sella&&q.explore!.hints.lake&&!q.explore!.seen.lake)
  assert.ok(passOrder(home,'route')&&passOrder(home,{track:'lake'}))
  assert.equal(q.explore!.track,'lake')
  visit(resumed.battle,'lake')
  assert.ok(q.explore!.seen.lake&&passOrder(home,'meet'))
  assert.equal(passOrder(home,'accept'),false)
  assert.ok(passOrder(home,'resume'))
  for(const f of q.foes)if(f.pack)f.hp=0
  assert.ok(passOrder(home,'meet')&&passOrder(home,'accept'))
  assert.ok(q.explore!.used.lake&&!q.explore!.track)
  const chart=q.explore!.charted.slice()
  assert.ok(passOrder(home,'withdraw')&&passOrder(home,'return')&&passOrder(home,'finish'))
  assert.ok(passOrder(home,'prepare')&&passOrder(home,'field'))
  const retry=pass.expedition!
  assert.ok(retry.explore!.used.lake&&retry.explore!.hints.gate&&retry.explore!.seen.sella)
  assert.ok(chart.every((known,i)=>!known||retry.explore!.charted[i]))
  assert.ok(!retry.foes.some(f=>f.pack))
})

test('Rescuing the hunters changes the actual flanking attack, without trapping Skadi or the infantry',()=>{
  const {g,b,p}=start()
  const s=p.siege!
  for(const f of p.foes)if(f.pack||f.site==='village')f.hp=0
  visit(g,'lake')
  assert.ok(passOrder(b,'meet')&&passOrder(b,'accept'))
  p.pen=true
  Object.assign(p.hero,SITES.village)
  g.inputs[0].interact=true
  g.advance(true)
  assert.ok(p.village)
  assert.ok(passOrder(b,'tova')&&passOrder(b,'assault'))
  Object.assign(p.hero,SITES.line)
  g.inputs[0].interact=true
  g.advance(true)
  assert.ok(s.started)
  // Advance to the moment the wings turn. The field remains divided.
  p.tick=s.started+559
  g.advance(true)
  assert.equal(p.explore!.snared,p.tick)
  const wings=p.foes.filter(f=>f.site==='gate'&&f.kind==='wolfRider'&&!f.marshal)
  assert.equal(wings.length,24)
  assert.ok(wings.every(f=>f.hp===f.max/2))
  assert.ok(p.foes.filter(f=>f.site==='gate'&&(f.marshal||f.kind==='shield')).every(f=>f.hp===f.max))
  g.advance(true)
  assert.ok(wings.every(f=>f.hp===f.max/2&&!f.moving))
})

test('The chapel ward catches a lethal hit once per expedition',()=>{
  const {g,b,p}=start()
  visit(g,'chapel')
  assert.ok(passOrder(b,'meet')&&passOrder(b,'accept'))
  const hit=()=>{
    const {x,y}=p.hero
    p.hero.hp=1
    p.warnings.push({kind:'tower',source:'west',x,y,dir:0,arc:2*Math.PI,radius:60,at:p.tick,impact:p.tick+1})
    g.advance(true)
  }
  hit()
  assert.equal(p.hero.hp,Math.ceil(p.hero.max/2))
  assert.equal(p.explore!.saved,p.tick)
  assert.ok(!p.outcome&&p.hero.invulnerable>0)
  p.hero.invulnerable=0
  hit()
  assert.equal(p.outcome,'lost')
})
