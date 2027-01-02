import type { Basin } from './basin'
import type { Infantry } from './army'
import { skyId } from './dragonFlight'
import { TYPES, type Kind, type Mob } from './content'
import type { Culture, FrontierTown, FrontierWagon } from './frontier'
import type { Manifest } from './diaspora'
import { BANK, CROSSINGS, crossingWidth, inWoods, stream } from './atlas'
import { aroundAllies, contain, waypoint } from './map'
import { ground } from './raids'
import { contact } from './rampart'
import { enemyKingdom, rivalBuilding } from './kingdomCombat'
import { wildPlaces } from './wilderness'
import { Button, CAMPS, FIELD, MID, clamp, dist2, facing, type Fighter, type Input, type Side, type Vec } from './model'
import { healHero, maxHealth } from './vitals'

type Shelter = {
  from:number; town:number; people:number; at:number; helped:number
  aid?:number; target?:Vec
}

type People=Culture|'stone'|'machine'|'dragon'|'spirit'
export type CitadelOrder='board'|'leave'|'patrol'|'recall'
// Record the crew and its power at the time of an order. A later stop
// at another town can change both before the player opens the journal.
export type CitadelEvent = {kind:'citadel'} & (
  | {state:'freed'|'boarded'; aboard:boolean; culture:People; crew:number}
  | {state:'left'|'patrol'|'recalled'}
  | {state:'crew'; town:number; culture:People; crew:number; role:Kind}
  | {state:'saved'; town:number; people:number}
  | {state:'fallen'; ally:boolean; rescued:number}
)
type Passenger={kind:Kind; hp:number; fired?:number}
type Evacuation={
  from:number; to:number; load:number; boarding:number; culture:Culture
  manifest:Manifest; waiting?:number; last?:number
}
type Blow={kind:'stomp'|'throw'|'cast'|'club'|'fall'|'bolt'|'mend'|'sail'|'break'|'rise'|'flame'|'ferry'
  from:Vec; to:Vec; at:number; wind:number; live:number; radius:number; ally:boolean; seat?:number
  victim?:number; breakKind?:'chain'|'arm'|'collapse'; passengers?:Culture; landing?:boolean}
export type WalkingView=Vec & {
  hp:number; max:number; dir:number; moving:boolean; ally:boolean; aboard:boolean; discovered:boolean
  partnerOwned?:boolean; partnerAboard?:boolean
  trail?:Vec; legs:[number,number]; arms:[number,number]; fall?:number; knee?:number; struck?:number
  culture:People; crew:Passenger[]; escorted:number; families?:Evacuation; refuges:Shelter[]; pilot?:number; rescued?:number
  captain?:string; squad?:number; roaming:boolean; saved?:number; cues:Blow[]
  arrival?:number; wounds:number
  breaches:{y:number;at:number;until?:number}[]
  tracks:(Vec & {dir:number})[]
}
type Victim=Infantry|Fighter|Mob
type Windup={cue:Blow; victim?:Victim; power:number; active?:boolean; side?:number}
const point=({x,y}:Vec)=>({x,y})
const ray=(p:Vec,a:number,r:number)=>({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r})
const gate=(p:Vec,i:number)=>({x:p.x+(i?43:-43),y:p.y+14})
const hp=2480
export const chainHP=165
export const armHP=470
export const repairTicks=480
const cityCrew:Kind[]=['archer','healer','rifle','builder','archer']

// The giant is one physical capital. Its ankles are separate battlefield
// targets while shackled. A liberated crew retires the enemy targets and
// keeps every wound, including destroyed arms and dead members of the crew.
export class WalkingRealm {
  readonly view:WalkingView={x:0,y:0,hp,max:hp,dir:0,moving:false,ally:false,aboard:false,
    discovered:false,legs:[chainHP,chainHP],arms:[armHP,armHP],culture:'stone',
    tracks:[],breaches:[],refuges:[],crew:cityCrew.map(kind=>({kind,hp:TYPES[kind].hp})),
    escorted:0,roaming:false,cues:[],wounds:0}
  private body!:Mob
  private chains:Mob[]=[]
  private chainDamage:[number,number]=[0,0]
  private liberator?:Side
  private owner?:Side
  get partnerOwned(){return this.owner!==undefined && this.owner!==this.b.game.seatId}
  private next=0
  private swing=0
  private barrage=0
  private home:Vec={x:0,y:0}
  private strikes:Windup[]=[]
  private awaiting?:FrontierWagon
  private quietUntil=0
  private repair=0
  private blockUntil=0
  private hurtAt=0
  private lastOrder=-1
  private activeSquad=-1
  private crushed=false
  private underfoot=-1
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get h(){return this.b.game.heroes[0]}
  private get towns(){return this.b.frontier!.towns}

  // Keep a free approach to each ankle on the adventurer's starting bank.
  private site(){
    const b=this.b, j=b.journey!, roll=stream((b.worldSeed^0x29ad8)>>>0)
    const start=b.sites[0],left=start.x<MID.x
    const places=[...wildPlaces(),...b.sites]
    const far=[...CAMPS,j.dragon.nest,j.regalia,j.unliving.view.bells[0],b.game.heroes[0],...b.creatures.filter(m=>m.hp && (m.kind==='colossus'||m.undead))]
    let best=-Infinity,choice:Vec={x:0,y:0}
    for(let i=0;i<340;i++){
      const angle=roll()*Math.PI*2,d=1100+roll()*1600
      const p={x:Math.round(start.x+Math.cos(angle)*d),y:Math.round(start.y+Math.sin(angle)*d)}
      if(p.x<390||p.y<405||p.x>FIELD.width-390||p.y>FIELD.height-405||Math.abs(p.x-MID.x)<410||
        (p.x<MID.x)!==left)continue
      const score=Math.min(1.2,...places.map(q=>dist2(q,p)/510**2),...far.map(q=>dist2(q,p)/925**2))
        -(inWoods(p) ? .14 : 0)
      if(score>best){best=score;choice=p}
      if(score>=1.12)break
    }
    if(best===-Infinity)choice={x:left?800:FIELD.width-800,y:FIELD.height/2}
    return choice
  }
  dawn(){
    const site=this.site()
    const v=this.view
    this.home=point(site)
    Object.assign(v,this.home)
    // A weathered trail is the only advance warning on a fresh map.
    const town=this.b.sites[0],dir=facing(town,v)
    const n=Math.min(16,Math.floor((Math.sqrt(dist2(town,v))-310)/132))
    for(let i=n;i>0;i--){
      const p=ray(ray(v,dir,-132*i),dir+Math.PI/2,i%2?37:-37)
      if(Math.abs(p.x-MID.x)>BANK)v.tracks.push({...p,dir})
    }
    this.body=this.b.wild.roamer('colossus',site,hp)
    this.body.citadel='body'
    for(let i=0;i<2;i++){
      const chain=this.b.wild.roamer('guard',gate(v,i),chainHP)
      chain.citadel=i?'right':'left'
      this.chains.push(chain)
    }
  }

  private cue(kind:Blow['kind'],from:Vec,to:Vec,wind:number,live:number,radius:number,seat?:number){
    const c:Blow={kind,from:point(from),to:point(to),at:this.now,wind,live,radius,ally:this.view.ally,seat}
    this.view.cues.push(c)
    return c
  }

  private alive(m:Mob){
    const j=this.b.journey!
    return !!m.hp && !m.citadel && (!this.view.ally ||
      (m.id!==j.dragon.mother && !m.militia?.friendly && !m.undead?.ally &&
      !(m.id===this.b.frontier?.horde?.mountain && this.b.frontier.horde.drum===undefined)))
  }

  damage(m:Mob,amount:number,from:Vec,interrupt:boolean,attacker?:Side){
    if(amount<=0)return 0
    const v=this.view
    v.struck=this.now
    if(m!==this.body){
      const hit=amount*(interrupt?2.5:1)
      // Count actual damage to the two chains, capped at their remaining HP.
      // A passing archer can't steal the rescue with one stray arrow. For
      // equal contributions, attack order breaks the tie before mob cleanup.
      const damage=Math.min(m.hp,Math.round(hit))
      if(attacker!==undefined && damage>0){
        this.chainDamage[attacker]+=damage
        if(this.liberator===undefined || this.chainDamage[attacker]>=this.chainDamage[this.liberator])
          this.liberator=attacker
      }
      return hit
    }
    const i=from.x>m.x?1:0
    if(v.arms[i]>0){
      v.arms[i]=Math.max(0,v.arms[i]-Math.round(amount))
      if(!v.arms[i]){
        this.cue('break',v,gate(v,i),0,45,71).breakKind='arm'
        this.cancel(i)
      }
    }
    if(interrupt && !v.legs[i])this.cancel(i)
    return amount*(v.knee ? .95 : .54)
  }
  private cancel(side?:number){
    for(const blow of this.strikes){
      if(blow.active || side!==undefined && blow.side!==side)continue
      blow.cue.live=blow.cue.wind=0
    }
    this.strikes=this.strikes.filter(q=>q.cue.live)
  }

  death(m:Mob){
    const v=this.view
    if(v.ally || v.fall!==undefined)return
    if(m===this.body){this.collapse();return}
    const side=this.chains.indexOf(m)
    if(side<0 || !v.legs[side])return
    v.legs[side]=0
    this.cancel()
    this.cue('break',m,m,0,52,54).breakKind='chain'
    if(!this.body.hp){this.collapse();return}
    v.knee=this.now||1
    this.next=this.now+329
    // If other factions broke both chains, let either captain claim the helm.
    if(!v.legs[0]&&!v.legs[1] && (!this.b.game.partner || this.liberator!==undefined))this.free()
  }

  private free(boarding=false){
    const v=this.view
    if(v.ally || !this.body.hp)return
    const game=this.b.game
    this.owner=boarding ? game.seatId : this.liberator??game.seatId
    v.ally=true
    v.discovered=true
    v.hp=this.body.hp
    v.legs=[0,0]
    v.rescued=this.now
    delete v.knee
    this.body.hp=0
    for(const m of this.chains)m.hp=0
    this.cancel()
    this.next=this.now
    this.cue('rise',v,v,0,90,146)
    game.asCaptain(this.owner,()=>{this.b.teams[0].horn=100})
    this.quietUntil=this.now
    if(!boarding)this.announceHelm('freed')
  }

  private announceHelm(state:'freed'|'boarded'){
    const {aboard,culture,crew}=this.view
    this.b.journey!.report({kind:'citadel',state,aboard,culture,crew:crew.filter(q=>q.hp>0).length})
  }

  private collapse(){
    const v=this.view
    if(v.fall!==undefined)return
    if(v.discovered)this.b.journey!.report({kind:'citadel',state:'fallen',ally:v.ally,rescued:v.escorted})
    if(v.aboard)this.land()
    v.hp=0;v.fall=this.now;v.moving=false
    delete v.trail
    for(const m of this.chains)m.hp=0
    this.cancel()
    const target=ray(v,Math.cos(v.dir)>0?0:Math.PI,106)
    this.cue('fall',v,target,83,68,150)
    // People survive the loss of their city. Leave a real cart on the road.
    const q=v.families
    if(q && q.load){
      const dest=this.towns[q.to]
      const cart:FrontierWagon={...point(v),kind:'refugees',from:q.from,to:q.to,load:q.load,dir:facing(v,dest),manifest:q.manifest}
      this.b.frontier!.wagons.push(cart)
      this.b.journey!.civilization.disembark(dest,cart)
      delete v.families
    }
    if(v.ally)for(const [i,p] of v.crew.entries())if(p.hp && this.b.journey!.join(ray(v,Math.PI+i*.3,88),p.kind)){
      const soldier=this.b.realms?.lastRecruit ?? this.b.units(0)[this.b.teams[0].muster!.entered-1]
      soldier.hp=p.hp
      p.hp=0
    }
  }

  private land(){
    const h=this.h,v=this.view
    v.aboard=false
    delete v.pilot
    const exit=ground(this.b,ray(v,h.dir+Math.PI,94))
    this.cue('sail',v,exit,0,24,28)
    Object.assign(h,exit)
    h.invuln=Math.max(h.invuln,.64)
  }
  act(alt:boolean,expect?:CitadelOrder){
    if(this.partnerOwned)return false
    const v=this.view,h=this.h
    const order=alt?v.roaming?'recall':'patrol':v.aboard?'leave':'board'
    if(expect && expect!==order)return false
    if(!v.hp || !h.hp || h.back || h.slot!==-1 || this.b.journey!.dragon.mounted)return false
    if(v.aboard){
      this.land()
      v.roaming=alt
      this.activeSquad=-1
      this.lastOrder=this.now
      this.b.journey!.report({kind:'citadel',state:alt?'patrol':'left'})
      return true
    }
    // A patrol can cross the river without its commander. A recall
    // brings the same passengers back with it, even from the far bank.
    if(alt && v.ally && v.roaming){
      v.roaming=false
      this.activeSquad=-1
      this.lastOrder=this.now
      this.b.journey!.report({kind:'citadel',state:'recalled'})
      return true
    }
    if(dist2(v,h)>152**2 || this.b.journey!.sky.held(h))return false
    const freed=!v.ally
    if(!v.ally){
      if(!v.knee || alt)return false
      this.free(true)
      if(!v.ally)return false
    }
    if(alt){
      v.roaming=true
      this.activeSquad=-1
      this.lastOrder=this.now
      this.b.journey!.report({kind:'citadel',state:'patrol'})
      return true
    }
    this.cue('sail',h,v,0,33,27)
    v.aboard=true
    v.roaming=false
    v.pilot=this.now
    this.next=this.now
    delete v.squad
    delete v.captain
    this.activeSquad=-1
    this.lastOrder=this.now
    h.invuln=.65
    h.act='idle'
    h.time=0
    Object.assign(h,point(v))
    this.announceHelm(freed?'freed':'boarded')
    return true
  }

  private move(to:Vec,step:number){
    const v=this.view,b=this.b,road=waypoint(v,to,b.freeze)
    const q=v.ally&&!v.aboard?aroundAllies(v,b.navigation.walk(v,road,0),b,0):road
    const d=Math.sqrt(dist2(v,q))
    if(d<2)return
    v.dir=facing(v,q)
    const pos=ray(v,v.dir,Math.min(step,d))
    if(v.ally){
      pos.x=clamp(pos.x,35,FIELD.width-35)
      pos.y=clamp(pos.y,35,FIELD.height-35)
      contain(pos,b,0)
    }else ground(b,pos)
    v.moving=dist2(v,pos)>.04
    Object.assign(v,pos)
  }

  control(h:Fighter,cmd:Input){
    const v=this.view
    if(!v.aboard || h!==this.h || this.partnerOwned)return false
    if(!v.hp || !h.hp || h.back || h.slot!==-1 || this.b.journey!.dragon.mounted){
      v.aboard=false
      return false
    }
    const move=Math.hypot(cmd.dx,cmd.dy)
    v.moving=false
    if(move)this.move({x:v.x+cmd.dx*6,y:v.y+cmd.dy*6},149/60)
    const aim=cmd.aim??(cmd.ground?facing(v,cmd.ground):v.dir)
    h.dir=aim
    h.invuln=.12
    h.moving=v.moving
    h.act='idle';h.time=0
    Object.assign(h,point(v))
    if(cmd.press & Button.bash && !h.bash){
      h.bash=2.8
      this.cast('stomp',v,22,162,148)
    }else if((cmd.held|cmd.press)&(Button.attack|Button.block) && this.now>=this.next){
      const grab=!!((cmd.held|cmd.press)&Button.block)
      const prey=grab?this.closest(156,true):undefined
      const r=cmd.ground?clamp(Math.sqrt(dist2(v,cmd.ground)),prey?189:92,425):330
      const p=ray(v,aim,r)
      p.x=clamp(p.x,25,FIELD.width-25)
      p.y=clamp(p.y,25,FIELD.height-25)
      if(!v.arms.some(Boolean))this.cast('stomp',v,26,136,86)
      else if(prey)this.cast('cast',p,23,103,139,prey)
      else if(grab){
        const swing=ray(v,aim,112)
        if(inWoods(v)||inWoods(swing))this.cast('club',swing,25,132,174)
        else this.cast('stomp',swing,18,97,104)
      }else this.cast('throw',p,35,92,160)
      this.next=this.now+(grab?48:61)
    }
    return true
  }

  // The horn rings once for each surviving deckhand. Broken limbs don't
  // disable the city on its shoulders. An empty keep has no answer.
  horn(){
    const v=this.view, b=this.b, j=b.journey!
    if(this.partnerOwned)return
    const hands=v.crew.filter(p=>p.hp>0)
    if(!v.aboard || !v.hp || !hands.length)return
    const n=hands.length,dir=this.h.dir
    this.cue('rise',v,v,0,86,260)
    for(const p of hands)p.fired=this.now
    if(v.culture==='spirit'){
      const graves=j.unliving.view.graves.filter(g=>dist2(g,v)<362**2).sort((a,c)=>dist2(a,v)-dist2(c,v))
      j.unliving.crown.assist(graves,n+2,-1)
    }else if(v.culture==='orchard'){
      b.game.army.nearby(v,318,u=>{
        if(b.game.kingdoms && !this.owns(u))return
        u.hp=Math.min(TYPES[u.kind].hp,u.hp+28*n)
        j.grove.cover(u)
        this.cue('mend',v,u,0,35,24)
      },0)
      healHero(this.h,31*n)
      for(const p of hands)p.hp=TYPES[p.kind].hp
    }else if(v.culture==='forge'){
      v.hp=Math.min(v.max,v.hp+94*n)
      for(const i of [0,1]){
        v.arms[i]=Math.min(armHP,v.arms[i]+61*n)
        this.cue('mend',v,gate(v,i),0,36,54)
      }
    }else if(v.culture==='orc'){
      for(let i=0;i<3;i++)this.cast('stomp',ray(v,dir,i*142),12+i*16,151,51+11*n)
    }else if(v.culture==='raider'){
      const soldiers=b.units(0).filter(u=>u.hp && this.owns(u) && !TYPES[u.kind].major && !j.sky.held(u) &&
        !b.fight.locked(u) && dist2(u,v)<147**2)
      for(let i=0;i<n;i++){
        const u=ray(v,dir+(i-(n-1)*.5)*.38,178)
        this.cast(soldiers[i]?'cast':'throw',u,18+i*3,78,115,soldiers[i])
      }
    }else{
      const targets=b.creatures.filter(m=>this.alive(m)&&dist2(m,v)<497**2)
        .sort((a,c)=>dist2(a,v)-dist2(c,v))
      if(v.culture==='machine' || v.culture==='dragon'){
        const flame=v.culture==='dragon'
        for(let i=0;i<n*3;i++){
          const target=flame?ray(v,dir+(i%3-1)*.33,99+68*Math.floor(i/3)):
            targets[i%Math.max(1,targets.length)]??ray(v,dir+(i%3-1)*.3,180+47*Math.floor(i/3))
          this.cast(flame?'flame':'bolt',target,14+i*3,flame?87:48,flame?89:54)
        }
      }else{
        for(let i=0;i<n;i++)this.cast('throw',targets[i]??ray(v,dir+i*2*Math.PI/n,177),22+i*8,122,168)
      }
    }
  }

  private cast(kind:Blow['kind'],to:Vec,wind:number,radius:number,power:number,victim?:Victim){
    const v=this.view
    const hand=v.arms[0]>0&&v.arms[1]>0?(to.x>v.x?1:0):v.arms[0]>0?0:1
    const side=kind==='stomp'?undefined:hand
    const cue=this.cue(kind,v,to,wind,kind==='throw'||kind==='cast'?35:20,radius,side)
    if(victim)cue.victim=skyId(victim)
    this.strikes.push({cue,power,victim,side})
  }

  private damageAt(p:Vec,r:number,power:number,all=false,flame=false){
    const b=this.b,v=this.view
    const hurt=(m:Victim)=>{
      if(!m.hp || dist2(p,m)>r*r)return
      if('id' in m){
        if(!this.alive(m))return
        if(v.ally && !all)b.wild.damage(m,power,0,power>=62,false,undefined,false)
        else b.wild.clash(m,power,v)
      }else if('formation' in m)b.fight.hurt(m,Math.round(power*.58),v)
      else b.game.hitHero(m,v,Math.round(power*.72),18,'special')
    }
    const rival=v.ally && !all ? enemyKingdom(b,this.h) : undefined
    for(const h of b.game.fighters)if(all || !v.ally || h.side || b.game.ownerOf(h)===rival)hurt(h)
    b.game.army.nearby(p,r,u=>{
      if(all || !v.ally || u.side || (u.captain??0)===rival)hurt(u)
    })
    for(const m of b.creatures)hurt(m)
    for(const s of b.buildings)if(s.hp && !s.vacant && (all||!v.ally||s.owner===1||rivalBuilding(b,s,rival))&&dist2(p,contact(s,p))<(r+24)**2)
      b.land.hit(s,power*3,v.ally&&!all?0:-1,v,rival)
    if(flame)b.journey!.unliving.burn(p,r)
    // The wide fortified causeways hold. A direct hit cuts a timber span
    // until its carpenters have replaced the missing middle section.
    if(!flame && power>=100 && Math.abs(p.x-MID.x)<BANK){
      const y=CROSSINGS.find(y=>crossingWidth(y)===64 && Math.abs(y-p.y)<64)
      if(y!==undefined && !v.breaches.some(gap=>gap.y===y))
        v.breaches.push({y,at:this.now})
    }
  }

  // Only a descending foot has weight. Foes and fortifications can slip
  // between steps, and a giant waiting in a market cannot crush it.
  private step(){
    const v=this.view,beat=Math.floor(this.now/24)
    if(!v.moving || beat===this.underfoot || this.now%24!==0)return
    this.underfoot=beat
    const p=gate(v,beat%2)
    if(Math.abs(p.x-MID.x)>BANK && !v.tracks.slice(-3).some(q=>dist2(q,p)<39**2)){
      v.tracks.push({...p,dir:v.dir})
      if(v.tracks.length>22)v.tracks.shift()
    }
    this.b.journey?.crossing?.chop(p,v.dir,true)
    this.damageAt(p,43,v.culture==='orc'?65:38)
    this.cue('break',v,p,0,15,40)
    for(const m of this.b.creatures)if(this.alive(m) && m.max<650 && dist2(m,p)<47**2)
      this.b.journey!.sky.carry(m,ray(p,facing(p,m),68))
  }

  private resolve(){
    const v=this.view
    for(let i=this.strikes.length-1;i>=0;i--){
      const s=this.strikes[i],c=s.cue,t=this.now-c.at-c.wind
      if(c.kind==='cast' && s.victim?.hp){
        // Lift the real soldier into the fist. The same body follows the
        // arc, so the enemy formation actually loses a member mid-flight.
        const a=clamp(t/c.live,0,1)
        const start=c.from.x+(c.seat?103:-103)
        this.b.journey!.sky.carry(s.victim,{x:start+(c.to.x-start)*a,y:c.from.y+(c.to.y-c.from.y)*a})
      }
      if(t<0)continue
      if(c.kind==='throw'||c.kind==='cast'){
        s.active=true
        if(t<c.live)continue
      }
      this.damageAt(c.to,c.radius,s.power,false,c.kind==='flame')
      if(c.kind!=='bolt' && c.kind!=='flame')this.cue('break',v,c.to,0,27,c.radius)
      this.strikes.splice(i,1)
    }
  }

  private liftable(u:Victim){
    const b=this.b,j=b.journey!
    if(b.fight.locked(u) || j.sky.held(u) || j.war.held(u))return false
    if('id' in u)return !u.divinity&&!u.hardware&&(!u.undead||u.undead.role==='ghoul'||u.undead.role==='revenant')
      && ['zombie','guard','invader','raider','wolf'].includes(u.kind)
    if('formation' in u)return !TYPES[u.kind].major && !TYPES[u.kind].air && TYPES[u.kind].hp<200
    const riding=j.roost.view.mounted && u===b.game.captain(j.roost.owner)
    return !u.invuln && u.act!=='dash' && !riding
  }

  private closest(r:number,grab=false){
    const v=this.view,b=this.b
    let best:Victim|undefined,d=r*r
    const look=(u:Victim)=>{
      if(!u.hp || 'id' in u&&!this.alive(u) || grab&&!this.liftable(u))return
      const score=dist2(v,u)
      if(score<d){best=u;d=score}
    }
    const rival=v.ally?enemyKingdom(b,this.h):undefined
    for(const h of b.game.fighters)if((!v.ally || h.side || b.game.ownerOf(h)===rival) && !h.back)look(h)
    b.game.army.nearby(v,r,u=>{if(!v.ally || u.side || (u.captain??0)===rival)look(u)})
    for(const m of b.creatures)look(m)
    return best
  }
  private counter(foe:Victim){
    const v=this.view
    if(this.next>this.now || v.aboard)return
    const d=dist2(foe,v),n=this.swing++
    const energy=v.culture==='orc'?1.45:1
    if(!v.arms[0]&&!v.arms[1] || n%3===0 && d<146**2)this.cast('stomp',v,50,149,73*energy)
    else if(n%3===1 && d<112**2 && this.liftable(foe)){
      const p=ray(foe,facing(v,foe),177)
      this.cast('cast',p,29,65,59*energy,foe)
    }else if(d<178**2 && (inWoods(v)||inWoods(foe)))this.cast('club',foe,39,131,83*energy)
    else this.cast('throw',foe,44,84,88*energy)
    this.next=this.now+117
  }


  private owns(u:Infantry){return !this.b.game.partner || (u.captain??0)===(this.owner??0)}

  // A driver can let a detached company take the reins instead. Keep the
  // same dispatch until it is actually recalled, lost or superseded nearby.
  private company(){
    const b=this.b,v=this.view,s=b.squadsFor({side:0,captain:this.owner})
    const flag=b.journey!.legionFor({captain:this.owner}).view,c=flag?.captain
    const officer=c!==undefined && c>=0 ? b.units(0)[c] : undefined
    const mine=(i:number)=>!b.game.partner || b.units(0).some(u=>u.hp && u.group===i+1 && this.owns(u))
    const q=s[this.activeSquad]
    if(!q || !q.left || q.mission==='return' || !mine(this.activeSquad))this.activeSquad=-1
    for(let i=0;i<s.length;i++){
      const d=s[i]
      if(!d || d.mission==='return' || d.scout || d.ordered<=this.lastOrder || !mine(i))continue
      if(dist2(v,d.center)>315**2 && dist2(v,this.h)>242**2)continue
      this.lastOrder=d.ordered
      this.activeSquad=i
    }
    const cell=s[this.activeSquad]
    v.squad=cell?this.activeSquad+1:undefined
    v.captain=officer?.hp && this.owns(officer) && officer.group===(v.squad??0) && dist2(v,officer)<380**2?flag!.name:undefined
    return cell?.center??this.h
  }

  private enlist(t:FrontierTown){
    const v=this.view
    let people:People=t.culture
    const b=this.b,j=b.journey!
    const sworn=j.unliving.view.bells.find(q=>q.town===t.id && q.state==='bound')
    if(sworn)people='spirit'
    else if(b.units(0).some(u=>u.hp && (!b.realms || this.owns(u)) && dist2(u,t)<236**2 && (u.kind==='tank'||u.kind==='gunner'||u.kind==='laser')))people='machine'
    else if(j.dragon.stage==='grown' && !j.dragon.partnerOwned && j.dragon.ally && dist2(j.dragon.ally,t)<250**2)people='dragon'
    const gear:Record<People,Kind>={forge:'rifle',orchard:'healer',orc:'orcHunter',raider:'outrider',
      machine:'gunner',spirit:'graveKnight',dragon:'fireBow',stone:'archer'}
    if(this.repair>this.now)return
    this.repair=this.now+108
    v.hp=Math.min(v.max,v.hp+(people==='forge'?217:82))
    if(people==='forge'||people==='machine')for(const i of [0,1])v.arms[i]=Math.min(armHP,v.arms[i]+67)
    if(t.population<=5)return
    // A town's school travels with a living teacher. If the deck is full,
    // a hand can retire here in exchange for a local specialist.
    let i=v.crew.findIndex(p=>p.hp<=0)
    if(i<0 && v.crew.length>=7){
      if(v.culture===people)return
      i=v.crew.findLastIndex(p=>p.kind!=='builder'&&p.kind!=='healer')
      if(i<0)i=6
      t.population++
      this.cue('ferry',v,t,0,45,1).landing=true
    }
    const changed=v.culture!==people
    if(changed){
      v.culture=people
      v.arrival=this.now
      this.cue('rise',v,v,0,61,127)
    }
    const role=gear[people],member={kind:role,hp:TYPES[role].hp}
    t.population--
    if(i<0)v.crew.push(member)
    else v.crew[i]=member
    if(changed)j.report({kind:'citadel',state:'crew',culture:people,role,town:t.id,crew:v.crew.filter(q=>q.hp>0).length})
    this.cue('ferry',t,v,0,41,24,i<0?v.crew.length-1:i)
  }

  private crew(foe?:Victim){
    const v=this.view,b=this.b
    if(!v.ally)return
    if(this.now%42===0){
      const builder=v.crew.some(p=>p.hp && p.kind==='builder')
      if(builder && this.now-this.hurtAt>180){
        v.hp=Math.min(v.max,v.hp+12)
        for(const i of [0,1])if(v.arms[i]>0)v.arms[i]=Math.min(armHP,v.arms[i]+16)
      }
      if(v.culture==='orchard'||v.crew.some(p=>p.hp && p.kind==='healer')){
        const hurt=b.units(0).find(u=>u.hp && (!b.realms || this.owns(u)) && u.hp<TYPES[u.kind].hp && dist2(u,v)<222**2)
        if(hurt){
          hurt.hp=Math.min(TYPES[hurt.kind].hp,hurt.hp+(v.culture==='orchard'?37:12))
          this.cue('mend',v,hurt,0,30,24,1)
          if(v.culture==='orchard')b.journey!.grove.cover(hurt)
        }
        if(v.culture==='orchard' && this.h.hp && !this.h.back && dist2(this.h,v)<188**2)healHero(this.h,17)
      }
      if(v.culture==='spirit'){
        const u=b.journey!.unliving
        const graves=u.view.graves.filter(g=>dist2(v,g)<183**2 && !g.name)
        if(graves.length)u.crown.assist(graves,1,-1)
      }
    }
    if(!foe)return
    if(this.now>=this.barrage){
      const flame=v.culture==='dragon'
      this.barrage=this.now+(v.culture==='machine'?41:v.culture==='raider'?57:81)
      for(const [i,p] of v.crew.entries()){
        if(!p.hp || p.kind==='builder' || p.kind==='healer')continue
        const big=v.culture==='forge' && i===2
        const aim=point(foe),radius=flame?67:big?64:32
        const cue=this.cue(flame?'flame':'bolt',v,aim,i*2+15,14,radius,i)
        p.fired=this.now
        this.strikes.push({cue,power:flame?41:big?58:18})
      }
    }
    // Hostile companies retaliate against the crew and the hull. The
    // boarded hero is protected by the keep, not an invulnerable transport.
    if(this.now<this.blockUntil || dist2(foe,v)>('id' in foe && (foe.kind==='saucer'||foe.kind==='drake')?290:158)**2)return
    this.blockUntil=this.now+43
    const heavy='id' in foe&&(foe.kind==='drake'||foe.kind==='colossus'||foe.kind==='saucer'||foe.undead?.role==='giant')
    let crowd=0
    for(const m of b.creatures)if(this.alive(m)&&dist2(v,m)<159**2)crowd++
    b.game.army.nearby(v,158,()=>crowd++,1)
    const loss=(heavy?131:39)+Math.min(10,crowd)*13
    this.cue('bolt',foe,v,15,9,35).ally=false
    v.hp=Math.max(0,v.hp-loss)
    v.struck=this.hurtAt=this.now
    const i=foe.x>v.x?1:0
    const arm=v.arms[i]
    if(arm){
      v.arms[i]=Math.max(0,arm-Math.floor(loss*.47))
      if(!v.arms[i])this.cue('break',v,gate(v,i),0,36,56).breakKind='arm'
    }
    if(++v.wounds%3===0){
      const member=v.crew.find(p=>p.hp>0)
      if(member){
        member.hp=Math.max(0,member.hp-Math.ceil(loss*.37))
        if(!member.hp)b.journey!.unliving.remember(gate(v,i),member.kind,{side:0})
      }
    }
    if(!v.hp)this.collapse()
  }

  // Each port is founded by its first passengers. Keep the family count
  // as history only. They already belong to the town's actual population.
  private settle(from:number,town:number,people:number){
    const port=this.view.refuges.find(p=>p.town===town)
    if(port)port.people+=people
    else this.view.refuges.push({from,town,people,at:this.b.game.tick,helped:0})
  }
  private aid(){
    const now=this.b.game.tick
    if(now%12!==0)return
    const h=this.b.game.heroes[0],v=this.view
    for(const p of this.view.refuges){
      if(now-(p.aid??p.at)<300)continue
      const t=this.b.frontier!.towns[p.town]
      if(!this.haven(t))continue
      const near=v.hp && v.ally && dist2(t,v)<209**2
      const heal=h.hp && !h.back && h.hp<maxHealth(h) && dist2(t,h)<175**2
      const repair=near && (v.hp<v.max || v.arms.some(n=>n<armHP))
      if(!heal && !repair)continue
      if(heal)healHero(h,40)
      if(repair){
        v.hp=Math.min(v.max,v.hp+145)
        const i=v.arms[0]<v.arms[1]?0:1
        v.arms[i]=Math.min(armHP,v.arms[i]+123)
      }
      const target=repair?v:h
      p.target={x:target.x,y:target.y}
      p.helped++
      p.aid=now
    }
  }

  private homeTown(t:FrontierTown){
    return this.b.realms ? this.b.realms.held(t) : t.owner===0
  }
  private haven(t:FrontierTown){
    return !t.danger && !t.orcs && (t.owner===-1 || this.homeTown(t)) && !this.b.journey!.unliving.occupied(t)
  }
  // Only the households that actually reach the ramp travel with the
  // giant. Leave early and the rest still live in the besieged town.
  private embark(q:Evacuation){
    const v=this.view,t=this.towns[q.from]
    if(!q.waiting || !t.population || !this.homeTown(t) || dist2(v,t)>181**2 || this.b.journey!.unliving.occupied(t)){
      delete q.waiting
      return
    }
    if(q.last!==undefined && this.now-q.last<21)return
    const n=Math.min(4,q.waiting,t.population)
    t.population-=n
    q.load+=n
    q.waiting=Math.min(q.waiting-n,t.population)
    q.last=this.now
    this.cue('ferry',t,v,0,49,n).passengers=t.culture
  }
  private village(t:FrontierTown){
    const v=this.view,b=this.b
    const dest=this.towns.filter(p=>p!==t && this.haven(p)).sort((a,c)=>dist2(a,v)-dist2(c,v))[0]
    if(!dest)return
    if(dist2(v,t)>148**2)return t
    // The frontier may already have dispatched the first families. Take
    // that cart with us if it's still at the gate. Leave quest carts alone.
    const q:Evacuation={from:t.id,to:dest.id,load:0,boarding:this.now,culture:t.culture,
      waiting:t.population,manifest:b.journey!.guilds.manifest(t)}
    const carts=b.frontier!.wagons
    const index=carts.findIndex(w=>w.from===t.id&&w.kind==='refugees'&&!w.escort&&!w.flight&&dist2(v,w)<162**2)
    if(index>=0){
      const [cart]=carts.splice(index,1)
      b.journey!.civilization.embark(cart)
      q.load=cart.load
      this.cue('ferry',cart,v,0,47,q.load).passengers=t.culture
    }
    v.families=q
    this.embark(q)
    return v
  }
  private refuge(){
    const v=this.view,b=this.b,f=b.frontier!,q=v.families
    if(q){
      if(q.waiting)this.embark(q)
      if(q.waiting || q.last!==undefined && this.now-q.last<48)return v
      let dest=this.towns[q.to]
      if(!this.haven(dest) && this.now-q.boarding>120){
        const choice=this.towns.filter(t=>t.id!==q.from && this.haven(t))
          .sort((a,c)=>dist2(a,v)-dist2(c,v))[0]
        if(choice){q.to=choice.id;dest=choice}
      }
      if(dist2(v,dest)<157**2 && this.haven(dest) && this.now-q.boarding>=60){
        // The same families that departed a real town settle at the far end.
        const origin=this.towns[q.from]
        dest.population+=q.load
        dest.prosperity+=9
        dest.arrived=this.now
        dest.visits++
        dest.source=q.from
        dest.received='refugees'
        if(!dest.quarter && dest.culture!==origin.culture){
          dest.quarter=origin.culture;dest.founded=this.now;dest.origin=q.from
        }
        b.journey!.report({kind:'citadel',state:'saved',town:dest.id,people:q.load})
        this.enlist(dest)
        const arrival=this.cue('ferry',v,dest,0,72,q.load)
        arrival.passengers=q.culture
        arrival.landing=true
        v.escorted+=q.load
        b.journey!.civilization.disembark(dest)
        v.saved=this.now
        delete v.families
        this.settle(q.from,dest.id,q.load)
        if(v.ally&&origin.culture==='orchard')b.journey!.earn('healer',origin.id)
        b.journey!.guilds.refugees(dest,origin,true,q.manifest)
        b.journey!.win(dest)
        this.quietUntil=this.now+450
        return
      }
      return dest
    }
    if(this.now<this.quietUntil)return
    const village=this.towns.filter(t=>t.danger && this.homeTown(t) && t.population>0 &&
      !b.journey!.unliving.occupied(t) && (v.roaming || v.aboard && dist2(t,v)<148**2))
      .sort((a,c)=>dist2(a,v)-dist2(c,v))[0]
    if(village && dist2(village,v)<148**2)return this.village(village)
    const cart=this.awaiting && f.wagons.includes(this.awaiting)?this.awaiting:
      f.wagons.filter(w=>w.kind==='refugees' && !w.escort && !w.flight && (v.roaming || dist2(v,w)<118**2))
        .sort((a,c)=>dist2(a,v)-dist2(c,v))[0]
    if(village && (!cart || dist2(v,village)<dist2(v,cart) || cart.from===village.id))return this.village(village)
    if(cart){
      if(dist2(v,cart)>125**2)return cart
      const origin=this.towns[cart.from]
      v.families={from:cart.from,to:cart.to,load:cart.load,boarding:this.now,culture:origin.culture,
        manifest:cart.manifest??b.journey!.guilds.manifest(origin)}
      this.cue('ferry',cart,v,0,58,cart.load).passengers=origin.culture
      b.journey!.civilization.embark(cart)
      f.wagons.splice(f.wagons.indexOf(cart),1)
      delete this.awaiting
      return this.towns[cart.to]
    }
  }
  private march(){
    const v=this.view
    const route=this.refuge()
    v.trail=point(route??v)
    if(this.now%30===0){
      const home=this.towns.find(t=>this.homeTown(t) && this.haven(t) && dist2(t,v)<183**2)
      if(home)this.enlist(home)
    }
    if(v.aboard){
      if(!this.h.hp || this.h.back || this.h.slot>=0 || this.b.journey!.dragon.mounted)v.aboard=false
      return
    }
    v.moving=false
    const guide=this.company()
    const target=v.roaming && route?route:guide
    if(dist2(target,v)>99**2)this.move(target,(dist2(target,v)>546**2?217:v.culture==='raider'?177:139)/30)
  }

  advance(){
    const v=this.view,game=this.b.game
    if(!v.ally && v.fall===undefined){
      if(!this.body.hp){this.collapse();return}
      v.hp=this.body.hp
      for(const [i,m] of this.chains.entries()){
        if(!m.hp){
          if(v.legs[i])this.death(m)
        }else v.legs[i]=m.hp
      }
    }
    // The city keeps its captain while on patrol, including delayed attacks
    // and any surviving crew who enlist when the city falls.
    if(game.partner && this.owner!==undefined)game.asCaptain(this.owner,()=>this.update())
    else this.update()
  }

  private update(){
    this.aid()
    const v=this.view,h=this.b.game.nearestHero(0,v)
    for(let i=v.breaches.length-1;i>=0;i--){
      const gap=v.breaches[i]
      if(this.now>=(gap.until??gap.at+repairTicks))v.breaches.splice(i,1)
    }
    if(v.cues.length)v.cues=v.cues.filter(c=>this.now<c.at+c.wind+c.live)
    if(v.fall!==undefined){
      if(!this.crushed && this.now>=v.fall+84){
        this.crushed=true
        const p=ray(v,Math.cos(v.dir)>0?0:Math.PI,106)
        this.damageAt(p,150,225,true)
        this.b.journey!.unliving.remember(p,'titan')
        this.cue('break',v,p,0,57,172).breakKind='collapse'
      }
      return
    }
    if(!v.discovered && h.hp && !h.back && dist2(h,v)<486**2){
      v.discovered=true;v.trail=point(v)
    }
    this.resolve()
    if(!v.discovered)return
    const foe=this.closest(v.ally?381:323)
    if(v.ally){
      this.march()
      this.crew(foe)
    }else{
      v.moving=false
      if(v.knee && v.legs.some(Boolean) && this.now-v.knee>320)delete v.knee
      if(!v.knee){
        if(foe && dist2(this.home,foe)<412**2){
          const d=dist2(v,foe)
          if(d>137**2 && d<275**2)this.move(foe,53/30)
          v.dir=facing(v,foe)
        }else if(dist2(v,this.home)>64**2)this.move(this.home,68/30)
        Object.assign(this.body,point(v))
        for(const [i,m] of this.chains.entries())if(m.hp)Object.assign(m,gate(v,i))
      }
    }
    if(v.hp && !v.knee){
      this.step()
      if(foe)this.counter(foe)
    }
  }

  trial(id:string){
    const v=this.view,b=this.b,h=this.h,j=b.journey!
    const place=(p:Vec)=>Object.assign(h,ground(b,point(p)))
    const pilot=(p:Vec,culture:People)=>{
      place(p)
      Object.assign(v,point(h))
      v.culture=culture
      this.free(true)
      this.act(false)
      h.dir=v.dir=0
    }
    const near=(x:number,y:number)=>ground(b,{x:v.x+x,y:v.y+y})
    v.discovered=true
    v.tracks.length=0
    v.trail=point(v)
    if(id==='citadel'){
      place(near(-195,39))
      h.dir=0
      for(const i of [-1,1])j.join({x:h.x-54,y:h.y+i*48},i>0?'shield':'archer')
    }else if(id==='pilgrim'){
      const hospital=j.heart.homes.find(a=>a.kind==='healer'&&a.owner===0)!
      pilot({x:hospital.x-152,y:hospital.y+53},'orchard')
      v.dir=h.dir=Math.PI
      for(const dx of [-138,-310]){
        if(!j.join(near(dx,14),'knight'))continue
        const u=b.units(0)[b.teams[0].muster!.entered-1]
        u.merit=5
        u.hp=0
        b.game.fallen(u)
      }
    }else if(id==='exodus'){
      const dest=this.towns.find(t=>t.site===0)!,from=this.towns[0]
      const dir=dest.x<MID.x?(dest.x>1060?-1:1):(dest.x<FIELD.width-1060?1:-1)
      pilot({x:dest.x+dir*561,y:dest.y+59},'raider')
      h.dir=v.dir=dir===1?Math.PI:0
      const load=Math.min(5,from.population-1)
      from.population-=load
      this.awaiting={...near(-dir*172,-18),from:from.id,to:dest.id,kind:'refugees',dir:v.dir,load,stopped:true}
      b.frontier!.wagons.push(this.awaiting)
      v.trail=point(this.awaiting)
    }else if(id==='haven'){
      const town=this.towns.find(t=>t.site===4)!
      b.land.occupy(town.site,0)
      town.owner=0
      j.seat=town.id
      pilot({x:town.x-143,y:town.y-18},'stone')
      const post=j.guilds.receive(town,'wolf','Rowan')
      post.arrived=-780
      post.established=-390
      const from=this.towns.find(t=>t.culture==='orc')!
      const group=b.frontier!.horde!.send(b,from,town)
      group.forEach((m,i)=>Object.assign(m,near(269+i%3*35,42*(i-3)+30),{dir:Math.PI}))
    }else if(id==='rampart'){
      const town=this.towns.find(t=>t.site===4)!
      b.land.occupy(town.site,0)
      town.owner=0
      pilot({x:town.x+254,y:town.y+141},'forge')
      v.arms=[0,0]
      v.hp=Math.round(v.max*.58)
      this.repair=this.now+229
      const from=this.towns.find(t=>t.culture==='orc')!
      const group=b.frontier!.horde!.send(b,from,town)
      group.forEach((m,i)=>Object.assign(m,near(Math.min(MID.x-147-v.x,322+(i%3)*39),38*(i-3)-54),{dir:Math.PI}))
      j.join(near(-115,43),'builder')
      j.join(near(-105,-61),'rifle')
    }else if(id==='parade'){
      const bridge=CROSSINGS.find(y=>y>MID.y && crossingWidth(y)===64)??CROSSINGS[0]
      Object.assign(v,{x:MID.x-261,y:bridge+15})
      v.culture='orc'
      this.free()
      place(near(-125,35))
      h.dir=0
      const captain=b.teams[0].muster!.entered
      j.join(near(61,58),'knight')
      for(const s of [-1,1]){
        j.join(near(-101,74*s),'healer')
        j.join(near(31,88*s),'shield')
        j.join(near(67,98*s),'pike')
        j.join(near(-49,105*s),'archer')
      }
      j.legion.feat(b.units(0)[captain],'impale')
      this.company()
      for(let i=0;i<8;i++)j.unliving.spawn('revenant',near(425+39*(i%3),i*27-86),0)
    }else if(id==='spire'){
      const room=(t:Vec)=>Math.min(t.x-396,FIELD.width-t.x,t.y,FIELD.height-t.y,Math.abs(t.x-386-MID.x))
      const t=wildPlaces().filter(t=>t.kind==='stockade').sort((a,b)=>room(b)-room(a))[0]
      pilot({x:t.x-371,y:t.y+38},'dragon')
      const d=j.dragon
      d.stage='grown';d.heat=d.growth=1
      d.temper='tempest'
      d.ally={...near(-123,-61),dir:0}
      v.crew.push({kind:'fireBow',hp:TYPES.fireBow.hp})
    }else if(id==='ossuary'){
      pilot(v,'spirit')
      v.crew.push({kind:'graveKnight',hp:TYPES.graveKnight.hp})
      const dead:Kind[]=['knight','wolfRider','pike','giant','archer','healer','warrior','axe','graveKnight']
      for(const [i,k] of dead.entries()){
        const a=i*2.4,d=115+i*13
        j.unliving.remember(near(Math.cos(a)*d,Math.sin(a)*d),k,{gear:1})
      }
      for(let i=0;i<7;i++)j.unliving.spawn('ghoul',near(301+i%2*35,i*32-101),0)
      j.unliving.spawn('caller',near(375,68),0)
      j.unliving.spawn('giant',near(436,-93),0)
    }
    b.survey[0].refresh(b,0)
  }
}
