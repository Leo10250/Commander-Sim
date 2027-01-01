import { graveRole, type Bell, type Grave } from './afterlife'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Mob } from './content'
import { enemyKingdom, isSummon } from './kingdomCombat'
import { cityHostiles } from './cityWatch'
import { dist2, type Fighter, type Side, type Vec } from './model'
import { healHero, maxHealth, maxStamina } from './vitals'
import { ground } from './raids'
import { adventureReturn } from './revival'
import type { Unliving } from './unliving'

type Stage=0|1|2|3|4|5
type Wall=Vec & {dir:number; until:number}
export type CrownView={
  stage:Stage; since:number; raised:number; freed:number; cooldown:number; nextLife:number
  path?:'sealed'|'mercy'|'undying'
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
export function eligibleGrave(g:Grave,h:Vec,s:Stage,mercy:boolean,owner?:Side){
  if(g.name&&g.side===0&&owner!==undefined&&g.captain!==undefined&&g.captain!==owner)return false
  return s>0 && dist2(g,h)<=reach[s]**2 && (mercy || (!beast(g) || s>=4) && (!g.name || s>=3))
}

// The preview and manual cast must agree about named graves and the rank limit.
export function riteTargets(graves:readonly Grave[],h:Vec,s:Stage,mercy:boolean,places=Infinity,owner?:Side){
  return graves.filter(g=>eligibleGrave(g,h,s,mercy,owner))
    .sort((a,b)=>Number(!!b.name)-Number(!!a.name) || Number(beast(b))-Number(beast(a)) ||
      dist2(h,a)-dist2(h,b)).slice(0,mercy?choir[s]:Math.min(choir[s],places))
}
export const riteCooldown=(stage:Stage)=>stage>=4?300:130
export const riteHealing=(count:number)=>({hero:36*count,troop:15*count,undead:32*count})

// Rank belongs to the bearer. The transformation belongs to the kingdom.
// Older campaign saves have no path. Keep the earned rank and all veterans
// but wait for an explicit decision before allowing the next summoning.
export class EternalCrown {
  readonly view:CrownView={stage:0,since:0,raised:0,freed:0,cooldown:0,nextLife:0}
  private struck=new WeakSet<Infantry|Mob>()
  private sworn=new Set<number>()
  private firstRite=true
  constructor(private b:Basin,private dead:Unliving){}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  private get owner(){return this.b.realms?this.b.game.seatId:undefined}
  get path(){
    if(!this.b.journey?.opening)return
    if(this.view.stage&&this.view.path!=='mercy'&&this.b.journey.founding?.undying)return 'undying'
    return this.view.path??(this.view.stage?'sealed':undefined)
  }
  get canSummon(){
    return !this.b.journey?.opening||this.path==='undying'&&!!this.b.journey.founding?.undying
  }

  take(p:Vec,origin:'king'|'bound'|'free'='king'){
    if(this.view.stage)return
    if(this.b.journey?.opening){
      this.view.path=this.b.journey.founding?.undying?'undying':origin==='free'?'mercy':'sealed'
    }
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
    return this.view.stage>0 && this.path!=='sealed' && !!this.hero.hp && !this.hero.back && this.now>=this.view.cooldown
  }

  // An assistant can only reach the graves its commander could raise now.
  canRaise(g:Grave){
    return this.canSummon && (!this.b.journey?.opening ||
      this.ready && eligibleGrave(g,this.hero,this.view.stage,false,this.owner)) && this.dead.vacancies()>0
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
    if(!this.canSummon || !this.dead.vacancies())return false
    if(!this.b.journey?.opening)return true
    if(!this.ready || this.view.stage<3)return false
    this.finishRite()
    return true
  }

  cast(mercy:boolean){return this.invoke(mercy)}

  private invoke(mercy:boolean,assist?:{graves:Grave[];limit:number}){
    const h=this.hero,v=this.view,s=v.stage
    if(!this.ready || !mercy&&!this.canSummon)return false
    const graves=assist?assist.graves.filter(g=>eligibleGrave(g,h,s,mercy,this.owner) && g.claimed===undefined):
      riteTargets(this.dead.view.graves,h,s,mercy,Infinity,this.owner)
    const limit=Math.min(choir[s],assist?.limit??Infinity,mercy?Infinity:this.dead.vacancies())
    // At rank IV a wall may be raised deliberately on empty ground. A
    // failed summon at a full roster must never spend that cooldown instead.
    if(!limit&&(graves.length||assist))return false
    let count=0,knighted=false
    for(const grave of graves){
      if(mercy){
        if(!this.dead.bury(grave))continue
        if(grave.name)this.b.journey!.legionFor(grave).remembrance(grave.name,'released')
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
      u.hp=Math.min(TYPES[u.kind].hp,u.hp+(this.dead.converted(u)?heal.undead:heal.troop))
      if(s>=2)b.journey!.grove.cover(u)
    },0)
    for(const a of this.dead.view.allies){
      if(b.realms&&a.undead.captain!==b.game.seatId)continue
      if(a.hp && dist2(h,a)<=r*r)a.hp=Math.min(a.max,a.hp+heal.undead)
    }
    if(s<3)return
    for(const m of [...this.dead.hostiles,...this.dead.enemiesOf(b.game.seatId)]){
      if(!m.hp || dist2(m,h)>r*r || b.blocked(h,m,0))continue
      this.dead.emit('beam',h,m,0,22,22,true)
      const power=35+count*12
      if(isSummon(m)?this.dead.damage(m,power,h):b.wild.damage(m,power,0,true,true))h.kills++
    }
  }

  // Stop a column at the broad side, leaving both ends open to a flank.
  // Repeated contact holds an attacker, but only the first impact hurts.
  private barrier(w:Wall){
    const b=this.b,c=Math.cos(w.dir),s=Math.sin(w.dir),rival=enemyKingdom(b,this.hero)
    const touch=(u:Infantry|Mob)=>{
      if(!u.hp || ('id' in u?u.militia?.friendly || u.kind==='drake' || u.kind==='saucer':
        TYPES[u.kind].air))return
      if('id' in u){
        const role=u.undead?.role,horde=b.frontier?.horde
        if(role==='anchor' || role==='standard' || role==='dragon' || isSummon(u)&&(u.undead.captain??0)!==rival ||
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
      const killed='id' in u?(isSummon(u)?this.dead.damage(u,96,this.hero):b.wild.damage(u,96,0,true,true)):
        b.fight.hurt(u,54,w,true)
      if(killed)this.hero.kills++
    }
    for(const m of b.creatures)touch(m)
    for(const m of cityHostiles(b,0))touch(m)
    b.game.army.nearby(w,175,touch,1)
    if(rival!==undefined){
      for(const m of this.dead.enemiesOf(b.game.seatId))touch(m)
      b.game.army.nearby(w,175,u=>{if(u.captain===rival)touch(u)},0)
    }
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
    if(h.side || h.hp>0 || h.slot>=0 || v.stage<5 || this.path==='sealed' || this.now<v.nextLife)return false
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
