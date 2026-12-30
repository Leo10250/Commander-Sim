import type { FrontierTown } from '../game/frontier'
import type { Craft, Workshop } from '../game/diaspora'
import { invention, previewLesson } from '../game/workshop'
import { dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { cultureName } from './frontierText'
import { lessonName } from './kinNames'

export function heldByDead(f:Frame,t:FrontierTown){
  return !!f.basin!.journey!.afterlife?.bells.some(q=>q.state==='black'&&dist2(q,t)<4)
}

// A teacher knows their own destination. Other choices come from the
// player's travels, so browsing a wagon never uncovers the whole map.
export function lessonTowns(f:Frame,w:{from?:number;to:number}){
  const h=f.heroes[0],v=f.basin!
  const rank=(t:FrontierTown)=>t.id===w.to?0:t.owner===0?1:2
  return v.frontier!.towns.filter(t=>t.id!==w.from&&!heldByDead(f,t)&&
    (t.id===w.to||t.owner===0||visibility(f,0,t)>0||v.journey!.diaspora?.houses.some(q=>q.town===t.id&&q.known)))
    .sort((a,b)=>rank(a)-rank(b)||dist2(a,h)-dist2(b,h))
}

// Some towns have many teachers. Explain the smallest combination that
// produces the actual unit, even if a newer lesson didn't change training.
export function trainingLine(t:FrontierTown,q?:Workshop,incoming?:Craft){
  const unit=incoming?previewLesson(t,incoming,q).role:q?.unit
  if(!unit)return cultureName(t)
  const first=unit===q?.unit?q.origins?.[unit]??q.crafts[0]:incoming
  const crafts=[...new Set([...(first?[first]:[]),...(q?.crafts??[]),...(incoming?[incoming]:[])])]
  const single=crafts.find(c=>invention(t,[c])===unit)
  const recipe=single?[single]:crafts.filter(c=>invention(t,crafts.filter(k=>k!==c))!==unit)
  return [cultureName(t),...recipe.map(lessonName)].join(' + ')
}
