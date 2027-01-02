import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Mob } from './content'
import type { Estate } from './estateRules'
import type { RaidOrder, RaidRecord, RaidView } from './highwayRules'
import { roadAhead } from './kingsRoad'
import { station } from './map'
import { dist2, facing, type Fighter, type Vec } from './model'
import { independentSupplier, MERCHANT_LIMIT, raidCoins, raidGift, raidWagon, type Merchant } from './princes'
import { cityRelation, provokeCity } from './cityStates'
import { ground } from './raids'
import { reportCrime } from './reprisals'
import type { Find } from './treasures'

type Raid=RaidView & {gift?:Find; elapsed?:number}
const near=(a:Vec,b:Vec,r:number)=>dist2(a,b)<r*r
const living=(b:Basin,id:number)=>b.creatures.find(m=>m.id===id&&m.hp>0)
const free=(b:Basin,m:Mob)=>b.wild.free(m)&&!b.journey!.war.held(m)&&!b.journey!.sky.held(m)
function onFoot(b:Basin){
  const j=b.journey!,h=b.game.heroes[0]
  return h.hp>0&&!h.back&&h.slot===-1&&!j.dragon.mounted&&!j.walking.aboard&&j.harvest.flight===undefined
}
function close(b:Basin,w:Merchant){
  const h=b.game.heroes[0]
  return near(h,w,156)&&!b.wild.sheltered(h,w)
}
function news(b:Basin,r:Raid,state:RaidRecord['state'],details?:Partial<RaidRecord>){
  const j=b.journey!,name=j.nations.princes.view.merchants[r.merchant].name
  j.report({kind:'robbery',state,town:r.city??r.from,city:r.city,name,...details})
}

// Check the physical town banner too. The road ledger can trail a capture
// by one town update, including when it was the other player who captured it.
function foreign(b:Basin,w:Merchant){
  const towns=b.frontier!.towns
  const owned=(id:number)=>{
    const t=towns[id]
    return !t||t.owner===0||(t.site>=0?b.sites[t.site]:b.wilderness[t.wild]).owner===0
  }
  return !owned(w.from)&&!owned(b.journey!.nations.princes.origin(w))
}

function spotted(b:Basin,w:Merchant){
  const seen=(p:Vec)=>near(p,w,215)&&!b.wild.sheltered(p,w)
  const f=b.frontier!,j=b.journey!,rival=b.game.heroes[1]
  return !!(rival.hp&&!rival.back&&seen(rival)) ||
    b.units(1).some(u=>u.hp&&!u.captive&&!u.recovering&&seen(u)) ||
    !!f.view.folk?.some(u=>u.hp&&u.side!==0&&(u.role==='rider'||u.role==='warden')&&f.towns[u.home].owner!==0&&seen(u)) ||
    j.travelers.view.parties.some(p=>p.hp&&p.pact===undefined&&p.duty==='patrol'&&f.towns[p.home].owner!==0&&
      (seen(p)||p.escort.some(u=>u.hp&&seen(u)))) ||
    j.nations.princes.view.merchants.some(m=>m!==w&&!m.challenged&&!m.domestic&&m.contract===undefined&&
      m.load&&f.towns[m.from].owner!==0&&seen(m))
}

// Only the explicit, confirmed order reaches this path. The client cannot
// choose the payout, guard count, witness, captain or original supplier.
export function startRaid(b:Basin,order:RaidOrder):boolean{
  const g=b.game,j=b.journey
  if(!j?.opening||g.outcome!==null||j.pass?.expedition||j.pass?.panel||!onFoot(b)||order.action!=='raid')return false
  const v=j.nations.princes.view,w=v.merchants[order.merchant]
  if(!w||w.id!==order.merchant||(w.voyage??0)!==order.voyage||w.from!==order.from||
    w.to!==order.town||!w.good||w.good!==order.cargo||v.raids?.some(r=>r.captain===g.seatId)||
    !raidWagon(v,w,b.frontier!.towns,j.relics.view.bow.merchant)||!foreign(b,w)||!close(b,w))return false

  const city=independentSupplier(w,b.frontier!.towns)
  // A co-ruler might have paid the fine or triggered a second incident
  // since the warning. Never turn an old quote into an unexpected war.
  if(city?.id!==order.city||cityRelation(city,b.realms?g.seatId:0)?.revision!==order.revision)return false
  const raid:Raid={id:g.tick*MERCHANT_LIMIT+w.id+1,captain:g.seatId,merchant:w.id,from:w.from,town:w.to,
    cargo:w.good,at:g.tick,guards:[],gift:raidGift(w)}
  const spawn=(forward:number,across:number,hp:number)=>{
    const c=Math.cos(w.dir),s=Math.sin(w.dir)
    const p=ground(b,station(w,{x:w.x+c*forward-s*across,y:w.y+s*forward+c*across},b.freeze))
    const m=b.wild.roamer('guard',p,hp)
    m.dir=facing(m,g.heroes[0])
    return m
  }
  w.challenged=w.stopped=true
  delete w.quote
  // These bodies replace the painted escort. Only a living guard can
  // rejoin a fleeing cart, and it keeps the wounds from both encounters.
  for(const hp of w.guards.splice(0)){
    if(hp<=0)continue
    const i=raid.guards.length
    const m=spawn(i===2?-52:0,i===0?42:i===1?-42:0,hp)
    m.max=Math.max(hp,86)
    raid.guards.push(m.id)
  }
  const raids=v.raids??=[]
  raids.push(raid)
  if(city&&provokeCity(b,city.id,g.seatId))raid.city=city.id
  news(b,raid,'attack',{guards:raid.guards.length,good:w.good})
  if(raid.city!==undefined||spotted(b,w))raid.spotted=true
  else{
    const runner=spawn(82,Math.abs(Math.sin(w.dir))>.85?60:36,48)
    runner.dir=w.dir
    raid.witness=runner.id
  }
  return true
}

function move(b:Basin,m:Mob,to:Vec,speed:number){
  const p=b.navigation.roam(m,to),step=Math.min(speed/30,Math.sqrt(dist2(m,p)))
  m.dir=facing(m,p)
  m.x+=Math.cos(m.dir)*step
  m.y+=Math.sin(m.dir)*step
  ground(b,m)
}

function defend(b:Basin,w:Merchant,r:Raid,m:Mob){
  if(!free(b,m))return
  const g=b.game,h=g.heroes[0]
  let target:Fighter|Infantry=h
  for(const u of b.units(0)){
    if(!u.hp||u.captive||u.recovering||TYPES[u.kind].air||g.partner&&u.captain!==r.captain)continue
    if(near(w,u,245)&&dist2(m,u)<dist2(m,target))target=u
  }
  if(!near(w,target,300)){
    if(!near(w,m,65))move(b,m,w,165)
    return
  }
  if(!near(m,target,49)||b.wild.sheltered(m,target)){
    move(b,m,target,170)
    return
  }
  m.dir=facing(m,target)
  const elapsed=r.elapsed!
  if(elapsed<18||(Math.floor(elapsed/2)+m.id*7)%30)return
  m.hit=.22
  if('formation' in target)b.fight.hurt(target,14,m)
  else if(g.hitHero(target,m,28,4)==='parry')b.wild.stagger(m)
}

// Keep the cart stopped while the runner is in sight. The looter may
// chase first and return, or take the load and risk the report.
function witness(b:Basin,w:Merchant,r:Raid){
  if(r.spotted)return
  if(!r.looted&&spotted(b,w))r.spotted=true
  if(r.witness===undefined)return
  const runner=living(b,r.witness)
  if(!runner){delete r.witness;return}
  if(!r.spotted){
    if(!free(b,runner)||r.elapsed!<108)return
    const towns=b.frontier!.towns,back=towns[r.town].owner===0
    const town=towns[back?r.from:r.town],from=back?r.town:r.from
    move(b,runner,roadAhead(runner,town,b.journey!.walking.breaches,from,b.starAge)??town,108)
    if(near(w,runner,340)&&(town.owner===0||!near(runner,town,58)))return
    news(b,r,'escaped')
    r.spotted=true
  }
  b.wild.retireRoamer(runner)
  delete r.witness
}

function collect(b:Basin,w:Merchant,r:Raid){
  const j=b.journey!,o=j.opening!,n=j.nations,good=r.cargo
  if(good==='quiver')return
  const a:Estate=o.estate??={pack:{},farms:[],rocks:{},serial:0}
  const coins=raidCoins(w)
  a.pack[good]=(a.pack[good]??0)+1
  a.serial++
  n.crown.view.coins+=coins
  w.purse=Math.max(0,w.purse-8)
  delete w.good
  w.load=0
  r.looted=true
  const gift=r.gift&&j.treasures.award(r.gift,w,false)?r.gift:undefined
  news(b,r,'loot',{good,coins,gift})
  j.stand.emit('pledge',w,w,b.game.heroes[0],0,45,18,94,0)
}

function advance(b:Basin,r:Raid){
  const g=b.game,j=b.journey!,w=j.nations.princes.view.merchants[r.merchant]
  const guards=r.guards.flatMap(id=>living(b,id)??[])
  if(guards.length!==r.guards.length)r.guards=guards.map(m=>m.id)
  witness(b,w,r)
  const timeout=r.elapsed!>=30*60
  if(!r.looted){
    const failed=timeout||!onFoot(b)||!near(g.heroes[0],w,450)||!foreign(b,w)||
      w.good!==r.cargo||!w.load||j.relics.view.bow.merchant===w.id
    if(failed){
      for(const m of guards){
        w.guards.push(m.hp)
        b.wild.retireRoamer(m)
      }
      news(b,r,'aborted')
    }else if(guards.length){
      for(const m of guards)defend(b,w,r,m)
      return true
    }else if(r.elapsed!<18||!close(b,w))return true
    else collect(b,w,r)
  }
  if(r.looted&&!timeout&&r.witness!==undefined)return true
  const runner=r.witness===undefined?undefined:living(b,r.witness)
  if(runner)b.wild.retireRoamer(runner)
  // Set the price only when the outcome is known. A bystander can see
  // the attack before a single guard falls or the lockbox is opened.
  if(r.city===undefined){
    if(r.spotted||guards.length||runner)reportCrime(b,r)
    else if(r.looted)news(b,r,'secret')
  }
  w.stopped=false
  return false
}

export function advanceRaids(b:Basin){
  const v=b.journey!.nations.princes.view
  if(!v.raids?.length)return
  for(let i=v.raids.length-1;i>=0;i--){
    // Only pause the raider's own fight during a mountain expedition.
    // The other captain's raid may be live on the same calendar.
    const r:Raid=v.raids[i]
    const active=b.game.asCaptain(r.captain,()=>{
      if(b.journey!.pass?.expedition||b.journey!.pass?.panel)return true
      r.elapsed=(r.elapsed??0)+2
      return advance(b,r)
    })
    if(!active)v.raids.splice(i,1)
  }
  if(!v.raids.length)delete v.raids
}
