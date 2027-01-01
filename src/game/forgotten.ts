import type { Basin } from './basin'
import { chainLightning, conducting, imprint, RelicPowers } from './relicPowers'
import type { BashStyle, Mob, Structure, Weapon } from './content'
import type { HarvestView } from './harvesters'
import type { Worn } from './treasures'
import { BLADE_REACH, bladeFan } from './crown'
import type { WarTarget } from './war'
import type { Infantry } from './army'
import { TYPES } from './content'
import { CAMPS, FIELD, MID, dist2, facing, type Side, type Strike, type Vec } from './model'
import { healHero } from './vitals'
import { attackShape, inShape, segment } from './weapons'
import { ground } from './raids'
import { skyId } from './dragonFlight'
import { fortification } from './map'
import { inWoods, stream } from './atlas'
import { wildPlaces } from './wilderness'
import type { GodTrial } from './warTrial'

export const gods=['mirror','architect','storm','sorcerer','overlord'] as const
export type God=typeof gods[number]
export type Divine=God|'pillar'|'illusion'
type Imprint={move:Strike; weapon:Weapon; style?:BashStyle; blades?:number; worn?:Worn}
export type Shrine=Vec & Partial<Imprint> & {
  kind:God; seen:boolean; id?:number; loot?:Vec; earned?:number; woke?:number
  stagger?:number; phase?:number; captain?:Side; partnerOwned?:boolean
}
type Power='echo'|'rise'|'rebuild'|'thunder'|'bolt'|'crack'|'eclipse'|'wake'|'ascend'|'fall'|'shatter'|'meteor'|'veil'|'bind'|'release'|'decoy'|'guide'
export type Omen=Vec & Partial<Imprint> & {
  kind:Power; god:God; at:number; wind:number; live:number; to:Vec; radius:number; ally:boolean
  dir?:number; source?:'wall'|'ruin'|'pillar'; captain?:Side
}
export const echoWidth=(q:Omen)=>q.move==='heavy'?46:21
export function reflectedFan(q:Omen){
  return q.blades?bladeFan({x:q.x,y:q.y,dir:q.dir!,blades:q.blades,heavy:q.move==='heavy',at:q.at,hits:[]}):[]
}
// The parry cue uses the exact copied weapon, arc and Crown lanes that
// resolve the strike. Standing in overlapping lanes still costs one hit.
export function echoPower(q:Omen,p:Vec,fan=reflectedFan(q)){
  const spec=attackShape({back:0,weapon:q.weapon},q.move!,q.style)
  if(dist2(q,p)>(q.blades?BLADE_REACH:spec.reach+13)**2)return 0
  const contact=inShape(q,q.dir!,p,spec,12)
  const blade=fan.some(end=>segment(p,q,end,echoWidth(q)))
  return (contact?spec.damage:0)+(blade?((q.move==='heavy'?245:86)+(q.blades!-3)*12):0)
}
export type ForgottenView={
  shrines:Shrine[]; signs:Omen[]; rods:Vec[]; towers:(Vec&{until:number;captain?:Side})[]
  puppets:{slot:number;until:number}[]; scars:(Vec&{radius:number;until:number})[]
  trail?:Vec; focus?:God; guide?:Shrine; discovered:boolean
}
type Watch={body:Mob; next:number; stage:number; last?:number; casting?:Omen; memory?:Imprint[]; replay?:number}
type Masonry=
  | {source:'ruin';from:Structure;scrap:HarvestView['wrecks'][number]}
  | {source:'wall';from:Structure}
  | {source:'pillar';from:Mob}
// A warning can span a save. Keep its commitment and the actual bodies
// involved as data. A new wall or a new caster can't inherit an old spell.
type Cast=
  | {kind:'echo';duel:boolean}
  | {kind:'rebuild';watch:Watch;supply:Masonry}
  | {kind:'rise'|'rift';body:Mob}
  | {kind:'thunder'|'eclipse';watch:Watch}
  | {kind:'crack';shade:Mob;power:number}
  | {kind:'meteor'}
const health={mirror:760,architect:1060,storm:960,sorcerer:840,overlord:2700}
const xy=({x,y}:Vec)=>({x,y})
const point=(p:Vec,angle:number,r:number)=>({x:p.x+Math.cos(angle)*r,y:p.y+Math.sin(angle)*r})
const range=(p:Vec)=>(a:Vec,b:Vec)=>dist2(a,p)-dist2(b,p)
const armor=(p:WarTarget)=>'formation' in p && conducting(p.kind)
export const complete=(v:ForgottenView)=>v.shrines.every(s=>s.kind==='overlord'||s.earned!==undefined)

// The shrines exist before there is a quest. A sleeping statue has no hit
// points and cannot be accidentally awakened by a passing army.
export class Forgotten {
  readonly view:ForgottenView={shrines:[],signs:[],rods:[],towers:[],puppets:[],scars:[],discovered:false}
  private watchers=new Map<God,Watch>()
  private stones=new Map<Mob,{pos:Vec;until:number}>()
  private pending=new Map<Omen,Cast>()
  private masks=new Set<Mob>()
  private threads=new Map<Infantry,{serial:number;until:number;next:number;caster:Watch}>()
  private doubles=new Map<Omen,number>()
  private lastGuide=-120
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  private shrine(kind:God){return this.view.shrines.find(q=>q.kind===kind)!}
  private worn(kind:God){
    const s=this.shrine(kind)
    return s.earned!==undefined && (s.captain===undefined||s.captain===this.b.game.seatId)
  }
  snapshot():ForgottenView {
    if(!this.b.game.partner)return this.view
    // The five seals unlock the final encounter together. Only the
    // captain who awakened each shrine can collect and wield its power.
    const shrines=this.view.shrines.map(s=>s.captain!==undefined && s.captain!==this.b.game.seatId
      ? {...s,partnerOwned:true} : s)
    return {...this.view,shrines}
  }
  private get onFoot(){
    const h=this.hero,j=this.b.journey!
    // A shove from a revenant uses the same motion flag as a dragon
    // snatch. Neither should erase a strike that actually landed.
    return h.hp>0&&!h.back&&h.slot===-1&&!j.dragon.mounted&&!j.walking.aboard&&j.harvest.flight===undefined
  }

  dawn(){
    const b=this.b,j=b.journey!,start=b.sites[0],v=this.view
    const avoid:Vec[]=[...CAMPS,this.hero,j.dragon.nest,j.regalia,j.walking,...j.afterlife.bells,
      ...b.creatures.filter(m=>m.kind==='colossus'||m.id===b.frontier?.horde?.drum),
      j.harvest.forge,j.harvest.mother]
    if(j.regalia.rivalPosition)avoid.push(j.regalia.rivalPosition)
    const places=[...wildPlaces(),...b.sites,...b.frontier!.towns]
    // A different circuit of shrines per world. Keep the first duel on
    // the starting bank, the eclipse beyond a river, and room to dodge.
    const roll=stream(b.worldSeed^0x6378af5)
    const order:God[]=[...gods]
    for(let i=3;i>0;i--){
      const n=Math.floor(roll()*(i+1))
      const swap=order[i]
      order[i]=order[n]
      order[n]=swap
    }
    for(const [i,kind] of order.entries()){
      let score=-Infinity,site:Vec={x:0,y:0}
      for(let n=0;n<360;n++){
        const p=point(start,roll()*Math.PI*2,850+i*450+roll()*(1600+i*1120))
        if(p.x<465||p.y<465||p.x>FIELD.width-465||p.y>FIELD.height-465||Math.abs(p.x-MID.x)<455)continue
        const home=(start.x<MID.x)===(p.x<MID.x)
        const merit=Math.min(1.45,...avoid.map(q=>dist2(q,p)/930**2),
          ...places.map(q=>dist2(q,p)/520**2),...v.shrines.map(q=>dist2(q,p)/1250**2))
          -(inWoods(p) ? .26 : 0)-((i===0&&!home||i===4&&home) ? .7 : 0)
        if(merit>score){score=merit;site=p}
        if(score>1.37)break
      }
      v.shrines.push({...ground(b,site),kind,seen:false})
    }
  }

  private sign(kind:Power,god:God,from:Vec,to:Vec,wind:number,live:number,radius:number,ally=false){
    const q:Omen={...xy(from),kind,god,at:this.now,wind,live,to:xy(to),radius,ally}
    if(ally&&this.b.game.partner)q.captain=this.b.game.seatId
    this.view.signs.push(q)
    return q
  }
  private cancel(q:Omen){
    this.view.signs=this.view.signs.filter(c=>c!==q)
    this.pending.delete(q)
  }

  private wake(s:Shrine){
    const hp=health[s.kind]
    const m=this.b.wild.roamer('guard',s,hp)
    m.divinity=s.kind
    m.dir=facing(m,this.hero)
    s.woke=this.now
    if(this.b.game.partner)s.captain=this.b.game.seatId
    s.id=m.id
    s.seen=this.view.discovered=true
    if(s.kind==='mirror')Object.assign(s,this.kit('heavy'))
    this.watchers.set(s.kind,{body:m,next:this.now+(s.blades?98:46),stage:0})
    this.sign('wake',s.kind,s,s,0,52,112)
    if(s.kind==='storm'){
      for(let i=0;i<3;i++)this.view.rods.push(ground(this.b,point(s,Math.PI+(i*2*Math.PI/3),141)))
    }
  }

  act(intent?:string):'foot'|'shrine'|'guide'|undefined{
    if(!this.onFoot)return 'foot'
    const h=this.hero,v=this.view
    const s=v.shrines.find(s=>s.earned===undefined&&s.woke===undefined&&dist2(h,s)<270**2)
    if(s && (s.kind!=='overlord'||complete(v))){
      if(intent!==undefined && intent!=='gods:'+s.kind)return 'shrine'
      this.wake(s)
      this.track()
      return
    }
    if(intent!==undefined&&intent!=='gods:seek'||!v.guide)return 'shrine'
    if(this.now<this.lastGuide+60)return 'guide'
    this.bearing()
  }

  private bearing(after=this.now){
    const v=this.view
    v.signs=v.signs.filter(q=>q.kind!=='guide')
    if(!v.guide)return
    this.sign('guide',v.guide.kind,this.hero,v.guide.loot??v.guide,0,300,0,true).at=after
    this.lastGuide=this.now
  }

  private track(){
    const v=this.view,h=this.hero
    if(!v.discovered)return
    const left=v.shrines.filter(s=>s.earned===undefined && (s.kind!=='overlord'||complete(v))).sort(range(h))
    const focus=left.find(s=>s.loot)??left.find(s=>s.id!==undefined)??left.find(s=>s.seen)
    v.focus=focus?.kind
    const actor=focus&&this.watchers.get(focus.kind)?.body
    v.trail=focus&&xy(focus.loot??actor??focus)
    v.guide=v.shrines.some(s=>s.earned!==undefined)?left.find(s=>!s.seen)??focus:undefined
  }

  private claim(s:Shrine){
    const p=s.loot!,h=this.hero,v=this.view
    s.earned=this.now
    if(this.b.game.partner)s.captain=this.b.game.seatId
    delete s.loot
    // A melee kill can put the relic directly under the player. Let
    // the silhouette break apart before the power flies to its owner.
    const fall=v.signs.find(q=>q.kind==='fall'&&q.god===s.kind)
    const reveal=fall?Math.max(this.now,fall.at+46):this.now
    this.sign('ascend',s.kind,p,h,0,91,154,true).at=reveal
    this.b.teams[0].horn=100
    const healed=healHero(h,185)
    this.b.journey!.report({kind:'duel',relic:s.kind,healed:Math.round(healed)},
      this.b.deeds?.achieve('hunt',s.kind,true))
    this.b.earn(h,15,'boss')
    if(complete(v))this.shrine('overlord').seen=true
    this.track()
    this.bearing(reveal+56)
  }

  death(m:Mob){
    if(this.stones.delete(m)){
      this.sign('shatter','architect',m,m,0,22,32)
      return
    }
    if(this.masks.delete(m)){
      this.sign('shatter','sorcerer',m,m,0,32,56)
      return
    }
    const s=this.view.shrines.find(v=>v.id===m.id)
    if(!s)return
    this.watchers.delete(s.kind)
    delete s.id
    s.loot=ground(this.b,xy(m))
    for(const q of [...this.pending.keys()])if(q.god===s.kind&&!q.ally)this.cancel(q)
    if(s.kind==='storm')this.view.rods=[]
    if(s.kind==='architect')for(const p of this.stones.keys())p.hp=0
    if(s.kind==='sorcerer')this.release()
    if(s.kind==='overlord'){
      this.view.scars=[]
      this.release()
    }
    this.sign('fall',s.kind,m,m,0,80,112)
    this.track()
  }
  private stun(s:Shrine,w:Watch,duration:number){
    s.stagger=this.now+duration
    w.next=s.stagger+16
    if(w.casting){
      if(this.pending.has(w.casting))this.cancel(w.casting)
      delete w.casting
    }
    if(s.kind==='overlord')this.release()
    if(s.kind==='mirror'){
      for(const q of this.pending.keys())if(q.kind==='echo'&&!q.ally)this.cancel(q)
    }
    this.sign('shatter',s.kind,w.body,w.body,0,31,61,true)
  }
  damage(m:Mob,amount:number,from:Vec,interrupt:boolean){
    const s=this.view.shrines.find(v=>v.id===m.id)
    if(!s)return amount
    const w=this.watchers.get(s.kind)!
    if(interrupt && w.casting?.kind==='rebuild')this.stun(s,w,102)
    if(interrupt && s.kind==='sorcerer' && (this.threads.size || this.masks.size)){
      this.release()
      this.stun(s,w,98)
    }
    if((s.stagger??0)>this.now)return amount*1.75
    if(w.casting?.kind==='echo' && w.casting.at+w.casting.wind>this.now)return amount*.36
    if(s.kind==='architect'&&this.stones.size)return amount*.52
    if(s.kind==='overlord'&&w.casting?.kind==='eclipse'){
      const inLight=Math.abs(Math.sqrt(dist2(w.casting,from))-154)<=41
      return amount*(inLight?1.65:.2)
    }
    return amount
  }
  private victims(center:Vec,r:number,ally=false){
    const b=this.b,j=b.journey!,targets:WarTarget[]=[]
    const visit=(v:WarTarget)=>{
      if(!v.hp || dist2(v,center)>r*r)return
      if('formation' in v && v.captive)return
      targets.push(v)
    }
    for(const h of b.game.fighters)if((!ally||h.side)&&!h.back&&(h!==this.hero||j.harvest.flight===undefined))visit(h)
    b.game.army.nearby(center,r,visit,ally?1:undefined)
    const horde=b.frontier?.horde
    for(const m of b.creatures){
      if(!ally&&m.divinity)continue
      if(m.id===j.dragon.mother||m.id===horde?.mountain&&horde.drum===undefined)continue
      if(ally&&(m.militia?.friendly||m.undead?.ally))continue
      visit(m)
    }
    if(!ally){
      for(const m of j.stand.friends)visit(m)
      for(const m of j.unliving.view.allies)visit(m)
    }
    return targets
  }
  private hit(v:WarTarget,from:Vec,power:number,ally=false){
    const b=this.b
    if(!v.hp)return
    if('back' in v)return b.game.hitHero(v,from,power,11,'special')
    if('formation' in v)b.fight.hurt(v,power,from,ally)
    else if(!ally)b.wild.clash(v,power,from)
    else if(b.wild.damage(v,power,0,false,true,undefined,false,false,from))this.hero.kills++
  }
  private walk(m:Mob,to:Vec,speed:number){
    const d=Math.sqrt(dist2(m,to))
    if(d<=2)return
    m.dir=facing(m,to)
    Object.assign(m,ground(this.b,point(m,m.dir,Math.min(d,speed/30))))
  }

  // Freeze the loadout when the blow commits. An equipment swap can bait
  // the next echo, but it can't change a volley already on the ground.
  private kit(move:Strike){
    const t=this.b.teams[0],worn=this.b.journey!.hoard.worn
    return imprint(move,this.hero,t.bashStyle,t.crown?.blades,worn)
  }
  private get relics(){
    return new RelicPowers<WarTarget>({
      now:this.now,view:this.view,armored:armor,land:p=>ground(this.b,p),
      captain:this.b.game.partner?this.b.game.seatId:undefined,
      act:(seat,hit)=>this.b.game.asCaptain(seat,hit),
      targets:(p,r)=>this.victims(p,r,true),hit:(v,p,power)=>this.hit(v,p,power,true),
    })
  }
  private mimic(at:Vec,dir:number,kit:Imprint){
    const {move,weapon}=kit
    const spec=attackShape({back:0,weapon},move,kit.style)
    const end=point(at,dir,spec.reach)
    const duel=!!this.b.journey?.opening
    const wind=duel?(move==='heavy'?78:54):move==='heavy'?57:34
    const q=this.sign('echo','mirror',at,end,wind,20,spec.reach)
    if(duel)this.watchers.get('mirror')!.casting=q
    Object.assign(q,kit,{dir})
    this.pending.set(q,{kind:'echo',duel})
  }
  private echo(q:Omen,duel:boolean){
    const {ally,blades}=q,fan=reflectedFan(q)
    const scale=ally ? .93 : .69
    const w=this.watchers.get('mirror')
    for(const victim of this.victims(q,blades?BLADE_REACH:q.radius+13,ally)){
      if(ally?this.b.blocked(q,victim,0):this.b.wild.sheltered(q,victim))continue
      const base=echoPower(q,victim,fan)
      if(!base)continue
      // Make a careless string of attacks dangerous. Cap stacked blade
      // damage so even a fresh adventurer can survive a full-health hit.
      const power=Math.round(duel && victim===this.hero?Math.min(228,54+base):scale*base)
      if(this.hit(victim,q,power,ally)==='parry' && victim===this.hero && !ally && w){
        this.stun(this.shrine('mirror'),w,100)
        this.b.wild.damage(w.body,116,0,false,true)
        break
      }
    }
  }
  strike(move:Strike){
    const h=this.hero,w=this.watchers.get('mirror'),s=this.shrine('mirror')
    if(!this.onFoot)return
    if(w?.body.hp && dist2(w.body,h)<BLADE_REACH**2 && (s.stagger??0)<=this.now){
      const kit=this.kit(move)
      w.last=this.now
      w.memory??=[]
      w.memory.unshift(kit)
      if(w.memory.length>3)w.memory.pop()
      w.replay=0
      // Commit to one visible, blockable swing, even when a flurry
      // teaches the knight several moves during the same windup.
      if(!w.casting){
        const m=w.body
        m.dir=facing(m,h)
        Object.assign(s,kit)
        this.mimic(m,m.dir,kit)
      }
    }
    if(this.worn('mirror'))this.pending.set(this.relics.echo(h,this.kit(move)),{kind:'echo',duel:false})
    if(move==='rush' && this.worn('storm'))this.relics.storm(h)
  }
  private mirror(w:Watch,prey:WarTarget){
    const m=w.body,s=this.shrine('mirror')
    const gap=s.blades||s.weapon==='bow'?158:52
    if(dist2(m,prey)>gap**2)this.walk(m,prey,137)
    // Avoid stepping through the player before a heavy echo can be parried.
    if(this.now<w.next || this.now-(w.last??-100)<(w.memory?.[0].move==='heavy'?76:46))return
    // Step through the player and unwind the three most recent blows.
    const index=w.replay??0
    const kit=w.memory?.[index]??this.kit('heavy')
    if(w.memory)w.replay=(index+1)%w.memory.length
    Object.assign(s,kit)
    if(w.stage++%2===0){
      const dest=ground(this.b,point(prey,facing(m,prey),kit.blades||kit.weapon==='bow'?151:54))
      this.sign('veil','mirror',m,dest,0,28,0)
      Object.assign(m,dest)
    }
    m.dir=facing(m,prey)
    this.mimic(m,m.dir,kit)
    w.next=this.now+103
  }

  private masonry(m:Mob):Masonry|undefined{
    // A ruined fort still has a repairable plot. Take its loose rubble
    // from the same salvage pile the foundry's drones are looking for.
    const b=this.b,wrecks=b.journey!.harvest
    const nearby=b.buildings.filter(p=>!p.vacant&&p.progress===1&&
      (fortification(p.kind)||p.kind==='tower')&&dist2(m,p)<405**2).sort(range(m))
    for(const p of nearby){
      if(p.hp)return {from:p,source:'wall'}
      const scrap=wrecks.wrecks.find(r=>!r.owner&&dist2(p,r)<4)
      if(scrap)return {from:p,source:'ruin',scrap}
    }
    const post=[...this.stones.keys()].find(p=>p.hp&&dist2(m,p)<405**2)
    if(post)return {from:post,source:'pillar'}
  }
  private intact(supply:Masonry){
    if(supply.source==='pillar')return !!supply.from.hp
    const p=supply.from
    if(p.vacant||!this.b.buildings.includes(p))return false
    return supply.source==='wall'?!!p.hp:
      !p.hp&&!supply.scrap.owner&&this.b.journey!.harvest.wrecks.includes(supply.scrap)
  }
  private take(m:Mob,supply:Masonry){
    const p=supply.from
    if(supply.source==='ruin'){
      const wrecks=this.b.journey!.harvest.wrecks
      wrecks.splice(wrecks.indexOf(supply.scrap),1)
      return 135
    }
    const before=p.hp
    if(supply.source==='pillar'){p.hp=0;return before*2}
    this.b.land.hit(supply.from,Math.min(215,m.max-m.hp),-1,m)
    return before-p.hp
  }
  private architecture(w:Watch,prey:WarTarget){
    const m=w.body
    if(dist2(m,prey)>110**2)this.walk(m,prey,76)
    if(this.now<w.next)return
    const supply=m.hp<m.max*.96&&w.stage%2?this.masonry(m):undefined
    if(supply){
      const q=this.sign('rebuild','architect',supply.from,m,98,25,40)
      q.source=supply.source
      w.casting=q
      this.pending.set(q,{kind:'rebuild',watch:w,supply})
    }else{
      const radius=w.stage%2?111:82
      const q=this.sign('rise','architect',m,prey,52,32,radius)
      w.casting=q
      this.pending.set(q,{kind:'rise',body:m})
    }
    w.stage++
    w.next=this.now+(w.casting.wind+33)
  }
  private rebuild(q:Omen,w:Watch,supply:Masonry){
    // Recheck on the impact tick. Losing the specific source breaks
    // the bond even if a fresh structure occupies the same plot.
    if(!this.intact(supply)){this.stun(this.shrine('architect'),w,79);return}
    const m=w.body
    m.hp=Math.min(m.max,m.hp+this.take(m,supply))
    this.sign('shatter','architect',q,q,0,31,46)
    this.sign('wake','architect',m,m,0,24,80)
  }
  private rise(q:Omen,m:Mob){
    for(const victim of this.victims(q.to,q.radius))this.hit(victim,m,57)
    // Segments leave an exit opposite the sweep. They are ordinary
    // destructible targets and can be smashed to starve the builder.
    if(this.stones.size>=10)return
    for(let i=-3;i<=3;i++){
      const angle=facing(m,q.to)+Math.PI+i*.63
      const p=ground(this.b,point(q.to,angle,q.radius))
      if([...this.stones.keys()].some(v=>dist2(v,p)<34**2))continue
      const wall=this.b.wild.roamer('guard',p,83)
      wall.divinity='pillar'
      this.stones.set(wall,{pos:p,until:this.now+420})
    }
  }
  private barriers(){
    for(const [p,s] of this.stones){
      if(!p.hp)continue
      if(this.now>=s.until){p.hp=0;continue}
      Object.assign(p,s.pos)
      for(const v of this.victims(p,23)){
        if('back' in v && v.act==='dash')continue
        if('id' in v && (v.undead?.role==='anchor'||v.hardware||v.citadel))continue
        Object.assign(v,ground(this.b,point(p,facing(p,v),24)))
      }
    }
  }
  // Lightning conducts through armor. Every hop moves the origin of
  // the next search, and the Sovereign emerges at the end of the chain.
  private arcs(at:Vec,radius:number){
    return chainLightning<WarTarget>(at,radius,false,{armored:armor,targets:(p,r)=>this.victims(p,r)},(p,next,power)=>{
      this.sign('bolt','storm',p,next,0,27,0)
      this.hit(next,at,power)
    })
  }
  private tempest(w:Watch,prey:WarTarget){
    const m=w.body
    if(dist2(m,prey)>231**2)this.walk(m,prey,106)
    if(this.now<w.next)return
    const q=this.sign('thunder','storm',m,prey,78,30,99)
    w.casting=q
    this.pending.set(q,{kind:'thunder',watch:w})
    w.next=this.now+142
  }
  private thunder(q:Omen,w:Watch){
    const m=w.body,s=this.shrine('storm')
    const hand=this.onFoot && dist2(m,this.hero)<500**2
      ? this.view.rods.find(p=>dist2(p,this.hero)<55**2) : undefined
    // A planted pike behind a shield is a real lightning rod. Breaking
    // the line before impact removes the brace and the protection.
    const stand=this.b.journey!.stand.cues
    const rod=hand??this.b.units(0).find(u=>u.hp&&u.kind==='pike'&&!u.captive&&u.stun<=0&&dist2(u,q.to)<q.radius**2 &&
      stand.some(c=>c.kind==='brace'&&c.source===skyId(u)&&this.now<c.at+c.live))
    if(rod){
      this.sign('bolt','storm',m,rod,0,25,0)
      this.sign('bolt','storm',rod,m,0,34,0,true)
      this.stun(s,w,98)
      this.b.wild.damage(m,144,0,false,true)
      if(!hand)return
      // The next strike needs a different conductor.
      this.view.rods=this.view.rods.filter(p=>p!==rod)
      this.view.rods.push(ground(this.b,point(s,facing(s,rod)+Math.PI*.45,195)))
    }else{
      const end=this.arcs(q.to,q.radius)
      const dest=ground(this.b,point(end,1.6*w.stage++,55))
      this.sign('bolt','storm',m,dest,0,25,0)
      Object.assign(m,dest)
    }
  }

  private untie(u:Infantry){
    const thread=this.threads.get(u)
    if(thread?.serial===u.serial){
      if(u.stun<=.21)u.stun=0
      this.sign('release','sorcerer',u,u,0,34,33,true)
    }
    this.threads.delete(u)
    this.view.puppets=this.view.puppets.filter(p=>p.slot!==u.slot)
  }
  private release(){
    for(const u of this.threads.keys())this.untie(u)
    for(const m of this.masks)m.hp=0
  }
  private bind(w:Watch){
    const b=this.b,m=w.body
    const list=b.units(0).filter(u=>u.hp&&!u.captive&&!u.recovering&&!u.duty&&
      !TYPES[u.kind].major&&!TYPES[u.kind].air&&!b.companion(u)&&!this.threads.has(u)&&
      !b.journey!.sky.held(u)&&!b.journey!.war.held(u)&&!b.fight.locked(u)&&dist2(m,u)<346**2)
      .sort(range(m))
    // Possession borrows an existing slot. It never transfers ownership
    // or changes a formation, and the tether breaks on death or rescue.
    for(const u of list.slice(0,Math.min(3,Math.ceil(list.length/2)))){
      const until=this.now+226
      this.threads.set(u,{serial:u.serial,until,next:this.now+43,caster:w})
      this.view.puppets.push({slot:u.slot,until})
      this.sign('bind','sorcerer',m,u,0,40,31)
      this.b.fight.stop(u,true)
    }
  }
  private puppets(){
    const h=this.hero
    for(const [u,a] of this.threads){
      const body=a.caster.body
      if(!body?.hp||!u.hp||u.serial!==a.serial||u.captive||this.now>=a.until||dist2(body,u)>502**2){
        this.untie(u)
        continue
      }
      u.stun=.21
      u.vx=u.vy=0
      const mark=this.b.units(0).filter(p=>p.hp&&!p.captive&&!this.threads.has(p)&&dist2(p,u)<155**2)
        .sort(range(u)).at(0)??h
      if(!mark.hp)continue
      u.dir=facing(u,mark)
      u.moving=dist2(u,mark)>46**2
      if(u.moving)Object.assign(u,ground(this.b,point(u,u.dir,3.4)))
      else if(this.now>=a.next){
        this.sign('bolt','sorcerer',u,mark,0,19,0)
        u.swing=.22
        this.hit(mark,u,mark===h?27:9)
        a.next=this.now+47
      }
    }
  }

  private magus(w:Watch,prey:WarTarget){
    if(this.now<w.next)return
    const m=w.body
    if(w.stage%3===0){
      this.release()
      const angle=facing(prey,m)+1.71
      for(let i=0;i<4;i++){
        const p=ground(this.b,point(prey,angle+i*Math.PI*.5,152))
        if(!i){
          this.sign('veil','sorcerer',m,p,0,30,33)
          Object.assign(m,p)
          m.dir=facing(m,prey)
        }else{
          const clone=this.b.wild.roamer('guard',p,46)
          clone.divinity='illusion'
          clone.dir=facing(clone,prey)
          this.masks.add(clone)
          this.sign('veil','sorcerer',m,clone,0,36,34)
        }
      }
      this.bind(w)
      w.next=this.now+81
    }else{
      let i=0
      for(const shade of [m,...this.masks]){
        if(!shade.hp)continue
        const dest=i?point(prey,facing(prey,shade),78):prey
        const q=this.sign('crack','sorcerer',shade,dest,49+i++*6,27,60)
        this.pending.set(q,{kind:'crack',shade,power:shade===m?43:26})
      }
      w.next=this.now+89
    }
    w.stage++
  }

  dash(){
    if(!this.onFoot||!this.worn('sorcerer'))return
    const h=this.hero
    const q=this.relics.decoy(h)
    this.doubles.set(q,this.now+13)
  }
  private shadows(){
    for(const [q,next] of this.doubles){
      if(this.now>=q.at+q.live){this.doubles.delete(q);continue}
      if(this.now>=next)this.b.game.asCaptain(q.captain??0,()=>this.doubles.set(q,this.relics.shadow(q)))
    }
  }

  private scar(q:Omen){
    const radius=q.radius*.72
    this.view.scars.push({...xy(q.to),radius,until:this.now+306})
    for(const v of this.victims(q.to,q.radius))this.hit(v,q,q.kind==='meteor'?74:56)
    for(const post of this.b.buildings)if(post.hp && dist2(post,q.to)<105**2)this.b.land.hit(post,203,-1,q)
    this.b.journey!.unliving.burn(q.to,radius)
  }
  private eclipse(w:Watch,s:Shrine,prey:WarTarget){
    const m=w.body
    if(dist2(m,prey)>160**2)this.walk(m,prey,86)
    if(this.now<w.next)return
    s.phase=w.stage++%3
    if(s.phase===0){
      // The final guardian steals the Magus's strings. A solo arrival
      // leaves it empty-handed, a full company can turn on its commander.
      this.bind(w)
      const q=this.sign('eclipse','overlord',m,m,139,38,297)
      w.casting=q
      this.pending.set(q,{kind:'eclipse',watch:w})
    }else if(s.phase===1){
      const q=this.sign('crack','overlord',m,prey,58,29,97)
      w.casting=q
      this.pending.set(q,{kind:'rift',body:m})
    }else{
      // Mark the whole battlefield at once. The second half of the
      // fight adds another spiral, but always leaves a gap to run through.
      const count=m.hp<m.max*.5?9:5
      for(let i=0;i<count;i++){
        const pos=i?point(prey,Math.PI*i/2+i*.18,i<5?131:219):prey
        const q=this.sign('meteor','overlord',m,pos,49+i*10,27,73)
        w.casting=q
        this.pending.set(q,{kind:'meteor'})
      }
    }
    w.next=this.now+(w.casting?.wind??0)+57
  }

  horn(){
    const h=this.hero
    if(!h.hp||h.back)return
    for(const u of this.threads.keys())if(dist2(u,h)<472**2)this.untie(u)
    if(this.worn('architect')){
      // Mason's Heart raises a pair of watchtowers and regrows broken
      // stone on friendly fortifications in the same patch of ground.
      this.relics.towers(h)
      for(const w of this.b.buildings){
        if(!w.hp||w.owner!==0||dist2(w,h)>306**2||
           (this.b.realms&&this.b.realms.buildingOwner(w)!==this.b.game.seatId))continue
        w.hp=Math.min(w.max,w.hp+210)
        this.sign('bolt','architect',h,w,0,38,0,true)
      }
    }
    if(this.worn('overlord')){
      // Echo the battlefield itself. Each arm of the seal lands where an
      // enemy stood when you sounded the horn, even if they scatter.
      for(const q of this.relics.meteors(h))this.pending.set(q,{kind:'meteor'})
    }
  }

  private impact(q:Omen,cast:Cast){
    switch(cast.kind){
      case 'echo':return this.echo(q,cast.duel)
      case 'rise':return this.rise(q,cast.body)
      case 'rebuild':return this.rebuild(q,cast.watch,cast.supply)
      case 'thunder':return this.thunder(q,cast.watch)
      case 'crack':
        if(!cast.shade.hp)return
        for(const v of this.victims(q.to,q.radius))if(!('formation'in v&&this.threads.has(v)))
          this.hit(v,q,cast.power)
        return
      case 'eclipse':{
        const m=cast.watch.body
        for(const v of this.victims(q,q.radius)){
          if(Math.abs(Math.sqrt(dist2(v,q))-154)>41)this.hit(v,q,126)
          else if(v===this.hero && this.onFoot){
            this.sign('bolt','overlord',v,m,0,53,0,true)
            this.stun(this.shrine('overlord'),cast.watch,96)
            this.b.wild.damage(m,174,0,false,true)
          }
        }
        this.b.journey!.unliving.burn(q,110)
        return
      }
      case 'rift':
        this.scar(q)
        Object.assign(cast.body,ground(this.b,xy(q.to)))
        this.arcs(cast.body,160)
        return
      case 'meteor':
        if(!q.ally)return this.scar(q)
        this.relics.impact(q)
        for(const post of this.b.buildings)if(post.hp && post.owner===1 && dist2(post,q.to)<130**2)
          this.b.land.hit(post,410,0,q)
    }
  }

  advance(){
    const v=this.view,h=this.hero
    if(v.signs.length)v.signs=v.signs.filter(q=>this.now<=q.at+q.wind+q.live)
    for(const [q,cast] of this.pending)if(this.now>=q.at+q.wind){
      this.pending.delete(q)
      const hit=()=>this.impact(q,cast)
      if(q.ally)this.b.game.asCaptain(q.captain??0,hit)
      else if(this.watchers.get(q.god)?.body.hp)hit()
    }
    if(this.threads.size)this.puppets()
    if(this.doubles.size)this.shadows()
    if(v.scars.length){
      v.scars=v.scars.filter(q=>q.until>this.now)
      if(this.now%36===0){
        const burned=new Set<WarTarget>()
        for(const q of v.scars)for(const p of this.victims(q,q.radius)){
          if(burned.has(p))continue
          this.hit(p,q,13)
          burned.add(p)
        }
      }
    }
    if(this.stones.size)this.barriers()
    if(v.towers.length)this.relics.defend()
    for(const s of v.shrines){
      if(s.earned!==undefined)continue
      const explorer=this.b.game.nearestHero(0,s)
      if(explorer.hp&&!explorer.back&&dist2(explorer,s)<450**2)s.seen=v.discovered=true
      if(s.loot){
        const game=this.b.game
        const finder=s.captain===undefined?game.nearestHero(0,s.loot):game.captain(s.captain)
        if(dist2(finder,s.loot)<60**2)game.asCaptain(game.ownerOf(finder),()=>{if(this.onFoot)this.claim(s)})
      }
      const w=this.watchers.get(s.kind)
      if(!w?.body.hp)continue
      const m=w.body
      if((s.stagger??0)>this.now || !this.b.wild.free(m))continue
      if(w.casting){
        const q=w.casting
        if(q.at+q.wind>this.now){
          if(q.kind==='eclipse'&&this.now%4===0){
            for(const unit of this.victims(q,q.radius)){
              if('id' in unit&&(unit.hardware||unit.citadel||unit.undead?.role==='anchor'))continue
              if('back' in unit && (unit.act==='dash'||unit.invuln>0))continue
              if('formation' in unit && this.b.journey!.legion.anchored(unit))continue
              if(dist2(q,unit)>20**2)Object.assign(unit,ground(this.b,point(unit,facing(unit,q),4)))
            }
          }
          if(q.kind==='rebuild'){
            const cast=this.pending.get(q)
            if(cast?.kind!=='rebuild'||!this.intact(cast.supply))this.stun(s,w,79)
          }
          continue
        }
        delete w.casting
      }
      const prey=h.hp&&!h.back&&this.b.journey!.harvest.flight===undefined&&dist2(h,s)<473**2?h:
        this.victims(s,375).sort((a,b)=>dist2(m,a)-dist2(m,b))[0]
      if(!prey){this.walk(m,s,124);continue}
      switch(s.kind){
        case 'mirror':this.mirror(w,prey);break
        case 'architect':this.architecture(w,prey);break
        case 'storm':this.tempest(w,prey);break
        case 'sorcerer':this.magus(w,prey);break
        case 'overlord':this.eclipse(w,s,prey);break
      }
    }
    this.track()
  }

  trial(id:GodTrial){
    const kind:God=({glass:'mirror',glassblades:'mirror',stone:'architect',lightning:'storm',veil:'sorcerer',
      eclipse:'overlord',ascension:'overlord'} as const)[id]
    const s=this.shrine(kind),v=this.view,b=this.b,h=this.hero,j=b.journey!
    Object.assign(h,ground(b,{x:s.x-(id==='glassblades'?210:kind==='mirror'?108:kind==='overlord'?149:204),y:s.y+32}))
    h.dir=facing(h,s)
    h.invuln=0
    b.teams[0].horn=100
    v.discovered=true
    if(kind==='overlord'){
      for(const p of v.shrines)if(p!==s||id==='ascension'){
        p.seen=true
        p.earned=0
      }
    }
    if(id==='ascension'){
      for(let i=0;i<28;i++){
        const p=point(h,(i%7-3)*.33,213+Math.floor(i/7)*49)
        j.unliving.spawn(i%5?'ghoul':'revenant',ground(b,p),0)
      }
      this.sign('ascend','overlord',h,h,0,84,152,true)
    }else if(id==='glassblades'){
      // Veyr has just fallen on the approach. Use the ordinary drop and
      // pickup path so the rival, the orbit and the blade count stay real.
      const king=b.creatures.find(m=>m.id===j.regalia.mob)!
      Object.assign(king,xy(h),{hp:0})
      j.treasures.plunder(h)
      delete j.hoard.latest
      s.seen=true
    }else if(id==='glass'){
      // Let the first statue teach the interaction used in the wild.
      s.seen=true
    }else this.wake(s)
    if(id==='stone'){
      // A damaged, attackable remnant. Breaking it during the link
      // interrupts healing and leaves a haul for the salvage drones.
      const wall=b.land.add(1,-1,'wall',{x:s.x+71,y:s.y-124},true)
      b.land.hit(wall,wall.max-172,-1)
    }
    if(kind!=='mirror')for(const d of [-1,1]){
      j.join({x:h.x+47,y:h.y+d*45},'shield')
      j.join({x:h.x-27,y:h.y+d*65},'archer')
      if(id==='eclipse'||id==='veil'||id==='ascension'){
        j.join({x:h.x+16,y:h.y+d*14},'knight')
        j.join({x:h.x+7,y:h.y+d*82},'pike')
      }
    }
    if(id==='lightning'||kind==='overlord')j.join({x:h.x-56,y:h.y},'healer')
    this.track()
    b.survey[0].refresh(b,0)
  }
}
