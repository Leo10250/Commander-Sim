import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex, TYPES, type Kind } from '../src/game/content'
import { Button, dist2, HERO_HP, neutral } from '../src/game/model'
import { maxHealth } from '../src/game/vitals'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function realm(kind:Kind) {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0],t=b.frontier!.towns[0],royal=j.civilization
  b.creatures=[]
  t.owner=0
  t.orcs=false
  j.founded=true
  j.seat=t.id
  j.heart.coronation={town:t.id,kind,at:0}
  b.teams[0].horn=100
  const at=(dx:number)=>({x:h.x+dx,y:h.y})
  const join=(k:Kind,dx:number)=>{
    assert.ok(j.join(at(dx),k))
    const u=b.units(0)[b.teams[0].muster!.entered-1]
    Object.assign(u,at(dx))
    return u
  }
  const wait=(n:number)=>{for(let i=0;i<n;i++){g.tick++;royal.court.advance([])}}
  return { g,b,j,h,t,royal,at,join,wait }
}

test('Iron Clans horn picks a wounded foe. Only active hunters fire successive volleys at the moving mark.',()=>{
  const {g,b,j,h,at,join,wait}=realm('orcHunter')
  const hunter=join('orcHunter',10)
  join('orcHunter',20).captive=true
  join('orcHunter',25).stun=2
  join('orcHunter',680)
  const giant=b.wild.roamer('colossus',at(102),1600)
  giant.hp=750
  const raider=b.wild.roamer('raider',at(53),100)
  raider.hp=87
  const friend=b.wild.roamer('guard',at(40),100)
  friend.hp=3
  friend.militia={town:0,slot:1,friendly:true}
  assert.ok(b.horn(h))
  const cue=j.heart.court.pursuit!
  assert.equal(cue.mark?.x,giant.x)
  assert.equal(cue.until,240)
  const marked=j.reports.at(-1)
  assert.ok(marked?.kind==='pursuit'&&marked.state==='marked'&&marked.hunters===1)
  giant.x+=24
  wait(8)
  assert.equal(cue.mark?.x,giant.x)
  assert.equal(cue.volleys.length,2)
  assert.equal(giant.hp,750-54-42)
  assert.equal(unpackSolo(pack(g)).basin!.journey!.heart!.court.pursuit?.volleys.length,2)
  wait(60)
  assert.equal(giant.hp,750-54-2*42)
  hunter.hp=0
  wait(190)
  assert.equal(giant.hp,750-54-2*42)
  assert.equal(raider.hp,87)
  assert.equal(friend.hp,3)
  assert.equal(j.heart.court.pursuit,undefined)
})

test('Pursuit can be sounded before contact. The ruler fires without hunters, but the mark cannot jump to a replacement.',()=>{
  const {b,j,h,at,wait}=realm('orcHunter')
  const enemy=b.wild.roamer('raider',at(61),123)
  assert.ok(b.horn(h))
  wait(240)
  assert.equal(j.heart.court.pursuit?.mark,undefined)
  enemy.hp=40
  wait(20)
  assert.equal(enemy.hp,0)
  assert.deepEqual(j.reports.flatMap(e=>e.kind==='pursuit'?[e.state]:[]),['waiting','marked','slain'])
  wait(45)
  const replacement=b.units(1)[0]
  Object.assign(replacement,at(36),{hp:4})
  b.teams[0].horn=100
  assert.ok(b.horn(h))
  assert.ok(j.heart.court.pursuit?.mark)
  replacement.serial++
  wait(12)
  assert.equal(replacement.hp,4)
  assert.equal(j.heart.court.pursuit,undefined)
})

test('Recovery heals around field medics and a supplied garden. Overlapping waves grant one shield per soldier.',()=>{
  const {g,b,j,h,t,at,join,royal}=realm('healer')
  const home=royal.build(t,'healer',true)
  royal.gardens.advance([home])
  const plot=j.heart.gardens.gardens[0],medic=j.heart.gardens.teams[0]
  Object.assign(medic,at(-155))
  plot.doses=2
  join('healer',70)
  join('healer',120).stun=1
  const soldier=join('pike',80),field=join('pike',285),far=join('pike',580)
  const captive=join('shield',15)
  captive.captive=true
  h.hp=200
  soldier.hp=field.hp=far.hp=captive.hp=1
  assert.ok(b.horn(h))
  assert.equal(plot.doses,1)
  assert.equal(h.hp,maxHealth(h))
  assert.equal(soldier.hp,TYPES.pike.hp)
  assert.equal(field.hp,TYPES.pike.hp)
  assert.equal(far.hp,1)
  assert.equal(captive.hp,1)
  for(const person of [soldier,h,field]){
    assert.equal(j.grove.protect(person,12),0)
    assert.equal(j.grove.protect(person,12),12)
  }
  const result=j.reports.at(-1)
  assert.ok(result?.kind==='recovery'&&result.patients===3&&result.medics===2)
  assert.equal(result.healed,maxHealth(h)-200+2*(TYPES.pike.hp-1))
  assert.equal(unpackSolo(pack(g)).basin!.journey!.heart!.gardens.recovery?.waves.length,3)
})

test('An empty garden cannot spend medicine. A lone ruler still gets a leaf shield without a free heal.',()=>{
  const {b,j,h,t,royal}=realm('healer')
  const home=royal.build(t,'healer',true)
  royal.gardens.advance([home])
  j.heart.gardens.gardens[0].doses=0
  h.hp=125
  assert.ok(b.horn(h))
  assert.equal(h.hp,125)
  assert.equal(j.grove.protect(h,70),0)
  assert.equal(j.grove.protect(h,70),70)
  const result=j.reports.at(-1)
  assert.ok(result?.kind==='recovery'&&result.shields===1&&!result.medics&&!result.healed)
})

test('The same R input against the same council assault changes the fight with each oath',()=>{
  for(const kind of ['healer','orcHunter'] as const){
    const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
    deployTrial(g,'council')
    const b=g.basin!,j=b.journey!,h=g.heroes[0]
    assert.ok(j.found(kindIndex[kind]))
    const wave=()=>b.creatures.find(m=>m.hp&&m.undead?.role==='giant'&&dist2(m,h)<420**2)
    for(let i=0;i<300&&!wave();i++)g.advance()
    const giant=wave()!
    assert.ok(giant)
    const press=()=>{
      g.input(0,{...neutral(),press:Button.horn})
      for(let i=0;i<16;i++)g.advance()
    }
    b.teams[0].horn=0
    press()
    assert.equal(j.reports.some(e=>e.kind==='recovery'||e.kind==='pursuit'),false)
    const hp=giant.hp
    b.teams[0].horn=100
    press()
    assert.ok(h.horn>0)
    if(kind==='orcHunter'){
      assert.equal(j.heart.court.pursuit?.volleys.length,2)
      assert.ok(giant.hp<hp)
      assert.ok(h.hp<HERO_HP)
    }else{
      assert.ok(j.heart.gardens.recovery?.waves.length)
      assert.equal(h.hp,HERO_HP)
    }
    b.teams[0].horn=100
    press()
    assert.equal(b.teams[0].horn,100)
    assert.equal(j.reports.filter(e=>e.kind==='recovery'||e.kind==='pursuit').length,1)
  }
})

test('Free Towns keep their ordinary horn even after learning both recruit schools',()=>{
  const {j,b,h}=realm('pike')
  j.schools.push('orcHunter','healer')
  assert.ok(b.horn(h))
  assert.equal(j.heart.court.pursuit,undefined)
  assert.equal(j.heart.gardens.recovery,undefined)
})
