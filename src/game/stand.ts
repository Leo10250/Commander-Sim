import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Kind, Mob } from './content'
import type { FrontierTown, Traveller } from './frontier'
import { skyId, type SkyCue } from './dragonFlight'
import { dist2, facing, type Fighter, type Vec } from './model'
import { ground } from './raids'

export type StandKind = 'lock'|'brace'|'deflect'|'salvo'|'rush'|'beat'|'thorns'|'mend'|'drag'|'shelter'|'thornshot'|'evacuate'|'pledge'
export type StandCue = Omit<SkyCue,'kind'> & {kind:StandKind;ally:number;flavor?:'flame'|'rifle'|'sky'|'iron'}
export const legion = ['knight','shield','shield','pike','pike','archer','archer','archer'] as const
export const orchard = ['healer','healer','archer','archer','archer','pike'] as const
export function localTroop(t:FrontierTown,slot:number):Kind{
  return (t.culture==='forge'?legion:orchard)[slot]??'shield'
}
type Defense = {friendly:boolean; bodies:Mob[]; last:number; challenged:boolean; patrol:Traveller[]}

// Neutral companies can fight an orc host without turning into targets
// for the adventurer who came to help. Only the challenged companies
// join the hostile roster, where the normal combat rules apply.
export class Stand {
  readonly cues:StandCue[]=[]
  friends:Mob[]=[]
  private companies=new Map<number,Defense>()
  private settled=new Set<number>()
  private nextId=40000
  constructor(private b:Basin){}

  emit(kind:StandKind,actor:Vec,from:Vec,to:Vec,wind:number,live:number,linger:number,radius:number,ally=-1,victim?:Vec):StandCue{
    const cue={kind,source:skyId(actor),x:from.x,y:from.y,tx:to.x,ty:to.y,at:this.b.game.tick,
      wind,live,linger,radius,ally,victim:victim?skyId(victim):undefined}
    if(this.cues.length>=192)this.cues.shift()
    this.cues.push(cue)
    return cue
  }
  cancel(actor:Vec,kind?:StandKind){
    const id=skyId(actor)
    for(let i=this.cues.length-1;i>=0;i--){
      const c=this.cues[i]
      if(c.source===id && (!kind||c.kind===kind))this.cues.splice(i,1)
    }
  }
  protect(body:Infantry|Mob|Fighter,power:number,from?:Vec){
    const j=this.b.journey!
    power=j.grove.protect(body,power,from)
    if(!('id' in body)&&power>0)power=j.crossing.bells.protect(body,power)
    return power>0?j.iron.protect(body,power,from):0
  }
  guards(id:number){return this.companies.get(id)?.bodies.filter(m=>m.hp)??[]}
  defenders(id:number){
    const rank=this.guards(id)
    return rank.concat(this.b.journey?.guilds?.residents(id)??[])
  }
  active(id:number){return this.companies.has(id)}

  get challenge(){
    const {b}=this,j=b.journey!,h=b.game.heroes[0]
    if(j.founded || !h.hp || h.back || h.slot>=0 || j.dragon.mounted)return
    return b.frontier!.towns.find(t=>t.culture==='forge' && t.owner===-1 && !t.orcs && !t.danger &&
      !this.active(t.id) && !this.settled.has(t.id) && dist2(t,h)<336**2 && !j.offers.includes(t.id))
  }
  challengeForge(){
    const t=this.challenge
    if(!t)return false
    this.raise(t,false,this.b.game.heroes[0],true)
    return this.active(t.id)
  }

  raise(t:FrontierTown,friendly:boolean,toward:Vec,challenged=false){
    if(t.site<0 || t.orcs || this.settled.has(t.id) || this.b.journey?.unliving?.occupied(t))return
    const {b}=this, current=this.companies.get(t.id)
    if(!friendly)b.journey?.guilds.challenge(t)
    if(current){
      if(friendly || !current.friendly)return
      current.friendly=false
      current.bodies=current.bodies.filter(m=>m.hp).map(m=>{
        const body=b.wild.defendSquare(t.site,m,m.hp)
        body.max=m.max
        body.militia={...m.militia!,friendly:false}
        return body
      })
      return
    }
    const dir=facing(t,toward),dx=Math.cos(dir),dy=Math.sin(dir)
    const roster=t.culture==='forge'?legion:orchard
    const bodies:Mob[]=[]
    for(const [slot,kind] of roster.entries()){
      const reach=kind==='healer'?20:kind==='archer'?51:kind==='pike'?89:121
      const lane=(slot<3?slot-1:slot<5?slot-3.5:slot-6)*41
      const p=ground(b,{x:t.x+dx*reach-dy*lane,y:t.y+dy*reach+dx*lane})
      const hp=kind==='knight'?305:kind==='shield'?216:kind==='pike'?144:105
      const m:Mob=friendly?{...p,id:this.nextId++,dir,hp,max:hp,kind:'guard',mark:-1,hit:0}
        : b.wild.defendSquare(t.site,p,hp)
      m.dir=dir
      m.militia={town:t.id,slot,friendly}
      bodies.push(m)
    }
    const patrol:Traveller[]=[],folk=b.frontier!.view.folk
    // The same residents go back to patrolling after a successful defense.
    if(folk)for(const u of folk)if(u.hp && !u.name && !u.posted && u.home===t.id){
      patrol.push({...u})
      u.hp=0
    }
    this.companies.set(t.id,{friendly,bodies,last:b.game.tick,challenged,patrol})
  }

  defend(m:Mob){
    const {b}=this,{town,slot}=m.militia!,t=b.frontier!.towns[town]
    return (t.culture==='forge'?b.journey!.iron:b.journey!.grove).defend(m,t,slot)
  }
  advance(){
    const {b}=this,now=b.game.tick
    for(let i=this.cues.length-1;i>=0;i--){
      const c=this.cues[i]
      if(now>=c.at+c.wind+c.live+c.linger)this.cues.splice(i,1)
    }
    const f=b.frontier!
    if(now%6===0)for(const t of f.towns){
      if(t.site<0 || t.orcs || t.owner===1)continue
      // A defeated free garrison can reform from the pledged town's
      // first volunteers, once the square has had time to recover.
      if(t.owner===0 && !t.danger && t.recruits>=3 && !this.active(t.id))this.settled.delete(t.id)
      const site=b.sites[t.site]
      if(site.owner===-1 && site.progress && site.raising!==-1){
        this.raise(t,false,b.game.heroes[site.raising])
      }
      const band=f.horde?.packs.find(a=>a.to===t.id && dist2(a,t)<510**2)
      if(band){
        this.raise(t,true,band)
        const troop=this.companies.get(t.id)
        if(troop)troop.last=now
      }
    }
    this.friends=[]
    for(const [id,c] of this.companies){
      const t=f.towns[id]
      const alive=c.bodies.filter(m=>m.hp)
      if(!alive.length || t.orcs || (t.owner!==-1 && !c.friendly)){
        if(!alive.length){
          this.settled.add(id)
          if(c.challenged && !t.orcs)b.journey!.win(t)
        }
        for(const m of alive)m.hp=0
        this.companies.delete(id)
        continue
      }
      if(!c.friendly)continue
      if(t.danger)c.last=now
      if(now-c.last>180){
        for(let i=0;i<Math.min(c.patrol.length,alive.length);i++){
          const u=c.patrol[i],m=alive[i]
          u.x=m.x;u.y=m.y;u.side=t.owner
          u.hp=Math.max(1,Math.min(u.hp,Math.round(u.max*m.hp/m.max)))
          f.view.folk?.push(u)
        }
        for(const m of alive)m.hp=0
        this.companies.delete(id)
        continue
      }
      this.friends.push(...alive)
    }
  }
  patrol(){
    for(const m of this.friends){
      m.hit=Math.max(0,m.hit-1/30)
      this.defend(m)
    }
  }
}
