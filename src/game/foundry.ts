import { dist2, type Input, type Order, type Vec } from './model'
import { actor, createPass, shareTerrain, stepPass, stepWatch, type PassBattle } from './passBattle'
import { awaken, citadel } from './passSiege'
import { SITES } from './passRegion'
import { FORGE } from './foundryMap'
import { clearGearFX, troopTimers } from './passGear'
import type { MountainPass } from './mountainPass'

type Wing='west'|'east'
export type WatchOrder='intercept'|'defend'
export type Descent={
  room:PassBattle
  captain:number
  name?:string
  order:WatchOrder
  away?:number[]
  waves:Partial<Record<Wing,'coming'|'broken'>>
  notice?:{at:number;key:'intro'|'pump'|'chain'|'guardian'|'ember'|'west'|'east'|'wounded'|'abandon'|'return'}
}

export const below=(s:MountainPass)=>s.depth?.away?s.depth.room:undefined
export function canDescend(p:PassBattle){
  return !!p.siege?.mine&&!p.siege.ember&&p.siege.started===undefined&&!p.outcome&&
    (!p.sally||!!p.sally.won)&&dist2(p.hero,SITES.mine)<205**2&&p.troops.some(u=>u.hp)
}

// Prefer the militia officer so that even two companions can come down.
// If both friends stayed home, two of the actual villagers volunteer.
export function watches(p:PassBattle){
  const living=p.troops.filter(u=>u.hp)
  const named=living.filter(u=>u.name)
  const militia=living.filter(u=>u.local)
  const officer=militia[0]??living.find(u=>!u.name)
  return [...(officer?[officer]:[]),...named].slice(0,5).map(leader=>{
    const party=named.filter(u=>u!==leader).slice(0,3)
    for(const kind of ['healer','armored','pike']){
      if(party.length>=2)break
      const u=militia.find(u=>u.kind===kind&&u!==leader)
      if(u)party.push(u)
    }
    return {leader,party}
  })
}

function chamber(p:PassBattle){
  const r=createPass(p.hero,[])
  r.tick=p.tick
  r.foundry={pump:false,chain:false,ember:false}
  r.siege=citadel()
  r.village=true
  r.ruins=p.ruins
  r.ballista.hp=0
  r.towers=[]
  r.foes=[]
  Object.assign(r.boss,FORGE.guardian,{hp:2600,max:2600,below:true,dir:Math.PI/2})
  for(const center of [FORGE.hub,FORGE.pump,FORGE.chain]){
    const west=center===FORGE.pump,east=center===FORGE.chain
    for(let i=0;i<(east?5:4);i++){
      const kind=west&&i===0?'frostColossus':i===1||east&&i===2?'archer':east?'armored':'axe'
      const home={x:center.x+Math.cos(i*1.74)*161,y:center.y+Math.sin(i*1.74)*146}
      const hp=kind==='frostColossus'?510:kind==='archer'?98:175
      r.foes.push({...actor(home,hp),home,kind,site:'mine',below:true})
    }
  }
  return r
}

// The towers send their existing garrisons. A quick return leaves the
// same column on the road and the player can finish the fight in person.
function sortie(p:PassBattle,d:Descent,side:Wing){
  if(d.waves[side])return
  d.waves[side]='coming'
  let i=0
  for(const f of p.foes)if(f.site===side&&f.hp){
    f.sortie=true
    f.home={x:SITES.mine.x+Math.cos(i*2.4)*95,y:SITES.mine.y+Math.sin(i*2.4)*95}
    i++
  }
}

export function descend(s:MountainPass,slot:number,shared?:Descent){
  const p=s.expedition!
  const chosen=watches(p).find(w=>w.leader.slot===slot)
  if(!canDescend(p)||!chosen||s.depth?.away)return false
  const {leader,party}=chosen
  const d:Descent=s.depth??={room:chamber(p),captain:slot,waves:{},order:'intercept'}
  if(shared&&(shared.away||shared.room.tick>=d.room.tick)){
    shareTerrain(shared.room,d.room)
    d.waves=shared.waves
  }
  d.captain=slot
  d.name=leader.name
  const r=d.room
  // Reinsert these same actors in lineup order on return. Relief appends
  // to the end of the surface roster and never changes the saved indices.
  d.away=p.troops.flatMap((u,i)=>party.includes(u)?[i]:[])
  r.troops=p.troops.filter(u=>party.includes(u))
  p.troops=p.troops.filter(u=>!party.includes(u))
  const entry=shared?.away&&dist2(shared.room.hero,{x:1800,y:2490})<90**2?1890:1800
  r.hero={...p.hero,x:entry,y:2490,dir:-Math.PI/2,below:true}
  clearGearFX(r.hero)
  r.troops.forEach((u,i)=>{
    if(u.friend)delete u.friend.cast
    delete u.cast
    Object.assign(u,troopTimers(u,r.tick-p.tick))
    Object.assign(u,{below:true,x:entry-50+i*53,y:2542,moving:false})
  })
  r.order='follow'
  r.orders={}
  if(!shared?.away)r.siege={...citadel(),heart:p.siege!.heart,charged:p.siege!.charged,embers:p.siege!.embers}
  sortie(p,d,'west')
  d.notice={key:'intro',at:p.tick}
  return true
}

export function ascend(s:MountainPass){
  const p=s.expedition!,d=s.depth!
  if(!d?.away)return false
  const r=d.room
  const failed=!r.hero.hp
  const {x,y}=p.hero
  p.hero={...r.hero,x,y,invulnerable:90,dash:0,moving:false}
  delete p.hero.below
  clearGearFX(p.hero)
  if(failed)p.hero.hp=Math.ceil(p.hero.max*.32)
  d.away.forEach((index,i)=>{
    const u=r.troops[i]
    delete u.below
    delete u.cast
    Object.assign(u,troopTimers(u,p.tick-r.tick))
    if(u.friend)delete u.friend.cast
    Object.assign(u,{x:x-49+i*45,y:y+45})
    p.troops.splice(index,0,u)
  })
  r.troops=[]
  delete d.away
  delete r.companion
  r.effects=[]
  r.warnings=[]
  // A partner may still be fighting the guardian downstairs.
  r.boss={...r.boss,active:false}
  delete r.outcome
  const siege=p.siege!
  siege.charged=r.siege!.charged
  siege.embers=r.siege!.embers
  if(r.foundry!.ember){
    siege.ember=true
    awaken(p,3)
  }
  d.notice={key:failed?'wounded':siege.ember?'return':'abandon',at:p.tick}
  return true
}

export function forgeAction(r:PassBattle){
  const f=r.foundry!,near=(q:Vec,radius=145)=>dist2(r.hero,q)<radius**2
  if(near(FORGE.entrance,125))return 'entrance'
  if(f.ember)return near(FORGE.lift,165)?'lift':undefined
  for(const key of ['pump','chain'] as const)if(!f[key]&&near(FORGE[key]))return key
  if(!r.boss.active&&(f.pump||f.chain)&&near(r.boss,230))return 'guardian'
}

export function watchCount(p:PassBattle){
  return p.foes.filter(f=>f.hp&&f.sortie&&(f.site==='west'||f.site==='east')).length
}

export function watchOrder(p:PassBattle,d:Descent):{at:Vec;order:Order}{
  const captain=p.troops.find(u=>u.slot===d.captain)
  const intercept=d.order==='intercept'&&captain?.hp
  const target={...SITES.mine}
  if(intercept){
    const side=d.waves.west==='coming'?'west':d.waves.east==='coming'?'east':undefined
    if(side){
      const a=Math.atan2(SITES[side].y-target.y,SITES[side].x-target.x)
      target.x+=Math.cos(a)*330
      target.y+=Math.sin(a)*330
    }
  }
  return {at:target,order:intercept?'charge':'follow'}
}

export function resolveWatch(p:PassBattle,d:Descent){
  for(const side of ['west','east'] as const){
    if(d.waves[side]!=='coming'||p.foes.some(f=>f.hp&&f.site===side))continue
    d.waves[side]='broken'
    const tower=p.towers.find(t=>t.site===side)!
    tower.hp=0
    p.warnings=p.warnings.filter(w=>w.source!==side)
    d.notice={key:side,at:p.tick}
  }
}

export function advanceDepth(s:MountainPass,input:Input){
  const p=s.expedition!,d=s.depth!,r=d.room
  const {at,order}=watchOrder(p,d)
  stepWatch(p,at,order)
  resolveWatch(p,d)
  if(!prepareDepth(s,input))return
  stepPass(r,input)
  finishDepth(s)
}

export function prepareDepth(s:MountainPass,input:Input){
  const p=s.expedition!,d=s.depth!,r=d.room,f=r.foundry!
  const action=input.interact&&forgeAction(r)
  if(action==='entrance'||action==='lift'){ascend(s);return false}
  if(action){
    if(action==='guardian'){
      r.boss.active=true
      r.boss.cooldown=70
    }else{
      f[action]=true
      sortie(p,d,'east')
      if(action==='pump'){
        for(let i=r.warnings.length-1;i>=0;i--)if(r.warnings[i].source==='vent')r.warnings.splice(i,1)
        for(const [i,u] of [r.hero,...r.troops].entries()){
          if(!u.hp){
            // Companions are carried wounded. A single dose of spring
            // water gets them back on their feet. Lost soldiers stay lost.
            if(!('name' in u&&u.name))continue
            u.x=r.hero.x+35*(i-2)
            u.y=r.hero.y+40
          }
          u.hp=u.max
          r.effects.push({x:u.x,y:u.y,to:{x:u.x,y:u.y},at:r.tick,until:r.tick+45,kind:'heal',radius:44,enemy:false})
        }
      }
      r.effects.push({...FORGE[action],to:FORGE[action],at:r.tick,until:r.tick+46,kind:'nova',radius:220,enemy:false})
    }
    d.notice={key:action,at:p.tick}
  }
  // Uncooled vents target the floor, including the guardian's chamber.
  // The same dodge, guard and telegraph as an incoming volley apply.
  if(!f.pump&&!f.ember&&r.hero.y<2120&&r.tick%232===120){
    const {x,y}=r.hero
    r.warnings.push({kind:'volley',source:'vent',x,y,dir:0,arc:Math.PI*2,radius:96,at:r.tick,impact:r.tick+83})
  }
  return true
}

export function finishDepth(s:MountainPass){
  const p=s.expedition!,d=s.depth!,r=d.room,f=r.foundry!
  if(!f.pump&&!f.chain)for(const u of [r.hero,...r.troops])u.y=Math.max(u.y,FORGE.gate.y+32)
  if(!r.hero.hp){ascend(s);return}
  if(!r.boss.hp&&(!f.ember||r.outcome||r.foes.length)){
    delete r.outcome
    r.boss.active=false
    r.boss.open=0
    f.ember=true
    d.notice={key:'ember',at:p.tick}
    r.foes=[]
    r.warnings=[]
    r.effects.push({...FORGE.guardian,to:FORGE.guardian,at:r.tick,until:r.tick+80,kind:'breach',radius:345,enemy:false})
  }
}
