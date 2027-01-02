import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { advanceCityWatch, cityGuardCount, cityHostiles, disbandWatch } from '../src/game/cityWatch'
import { cityEnemy, cityRelation, diplomacy, provokeCity, type CityOrder } from '../src/game/cityStates'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { dist2, type Side, type Vec } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'

const move=(v:Vec,at:Vec,dx=0,dy=0)=>{v.x=at.x+dx;v.y=at.y+dy}

function city(mode:'shared'|'peace'|'war'='peace',kind:'harbor'|'citadel'='harbor'){
  const config:Scenario={seed:351,borderlands:true,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:mode==='shared'?undefined:mode,plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,config,true),save=new CampaignSave(g,config)
  const b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const t=towns.find(p=>p.city?.kind===kind)!
  assert.ok(t?.city&&t.owner===-1)
  const which=(id:Side)=>b.realms?id:0
  g.tick=120
  for(const id of [0,1] as const)g.asCaptain(id,()=>{
    j.founded=true
    cityRelation(t,which(id))!.known=true
    j.nations.crown.view.coins=100
  })
  const order=(id:Side,action:CityOrder['action'])=>g.asCaptain(id,()=>{
    const r=cityRelation(t,which(id))!,revision=r.revision
    assert.ok(diplomacy(b,{town:t.id,action,revision,price:action==='declare'||action==='refuse'?0:r.price}))
    assert.equal(r.revision,revision+1)
  })
  const frame=(id:Side)=>g.asCaptain(id,()=>unpackExpedition(pack(g)))
  const step=(n=1)=>{for(let i=0;i<n;i++){g.tick+=6;advanceCityWatch(b,t)}}
  advanceCityWatch(b,t)
  const men=b.cityGuards!.filter(m=>m.cityGuard===t.id)
  const first=men[0]
  assert.equal(men.length,kind==='harbor'?8:12)
  return {g,b,j,t,order,step,frame,men,first,save}
}

for(const mode of ['peace','war'] as const)test(mode+' · undecided citizens ignore both armies, then only the declaring captain can fight them',()=>{
  const {g,b,t,order,step,first:m,frame}=city(mode)
  const host=g.captain(0),guest=g.captain(1)
  for(const h of [host,guest]){move(h,m,-34);h.dir=0}
  assert.ok(frame(0).basin!.creatures.some(u=>u.id===m.id&&u.cityGuard===t.id))
  const slash=(id:Side)=>g.asCaptain(id,()=>b.fight.strike(g.heroes[0],'light',28))
  slash(0)
  assert.equal(m.hp,m.max)
  assert.equal(b.wild.damage(m,2500,1,true,true),false)
  b.wild.clash(m,2500)
  assert.equal(m.hp,m.max)
  assert.ok(provokeCity(b,t.id,1))
  assert.equal(cityRelation(t,1)?.state,'claim')
  assert.equal(cityHostiles(b,0,1).length,0)
  step()
  assert.equal(m.citySwing,undefined)
  order(1,'refuse')
  assert.equal(cityHostiles(b,0,0).length,0)
  assert.equal(cityHostiles(b,0,1).length,8)
  slash(0)
  assert.equal(m.hp,m.max)
  slash(1)
  assert.ok(m.hp<m.max)
  const hp=m.hp
  assert.equal(b.wild.damage(m,2500,0,true,true),false)
  assert.equal(m.hp,hp)
  step()
  assert.ok(m.citySwing)
  order(1,'truce')
  assert.equal(m.citySwing,undefined)
  assert.equal(cityGuardCount(b,t),8)
  assert.equal(cityEnemy(b,t.id,1),false)
  g.asCaptain(1,()=>b.wild.damage(m,350,0,true,true))
  assert.equal(m.hp,hp)
})

test('a barrage checks the original ruler again at impact and a treaty stops a pending blow',()=>{
  const {g,b,t,first:m,order,step}=city()
  const guest=g.captain(1)
  move(guest,m,-36)
  guest.invuln=0
  order(1,'declare')
  step()
  const hp=guest.hp
  assert.ok(m.citySwing)
  const fire=()=>g.asCaptain(1,()=>b.fight.warn('volley',0,guest,m,50,.2,20))
  assert.ok(fire())
  for(let i=0;i<20;i++){g.tick++;b.fight.update()}
  assert.ok(m.hp<m.max)
  const after=m.hp
  assert.ok(fire())
  order(1,'truce')
  for(let i=0;i<60;i++){g.tick++;b.fight.update();if(g.tick%6===0)advanceCityWatch(b,t)}
  assert.equal(guest.hp,hp)
  assert.equal(m.hp,after)
})

test('a truce does not cancel a sentry already fighting the other kingdom',()=>{
  const {g,order,step,men}=city()
  const host=g.captain(0),guest=g.captain(1)
  move(host,men[0],-32)
  move(guest,men[4],-32)
  host.invuln=guest.invuln=0
  order(0,'declare')
  order(1,'declare')
  step()
  assert.ok(men[0].citySwing&&men[4].citySwing)
  const hp=[host.hp,guest.hp]
  order(1,'truce')
  assert.ok(men[0].citySwing)
  assert.equal(men[4].citySwing,undefined)
  step(4)
  assert.ok(host.hp<hp[0])
  assert.equal(guest.hp,hp[1])
})

test('a shared war has one garrison, one sortie and real casualties that clear the flag',()=>{
  const {g,b,t,order,step,men}=city('shared','citadel')
  order(1,'declare')
  assert.ok(cityEnemy(b,t.id,0)&&cityEnemy(b,t.id,1))
  step(200)
  const v=t.city!.watch!
  assert.equal(v.raids.length,1)
  assert.equal(v.raids[0].count,4)
  assert.equal(t.city!.guards,8)
  assert.equal(men.filter(m=>m.cityRaid===0).length,4)
  assert.equal(cityHostiles(b,0,0).filter(m=>m.cityGuard===t.id).length,12)
  for(const m of men)if(m.cityRaid===undefined)g.asCaptain(m.id%2 as Side,()=>assert.ok(b.wild.damage(m,500,0,true,true)))
  assert.equal(t.city!.guards,0)
  assert.equal(cityGuardCount(b,t),0)
  step()
  assert.equal(cityGuardCount(b,t),0)
  t.owner=0
  disbandWatch(b,t)
  assert.equal(t.city!.watch,undefined)
  assert.equal(cityHostiles(b,0,1).length,0)
  assert.ok(!men.some(m=>m.hp))
})

test('a neutral ruler at an empty flag cannot occupy it or interrupt the actual conqueror',()=>{
  const {g,b,t,order,men}=city('war')
  order(1,'declare')
  const tick=()=>{
    g.tick+=6
    b.wild.advance()
  }
  move(g.captain(0),t)
  move(g.captain(1),t,22)
  tick()
  const flag=b.wilderness[t.wild]
  assert.equal(b.wild.militia(t.wild).length,0)
  assert.equal(flag.progress,0)
  g.asCaptain(1,()=>{for(const m of men)assert.ok(b.wild.damage(m,500,0,true,true))})
  move(g.captain(1),t,540)
  tick()
  assert.equal(flag.progress,0)
  move(g.captain(1),t,22)
  for(let i=0;i<40;i++)tick()
  assert.equal(flag.owner,0)
  assert.equal(t.owner,0)
  assert.equal(b.realms!.owner(t),1)
  assert.equal(t.city!.watch,undefined)
})

for(const raised of [false,true])test((raised?'raised':'recruited')+' companies fight real guards while an equal neutral company stays safe',()=>{
  const {g,b,j,order,first:m}=city()
  order(1,'declare')
  const companies=([0,1] as const).map(id=>g.asCaptain(id,()=>{
    const p={x:m.x-30,y:m.y+id*2}
    move(g.heroes[0],m,-520)
    const unit=raised?j.unliving.spawn('knight',p,-1,true):(()=>{
      assert.ok(j.join(p,'shield'))
      return b.units(0).find(u=>u.hp&&u.captain===id)!
    })()
    move(unit,p)
    if('undead' in unit)unit.undead.command={order:'hold',post:p}
    else assert.equal(sendFieldOrder(b,0,[unit.slot],{...p,site:-1,post:-1,mission:'guard'}),1)
    return unit
  }))
  g.army.refreshRoster(b)
  const [host,guest]=companies,health=[host.hp,guest.hp,m.hp]
  for(let i=0;i<100&&(guest.hp===health[1]||m.hp===health[2]);i++)g.advance()
  assert.equal(host.hp,health[0])
  assert.ok(guest.hp<health[1])
  assert.ok(m.hp<health[2])
})

test('each kingdom draws its sortie from the same finite guard, and only one returns through a save',async()=>{
  const {b,t,order,step,men,save,frame}=city()
  order(0,'declare')
  order(1,'declare')
  const start=men.map(m=>({x:m.x,y:m.y}))
  step(200)
  assert.equal(t.city!.guards,2)
  assert.equal(t.city!.watch!.raids.length,2)
  assert.equal(men.filter(m=>m.cityRaid===0).length,3)
  assert.equal(men.filter(m=>m.cityRaid===1).length,3)
  assert.ok(men.every((m,i)=>dist2(m,start[i])<12**2))
  const wire=frame(1).basin!.creatures.filter(m=>m.cityGuard===t.id)
  assert.equal(wire.filter(m=>m.cityRaid===0).length,3)
  assert.equal(wire.filter(m=>m.cityRaid===1).length,3)
  step(30)
  assert.ok(men.some((m,i)=>m.cityRaid===1&&dist2(m,start[i])>100**2))
  order(1,'truce')
  const party=t.city!.watch!.raids
  assert.equal(party.find(q=>q.realm===1)!.state,'return')
  assert.notEqual(party.find(q=>q.realm===0)!.state,'return')
  assert.equal(cityHostiles(b,0,1).length,0)
  assert.equal(cityHostiles(b,0,0).length,8)
  const file=await save.write({intel:{},feed:{}},'expedition')
  const game=(await CampaignSave.read(file,false,'expedition')).save.battle
  const world=game.basin!,town=world.frontier!.towns[t.id]
  assert.deepEqual(town.city?.watch?.raids,party)
  assert.deepEqual(world.cityGuards?.filter(m=>m.cityGuard===town.id),men)
  for(let i=0;i<120;i++){
    game.tick+=6
    advanceCityWatch(world,town)
  }
  assert.equal(town.city!.guards,5)
  assert.deepEqual(town.city!.watch!.raids.map(q=>q.realm),[0])
  assert.equal(world.cityGuards!.filter(m=>m.cityGuard===town.id&&m.hp).length,8)
  assert.ok(world.wild.damage(world.cityGuards!.find(m=>m.cityGuard===town.id)!,500,0,true,true))
  assert.equal(cityHostiles(world,0,0).length,7)
  assert.equal(cityHostiles(world,0,1).length,0)
})
