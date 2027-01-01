import type { Frame } from '../game/model'
import { foreignWagon, raidWagon, type Merchant } from '../game/princes'
import { visibility } from '../game/vision'
import { roadCaptain } from './highwayStatus'

export function foreignCaravan(f:Frame,w:Merchant){
  const b=f.basin,towns=b?.frontier?.towns
  if(!b||!towns||!foreignWagon(w,towns)||visibility(f,0,w)!==2)return false
  // A capture changes the banner before the town ledger. The other
  // captain's flags can also be outside this captain's local sight.
  const outside=(id:number)=>{
    const t=towns[id],flag=t.site>=0?b.sites[t.site]:b.wilderness?.[t.wild]
    return !!flag&&flag.owner!==0&&!b.journey?.realms?.otherTowns.includes(id)
  }
  return outside(w.from)&&outside(w.origin??w.from)
}

// The gold clasp marks a wagon to approach. Range is checked only
// at the cart, and the host still checks the path and the exact voyage.
export function raidTarget(f:Frame,w:Merchant){
  const b=f.basin,j=b?.journey,v=j?.wealth?.princes,h=f.heroes[0]
  if(!j?.opening||!v||!b?.frontier||f.outcome!==null||j.pass?.expedition||j.pass?.panel||
    h.hp<=0||h.back||h.slot!==-1||j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined)return false
  return !v.raids?.some(r=>r.captain===roadCaptain(f))&&
    raidWagon(v,w,b.frontier.towns,j.relic?.bow.merchant)&&foreignCaravan(f,w)
}
