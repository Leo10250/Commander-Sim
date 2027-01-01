import { graveRole, type Bell, type Grave } from './afterlife'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Mob } from './content'
import { dist2, type Fighter, type Vec } from './model'
import { healHero, maxHealth, maxStamina } from './vitals'
import { ground } from './raids'
import { adventureReturn } from './revival'
import type { Unliving } from './unliving'

type Stage=0|1|2|3|4|5
type Wall=Vec & {dir:number; until:number}
export type CrownView={
  stage:Stage; since:number; raised:number; freed:number; cooldown:number; nextLife:number
  sanctuary?:number; whisper?:Vec; wall?:Wall
}

const point=(p:Vec)=>({x:p.x,y:p.y})
const held=(bell:Bell)=>bell.state==='free' || bell.state==='bound'
function beast(g:Grave){
  const role=graveRole(g)
  return role==='giant' || role==='dragon'
}
const reach=[0,260,315,400,440,540]
const choir=[0,1,4,7,11,16]
export const crownGoals=[0,1,5,12,20] as const
export function eligibleGrave(g:Grave,h:Vec,s:Stage,mercy:boolean){
  return s>0 && dist2(g,h)<=reach[s]**2 && (mercy || (!beast(g) || s>=4) && (!g.name || s>=3))
}

// The preview and manual cast must agree about named graves and the rank limit.
export function riteTargets(graves:readonly Grave[],h:Vec,s:Stage,mercy:boolean){
  return graves.filter(g=>eligibleGrave(g,h,s,mercy))
    .sort((a,b)=>Number(!!b.name)-Number(!!a.name) || Number(beast(b))-Number(beast(a)) ||
      dist2(h,a)-dist2(h,b)).slice(0,choir[s])
}
export const riteCooldown=(stage:Stage)=>stage>=4?300:130
export const riteHealing=(count:number)=>({hero:36*count,troop:15*count,undead:32*count})

// Both paths spend the *same* bodies the enemy can steal. The town that
// taught you mercy can shelter the very knights you raised on another road.
export class EternalCrown {
  readonly view:CrownView={stage:0,since:0,raised:0,freed:0,cooldown:0,nextLife:0}
  private struck=new WeakSet<Infantry|Mob>()
  private sworn=new Set<number>()
  private firstRite=true
  constructor(private b:Basin,private dead:Unliving){}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}

  take(p:Vec,origin:'king'|'bound'|'free'='king'){
    if(this.view.stage)return
    this.dead.view.discovered=true
    this.dead.emit('bind',p,this.hero,0,60,54,true)
    this.grow()
    this.listen()
    if(this.b.journey?.opening)this.b.journey.report({kind:'crown',origin})
  }

  conquer(bell:Bell){
    if(!held(bell))return
    this.take(bell,bell.state==='free'?'free':'bound')
    const v=this.view,free=bell.state==='free'
    v.sanctuary=bell.id
    if(!this.sworn.has(bell.id)){
      this.sworn.add(bell.id)
      if(free)v.freed+=3
      else v.raised+=3
    }
    const schools=this.b.journey!.schools,kind=free?'warder':'graveKnight'
    if(!schools.includes(kind))schools.push(kind)
    const town=this.b.frontier!.towns[bell.town]
    if(free && town)town.sanctuary=this.now||1
    this.dead.emit('bind',this.hero,bell,0,66,108,true)
    this.grow()
  }

  // A flag can change hands on the lethal tick, before the next town update.
  private holds(b:Bell){
    return held(b) && (b.captain===undefined||b.captain===this.b.game.seatId) &&
      (b.town<0 || !this.b.realms || this.b.realms.held(this.b.frontier!.towns[b.town])) &&
      (b.town<0 || this.b.frontier!.towns[b.town].owner===0) &&
      (b.wild===undefined || b.wild<0 || this.b.wilderness[b.wild].owner===0)
  }

  private home(){
    const v=this.view,bells=this.dead.view.bells
    const bell=bells.find(b=>b.id===v.sanctuary && this.holds(b)) ?? bells.find(b=>this.holds(b))
    v.sanctuary=bell?.id
    return bell
  }

  private grow(){
    const v=this.view,n=v.raised+v.freed
    // Whisperer, Gravekeeper, Soulbinder, Deathlord, Immortal Sovereign.
    const next=n>=crownGoals[4] && this.home()?5:n>=crownGoals[3]?4:n>=crownGoals[2]?3:n>=crownGoals[1]?2:1
    if(next<=v.stage)return
    v.stage=next
    v.since=this.now
    this.dead.emit('crown',this.hero,this.hero,0,86,70+next*19,true)
    this.dead.news(next===1?'awaken':'ascend')
  }

  private listen(){
    const v=this.view,h=this.hero
    let nearest:Grave|undefined,d=900**2
    for(const g of this.dead.view.graves){
      const gap=dist2(h,g)
      if(gap<d){nearest=g;d=gap}
    }
    v.whisper=nearest && point(nearest)
  }

  private get ready(){
    return this.view.stage>0 && !!this.hero.hp && !this.hero.back && this.now>=this.view.cooldown
  }

  // An assistant can only reach the graves its commander could raise now.
  canRaise(g:Grave){
    return !this.b.journey?.opening || this.ready && eligibleGrave(g,this.hero,this.view.stage,false)
  }

  assist(graves:Grave[],limit:number,home:number){
    if(this.b.journey?.opening)return this.invoke(false,{graves,limit})
    let raised=false
    for(const g of graves.slice(0,limit))if(this.dead.raise(g,g,true,home))raised=true
    return raised
  }

  private finishRite(){
    this.view.cooldown=this.now+riteCooldown(this.view.stage)
    this.grow()
    this.listen()
  }

  // A stolen captain is already walking, so there is no grave to consume twice.
  recall(){
    if(!this.b.journey?.opening)return true
    if(!this.ready || this.view.stage<3)return false
    this.finishRite()
    return true
  }

  cast(mercy:boolean){return this.invoke(mercy)}

  private invoke(mercy:boolean,assist?:{graves:Grave[];limit:number}){
    const h=this.hero,v=this.view,s=v.stage
    if(!this.ready)return false
    const graves=assist?assist.graves.filter(g=>eligibleGrave(g,h,s,mercy) && g.claimed===undefined):
      riteTargets(this.dead.view.graves,h,s,mercy)
    const limit=Math.min(choir[s],assist?.limit??Infinity)
    let count=0,knighted=false
    for(const grave of graves){
      if(mercy){
        if(!this.dead.bury(grave))continue
        if(grave.name)this.b.journey!.legion.remembrance(grave.name,'released')
        this.dead.emit('purify',grave,h,0,40,44,true)
      }else{
        const knight=this.dead.raise(grave,point(grave),true,v.sanctuary??-1)
        if(!knight)continue
        if(s>=4 && !knighted && knight.undead.role==='revenant' && TYPES[grave.kind].job==='line'){
          knight.undead.role='knight'
          knight.max=knight.hp=Math.max(310,knight.max)
          knighted=true
        }
        if(grave.name)this.dead.news('soul',grave.name)
      }
      if(++count>=limit)break
    }
    if(!count && assist)return false
    if(!count && s<4){this.dead.news('unbound');return false}
    if(mercy){
      v.freed+=count
      this.sanctify(count)
    }else{
      v.raised+=count
      this.dead.emit('call',h,h,0,45,reach[s],true)
    }
    if(count && this.firstRite){
      this.firstRite=false
      this.b.journey?.report({kind:'firstRite',mercy,assisted:!!assist,count})
    }
    if(s>=4 && !assist){
      const dir=h.dir
      v.wall={x:h.x+84*Math.cos(dir),y:h.y+84*Math.sin(dir),dir,until:this.now+240}
      this.struck=new WeakSet()
    }
    this.finishRite()
    return true
  }

  // A released soul guards both the living and any dead you already swore
  // to protect. A mixed company can recover together under the same ward.
  private sanctify(count:number){
    const b=this.b,h=this.hero,s=this.view.stage,r=reach[s]
    const heal=riteHealing(count)
    healHero(h,heal.hero)
    b.fight.warn('ward',0,h,h,r,4,0)
    this.dead.emit('ward',h,h,0,84,r,true)
    b.game.army.nearby(h,r,u=>{
      if(b.realms&&!b.realms.mine(u))return
      u.hp=Math.min(TYPES[u.kind].hp,u.hp+heal.troop)
      if(s>=2)b.journey!.grove.cover(u)
    },0)
    for(const a of this.dead.view.allies){
      if(b.realms&&a.undead.captain!==b.game.seatId)continue
      if(a.hp && dist2(h,a)<=r*r)a.hp=Math.min(a.max,a.hp+heal.undead)
    }
    if(s<3)return
    for(const m of this.dead.hostiles){
      if(!m.hp || dist2(m,h)>r*r || b.blocked(h,m,0))continue
      this.dead.emit('beam',h,m,0,22,22,true)
      if(b.wild.damage(m,35+count*12,0,true,true))h.kills++
    }
  }

  // Stop a column at the broad side, leaving both ends open to a flank.
  // Repeated contact holds an attacker, but only the first impact hurts.
  private barrier(w:Wall){
    const b=this.b,c=Math.cos(w.dir),s=Math.sin(w.dir)
    const touch=(u:Infantry|Mob)=>{
      if(!u.hp || ('id' in u?u.militia?.friendly || u.kind==='drake' || u.kind==='saucer':
        TYPES[u.kind].air))return
      if('id' in u){
        const role=u.undead?.role,horde=b.frontier?.horde
        if(role==='anchor' || role==='standard' || role==='dragon' || u.undead?.ally ||
          u.id===horde?.mountain && horde.drum===undefined)return
      }
      const dx=u.x-w.x,dy=u.y-w.y,d=dx*c+dy*s
      if(Math.abs(d)>18 || Math.abs(dx*s-dy*c)>150 || b.blocked(w,u,0))return
      const push=(d<0?-20:20)-d
      const end=ground(b,{x:u.x+c*push,y:u.y+s*push})
      if(dist2(u,end)<28**2)Object.assign(u,end)
      if(this.struck.has(u))return
      this.struck.add(u)
      this.dead.emit('shock',w,u,0,20,32,true)
      if('id' in u?b.wild.damage(u,96,0,true,true):b.fight.hurt(u,54,w,true))this.hero.kills++
    }
    for(const m of b.creatures)touch(m)
    b.game.army.nearby(w,175,touch,1)
  }

  advance(){
    const v=this.view
    if(!v.stage)return
    if(this.now%12===0){
      this.listen()
      this.home()
    }
    if(!v.wall)return
    if(this.now>=v.wall.until)delete v.wall
    else this.barrier(v.wall)
  }

  rebirth(h:Fighter){
    const v=this.view
    if(h.side || h.hp>0 || h.slot>=0 || v.stage<5 || this.now<v.nextLife)return false
    const bell=this.home()
    if(!bell)return false
    const others=this.dead.view.bells.filter(b=>b!==bell && this.holds(b))
    const to=adventureReturn(this.b,h,[bell,...others])
    if(!to)return false
    const from=point(h)
    this.dead.emit('return',from,to,0,78,142,true)
    Object.assign(h,to)
    h.invuln=3
    h.hp=maxHealth(h)
    h.stamina=maxStamina(h)
    h.hurt=h.parry=0
    h.moving=false
    v.nextLife=this.now+60*60
    this.dead.emit('crown',h,h,0,90,184,true)
    this.dead.news('undying')
    return true
  }
}
