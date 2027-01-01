import type { Basin } from './basin'
import { CAMPS, dist2, type Side } from './model'

// The besieging company keeps the royal camp. The defeated government's
// other settlements become independent as before.
// Unrelated monsters, escorts, ruins and player-to-player diplomacy stay live.
export function settleVictory(b:Basin,conqueror?:Side){
  const j=b.journey!, g=b.game
  if(j.peaceAt!==undefined)return
  j.peaceAt=g.tick
  const army=b.teams[1], red=g.heroes[1]
  Object.assign(red,{hp:0,back:0,slot:-1,act:'dead',moving:false,stamina:0})
  delete red.kind
  delete red.reload
  delete red.turning
  delete red.wind
  delete red.stun
  delete red.failure
  delete red.guide
  army.squads.fill(null)
  army.available=false
  army.ground=0
  g.army.reserves[1]=0
  g.exposed[1]=false
  b.land.surrender()
  for(const u of b.units(1)){
    u.hp=0
    u.group=0
    u.guard=false
  }
  for(let i=b.zones.length-1;i>=0;i--)if(b.zones[i].owner===1)b.zones.splice(i,1)
  for(const flag of b.sites){
    if(flag.owner===1)flag.owner=-1
    if(flag.raising===1){flag.raising=-1;flag.progress=0}
    flag.contested=false
    if(flag.inside)flag.inside[1]=0
  }
  for(const place of b.wilderness){
    if(place.owner===1)place.owner=-1
    if(place.claim===1){place.claim=-1;place.progress=0}
  }
  let freed=0
  for(const t of b.frontier!.towns)if(t.owner===1){
    t.owner=-1
    t.changed=g.tick
    freed++
  }
  const captain=b.realms?conqueror??g.claimant(CAMPS[1]):undefined
  const town=g.asCaptain(captain??0,()=>{
    const t=b.frontier!.occupyRoyalCamp(b,g.tick)
    b.teams[0].captures++
    b.award(0,'capture',b.sites.length+t.wild)
    return t.id
  })
  b.navigation.refresh()
  b.survey[0].refresh(b,0)
  const announce=()=>{
    if(j.conquest){
      delete j.conquest.invasion
      delete j.conquest.search
    }
    const h=g.heroes[0]
    if(h.order==='charge')g.commandArmy(h,'follow')
    for(const q of b.teams[0].squads)if(q?.mission==='attack'&&dist2(q,CAMPS[1])<160**2)q.mission='return'
    // A shared journal mirrors victory, but each ruler has separate orders.
    if(!g.visitingPartner||b.realms)j.report({kind:'victory',freed,town,captain})
  }
  announce()
  if(g.partner)g.withPartner(announce)
}
