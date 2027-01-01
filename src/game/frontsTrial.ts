import type { Basin } from './basin'
import { stageSiege } from './captainSiege'
import { companyHistory, foundCompany } from './companies'
import type { Kind } from './content'
import { activateWatch } from './initiativeTrial'
import { dist2 } from './model'
import { ground } from './raids'
import { rivalTrial } from './rivalEconomy'
import { RivalLevy } from './rivalLevy'
import { freeForRoad, sendDetachment } from './roadVigil'
import { maxHealth } from './vitals'

export function startDiversion(b:Basin,forgeId:number,sunderId:number,standard=false,brothers=false,price=false,stags=false){
  const g=b.game,j=b.journey!,army=j.banners!,f=b.frontier!,h=g.heroes[0]
  const forge=f.towns[forgeId],sunder=f.towns[sunderId]

  // The opening alien patrol otherwise abducts the commander during
  // the diversion. Start those two craft back at their mothership.
  const fleet=j.harvesters.view
  for(const m of fleet.machines)if(m.kind==='saucer'&&dist2(m,sunder)<800**2)
    Object.assign(m,{x:fleet.mother.x-110,y:fleet.mother.y+(m.role==='probe'?55:-55)})

  // Ride south with the veterans. Leave the siege train with Noll on
  // the western approach to Westforge, beyond the garrison's sight.
  Object.assign(h,ground(b,{x:sunder.x,y:sunder.y-610}),{dir:Math.PI/2,hp:maxHealth(h)})
  // The longer defense needs a safe observation post north of the hunt.
  if(brothers)Object.assign(h,ground(b,price?{x:forge.x-1210,y:forge.y-95}:{x:forge.x-1110,y:forge.y+230}),{dir:0})
  const reserve=b.teams[0].muster!.entered
  const escort:Kind[]=brothers?
    ['archer','shield','archer','pike','archer','cavalry','archer','knight','archer','pike','archer','shield','cavalry','archer','archer','shield']:
    ['knight','shield','archer','pike','healer','cavalry','archer','knight','armored','pike','archer','shield','cavalry','shield','healer','shield']
  for(const kind of escort)j.join(h,kind)
  j.treasures.award('sunfall',h,false)
  j.treasures.award('phoenix',h,false)
  army.order({action:'home'})
  let n=0
  for(const u of b.units(0))if(u.hp){
    const at=army.target(u)
    if(at)Object.assign(u,at)
    else{
      const p={x:h.x+(n%7-3)*34,y:h.y-36-Math.floor(n/7)*32}
      Object.assign(u,ground(b,p),{dir:h.dir})
      n++
    }
  }
  const first=b.teams[0].muster!.entered
  const company:Kind[]=['knight','shield','armored','pike','archer','knight','archer',
    'ram','shield','archer','healer','pike','knight','ram','cavalry','shield',
    'armored','archer','knight','pike','ram','shield','archer','healer','cavalry','archer']
  if(standard){
    // The healers are with the diversion. The veteran shield line holds the forge approach.
    company[10]='shield'
    company[23]='armored'
  }
  for(const [i,kind] of company.entries()){
    const at=ground(b,{x:forge.x-1000-Math.floor(i/6)*36,y:forge.y+(i%6-2.5)*34})
    j.join(at,kind)
  }
  const noll=b.units(0)[first]
  noll.merit+=8
  j.legion.feat(noll,'giant')
  if(standard){
    noll.hp=stags?2:price?14:26
    noll.stands++
    // Cedric commands the second rank, a shield behind the first ram.
    const cedric=b.units(0)[first+8]
    cedric.merit+=6
    cedric.rescues+=2
    j.legion.stageVeteran(cedric,'Cedric')
    if(brothers){
      const row=b.units(0).slice(reserve,first)
      const guard=foundCompany(b,2,1,noll,j.legion.view!.name,b.units(0).slice(first,first+company.length),true)!
      const hunters=foundCompany(b,3,0,row[0],'Iris',row,true)!
      companyHistory(b,guard,hunters)
    }
  }

  // Sunder has its own garrison. A separate reserve watches the forge.
  // No alarm or relief order is staged. Both depend on the player's move.
  new RivalLevy(b).seed(80)
  const field=b.units(1).filter(u=>freeForRoad(b,u)&&!u.guard)
  // Leave eight of the first twenty at the capital.
  const defenders=field.slice(0,12),watch=field.slice(20,brothers?28:44)
  const roles:Kind[]=['knight','archer','shield','pike','archer','shield','cavalry','healer']
  for(const [i,u] of defenders.entries()){
    b.train(u,roles[i%roles.length])
    const at=ground(b,{x:sunder.x+(i%4-1.5)*34,y:sunder.y-34+Math.floor(i/4)*34})
    Object.assign(u,at,{dir:-Math.PI/2})
  }
  sendDetachment(b,1,3,defenders,sunder)
  for(const [i,u] of watch.entries()){
    b.train(u,roles[i%roles.length])
    const p=i===0?{x:forge.x,y:forge.y+145}:
      {x:forge.x+(i%4-1.5)*74,y:forge.y+(Math.floor(i/4)-2.5)*49}
    Object.assign(u,ground(b,p),{dir:Math.PI})
  }
  j.reports.length=0
  rivalTrial(b)
  activateWatch(b,forgeId,watch)
  stageSiege(b,forgeId,brothers?undefined:sunderId,brothers)
  if(stags){
    const rival=j.conquest!.rival!
    rival.siege!.stags=true
    rival.initiative!.officer={slot:watch[0].slot,serial:watch[0].serial,index:0}
    // Edda keeps a few of the levy at the eastern exit. They belong to
    // the same watch as the spears at the gate, even if Rurik falls.
    const rear=field.slice(28,32)
    for(const [i,u] of rear.entries()){
      Object.assign(u,ground(b,{x:forge.x+240+i*22,y:forge.y+110+i*19}),{dir:Math.PI,merit:8-i})
      rival.initiative!.watch![u.slot]={serial:u.serial,town:forge.id,target:{x:u.x,y:u.y},rear:true}
    }
    g.army.refreshRoster(b)
  }
  if(standard&&!brothers)j.conquest!.rival!.siege!.standardTrial=true
}
