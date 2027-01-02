import type { Basin } from './basin'
import type { Structure } from './content'
import { layout, type Section } from './rampart'
import type { FortPart } from './starFort'
import type { NetworkTown } from './starNetwork'

// The two districts already have surveyed campaign boundaries. Keep the
// campaign Structure authoritative even when damage comes from a trial raid.
function siteOf(b:Basin,t:NetworkTown){
  const id=b.frontier?.towns[t.id]?.site
  if(t.role!=='seat'&&id!==undefined&&id>=0&&layout(id,0))return id
}
function span(b:Basin,site:number,index:number){
  return b.buildings.find(s=>s.site===site&&s.span===index&&!s.vacant)
}
function side(e:Section):FortPart['side']{
  // Survey normals point into the town.
  return Math.abs(e.nx)>Math.abs(e.ny)?e.nx<0?'east':'west':e.ny<0?'south':'north'
}

export function villageParts(b:Basin,t:NetworkTown):FortPart[]{
  const site=siteOf(b,t)
  if(site===undefined||b.sites[site].owner!==0)return []
  const parts=layout(site,0)!.edges.map(e=>{
    // Adding span 0 normally commissions the whole ring, including the
    // rear gate. Reusing existing spans preserves serials and any damage.
    const s=span(b,site,e.index)??b.land.add(0,site,e.gate?'gate':'wall',e,true,undefined,e.index)
    s.districtRepair=true
    return {...e,side:side(e),built:s.progress===1,hp:s.hp,max:s.max}
  })
  b.plots.refresh(b.buildings)
  b.navigation.refresh()
  return parts
}

function sync(p:FortPart,s?:Structure){
  const hp=s?.hp??0,built=s?.progress===1,max=s?.max??p.max
  if(p.hp===hp&&p.built===built&&p.max===max)return false
  // A breach is still a completed wall and can be repaired in place.
  p.hp=hp
  p.max=max
  p.built=built
  return true
}

export function refreshParts(b:Basin,t:NetworkTown,parts:FortPart[]){
  const site=siteOf(b,t)
  if(site===undefined)return
  let changed=false
  for(const p of parts)if(sync(p,span(b,site,p.index)))changed=true
  if(changed)b.navigation.refresh()
}

export function writePart(b:Basin,t:NetworkTown,p:FortPart,hp:number){
  const site=siteOf(b,t)
  if(site===undefined||b.sites[site].owner!==0||!Number.isFinite(hp))return
  const s=span(b,site,p.index)
  if(!s?.districtRepair||s.owner!==0||s.progress!==1||s.x!==p.x||s.y!==p.y)return
  const next=Math.max(0,Math.min(Math.round(hp),s.max))
  if(next<s.hp)b.land.hit(s,s.hp-next,-1)
  else if(next>s.hp){
    s.hp=next
    s.down=0
    s.clear=s.outage=undefined
  }
  if(sync(p,s))b.navigation.refresh()
}
