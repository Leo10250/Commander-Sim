import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { updateSquads } from '../src/game/squads'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function kingdom(){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s,'apprentices')
  const b=g.basin!,j=b.journey!,army=j.banners!,units=b.units(0),h=g.heroes[0]
  assert.equal(army.mode,'party')
  deployTrial(g,'apprentices')
  const [red,ash]=b.frontier!.towns
  const post=(id=ash.id)=>army.posts.find(p=>p.town===id)!
  function add(id=ash.id){
    assert.ok(j.join(b.frontier!.towns[id],'shield'))
    army.post(units[b.teams[0].muster!.entered-1],id)
    army.refresh()
  }
  // Freeze travel and combat to inspect the very tick a post changes orders.
  function seconds(n:number){
    for(let i=0;i<n;i++){g.tick+=60-g.tick%60;army.advance()}
  }
  return {g,b,h,army,units,red,ash,post,seconds,save,add,j}
}

test('A normal defense enables grouped, physical departures without a fresh call for each class',()=>{
  const {g,army,units,post,seconds,add,j}=kingdom()
  assert.equal(army.mode,'lead')
  const before=()=>units.filter(u=>u.hp).map(u=>[u.serial,u.x,u.y,u.hp])
  const initial=before()
  assert.equal(post().reason,'gathering')
  seconds(11)
  assert.equal(post().stationed,4)
  seconds(2)
  assert.deepEqual(before(),initial)
  assert.equal(post().stationed,1)
  assert.equal(post().joined+post().marching,3)
  assert.equal(post(-1).stationed,2)
  const view=unpackSolo(pack(g)).basin!.journey!.banners!
  assert.equal(view.mode,'lead')
  assert.equal(view.support!.columns[0].count,3)
  add()
  seconds(14)
  assert.equal(post().stationed,2)
  seconds(5)
  assert.equal(post().stationed,1)
  assert.equal(post(-1).stationed,post(-1).guards)
  assert.equal(j.reports.filter(e=>e.kind==='reinforce'&&e.town===1&&e.state==='march').length,2)
  assert.ok(!j.reports.some(e=>e.kind==='muster'&&(e.state==='ready'||e.state==='arrived')))
})

test('Threats and combat orders delay reinforcement. A squad and a captain keep their assignments',()=>{
  const {b,h,army,ash,red,units,post,seconds,add}=kingdom()
  const captain=units[post(red.id).captainSlot!],guard=post().slots[0]
  const point={x:ash.x+80,y:ash.y,mission:'guard' as const,site:-1,post:-1}
  assert.equal(sendFieldOrder(b,0,[guard],point),1)
  add(red.id)
  add(red.id)
  ash.danger=true
  h.order='hold'
  seconds(24)
  assert.equal(post().reason,'danger')
  assert.equal(post(red.id).reason,'orders')
  assert.equal(army.marching+army.joined,0)
  ash.danger=false
  h.order='charge'
  assert.ok(army.order({action:'call',town:1}))
  seconds(20)
  assert.equal(post().reason,'orders')
  assert.equal(h.order,'charge')
  h.order='follow'
  seconds(21)
  assert.equal(post().stationed,1)
  assert.equal(post(red.id).stationed,2)
  assert.ok(army.stationed(captain))
  assert.equal(units[guard].group,1)
  assert.equal(b.teams[0].squads[0]?.mission,'guard')
})

test('Local stand-down survives a save. Party travel, rally and total mobilization are reversible',async()=>{
  const {army,save,h,seconds,post,add}=kingdom()
  assert.ok(army.order({action:'home',town:1}))
  seconds(5)
  assert.ok(army.order({action:'call'}))
  assert.equal(post().resting,true)
  assert.equal(post().stationed,4)
  const bytes=await save.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(bytes)).save.battle
  const loaded=restored.basin!.journey!.banners!
  loaded.refresh()
  assert.equal(loaded.mode,'lead')
  assert.equal(loaded.reinforcing(1),false)
  assert.ok(army.order({action:'home'}))
  seconds(20)
  assert.equal(army.mode,'party')
  assert.equal(army.active,false)
  assert.ok(army.order({action:'call',town:1}))
  assert.equal(army.mode,'party')
  assert.equal(army.reinforcing(1),true)
  add()
  seconds(20)
  assert.equal(post().stationed,1)
  assert.equal(post(-1).stationed,2)
  assert.ok(army.order({action:'rally',point:h}))
  assert.ok(army.rally)
  army.lead()
  assert.equal(army.rally,undefined)
  assert.ok(army.order({action:'all'}))
  assert.equal(army.homeSlots.length,0)
  h.order='charge'
  assert.ok(army.order({action:'call'}))
  assert.ok(army.posts.every(p=>p.stationed===p.guards&&p.guards>0))
})

test('Mid-assembly and prior-version save data retain player intent',async()=>{
  const {army,seconds,save}=kingdom()
  const resume=async()=>{
    const bytes=await save.write({intel:{},feed:{}})
    const loaded=(await CampaignSave.read(bytes)).save.battle.basin!.journey!.banners!
    loaded.refresh()
    return loaded
  }
  seconds(6)
  const before=army.posts.find(p=>p.town===1)!.departIn!
  assert.ok(before>0&&before<12)
  assert.equal((await resume()).posts.find(p=>p.town===1)!.departIn,before)
  army.order({action:'home'})
  // A pre-standing-orders save has only the postings and call flags.
  for(const key of ['policy','assembling','resting','supply','support'])Reflect.deleteProperty(army,key)
  const legacy=await resume()
  assert.equal(legacy.mode,'party')
  assert.equal(legacy.reinforcing(1),false)
  assert.ok(legacy.order({action:'call'}))
  assert.equal(legacy.mode,'lead')
})

test('A patrol clears a real blockade and its soldiers join the waiting column two seconds later',()=>{
  const {army,b,h,ash,red,post,seconds,units,add}=kingdom()
  add()
  add()
  Object.assign(h,{x:red.x,y:red.y})
  const foe=b.units(1).find(u=>u.hp)!
  for(const u of b.units(1))if(u!==foe)u.hp=0
  b.creatures=[]
  Object.assign(foe,{x:(ash.x+red.x)/2,y:(ash.y+red.y)/2})
  seconds(1)
  assert.equal(post().reason,'blocked')
  const watch=post().guards
  assert.ok(army.order({action:'patrol',town:1}))
  const patrol=units.filter(u=>u.group)
  assert.ok(patrol.length>0)
  for(const u of patrol)Object.assign(u,{x:foe.x,y:foe.y})
  assert.equal(post().deployed,patrol.length)
  assert.equal(post().guards,watch)
  assert.ok(post().stationed>=post().guards)
  seconds(1)
  foe.hp=0
  seconds(3)
  assert.ok(patrol.every(u=>!u.group))
  assert.ok(patrol.every(u=>army.target(u)?.x===u.x&&army.target(u)?.y===u.y))
  assert.equal(post().departIn,2)
  seconds(2)
  const column=army.support?.columns.find(c=>c.town===1)
  assert.ok(column&&patrol.every(u=>column.slots.includes(u.slot)))
  assert.equal(post().stationed,post().guards)
})

test('Quick defense returns to party policy after a safe resolution. An explicit guard at the same gate stays',()=>{
  const {army,j,red,b,units,post,seconds}=kingdom()
  army.order({action:'home'})
  const invasion=j.conquest!.invasion={town:red.id,stage:'march',start:0,since:0,count:40,ready:10} as const
  const gate={x:red.x,y:red.y,mission:'guard' as const,site:-1,post:-1}
  const guard=post().slots[0]
  assert.equal(sendFieldOrder(b,0,[guard],gate),1)
  army.refresh()
  const relief=army.reserves()
  assert.ok(relief.length)
  assert.equal(sendFieldOrder(b,0,[],{...gate,defendTown:red.id}),2)
  assert.ok(relief.every(i=>units[i].group===2))
  assert.equal(army.mode,'party')
  seconds(2)
  j.conquest!.invasion={...invasion,stage:'repelled'}
  red.danger=true
  seconds(2)
  assert.ok(relief.every(i=>units[i].group===2))
  red.danger=false
  seconds(1)
  assert.ok(relief.every(i=>units[i].group===0&&army.stationed(units[i])))
  assert.equal(units[guard].group,1)
  assert.equal(army.mode,'party')
})

test('A newer field order replaces relief even when the destination is unchanged',()=>{
  const {army,j,red,b,units,post,seconds}=kingdom()
  army.order({action:'call'})
  j.conquest!.invasion={town:red.id,stage:'battle',start:0,since:0,count:40,ready:10}
  const gate={x:red.x,y:red.y,mission:'guard' as const,site:-1,post:-1}
  const slots=post().slots.filter(i=>!army.stationed(units[i]))
  assert.ok(slots.length>1)
  assert.equal(sendFieldOrder(b,0,slots,{...gate,reliefTown:red.id}),1)
  assert.equal(sendFieldOrder(b,0,[slots[0]],gate),2)
  delete j.conquest!.invasion
  seconds(1)
  assert.equal(units[slots[0]].group,2)
  assert.ok(slots.slice(1).every(i=>!units[i].group&&!army.stationed(units[i])))
})

test('After a save during a raid response, guards, tactical orders and reinforcements each resume their own work',async()=>{
  const {army,b,post,h,red,j,units,save,seconds}=kingdom()
  army.order({action:'call'})
  const [guard,hold,charge,march]=post().slots
  const old={x:h.x+275,y:h.y,site:-1,post:-1,mission:'guard' as const}
  assert.equal(sendFieldOrder(b,0,[guard],old),1)
  assert.equal(army.tactics.issue({tactic:'hold',slots:[hold],whole:false}),'tactic')
  assert.equal(army.tactics.issue({tactic:'charge',slots:[charge],whole:false}),'tactic')
  const anchor=army.target(units[hold])
  assert.ok(anchor)
  h.x+=140
  j.conquest!.fronts.push({town:red.id,foe:'orc',since:0,near:true})
  const gate={...old,x:red.x,y:red.y,reliefTown:red.id}
  assert.equal(sendFieldOrder(b,0,[guard,hold,charge,march],gate),1)
  seconds(1)
  assert.equal(army.tactics.directive(units[hold]),undefined)
  assert.ok(!army.support?.columns.some(c=>c.slots.includes(march)))
  const bytes=await save.write({intel:{},feed:{}})
  const game=(await CampaignSave.read(bytes)).save.battle,home=game.basin!
  const a=home.journey!.banners!,back=home.units(0)
  home.journey!.conquest!.fronts=[]
  game.tick+=60
  a.advance()
  assert.equal(home.teams[0].squads[back[guard].group-1]?.x,old.x)
  assert.deepEqual(a.target(back[hold]),anchor)
  assert.ok(a.tactics.charges(back[charge]))
  assert.equal(back[march].group,0)
  assert.ok(a.support?.columns.some(c=>c.slots.includes(march)))
})

test('Scouts go back to their previous orders on sighting the camp. Pursuits stop when the target dies',()=>{
  const {army,b,units,j,g,h}=kingdom()
  const slot=units.find(u=>u.hp&&!army.posted(u))!.slot
  army.tactics.issue({slots:[slot],tactic:'hold',whole:false})
  const at=army.target(units[slot])
  const survey={x:h.x+800,y:h.y,site:-1,post:-1,mission:'guard' as const,searching:true as const}
  j.conquest!.search={x:survey.x,y:survey.y}
  assert.equal(sendFieldOrder(b,0,[slot],survey),1)
  b.teams[0].sightedAt=g.tick
  j.advance()
  assert.equal(units[slot].group,0)
  assert.deepEqual(army.target(units[slot]),at)
  const foe=b.units(1).find(u=>u.hp)!
  const attack={x:foe.x,y:foe.y,site:-1,post:-1,mission:'attack' as const}
  assert.equal(sendFieldOrder(b,0,[slot],attack),1)
  foe.hp=0
  updateSquads(b,0)
  assert.equal(units[slot].group,0)
  assert.deepEqual(army.target(units[slot]),at)
})

test('A recapture holds until the town is both ours and safe, then releases survivors to the rally flag',()=>{
  const {army,b,units,j,ash,h,post,seconds}=kingdom()
  const flag={x:h.x,y:h.y}
  assert.ok(army.order({action:'rally',point:flag}))
  const id=post(-1).slots.find(i=>!army.stationed(units[i]))!
  assert.ok(id!==undefined)
  ash.owner=1
  j.conquest!.lost.push({town:ash.id,flag:'rival'})
  const goal={x:ash.x,y:ash.y,mission:'attack' as const,site:ash.site,post:-1,reclaimTown:ash.id}
  assert.equal(sendFieldOrder(b,0,[id],goal),1)
  seconds(1)
  assert.equal(units[id].group,1)
  ash.owner=0
  ash.danger=true
  seconds(1)
  assert.equal(units[id].group,1)
  ash.danger=false
  seconds(1)
  assert.equal(units[id].group,0)
  assert.deepEqual(army.rally,flag)
  assert.ok(army.target(units[id]))
})
