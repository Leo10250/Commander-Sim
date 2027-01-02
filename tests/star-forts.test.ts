import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { portal, sideOf, WALL_BODY } from '../src/game/rampart'
import { starOrder, type StarOrder } from '../src/game/starAge'
import { changePart, district, fortQuote, maintainForts, mark, refreshForts } from '../src/game/starFort'
import { nextFront } from '../src/game/starAssault'
import { townRaid } from '../src/game/starRaids'
import { containStreet } from '../src/game/starStreet'
import { deployTrial } from '../src/game/warTrial'

function start(){
  const game=new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  const step=deployTrial(game,'starAge',undefined,{
    street:true,auto:false,consent:false,construction:true,defense:true,network:true,forts:true,
  })
  if(typeof step!=='function')throw Error('missing trial')
  const b=game.basin!,v=b.starAge!,w=v.works!,d=w.defense!,f=v.forts!
  const order=(o:StarOrder)=>starOrder(b,o)
  v.wallProgress=1
  w.done.push('wall')
  refreshForts(b,v)
  return {game,b,v,w,d,f,order}
}

test('all 42 approaches admit raiders and shots only through the broken part, and close on paid repair',()=>{
  const {game,b,v,w,d,f,order}=start()
  assert.deepEqual(f.towns.map(t=>t.parts.filter(p=>p.gate).length),[4,2,2])
  assert.deepEqual(f.towns.map(t=>t.parts.length),[20,11,11])
  v.era=2
  v.towerAt=1
  w.done.push('farm','tower','shrine','barracks','academy')
  // Exercise the assault clock directly, isolating pathing from guard/tower fire.
  for(const t of f.towns)for(const p of t.parts){
    const label=JSON.stringify(mark(t,p))
    const store=t.role==='seat'?w:district(v,t)
    store.kit=10
    for(const building of Object.keys(d.hp) as (keyof typeof d.hp)[])d.hp[building]=100
    const ray=()=>b.fight.starBlocked(portal(p,-1,35),portal(p,1,35))
    const movement=()=>{
      const feet=portal(p,-1,2)
      containStreet(v,feet,true)
      return Math.abs(sideOf(p,feet))
    }
    assert.ok(ray(),label)
    assert.ok(movement()>=WALL_BODY-.01,label)
    order(`fort:raid:${t.id}:${p.index}`)
    game.tick=w.nextRaid
    const wave=d.wave
    let entered=false
    for(let i=0;i<46*60&&d.wave===wave;i++){
      townRaid(b,v,w,game.tick++)
      const giant=b.creatures.find(m=>m.id===w.sieger)
      if(giant&&sideOf(p,giant)>15){
        assert.equal(p.hp,0,label)
        entered=true
      }
    }
    assert.ok(entered,label)
    assert.ok(d.last?.breach&&d.last.lost===2,label)
    assert.equal(ray(),false,label)
    assert.ok(movement()<3,label)
    assert.equal(t.parts.filter(q=>q.hp<q.max).length,1)
    const cost=fortQuote(v,t,p).cost
    order(`fort:repair:${t.id}:${p.index}`)
    order(`fort:repair:${t.id}:${p.index}`)
    assert.equal(store.kit,8-cost,label)
    game.tick=t.repair!.end
    maintainForts(b,v)
    assert.equal(p.hp,p.max,label)
    assert.ok(ray()&&movement()>=WALL_BODY-.01,label)
  }
})

test('one crew per town, repairs use local knowledge and only pause on the contested front',()=>{
  const {game,b,v,w,d,f,order}=start()
  const [home,ash,forge]=f.towns
  for(const t of f.towns)changePart(b,v,t,t.parts[1],0)
  const region=district(v,forge)
  region.tech.push('rivets')
  order('fort:auto:12')
  order('fort:repair:1:1')
  order('fort:repair:0:1')
  maintainForts(b,v)
  assert.equal(w.kit,7)
  assert.equal(region.kit,2)
  assert.equal(district(v,ash).kit,1)
  d.hp.hall=0
  order('repair:hall')
  assert.equal(d.repair,undefined)
  f.focus=ash.id
  w.raiders.push(77)
  const end=ash.repair!.end
  game.tick=end
  maintainForts(b,v)
  assert.equal(ash.repair!.end,end+1)
  assert.equal(ash.parts[1].hp,0)
  assert.equal(home.parts[1].hp,home.parts[1].max)
  assert.equal(forge.parts[1].hp,forge.parts[1].max)
  w.raiders.length=0
  game.tick++
  maintainForts(b,v)
  assert.equal(ash.parts[1].hp,ash.parts[1].max)
})

test('automatic waves rotate towns and prefer a previous breach to intact defences',()=>{
  const {b,v,f,d}=start()
  for(const [i,t] of f.towns.entries()){
    const weak=t.parts[3]
    changePart(b,v,t,weak,0)
    d.wave=i+1
    nextFront(v)
    assert.equal(f.focus,t.id)
    assert.equal(f.part,weak.index)
  }
})
