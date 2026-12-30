import type { Basin } from './basin'
import { kindIndex, MILESTONES, type Kind } from './content'
import { SETTLEMENTS } from './kingdom'
import { linkRoad, placeWagon, roadPoint } from './kingsRoad'
import { CAMPS, MID } from './model'
import { ground } from './raids'
import { deployTrial } from './warTrial'
import { rescueEscort } from './worldTrial'

// A local checkpoint in the same campaign as the council rehearsal.
export function startBanners(b:Basin){
  const g=b.game,j=b.journey!,f=b.frontier!,h=g.heroes[0],ash=f.towns[1]
  deployTrial(g,'council')
  delete j.heart.trial
  j.found(kindIndex.orcHunter)

  // End the ambush, let the actual wagon enter Ashwick, then accept
  // the two guards through the ordinary fellowship.
  const w=f.view.escape!.wagon
  const scout=b.creatures.find(m=>m.id===f.view.rescue!.scout)
  if(scout)scout.hp=0
  rescueEscort(b)
  placeWagon(w,Infinity)
  Object.assign(h,{x:ash.x,y:ash.y})
  for(let i=0;i<14;i++)g.advance()
  f.roadsfolk!.acceptEscort()
  // Both escort veterans promote through the existing captain rules.
  for(const c of f.view.fellowship!)c.rank=1
  f.roadsfolk!.advance()
  const team=b.teams[0],army=j.banners!,red=f.towns[0]
  const forge=f.towns.find(p=>p.culture==='forge'&&(p.x<MID.x)===(ash.x<MID.x))!
  // Westforge has survived the opening horde. Its riders would otherwise
  // meet the tusker while still crossing their own drill yard.
  for(const m of b.creatures)
    if(m.hp&&f.horde?.destination(m)===forge.id)b.wild.damage(m,3000,0,true,true)
  b.land.occupy(forge.site,0)
  forge.owner=0
  for(const town of [red,ash,forge]){
    town.rank=3
    town.prosperity=SETTLEMENTS[3]
    town.population=38
    if(town.site>=0)b.sites[town.site].prosperity=town.prosperity
  }
  team.era=3
  team.points=MILESTONES[3]
  team.cap=b.fieldLimit(0)
  b.earn(h,240)
  const mara=f.view.fellowship!.find(c=>c.name==='Mara')!
  army.order({action:'captain',town:red.id,slot:mara.index})
  Object.assign(h,roadPoint(linkRoad(ash.id,red.id),350))
  j.join(h,'pike')
  j.join(h,'healer')

  // Top up the four existing companies. The posted captain and the
  // shields raised at coronation already occupy places in their ranks.
  function raise(town:number,total:number,roles:Kind[]){
    const home=town<0?CAMPS[0]:f.towns[town]
    const assigned=army.posts.find(p=>p.town===town)!.stationed
    for(let i=assigned;i<total;i++){
      if(!j.join(home,roles[i%roles.length]))break
      army.post(b.units(0)[team.muster!.entered-1],town)
    }
  }
  raise(red.id,36,['outrider','cavalry','hunter','horseBow','cavalry'])
  raise(ash.id,36,['healer','archer','pike','shield','archer','archer'])
  raise(forge.id,36,['knight','armored','shield','pike','knight','catapult'])
  raise(-1,32,['shield','pike','archer','knight'])
  army.refresh()
  let n=0
  for(const u of b.units(0))if(u.hp){
    const at=army.target(u)
    if(at)Object.assign(u,at)
    else{
      Object.assign(u,ground(b,{x:h.x-70+70*(n%3),y:h.y+(n<3?-52:52)}))
      n++
    }
  }
  g.army.refreshRoster(b)
  for(let i=0;i<222;i++)g.advance()
  j.reports.length=0
  b.survey[0].refresh(b,0)
  army.refresh()
}
