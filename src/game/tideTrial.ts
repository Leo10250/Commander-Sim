import type { Basin } from './basin'
import { companyHistory, companyOf, companyVictory, foundCompany } from './companies'
import type { Kind } from './content'
import { battleRecord, fieldCompany } from './enemyCompanies'
import { enableInitiative } from './initiative'
import { ground } from './raids'
import { advanceRivalEconomy, rivalTrial } from './rivalEconomy'
import { RivalLevy } from './rivalLevy'
import { freeForRoad } from './roadVigil'
import { disband } from './squads'
import { maxHealth } from './vitals'

// A checkpoint after the two captures. Only the opening deployment is
// staged. The retreat, next class of recruits and march use the live levy.
export function stageTide(b:Basin,forgeId:number,sunderId:number){
  const g=b.game,j=b.journey!,army=j.banners!,h=g.heroes[0],towns=b.frontier!.towns
  const forge=towns[forgeId],sunder=towns[sunderId],bramble=towns.find(t=>t.site===1)!
  for(const m of j.harvesters.view.machines)if(m.kind==='saucer'&&m.origin==='fleet')
    Object.assign(m,{x:forge.x-800,y:forge.y-2200})
  // The siege train cleared the raider camp beside the southern gate.
  // Its returning patrol would otherwise fight Noll before the levy meets.
  const fork=towns[4].wild
  for(const m of b.wild.militia(fork))b.wild.clash(m,m.hp)
  for(const m of b.creatures)if(m.hp&&b.wild.post(m)===fork)b.wild.clash(m,m.hp)

  // Survey the three suppliers before changing the real banners. This
  // leaves the lost forge and camp in the same ledger as a normal defeat.
  disband(b,1,2)
  b.teams[1].policy=0
  new RivalLevy(b).seed(60)
  rivalTrial(b)
  const v=j.conquest!.rival!
  b.land.occupy(forge.site,0)
  Object.assign(b.wilderness[sunder.wild],{owner:0,at:g.tick,claim:-1,progress:1})
  b.teams[0].captures++
  b.award(0,'capture',b.sites.length+sunder.wild)
  for(const t of [forge,sunder])Object.assign(t,{owner:0,changed:g.tick})
  v.next=g.tick+14*60
  advanceRivalEconomy(b)
  enableInitiative(b,true)

  Object.assign(h,ground(b,{x:sunder.x+120,y:sunder.y+20}),{dir:0,hp:maxHealth(h)})
  j.treasures.award('sunfall',h,false)
  j.treasures.award('phoenix',h,false)
  army.order({action:'home'})
  const allies=b.units(0),muster=b.teams[0].muster!
  const riders:Kind[]=['archer','knight','horseBow','pike','cavalry','healer','archer','shield',
    'horseBow','knight','cavalry','pike','archer','shield','horseBow','cavalry']
  const foot:Kind[]=['knight','shield','armored','pike','archer','knight','archer','healer',
    'shield','archer','pike','knight','cavalry','shield','archer','archer']
  const first=muster.entered
  for(const [i,kind] of riders.entries())
    j.join(ground(b,{x:h.x-75+Math.floor(i/4)*37,y:h.y-175+i%4*34}),kind)
  const second=muster.entered
  for(const [i,kind] of foot.entries())
    j.join(ground(b,{x:forge.x+45+Math.floor(i/4)*33,y:forge.y+(i%4-1.5)*35}),kind)
  const noll=allies[second],cedric=allies[second+8]
  noll.merit+=8
  noll.stands++
  j.legion.feat(noll,'giant')
  cedric.merit+=6
  cedric.rescues+=2
  j.legion.stageVeteran(cedric,'Cedric')
  const guard=foundCompany(b,2,1,noll,j.legion.view!.name,allies.slice(second,muster.entered),true)!
  const hunters=foundCompany(b,3,0,allies[first],'Iris',allies.slice(first,second),true)!
  companyHistory(b,guard,hunters)
  companyVictory(b,'capture',forgeId,forge)
  companyVictory(b,'capture',sunderId,sunder)
  for(const {slot} of guard.members)army.post(allies[slot],forgeId)
  for(const kind of [...foot,...foot])j.join(h,kind)
  army.refresh()
  let n=0
  for(const u of allies)if(u.hp){
    const post=army.target(u)
    if(post)Object.assign(u,post)
    else if(!companyOf(j.legion.view,u)){
      Object.assign(u,ground(b,{x:h.x-60-Math.floor(n/8)*38,y:h.y+(n%8-1)*36}),{dir:0})
      n++
    }
  }

  // Keep the remaining capital guard at home. The Iron Hawks are
  // strung out on the road, so the commander can pursue them immediately.
  const field=b.units(1).filter(u=>freeForRoad(b,u,true)&&u.slot!==g.heroes[1].slot)
    .sort((a,z)=>Number(a.guard)-Number(z.guard)).slice(0,46)
  for(const [i,u] of field.entries()){
    const retreat=i<16
    b.train(u,retreat?riders[i]:i===26||i===37?'ram':foot[i%foot.length])
    const p=retreat?{x:sunder.x+480+Math.floor(i/4)*120,y:sunder.y+(i%4-1.5)*46}:
      {x:bramble.x+Math.floor((i-16)/6)*39-75,y:bramble.y+65+(i-16)%6*34}
    Object.assign(u,ground(b,p),{dir:retreat?0:Math.PI,guard:false,rotation:undefined})
  }
  const hawks=fieldCompany(b,v,bramble.id,field.slice(0,16))
  if(hawks)battleRecord(b,hawks,sunderId,false,false)
  g.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  b.survey[1].refresh(b,1)
  j.reports.length=0
}
