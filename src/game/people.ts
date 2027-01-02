import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import type { Deposit } from './riches'
import { FIELD_REACH, type Ware } from './estateRules'
import { TYPES, machine } from './content'
import { SIDES, dist2, foe, type Side } from './model'
import { nearResidents, projectHelp, type Calling, type ProjectHelp } from './settlementTypes'
import { royalRelief } from './royalPacts'
import { deliverRoyalGift } from './royalGifts'
import { asTownOwner, supplyLocal } from './settlementService'
import { foreignResidence, visitBlock } from './residentVisits'
import { SETTLEMENTS } from './kingdom'
import { maxHealth } from './vitals'
import {
  ADULT_AGE, BIRTH_TICKS, DATING_FAVOR, FAVOR_REWARD, GIFT_TICKS, MARRY_FAVOR, MAX_CHILDREN,
  MAX_REQUESTS, PROPOSAL_TICKS, VISIT_TICKS, adults, bond, camps, childAge, deliveryOffer, familyNames, favorite,
  governorCraft, governorIncome, household, nextRequest, progress, roadNeed, routeQuote, specialists, specialtyPeriod, stockFull,
  validPeopleOrder, type Adult, type Household, type PeopleBook, type PeopleOrder, type PeopleView,
  type Request, type Specialist,
} from './peopleRules'

// Positions are derived from the world's deposits. The cache is outside the
// campaign graph, and is never mutated by any player's actions.
const sites=new WeakMap<Deposit[],Specialist[]>()
function stranded(b:Basin){
  const fields=b.journey!.nations.riches.view.fields
  let list=sites.get(fields)
  if(!list){list=camps(fields);sites.set(fields,list)}
  return list
}
export function peopleView(b:Basin):PeopleView|undefined {
  const j=b.journey!
  if(!j.memory||!j.opening)return
  const book=j.peopleBook,seat=b.game.seatId,rival=book?.families[foe(seat)]
  return {seat,family:book?.families[seat],specialists:book?.specialists??stranded(b),
    otherSpouse:rival?.spouse?.person.id,
    otherGovernors:!b.realms?rival?.children.flatMap(c=>c.town===undefined?[]:[c.town]):undefined}
}
const held=(b:Basin,t:FrontierTown)=>b.journey!.opening!.construction.held(t)
function present(b:Basin,t:FrontierTown){
  return !visitBlock(b,t)&&nearResidents(b.game.heroes[0],t,b.journey!.stewards)
}
function take(b:Basin,good:Ware,n=1){
  const a=b.journey!.opening!.estate
  if(!a||(a.pack[good]??0)<n)return false
  a.pack[good]!-=n
  if(!a.pack[good])delete a.pack[good]
  a.serial++
  return true
}
function adult(b:Basin,id:number,book:PeopleBook){
  const t=b.frontier!.towns[Math.floor(id/100)]
  return t&&adults(t,book.specialists).find(r=>r.id===id)
}
function reward(b:Basin,key:string,coins:number,points:number){
  b.journey!.nations.crown.view.coins+=coins
  b.teams[0].points+=points
  return b.deeds?.achieve('quest',key,true)
}
function ready(b:Basin,q:Request){
  return !stockFull(q,b.journey!.wealth.stores[q.town])&&
    progress(q,b.journey!.opening!.estate?.pack,b.game.heroes[0].kills)>=q.count
}
function requestNews(b:Basin,q:Request,who:Adult,state:'accepted'|'ready'|'paid'|'abandoned',
  favor?:number,prosperity?:number,help?:ProjectHelp){
  const paid=state==='paid',coins=paid?q.coins:0,points=paid?q.points:0
  b.journey!.report({kind:'request',state,town:q.town,person:who.id,name:who.name,stage:q.stage,coins,points,favor,prosperity,help,
    stock:q.stage===0&&!foreignResidence(b,b.frontier!.towns[q.town])?
      b.journey!.wealth.stores[q.town].stock[q.good]??0:undefined,
    good:q.stage===0?q.good:undefined,road:q.road,count:q.count},
    paid?reward(b,'resident/'+q.person+'/'+q.stage,coins,points):undefined)
}
// Keep the actual arrival on the request, even after the journal rolls
// over. In a shared kingdom either ruler can help the same shipment home.
export function recordRoad(b:Basin,e:Extract<import('./roadRecord').RoadEvent,{kind:'shipment'|'supplyCrew'|'reinforce'}>){
  const book=b.journey?.peopleBook
  if(!book)return
  for(const seat of SIDES){
    if(b.realms&&seat!==b.game.seatId)continue
    const a=book.families[seat]
    if(!a)continue
    for(const q of a.requests){
      const r=q.road
      if(q.arrived||!r||q.town!==e.town||foreignResidence(b,b.frontier!.towns[q.town]))continue
      if(r.kind==='crew'&&e.kind==='supplyCrew'&&e.phase==='delivered'&&r.cargo===e.good||
         r.kind==='wagon'&&e.kind==='shipment'&&e.state==='delivered'&&r.cargo===e.cargo&&r.from===e.from||
         r.kind==='patrol'&&e.kind==='reinforce'&&e.state==='clear')q.arrived=true
    }
  }
}
function converse(b:Basin,book:PeopleBook,a:Household,cmd:Extract<PeopleOrder,{person:number}>) {
  const j=b.journey!,g=b.game,now=g.tick,h=g.heroes[0],fields=j.nations.riches.view.fields
  const person=cmd.person,r=adult(b,person,book)
  if(!r)return false
  const town=r.town,t=b.frontier!.towns[town],name=r.name,q=a.requests.find(x=>x.person===person)
  if(cmd.action==='abandon'){
    if(!q)return false
    a.requests.splice(a.requests.indexOf(q),1)
    requestNews(b,q,r,'abandoned')
    return true
  }
  if(cmd.action==='survey'){
    if(q?.stage!==1||q.surveyed||dist2(h,fields[q.field])>FIELD_REACH**2||!b.survey[0].live(fields[q.field]))return false
    q.surveyed=q.notified=true
    requestNews(b,q,r,'ready')
    return true
  }
  const together=a.dating?.person===person
  if(cmd.action==='decline'||cmd.action==='separate'){
    if(!together||!!a.dating!.proposal!==(cmd.action==='decline'))return false
    delete a.dating
    j.report({kind:'family',state:'declined',town,name})
    return true
  }
  if(!present(b,t))return false
  const heart=bond(a,person)
  const add=(favor:number)=>{
    a.bonds[person]=heart
    heart.favor=Math.min(100,heart.favor+favor)
    return heart.favor
  }
  switch(cmd.action){
    case 'accept':{
      if(q||a.requests.length>=MAX_REQUESTS)return false
      const road=heart.done===2?roadNeed(town,b.frontier!.wagons,j.opening!.estate?.crews,j.banners?.support):undefined
      const job=nextRequest(r,heart.done,fields,t,h.kills,j.wealth.stores[town],road,foreignResidence(b,t))
      if(!job||cmd.good!==undefined&&(job.stage!==0||cmd.good!==job.good))return false
      if(cmd.offer!==undefined&&cmd.offer!==job.offer)return false
      if(cmd.route!==undefined&&(job.stage!==2||cmd.route!==routeQuote(job.road)))return false
      a.requests.push(job)
      if(ready(b,job))job.notified=true
      requestNews(b,job,r,'accepted')
      return true
    }
    case 'submit':{
      if(!q||q.stage!==heart.done||!ready(b,q))return false
      if(q.stage!==0&&cmd.offer!==undefined)return false
      let help:ProjectHelp|undefined
      if(q.stage===0){
        // Each captain has a personal serial, but the town is shared. Check
        // the last offer the player saw before spending anything.
        const craft=r.role==='local'?r.craft:undefined,foreign=foreignResidence(b,t)
        if((cmd.offer??q.offer)!==deliveryOffer(foreign,projectHelp(t,craft)))return false
        if(!take(b,q.good,q.count))return false
        // A visitor may deliver to an ally but cannot choose or accelerate
        // the ally's projects. Only the receiving town gets the stock notice.
        asTownOwner(b,t,()=>supplyLocal(b,t,q.good))
        if(!foreign)help=b.frontier!.settlements[town].supplies(name,q.good,craft)
      }
      a.requests.splice(a.requests.indexOf(q),1)
      const increase=Math.min(FAVOR_REWARD,100-heart.favor)
      add(increase)
      heart.done++
      const gain=Math.max(0,Math.min(2,SETTLEMENTS[4]-t.prosperity))
      t.prosperity+=gain
      requestNews(b,q,r,'paid',increase,gain,help)
      j.stand.emit('pledge',t,h,h,0,50,16,84,0)
      return true
    }
    case 'visit':
      if(heart.favor>=100||heart.visit!==undefined&&now-heart.visit<VISIT_TICKS)return false
      heart.visit=now
      j.report({kind:'family',state:'visit',name,town,favor:add(20)})
      return true
    case 'gift':{
      const good=favorite[r.craft]
      if(heart.favor>=100||heart.gift!==undefined&&now-heart.gift<GIFT_TICKS||!take(b,good))return false
      heart.gift=now
      j.report({kind:'family',state:'gift',name,town,good,favor:add(35)})
      return true
    }
  }
  const other=book.families[foe(g.seatId)]
  if(a.spouse||other?.spouse?.person.id===person||r.age<18)return false
  if(cmd.action==='date'){
    if(a.dating||heart.favor<DATING_FAVOR)return false
    a.dating={person,since:now}
    j.report({kind:'family',state:'dating',town,name,favor:heart.favor})
    return true
  }
  if(!together||heart.favor<MARRY_FAVOR||!!a.dating!.proposal!==(cmd.action==='yes'))return false
  a.spouse={person:r,since:now,worked:0,service:0}
  deliverRoyalGift(b,a.spouse,true)
  delete a.dating
  if(other?.dating?.person===person){
    delete other.dating
    g.asCaptain(foe(g.seatId),()=>j.report({kind:'family',state:'declined',town,name}))
  }
  j.report({kind:'family',state:'married',town,name,role:r.role,craft:r.craft,troop:r.troop,grant:a.spouse.grant?.kind})
  j.stand.emit('pledge',h,h,h,0,95,30,130,0)
  g.signal(t,'council')
  return true
}
function familyOrder(b:Basin,book:PeopleBook,a:Household,cmd:Extract<PeopleOrder,{town:number}>) {
  const town=cmd.town,t=b.frontier!.towns[town],j=b.journey!,g=b.game,h=g.heroes[0],now=g.tick
  if(!a.spouse||!t)return false
  if(cmd.action==='birth'||cmd.action==='adopt'){
    if(!held(b,t)||!present(b,t)||a.children.length>=MAX_CHILDREN||a.children.some(c=>now<c.born))return false
    const name=familyNames[((b.worldSeed>>>0)+g.seatId*3+a.children.length)%familyNames.length]
    const adopted=cmd.action==='adopt',born=now+BIRTH_TICKS
    a.children.push({name,born,adopted,weapon:h.weapon??'sword',skill:h.growth??0,craft:a.spouse.person.craft,
      worked:0,service:0,points:0})
    j.report({kind:'family',state:'expecting',name,adopted,town})
    return true
  }
  if(!('child' in cmd))return false
  const c=a.children[cmd.child]
  if(!c||childAge(c,now)<ADULT_AGE)return false
  if(cmd.action==='recall'){
    if(c.town!==town)return false
    delete c.town
  }else{
    if(!held(b,t)||t.danger||a.children.some(v=>v.town===town)||
      !b.realms&&book.families[foe(g.seatId)]?.children.some(v=>v.town===town))return false
    c.town=town
  }
  c.worked=0
  j.report({kind:'family',state:cmd.action,town,name:c.name})
  return true
}

function rescue(b:Basin,book:PeopleBook,cmd:Extract<PeopleOrder,{specialist:number}>){
  const j=b.journey!,g=b.game,seat=g.seatId,h=g.heroes[0],specialist=cmd.specialist
  const p=book.specialists[specialist]
  if(!p||p.town!==undefined)return false
  if(cmd.action==='free'){
    const field=j.nations.riches.view.fields[p.field]
    if(p.seat!==undefined||book.specialists.some(s=>s.seat===seat&&s.town===undefined)||
      dist2(h,field)>FIELD_REACH**2||!b.survey[0].live(field)||!b.safe(field,0)||!take(b,field.good))return false
    p.seat=seat
    j.report({kind:'rescueTalent',state:'freed',specialist,coins:0,points:0,good:field.good})
    j.stand.emit('pledge',field,h,field,0,48,16,60,0)
    return true
  }
  const t=b.frontier!.towns[cmd.town]
  if(p.seat!==seat||!t||!held(b,t)||!present(b,t))return false
  p.town=t.id
  t.population++
  const coins=5,points=8
  j.report({kind:'rescueTalent',state:'settled',specialist,town:t.id,coins,points},
    reward(b,'specialist/'+specialist,coins,points))
  j.stand.emit('pledge',h,t,t,0,90,24,110,0)
  return true
}

export function peopleOrder(b:Basin,cmd:PeopleOrder):boolean {
  const j=b.journey,g=b.game,h=g.heroes[0]
  if(!j?.opening||!j.memory||!b.frontier||!validPeopleOrder(cmd,b.frontier.towns.length)||
    g.outcome!==null||!h.hp||h.back||h.slot!==-1||j.pass?.expedition||j.dragon.mounted||j.walking.aboard||
    j.harvest.flight!==undefined)return false
  const book:PeopleBook=j.peopleBook??{families:{},specialists:stranded(b).map(s=>({...s}))}
  const a=book.families[g.seatId]??household()
  if(a.serial!==cmd.serial)return false
  const ok=cmd.action==='free'||cmd.action==='welcome'?rescue(b,book,cmd):
    'town' in cmd?familyOrder(b,book,a,cmd):converse(b,book,a,cmd)
  if(!ok)return false
  a.serial++
  book.families[g.seatId]=a
  j.peopleBook=book
  return true
}

function aid(b:Basin,t:FrontierTown){
  const g=b.game
  let healed=0
  for(const h of g.fighters)if(!h.side&&h.hp&&!h.back&&h.slot===-1&&dist2(h,t)<=330**2&&
    (!b.realms||h===g.heroes[0])){
    const n=Math.max(0,Math.min(32,maxHealth(h)-h.hp))
    h.hp+=n
    healed+=n
  }
  g.army.nearby(t,330,u=>{
    if(!u.hp||u.recovering||u.captive||machine(u.kind)||b.realms&&!b.realms.mine(u))return
    const n=Math.max(0,Math.min(14,TYPES[u.kind].hp-u.hp))
    u.hp+=n
    healed+=n
  },0)
  if(healed)b.journey!.stand.emit('mend',t,t,t,0,55,20,265,0)
  return healed
}
function work(b:Basin,t:FrontierTown,craft:Calling,seconds:number){
  if(seconds%specialtyPeriod[craft])return 0
  if(craft==='refuge')return aid(b,t)
  if(t.danger)return 0
  if(craft==='market'){b.journey!.nations.crown.view.coins+=2;return 2}
  if(craft==='watch'){b.teams[0].points+=3;return 3}
  return supplyLocal(b,t,craft==='forge'?'steel':'fruit')
}
function advanceFamily(b:Basin,book:PeopleBook,a:Household,seat:Side){
  const j=b.journey!,g=b.game,now=g.tick,towns=b.frontier!.towns
  for(const q of a.requests)if(!q.notified&&ready(b,q)){
    const who=adult(b,q.person,book)
    if(who){q.notified=true;requestNews(b,q,who,'ready')}
  }
  const d=a.dating
  if(d&&!d.proposal&&now>=d.since+PROPOSAL_TICKS&&bond(a,d.person).favor>=MARRY_FAVOR){
    const who=adult(b,d.person,book)
    if(who){
      d.proposal=true
      j.report({kind:'family',state:'proposal',town:who.town,name:who.name,role:who.role})
    }
  }
  for(const p of book.specialists)if(p.seat===seat&&p.town!==undefined){
    const t=towns[p.town]
    if(held(b,t))p.service+=work(b,t,specialists[p.id].craft,++p.worked)
  }
  const spouse=a.spouse
  if(!spouse)return
  const home=towns[j.seat]
  const t=home&&held(b,home)?home:towns.find(p=>held(b,p))
  if(t){
    const {name,role,troop,craft}=spouse.person
    spouse.worked++
    if(troop){
      if(!t.danger)deliverRoyalGift(b,spouse)
      const dispatched=royalRelief(b,spouse,towns)
      if(!dispatched&&!t.danger&&spouse.worked>=45&&j.join({x:t.x+40,y:t.y+55},troop)){
        spouse.worked=0
        if(!spouse.service++)j.report({kind:'family',state:'retinue',name,town:t.id,troop,role})
        j.stand.emit('pledge',t,t,t,0,52,16,75,0)
      }
    }else if(role==='guild'){
      if(!t.danger&&spouse.worked%30===0){j.nations.crown.view.coins+=5;spouse.service+=5}
    }else{
      const amount=work(b,t,craft,spouse.worked)
      if(amount){
        spouse.service+=amount
        spouse.serviceTown=t.id
      }
    }
  }
  for(const c of a.children){
    if(now<c.born)continue
    if(now-c.born<60)j.report({kind:'family',state:'born',name:c.name,adopted:c.adopted})
    if(childAge(c,now)<ADULT_AGE)continue
    if(!c.grown){c.grown=true;j.report({kind:'family',state:'adult',name:c.name})}
    if(c.town===undefined)continue
    const town=towns[c.town]
    if(!held(b,town))continue
    ++c.worked
    c.service+=work(b,town,c.craft,c.worked)
    c.service+=work(b,town,governorCraft(c),c.worked)
    if(!town.danger&&c.worked%30===0){
      const n=governorIncome(c)
      b.teams[0].points+=n
      town.prosperity=Math.min(SETTLEMENTS[4],town.prosperity+n)
      c.points+=n
    }
  }
}

// Simulated seconds only. A captain's household, inventory and promotion
// record always run inside that same captain's synchronous context.
export function advancePeople(b:Basin){
  const book=b.journey?.peopleBook
  if(!book||b.game.tick%60)return
  for(const seat of SIDES){
    const family=book.families[seat]
    if(family)b.game.asCaptain(seat,()=>advanceFamily(b,book,family,seat))
  }
}
