import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import type { Frame } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { battleResult, InitiativeFront } from '../src/view/initiativeFront'

function start(trial:'eyes'|'initiative'|'rurik'){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const game=new Battle(40,1,config,true)
  deployTrial(game,trial)
  const j=game.basin!.journey!,war=j.conquest!.rival!
  const front=new InitiativeFront()
  function frame(until:()=>boolean){
    for(let i=0;i<30*60&&!until();i++){game.advance(true);game.fx.length=0}
    assert.ok(until())
    return unpackSolo(pack(game))
  }
  function show(f:Frame,view=front,blocked=false){
    return view.update(f,f.basin!.journey!.conquest!.rival!.raid,blocked)
  }
  return {war,frame,front,show,army:j.banners!,game}
}

test('Westforge cuts in at combat, follows the standard and holds the real outcome through a skipped handoff frame',()=>{
  const {army,war,frame,show,front}=start('eyes')
  const siege=war.siege!
  assert.ok(army.order({action:'siege',town:siege.target!,wait:false}))
  assert.equal(show(frame(()=>siege.active?.phase==='march')),undefined)
  const capture=frame(()=>siege.active?.phase==='capture')
  assert.equal(show(capture)?.captain.name,'Noll')
  const dismissed=new InitiativeFront()
  show(capture,dismissed)
  dismissed.dismiss()
  const replaced={...capture,friendlyLives:[...capture.friendlyLives!]}
  replaced.friendlyLives[siege.active!.slot]++
  assert.equal(show(replaced),undefined)
  assert.equal(show(replaced,dismissed),undefined)
  const rally=frame(()=>siege.active?.handoff!==undefined)
  const last=show(rally)!.captain
  assert.equal(last.name,'Noll')
  assert.equal(show(rally,dismissed),undefined)
  const victory=frame(()=>!siege.active)
  assert.equal(show(victory),undefined)
  const result=front.aftermath!
  assert.equal(result.name,'Cedric')
  assert.equal(result.serial,victory.basin!.journey!.standard!.companies![0].captain!.serial)
  assert.equal(result.left,siege.last!.left)
  assert.match(result.detail,/Noll → Cedric/)
  assert.equal(battleResult(victory,{...last,ordered:victory.tick+1}),undefined)
  show(victory,dismissed)
  assert.equal(dismissed.aftermath,undefined)
  show({...victory,tick:result.at+299})
  assert.equal(front.aftermath,result)
  show({...victory,tick:result.at+300})
  assert.equal(front.aftermath,undefined)
})

test('An ongoing home defense takes precedence over a raid and gets its own result',()=>{
  const {war,game,show,front,frame}=start('initiative')
  const contact=frame(()=>war.raid?.phase==='battle')
  assert.equal(show(contact)?.captain.name,'Noll')
  const longer=frame(()=>game.tick>=contact.tick+6*60)
  assert.equal(show(longer)?.captain.name,'Noll')
  const defense=frame(()=>!!war.initiative!.active.find(r=>!r.side&&r.phase==='battle'))
  assert.equal(show(defense)?.captain.name,'Aldric')
  const result=frame(()=>!war.initiative!.active.some(r=>!r.side))
  show(result)
  assert.equal(front.aftermath?.name,'Aldric')
  front.dismiss()
  show(result)
  assert.equal(front.aftermath,undefined)
})

test('A convoy raid suppresses calm travel, caps a long fight and still shows a later withdrawal',()=>{
  const {army,war,show,front,frame}=start('rurik')
  assert.ok(army.order({action:'raid',wagon:war.convoys![0].id,standing:false,bend:'crossing'}))
  assert.equal(show(frame(()=>war.raid?.phase==='march')),undefined)
  const contact=frame(()=>war.raid?.phase==='battle')
  const stalled=new InitiativeFront()
  assert.equal(show(contact,stalled)?.captain.name,'Noll')
  assert.equal(show({...contact,tick:contact.tick+18*60},stalled),undefined)
  const blocked=new InitiativeFront()
  assert.equal(show(contact,blocked,true),undefined)
  assert.equal(show(contact)?.captain.name,'Noll')
  const end=frame(()=>!war.raid)
  show(end)
  assert.equal(front.aftermath?.name,'Noll')
  assert.equal(front.aftermath?.left,front.aftermath!.sent-war.raidHistory!.losses)
  show(end,blocked)
  assert.equal(blocked.aftermath,undefined)
})
