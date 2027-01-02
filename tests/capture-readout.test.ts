import assert from 'node:assert/strict'
import test from 'node:test'
import { language, zh } from '../src/i18n'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { SITE_RADIUS } from '../src/game/map'
import { previewMission, planMission } from '../src/game/mission'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { updateSquads } from '../src/game/squads'
import { objective } from '../src/view/expedition'
import type { Kingdoms, Side, Vec } from '../src/game/model'
import { FieldIntel } from '../src/game/vision'
import { CLAIM_RADIUS } from '../src/game/wilderness'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { captureInteraction, captureReadout } from '../src/view/capture'
import { interactionHint } from '../src/view/actionFeedback'
import { withEscorts } from './fieldParty'

function world(kingdoms?:Kingdoms){
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    ...(kingdoms && {expedition:true,kingdoms}),plans:[defaultPlan(),defaultPlan()]},true)
  const b=game.basin!, j=b.journey!, towns=b.frontier!.towns
  const frame=(id:Side=0)=>game.asCaptain(id,()=>kingdoms?unpackExpedition(pack(game)):unpackSolo(pack(game)))
  const move=(u:Vec,p:Vec,dx=0)=>Object.assign(u,{x:p.x+dx,y:p.y})
  const pulse=()=>{
    game.tick+=6
    game.army.refreshRoster(b)
    b.land.update()
  }
  const read=(id:number,seat:Side=0)=>{
    const f=frame(seat)
    return captureReadout(f,f.basin!.frontier!.towns[id])
  }
  return {game,b,j,towns,frame,move,pulse,read}
}

test('opening pledges require the commander and a clear square, never a timed hold',()=>{
  const {game,b,j,towns,move,read}=world()
  const t=towns[0]
  move(game.heroes[0],t)
  const count=b.wilderness[t.wild].guards
  assert.ok(count>0)
  assert.match(read(0)!.note,new RegExp('guards ×'+count))
  b.creatures=[]
  b.wilderness[t.wild].guards=0
  j.win(t)
  assert.equal(j.ready,true)
  assert.match(read(0)!.note,/F · Accept pledge/)
  move(game.heroes[0],t,170)
  assert.match(read(0)!.title,/0\/1/)
  assert.match(read(0)!.note,/Approach/)
})

test('a founded kingdom needs ground soldiers at a site, not the commander or flyers',()=>{
  const {game,b,j,towns,move,pulse,read}=world()
  const t=towns[1]
  j.founded=true
  b.creatures=[]
  move(game.heroes[0],t)
  j.join(t,'shield')
  j.join(t,'fireDrake')
  const soldier=b.units(0).find(u=>u.hp && u.kind==='shield')!
  move(soldier,t,140)
  pulse()
  assert.equal(read(1)!.radius,SITE_RADIUS)
  assert.match(read(1)!.note,/Ground 0\/1.*Bring 1 more/)
  assert.match(interactionHint(frameOf(game),0),/Automatic capture.*Ground 0\/1.*Bring 1 more/)
  move(soldier,t)
  pulse()
  assert.match(read(1)!.note,/Ground 1\/1.*Hold/)
  assert.match(read(1)!.title,/Capture 2%/)
  move(game.heroes[1],t)
  pulse()
  assert.match(read(1)!.note,/Drive off ×1/)
  assert.match(captureInteraction(frameOf(game))!,/Drive off ×1/)
})

const frameOf=(game:Battle)=>unpackSolo(pack(game))

test('F distinguishes blocked transfers, a clear flag and an allied town for each ruler',()=>{
  for(const mode of ['peace','war'] as const){
    const {game,j,towns,move,frame}=world(mode)
    const t=towns[1]
    move(game.captain(0),t)
    assert.ok(j.found(-1))
    move(game.captain(1),t)
    assert.match(interactionHint(frame(1),0),mode==='peace'?/Cannot capture/:/Drive defenders away ×2/)
    move(game.captain(0),t,400)
    if(mode==='war'){
      // The free volunteer stays behind when the ruler rides away.
      assert.match(interactionHint(frame(1),0),/Drive defenders away ×1/)
      move(game.basin!.units(0).find(u=>u.hp&&u.captain===0&&Math.hypot(u.x-t.x,u.y-t.y)<100)!,t,410)
      assert.equal(captureInteraction(frame(1)),undefined)
      assert.ok(game.asCaptain(1,()=>j.found(-1)))
    }else assert.match(interactionHint(frame(1),0),/Cannot capture/)
  }
})

test('two realms must claim neutral towns by hand, with peace and war changing transfers',()=>{
  for(const mode of ['peace','war'] as const){
    const {game,j,towns,read,move}=world(mode)
    const t=towns[1]
    move(game.captain(1),t)
    assert.match(read(1,1)!.note,/F · Claim/)
    assert.ok(game.asCaptain(1,()=>j.found(-1)))
    move(game.captain(0),t)
    assert.match(read(1)!.note,mode==='peace'?/Cannot capture/:/Drive defenders/)
  }
})

test('an AI stockade credits the actual captain even without a crown and hides stale sightings',()=>{
  const {game,b,towns,read,frame,move}=world('peace')
  const t=towns.find(t=>t.wild>=0 && t.culture==='orc')!
  for(const d of b.wilderness)d.guards=0
  b.creatures=[]
  t.owner=b.wilderness[t.wild].owner=1
  move(game.captain(0),t,132)
  move(game.captain(1),t)
  game.army.refreshRoster(b)
  game.tick+=6
  b.wild.frontier.advance(b,()=>assert.fail())
  assert.equal(read(t.id,1)!.radius,CLAIM_RADIUS)
  assert.match(read(t.id,1)!.title,/Capture 3%/)
  assert.match(read(t.id)!.title,/Other player 3%/)
  const f=frame()
  move(f.heroes[0],t,1200)
  new FieldIntel().project(f,0)
  assert.equal(captureReadout(f,t),undefined)
})

test('a commander without ground troops can raise a flag, with matching Chinese instructions',ctx=>{
  const previous=zh
  Object.defineProperty(globalThis,'document',{value:{documentElement:{}},configurable:true})
  ctx.after(()=>{language(previous); Reflect.deleteProperty(globalThis,'document')})
  language(true)
  const {game,j,b,towns,read,move,pulse}=world()
  b.creatures=[]
  const t=towns[1]
  move(game.heroes[0],t)
  j.founded=true
  pulse()
  assert.match(read(1)!.title,/占领 2%/)
  assert.match(read(1)!.note,/统帅 1\/1.*守住占领圈/)
})

test('the other kingdom’s soldiers do not fill a captain’s quota at an AI flag',()=>{
  const {game,b,j,towns,move,pulse,read}=world('war')
  withEscorts(game)
  const t=towns[1]
  t.owner=b.sites[t.site].owner=1
  j.founded=true
  game.asCaptain(1,()=>{j.founded=true})
  move(game.captain(0),t)
  move(game.captain(1),t)
  for(const u of b.units(0))if(u.hp)move(u,t,u.captain?0:180)
  pulse()
  assert.match(read(1)!.note,/Ground 0\/1/)
  assert.match(read(1,1)!.note,/Ground 2 \(min 1\)/)
  for(const u of b.units(0))if(u.hp)move(u,t)
  pulse()
  assert.match(read(1)!.note,/Rival in ring/)
})

test('a detached soldier cannot take an ancient shrine before coronation, even after six seconds',ctx=>{
  const previous=zh
  Object.defineProperty(globalThis,'document',{value:{documentElement:{}},configurable:true})
  ctx.after(()=>{language(previous); Reflect.deleteProperty(globalThis,'document')})
  const {game,b,j,frame,move,pulse}=world()
  const id=b.sites.findIndex(s=>s.name==='shrine'), shrine=b.sites[id]
  b.creatures=[]
  move(game.heroes[0],shrine,510)
  assert.ok(j.join(shrine,'shield'))
  const soldier=b.units(0).find(u=>u.hp)!
  move(soldier,shrine)
  const goal={x:shrine.x,y:shrine.y,site:id,post:-1,mission:'capture' as const}
  assert.equal(sendFieldOrder(b,0,[soldier.slot],goal),1)
  for(let i=0;i<60;i++)pulse()
  updateSquads(b,0)
  assert.equal(shrine.progress,0)
  assert.equal(shrine.owner,-1)
  assert.equal(b.teams[0].squads[0]?.state,'garrison')
  assert.match(objective(frame(),0,id),/Found a kingdom first.*P/)
  assert.equal(previewMission(frame(),0,shrine).requirement,'locked')
  language(true)
  assert.match(objective(frame(),0,id),/先建国再占领.*按 P/)
  assert.doesNotMatch(objective(frame(),0,id),/地面兵已到|驻守 6 秒/)
  language(false)
  j.founded=true
  pulse()
  updateSquads(b,0)
  assert.equal(b.teams[0].squads[0]?.state,'capturing')
  assert.match(objective(frame(),0,id),/Capture 2%.*Ground 1\/1.*Hold/)
  const intel=new FieldIntel()
  intel.project(frame(),0)
  move(soldier,shrine,850)
  move(game.heroes[0],shrine,850)
  const distant=frame()
  intel.project(distant,0)
  assert.ok(!distant.basin!.journey!.companyFlags?.some(q=>q.site===id))
  assert.match(objective(distant,0,id),/Last seen/)
  move(soldier,shrine)
  for(let i=0;i<59;i++)pulse()
  assert.equal(shrine.owner,0)
  assert.ok(shrine.spent)
})

test('the journal and marches distinguish neutral pledges, AI sites and two-kingdom claims before the first pulse',()=>{
  const {game,b,frame,move,towns}=world()
  for(const [id,s] of b.sites.entries()){
    move(game.heroes[0],s)
    const t=towns.find(t=>t.site===id)
    const expected=t && s.owner===-1?'pledge':'locked'
    const f=frame()
    assert.equal(previewMission(f,0,s).requirement,expected)
    assert.match(objective(f,0,id),expected==='pledge'?/Commander/:/Found a kingdom/)
    assert.doesNotMatch(objective(f,0,id),/Hold 6s|Ground here/)
  }
  const split=world('war')
  split.j.founded=true
  const neutral=split.towns.find(t=>t.site>=0 && t.owner===-1)!
  split.move(split.game.heroes[0],neutral,320)
  for(const u of split.b.units(0))if(u.hp && !u.captain)split.move(u,neutral)
  split.pulse()
  assert.match(objective(split.frame(),0,neutral.site),/Commander.*F/)
  assert.equal(previewMission(split.frame(),0,neutral).requirement,'claim')
  assert.equal(planMission(split.b,0,neutral).requirement,'claim')
  assert.equal(split.b.sites[neutral.site].progress,0)
})

test('flying companies do not claim credit for a lone commander or a fading flag',()=>{
  const {game,b,j,frame,move,pulse}=world()
  const id=b.sites.findIndex(s=>s.name==='shrine'), shrine=b.sites[id]
  b.creatures=[]
  j.founded=true
  assert.ok(j.join(shrine,'fireDrake'))
  const flyer=b.units(0).find(u=>u.hp)!
  move(game.heroes[0],shrine)
  move(flyer,shrine)
  pulse()
  const p=previewMission(frame(),0,shrine)
  assert.equal(p.requirement,'commander')
  assert.equal(p.needed,0)
  assert.equal(sendFieldOrder(b,0,[flyer.slot],{x:shrine.x,y:shrine.y,site:id,post:-1,mission:'capture'}),1)
  updateSquads(b,0)
  assert.equal(b.teams[0].squads[0]?.state,'garrison')
  assert.match(objective(frame(),0,id),/Commander 1\/1/)
  for(let i=0;i<5;i++)pulse()
  move(game.heroes[0],shrine,150)
  pulse()
  updateSquads(b,0)
  assert.ok(shrine.progress>0)
  assert.match(objective(frame(),0,id),/Commander 0\/1.*Enter ring/)
  assert.notEqual(b.teams[0].squads[0]?.state,'capturing')
})

test('remote flags report only the viewing company and never call a different march the captor',()=>{
  const {game,b,j,frame,move,pulse}=world('war')
  withEscorts(game)
  const id=b.sites.findIndex(s=>s.name==='shrine'), shrine=b.sites[id]
  b.creatures=[]
  j.founded=true
  game.asCaptain(1,()=>{j.founded=true})
  for(const h of [game.captain(0),game.captain(1)])move(h,shrine,530)
  for(const u of b.units(0))if(u.hp)move(u,shrine,u.captain?0:154)
  pulse()
  const ours=frame(), theirs=frame(1)
  assert.equal(ours.basin!.sites[id].inside![0],0)
  assert.equal(theirs.basin!.sites[id].inside![0],2)
  assert.match(objective(ours,0,id),/Other player.*Ground 0\/1/)
  assert.match(objective(theirs,0,id),/Capture 2%.*Ground 2 \(min 1\)/)
  for(const u of b.units(0))if(u.hp)move(u,shrine)
  pulse()
  assert.match(objective(frame(),0,id),/Rival in ring/)
})

test('a controlled soldier counts once with its banner after the commander falls',()=>{
  const {game,b,j,frame,move,pulse}=world()
  b.creatures=[]
  j.founded=true
  const id=b.sites.findIndex(s=>s.name==='shrine'), shrine=b.sites[id]
  assert.ok(j.join(shrine,'shield'))
  const soldier=b.units(0).find(u=>u.hp)!
  const hero=game.heroes[0]
  for(let i=0;i<13;i++)assert.ok(j.join({x:shrine.x+360,y:shrine.y},'shield'))
  assert.equal(sendFieldOrder(b,0,[soldier.slot],{x:shrine.x,y:shrine.y,site:id,post:-1,mission:'capture'}),1)
  move(hero,shrine,SITE_RADIUS)
  Object.assign(hero,{slot:soldier.slot,kind:soldier.kind,back:5,hp:soldier.hp})
  soldier.hp=0
  pulse()
  assert.equal(shrine.inside![0],1)
  assert.equal(b.onGround(0),14)
  assert.match(objective(frame(),0,id),/Capture 2%.*Ground 1\/1/)
})
