import { atlas } from './atlas'
import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import { MID, dist2, type Vec } from './model'
import { layout, sideOf } from './rampart'
import { fieldGates } from './riches'

// Leave the flag, the two rows of military plots and the east-west
// through road open. Reserve the north corners for the ruler, even when
// a village has been building for several years before its first visit.
const royal = [[152,-211],[-152,-211],[134,230]]
const fields = [[0,280]]
const streets = [[-188,-97],[188,-97],[-142,258],[-185,140],[185,140]]
const schools = [[-64,-268],[64,-268]]
const infill = [[-90,-117],[90,-117]]
const sideLanes = [[-77,-191],[77,-191],[69,194]]
type Use = 'work'|'farm'|'local'|'school'

export function townPlots(b:Basin,t:FrontierTown):Vec[]{
  const j=b.journey!,o=j.opening,pass=j.pass
  const plots:Vec[]=[
    ...o?.works.filter(p=>p.town===t.id)??[],
    ...o?.estate?.farms.filter(p=>p.town===t.id)??[],
    ...t.life?.projects??[],
    ...j.stewards?.filter(p=>p.town===t.id)??[],
    ...j.heart.homes.filter(p=>p.town===t.id),
  ]
  if(j.memory?.town===t.id)plots.push(...j.memory.districts)
  if(pass?.forge?.town===t.id)plots.push(pass.forge)
  if(pass?.road?.town===t.id)plots.push(pass.road.stall)
  for(const p of pass?.letters??[])if(p.town===t.id)plots.push(p.site)
  return plots
}

export function urbanPlot(b:Basin,t:FrontierTown,use:Use,plots:readonly Vec[],planned:readonly Vec[]=[]){
  if(t.site<0||!atlas.expandedTowns)return
  const ring=layout(t.site,0)
  if(!ring)return
  const reserved=use==='work'?royal:use==='farm'?fields:[]
  const rows=use==='school'?[schools,streets,infill,sideLanes]:[reserved,streets,schools,infill,sideLanes]
  for(const row of rows){
    const spacing=row===sideLanes?74:99
    for(const [dx,dy] of row){
      // The outpost's permanent bastion is on the river-facing side.
      const x=t.site>=4&&dx===188&&dy<0?252:dx
      const p={x:t.x+(t.x>MID.x?-x:x),y:t.y+dy}
      if(plots.some(q=>dist2(p,q)<spacing**2)||planned.some(q=>dist2(p,q)<spacing**2)||
        ring.edges.some(e=>sideOf(e,p)<52)||
        b.buildings.some(q=>!q.vacant&&q.span===undefined&&dist2(p,q)<68**2))continue
      return p
    }
  }
}

// Retain each school's path and its endpoint identity (also used by
// apprentices). Only the branch inside the square changes.
export function schoolLane(t:FrontierTown,path:Vec[],door:Vec){
  const last=path.length-1
  for(let i=0;i<=last;i++){
    path[i].x=door.x
    path[i].y=t.y+(door.y-t.y)*i/last
  }
}

// Old campaigns store actual coordinates in addition to span/plot IDs.
// Update in place before rebuilding navigation. Jobs, HP, occupants,
// cooldowns, stock and breach state belong to the existing objects.
export function migrateTownLots(b:Basin){
  const j=b.journey!,towns=b.frontier!.towns
  for(const p of b.buildings){
    if(p.site<0||p.span===undefined)continue
    const edge=layout(p.site,p.owner)?.edges[p.span]
    if(edge){p.x=edge.x;p.y=edge.y}
  }
  b.plots.invalidate()
  fieldGates(j.nations.riches.view.fields,towns)
  for(const t of towns){
    if(t.site<0)continue
    const placed:Vec[]=[]
    for(const p of townPlots(b,t)){
      const home=j.heart.homes.find(h=>h===p)
      // Scenario hospitals on distant bridges are field stations.
      if(home&&dist2(t,p)>425**2)continue
      const use=home?'school':j.opening!.works.some(q=>q===p)?'work':
        j.opening!.estate?.farms.some(q=>q===p)?'farm':'local'
      const lot=urbanPlot(b,t,use,placed)
      placed.push(p)
      if(!lot||!dist2(p,lot))continue
      if(home){
        schoolLane(t,home.path,lot)
        const v=j.heart
        for(const copy of [...v.wolves.lodges,...v.gardens.gardens,...v.gardens.teams,
          ...v.dragons.keepers,...v.dragons.wings,...v.court.halls,...j.wanderers.marches]){
          if(copy.town===t.id&&!dist2(copy,p))Object.assign(copy,lot)
        }
      }
      if(j.memory?.town===t.id&&j.memory.lodge&&!dist2(j.memory.lodge,p))Object.assign(j.memory.lodge,lot)
      const road=j.pass?.road
      if(road?.stall===p){
        const a=road.path.at(-2)!
        const length=road.length+Math.sqrt(dist2(a,lot))-Math.sqrt(dist2(a,p))
        if(road.phase==='home'||road.phase==='return')road.progress*=length/road.length
        road.length=length
        Object.assign(road.path.at(-1)!,lot)
      }
      Object.assign(p,lot)
    }
  }
}
