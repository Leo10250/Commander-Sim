import type { Basin } from './basin'
import { stageSiege } from './captainSiege'
import { companyOf, enlist } from './companies'
import { TYPES, type Kind } from './content'
import { startDiversion } from './frontsTrial'
import { activateWatch } from './initiativeTrial'
import { ground } from './raids'
import { rivalTrial } from './rivalEconomy'
import { RivalLevy } from './rivalLevy'
import { freeForRoad, sendDetachment } from './roadVigil'
import { disband } from './squads'

// The two companies from Brothers in Arms are already in the field.
// Neither has marching orders until the player chooses an offensive.
export function stageOffensive(b:Basin,forgeId:number,sunderId:number){
  startDiversion(b,forgeId,sunderId,true,true)
  const j=b.journey!,army=j.banners!,hero=b.game.heroes[0],towns=b.frontier!.towns
  const forge=towns[forgeId],sunder=towns[sunderId],bramble=towns.find(t=>t.site===1)!
  const legion=j.legion.view!,[guard,hunters]=legion.companies!
  // Start the abduction patrol on the northern road. Otherwise the hero
  // can be carried to the mothership just as the armies meet.
  for(const m of j.harvesters.view.machines)if(m.kind==='saucer'&&m.origin==='fleet')
    Object.assign(m,{x:forge.x-800,y:forge.y-2200})
  const allies=b.units(0)
  for(const [i,m] of guard.members.entries()){
    const u=allies[m.slot]
    if(i===10||i===23)b.train(u,'healer')
    u.hp=TYPES[u.kind].hp
    Object.assign(u,ground(b,{x:forge.x-2240-Math.floor(i/6)*35,y:forge.y+270+(i%6-2.5)*36}))
  }

  // Iris holds the east bank between the two crossings. She can take
  // the southern road to Sunder or block the northern route to Westforge.
  const riders:Kind[]=['archer','knight','horseBow','pike','cavalry','healer','archer','shield',
    'horseBow','knight','cavalry','pike','archer','shield','horseBow','cavalry']
  for(const [i,m] of hunters.members.entries()){
    const u=allies[m.slot]
    b.train(u,riders[i])
    Object.assign(u,ground(b,{x:bramble.x-800+(i%4-1.5)*45,y:bramble.y-980+Math.floor(i/4)*40}),{dir:Math.PI/2})
  }

  // Approach from the west with the regular follow order and both
  // companions. Keep the rear ranks south of the saucer patrol.
  Object.assign(hero,ground(b,{x:sunder.x-1350,y:sunder.y+315}),{dir:0})
  const ranks:Kind[]=['shield','archer','pike','cavalry','armored','archer','knight','shield',
    'horseBow','pike','archer','healer','knight','cavalry','shield','archer']
  for(let i=0;i<98;i++)j.join(hero,i%24===23?'catapult':ranks[i%ranks.length])
  for(let i=0;i<3;i++){
    if(j.join({x:forge.x-2176,y:forge.y+225+i*29},'archer'))enlist(b,guard,allies[b.teams[0].muster!.entered-1])
  }
  let row=0
  for(const u of allies)if(u.hp&&!companyOf(legion,u)&&!army.stationed(u)){
    const p={x:hero.x-48-Math.floor(row/11)*36,y:hero.y+(row%11-5)*37}
    Object.assign(u,ground(b,p),{dir:0})
    row++
  }

  // Draw everything, including the reserve, from the rival's actual levy.
  // The scout has returned. Keep the middle squad free to answer alarms.
  const watch=j.conquest!.rival!.initiative!.watch!
  const sentries=Object.keys(watch).map(i=>b.units(1)[+i])
  disband(b,1,2)
  disband(b,1,3)
  b.teams[1].policy=0
  new RivalLevy(b).seed(150)
  const available=b.units(1).filter(u=>freeForRoad(b,u,true)&&!u.guard&&!watch[u.slot])
  for(const [i,u] of available.splice(0,4).entries()){
    b.train(u,i%2?'archer':'shield')
    Object.assign(u,ground(b,{x:forge.x+(i-1.5)*46,y:forge.y+48}),{dir:Math.PI})
    sentries.push(u)
  }
  const relief:Kind[]=['knight','archer','shield','pike','horseBow','cavalry','healer','archer','knight','shield']
  const reserve=available.splice(0,30)
  for(const [i,u] of reserve.entries()){
    b.train(u,relief[i%relief.length])
    Object.assign(u,ground(b,{x:bramble.x-280+Math.floor(i/6)*36,y:bramble.y+(i%6-2.5)*39}),{dir:Math.PI})
  }
  sendDetachment(b,1,1,reserve,bramble)
  const defenders=available.slice(0,88)
  for(const [i,u] of defenders.entries()){
    b.train(u,i%28===27?'catapult':ranks[i%ranks.length])
    const p={x:sunder.x-160+Math.floor(i/11)*39,y:sunder.y+(i%11-5)*38}
    Object.assign(u,ground(b,p),{dir:Math.PI})
  }
  sendDetachment(b,1,3,defenders,sunder)
  rivalTrial(b)
  activateWatch(b,forgeId,sentries)
  const officer=sentries[0]
  j.conquest!.rival!.initiative!.officer={slot:officer.slot,serial:officer.serial,index:0}
  stageSiege(b,forgeId,undefined,true)
}
