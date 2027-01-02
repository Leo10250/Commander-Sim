import type { Basin } from './basin'
import type { Mob } from './content'
import type { Infantry } from './army'
import { FIELD, clamp, dist2, type Fighter, type Vec } from './model'
import { contain } from './map'
import { enemyKingdom } from './kingdomCombat'

export type SkyKind='strafe'|'snatch'|'fall'|'slam'|'gust'|'sweep'|'tail'|'stagger'|'roar'|'spark'|'molt'|'rescue'|'ride'|'burst'|'soar'|'hoard'|'breath'
export type SkyCue=Vec & {
  kind:SkyKind; source:number; tx:number;ty:number;at:number
  wind:number;live:number;linger:number;radius:number;victim?:number
}
type Body = Infantry | Fighter | Mob

// Slot ids match war formations. Companions have no army slot.
export function skyId(x:Vec):number {
  const v=x as Body
  if('id' in v)return -2-v.id
  if('act' in v)return -1000001-v.side
  if('formation' in v)return v.side*10000+v.slot
  return -1
}

export class DragonFlight {
  readonly cues:SkyCue[]=[]
  private lifted=new WeakMap<Body,number>()
  constructor(private b:Basin){}

  advance(){
    const now=this.b.game.tick
    for(let i=this.cues.length-1;i>=0;i--){
      const c=this.cues[i]
      if(now>=c.at+c.wind+c.live+c.linger)this.cues.splice(i,1)
    }
  }
  emit(kind:SkyKind,actor:Vec,from:Vec,to:Vec,wind:number,live:number,linger:number,radius:number,victim?:Vec):SkyCue{
    const c={kind,source:skyId(actor),x:from.x,y:from.y,tx:to.x,ty:to.y,at:this.b.game.tick,wind,live,linger,radius,
      victim:victim?skyId(victim):undefined}
    if(this.cues.length>=64)this.cues.shift()
    this.cues.push(c)
    return c
  }
  cancel(actor:Vec,kind?:SkyKind){
    const id=skyId(actor)
    for(let i=this.cues.length-1;i>=0;i--){
      const c=this.cues[i]
      if(c.source===id && (!kind||kind===c.kind))this.cues.splice(i,1)
    }
  }
  held(v:Body){return (this.lifted.get(v)??-1)>=this.b.game.tick}

  carry(v:Body,to:Vec){
    if(!v.hp || 'id' in v && (v.divinity || v.hardware || v.citadel || v.undead?.role==='anchor'))return
    const d=Math.min(1,36/Math.max(1,Math.sqrt(dist2(v,to))))
    const p={x:clamp(v.x+(to.x-v.x)*d,34,FIELD.width-34),y:clamp(v.y+(to.y-v.y)*d,34,FIELD.height-34)}
    contain(p,this.b,'id' in v?-1:v.side)
    if(dist2(v,p)>40**2)return
    v.x=p.x;v.y=p.y
    if('formation' in v){v.vx=v.vy=0;v.moving=false}
    this.lifted.set(v,this.b.game.tick+1)
  }

  // A pass through a column can catch many soldiers, each only once.
  // The same flames can turn an orc warband against a wild dragon.
  burn(actor:Vec,at:Vec,radius:number,damage:number,ally:boolean,hit:Set<object>){
    const b=this.b
    const touched=(v:Body)=>{
      if(!v.hp || v===actor || hit.has(v) || dist2(v,at)>radius**2)return false
      hit.add(v)
      return true
    }
    const rival=ally ? enemyKingdom(b,actor===b.journey?.roost.view.ally || actor===b.journey?.roost.view.warden
      ? b.game.captain(b.journey!.roost.owner) : actor) : undefined
    for(const h of b.game.fighters)if((!ally||h.side||b.game.ownerOf(h)===rival) && touched(h))
      b.game.hitHero(h,actor,damage,12,'special')
    b.game.army.nearby(at,radius,u=>{
      if(ally && !u.side && (u.captain??0)!==rival)return
      if(touched(u))b.fight.hurt(u,ally?damage:Math.round(damage*.45),actor)
    },ally && rival===undefined?1:undefined)
    for(const m of b.creatures){
      if((ally?m.id===b.journey?.dragon.mother:m.kind==='drake') || !touched(m))continue
      if(ally)b.wild.damage(m,damage,0,false,false,'formation' in actor?actor as Infantry:undefined)
      else b.wild.clash(m,damage,actor)
    }
    b.journey?.unliving?.burn(at,radius)
  }
}
