import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { convoyOfficers, finishConvoy, planEscort, startConvoy } from '../src/game/convoy'
import { advancePeople, peopleOrder } from '../src/game/people'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { say, t } from '../src/i18n'
import { rescueStories, serviceId, serviceProfile, watchedSoldier } from '../src/view/serviceBook'

function world(options:Partial<Scenario>={}){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],...options}
  const g=new Battle(40,1,scenario,true),b=g.basin!,j=b.journey!,f=b.frontier!,h=g.heroes[0]
  const town=f.towns[1]
  const frame=()=>options.expedition?unpackExpedition(pack(g)):unpackSolo(pack(g))
  const row=(slot:number)=>frame().basin!.journey!.service!.find(r=>r[0]===slot)!
  const claim=()=>{
    b.land.occupy(town.site,0)
    town.owner=0
    j.seat=town.id
    j.banners!.refresh()
  }
  return {g,b,j,f,h,town,frame,row,claim,scenario}
}

test('A pin follows a soldier through training and battle, never a replacement',async()=>{
  const {g,b,j,f,h,frame,row,scenario}=world()
  const save=new CampaignSave(g,scenario)
  assert.ok(j.join(h,'warrior'))
  assert.ok(j.join(h,'archer'))
  const [u,other]=b.units(0).filter(u=>u.hp)
  const id=serviceId(row(u.slot))
  assert.ok(watchedSoldier(frame(),id)?.point)
  other.x=u.x+600
  const foe=b.wild.roamer('raider',u,200)
  f.roadsfolk!.fellowship.victory(foe,true)
  assert.equal(u.victories,1)
  assert.equal(other.victories,undefined)
  assert.equal(u.merit,0)
  b.gain(0,u)
  b.train(u,'shield')
  const profile=serviceProfile(frame(),row(u.slot))
  assert.ok(profile.progress.includes(t('veteran')))
  assert.ok(profile.progress.includes('5 / 10'))
  assert.equal(watchedSoldier(frame(),id)?.row[3],1)
  assert.equal(row(u.slot)[6],1)
  const data=await save.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(data)).save.battle
  assert.equal(watchedSoldier(unpackSolo(pack(restored)),id)?.row[6],1)
  g.fallen(Object.assign(u,{hp:0}))
  b.arrive(u,u.slot,h)
  assert.notEqual(serviceId(row(u.slot)),id)
  assert.equal(watchedSoldier(frame(),id),undefined)
  assert.equal(u.victories,undefined)
  assert.equal(u.merit,0)
})

test('An elite leads a real squad only after a weapon loan, and earns credit once for delivery',()=>{
  const {b,j,h,frame,row,claim}=world()
  claim()
  for(let i=0;i<4;i++)assert.ok(j.join(h,'warrior'))
  const u=b.units(0).find(u=>u.hp)!
  const {slot,serial}=u
  u.merit=10
  assert.ok(serviceProfile(frame(),row(slot)).lines.some(line=>line.includes('U')))
  assert.equal(planEscort(b,{slot,serial}),undefined)
  j.treasures.award('conduit',h)
  j.relics.exchange('conduit',serial,'lend')
  const captain=convoyOfficers(b).find(q=>q.slot===slot)!
  assert.equal(captain.name,'№'+serial)
  assert.equal(captain.count,4)
  assert.equal(planEscort(b,{slot,serial:serial+1}),undefined)
  j.relics.exchange('conduit',serial,'recover')
  assert.equal(planEscort(b,{slot,serial}),undefined)
  j.relics.exchange('conduit',serial,'lend')
  const escort=planEscort(b,{slot,serial})!
  assert.equal(new Set(escort.guards).size,4)
  const c=startConvoy(b,{from:0,town:1,cargo:'steel'},h,escort)
  assert.equal(b.teams[0].squads[u.group-1]?.captain,slot)
  assert.equal(planEscort(b,{slot,serial}),undefined)
  finishConvoy(b,c,true)
  finishConvoy(b,c,true)
  assert.equal(row(slot)[7],1)
  assert.ok(serviceProfile(frame(),row(slot)).lines.join(' ').includes(say('Convoys led home 1','带队护航成功 1 次')))
})

test('A rescued companion can be reviewed, appointed, and recalled with their battlefield rank intact',()=>{
  const {j,f,h,b,town,claim,frame,row}=world()
  assert.ok(f.roadsfolk!.fellowship.enlist(h,'Aldric'))
  const c=f.view.fellowship![0],slot=c.index
  Object.assign(f.view.rescue!,{phase:'company',names:[c.name]})
  const profile=()=>serviceProfile(frame(),row(slot))
  assert.ok(profile().lines[0].includes(say('Rescued guard','获救护卫')))
  assert.equal(profile().appointment,undefined)
  f.roadsfolk!.fellowship.victory(b.wild.roamer('raider',h,50),true)
  assert.equal(c.rank,1)
  claim()
  assert.equal(profile().appointment?.town,town.id)
  assert.equal(profile().appointment?.slot,slot)
  assert.ok(j.banners!.order({action:'captain',town:town.id,slot}))
  assert.equal(profile().appointment?.slot,-1)
  assert.ok(j.banners!.order({action:'captain',town:town.id,slot:-1}))
  assert.equal(c.rank,1)
  assert.equal(row(slot)[6],1)
})

test('Rescue entries follow the wagon apprentice and a specialist from settlement to actual work',()=>{
  const {g,b,j,h,town,frame,claim}=world()
  assert.deepEqual(rescueStories(frame()),[])
  const mira=j.heart.mira
  Object.assign(mira,{rescued:0,stage:'apprentice',lessons:1})
  assert.ok(rescueStories(frame())[0].includes('1/2'))
  mira.trained=5
  assert.ok(!rescueStories(frame())[0].includes('1/2'))
  const target=j.view.people!.specialists[0],field=j.wealth.riches.fields[target.field]
  Object.assign(h,{x:field.x,y:field.y})
  b.survey[0].refresh(b,0)
  j.opening!.estate={pack:{[field.good]:1},serial:0,farms:[],rocks:{}}
  assert.ok(peopleOrder(b,{action:'free',specialist:0,serial:0}))
  assert.match(rescueStories(frame())[1],/Sora.*F/)
  claim()
  Object.assign(h,{x:town.x,y:town.y})
  assert.ok(peopleOrder(b,{action:'welcome',specialist:0,town:town.id,serial:1}))
  h.hp-=45
  for(let i=0;i<6;i++){g.tick+=60;advancePeople(b)}
  assert.match(rescueStories(frame())[1],/Sora.*\+32/)
})

for(const kingdoms of [undefined,'peace','war'] as const)test('Soldier service is private to each seat in '+(kingdoms??'shared play'),()=>{
  const {g,b,j,frame}=world({expedition:true,kingdoms})
  for(let i=0;i<6;i++)g.advance()
  for(const seat of [0,1] as const)g.asCaptain(seat,()=>{
    assert.deepEqual(frame().basin!.journey!.service,[])
    assert.ok(j.join(g.heroes[0],seat?'archer':'shield'))
  })
  for(const seat of [0,1] as const)g.asCaptain(seat,()=>{
    const rows=frame().basin!.journey!.service!
    assert.equal(rows.length,1)
    for(const [slot] of rows)assert.equal(b.units(0)[slot].captain,seat)
  })
})

test('Failed shipments and replacements never earn the former leader’s service credit',()=>{
  for(const lost of [true,false]){
    const {b,j,h,claim}=world()
    claim()
    for(let i=0;i<3;i++)assert.ok(j.join(h,'warrior'))
    const u=b.units(0).find(u=>u.hp)!
    u.merit=10
    j.treasures.award('harvest',h)
    j.relics.exchange('harvest',u.serial,'lend')
    const plan=planEscort(b,{slot:u.slot,serial:u.serial})!
    const c=startConvoy(b,{from:0,town:1,cargo:'steel'},h,plan)
    if(!lost){
      const group=u.group
      b.arrive(u,u.slot,h)
      u.group=group
    }
    finishConvoy(b,c,!lost)
    assert.equal(u.escorts,undefined)
  }
})

test('An injured guard retains victories and completed escorts when returning',()=>{
  const {g,b,f,h,frame,row}=world()
  Object.assign(f.view.rescue!,{phase:'waiting',x:h.x,y:h.y})
  assert.ok(f.roadsfolk!.acceptEscort())
  const c=f.view.fellowship![0],u=b.units(0)[c.index]
  u.victories=3
  u.escorts=2
  const id=serviceId(row(u.slot))
  g.tick=120
  g.fallen(Object.assign(u,{hp:0}))
  f.roadsfolk!.fellowship.advance()
  assert.equal(watchedSoldier(frame(),id)?.point,undefined)
  g.tick=c.down
  f.roadsfolk!.fellowship.advance()
  assert.ok(watchedSoldier(frame(),id)?.point)
  assert.equal(row(u.slot)[6],3)
  assert.equal(row(u.slot)[7],2)
})
