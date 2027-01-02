import type { Battle } from './battle'
import type { LegacyLayout } from './campaignV1'
import { dist2 } from './model'
import { wildPlaces } from './wilderness'

// Campaign v1 and v2 both number services by traversing a seeded world.
// Reserve the retired references at their old positions in that traversal
// only. The live world and new saves contain no instructor wagons.
export function trainingLayout(game:Battle,older?:LegacyLayout,beforeRoyalCamp=false):LegacyLayout{
  const b=game.basin!,guilds=b.journey!.guilds,towns=b.frontier!.towns
  // Versions 1 and 2 predate the extra household. Keep its new callbacks,
  // but omit them while matching the old graph's seeded object numbers.
  const extra=(o:object,k:string)=>beforeRoyalCamp&&o===b.frontier&&k==='royalHouseholds'
  const slots=Number(guilds.view.houses.some(q=>q.source!==undefined))+
    Number(towns.some(t=>t.culture==='forge')&&wildPlaces().some(p=>p.kind==='lair'))+
    Number(towns.some(t=>t.culture==='raider'&&t.id!==0&&dist2(game.heroes[0],t)>1300**2))
  return {
    visit(o,k,add){
      if(extra(o,k))return
      if(o===guilds&&k==='roster'){
        add(new Set())
        add(new WeakMap())
      }
      if(o===guilds.view&&k==='members')add(Array.from({length:slots},()=>({})))
      if(older)older.visit(o,k,add)
      else add(Reflect.get(o,k))
    },
    key:(o,k)=>older?.key(o,k)??k,
    keep:(o,k)=>extra(o,k)||!!older?.keep(o,k),
    finish:()=>older?.finish()
  }
}

type PastEvent={kind?:string;step?:string;hireIssue?:string}
function retired(e:PastEvent){
  return e.kind==='teacher'||e.kind==='lesson'&&e.step!=='switched'||e.kind==='changed'&&e.hireIssue==='teacher'
}

// Run only when the file included the former convoy data. Keep unit
// identities, instructors, mastery, costs and ordinary trade records.
export function migrateTraining(game:Battle){
  const b=game.basin!,j=b.journey!,guilds=j.guilds,v=guilds.view
  guilds.restoreSightings()
  if(!Object.hasOwn(v,'wagons'))return
  for(const key of ['sources','offered','captain'])Reflect.deleteProperty(guilds,key)
  for(const key of ['wagons','trail','focus'])Reflect.deleteProperty(v,key)
  if(v.last&&['ambush','saved','lost','guiding','sent'].includes(v.last.what))delete v.last
  for(const q of v.houses){
    for(const key of ['depart','destination','unload'])Reflect.deleteProperty(q,key)
    for(const route of q.routes??[])Reflect.deleteProperty(route,'wagon')
  }
  for(const s of j.nations.rush.view.sites){
    Reflect.deleteProperty(s,'master')
    Reflect.deleteProperty(s,'taught')
  }
  j.reports=j.reports.filter(e=>!retired(e))
  for(const t of b.frontier!.towns)if(t.owner===0)guilds.open(t)
}
