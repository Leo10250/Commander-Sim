import type { Basin } from './basin'
import { kindIndex } from './content'
import { hostileCreatures } from './cityWatch'
import { dist2, type Vec } from './model'
import { healHero } from './vitals'
import { STORE_LIMIT, stock } from './wealth'
import { makeStarQuest, questStep, type StarQuest } from './starQuest'
import { guardStreet } from './starStreet'
import { advanceWorks, createWorks, worksOrder, type StarWorks, type WorkOrder } from './starWorks'
import { createDefense, defenseOrder, type DefenseOrder } from './starDefense'
import { advanceGuard, createGuard, guardOrder, recruitWatch, type GuardOrder } from './starGuard'
import { createForts, fortOrder, type FortOrder, type FortState } from './starFort'
import { createNetwork, advanceNetwork, networkOrder, refreshSeat, type StarNetwork, type NetworkOrder } from './starNetwork'

// One local chapter, with separate permissions to run projects and ratify a new age.
export const runes=['leaf','bell','wind','ember','flow','seal'] as const
export type Rune=typeof runes[number]
type Course='garden'|'watch'
export type StarOrder='lead'|'realm'|'ratify'|'hold'|'ascend'|'dismiss'|'cast'|'tower'|Course|Rune|WorkOrder|DefenseOrder|GuardOrder|NetworkOrder|FortOrder
export type StarAge=Vec & {
  era:1|2; phase:'mentor'|'core'|'craft'|'trial'|'ready'|'festival'|'reign'
  tech:Rune[]; plan?:Course; live:boolean; quest:StarQuest
  auto:boolean; consent:boolean; since:number; priority?:Rune; study:number
  charge:number; pulses:number; harvest:number; repelled:number; healing:number
  castAt:number; flare?:Vec; healedAt:number; raised?:number; mage?:'joined'|'trained'
  mentorBy?:'group'|'hero'; coreBy?:'group'|'hero'; captain?:string
  nectar:number
  street:boolean; towerAt?:number; towerReady?:true; bolt?:Vec & {tick:number}
  works?:StarWorks; wallProgress?:number; network?:StarNetwork; forts?:FortState
}

export const runeTime=360
export const channelTime=420
export const recharge=(v:StarAge)=>v.era===2?90:180
export const academyBonus=(v:StarAge)=>v.works?.done.includes('academy')&&v.works.defense?.hp.academy!==0?100:0
export const starDamage=(v:StarAge)=>(v.era===2?500:v.tech.includes('ember')?195:105)+academyBonus(v)
export const reach=(v:StarAge)=>v.era===2?280:v.tech.includes('wind')?200:140
export const outlet=(v:StarAge)=>v.plan==='watch'?{x:v.x+259,y:v.y+66}:{x:v.x-177,y:v.y+155}
export const researching=(v:StarAge)=>v.priority??runes.find(k=>!v.tech.includes(k)&&canStudy(v,k))
export function canStudy(v:StarAge,k:Rune){
  if(k==='seal')return !!v.coreBy
  if(k==='flow'||k==='wind')return !!v.mentorBy
  return true
}

export type StarStart=Pick<StarAge,'auto'|'consent'|'street'> & {construction?:boolean; defense?:boolean; network?:boolean;forts?:boolean}
const isRune=(order:StarOrder):order is Rune=>runes.some(k=>k===order)
export function startStarAge(b:Basin,{auto,consent,street,construction,defense,network,forts}:StarStart={auto:false,consent:false,street:false}){
  const j=b.journey!
  j.found(kindIndex.healer,{shape:2,pattern:3,emblem:2})
  if(!j.founded||b.game.partner)return
  const {x,y}=b.frontier!.towns[j.seat]
  for(const k of ['knight','shield','archer'] as const)j.join({x:x-40,y:y+60},k)
  j.reports.length=0
  Object.assign(b.game.heroes[0],{x,y:y+52})
  const v:StarAge={x,y,street,era:1,phase:'mentor',tech:[],live:false,quest:makeStarQuest(b),
    auto,consent,since:b.game.tick,study:0,charge:0,pulses:0,harvest:0,repelled:0,
    healing:0,castAt:-600,healedAt:-600,nectar:0}
  if(street&&construction)v.works=createWorks(b.game.tick)
  b.starAge=v
  if(v.works&&defense){
    v.works.defense=createDefense(createGuard())
    if(network)v.network=createNetwork(b,v)
    if(forts&&v.network){
      v.forts=createForts(b,v)
      recruitWatch(b,v)
    }
    advanceGuard(b,v)
  }
  b.survey[0].refresh(b,0)
  return ()=>advance(b,v)
}

function phase(b:Basin,v:StarAge,next:StarAge['phase']){
  v.phase=next
  v.since=b.game.tick
}

function strike(b:Basin,p:Vec,r:number,power:number,hero=false){
  let hits=0
  for(const m of hostileCreatures(b,0)){
    if(!m.hp||dist2(p,m)>r*r)continue
    const before=m.hp
    if(b.wild.damage(m,power,0,true,true)&&hero)b.game.heroes[0].kills++
    if(before>m.hp)hits++
  }
  return hits
}

function cast(b:Basin,v:StarAge){
  const h=b.game.heroes[0],now=b.game.tick
  if(!h.hp||h.back||now-v.castAt<recharge(v))return
  v.castAt=now
  v.flare={x:h.x,y:h.y}
  const power=starDamage(v)
  if(strike(b,h,reach(v),power+(v.nectar?250:0),true)&&v.nectar)v.nectar--
  b.fight.warn('ward',0,h,h,reach(v),2,0)
  if(v.phase==='trial'&&dist2(h,outlet(v))<180**2)v.charge+=140
}

function ascend(b:Basin,v:StarAge){
  if(v.phase!=='ready'||v.era!==1)return
  v.era=2
  v.raised=b.game.tick
  phase(b,v,'festival')
  const j=b.journey!
  if(j.join({x:v.x+80,y:v.y+76},'mage'))v.mage='joined'
  else {
    const recruit=b.units(0).find(u=>u.hp&&!u.recovering&&u.kind==='archer')
    if(recruit){b.train(recruit,'mage');v.mage='trained'}
  }
  b.game.emit('return',0,v)
}

export function starOrder(b:Basin,order:StarOrder){
  const v=b.starAge
  if(!v||b.game.outcome!==null)return
  switch(order){
    case 'tower':
      if(v.works)return worksOrder(b,v,'build:tower')
      if(v.street)v.towerAt??=b.game.tick
      return
    case 'cast':return cast(b,v)
    case 'lead':case 'realm':
      if(v.era===1)v.auto=order==='realm'
      return
    case 'hold':case 'ratify':
      if(v.era===1)v.consent=order==='ratify'
      return
    case 'ascend':return ascend(b,v)
    case 'dismiss':
      if(v.phase==='festival')phase(b,v,'reign')
      return
    case 'garden':case 'watch':
      if((v.phase==='craft'||v.live)&&v.plan!==order){
        v.plan=order
        v.charge=0
      }
      return
    default:
      if(order.startsWith('fort:'))return fortOrder(b,v,order as FortOrder)
      if(order.startsWith('net:'))return networkOrder(b,v,order as NetworkOrder)
      if(order.startsWith('guard:'))return guardOrder(b,v,order as GuardOrder)
      if(order.startsWith('defense:')||order.startsWith('repair:')){
        defenseOrder(b,v,order as DefenseOrder)
        refreshSeat(b,v)
        return
      }
      if(!isRune(order))return worksOrder(b,v,order)
      if(canStudy(v,order)&&!v.tech.includes(order))v.priority=order
  }
}

// A full granary converts the harvest to a portable spell charge.
function pulse(b:Basin,v:StarAge){
  const p=outlet(v)
  if(v.plan==='garden'){
    const s=b.journey!.nations.view.stores[0],n=stock(s,'fruit')
    if(n<STORE_LIMIT){s.stock.fruit=n+1;v.harvest++}
    else v.nectar=Math.min(3,v.nectar+1)
    const h=b.game.heroes[0]
    if(h.hp&&dist2(h,v)<410**2)v.healing+=healHero(h,155)
    b.fight.warn('ward',0,p,p,120,4,0)
  }else{
    v.repelled+=strike(b,p,350,480)
    b.fight.warn('ward',0,p,p,230,8,0)
  }
  b.game.emit('return',0,p)
  v.charge=0
  v.pulses++
  if(v.phase==='trial'&&v.pulses>=2)phase(b,v,'ready')
}

function advance(b:Basin,v:StarAge){
  const j=b.journey!,now=b.game.tick,h=b.game.heroes[0]
  if(b.game.outcome!==null||j.pass?.expedition)return
  if(v.works)advanceWorks(b,v)
  if(v.network)advanceNetwork(b,v)
  const rune=researching(v)
  if(rune)v.study+=academyBonus(v)?2:1
  if(rune&&v.study>=runeTime){
    v.tech.push(rune)
    v.priority=undefined
    v.study=0
    b.game.emit('return',0,v)
  }
  if(v.tech.includes('leaf')&&h.hp&&now-v.healedAt>=360&&healHero(h,65))v.healedAt=now
  if(v.phase==='mentor'||v.phase==='core'){
    const goal=v.phase,q=v.quest
    if(q.group)v.captain=q.group.name
    const by=questStep(b,q,goal,v.auto)
    if(by){
      // A personal lesson or delivery masters the newly unlocked rune immediately.
      // The scribes keep their progress on the study already in hand.
      if(by==='hero')v.tech.push(goal==='mentor'?'flow':'seal')
      if(goal==='mentor'){
        v.mentorBy=by
        phase(b,v,'core')
      }else{
        v.coreBy=by
        phase(b,v,'craft')
      }
    }
  }
  if(v.street)guardStreet(b,v)
  if(v.phase==='craft'){
    if(!v.plan&&v.auto&&now-v.since>=360)v.plan='garden'
    if(v.plan&&v.tech.includes('flow')&&v.tech.includes('seal')){
      phase(b,v,'trial')
      // A real attack on the eastern gate gives the seal a target.
      if(v.plan==='watch'){
        const p=outlet(v)
        // A finished tower can repel the first pair before the ward pulses.
        for(const dx of v.towerReady?[144,204]:[144])
          for(const dy of [-40,40])j.unliving.spawn('revenant',{x:p.x+dx,y:p.y+dy},0)
      }
    }
  }
  if(v.phase==='trial'||v.live){
    const interval=v.phase==='trial'?channelTime:900
    if(++v.charge>=interval){pulse(b,v);v.live=true}
  }
  if(v.phase==='ready'&&v.consent&&now-v.since>=300)ascend(b,v)
}
