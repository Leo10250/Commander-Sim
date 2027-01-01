import type { Basin } from './basin'
import { dist2, SIDES } from './model'
import type { MountainPass } from './mountainPass'
import { ground } from './raids'

// The mountain garrison fights inside the running world. Keep only IDs in
// the journal so a reconnect never duplicates a body or starts a new wave.
export type GateDefense = {
  wave:1|2
  guards:number[]
  contributors:number
  started:number
  roster:number[]
}

function muster(b:Basin,s:MountainPass,d:GateDefense){
  const boss=d.wave===2
  const count=boss?5:8
  for(let i=0;i<count;i++){
    const a=2*Math.PI*i/count,r=boss&&!i?0:92
    const at=ground(b,{x:s.gate.x+r*Math.cos(a),y:s.gate.y+r*Math.sin(a)})
    const m=b.wild.guardRoad(at,boss&&!i?'chief':i%3?'raider':'invader',d)
    if(boss&&!i)m.max=m.hp=820
    d.guards.push(m.id)
  }
}

export function defendGate(b:Basin,s:MountainPass){
  if(s.defense||s.log||s.forge)return false
  s.invited=true
  const roster=b.units(0).filter(u=>u.hp&&(!b.realms||b.realms.mine(u))&&dist2(s.gate,u)<500**2)
  s.defense={wave:1,guards:[],contributors:0,started:b.game.tick,roster:roster.map(u=>u.serial)}
  muster(b,s,s.defense)
  return true
}

export function advanceGate(b:Basin,s:MountainPass){
  const d=s.defense!
  const game=b.game,j=b.journey!
  d.guards=d.guards.filter(id=>b.creatures.some(m=>m.id===id&&m.hp))
  if(d.guards.length)return
  // Another faction may clear the gate. A ruler must contribute in person
  // or through their own troops before claiming the forge.
  if(!(d.contributors & (b.realms?1<<game.seatId:3))){
    delete s.defense
    return
  }
  if(d.wave===1){
    d.wave=2
    muster(b,s,d)
    return
  }
  delete s.defense
  const survivors=new Set(b.units(0).filter(u=>u.hp).map(u=>u.serial))
  const took=d.roster.length,returned=d.roster.filter(id=>survivors.has(id)).length
  s.log={outcome:'won',started:d.started,before:[],after:[],village:true,took,returned}
  s.charged=true
  if(!b.realms)s.sharedCharge=true
  for(const id of SIDES)if((d.contributors&(1<<id))&&(!b.realms||game.seatId===id)){
    game.asCaptain(id,()=>b.deeds?.achieve('hunt','last-forgemaster'))
  }
  j.report({kind:'pass',result:'won',count:returned,losses:took-returned})
}
