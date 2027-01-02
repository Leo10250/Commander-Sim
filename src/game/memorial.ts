import type { Infantry } from './army'
import type { Basin } from './basin'
import type { MilitaryCompany } from './companies'
import { machine, type Kind } from './content'
import type { FrontierTown } from './frontier'
import type { LegionView } from './legion'
import { dist2, type Vec } from './model'
import type { Resident } from './settlementTypes'

type Fallen={name:string;role:Kind;captain:boolean;slot:number;serial:number}
export type TownMemorial={
  home:number;town:number;color:number;at:number;last:number
  fallen:Fallen[];survivors:number;successor?:string;witness?:Resident
  raised?:number;visited?:number;honored?:number;victory?:MilitaryCompany['honours'][number]['battle'];order?:number
}
export type MemorialReport={kind:'memorial';event:'raised'|'remembered';town:number;battle:number;color:number;count:number;captain?:string;witness?:string;honored?:string}

export const MEMORIAL_REACH=156
export const memorialSite=(t:FrontierTown):Vec=>({x:t.x+103,y:t.y+232})
export const memorialId=(m:TownMemorial)=>'memorial/'+m.color+'/'+m.town+'/'+m.at

// Different campaigns can leave stones in the same square. The unvisited
// names come first. Subsequent pages keep their original battle and date.
export function townMemorials(l:LegionView|undefined,home:number){
  return (l?.memorials??[]).filter(m=>m.home===home&&m.raised!==undefined&&m.fallen.length)
    .sort((a,b)=>Number(a.visited!==undefined)-Number(b.visited!==undefined)||b.at-a.at)
}

// Names for rank and file are assigned by life, never by the reusable slot.
// Match the pre-battle muster roll even if this life has since been replaced.
const names=['Ansel','Bea','Corin','Della','Emrys','Fara','Gavin','Hester','Ida','Jory','Kit','Linden',
  'Merrin','Ned','Orla','Perrin','Quill','Ren','Sigrid','Tobin','Una','Ves','Wren','Ylva',
  'Alba','Bastian','Carys','Dorian','Edith','Finn','Greta','Hugo','Isla','Jonas','Kell','Leif',
  'Maeve','Norah','Otto','Petra','Rafe','Sabine','Tor','Ulf','Vera','Willem','Yves','Zora']
const families=['Vale','Flint','Ash','Reed','Hay','Fenn','Pine','Hill','Rook','Dale','Birch','Brook']
export function rankName(serial:number){
  const family=Math.floor(serial/names.length)
  const generation=Math.ceil(family/families.length)
  return names[serial%names.length]+(family?' '+families[(family-1)%families.length]:'')+(generation>1?' '+generation:'')
}

function survivorCount(b:Basin,c:MilitaryCompany){
  const roster=b.units(0)
  return c.members.filter(m=>!machine(roster[m.slot].kind)).length
}

export function recordLoss(b:Basin,l:LegionView,c:MilitaryCompany,u:Infantry,name?:string){
  const towns=b.frontier!.towns,home=towns[c.home]
  if(!home||machine(u.kind))return
  const now=b.game.tick,rival=b.journey!.conquest?.rival
  const siege=rival?.siege?.active,raid=rival?.raid
  const assigned=(r:{slot:number;serial:number})=>r.slot===u.slot&&r.serial===u.serial
  const defense=rival?.siege?.occupation
  const duty=siege?.ranks.some(assigned)?siege:raid?.ranks.some(assigned)?raid:
    defense&&!defense.outcome&&!defense.recalled&&defense.ranks.some(assigned)?defense:undefined
  const nearest=towns.reduce((a,t)=>dist2(u,t)<dist2(u,a)?t:a)
  const town=duty?('town'in duty?duty.town:duty.from):dist2(u,nearest)<570**2?nearest.id:-1
  const records=l.memorials??=[]
  let m=records.findLast(m=>m.raised===undefined&&m.color===c.color&&m.town===town&&m.order===duty?.ordered)
  if(!m){
    m={home:c.home,town,color:c.color,at:now,last:now,order:duty?.ordered,fallen:[],survivors:0}
    records.push(m)
  }
  const officer=c.captain?.slot===u.slot&&c.captain.serial===u.serial
  const fallen={slot:u.slot,serial:u.serial,role:u.kind,captain:officer,
    name:officer?c.captain!.name:name??rankName(u.serial)}
  if(officer)m.fallen.unshift(fallen)
  else m.fallen.push(fallen)
  m.last=now
}

// A medic who saves the same soldier takes their name off the roll.
// A new recruit in their slot cannot erase a loss.
export function correctRoll(l:LegionView,u:Infantry){
  const m=l.memorials?.findLast(m=>m.fallen.some(r=>r.slot===u.slot&&r.serial===u.serial))
  if(!m)return
  m.fallen=m.fallen.filter(r=>r.slot!==u.slot||r.serial!==u.serial)
  if(m.honored===u.serial)delete m.honored
  if(!m.fallen.length)l.memorials=l.memorials!.filter(other=>other!==m)
  else if(m.raised!==undefined)m.survivors++
  if(!m.fallen.some(r=>r.captain))delete m.successor
}

function report(b:Basin,m:TownMemorial,event:MemorialReport['event']){
  b.journey!.report({kind:'memorial',event,town:m.home,battle:m.town,color:m.color,count:m.fallen.length,
    captain:m.fallen.find(r=>r.captain)?.name,witness:m.witness?.name,honored:m.fallen.find(r=>r.serial===m.honored)?.name})
}

export function advanceMemorials(b:Basin,l:LegionView){
  if(!l.memorials?.length||b.game.tick%30)return
  const now=b.game.tick,war=b.journey!.conquest?.rival
  for(const m of l.memorials){
    if(m.raised!==undefined)continue
    const c=l.companies?.find(c=>c.color===m.color)
    if(!c)continue
    if(m.order!==undefined){
      if(war?.siege?.active?.ordered===m.order||war?.raid?.ordered===m.order)continue
      const defense=war?.siege?.occupation
      if(defense&&defense.ordered===m.order&&!defense.outcome&&!defense.recalled)continue
    }else if(now-m.last<6*60)continue
    if(c.fallen&&now-c.fallen.at<240)continue
    m.raised=now
    m.survivors=survivorCount(b,c)
    if(m.fallen.some(r=>r.captain))m.successor=c.captain?.name
    m.victory=c.honours.find(h=>h.at>=m.at&&h.town===m.town)?.battle
    const people=b.frontier!.towns[m.home].life?.residents
    const witness=people?.find(r=>r.craft==='watch')??people?.[0]
    if(witness)m.witness={name:witness.name,craft:witness.craft}
    report(b,m,'raised')
  }
}

export function remember(b:Basin,id:string,serial:number){
  const l=b.journey?.legion.view,m=l?.memorials?.find(m=>memorialId(m)===id)
  if(!m||m.raised===undefined||m.visited!==undefined||!m.fallen.some(r=>r.serial===serial))return false
  const t=b.frontier!.towns[m.home],h=b.game.heroes[0]
  if(!h.hp||h.back||t.owner!==0||dist2(h,memorialSite(t))>MEMORIAL_REACH**2)return false
  m.visited=b.game.tick
  m.honored=serial
  report(b,m,'remembered')
  return true
}
