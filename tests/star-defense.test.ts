import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { starDamage, starOrder, type StarOrder } from '../src/game/starAge'
import { defenseSites, incomeSeconds, repairQuote, setHP } from '../src/game/starDefense'
import { fromStreet, toStreet } from '../src/game/starStreet'
import { deployTrial } from '../src/game/warTrial'

function start(){
  const game=new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  const step=deployTrial(game,'starAge',undefined,{street:true,auto:false,consent:false,construction:true,defense:true})
  if(typeof step!=='function')throw Error('trial unavailable')
  const b=game.basin!, v=b.starAge!, w=v.works!, d=w.defense!,h=game.heroes[0]
  const order=(o:StarOrder)=>starOrder(b,o)
  const run=(ticks=1)=>{for(let i=0;i<ticks;i++){game.advance(true);step()}}
  const leave=()=>Object.assign(h,{x:v.x-850,y:v.y+500})
  return {game,b,v,w,d,h,order,run,leave}
}

test('an unguarded raid disables the hall, delays deliveries and appears in the homecoming report',()=>{
  const {game,w,v,h,d,run,leave,order}=start()
  assert.equal(d.auto,false)
  assert.equal(d.guard.count,0)
  assert.equal(w.nextRaid-game.tick,42*60)
  leave()
  order('defense:early')
  assert.equal(w.nextRaid-game.tick,300)
  run(299)
  assert.ok(w.log.some(e=>e.event==='alarm'))
  assert.equal(w.raiders.length,0)
  run()
  assert.equal(w.raiders.length,2)
  for(let i=0;!d.last&&i<25*60;i++){
    run()
    if(w.raiders.length&&d.hp.hall<100){
      order('repair:hall')
      assert.equal(d.repair,undefined)
    }
  }
  assert.equal(d.last?.target,'hall')
  assert.equal(d.hp.hall,0)
  assert.equal(w.lost,2)
  assert.equal(incomeSeconds(w),12)
  assert.equal(d.front,'west')
  assert.equal(d.wave,2)
  assert.equal(w.nextRaid-game.tick,48*60)
  Object.assign(h,{x:v.x,y:v.y+52})
  run(2)
  assert.equal(w.recap?.disabled,1)
  assert.equal(w.recap?.lost,2)
  const stock=w.kit
  assert.deepEqual(repairQuote(w,'hall'),{cost:3,seconds:9})
  order('repair:hall')
  order('repair:hall')
  assert.equal(w.kit,stock-3)
  run(539)
  assert.equal(d.hp.hall,0)
  run()
  assert.equal(d.hp.hall,100)
  assert.equal(incomeSeconds(w),8)
  assert.equal(d.fixed,1)
})

test('west siege physically crosses only a broken west gate, which stays open until paid repair',()=>{
  const {game,b,v,w,d,run,leave,order}=start()
  w.done.push('wall')
  d.front='west'
  leave()
  order('defense:early')
  run(300)
  const giant=b.creatures.find(m=>m.id===w.sieger)!
  assert.ok(giant)
  const outside=fromStreet(v,{x:167,y:350}),inside=fromStreet(v,{x:201,y:350})
  assert.ok(b.fight.starBlocked(outside,inside))
  let crossed=false
  for(let i=0;!d.last&&i<35*60;i++){
    run()
    if(toStreet(v,giant).x>defenseSites.west.x){
      crossed=true
      assert.equal(d.westHp,0)
    }
  }
  assert.ok(crossed)
  assert.equal(d.last?.breach,true)
  assert.equal(d.front,'east')
  assert.equal(w.gateHp,100)
  assert.equal(b.fight.starBlocked(outside,inside),false)
  run(9*60)
  assert.equal(d.westHp,0)
  w.kit=2
  order('repair:west')
  assert.equal(w.kit,2)
  assert.equal(d.repair,undefined)
  order('defense:auto')
  w.nextKit=game.tick+1
  run(3)
  assert.equal(w.kit,0)
  order('defense:manual')
  run(9*60)
  assert.equal(d.westHp,100)
  assert.ok(b.fight.starBlocked(outside,inside))
  assert.equal(w.auto,false)
})

test('a captain holds off a giant while the ruler is away, then repairs run without automating construction',()=>{
  const {w,d,run,order,leave}=start()
  w.done.push('wall')
  order('guard:4')
  order('guard:captain')
  order('defense:auto')
  leave()
  order('defense:early')
  for(let i=0;!d.last&&i<30*60;i++)run()
  assert.equal(d.last?.captain,d.guard.captain)
  assert.ok(d.last?.cleared)
  assert.equal(d.last?.breach,false)
  assert.equal(d.last?.damage,0)
  assert.ok(w.gateHp>0&&w.gateHp<100)
  assert.equal(d.last?.wardLeft,w.gateHp)
  run()
  assert.equal(d.repair?.site,'east')
  run(9*60)
  assert.equal(w.gateHp,100)
  assert.deepEqual(w.done,['wall'])
  assert.equal(w.auto,false)
})

test('offline services stay paused and a repair crew can work alongside the builders',()=>{
  const {game,w,v,d,order,run}=start()
  w.done.push('farm','academy','shrine','barracks')
  const empowered=starDamage(v)
  for(const s of ['farm','academy','shrine','barracks'] as const)setHP(w,s,0,game.tick)
  assert.equal(starDamage(v),empowered-100)
  assert.equal(incomeSeconds(w),8)
  w.nextGrowth=w.nextTraining=w.nextHealing=game.tick
  const stock=w.kit
  order('repair:tower')
  order('repair:west')
  assert.equal(w.kit,stock)
  order('repair:farm')
  order('repair:academy')
  order('build:tower')
  run()
  assert.equal(w.current?.kind,'tower')
  assert.equal(d.repair?.site,'farm')
  assert.equal(w.kit,stock-9)
  run(8*60)
  assert.equal(w.population,0)
  assert.ok(w.done.includes('tower'))
  run(60)
  assert.equal(incomeSeconds(w),4)
  assert.equal(w.population,2)
  assert.equal(w.trained,0)
  assert.equal(w.nextHealing,w.nextTraining)
  assert.equal(d.hp.academy,0)
  assert.equal(starDamage(v),empowered-100)
})
