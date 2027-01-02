import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan,type Scenario } from '../src/game/content'
import { Button,neutral } from '../src/game/model'
import { openPass,passOrder } from '../src/game/mountainPass'
import { deployTrial } from '../src/game/warTrial'
import { pack,unpackSolo } from '../src/game/wire'
import { SITES } from '../src/game/passRegion'
import { passAction,passGoal } from '../src/game/passBattle'

function start(trial:'pass'|'frosthaven'|'letters'|'frozen'='pass'){
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  const save=new CampaignSave(g,scenario,trial)
  deployTrial(g,trial)
  const b=g.basin!,j=b.journey!
  return {g,b,j,save,s:j.pass!}
}
function run(g:Battle,n:number){
  for(let i=0;i<n;i++)g.advance()
}

test('Only Skadi’s detached guards march before the horn. Siege equipment and militia stay behind on retreat',async()=>{
  const {g,b,s,save}=start('frozen')
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  const p=s.expedition!,siege=p.siege!,regulars=p.troops.length
  assert.ok(regulars>=80&&!p.troops.some(t=>t.name==='Mara'||t.name==='Aldric'))
  const defenders=p.foes.filter(f=>f.site==='gate')
  assert.equal(defenders.length,121)
  assert.equal(siege.heart,0)
  assert.ok(passOrder(b,'tova')&&passOrder(b,'ram'))
  assert.equal(passGoal(p),'mine')
  assert.ok(passOrder(b,'route')&&passOrder(b,'mortar'))
  assert.equal(p.troops.length,regulars+24)
  assert.equal(siege.heart,1)
  assert.equal(passGoal(p),'ridge')
  Object.assign(p.hero,SITES.ridge)
  assert.equal(passAction(p),undefined)
  for(const f of p.foes)if(f.site==='ridge')f.hp=0
  assert.equal(passAction(p),'ridge')
  const use=()=>{g.inputs[0]={...neutral(),interact:true};g.advance(true);g.inputs[0]=neutral()}
  use()
  assert.ok(siege.ridge&&siege.engine?.kind==='mortar')
  assert.equal(siege.heart,2)
  assert.equal(passGoal(p),'line')
  Object.assign(p.hero,SITES.line)
  run(g,180)
  assert.ok(defenders.some(f=>f.detached&&f.y!==f.home.y))
  assert.ok(defenders.every(f=>f.detached||f.hp===f.max&&f.x===f.home.x&&f.y===f.home.y))
  assert.equal(passAction(p),'line')
  use()
  assert.equal(passGoal(p),'gate')
  run(g,150)
  assert.equal(siege.command?.train?.phase,'moving')
  assert.ok(!p.warnings.some(w=>w.source==='gate'))
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const home=resumed.battle.basin!,pass=home.journey!.pass!,q=pass.expedition!
  assert.deepEqual(q.siege,siege)
  assert.equal(q.troops.filter(t=>t.local).length,24)
  assert.ok(passOrder(home,'route'))
  assert.equal(passOrder(home,'ram'),false)
  assert.ok(passOrder(home,'resume'))
  run(resumed.battle,5)
  assert.ok(passOrder(home,'withdraw')&&passOrder(home,'return'))
  assert.equal(pass.log?.took,regulars)
  assert.equal(pass.log?.siege?.built,'mortar')
  assert.ok(passOrder(home,'finish')&&passOrder(home,'prepare')&&passOrder(home,'field'))
  const retry=pass.expedition!
  assert.ok(retry.siege?.ridge&&retry.siege.engine?.kind==='mortar')
  assert.equal(retry.siege.started,undefined)
  assert.equal(retry.troops.filter(t=>t.local).length,24)
  assert.equal(retry.foes.filter(f=>f.marshal&&f.hp).length,1)
  assert.equal(passGoal(retry),'line')
})

test('An immediate assault skips the engine. Both Skadi and the gate guard the Forgemaster',()=>{
  const {g,b,s}=start('frozen')
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field')&&passOrder(b,'tova')&&passOrder(b,'assault'))
  const p=s.expedition!,siege=p.siege!
  Object.assign(p.hero,SITES.line)
  g.inputs[0].interact=true
  g.advance(true)
  assert.ok(siege.started&&siege.heart===2&&!siege.engine)
  Object.assign(p.hero,p.boss)
  siege.breach=p.tick
  assert.equal(passAction(p),undefined)
  siege.fallen=p.tick
  delete siege.breach
  assert.equal(passAction(p),undefined)
  siege.breach=p.tick
  assert.equal(passAction(p),'boss')
})

test('A beacon links the watch to the lodge. The letters and the people survive a mid-crisis save and a return',async()=>{
  const {g,b,s,save,j}=start('letters')
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  const p=s.expedition!
  assert.equal(p.troops.length,22)
  run(g,60*10)
  assert.equal(!!s.duty,false)
  p.outpost=true
  run(g,60*4)
  assert.equal(s.duty?.name,'Mara')
  assert.ok(passOrder(b,'news'))
  const now=g.tick
  run(g,60*3)
  assert.equal(g.tick,now)
  assert.ok(passOrder(b,'resume'))
  const red=b.frontier!.towns[0],prior=red.life!.defenses
  const guards=j.banners!.posts.find(q=>q.town===0)!.slots
  const merit=guards.map(i=>b.units(0)[i].merit)
  run(g,60*13)
  const first=s.letters![0]
  assert.equal(first.name,'Mara')
  assert.ok(first.win&&!first.read&&first.people===6)
  assert.equal(first.guards,guards.length)
  assert.deepEqual(guards.map(i=>b.units(0)[i].merit),merit.map(n=>n+2))
  assert.equal(red.life!.defenses,prior+1)
  assert.equal(s.duty?.name,'Aldric')
  assert.ok(passOrder(b,'news')&&first.read)
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resumed.battle,home=game.basin!,pass=home.journey!.pass!,q=pass.expedition!
  assert.equal(pass.reading,0)
  assert.equal(pass.duty?.name,'Aldric')
  assert.ok(passOrder(home,'resume'))
  const ash=home.frontier!.towns[1],priorRefugees=ash.life!.refugees
  q.village=q.pen=q.bridge=true
  run(game,60*46)
  assert.equal(q.support?.phase,'march')
  assert.ok(q.support.eta>0)
  assert.equal(pass.letters!.length,1)
  const pop=ash.population
  run(game,60*2)
  const [,second]=pass.letters!
  assert.ok(second.win&&!second.read)
  assert.equal(second.name,'Aldric')
  assert.equal(second.pupil,'Mira')
  assert.equal(ash.population,pop+6)
  assert.equal(ash.life!.refugees,priorRefugees+6)
  assert.ok(ash.life!.history.some(e=>e.event==='passShelter'&&e.name==='Aldric'))
  assert.ok(q.support!.crew.every(u=>!home.journey!.banners!.homeSlots.includes(u.slot)))
  assert.ok(passOrder(home,'news')&&second.read)
  assert.equal(pass.reading,1)
  assert.ok(passOrder(home,{letter:0})&&passOrder(home,'resume'))
  assert.ok(passOrder(home,'withdraw')&&passOrder(home,'return'))
  assert.ok(passOrder(home,{letter:1})&&passOrder(home,'resume'))
  assert.equal(pass.panel,'home')
  assert.ok(passOrder(home,'finish'))
  assert.equal(passOrder(home,{letter:1}),false)
  Object.assign(game.heroes[0],second.site)
  assert.ok(passOrder(home,{letter:1}))
  assert.equal(pass.panel,'archive')
  assert.ok(passOrder(home,'resume'))
  Object.assign(game.heroes[0],pass.gate)
  assert.ok(passOrder(home,'prepare')&&passOrder(home,'field'))
  run(game,60*70)
  assert.equal(pass.letters!.length,2)
  assert.equal(ash.life!.refugees,priorRefugees+6)
})

test('An empty watch loses carts, never its town. A retreat settles the survivors without a reply',()=>{
  const {g,b,s}=start('letters')
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'all'))
  const p=s.expedition!,red=b.frontier!.towns[0]
  p.outpost=true
  run(g,60*17)
  const l=s.letters![0]
  assert.equal(l.role,'resident')
  assert.equal(l.guards,0)
  assert.ok(!l.win&&l.loss>0&&!l.read)
  assert.equal(red.owner,0)
  assert.equal(l.people,3)
  assert.ok(passOrder(b,'withdraw')&&passOrder(b,'return'))
  assert.equal(s.letters![1].role,'resident')
  assert.equal(s.letters![1].people,3)
  assert.equal(s.duty,undefined)
  assert.equal(s.letters!.length,2)
  assert.ok(s.letters!.every(q=>!q.read))
})

test('A trained successor can shelter travelers without a captain, even in a one-town kingdom',()=>{
  const {g,b,s,j}=start('letters')
  const ash=b.frontier!.towns[1],red=b.frontier!.towns[0]
  j.stewardService!.established(ash)
  assert.equal(j.memory?.successor,'Mira')
  red.owner=-1
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'all'))
  s.expedition!.outpost=true
  run(g,60*65)
  assert.equal(s.letters![0].town,1)
  const shelter=s.letters![1]
  assert.equal(shelter.town,1)
  assert.equal(shelter.role,'successor')
  assert.equal(shelter.name,'Mira')
  assert.notDeepEqual(shelter.site,s.letters![0].site)
})

test('The column crosses the saved road exactly once and its medicine cannot restore the dead',async()=>{
  const {g,b,s,save}=start('frosthaven')
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  const p=s.expedition!
  const n=p.troops.length
  p.foes=p.foes.filter(f=>f.site==='west'||f.site==='east')
  p.outpost=p.village=p.pen=true
  run(g,60)
  assert.equal(!!p.support,false,'no relief across an occupied bridge')
  p.bridge=true
  run(g,400)
  const wagon=p.support!
  assert.equal(wagon.phase,'march')
  assert.equal(wagon.speed,Math.min(...wagon.crew.map(q=>b.units(0)[q.slot].speed)))
  assert.equal(wagon.town,1)
  assert.ok(wagon.medicine&&wagon.crew.length)
  const post=b.journey!.banners!.posts.find(q=>q.town===1)!
  assert.ok(post.stationed-wagon.crew.length>=post.guards)
  assert.ok(wagon.crew.every(q=>post.slots.includes(q.slot)&&q.slot!==post.captainSlot))
  assert.equal(p.troops.length,n)
  assert.ok(passOrder(b,'news'))
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resumed.battle,home=game.basin!,pass=home.journey!.pass!,q=pass.expedition!
  assert.deepEqual(q.support,wagon)
  assert.ok(passOrder(home,'resume'))
  run(game,60*(wagon.eta-1))
  assert.equal(q.support?.phase,'march')
  run(game,60*2)
  assert.equal(q.support?.phase,'arrived')
  assert.ok(q.troops.slice(n).every(u=>u.speed===home.units(0)[u.slot].speed))
  assert.equal(q.troops.length,n+wagon.crew.length)
  assert.equal(pass.lineup!.length,new Set(q.troops.map(r=>r.slot)).size)
  const lost=q.troops[n],hurt=q.troops[n+1]
  lost.hp=0
  hurt.hp=1
  assert.ok(passOrder(home,'medicine'))
  assert.equal(lost.hp,0)
  assert.equal(hurt.hp,1+Math.ceil(hurt.max*.45))
  assert.equal(passOrder(home,'medicine'),false)
  const {save:final}=await CampaignSave.read(await resumed.write({intel:{},feed:{}}))
  const world=final.battle.basin!
  assert.equal(passOrder(world,'medicine'),false)
  assert.ok(passOrder(world,'withdraw')&&passOrder(world,'return'))
  assert.equal(world.units(0)[lost.slot].hp,0)
  assert.equal(world.units(0)[hurt.slot].hp,hurt.hp)
  assert.equal(world.journey!.pass!.log!.aid!.count,wagon.crew.length)
  assert.equal(world.journey!.pass!.log!.returned,q.troops.length-1)
  assert.ok(passOrder(world,'finish')&&passOrder(world,'prepare')&&passOrder(world,'field'))
  const retry=world.journey!.pass!.expedition!
  assert.ok(retry.village&&retry.pen&&retry.bridge&&retry.outpost)
  assert.ok(!retry.foes.some(u=>u.site==='village'))
  assert.equal(retry.hero.x,SITES.village.x)
  assert.ok(!retry.troops.some(u=>u.slot===lost.slot))
})

test('A one-time request respects the watch and keeps standing orders. Withdrawal en route does not count extra soldiers',()=>{
  const {g,b,s,j}=start('frosthaven')
  const a=j.banners!
  a.order({action:'home'})
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'friends'))
  const p=s.expedition!
  p.outpost=p.bridge=p.village=p.pen=true
  run(g,30)
  assert.equal(s.delay,'home')
  assert.ok(!p.support)
  assert.ok(passOrder(b,'news')&&passOrder(b,'request'))
  run(g,50)
  const slots=s.expedition!.support!.crew.map(u=>u.slot)
  assert.ok(slots.length>0)
  assert.equal(passOrder(b,'request'),false)
  assert.ok(passOrder(b,'withdraw')&&passOrder(b,'return'))
  assert.equal(a.mode,'party')
  assert.equal(s.log!.returned,p.troops.length)
  assert.ok(!s.log!.aid)
  assert.ok(slots.every(i=>a.stationed(b.units(0)[i])&&a.homeSlots.includes(i)))
})

test('A captain on expedition never teaches while new classes assemble at home',()=>{
  const {g,b,s,j}=start('frosthaven')
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'all'))
  const p=s.expedition!
  p.outpost=p.bridge=p.village=p.pen=true
  run(g,210)
  assert.equal(s.delay,'watch')
  assert.ok(!p.support)
  run(g,60*100)
  assert.equal(j.stewards![0].state,'away')
  assert.equal(j.stewards![0].stage,2)
  assert.ok(!p.support,'the first replacements must guard the empty towns')
  assert.equal(s.delay,'watch')
})

test('An existing kingdom discovers the pass. The expedition needs a visit and explicitly chooses its soldiers',async()=>{
  const {g,b,j,save}=start()
  delete j.pass
  const bytes=await save.write({intel:{},feed:{}})
  const loaded=(await CampaignSave.read(bytes)).save.battle
  const home=loaded.basin!
  assert.ok(!home.journey?.pass)
  run(loaded,6)
  assert.ok(home.journey?.pass)
  openPass(b)
  const h=g.heroes[0],where={x:h.x,y:h.y}
  h.x+=800
  assert.equal(passOrder(b,'prepare'),false)
  Object.assign(h,where)
  assert.ok(passOrder(b,'prepare'))
  const tick=g.tick
  run(g,60)
  assert.equal(g.tick,tick)
  assert.ok(passOrder(b,'cancel'))
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'friends'))
  assert.deepEqual(j.pass!.expedition!.troops.map(u=>u.name),['Mara'])
  assert.ok(!passOrder(b,'return'))
  assert.ok(passOrder(b,'withdraw')&&passOrder(b,'return'))
  assert.ok(!passOrder(b,{forge:0}))
  assert.ok(passOrder(b,'finish'))
})

test('The home clock, captain, residents and soldiers survive a save and an interrupted expedition',async()=>{
  const {g,b,s,save}=start()
  const departure=g.tick
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  const p=s.expedition!
  const casualty=p.troops.find(u=>!u.name)!
  const companion=p.troops.find(u=>u.name)!
  casualty.hp=companion.hp=0
  g.inputs[0].order='hold'
  run(g,60*32)
  assert.equal(g.tick-departure,60*16)
  assert.ok(passOrder(b,'news'))
  run(g,120)
  assert.equal(p.tick,60*32)
  const data=await save.write({intel:{},feed:{}})
  const game=(await CampaignSave.read(data)).save.battle,next=game.basin!,pass=next.journey!.pass!
  assert.deepEqual(unpackSolo(pack(game)).basin!.journey!.pass,unpackSolo(pack(g)).basin!.journey!.pass)
  assert.ok(passOrder(next,'resume'))
  run(game,60*63)
  assert.equal(pass.expedition!.order,'hold')
  assert.equal(game.tick-departure,60*47+30)
  assert.ok(passOrder(next,'withdraw')&&passOrder(next,'return'))
  const log=pass.log!
  assert.ok(log.after.some(t=>t.recruits>log.before.find(q=>q.town===t.town)!.recruits))
  assert.equal(log.after.find(t=>t.town===1)!.stage,3)
  assert.equal(log.after.find(t=>t.town===0)!.projects[0].left,0)
  assert.equal(log.took-log.returned,1)
  assert.equal(next.units(0)[casualty.slot].hp,0)
  assert.equal(next.units(0)[companion.slot].hp,1)
  assert.ok(passOrder(next,'finish'))
  run(game,12)
  assert.equal(next.teams[0].signals.recent,0,'homecoming must not count as a battle at the gate')
  assert.ok(passOrder(next,'prepare')&&passOrder(next,'field'))
  assert.ok(!pass.expedition!.troops.some(u=>u.slot===casualty.slot))
})

test('Taking the captain suspends lessons until his posting resumes. Defeat grants no forge',()=>{
  const {g,b,j,s}=start()
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'all'))
  const p=s.expedition!
  const captain=p.troops.find(u=>u.name==='Aldric')!
  assert.ok(captain)
  run(g,60*74)
  assert.equal(j.stewards![0].stage,2)
  assert.equal(j.stewards![0].state,'away')
  p.hero.hp=0
  run(g,1)
  assert.equal(p.outcome,'lost')
  assert.ok(passOrder(b,'return')&&passOrder(b,'finish'))
  assert.ok(!s.charged&&!s.forge)
  assert.ok(j.banners!.stationed(b.units(0)[captain.slot]))
  assert.equal(g.outcome,null)
})

test('Forgeheart charges on a timed guard, fires once and keeps its forge and smith across a save',async()=>{
  const {g,b,s,save}=start()
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  s.expedition!.outcome='won'
  s.expedition!.village=true
  const deeds=b.teams[0].renown
  assert.ok(passOrder(b,'return')&&passOrder(b,{forge:1}))
  assert.equal(b.teams[0].renown,deeds+1)
  assert.ok(s.charged)
  g.input(0,{...neutral(),press:Button.attack})
  run(g,28)
  assert.equal(s.charged,false)
  const h=g.heroes[0]
  Object.assign(h,{act:'block',dir:0,time:.01,parry:0,invuln:0})
  assert.equal(g.hitHero(h,{x:h.x+20,y:h.y},21,0,'chop'),'parry')
  assert.ok(s.charged)
  const {save:again}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const home=again.battle.basin!
  assert.ok(home.journey!.pass!.charged)
  assert.equal(home.journey!.pass!.forge!.town,1)
  assert.ok(home.frontier!.settlements[1].life.history.some(e=>e.name==='Tova'))
  assert.ok(!passOrder(home,'prepare'))
})
