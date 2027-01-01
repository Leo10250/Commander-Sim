import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { guestOrder } from '../src/game/adventureOrders'
import { CampaignSave } from '../src/game/campaignSave'
import { choiceTicks, type WeaponDecision, type WeaponOffer } from '../src/game/weaponChoice'
import { weapons } from '../src/game/treasures'
import { wildPlaces } from '../src/game/wilderness'
import { weaponOffer, weaponStyle } from '../src/view/weaponOffer'
import { itemName } from '../src/view/treasureText'
import { RoadFeed } from '../src/view/roadFeed'
import { ARMORS, WEAPONS, defaultPlan, type Scenario } from '../src/game/content'
import { controlActions, memory, spawn } from '../src/game/heroControl'
import { STEP, neutral } from '../src/game/model'
import { strikePower } from '../src/game/skillRules'
import { attackShape } from '../src/game/weapons'
import { gearComparison, gearStats } from '../src/view/gearComparison'

test('Tap rate matches the actual repeat interval for every armor, weapon and recovery perk',()=>{
  for(const armor of ARMORS)for(const weapon of WEAPONS)for(const talents of [0,2]){
    const h={...spawn(0,false),weapon,growth:2,talents}
    const team={plan:{...defaultPlan(),weapon,armor},adventurer:true as const,mastery:2,rageUntil:0}
    const m=memory(), cmd={...neutral(),auto:true}
    const stats=gearStats(h,team,true,weapon,armor)
    let interval=0
    for(let tick=0;tick<60;tick++){
      controlActions(h,m,cmd,{
        tick,team,soloGrowth:true,spend:()=>true,dash:()=>{},autoAim:()=>0,
      })
      if(tick && h.act==='light' && h.time===0){interval=tick;break}
      h.time+=STEP
    }
    assert.ok(interval)
    assert.equal(stats.rate,Number((1/(interval*STEP)).toFixed(1)),[weapon,armor,talents].join('/'))
  }
})

test('Damage and reach follow progression, without temporary boosts or a borrowed body',()=>{
  const h={...spawn(0,false),growth:8,talents:504,weapon:'bow' as const}
  const team={plan:defaultPlan(),adventurer:true as const,mastery:8,rageUntil:0}
  const expected=gearStats(h,team,true,'bow','mail')
  assert.equal(expected.tap,strikePower(h,'light',team,0,true))
  assert.equal(expected.hold,strikePower(h,'heavy',team,0,true))
  assert.equal(expected.reach,attackShape(h,'light').reach)
  const base=gearStats({...h,growth:0,talents:undefined},team,true,'bow','mail')
  assert.ok(expected.tap>base.tap && expected.reach>base.reach && expected.rate>base.rate)
  const borrowed={...h,buff:2,back:3,kind:'warrior' as const}
  const boosted={...team,rageUntil:500}
  assert.deepEqual(gearStats(borrowed,boosted,true,'bow','mail'),expected)
  assert.deepEqual(gearStats({...h,buff:2},boosted,true,'bow','mail'),expected)
  assert.equal(gearStats(h,team,false,'bow','mail').tap,strikePower(h,'light',team,0,false))
})

test('Each swap updates the comparison baseline without changing the actual equipment',()=>{
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const kit=game.basin!.journey!.treasures
  const current=game.summary()
  assert.match(gearComparison(current,{weapon:'bow'}),/class="better">\(\+202\)/)
  assert.match(gearComparison(current,{armor:'plate'}),/class="better">\(-0\.2\)/)
  assert.doesNotMatch(gearComparison(current,{weapon:'sword'}),/better|worse/)
  assert.equal(game.heroes[0].weapon,'sword')
  assert.ok(kit.award('glacier',game.heroes[0]))
  assert.doesNotMatch(gearComparison(game.summary(),{weapon:'bow'}),/better|worse/)
  assert.match(gearComparison(game.summary(),{weapon:'sword'}),/class="worse">\(-202\)/)
  assert.equal(game.heroes[0].weapon,'bow')
})

function campaign(expedition=false) {
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]}
  if(expedition)scenario.expedition=true
  const game=new Battle(40,1,scenario,true)
  const b=game.basin!,j=b.journey!,kit=j.treasures
  const chest=wildPlaces().find((_,i)=>kit.cache(i).some(item=>item in weapons))!
  const hero=game.heroes[0]
  return {game,b,j,kit,chest,hero,scenario}
}

const choice=(offer:WeaponOffer,action:WeaponDecision['action']):WeaponDecision=>({
  type:'weaponChoice',round:1,...offer,action,
})

test('A new weapon stays in the bag until selected, and keeping or deferring are distinct',()=>{
  const {game,j,kit,chest,hero}=campaign()
  const v=j.hoard
  kit.open(chest,hero)
  const first=v.offer!
  assert.ok(first && v.found.includes(first.id))
  assert.equal(v.worn.weapon,undefined)
  const card=weaponOffer(game.summary(),first,()=> '')
  assert.ok(card.includes(itemName(first.id)))
  for(const action of ['equip','keep','later'])assert.ok(card.includes('pick-'+action+'-'+first.id))
  const feed=new RoadFeed()
  feed.update(1,game.tick,j.reports,false)
  assert.ok(feed.entries.some(e=>e.kind==='gear'&&e.offered))
  assert.equal(kit.chooseWeapon(choice(first,'equip')),true)
  assert.equal(hero.weapon,weapons[first.id])
  assert.equal(kit.chooseWeapon(choice(first,'keep')),false)
  game.tick++
  const next=first.id==='glacier'?'sunfall':'glacier'
  assert.equal(kit.award(next,hero),true)
  assert.equal(v.worn.weapon,first.id)
  assert.equal(kit.chooseWeapon(choice(v.offer!,'keep')),true)
  assert.equal(v.pending,undefined)
  assert.equal(v.worn.weapon,first.id)
  assert.ok(v.found.includes(next))
  assert.equal(kit.award(next,hero),false)
  assert.equal(v.offer,undefined)
  const extra=first.id==='vein'?'vortex':'vein'
  assert.equal(kit.award(extra,hero),true)
  const third=choice(j.hoard.offer!,'later')
  assert.equal(kit.chooseWeapon(third),true)
  assert.equal(v.worn.weapon,first.id)
  assert.deepEqual(v.pending,[extra])
  assert.equal(kit.chooseWeapon({...third,action:'equip'}),false)
  kit.equip('weapon',extra)
  assert.equal(hero.weapon,weapons[extra])
  assert.equal(v.pending,undefined)
})

test('Co-op decisions belong to the finder and expire without changing either hand',()=>{
  const {game,kit,chest,hero}=campaign(true)
  const guest=game.captain(1)
  kit.open(chest,guest)
  const bag=kit.forSeat(1)
  const order=choice(bag.offer!,'equip')
  assert.equal(kit.view.offer,undefined)
  assert.equal(kit.chooseWeapon(order),false)
  assert.equal(guestOrder(order,game),true)
  for(const invalid of [{at:-1},{id:'wrong'},{action:'sell'},{round:2},{forged:true}])
    assert.equal(guestOrder({...order,...invalid},game),false)
  game.withPartner(()=>assert.equal(kit.chooseWeapon(order),true))
  assert.equal(guest.weapon,weapons[order.id])
  assert.equal(hero.weapon,'sword')
  assert.equal(guestOrder(order,game),false)
  game.tick++
  const next=order.id==='harvest'?'vein':'harvest'
  assert.ok(kit.award(next,guest))
  const later=choice(bag.offer!,'equip')
  game.tick+=choiceTicks
  kit.advance()
  assert.equal(bag.offer,undefined)
  assert.equal(guestOrder(later,game),false)
  assert.deepEqual(bag.pending,[next])
  assert.equal(guest.weapon,weapons[order.id])
})

test('An offer survives saving, and a second pickup cannot be accepted by a stale click',async()=>{
  const {game,kit,chest,hero,scenario}=campaign()
  const save=new CampaignSave(game,scenario)
  kit.open(chest,hero)
  const order=choice(kit.view.offer!,'equip')
  const loaded=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const restored=loaded.save.battle.basin!.journey!.treasures
  assert.equal(restored.chooseWeapon(order),true)
  assert.equal(restored.view.worn.weapon,order.id)
  game.tick++
  const next=order.id==='sunfall'?'glacier':'sunfall'
  assert.ok(kit.award(next,hero))
  assert.equal(kit.chooseWeapon(order),false)
  assert.deepEqual(kit.view.pending,[order.id,next])
  assert.equal(hero.weapon,'sword')
  assert.equal(kit.chooseWeapon(choice(kit.view.offer!,'equip')),true)
  assert.deepEqual(kit.view.pending,[order.id])
})


test('A stored blade can be entrusted, and its return does not replace a different rare weapon',()=>{
  const {game,b,j,kit,hero}=campaign()
  if(!b.units(0).some(u=>u.hp))assert.ok(j.join(hero,'warrior'))
  const captain=b.units(0).find(u=>u.hp)!
  Object.assign(captain,{merit:10,x:hero.x+36,y:hero.y})
  kit.award('sunfall',hero)
  game.tick++
  kit.award('vortex',hero)
  const order=choice(kit.view.offer!,'equip')
  j.relics.exchange('vortex',captain.serial,'lend')
  assert.ok(j.relics.away('vortex'))
  assert.equal(kit.view.offer,undefined)
  assert.equal(kit.view.pending,undefined)
  assert.equal(kit.chooseWeapon(order),false)
  j.relics.exchange('vortex',captain.serial,'recover')
  assert.equal(j.relics.away('vortex'),false)
  assert.equal(kit.view.worn.weapon,'sunfall')
  assert.ok(kit.view.found.includes('vortex'))
  assert.equal(kit.view.latest?.stored,true)
  for(const w of WEAPONS)assert.ok(weaponStyle(w).includes(' · '))
})
