import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { readyJ } from '../src/game/mastery'
import { Button, HERO_HP, neutral } from '../src/game/model'
import { ADVENTURE_RANKS, maxDeeds, styleBlock } from '../src/game/skillRules'
import { fieldHealth, maxHealth, maxStamina } from '../src/game/vitals'
import { pack, unpack, unpackSolo } from '../src/game/wire'
import { RoadFeed } from '../src/view/roadFeed'

function start(staged?:true) {
  const g = new Battle(40,1,{
    plans:[defaultPlan(),defaultPlan()],seed:351,growth:true,adventure:true,opening:true,staged,
  },true)
  const b=g.basin!
  return { g,b,h:g.heroes[0],team:b.teams[0],deeds:b.deeds! }
}

test('Combat charges the horn independently. The same achievement cannot be farmed.',()=>{
  const { b,h,team,deeds }=start()
  b.earn(h,240)
  b.earn(h,5,'parry')
  assert.deepEqual([team.parries,team.horn,team.renown,team.mastery],[1,100,0,0])
  deeds.achieve('tradeRun','0-1')
  deeds.achieve('tradeRun','0-1')
  assert.equal(team.renown,1)
  h.hp-=82
  h.stamina-=30
  deeds.achieve('settlement',1)
  assert.deepEqual([h.hp,maxHealth(h),h.stamina,maxStamina(h)],[278,360,70,100])
  deeds.defend(1,{x:h.x+800,y:h.y})
  assert.equal(team.renown,2)
  deeds.defend(1,h)
  deeds.defend(1,h,true)
  assert.equal(team.renown,3)
  deeds.achieve('kingdom',0)
  assert.deepEqual([h.hp,maxHealth(h),h.stamina,maxStamina(h)],[318,400,95,125])
})

test('A shared victory counts even when a traveler lands the last blow. A distant clear does not.',()=>{
  const {b,g,h,team}=start()
  for(let i=0;i<6;i++)g.advance()
  const town=b.frontier!.towns[0],guards=b.wild.militia(town.wild)
  Object.assign(h,{x:town.x,y:town.y})
  assert.ok(guards.length>1)
  b.wild.damage(guards[0],5000,0,true,true)
  assert.equal(team.renown,0)
  for(const m of guards.slice(1))b.wild.clash(m,5000)
  assert.equal(team.renown,1)
  const away=b.frontier!.towns.find(t=>t.wild>=0&&t.id!==town.id)!
  const other=b.wild.muster(away.wild)
  for(const m of other)b.wild.clash(m,5000)
  assert.equal(team.renown,1)
})

test('Twelve stages survive a full Solo frame and only unlock their own controls',()=>{
  for(const [rank,total] of [0,...ADVENTURE_RANKS].entries()){
    const {b,g,h,team,deeds}=start()
    for(let i=0;i<total;i++)deeds.achieve('hunt',i)
    if(total===maxDeeds)deeds.achieve('tradeRun','0-1')
    const packet=pack(g),frame=unpackSolo(packet)
    assert.throws(()=>unpack(packet))
    const hero=frame.heroes[0],view=frame.basin!.teams[0]
    assert.deepEqual([view.renown,view.mastery,hero.growth],[total,rank,rank])
    assert.equal(view.promotions?.length??0,rank)
    assert.equal(maxHealth(hero),320+40*rank)
    assert.equal(fieldHealth(hero),160+20*rank)
    assert.equal(maxStamina(hero),[100,100,125,125,125,150,150,150,175,175,175,200][rank])
    assert.equal(styleBlock(h,team,g.tick),rank<3?'rank':undefined)
    team.horn=100
    b.horn(h)
    assert.equal(readyJ(h,team,g.tick),rank<4?0:2)
    g.input(0,{...neutral(),dx:1,press:Button.dash})
    g.advance()
    assert.equal(h.act,'dash')
    assert.equal(!!h.echoUntil,rank>=3)
    assert.equal(h.stamina,maxStamina(h)-25)
  }
})

test('A promotion while down cannot revive the hero or heal a borrowed body',()=>{
  const {h,deeds}=start()
  h.hp=0
  deeds.achieve('settlement',2)
  deeds.achieve('settlement',3)
  assert.equal(h.hp,0)
  Object.assign(h,{hp:10,back:40,slot:2,stamina:43})
  deeds.achieve('settlement',4)
  deeds.achieve('settlement',5)
  assert.deepEqual([h.hp,h.stamina,maxStamina(h)],[10,43,100])
  Object.assign(h,{back:0,slot:-1})
  assert.deepEqual([maxHealth(h),maxStamina(h)],[400,125])
})

test('The promotion is readable after danger. The paused reward still plays and both stay in history.',()=>{
  const {b,deeds}=start(),feed=new RoadFeed()
  deeds.achieve('roadRescue',0)
  feed.update(1,0,b.journey!.reports,false)
  deeds.achieve('hunt',1)
  assert.equal(feed.update(1,5,b.journey!.reports,true),undefined)
  assert.equal(feed.update(1,900,[],false)?.kind,'promotion')
  assert.equal(feed.update(1,1259,[],false)?.kind,'promotion')
  assert.equal(feed.update(1,1260,[],false)?.kind,'milestone')
  assert.equal(feed.entries.length,2)
})

test('Staged battles retain the old health pool and three combat promotions',()=>{
  const {b,h,team}=start(true)
  assert.equal(b.deeds,undefined)
  b.earn(h,240)
  assert.deepEqual([maxHealth(h),team.mastery,team.renown],[HERO_HP,3,240])
})
