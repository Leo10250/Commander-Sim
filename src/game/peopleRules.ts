import type { Kind, Weapon } from './content'
import { materials, type Pack, type SupplyCrew, type Ware } from './estateRules'
import type { Exchange, Good } from './wealth'
import type { FrontierTown, FrontierWagon } from './frontier'
import type { ArmySupport } from './bannerRules'
import type { Deposit } from './riches'
import { callings, projectHelp, projectOffer, type Calling, type ProjectHelp, type ProjectOffer } from './settlementTypes'
import { dist2, type Side } from './model'

// Only the adults on this roster can be courted. Children, players and
// combatants never enter it. A resident keeps their ID through a change of rule.
export const visitors = [
  {name:'Lyra', role:'princess', craft:'watch', troop:'horseBow', age:26},
  {name:'Valen', role:'prince', craft:'forge', troop:'knight', age:28},
  {name:'Ysolde', role:'queen', craft:'refuge', troop:'healer', age:36},
  {name:'Cedric', role:'king', craft:'watch', troop:'armored', age:39},
  {name:'Neri', role:'guild', craft:'market', age:31, gender:'female'},
  {name:'Omar', role:'guild', craft:'market', age:34, gender:'male'},
] as const
// A leader keeps their identity across saves, visits and marriage.
const envoyOffset = 40
export function guildGender(id:number):'female'|'male' {
  const visitor = visitors[id % 100 - envoyOffset]
  return visitor?.role === 'guild' ? visitor.gender : 'male'
}

export const specialists = [
  {name:'Sora', role:'surgeon', craft:'refuge', age:29},
  {name:'Dara', role:'engineer', craft:'forge', age:35},
  {name:'Silas',role:'minter',craft:'market',age:41},
  {name:'Mirael',role:'grafter',craft:'harvest',age:27},
] as const
export type Role = typeof visitors[number]['role'] | typeof specialists[number]['role'] | 'local'
export type Adult = {id:number; town:number; name:string; role:Role; craft:Calling; age:number; troop?:Kind; gender?:'female'|'male'}
// A royal court remains independent. Its relief company has no slot in
// either player's army, and can only fight raiders around a held town.
export const treaties={
  princess:{period:5,power:36,targets:2},
  prince:{period:4,power:65,targets:1},
  queen:{period:6,power:28,targets:1},
  king:{period:7,power:42,targets:3},
} as const
export type Royal=keyof typeof treaties
export const isRoyal=(role:Role):role is Royal=>Object.hasOwn(treaties,role)
export type Relief={town:number;at:number;until:number;sorties:number;damage:number;healed:number}
export type RoyalGift = 'gold' | 'building' | 'rare' | 'learning'
export type Grant = { kind:RoyalGift; deliveries:number; next:number }
export type Spouse={person:Adult;since:number;worked:number;service:number;serviceTown?:number;relief?:Relief;grant?:Grant}
export const envoyPost=(t:FrontierTown,seat:Side)=>({x:t.x+(seat?106:-106),y:t.y+72})
export type RoadNeed={kind:'patrol'}|{kind:'crew';cargo:Ware}|{kind:'wagon';cargo:Good;from:number}
// Only offer a rescue when a real route is in trouble. A replacement
// delivery along that route also keeps the promise if the first load is lost.
export function roadNeed(town:number,wagons:readonly FrontierWagon[],crews?:readonly SupplyCrew[],support?:ArmySupport):RoadNeed|undefined{
  const w=wagons.find(w=>w.to===town&&w.requested&&!w.returning&&w.load&&w.cargo&&
    w.convoy?.raid&&!w.convoy.raid.ended&&!w.convoy.lost)
  if(w)return {kind:'wagon',from:w.from,cargo:w.cargo!}
  const c=crews?.find(c=>c.town===town&&(c.paused!==undefined||c.full))
  if(c)return {kind:'crew',cargo:c.good}
  if(support?.blocks.some(block=>block.town===town))return {kind:'patrol'}
}
export function routeQuote(need?:RoadNeed){
  return !need?'hunt':need.kind==='patrol'?'patrol':need.kind==='crew'?'crew/'+need.cargo:'wagon/'+need.from+'/'+need.cargo
}
// An allied delivery is a personal gift to another ruler's town. Even a
// stock-only local request must be reviewed if the flag changes hands.
type DeliveryOffer=ProjectOffer|'ally'
export function deliveryOffer(foreign:boolean,help?:ProjectHelp):DeliveryOffer{
  return foreign?'ally':projectOffer(help)
}
export type Request = {
  person:number; town:number; stage:number; field:number; good:Ware; count:number; coins:number; points:number
  baseline:number; surveyed?:true; notified?:true; need?:'refugees'|'repairs'|'reserve'
  offer?:DeliveryOffer
  road?:RoadNeed; arrived?:true
}
export type Bond = {favor:number; done:number; visit?:number; gift?:number}
export type Child = {
  name:string; born:number; grown?:true; adopted:boolean; weapon:Weapon; skill:number; craft:Calling
  town?:number; worked:number; service:number; points:number
}
export type Household = {
  serial:number; requests:Request[]; bonds:Record<number,Bond>
  dating?:{person:number; since:number; proposal?:true}
  spouse?:Spouse
  children:Child[]
}
export type Specialist = {id:number; field:number; seat?:Side; town?:number; worked:number; service:number}
export type PeopleBook = {families:Partial<Record<Side,Household>>; specialists:Specialist[]}
export type PeopleView = {
  seat:Side; family?:Household; specialists:Specialist[]
  otherSpouse?:number; otherGovernors?:number[]
}

export const VISIT_TICKS=20*60, GIFT_TICKS=30*60
export const DATING_FAVOR=40, MARRY_FAVOR=75, PROPOSAL_TICKS=18*60
export const GROW_TICKS=5*60, BIRTH_TICKS=20*60, ADULT_AGE=18
export const MAX_REQUESTS=3, MAX_CHILDREN=2
export const FAVOR_REWARD=40, RESERVE=3
export const childAge=(c:Child,tick:number)=>Math.min(ADULT_AGE, Math.floor((tick-c.born)/GROW_TICKS))
export const familyNames=['Elio','Noor','Theo','Mina','Cleo','Leon','Aya','Nico'] as const
export const favorite:Record<Calling,Ware>={watch:'timber',refuge:'fruit',market:'fruit',forge:'steel',harvest:'timber'}
export const requestTarget=(id:number)=>'request/'+id
export const rescueTarget=(id:number)=>'rescueTalent/'+id
export const surveyTarget=(id:number)=>'survey/'+id
export function household():Household{return {serial:0,requests:[],bonds:{},children:[]}}
export function bond(family:Household|undefined,person:number):Bond{
  return family?.bonds[person]??{favor:0,done:0}
}

export function adults(t:FrontierTown,guests:readonly Specialist[]):Adult[] {
  if(!t.life)return []
  const locals:Adult[]=t.life.residents.map((r,i)=>({
    id:t.id*100+i,name:r.name,town:t.id,role:'local',craft:r.craft,age:23+(t.id*3+i*7)%19,
  }))
  // Foreign delegations come to the markets and forges. Each represents
  // a different house, without creating a second simulated battlefield.
  const envoys=t.id===1?[0,4]:t.id===0?[1,5]:t.site===4?[2]:t.site===5?[3]:[]
  for(const i of envoys)locals.push({id:t.id*100+envoyOffset+i,town:t.id,...visitors[i]})
  for(const guest of guests)if(guest.town===t.id)
    locals.push({id:t.id*100+80+guest.id,town:t.id,...specialists[guest.id]})
  return locals
}

// The first camp is by Ashwick. Place the other three a long way apart,
// beside guaranteed walkable deposits. No additional pathfinding or RNG.
export function camps(fields:readonly Deposit[]):Specialist[]{
  const options=fields.flatMap((p,i)=>p.sealed===undefined&&p.freed===undefined?[i]:[])
  const selected:number[]=[]
  while(options.length && selected.length<specialists.length){
    let choice=options[0],best=-1
    for(const i of options){
      const score=selected.length?Math.min(...selected.map(n=>dist2(fields[n],fields[i]))):Number(fields[i].town===1)
      if(score>best){choice=i;best=score}
    }
    selected.push(choice)
    options.splice(options.indexOf(choice),1)
  }
  return selected.map((field,id)=>({id,field,worked:0,service:0}))
}

// Request a scarce building material that can actually be gathered. A
// town with empty food stores and refugees needs fruit first. Otherwise
// a trade breaks ties between equally scarce supplies. Lock the choice
// on acceptance so a passing merchant cannot rewrite the errand.
export function nextRequest(who:Adult,stage:number,fields:readonly Deposit[],town:FrontierTown,kills:number,store:Exchange,needRoad?:RoadNeed,foreign=false):Request|undefined {
  if(stage>=3)return
  const desired=favorite[who.craft]
  const need=(good:Ware)=>{
    const left=store.stock[good]??0
    if(!left&&town.life?.refugees&&good==='fruit')return -2
    if(!left&&town.life?.defenses&&good==='timber')return -1
    return left*2+Number(good!==desired)
  }
  const options=fields.flatMap((p,i)=>p.sealed===undefined&&(stage!==0||
    (store.stock[p.good]??0)<RESERVE&&materials.some(g=>g===p.good))?[i]:[])
  if(!options.length)return
  const rank=(i:number)=>dist2(fields[i],town)+(stage===0?need(fields[i].good)*1e10:0)
  const field=options.reduce((a,b)=>rank(a)<=rank(b)?a:b)
  const good=stage===2?desired:fields[field].good
  const cause=need(good)
  // A visiting ruler has no authority to dispatch the local patrol or
  // replace a shipment. Keep the personal bounty available to them.
  const road=stage===2&&!foreign?needRoad:undefined
  return {person:who.id,town:town.id,stage,field,good,count:stage===2&&!road?3:1,road,
    offer:stage===0?deliveryOffer(foreign,projectHelp(town,who.role==='local'?who.craft:undefined)):undefined,
    need:stage?undefined:cause===-2?'refugees':cause===-1?'repairs':'reserve',
    coins:[4,6,8][stage],points:[3,5,8][stage],baseline:kills}
}
export const stockFull=(q:Request,store:Exchange)=>q.stage===0&&(store.stock[q.good]??0)>=9
export function progress(q:Request,pack:Pack|undefined,kills:number){
  if(q.road)return Number(!!q.arrived)
  return Math.min(q.count,q.stage===0?pack?.[q.good]??0:q.stage===1?Number(!!q.surveyed):Math.max(0,kills-q.baseline))
}
export const specialtyPeriod:Record<Calling,number>={watch:30,refuge:6,forge:30,harvest:30,market:30}
export const governorIncome=(c:Child)=>1+Math.floor(c.skill/3)
export const governorCraft=(c:Child):Calling=>({
  sword:'watch',greatsword:'watch',axes:'harvest',hammer:'forge',spear:'refuge',bow:'market',
} as const)[c.weapon]

export const isRequestOrder=(order:PeopleOrder)=>order.action==='accept'||order.action==='submit'||order.action==='abandon'
export const personalActions=['accept','submit','abandon','survey','visit','gift','date','propose','yes','decline','separate'] as const
export type PeopleOrder=(
  | {action:'accept';person:number;good?:Ware;offer?:DeliveryOffer;route?:string}
  | {action:'submit';person:number;offer?:DeliveryOffer}
  | {action:Exclude<typeof personalActions[number],'accept'|'submit'>;person:number}
  | {action:'birth'|'adopt';town:number}
  | {action:'govern'|'recall';child:number;town:number}
  | {action:'free';specialist:number}
  | {action:'welcome';specialist:number;town:number}
) & {serial:number}
export function validPeopleOrder(o:PeopleOrder,towns:number){
  if(!o||typeof o!=='object'||Array.isArray(o)||!Number.isSafeInteger(o.serial)||o.serial<0)return false
  const keys=Object.keys(o).length
  const id=(n:number,limit:number)=>Number.isInteger(n)&&n>=0&&n<limit
  switch(o.action){
    case 'accept':case 'submit':{
      if(!id(o.person,towns*100))return false
      const good=o.action==='accept'&&materials.some(g=>g===o.good)
      const offer=o.offer==='stock'||o.offer==='ally'||callings.some(c=>o.offer===c||o.offer==='advance/'+c)
      const route=o.action==='accept'&&typeof o.route==='string'&&/^(hunt|patrol|crew\/[a-z]+|wagon\/\d+\/[a-z]+)$/.test(o.route)&&o.route.length<32
      return keys===3+Number(good)+Number(offer)+Number(route)
    }
    case 'birth':case 'adopt':return keys===3&&id(o.town,towns)
    case 'govern':case 'recall':return keys===4&&id(o.town,towns)&&id(o.child,MAX_CHILDREN)
    case 'free':case 'welcome':return keys===(o.action==='free'?3:4)&&id(o.specialist,specialists.length)&&(o.action==='free'||id(o.town,towns))
    default:return keys===3&&personalActions.includes(o.action)&&id(o.person,towns*100)
  }
}

export type PeopleNews=
  | {kind:'request';state:'accepted'|'ready'|'paid'|'abandoned';town:number;person:number;name:string;stage:number;coins:number;points:number;good?:Ware;road?:RoadNeed;count:number;favor?:number;stock?:number;help?:ProjectHelp;prosperity?:number}
  | {kind:'family';state:'visit'|'gift'|'dating'|'proposal'|'declined'|'married'|'expecting'|'born'|'adult'|'govern'|'recall'|'retinue'|'relief';town?:number;name:string;damage?:number;healed?:number;favor?:number;good?:Ware;troop?:Kind;role?:Role;adopted?:boolean;grant?:RoyalGift;craft?:Calling}
  | {kind:'rescueTalent';state:'freed'|'settled';specialist:number;town?:number;coins:number;points:number;good?:Ware}
