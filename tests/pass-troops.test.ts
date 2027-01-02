import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan, KINDS, TYPES, type Kind } from '../src/game/content'
import { Formation } from '../src/game/formation'
import { maneuver } from '../src/game/maneuver'
import { neutral } from '../src/game/model'
import { actor, createPass, orderPass, stepParties, stepPass, type PassBattle, type PassFoe } from '../src/game/passBattle'
import { passTraining, restoreTraining } from '../src/game/passGear'
import { citadel } from '../src/game/passSiege'
import { soldierReach } from '../src/game/passSoldiers'
import { aimedAttack, attackSeconds, windupSeconds } from '../src/game/troopCombat'
import { field } from './fixture'

const stages=['road','mine','siege'] as const
type Stage=typeof stages[number]
function expedition(kind:Kind,stage:Stage='road'){
  const hp=TYPES[kind].hp
  const p=createPass({hp:400,max:400,stamina:100,cap:100,weapon:'sword'},[{kind,hp,max:hp,slot:0}])
  const u=p.troops[0]
  Object.assign(u,{x:1800,y:2490,dir:0})
  Object.assign(p.hero,{x:1730,y:2490})
  p.foes=[]
  p.ballista.hp=0
  if(stage==='mine'){
    p.foundry={chain:false,pump:true,ember:false}
    p.hero.below=u.below=true
  }
  if(stage==='siege'){
    p.siege=citadel()
    p.siege.started=0
  }
  orderPass(p,'charge')
  function mark(dx:number,kind:Kind='warrior',dy=0){
    const home={x:u.x+dx,y:u.y+dy}
    const v:PassFoe={...actor(home,TYPES[kind].hp),kind,home,stun:1200,site:'outpost',below:u.below}
    p.foes.push(v)
    return v
  }
  return {p,u,mark}
}

function run(p:PassBattle,frames=1){
  for(let n=0;n<frames;n++)stepPass(p,neutral())
}

// Run the actual overworld selector and damage pipeline on a flat lane.
// Removing the other formations isolates weapon reach from nearby targets.
function overworld(kind:Kind,gap:number,opponent:Kind='warrior'){
  const {game,b,hero,rival,left,right}=field(40,{},undefined,377)
  game.tick=120
  b.creatures=[]
  for(const v of [...left,...right])v.hp=0
  const u=left[0],v=right[0]
  Object.assign(u,{kind,x:1100,y:930,hp:TYPES[kind].hp,wait:0,guard:false,dir:0})
  Object.assign(v,{kind:opponent,x:u.x+gap,y:u.y,hp:TYPES[opponent].hp,dir:0})
  Object.assign(hero,{x:u.x-70,y:u.y})
  Object.assign(rival,{x:u.x+800,y:u.y})
  game.army.command(hero,'charge',game.tick)
  game.army.refreshRoster(b)
  const line=new Formation(left.length,0,1,true)
  line.start(hero,left)
  maneuver(b,0,line)
  return {b,game,u,v}
}

for(const kind of ['shield','warrior','pike','archer','rifle','horseBow','graveKnight','frostColossus'] as const)
test(kind+' · the same weapon boundary on the field, road, mine and siege',()=>{
  const stats=TYPES[kind]
  for(const gap of [stats.reach,stats.reach+1]){
    const inside=gap===stats.reach
    const field=overworld(kind,gap)
    assert.equal(field.v.hp<TYPES.warrior.hp,inside,'overworld at '+gap)
    for(const stage of stages){
      const {p,u,mark}=expedition(kind,stage)
      const v=mark(gap)
      run(p)
      assert.equal(v.hp<v.max,inside,stage+' at '+gap)
      if(!inside)continue
      assert.equal(p.effects.find(f=>f.attack)?.attack,stats.attack,stage)
      const low=attackSeconds(u,p.tick,0),high=attackSeconds(u,p.tick,1)
      assert.ok(field.u.wait>=low&&field.u.wait<=high)
      assert.ok(u.cooldown/60>=low&&u.cooldown/60<high+1/30)
    }
  }
})

test('Airborne units, charging riders, siege weapons and a rival commander keep distinct target classes',()=>{
  const {p,u,mark}=expedition('pike')
  const airborne=mark(18,'scout'),horse=mark(33,'cavalry')
  run(p)
  assert.equal(airborne.hp,airborne.max)
  assert.equal(horse.hp,horse.max-TYPES.pike.damage*2)
  const ranged=expedition('archer')
  const scout=ranged.mark(24,'scout')
  run(ranged.p)
  assert.equal(scout.hp,scout.max-TYPES.archer.damage)
  assert.equal(soldierReach(p,u,p.boss),TYPES.pike.reach+48)
  const ram=expedition('ram')
  Object.assign(ram.p.ballista,{x:ram.u.x+38,y:ram.u.y,hp:900,cooldown:30})
  run(ram.p)
  assert.equal(ram.p.ballista.hp,900-TYPES.ram.damage*6)
})

test('Every offensive role can use its ordinary attack without a hero or a boss activation',()=>{
  for(const kind of KINDS){
    const spec=TYPES[kind]
    if(spec.attack==='heal')continue
    const {p,u,mark}=expedition(kind)
    const target=mark(Math.min(45,spec.reach))
    run(p)
    if(aimedAttack(spec.attack)){
      assert.equal(target.hp,target.max,kind+' respects the windup')
      assert.equal(u.cast?.kind,spec.attack,kind)
      assert.equal(u.cast!.impact-p.tick,2*Math.ceil(30*windupSeconds(spec.attack)))
      run(p,u.cast!.impact-p.tick)
    }
    assert.ok(target.hp<target.max,kind)
    assert.equal(p.boss.active,false)
  }
})

test('A saved catapult round hits the marked ground. A truce revokes its PvP rights even after another war',()=>{
  const {p,u,mark}=expedition('catapult')
  const a=mark(142),b=mark(142,'warrior',29),c=mark(142,'warrior',99)
  const enemy=expedition('warrior').p
  enemy.troops=[]
  Object.assign(enemy.hero,{x:a.x+34,y:a.y})
  const parties=[{p,input:neutral()},{p:enemy,input:neutral()}]
  stepParties(parties,true)
  assert.equal(u.cast?.kind,'shell')
  const saved=structuredClone(p)
  stepParties(parties,false)
  assert.equal(u.cast?.duel,undefined)
  for(let n=0;n<90&&u.cast;n++)stepParties(parties,true)
  assert.equal(u.cast,undefined)
  assert.equal(enemy.hero.hp,enemy.hero.max)
  assert.equal(a.hp,a.max-TYPES.catapult.damage)
  assert.ok(b.hp<b.max&&b.hp>a.hp)
  assert.equal(c.hp,c.max)
  saved.foes[0].y+=200
  run(saved,saved.troops[0].cast!.impact-saved.tick)
  assert.equal(saved.foes[0].hp,saved.foes[0].max)
  assert.equal(saved.foes[1].hp,b.hp)
})

test('A healer cannot target itself, an old wound or a machine. A repair drone can, and treatment cannot stack',()=>{
  for(const kind of ['healer','repairDrone','priest','regenerator','shaman'] as const){
    const {p,u}=expedition(kind)
    u.hp=11
    const patient={...u,slot:1,kind:'warrior' as const,x:u.x+44,hp:12,max:48,struckAt:0,slowedUntil:100,cooldown:600}
    const old={...patient,slot:2,x:u.x+15,hp:1,struckAt:-300}
    const machine={...patient,slot:3,kind:'ram' as const,x:u.x+25,hp:1,max:126}
    const second={...u,slot:4,x:u.x-12,hp:u.max}
    // The next medic must not stack a second cast on this frame.
    p.troops.push(patient,old,machine,second)
    u.struckAt=-300
    run(p)
    assert.equal(old.hp,1)
    assert.equal(u.hp,11)
    assert.equal(machine.hp,kind==='repairDrone'?1+TYPES[kind].damage:1)
    assert.equal(patient.hp,12+TYPES[kind].damage)
    if(kind==='priest')assert.equal(patient.slowedUntil,0)
    if(kind==='shaman')assert.equal(patient.inspiredUntil,103)
    if(kind==='regenerator')assert.equal(patient.coveredUntil,56)
  }
})

test('Travelling keeps a real wound, a slow and the remaining personal attack delay on the new clock',()=>{
  const game=new Battle(40,1,{seed:377,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=game.basin!
  assert.ok(b.journey!.join(game.heroes[0],'graveKnight'))
  const u=b.units(0).find(u=>u.hp)!
  u.wait=.7
  u.struckAt=game.tick-55
  u.slowedUntil=game.tick+21
  const {p,u:troop}=expedition('graveKnight')
  Object.assign(troop,passTraining(b,u,0))
  const ready=troop.cooldown
  assert.ok(ready>0)
  assert.equal(troop.struckAt,-55)
  assert.equal(troop.slowedUntil,21)
  run(p,10)
  restoreTraining(b,p,u,troop)
  assert.equal(u.wait,(ready-10)/60)
  assert.equal(u.struckAt,game.tick-65)
  assert.equal(u.slowedUntil,game.tick+11)
})

test('A pass healer can still save a wounded commander, but not a rival commander',()=>{
  const {p,u}=expedition('healer')
  const enemy=expedition('warrior').p
  enemy.troops=[]
  p.hero.hp=220
  Object.assign(enemy.hero,{x:u.x+15,y:u.y,hp:5})
  stepParties([{p,input:neutral()},{p:enemy,input:neutral()}],true)
  assert.equal(p.hero.hp,220+TYPES.healer.damage)
  assert.equal(enemy.hero.hp,5)
})
