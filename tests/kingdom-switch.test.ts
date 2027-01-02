import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { callTarget, captainFocus } from '../src/game/breach'
import { campaignView } from '../src/game/captainFront'
import { Conquest } from '../src/game/conquest'
import { defaultPlan } from '../src/game/content'
import { pursuit, sendFieldOrder } from '../src/game/fieldCommand'
import { flagRequirement } from '../src/game/flagRules'
import { SIDES, foe, type Kingdoms, type Side, type Vec } from '../src/game/model'
import { visitBlock } from '../src/game/residentVisits'
import { friendlyPost, friendlySite, townDestination } from '../src/game/selection'
import { updateSquads } from '../src/game/squads'
import { FieldIntel } from '../src/game/vision'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function world(kingdoms?: Kingdoms) {
  const g = withEscorts(new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, expedition:true, borderlands:true,
    plans:[defaultPlan(), defaultPlan()], kingdoms,
  }, true))
  const b = g.basin!, j = b.journey!
  const frame = (seat:Side) => g.asCaptain(seat, () => unpackExpedition(pack(g)))
  const troops = (seat:Side) => b.units(0).filter(u => u.hp && u.captain === seat)
  return {g, b, j, frame, troops}
}

function move(u:Vec, p:Vec, dx=0, dy=0) {
  u.x = p.x + dx
  u.y = p.y + dy
}

test('Only the host of a live two-country expedition can change relations', () => {
  const shared = world().g
  assert.equal(shared.setKingdoms('war'), false)
  assert.equal(shared.kingdoms, undefined)
  assert.equal(shared.basin!.realms, undefined)
  assert.equal(new Battle(0).setKingdoms('peace'), false)
  const {g} = world('peace')
  assert.equal(g.withPartner(() => g.setKingdoms('war')), false)
  assert.equal(g.setKingdoms('shared' as Kingdoms), false)
  assert.equal(g.kingdoms, 'peace')
  assert.ok(g.setKingdoms('peace'))
  g.outcome = 0
  assert.equal(g.setKingdoms('war'), false)
  assert.equal(g.kingdoms, 'peace')
})

for (const opening of ['peace','war'] as const)
  test(opening + ' · both views switch the border immediately, preserving rosters, distant fog and personal orders', () => {
    const {g, b, frame, troops} = world(opening)
    const before = SIDES.map(seat => g.asCaptain(seat, () => {
      const units = troops(seat)
      const post = {x:3200, y:2300, mission:'guard' as const, site:-1, post:-1}
      assert.equal(sendFieldOrder(b,0,[units[0].slot],post), 1)
      return {order:b.teams[0].squads[0], roster:units.map(u => u.serial), limit:b.realms!.limit}
    }))
    const intel = [new FieldIntel(), new FieldIntel()]
    for (const mode of ['peace','war','peace','war'] as const) {
      assert.ok(g.setKingdoms(mode))
      for (const seat of SIDES) {
        const f = frame(seat), v = f.basin!, r = v.journey!.realms!
        assert.equal(r.mode, mode)
        assert.equal(r.captain, seat)
        assert.equal(r.limit, before[seat].limit)
        assert.equal(r.population, 2)
        assert.deepEqual(troops(seat).map(u => u.serial),before[seat].roster)
        assert.equal(b.realms!.team(seat).squads[0],before[seat].order)
        assert.equal(v.teams[0].squads[0]?.mission, 'guard')
        intel[seat].project(f,0)
        assert.equal(!!f.partner!.hp,mode==='peace')
      }
    }
    assert.equal(g.tick,0)
  })

test('Two companies in melee stop hurting each other on the next simulation tick', () => {
  const {g,b,troops}=world('peace')
  b.creatures=[]
  const {x,y}=g.captain(0)
  for (const seat of SIDES) {
    move(g.captain(seat),{x,y},45*seat)
    const [left,archer]=troops(seat)
    Object.assign(left,{x:x+15+14*seat,y:y+20,wait:0})
    move(archer,{x,y},0,320+350*seat)
  }
  const guards=SIDES.map(seat=>troops(seat)[0])
  const health=()=>guards.map(u=>u.hp)
  const initial=health()
  g.advance()
  g.advance()
  assert.deepEqual(health(),initial)
  assert.ok(g.setKingdoms('war'))
  for(let n=0;n<30;n++)g.advance()
  const wounded=health()
  assert.ok(wounded.every((hp,i)=>hp<initial[i]))
  for(const seat of SIDES){
    const {x,y}=g.captain(foe(seat))
    g.captain(seat).guide={x,y,radius:0,target:true}
  }
  assert.ok(g.setKingdoms('peace'))
  for(const seat of SIDES)assert.equal(g.captain(seat).guide,undefined)
  for(const u of guards)u.wait=0
  for(let n=0;n<120;n++){
    g.advance()
    assert.ok(health().every((hp,i)=>hp>=wounded[i]))
  }
})

test('War opens a real takeover, peace closes it and a guest can visit the owner again without changing the flag', () => {
  const {g,b,j,frame,troops} = world('peace')
  const town = b.frontier!.towns[1]
  b.creatures = []
  move(g.captain(0),town)
  assert.ok(j.found(-1))
  const post = b.land.add(0,-1,'bastion',{x:town.x+260,y:town.y},true)
  const index = b.buildings.indexOf(post)
  move(g.captain(0),town,650)
  for (const u of troops(0)) move(u,town,620)
  move(g.captain(1),town,88)
  const own = b.realms!.townsOf(0)
  const testBorder = (mode:Kingdoms) => {
    assert.ok(g.setKingdoms(mode))
    g.asCaptain(1, () => {
      assert.equal(b.realms!.canClaim(town),mode==='war')
      assert.equal(visitBlock(b,town),mode==='war'?'rival':undefined)
      assert.equal(b.realms!.buildingOwner(post),0)
      for (const v of [b,frame(1).basin!]) {
        assert.equal(flagRequirement(v,town),mode==='war'?'transfer':'peace')
        assert.equal(friendlySite(v,0,town.site),mode==='peace')
        assert.equal(friendlyPost(v,0,index),mode==='peace')
      }
      assert.equal(friendlySite(b,0,town.site,true),false)
      if (mode==='peace') assert.equal(j.found(-1),false)
      assert.deepEqual(b.realms!.townsOf(0),own)
    })
  }
  testBorder('peace')
  const allyOrder = g.asCaptain(1, () => townDestination(b,0,town))
  const [helper, gun] = troops(1)
  const dead = g.asCaptain(1,()=>j.unliving.spawn('ghoul',town,-1,true))
  const siege = {mission:'siege' as const, site:-1, post:index, x:post.x+12, y:post.y}
  assert.equal(g.asCaptain(1,()=>sendFieldOrder(b,0,[],{...siege,mission:'guard'},[dead.id])),0)
  assert.equal(dead.undead.command?.order,'hold')
  assert.equal(g.asCaptain(1,()=>sendFieldOrder(b,0,[helper.slot],allyOrder)),1)
  testBorder('war')
  assert.equal(dead.undead.command?.order,'follow')
  const assault = g.asCaptain(1, () => townDestination(b,0,town))
  g.asCaptain(1, () => {
    assert.equal(b.teams[0].squads[0]?.mission,'return')
    assert.equal(sendFieldOrder(b,0,[helper.slot],allyOrder),'blocked')
    assert.equal(sendFieldOrder(b,0,[helper.slot],assault),1)
    assert.equal(sendFieldOrder(b,0,[gun.slot],siege),2)
    j.beginCampaign()
    j.conquest!.lost.push({town:town.id,flag:'rival'})
    assert.equal(campaignView(b)!.lost.length,1)
  })
  testBorder('peace')
  g.asCaptain(1, () => {
    assert.equal(campaignView(b)!.lost.length,0)
    assert.equal(sendFieldOrder(b,0,[helper.slot],assault),'blocked')
    assert.equal(sendFieldOrder(b,0,[gun.slot],siege),'blocked')
    updateSquads(b,0)
    assert.ok(b.teams[0].squads.every(q=>!q||q.mission==='return'))
  })
  testBorder('war')
  assert.ok(g.asCaptain(1, () => j.found(-1)))
  assert.ok(g.setKingdoms('peace'))
  assert.equal(b.realms!.owner(town),1)
})

for (const seat of SIDES)
  test('Captain '+seat+' · peace breaks pursuit and restores the original watch, including summoned troops', () => {
    const {g,b,j,troops} = world('war')
    b.creatures=[]
    const hero=g.captain(seat),target=g.captain(foe(seat)),[soldier]=troops(seat)
    move(target,hero,75)
    move(soldier,hero,20)
    b.survey[0].refresh(b,0)
    const {prior,attack,monsters} = g.asCaptain(seat, () => {
      const monsters = [j.unliving.spawn('ghoul',hero,-1,true),j.unliving.spawn('knight',hero,-1,true)]
      assert.equal(sendFieldOrder(b,0,[soldier.slot],{x:hero.x+400,y:hero.y,site:-1,post:-1,mission:'guard'}),1)
      const prior=b.teams[0].squads[0]!
      const goal={x:target.x,y:target.y,site:-1,post:-1,mission:'attack' as const}
      assert.equal(sendFieldOrder(b,0,[soldier.slot],goal,monsters.map(m=>m.id)),1)
      const attack=b.teams[0].squads[0]!
      assert.equal(pursuit.get(attack),target)
      assert.ok(monsters.every(m=>m.undead.command?.order==='charge'))
      callTarget(b,hero,target)
      assert.equal(captainFocus(b,hero),target)
      return {prior,attack,monsters}
    })
    assert.ok(g.setKingdoms('peace'))
    assert.equal(pursuit.has(attack), false)
    assert.equal(b.realms!.team(seat).squads[0],prior)
    assert.equal(soldier.group,1)
    assert.ok(monsters.every(m=>m.undead.command?.order==='follow' && !m.undead.command.post))
    assert.ok(g.setKingdoms('war'))
    assert.equal(captainFocus(b,hero),undefined)
  })

for (const reopen of [false,true])
  test('A shell aloft at ceasefire spares allied heroes, guards, summons and walls while still hitting the AI'+
    (reopen?' even after immediate redeclaration':''),()=>{
    const {g,b,j,troops}=world('war')
    const town=b.frontier!.towns[1],target=g.captain(0),gunner=g.captain(1)
    b.creatures=[]
    move(target,town)
    assert.ok(j.found(-1))
    const tower=b.land.add(0,-1,'bastion',town,true)
    const [guard]=troops(0),[caller]=troops(1)
    b.frontier!.roadsfolk!.postWardens(town,town,1)
    const warden=b.frontier!.view.folk!.find(v=>v.posted&&v.home===town.id)!
    const dead=j.unliving.spawn('ghoul',town,-1,true),ai=g.heroes[1]
    move(gunner,town,360)
    move(caller,town,370)
    for(const v of [guard,warden,dead,ai])move(v,town)
    target.invuln=ai.invuln=0
    g.tick=7
    const health=()=>[target.hp,guard.hp,warden.hp,dead.hp,tower.hp]
    const before=health(),hp=ai.hp
    assert.ok(b.fight.warn('shell',0,caller,target,75,.01,25))
    assert.ok(g.setKingdoms('peace'))
    if(reopen)assert.ok(g.setKingdoms('war'))
    b.fight.update()
    assert.deepEqual(health(),before)
    assert.ok(ai.hp<hp)
    assert.ok(g.setKingdoms('war'))
    g.tick+=40 // Let the first shell warning clear.
    assert.ok(b.fight.warn('shell',0,caller,target,75,.01,25))
    b.fight.update()
    assert.ok(health().every((hp,i)=>hp<before[i]))
    assert.equal(g.seatId,0)
  })

for(const kind of ['sunwing','fireDrake','dragon'] as const)
  test(kind+' fire generated after a truce keeps its originating shot’s ceasefire',()=>{
    const {g,b,troops}=world('war')
    const [source]=troops(1), target=g.captain(0)
    b.train(source,kind)
    target.invuln=0
    move(source,target,170)
    const hp=target.hp
    g.tick=7
    assert.ok(b.fight.warn(kind==='dragon'?'dive':'shell',0,source,target,56,.01,20,source))
    assert.ok(g.setKingdoms('peace'))
    assert.ok(g.setKingdoms('war'))
    b.fight.update()
    assert.ok(b.zones.some(z=>z.kind==='fire'&&z.captain===1))
    assert.equal(target.hp,hp)
  })

test('A war declaration does not invent a conquest, but taking a neutral flag at war still creates a report',()=>{
  const {g,b,j}=world('peace')
  const town=b.frontier!.towns[1]
  move(g.captain(0),town)
  b.survey[0].refresh(b,0)
  const capture=()=>g.asCaptain(1,()=>{
    b.land.occupy(town.site,0)
    b.realms!.occupiedSite(town.site,1)
    town.owner=0
  })
  const neutral=new Conquest(b)
  capture()
  const allied=new Conquest(b)
  const transitions=()=>j.reports.filter(r=>r.kind==='territory'&&r.town===town.id).length
  const before=transitions()
  assert.ok(g.setKingdoms('war'))
  allied.advance(false)
  assert.equal(transitions(),before)
  neutral.advance(false)
  assert.equal(transitions(),before+1)
})

test('A giant can finish its swing against the AI without reviving a strike on a former rival',()=>{
  const {g,b,j}=world('war')
  const peer=g.captain(1),hero=g.captain(0),ai=g.heroes[1]
  b.creatures=[]
  move(peer,hero,45)
  move(ai,peer,6)
  peer.invuln=ai.invuln=0
  const giant=j.unliving.spawn('giant',hero,-1,true)
  move(giant,hero)
  const hp=peer.hp,red=ai.hp
  g.tick=1
  j.unliving.guard.act(giant,hero)
  assert.ok(giant.undead.cast)
  assert.ok(g.setKingdoms('peace'))
  assert.ok(g.setKingdoms('war'))
  g.tick=giant.undead.cast
  j.unliving.guard.act(giant,hero)
  assert.equal(peer.hp,hp)
  assert.ok(ai.hp<red)
})

test('A truce interrupts an undead grab and a hostile trap without stopping the allied army',()=>{
  const {g,b,j}=world('war')
  const foe=g.captain(1),hero=g.captain(0)
  b.creatures=[]
  move(foe,hero,45)
  foe.invuln=0
  const ghoul=j.unliving.spawn('ghoul',hero,-1,true)
  move(ghoul,foe,-10)
  g.tick=1
  j.unliving.guard.act(ghoul,hero)
  assert.ok(ghoul.undead.cast)
  assert.ok(b.fight.warn('trap',0,hero,foe,42,5,50))
  const hp=foe.hp
  assert.ok(g.setKingdoms('peace'))
  assert.equal(ghoul.undead.cast,undefined)
  for(let n=0;n<18;n++){
    g.tick+=2
    j.unliving.guard.act(ghoul,hero)
    b.fight.update()
  }
  assert.equal(foe.hp,hp)
  assert.ok(ghoul.hp)
  assert.equal(ghoul.undead.captain,0)
  assert.ok(b.zones.some(z=>z.kind==='trap'))
})

test('A ward follows current alliances. A peacetime projectile cannot become hostile halfway through flight',()=>{
  const {g,b}=world('peace')
  const a=g.captain(0),other=g.captain(1)
  other.invuln=0
  move(other,a,45)
  const hp=other.hp
  g.tick=3
  assert.ok(b.fight.warn('ward',0,a,other,88,5,0))
  assert.ok(b.fight.ward(0,other))
  assert.ok(b.fight.warn('volley',0,a,other,88,.01,25))
  assert.ok(g.setKingdoms('war'))
  assert.equal(b.fight.ward(0,other),false)
  b.fight.update()
  assert.equal(other.hp,hp)
  assert.ok(g.setKingdoms('peace'))
  assert.ok(b.fight.ward(0,other))
})
