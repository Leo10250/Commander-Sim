import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Kind } from './content'
import { sendFieldOrder } from './fieldCommand'
import { fieldRole } from './fieldRoles'
import { musterMarshal } from './marshal'
import type { Vec } from './model'
import { layout } from './rampart'
import { rivalTrial } from './rivalEconomy'
import { RivalLevy } from './rivalLevy'
import { center, sendSquad } from './squads'

// These rehearsals use the same mixed companies. Keep named soldiers and
// town watches on their own jobs, and give each side one real dive attack.
const company:Kind[]=[
  'shield','pike','giant','archer','knight','cavalry','fireDrake','healer','armored','horseBow',
  'shield','pike','frostColossus','fireBow','knight','cavalry','archer','drakeKnight','ram','catapult',
]

function deploy(b:Basin,units:Infantry[],at:Vec,forward:number,siege:boolean){
  let n=0
  const files={infantry:0,cavalry:0,ranged:0,support:0,siege:0}
  for(const u of units){
    if(!b.companion(u)&&!b.journey!.guilds.member(u)){
      // Keep the heavy train at the siege. On the road only the first
      // companies bring bombers and a catapult, with bows covering the rest.
      const kind=n===0?'dragon':company[(n-1)%company.length]
      b.train(u,!siege&&kind==='fireDrake'&&n>40?'archer':
        !siege&&kind==='catapult'&&n>20?'mage':kind)
      u.wait=(u.slot%19)*.055
      n++
    }
    const role=fieldRole(u.kind), i=files[role]++
    let x:number,y:number
    if(u.kind==='dragon'){
      x=102
      y=-110
    }else if(role==='cavalry'){
      x=108-Math.floor(i/4)*31
      y=(i%2?-1:1)*(158+(i%4<2?0:30))
    }else if(role==='infantry'){
      x=136-Math.floor(i/11)*28
      y=(i%11-5)*26
    }else if(role==='ranged'){
      x=-64-Math.floor(i/10)*29
      y=(i%10-4.5)*29
    }else if(role==='support'){
      x=-30
      y=(i%2?-1:1)*(41+Math.floor(i/2)*39)
    }else{
      x=u.kind==='ram'?168:-166
      y=siege?(Math.floor(i/2)-2)*51:(i-3)*39
    }
    Object.assign(u,{x:at.x+x*forward,y:at.y+y,dir:forward>0?0:Math.PI})
    b.constrain(u,u.side)
    u.formation={x:u.x-at.x,y:u.y-at.y}
  }
}

// Take a small wing out of the same roster. One real guard order brings
// them through the rear ranks, and the player can redirect them at any time.
function relief(b:Basin,field:Infantry[],hero:Vec){
  const wing=field.filter(u=>!b.companion(u)&&(u.kind==='armored'||u.kind==='shield')).slice(-9)
  for(const [i,u] of wing.entries()){
    b.train(u,'shield')
    Object.assign(u,{x:hero.x-375-Math.floor(i/3)*47,y:hero.y+180+(i%3)*48,dir:0})
    b.constrain(u,0)
  }
  // Enter the gap behind the front rank at the shields' own pace.
  sendFieldOrder(b,0,wing.map(u=>u.slot),{x:hero.x+30,y:hero.y+118,mission:'guard',site:-1,post:-1})
}

export function startTitans(b:Basin,trial:'titans'|'titanSiege'|'titanRelief'){
  const siege=trial==='titanSiege'
  const g=b.game,j=b.journey!,army=j.banners!,[hero,rival]=g.heroes
  if(siege){
    // A real guard order keeps the reserve at the gate during this assault.
    const gate=layout(-1,1)!.edges[0]
    new RivalLevy(b).seed(121)
    const defenders=b.units(1).filter(u=>u.hp&&!u.group&&!u.duty)
    deploy(b,defenders,rival,-1,true)
    sendSquad(b,rival,{x:gate.x+64,y:gate.y,slot:3},0)
  }else{
    const invasion=j.conquest!.invasion!,column=b.teams[1].squads[2]!
    const attackers=b.units(1).filter(u=>u.hp&&u.group===3)
    // Complete the existing muster so the invasion retains its own target,
    // casualties, retreat and capture rules after the checkpoint.
    for(const [i,u] of attackers.entries()){
      u.x=column.x+(i%12-5.5)*28
      u.y=column.y+(Math.floor(i/12)-4.5)*28
    }
    invasion.ready=g.tick
    for(let i=0;i<12&&invasion.stage==='muster';i++)g.advance()
    const town=b.frontier!.towns[invasion.town]
    Object.assign(hero,{x:town.x+400,y:town.y+468,dir:0})
    army.order({action:'call'})
    g.army.command(hero,'hold',g.tick)
    deploy(b,attackers,{x:town.x+840,y:town.y+510},-1,false)
    Object.assign(rival,{x:hero.x+275,y:hero.y-50,dir:Math.PI})
    column.center=center(attackers,column)
    invasion.center={...column.center}
    // Vaska forms a firing line before committing to the town's walls.
    rivalTrial(b)
    const war=j.conquest!.rival!
    delete war.trial
    war.launching=true
    musterMarshal(b,war,invasion.town,column.center)
    war.marshal!.plan='volley'
  }
  const field=b.units(0).filter(u=>u.hp&&!u.group&&!army.homeSlots.includes(u.slot)&&!army.unavailable.includes(u.slot))
  deploy(b,field,hero,1,siege)
  if(trial==='titanRelief')relief(b,field,hero)
  g.army.refreshRoster(b)
  army.refresh()
  b.survey[0].refresh(b,0)
  b.survey[1].refresh(b,1)
  j.reports.length=0
}
