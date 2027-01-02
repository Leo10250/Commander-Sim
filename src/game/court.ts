import type {Basin} from './basin'
import type {FrontierTown} from './frontier'
import type {Hearth} from './heart'
import type {HazardKind,Kind} from './content'
import {spend,type Good} from './wealth'
import {dist2,foe,type Vec} from './model'
import {Pursuit,type PursuitView} from './royalHorn'

// Smaller schools use the same storehouses as the three great traditions.
// A finished commission can graduate one specialist or defend one gate.
type Craft={good:Good;defense:HazardKind;range:number;radius:number;power:number}
export const crafts:Partial<Record<Kind,Craft>>={
  pike:{good:'steel',defense:'charge',range:285,radius:38,power:82},
  armored:{good:'timber',defense:'ward',range:360,radius:137,power:0},
  fireBow:{good:'timber',defense:'volley',range:615,radius:91,power:54},
  spellblade:{good:'glass',defense:'spell',range:378,radius:79,power:84},
  demolisher:{good:'storm',defense:'shell',range:515,radius:116,power:117},
  orcHunter:{good:'steel',defense:'slam',range:213,radius:125,power:98},
}
const ordinary:Craft={good:'scrap',defense:'towerShot',range:358,radius:71,power:54}
type Hall=Vec & {town:number;kind:Kind;load:number;worked:number;fired:number}
export type CourtView={halls:Hall[];remains:(Vec & {town:number;at:number;name:string;kind:Kind|'glass'})[];pursuit?:PursuitView}
export class Court {
  readonly view:CourtView={halls:[],remains:[]}
  private hunt?:Pursuit
  constructor(private b:Basin){}
  horn(){
    const j=this.b.journey!
    if(!j.opening||!j.founded||j.heart.coronation?.kind!=='orcHunter')return
    this.hunt=new Pursuit(this.b)
    this.view.pursuit=this.hunt.view
  }
  supports(k:Kind,t:FrontierTown){
    return !!this.b.journey!.wealth.stores[t.id].stock[(crafts[k]??ordinary).good]
  }
  abandon(h:Hearth){
    this.view.remains.push({x:h.x,y:h.y,town:h.town,name:h.name,kind:h.kind,at:this.b.game.tick})
    this.view.halls=this.view.halls.filter(a=>a.town!==h.town||a.kind!==h.kind)
  }
  apprentice(t:FrontierTown){
    const j=this.b.journey!
    if(t.recruits%2===0||t.owner===-1||j.unliving.occupied(t))return
    const hall=this.view.halls.find(a=>a.town===t.id&&a.load)
    if(!hall)return
    const h=j.heart.homes.find(h=>h.town===t.id&&h.kind===hall.kind)
    if(!h)return
    hall.load--
    h.deeds++
    j.stand.emit('pledge',h,h,t,0,45,13,68,t.owner)
    return h.kind
  }
  advance(homes:Hearth[]){
    const b=this.b,now=b.game.tick,j=b.journey!
    if(this.hunt&&!this.hunt.advance()){
      delete this.hunt
      delete this.view.pursuit
    }
    if(now%12)return
    for(const h of homes){
      const t=b.frontier!.towns[h.town],s=t.owner,plan=crafts[h.kind]??ordinary
      let a=this.view.halls.find(a=>a.town===t.id&&a.kind===h.kind)
      if(!a){
        a={x:h.x,y:h.y,town:t.id,kind:h.kind,load:1,worked:now,fired:-500}
        this.view.halls.push(a)
      }
      const q=j.wealth.stores[t.id]
      if(!t.danger&&a.load<3&&now-a.worked>=420&&!j.nations.crown.needs(t.id,plan.good)&&spend(q,plan.good)){
        q.craft=plan.good
        q.crafted=a.worked=now
        a.load++
      }
      if(s===-1||!a.load||now-a.fired<181)continue
      const e=foe(s),hero=b.game.heroes[e],r=plan.range
      const enemy=hero.hp&&!hero.back&&dist2(t,hero)<r*r?hero:b.game.army.closest(e,t,r)??
        b.creatures.find(m=>m.hp&&!m.undead?.ally&&!m.militia?.friendly&&dist2(t,m)<r*r)
      if(!enemy)continue
      const target=plan.defense==='ward'?t:enemy
      if(b.fight.warn(plan.defense,s,h,target,plan.radius,plan.defense==='ward'?5:.94,plan.power)){
        a.fired=now
        a.load--
        h.deeds++
      }
    }
  }
}
