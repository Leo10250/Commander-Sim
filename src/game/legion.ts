import type { Infantry } from './army'
import type { Basin } from './basin'
import { enemyKingdom } from './kingdomCombat'
import { machine, TYPES, type Kind, type Mob } from './content'
import type { FrontierTown } from './frontier'
import { dist2, facing, type Fighter, type Side, type Vec } from './model'

export type Drill='iron'|'sky'|'root'|'mountain'|'oath'
export type Deed='block'|'impale'|'rush'|'sky'|'giant'|'rescue'
export type LegionSpark=Vec & {
  at:number; kind:'rise'|'fall'|'heir'|'learn'|'teach'|'rally'|'last'|'anchor'
  drill?:Drill; dir?:number
}
export type LegionView={
  captain:number; name:string; color:number; members:number[]; raised:number
  drills:Drill[]; fallen?:Vec & {at:number;seat?:Side}; towns:number[]; sparks:LegionSpark[]
  carried?:boolean; origin?:number; first:Drill; previous:string[]; cause:Deed; sounded?:number
  story: {kind:LegionSpark['kind']|'stolen'|'returned'|'released'; at:number; name:string; drill?:Drill; town?:number}[]
}

const at=(p:Vec)=>({x:p.x,y:p.y})
const names=['Rowan','Iris','Bryn','Sorrel','Oswin','Aster','Thane','Lark','Hazel','Noll','Cedric','Fenn']
const front=(u:Infantry)=>['shield','armored','pike','knight','drakeGuard'].includes(u.kind)
const drillOf:Record<Deed,Drill>={block:'iron',rush:'iron',impale:'iron',sky:'sky',rescue:'root',giant:'mountain'}
const tradition:Partial<Record<Drill,Kind>>={iron:'pike',root:'healer',sky:'fireBow',mountain:'armored'}

type Service={serial:number; from?:number; drills:Set<Drill>; blocks:number; sworn:boolean; next:number}
type Pulse=Vec & {at:number; captain:Infantry; serial:number; hit:Set<object>}

// A single company can split across several fronts. Ranks drilled by the
// captain remember what they learned when detached. New lives do not.
export class Legion {
  view?:LegionView
  private service=new WeakMap<Infantry,Service>()
  private schools=new Map<number,Set<Drill>>()
  private saved=new Set<number>()
  private bearer?:Infantry
  carrier?:Fighter
  private serial=-1
  private pulse?:Pulse
  private brace=new WeakMap<Infantry,{until:number; serial:number}>()
  private heldUntil=0
  private broken=false
  private heir=0
  private nextStone=0
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  private get roster(){return this.b.units(0)}
  private get towns(){return this.b.frontier!.towns}

  private life(u:Infantry){
    let r=this.service.get(u)
    if(!r || r.serial!==u.serial){
      r={serial:u.serial,drills:new Set(),blocks:0,sworn:false,next:0}
      this.service.set(u,r)
    }
    return r
  }
  private eligible(u:Infantry){
    return !u.side && u.hp>0 && !u.captive && !u.recovering && !u.duty && !TYPES[u.kind].air &&
      !TYPES[u.kind].major && !machine(u.kind)
  }
  private nearby(p:Vec,r:number,group?:number){
    const captain = this.b.realms && 'formation' in p ? (p as Infantry).captain : undefined
    return this.roster.filter(u=>this.eligible(u) && (captain===undefined || u.captain===captain) &&
      (group===undefined || u.group===group) && dist2(u,p)<r*r)
  }
  private spark(p:Vec,kind:LegionSpark['kind'],drill?:Drill,town?:number){
    const v=this.view!
    v.sparks.push({...at(p),kind,at:this.now,drill,dir:this.bearer?.dir})
    if(kind==='anchor'||kind==='rally')return
    v.story.push({kind,name:v.name,at:this.now,drill,town})
    if(v.story.length>16)v.story.splice(1,1)
  }
  remembrance(name:string,kind:'stolen'|'returned'|'released'){
    const v=this.view
    if(!v?.previous.includes(name))return
    v.story.push({kind,name,at:this.now})
    if(v.story.length>16)v.story.splice(1,1)
  }
  rescued(u:Infantry,name:string){
    if(u.side)return
    this.remembrance(name,'returned')
    const v=this.view
    // Once the flag has passed to an heir, a rescued veteran serves under
    // them. An unclaimed banner still belongs to its original captain.
    if(!v?.fallen||this.bearer||this.serial!==u.serial||v.name!==name)return
    this.bearer=u
    delete v.fallen
    delete v.carried
    this.carrier=undefined
    v.captain=u.slot
    v.raised=this.now
    if(v.previous.at(-1)===name)v.previous.pop()
    this.swear(u)
    this.spark(u,'rally')
  }
  // A captain brought back from the black standard still knows the old
  // company. The living can answer their drill alongside the revenants.
  answer(c:Mob,drill:Drill){
    const rank=this.nearby(c,196),j=this.b.journey!
    if(!rank.length)return
    if(drill==='sky')j.iron.rain(rank,rank[0])
    if(drill==='root')j.grove.canopy(rank[0],rank)
    if(drill==='iron'||drill==='mountain')for(const u of rank){
      if(drill==='iron' && !front(u))continue
      this.brace.set(u,{serial:u.serial,until:this.now+112})
      if(drill==='iron')j.grove.cover(u)
    }
  }
  private school(d:Drill){
    const kind=tradition[d],schools=this.b.journey!.schools
    if(kind && !schools.includes(kind))schools.push(kind)
  }
  // An ordinary invitation after the opening wagon still needs a martial
  // tradition. The special evacuation and a fought forge pledge supply one.
  evacuated(t:FrontierTown){
    this.saved.add(t.id)
    this.school('root')
    if(this.view && this.bearer && dist2(this.bearer,t)<820**2)this.learn('root',this.bearer)
  }
  pledge(t:FrontierTown){
    if(t.culture==='forge')this.school('iron')
    if(this.saved.has(t.id))this.school('root')
  }
  enlist(u:Infantry,t:FrontierTown){
    if(u.side)return
    const life=this.life(u)
    life.from=t.id
    const school=this.schools.get(t.id)
    if(school){
      for(const d of school)life.drills.add(d)
      life.sworn=true
      u.inspiredUntil=this.now+100
    }
  }
  knows(u:Infantry|Mob,d:Drill){
    if('id' in u)return !!u.militia?.friendly && this.towns[u.militia.town]?.owner===0 &&
      !!this.schools.get(u.militia.town)?.has(d)
    if(u.side)return false
    const service=this.service.get(u)
    return !!service && service.serial===u.serial && service.drills.has(d)
  }
  private swear(p:Infantry){
    const v=this.view!
    for(const u of this.nearby(p,243,p.group)){
      const r=this.life(u)
      for(const d of v.drills)r.drills.add(d)
      r.sworn=true
    }
    v.members=this.roster.filter(u=>{
      const r=this.service.get(u)
      return u.hp && r?.serial===u.serial && r.sworn
    }).map(u=>u.slot)
  }
  private learn(d:Drill,u:Infantry){
    const v=this.view!
    if(v.drills.includes(d))return
    v.drills.push(d)
    this.spark(u,'learn',d)
    this.swear(u)
  }

  feat(u:Infantry|Mob,deed:Deed){
    if('id' in u || !this.eligible(u))return
    const service=this.life(u)
    if(deed==='block'){
      if(service.next>this.now)return
      service.next=this.now+12
      if(++service.blocks<2)return
    }
    const d=drillOf[deed]
    const v=this.view
    if(v){
      if(!this.bearer || v.drills.includes(d) || (!service.sworn &&
        (u.group!==this.bearer.group || dist2(u,this.bearer)>252**2)))return
      this.learn(d,u)
      return
    }
    const company=this.nearby(u,245,u.group)
    if(company.length<2)return
    // Let the soldier who made the play carry the colours. A named road
    // companion already has their own oath and elects a fellow soldier.
    const officer=this.candidate(company,u)
    if(!officer)return
    const color=d==='root'?1:d==='sky'?3:d==='mountain'?2:0
    this.view={captain:-1,name:'',color,raised:this.now,members:[],drills:[d],towns:[],sparks:[],
      first:d,previous:[],story:[],origin:service.from,cause:deed}
    this.promote(officer,false)
  }
  private candidate(row:Infantry[],preferred?:Infantry){
    let best=-Infinity,choice:Infantry|undefined
    for(const u of row){
      if(this.b.frontier!.view.comrades?.[u.slot])continue
      const score=(u===preferred?100:0)+(this.life(u).sworn?20:0)+(front(u)?4:0)+
        u.hp/TYPES[u.kind].hp+u.rescues*2+u.merit
      if(score>best){best=score;choice=u}
    }
    return choice
  }
  private promote(u:Infantry,heir:boolean){
    const v=this.view!
    this.bearer=u
    this.serial=u.serial
    this.broken=false
    this.heldUntil=this.now+66
    v.captain=u.slot
    v.raised=this.now
    const seed=(this.b.worldSeed>>>0)+v.color*3+(this.life(u).from??0)
    v.name=names[(seed+this.heir++*5)%names.length]
    if(v.name===v.previous.at(-1))v.name=names[(names.indexOf(v.name)+1)%names.length]
    delete v.fallen
    u.merit+=4
    u.inspiredUntil=this.now+160
    this.swear(u)
    this.spark(u,heir?'heir':'rise',v.first)
    // Inheriting the standard readies the horn, but never clears its cooldown.
    if(heir)this.b.game.asCaptain(u.captain??0,()=>{this.b.teams[0].horn=100})
  }
  lost(u:Infantry){
    const v=this.view
    if(!v || u.side)return
    if(v.members.includes(u.slot))v.members=v.members.filter(s=>s!==u.slot)
    if(this.bearer!==u || this.serial!==u.serial)return
    v.captain=-1
    v.previous.push(v.name)
    if(v.previous.length>6)v.previous.shift()
    // Dead slots disappear from both company lists and can be reused.
    v.fallen={...at(u),at:this.now,seat:u.captain}
    this.spark(u,'fall')
    this.bearer=undefined
  }
  private succession(){
    const v=this.view!,flag=v.fallen!,age=this.now-flag.at
    const h=this.carrier??this.b.game.nearestHero(0,flag)
    // Catch a player who dashes through the standard before the handoff.
    // Walk the standard out of a rout yourself, or leave it for a nearby
    // survivor. No hero teleport and no remote replacement at the barracks.
    if(h.hp && !h.back && (this.carrier || dist2(h,flag)<65**2)){
      this.carrier=h
      v.carried=true
      Object.assign(flag,at(h))
    }else if(this.carrier){
      this.carrier=undefined
      delete v.carried
    }
    if(age<48 || !v.carried && age<216)return
    const heir=this.candidate(this.nearby(flag,v.carried?210:155))
    if(!heir)return
    delete v.carried
    this.carrier=undefined
    this.promote(heir,true)
  }

  private teach(u:Infantry){
    const v=this.view!
    for(const t of this.towns){
      if(t.owner!==0 || t.danger || dist2(u,t)>206**2)continue
      if(this.b.realms && this.b.realms.owner(t)!==u.captain)continue
      const known=this.schools.get(t.id)??new Set<Drill>()
      const next=v.drills.find(d=>!known.has(d))
      if(!next)continue
      for(const d of v.drills){known.add(d);this.school(d)}
      this.schools.set(t.id,known)
      if(!v.towns.includes(t.id))v.towns.push(t.id)
      this.spark(t,'teach',next,t.id)
      for(const pupil of this.nearby(t,218))if(!this.b.realms || pupil.captain===u.captain)this.enlist(pupil,t)
    }
  }
  // A trained rank digs in against a second impact. A giant planted beside
  // the shields can absorb the first one too.
  anchored(u:Infantry){
    const a=this.brace.get(u)
    return !u.side && a?.serial===u.serial && a.until>this.now
  }
  defend(u:Infantry,damage:number,from:Vec){
    const v=this.view
    if(u.side || !damage)return damage
    const heavy='kind' in from && (from.kind==='giant'||from.kind==='colossus'||
      from.kind==='frostColossus'||from.kind==='behemoth'||from.kind==='titan')
    if(heavy && this.eligible(u)){
      if(!this.anchored(u)){
        const row=this.nearby(u,120,u.group)
        const giant=row.find(s=>s.kind==='giant'||s.kind==='frostColossus')
        if(giant || (this.knows(u,'mountain') && row.some(front))){
          for(const member of row){
            this.life(member)
            this.brace.set(member,{serial:member.serial,until:this.now+54})
          }
          if(!v && giant)this.feat(giant,'giant')
          if(this.view && this.now>=this.nextStone){
            this.spark(giant??u,'anchor')
            this.nextStone=this.now+40
          }
        }
      }
      if(this.anchored(u))damage=Math.max(1,Math.ceil(damage*.31))
      if(damage<u.hp)this.feat(u,'giant')
    }
    if(!v || !this.bearer || this.bearer.captive)return damage
    const c=this.bearer
    if(this.heldUntil>this.now && (u===c || this.knows(u,'oath') && dist2(u,c)<173**2))
      damage=Math.max(1,Math.ceil(damage*.32))
    if(u!==c || damage<u.hp || this.broken)return damage
    const guard=this.nearby(c,173,c.group)
    if(guard.length<2)return damage
    this.broken=true
    this.heldUntil=this.now+106
    this.learn('oath',c)
    this.spark(c,'last','oath')
    for(const soldier of guard){
      soldier.inspiredUntil=this.heldUntil
      soldier.coveredUntil=this.heldUntil
      if(soldier!==c)soldier.hp=Math.min(TYPES[soldier.kind].hp,soldier.hp+17)
    }
    c.stands++
    return Math.max(0,u.hp-1)
  }

  // The fallen keep their places for one more charge. Resolve the moving
  // front of the spectral ring against actual enemies, once per target.
  horn(){
    const c=this.bearer,v=this.view
    if(!c?.hp || c.captive || !v || dist2(c,this.hero)>500**2)return
    if(this.b.game.partner && c.captain!==this.b.game.seatId)return
    v.sounded=this.now
    if(v.previous.length){
      this.pulse={...at(c),captain:c,serial:c.serial,at:this.now,hit:new Set()}
      this.spark(c,'rally')
    }
    // The founding deed becomes a battle cry. Sound it in range of the
    // standard. A scattered company has to come together to answer.
    const rank=this.nearby(c,245,c.group)
    const j=this.b.journey!
    if(v.first==='root'){
      j.grove.canopy(c,rank)
    }else if(v.first==='mountain'){
      this.spark(c,'anchor')
      for(const u of rank)this.brace.set(u,{serial:u.serial,until:this.now+205})
      this.b.fight.warn('slam',0,c,c,139,.42,85)
    }else if(v.first==='sky'){
      j.iron.rain(rank,c)
    }else{
      this.heldUntil=this.now+138
      this.spark(c,'last')
      for(const u of rank){
        if(!front(u))continue
        this.brace.set(u,{serial:u.serial,until:this.now+138})
        // Turn the next blow aside even while the wall is running.
        j.grove.cover(u)
      }
    }
  }
  private echoes(w:Pulse){
    const age=this.now-w.at,r=age*5+14,b=this.b
    if(age>42){this.pulse=undefined;return}
    const c=w.captain.serial===w.serial && w.captain.hp?w.captain:undefined
    const strike=(m:Mob|Infantry)=>{
      if('id' in m && m.id===b.frontier?.horde?.mountain && b.frontier.horde.drum===undefined)return
      if(!m.hp || w.hit.has(m) || dist2(m,w)>r*r || b.blocked(w,m,0))return
      w.hit.add(m)
      const a=facing(w,m),end={x:m.x+35*Math.cos(a),y:m.y+35*Math.sin(a)}
      if('id' in m)b.wild.damage(m,110,0,true,false,c)
      else b.fight.hurt(m,52,w)
      if(m.hp && ('id' in m?m.max<950:!TYPES[m.kind].major))b.journey!.sky.carry(m,end)
    }
    for(const m of b.creatures)strike(m)
    b.game.army.nearby(w,r,strike,1)
    const rival = enemyKingdom(b, w.captain)
    if (rival !== undefined) b.game.army.nearby(w, r, u => {
      if (u.captain === rival) strike(u)
    }, 0)
    for (const enemy of b.game.fighters) {
      if (!enemy.side && b.game.ownerOf(enemy) !== rival) continue
      if (!enemy.hp || w.hit.has(enemy) || dist2(w,enemy)>=r*r || b.blocked(w,enemy,0)) continue
      w.hit.add(enemy)
      b.game.hitHero(enemy,w,70,15,'special')
    }
  }
  advance(){
    const v=this.view
    if(!v)return
    if(this.pulse)this.echoes(this.pulse)
    while(v.sparks.length && this.now-v.sparks[0].at>180)v.sparks.shift()
    if(this.now%6)return
    const c=this.bearer
    if(!c){
      if(v.fallen)this.succession()
      return
    }
    // A borrowed body still carries the same identity.
    if(!c.hp && this.hero.slot===c.slot && this.hero.hp)return
    if(!c.hp){this.lost(c);return}
    if(c.captive)return
    if(this.now%30===0){
      this.swear(c)
      this.teach(c)
    }
  }
}
