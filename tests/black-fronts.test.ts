import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { CampaignSave } from '../src/game/campaignSave'
import { CampaignDiagnostics } from '../src/game/campaignDiagnostics'
import { deployTrial } from '../src/game/warTrial'
import { dist2 } from '../src/game/model'
import { cityGuardCount } from '../src/game/cityWatch'
import { cityEnemy } from '../src/game/cityStates'

function start(drill=false){
  const config:Scenario={seed:351,growth:true,opening:true,adventure:true,plans:[defaultPlan(),defaultPlan()],
    ...drill?{staged:true}:{borderlands:true,expedition:true,look:981,otherLook:756}}
  const g=new Battle(40,1,config,true)
  if(drill)deployTrial(g,'longNight')
  const b=g.basin!,u=b.journey!.unliving,v=u.view,towns=b.frontier!.towns
  const advance=(ticks:number)=>{for(let n=0;n<ticks;n++)g.advance()}
  return {config,g,b,u,v,towns,advance}
}

test('an escorted court spends a delivered load once, but an intercepted procession cannot march on it',()=>{
  for(const stop of [false,true]){
    const {g,b,u,v,advance}=start()
    const log=new CampaignDiagnostics(g)
    advance(120)
    const caller=u.hostiles.find(m=>m.undead.role==='caller')!
    const guards=u.hostiles.filter(m=>m.undead.escort===caller.id)
    assert.equal(guards.length,3)
    assert.ok(guards.every(m=>dist2(m,caller)<155**2))
    const cart=u.hostiles.find(m=>m.undead.role==='wagon')!
    advance(6*60)
    assert.equal(cart.undead.cargo,7)
    if(stop)b.wild.clash(cart,cart.hp)
    advance(10*60)
    assert.equal(v.bells[0].souls,stop?0:7)
    assert.equal(v.target===undefined,stop)
    const events=log.exportLog().events.filter(e=>e.kind==='necromancy')
    const picked=new Set(events.filter(e=>e.state==='loaded'&&e.id===0).map(e=>e.grave))
    assert.equal(picked.size,7)
    if(stop){
      assert.equal(events.filter(e=>e.state==='intercepted').length,7)
      assert.equal(v.graves.filter(p=>picked.has(p.id)&&p.claimed===undefined).length,7)
    }else{
      const raised=u.hostiles.filter(m=>picked.has(m.undead.memory?.id))
      assert.equal(raised.length,6)
      assert.equal(new Set(raised.map(m=>m.undead.memory!.id)).size,6)
      assert.equal(v.bells[0].bones,1)
      assert.ok(!v.graves.some(p=>picked.has(p.id)))
    }
  }
})

test('a conquered bell sends actual soldiers, holds three and preserves the column across a shared save',async()=>{
  const {config,g,b,u,v,towns,advance}=start()
  const save=new CampaignSave(g,config)
  advance(6)
  for(const m of b.wild.muster(towns[3].wild))b.wild.clash(m,m.hp)
  assert.equal(b.wilderness[towns[3].wild].guards,0)
  const home=u.parish.bell(towns[3],3,towns[3].wild)
  home.state='black'
  home.next=60
  const men=Array.from({length:9},()=>u.spawn('revenant',home,home.id))
  advance(54)
  const target=v.bells.find(t=>t.source===home.id)!
  assert.ok(target&&target.state==='blight')
  assert.equal(men.filter(m=>m.undead.home===home.id).length,3)
  const column=men.filter(m=>m.undead.home===target.id)
  assert.equal(column.length,6)
  assert.ok(column.every(m=>dist2(m,home)<110**2))
  const distance=(a:{x:number;y:number}[])=>a.reduce((sum,m)=>sum+Math.sqrt(dist2(m,target)),0)/a.length
  const before=distance(column)
  const copy=(await CampaignSave.read(await save.write({intel:{},feed:{}},'expedition'),false,'expedition')).save.battle
  for(let i=0;i<120;i++)copy.advance()
  const saved=copy.basin!.journey!.unliving
  const troops=saved.hostiles.filter(m=>m.undead.home===target.id)
  assert.deepEqual(troops.map(m=>m.id),column.map(m=>m.id))
  assert.ok(distance(troops)<before-50)
  assert.equal(saved.view.bells.filter(t=>t.source===home.id).length,1)
})

test('a neutral watch fights the undead without declaring war on either ruler',()=>{
  const {b,u,towns,advance}=start()
  advance(6)
  const city=towns.find(t=>t.city?.kind==='citadel')!
  const guard=b.cityGuards!.find(m=>m.cityGuard===city.id)!
  const intruder=u.spawn('giant',guard,0)
  assert.ok(cityGuardCount(b,city)>0)
  advance(180)
  assert.ok(intruder.hp<intruder.max)
  assert.ok(guard.hp<guard.max)
  assert.equal(cityEnemy(b,city.id,0),false)
  assert.equal(cityEnemy(b,city.id,1),false)
})

test('a full host keeps overflow bodies at the bell and a rival can recover them by holding the square',()=>{
  const {b,u,g,towns,advance}=start()
  advance(6)
  const town=towns[3]
  const bell=u.parish.bell(town,town.id,town.wild)
  bell.state='black'
  const root=u.view.bells[0]
  for(let i=0;i<90;i++)u.spawn('ghoul',root,root.id)
  const graves=Array.from({length:4},()=>u.remember(town,'orc'))
  for(const grave of graves)assert.ok(u.bury(grave))
  u.parish.deliver(bell,graves,()=>assert.fail('a full host must store this load'))
  assert.equal(bell.bones,1)
  assert.equal(bell.reserve,3)
  assert.ok(u.occupied(town))
  const rival=b.units(1).find(m=>m.hp)!
  Object.assign(rival,{x:town.x,y:town.y})
  for(let i=1;i<=5;i++){
    g.tick=i*60
    u.parish.advance(u.hostiles)
  }
  assert.equal(u.occupied(town),false)
  for(const grave of graves)assert.equal(u.view.graves.filter(m=>m.id===grave.id).length,1)
})

test('the moon attacks elsewhere even after the player wins. Real casualties march back, borrowed fighters fade',()=>{
  const {g,u,v,advance}=start(true)
  advance(8*60)
  const warning=v.moon!,siege=v.bells.find(t=>t.town===warning.town)!
  const far=v.bells.find(t=>t.state==='blight'&&t!==siege&&u.hostiles.some(m=>m.undead.home===t.id))!
  const wave=u.hostiles.filter(m=>m.undead.home===siege.id)
  assert.ok(far)
  assert.equal(warning.echoes,1)
  assert.equal(warning.ends-warning.rises,60*60)
  assert.equal(wave.length,12)
  assert.equal(wave.filter(m=>m.undead.escort!==undefined).length,3)
  const dead=u.remember(siege,'shield',{name:'Rowan',side:1})
  const survivor=u.raise(dead,dead,false,siege.id)!
  warning.ends=g.tick+2
  advance(2)
  assert.ok(!v.moon)
  assert.ok(wave.every(m=>!m.hp))
  assert.ok(survivor.hp&&survivor.undead.home===0&&dist2(survivor,siege)<30**2)
  assert.ok(u.hostiles.some(m=>m.undead.leader===survivor.id&&m.undead.home===0))
  assert.ok(u.hostiles.some(m=>m.undead.home===far.id))
  advance(20*60)
  assert.equal(far.state,'black')
  assert.ok(u.occupied(far))
})
