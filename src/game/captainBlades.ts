import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Mob } from './content'
import { dist2, facing, type Fighter, type Vec } from './model'
import { GearPowers, type Blade, type GearView } from './treasures'

type Target = Infantry | Mob | Fighter
export type CaptainBlade = Exclude<Blade, 'sunfall' | 'glacier'>
export const captainReach = {conduit:206, vein:300, caldera:192, harvest:143, vortex:181} as const

// A transient adapter, never part of the save. Reuse the actual weapon's heavy
// strike, range, magic and animation. The captain gets the healing and kills.
class CaptainStrike extends GearPowers<Target> {
  readonly view:GearView
  readonly timers={petAt:0,guardAt:0,dashArmorAt:0}
  constructor(private b:Basin,private bearer:Infantry|Fighter,private pool:Target[],id:CaptainBlade){
    super()
    this.view={worn:{weapon:id},casts:b.journey!.hoard.casts,rebirth:0}
  }
  protected get now(){return this.b.game.tick}
  protected get stats(){return this.b.game.heroes[0]}
  protected get hero(){
    const {x,y,hp}=this.bearer
    return {x,y,hp,dir:facing(this.bearer,this.pool[0])}
  }
  protected enemies(center:Vec,radius:number){
    return this.pool.filter(v=>v.hp&&dist2(center,v)<radius**2)
      .sort((a,b)=>dist2(a,center)-dist2(b,center))
  }
  protected blocked(point:Vec){return this.b.blocked(this.bearer,point,0)}
  protected override heal(life:number){
    const u=this.bearer,max=TYPES[u.kind!].hp
    if(u.hp)u.hp=Math.min(max,u.hp+Math.max(1,Math.round(life*max/600)))
  }
  protected hit(v:Target,amount:number,stun=false,push=0){
    const b=this.b,source=this.bearer,before=v.hp
    const u='formation' in source?source:b.units(0)[source.slot]
    if(!before||!u)return false
    if('id' in v){
      if(b.wild.damage(v,amount,0,stun&&v.max<400,false,u))u.merit+=2
    }else if('formation' in v){
      if(b.fight.hurt(v,amount,source))u.merit++
      if(stun&&v.hp&&!TYPES[v.kind].major)v.stun=Math.max(v.stun,.8)
    }else{
      b.game.hitHero(v,source,amount,push,'special')
      if(!v.hp&&!v.back)b.gain(0,u)
    }
    if(v.hp===before)return false
    if(v.hp&&push&&('id' in v?v.max<900:'formation' in v&&!TYPES[v.kind].major)){
      this.knock(v,push,()=>b.constrain(v,'id' in v?0:v.side))
    }
    return true
  }
  // No armor, familiar or commander abilities are borrowed with a blade.
  protected protect(){}
  protected aid(){return []}
  protected drum(){}
  protected gainStamina(){}
  protected loot(){}
}

export function captainStrike(b:Basin,u:Infantry|Fighter,id:CaptainBlade,targets:Target[]){
  const pool=targets.sort((a,c)=>dist2(u,a)-dist2(u,c))
  if(!pool.length||dist2(u,pool[0])>captainReach[id]**2)return false
  new CaptainStrike(b,u,pool,id).strike('heavy')
  if(b.survey[0].live(u))b.game.emit('heavy',0,u)
  return true
}
