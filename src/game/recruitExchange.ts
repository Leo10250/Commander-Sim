import type { Infantry } from './army'
import type { Basin } from './basin'
import { isSupport, TYPES, type Kind } from './content'
import type { Specialist } from './goldrush'
import { seniority } from './merit'
import { dist2, type Vec } from './model'
import { rosterLimit } from './muster'
import { reserved } from './selection'

export type RecruitReplacement={
  slot:number; serial:number; kind:Kind; merit:number; rank:number; hp:number; role:Specialist
}

const ordinary:readonly Kind[]=['warrior','axe','hunter','archer','shield','pike']
const specialist=(role:string):role is Specialist=>role==='giant'||role==='fireDrake'||role==='gunner'
const limit=3
const quietTicks=120
const candidate=({slot,serial,kind,merit,hp}:Infantry,role:Specialist):RecruitReplacement=>
  ({slot,serial,kind,merit,hp,rank:0,role})

// Bind both jobs to one life at one camp. A stale confirmation can never
// become a normal hire or a dismissal of the next soldier in that slot.
export const replaceTarget=(site:number,c:RecruitReplacement)=>
  ['barter','replace',site,c.role,c.slot,c.serial,c.kind,c.merit].join(':')

export function guestReplacement(b:Basin,target:string){
  if(target.length>100)return false
  const [,,site,role,slot]=target.split(':',5)
  const u=b.units(0)[Number(slot)]
  return Number.isSafeInteger(+site)&&+site>0&&specialist(role)&&u?.captain===1&&u.serial>0&&
    ordinary.includes(u.kind)&&!seniority(u)&&target===replaceTarget(+site,candidate(u,role))
}

export function validReplacements(list:RecruitReplacement[],company:number[]){
  return Array.isArray(list)&&list.length<=limit&&new Set(list.map(c=>c?.slot)).size===list.length&&
    new Set(list.map(c=>c?.serial)).size===list.length&&
    list.every(c=>c&&company.includes(c.slot)&&Number.isSafeInteger(c.serial)&&c.serial>0&&
      ordinary.includes(c.kind)&&c.hp===TYPES[c.kind].hp&&Number.isSafeInteger(c.merit)&&c.merit>=0&&
      c.rank===0&&!seniority(c)&&specialist(c.role)&&c.role===list[0].role)
}

// The site and the captain on foot are checked by GoldRush. Reuse the
// same roster limits as Journey.join, including each realm's paid vacancies.
export function recruitReplacements(b:Basin,role:Specialist):RecruitReplacement[]|undefined{
  const g=b.game,j=b.journey!,h=g.heroes[0],t=b.teams[0]
  if(b.realms?b.realms.canRecruit:j.unliving.vacancies()&&t.muster!.entered<rosterLimit(t.era,t.muster))return
  if(j.pass?.expedition||j.sky.held(h)||j.war.held(h))return
  // Protect the current leader between half-second tallies without
  // publishing a new honor while building a player's offer.
  const pendingCaptain=b.honoree(0)?.slot
  const ready=b.units(0).filter(u=>{
    if(u.side||g.partner&&u.captain!==g.seatId||!u.serial||!ordinary.includes(u.kind)||
       u.hp!==TYPES[u.kind].hp||seniority(u)||dist2(h,u)>420**2)return false
    if(u.slot===h.slot||u.slot===g.partner?.slot||u.slot===t.captain||u.slot===pendingCaptain||
       u.slot===j.legion.view?.captain||
       b.companion(u)||j.guilds.member(u)||j.relics.tracksSoldier(u.serial))return false
    const order=j.banners?.tactics.directive(u)
    if(u.group||u.captive||reserved(b,u)||j.banners?.posted(u)||order&&order!=='follow'||
       t.pin&&isSupport(u.kind))return false
    if(u.hurt||u.swing||u.busy||u.offline||(u.rotation?.until??0)>g.tick||(u.returnedUntil??0)>g.tick||
       g.tick-Math.max(u.actionAt??-Infinity,u.struckAt??-Infinity)<quietTicks)return false
    return !j.sky.held(u)&&!j.war.held(u)&&!j.grove.held(u)&&!j.iron.engaged(u)&&
      !b.zones.some(q=>q.owner===0&&q.source===u.slot)
  })
  return ready.sort((a,c)=>a.merit-c.merit||a.serial-c.serial).slice(0,limit).map(u=>candidate(u,role))
}

export function exchangeRecruit(b:Basin,site:number,role:Specialist,target:string,p:Vec){
  const pick=recruitReplacements(b,role)?.find(c=>replaceTarget(site,c)===target)
  if(!pick)return
  const u=b.units(0)[pick.slot]
  // Issue a fresh serial in place without a death, a paid wave or a
  // second first-life slot. The original captain keeps the slot.
  b.journey!.banners?.tactics.forget(u)
  b.journey!.legion.lost(u)
  b.arrive(u,0,p)
  b.train(u,role)
  b.constrain(u,0)
  b.teams[0].ground=b.onGround(0)
  return pick.kind
}
