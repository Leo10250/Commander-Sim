import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { SITE_RADIUS } from '../src/game/map'
import { dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function campaign(){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),save=new CampaignSave(g,scenario,'apprentices')
  deployTrial(g,'apprentices')
  const b=g.basin!,a=b.journey!.banners!,units=b.units(0),towns=b.frontier!.towns
  const post=(id=1)=>a.view!.posts.find(p=>p.town===id)!
  return {g,b,a,units,towns,post,save}
}

test('A custom watch survives mobilization and saves, without manufacturing troops or counting a march as defense',async()=>{
  const {g,a,units,towns,post,save}=campaign()
  const old=units.filter(u=>u.hp).map(u=>u.serial)
  assert.equal(post().minimum,1)
  assert.ok(a.order({action:'garrison',town:1,count:3}))
  assert.ok(a.order({action:'call'}))
  assert.equal(post().stationed,3)
  assert.equal(post().guards,3)
  const home=towns[1]
  for(const i of post().slots)if(a.stationed(units[i]))Object.assign(units[i],{x:home.x+620,y:home.y})
  a.refresh()
  assert.equal(post().returning?.count,3)
  assert.equal(post().atFlag??0,0)
  for(let tick=0;tick<325;tick++)g.advance()
  assert.ok(post().returning?.count,'a garrison cannot sprint home on a summons')
  for(let tick=0;tick<440;tick++)g.advance()
  assert.equal(post().returning,undefined)
  assert.ok(post().atFlag!>=2)
  assert.ok(post().slots.filter(i=>a.stationed(units[i])).every(i=>dist2(units[i],home)<=SITE_RADIUS**2))
  assert.ok(a.order({action:'all'}))
  assert.equal(post().stationed,0)
  assert.ok(a.order({action:'call'}))
  assert.equal(post().stationed,3)
  assert.deepEqual(units.filter(u=>u.hp).map(u=>u.serial),old)
  const restored=(await CampaignSave.read(await save.write({intel:{},feed:{}}))).save.battle
  const army=restored.basin!.journey!.banners!
  army.refresh()
  assert.equal(unpackSolo(pack(restored)).basin!.journey!.banners!.posts.find(p=>p.town===1)!.minimum,3)
  assert.ok(army.order({action:'garrison',town:1,count:'auto'}))
  assert.ok(army.order({action:'call'}))
  assert.equal(army.posts.find(p=>p.town===1)!.stationed,1)
})

test('A wild outpost can take free field soldiers and releases them on Auto',()=>{
  const {b,a,post,units,towns}=campaign()
  const wild=towns.find(t=>t.wild>=0&&!t.orcs&&t.owner!==0)!
  wild.owner=b.wilderness[wild.wild].owner=0
  b.wilderness[wild.wild].guards=0
  assert.ok(b.journey!.join(wild,'pike'))
  a.refresh()
  const before=a.party
  assert.ok(post(wild.id).capacity!>0)
  assert.ok(a.order({action:'garrison',town:wild.id,count:1}))
  const watch=units[post(wild.id).slots[0]]
  assert.ok(a.stationed(watch))
  assert.ok(dist2(a.target(watch)!,wild)<118**2)
  assert.equal(a.party,before-1)
  assert.ok(a.order({action:'garrison',town:wild.id,count:'auto'}))
  assert.ok(!a.posted(watch))
  assert.equal(a.party,before)
})

test('A planned watch survives a save and keeps the next real class even with no soldiers free',async()=>{
  const {a,post,units,save}=campaign()
  const capacity=post().capacity!,target=capacity+6
  const living=units.filter(u=>u.hp).map(u=>u.serial)
  assert.ok(a.order({action:'garrison',town:1,count:target}))
  assert.equal(post().minimum,target)
  assert.equal(post().stationed,capacity)
  assert.equal(post().guards,capacity)
  assert.deepEqual(units.filter(u=>u.hp).map(u=>u.serial),living)
  assert.ok(a.order({action:'call'}))
  assert.equal(post().stationed,capacity)
  const restored=(await CampaignSave.read(await save.write({intel:{},feed:{}}))).save.battle
  const army=restored.basin!.journey!.banners!
  const watch=()=>army.view!.posts.find(p=>p.town===1)!
  army.refresh()
  assert.equal(watch().minimum,target)
  const seconds=watch().seconds
  assert.ok(seconds>0&&!watch().paused)
  const old=watch().slots.slice()
  for(let i=0;i<(seconds+2)*60&&watch().slots.length===old.length;i++)restored.advance()
  const batch=watch().slots.filter(i=>!old.includes(i))
  assert.ok(batch.length>0)
  assert.ok(batch.every(i=>army.stationed(restored.basin!.units(0)[i])))
  assert.ok(army.order({action:'call'}))
  assert.equal(watch().guards,capacity+batch.length)
  assert.equal(watch().minimum,target)
})

test('Only free soldiers fill a planned vacancy, with an actual return march and no recruitment during total mobilization',()=>{
  const {g,b,a,towns,post,units}=campaign()
  const n=post().capacity!,j=b.journey!
  const home=towns[1],other=towns[0]
  assert.ok(a.order({action:'garrison',town:1,count:n+4}))
  const before=post(0).slots.slice()
  const join=()=>{
    const slot=b.teams[0].muster!.entered
    assert.ok(j.join(other,'pike'))
    return units[slot]
  }
  const ordered=join(),recruit=join()
  a.tactics.holdAt(ordered,other)
  const advance=()=>{for(let i=0;i<60;i++)g.advance()}
  advance()
  assert.deepEqual(post(0).slots,before)
  assert.equal(a.tactics.directive(ordered),'hold')
  assert.ok(!a.posted(ordered))
  assert.ok(a.stationed(recruit))
  assert.ok(post().slots.includes(recruit.slot))
  assert.equal(post().guards,n+1)
  assert.equal(post().returning?.count,1)
  assert.ok(dist2(recruit,home)>SITE_RADIUS**2)
  assert.ok(a.order({action:'all'}))
  const late=join()
  advance()
  assert.equal(post().stationed,0)
  assert.ok(!a.posted(late))
  assert.ok(a.order({action:'home'}))
  advance()
  assert.ok(a.stationed(late))
  assert.equal(post().minimum,n+4)
  assert.ok(a.order({action:'garrison',town:1,count:'auto'}))
  advance()
  assert.ok(!a.posted(recruit)&&!a.posted(late))
  assert.equal(post().manual,false)
})

test('A new free recruit fills only the nearer of two outstanding requests',()=>{
  const {b,a,g,towns,post,units}=campaign()
  const j=b.journey!
  for(const town of [1,0])assert.ok(a.order({action:'garrison',town,count:30}))
  const count=post(1).stationed,other=post(0).stationed,slot=b.teams[0].muster!.entered
  assert.ok(j.join(towns[0],'archer'))
  g.tick+=60-g.tick%60
  a.advance()
  assert.equal(post(1).stationed,count)
  assert.equal(post(0).stationed,other+1)
  assert.ok(post(0).slots.includes(slot)&&!post(1).slots.includes(slot)&&a.stationed(units[slot]))
  assert.equal(post(0).guards,other+1)
})

test('A guest can reserve future soldiers in a shared town without taking a single host recruit',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  for(let i=0;i<6;i++)g.advance()
  const b=g.basin!,j=b.journey!,a=j.banners!,town=b.frontier!.towns[1],units=b.units(0)
  assert.ok(!units.some(u=>u.hp),'the two players have not recruited anyone yet')
  town.owner=b.sites[town.site].owner=0
  const local=()=>a.view!.posts.find(p=>p.town===town.id)!
  g.asCaptain(1,()=>assert.ok(a.order({action:'garrison',town:town.id,count:20})))
  assert.equal(g.asCaptain(1,()=>local().capacity),0)
  assert.equal(g.asCaptain(1,()=>local().minimum),20)
  assert.equal(local().manual,false)
  const draft=(id:0|1)=>g.asCaptain(id,()=>{
    const slot=b.teams[0].muster!.entered
    assert.ok(j.join(town,'shield'))
    const u=units[slot]
    assert.equal(u.captain,id)
    return u
  })
  const host=draft(0),guest=draft(1)
  g.tick+=60-g.tick%60
  a.advance()
  assert.ok(!a.posted(host))
  assert.ok(a.stationed(guest))
  assert.ok(!local().slots.includes(guest.slot))
  g.asCaptain(1,()=>{
    assert.equal(local().minimum,20)
    assert.ok(local().slots.includes(guest.slot))
    assert.ok(local().slots.every(i=>units[i].captain===1))
    assert.ok(a.order({action:'garrison',town:town.id,count:'auto'}))
    assert.ok(!a.posted(guest))
  })
})

test('Realms authenticate relative adjustments and bound targets by roster size, not current strength',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms:'war',
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,a=j.banners!,t=b.frontier!.towns[12]
  for(let i=0;i<6;i++)g.advance()
  Object.assign(g.captain(1),{x:t.x,y:t.y})
  const command=(count:unknown,town=t.id)=>guestOrder({type:'field',round:1,order:{banners:{action:'garrison',town,count}}},g)
  for(const value of ['more','less','auto',0,1,300])assert.ok(command(value))
  for(const bad of [-1,1.5,Infinity,301,9999,'2','many',null])assert.ok(!command(bad))
  assert.ok(!command(1,-1))
  g.asCaptain(1,()=>{
    assert.ok(j.found(-1))
    a.refresh()
    assert.ok(!a.order({action:'garrison',town:t.id,count:9999}))
    assert.ok(a.order({action:'garrison',town:t.id,count:300}))
    assert.ok(a.order({action:'garrison',town:t.id,count:'more'}))
    assert.equal(a.view!.posts.find(p=>p.town===t.id)?.minimum,300)
    assert.ok(a.order({action:'garrison',town:t.id,count:'less'}))
    assert.equal(a.view!.posts.find(p=>p.town===t.id)?.minimum,299)
    assert.ok(a.order({action:'garrison',town:t.id,count:1}))
    assert.equal(a.view!.posts.find(p=>p.town===t.id)?.minimum,1)
    assert.ok(a.view!.homeSlots!.every(i=>b.units(0)[i].captain===1))
  })
  assert.ok(!a.order({action:'garrison',town:t.id,count:0}))
  assert.ok(!a.view!.posts.some(p=>p.town===t.id))
  assert.ok(!b.units(0).some(u=>u.captain===0&&a.stationed(u)))
})

test('Barracks wardens stop a takeover, fight the attackers and can be killed by a real assault',()=>{
  const {g,b,towns,units}=campaign()
  const t=towns[1],site=b.sites[t.site],folk=b.frontier!.roadsfolk!
  const outside={x:t.x-500,y:t.y}
  for(const u of units)if(u.hp)Object.assign(u,outside)
  Object.assign(g.heroes[0],outside)
  const enemy=b.units(1).filter(u=>u.hp)
  assert.ok(enemy.length)
  for(const [i,u] of enemy.entries())Object.assign(u,{x:t.x+25+i*4,y:t.y,wait:0,guard:false,group:0})
  g.army.refreshRoster(b)
  const attackers=enemy.reduce((n,u)=>n+u.hp,0)
  folk.postWardens(t,t,1)
  const guard=b.frontier!.view.folk!.find(u=>u.posted&&u.home===1)!
  assert.ok(guard)
  const hp=guard.hp
  const hold=(n:number)=>{
    for(let i=0;i<n;i++){
      g.tick+=6-g.tick%6
      b.land.update()
    }
  }
  hold(65)
  assert.equal(site.owner,0)
  assert.equal(site.progress,0)
  folk.advance()
  assert.ok(enemy.reduce((n,u)=>n+u.hp,0)<attackers)
  Object.assign(g.heroes[1],{x:t.x+12,y:t.y,dir:0})
  b.fight.strike(g.heroes[1],'light',10)
  assert.ok(guard.hp<hp)
  const works=b.journey!.opening!.construction
  works.projects.push({x:t.x+200,y:t.y,town:1,start:0,done:0,kind:'infirmary'})
  const wounded=guard.hp
  works.advance()
  assert.ok(guard.hp>wounded)
  for(let i=0;i<16&&guard.hp;i++)b.fight.strike(g.heroes[1],'heavy',10)
  assert.equal(guard.hp,0)
  works.projects.push({x:t.x+180,y:t.y,town:1,start:0,done:0,kind:'barracks'},
    {x:t.x+210,y:t.y,town:1,start:0,done:0,kind:'tower'})
  hold(61)
  assert.equal(site.owner,0)
  assert.ok(site.progress>.3&&site.progress<.7)
  hold(65)
  assert.equal(site.owner,1)
})

test('Only a hostile captain can attack a posted warden or be targeted by one',()=>{
  for(const kingdoms of ['peace','war'] as const){
    const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
      plans:[defaultPlan(),defaultPlan()]},true)
    const b=g.basin!,t=b.frontier!.towns[12],guest=g.captain(1),host=g.captain(0)
    for(let i=0;i<6;i++)g.advance()
    Object.assign(guest,{x:t.x,y:t.y})
    g.asCaptain(1,()=>assert.ok(b.journey!.found(-1)))
    Object.assign(guest,{x:t.x-520,y:t.y})
    Object.assign(host,{x:t.x+4,y:t.y,dir:0,invuln:0})
    const folk=b.frontier!.roadsfolk!
    folk.postWardens(t,t,1)
    const guard=b.frontier!.view.folk!.find(v=>v.posted&&v.home===t.id)!
    const before=host.hp
    b.fight.strike(host,'light',20)
    assert.equal(guard.hp<guard.max,kingdoms==='war')
    folk.advance()
    assert.equal(host.hp<before,kingdoms==='war')
    assert.ok(!b.realms!.canClaim(t))
  }
})

test('Changing the camp watch cannot recall the other commander’s mobilized troops',()=>{
  const g=withEscorts(new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true))
  const b=g.basin!,j=b.journey!,a=j.banners!,u=b.units(0)
  j.founded=true
  a.post(u[0],-1)
  a.post(u[2],-1)
  assert.ok(a.order({action:'all'}))
  g.asCaptain(1,()=>{
    assert.ok(a.order({action:'all'}))
    a.setCampWatch()
    assert.ok(a.stationed(u[2]))
  })
  assert.ok(!a.stationed(u[0]))
  assert.ok(a.all)
})
