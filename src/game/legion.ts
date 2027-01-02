import type { Infantry } from './army'
import type { Basin } from './basin'
import { enemyKingdom } from './kingdomCombat'
import { machine, TYPES, type Kind, type Mob } from './content'
import type { FrontierTown } from './frontier'
import { dist2, facing, type Fighter, type Side, type Vec } from './model'
import { advanceCompanies, companyOf, inheritCompany, leaveCompany, restoreMember, type MilitaryCompany } from './companies'
import { advanceMemorials, rankName, type TownMemorial } from './memorial'

export type Drill='iron'|'sky'|'root'|'mountain'|'oath'
export type Deed='block'|'impale'|'rush'|'sky'|'giant'|'rescue'|'line'
export type Lieutenant={slot:number;serial:number;name:string;role:Kind;merit:number;rescues:number;frosthaven?:boolean}
export type FieldDecision='press'|'regroup'|'withdraw'
export type LegionSpark=Vec & {
  at:number; kind:'rise'|'fall'|'heir'|'learn'|'teach'|'rally'|'last'|'anchor'
  drill?:Drill; dir?:number
}
export type LegionView={
  captain:number; name:string; color:number; members:number[]; raised:number
  drills:Drill[]; fallen?:Vec & {at:number;seat?:Side}; towns:number[]; sparks:LegionSpark[]
  carried?:boolean; origin?:number; first:Drill; previous:string[]; cause:Deed; sounded?:number
  lieutenant?:Lieutenant
  companies?:MilitaryCompany[]
  muster?:{present:number;veteran:boolean;waiting?:'win'|'flag'}
  memorials?:TownMemorial[]
  story: {kind:LegionSpark['kind']|'stolen'|'returned'|'released'; at:number; name:string; drill?:Drill; town?:number; mentor?:string; decision?:FieldDecision}[]
}

const at=(p:Vec)=>({x:p.x,y:p.y})
const names=['Rowan','Iris','Bryn','Sorrel','Oswin','Aster','Thane','Lark','Hazel','Noll','Cedric','Fenn']
const front=(u:Infantry)=>['shield','armored','pike','knight','drakeGuard'].includes(u.kind)
const drillOf:Record<Deed,Drill>={block:'iron',rush:'iron',impale:'iron',sky:'sky',rescue:'root',giant:'mountain',line:'iron'}
const tradition:Partial<Record<Drill,Kind>>={iron:'pike',root:'healer',sky:'fireBow',mountain:'armored'}

type Service={serial:number; from?:number; drills:Set<Drill>; blocks:number; sworn:boolean; next:number; alongside?:number; name?:string; tested?:boolean; frosthaven?:boolean; former?:ReturnType<typeof leaveCompany>}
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
  private visiting(u:Infantry){
    return !u.side&&!!this.b.game.partner&&u.captain!==undefined&&u.captain!==this.b.game.seatId
  }

  private life(u:Infantry){
    let r=this.service.get(u)
    if(!r || r.serial!==u.serial){
      r={serial:u.serial,drills:new Set(),blocks:0,sworn:false,next:0}
      this.service.set(u,r)
    }
    return r
  }
  private eligible(u:Infantry){
    return !u.side && !this.visiting(u) && u.hp>0 && !u.away && !u.captive && !u.recovering && !u.duty && !TYPES[u.kind].air &&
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
    if(!v||!v.previous.includes(name)&&!v.companies?.some(c=>c.lineage.some(o=>o.name===name&&o.ended!==undefined)))return
    v.story.push({kind,name,at:this.now})
    if(v.story.length>16)v.story.splice(1,1)
  }
  rescued(u:Infantry,name:string):void{
    if(this.visiting(u))return this.b.game.asCaptain(u.captain!,()=>this.b.journey!.legion.rescued(u,name))
    if(u.side)return
    this.remembrance(name,'returned')
    const v=this.view
    // Once the flag has passed to an heir, a rescued veteran serves under
    // them. An unclaimed banner still belongs to its original captain.
    if(!v)return
    const life=this.life(u)
    if(life.former){
      restoreMember(v,u,life.former)
      delete life.former
    }
    if(!v.fallen||this.bearer||this.serial!==u.serial||v.name!==name)return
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
  enlist(u:Infantry,t:FrontierTown):void{
    if(u.side)return
    if(this.visiting(u))return this.b.game.asCaptain(u.captain!,()=>this.b.journey!.legion.enlist(u,t))
    const life=this.life(u)
    if(this.view&&u.hp&&life.former){
      restoreMember(this.view,u,life.former)
      delete life.former
    }
    // Teaching in another town doesn't change a soldier's birthplace.
    life.from??=t.id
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
    const service=this.b.journey!.legionFor(u).service.get(u)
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

  feat(u:Infantry|Mob,deed:Deed):void{
    if(!('id' in u)&&this.visiting(u))return this.b.game.asCaptain(u.captain!,()=>this.b.journey!.legion.feat(u,deed))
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
  trainCompany(u:Infantry,drill:Drill,name?:string){
    const life=this.life(u)
    life.sworn=true
    life.drills.add(drill)
    return life.name??=name??rankName(u.serial)
  }
  hometown(u:Infantry){return this.life(u).from}
  tested(u:Infantry){
    const r=this.service.get(u)
    return r?.serial===u.serial&&!!r.tested
  }
  // A watch officer only commands surplus guards. They never take a
  // companion's office, stipend or civic duties.
  watchOfficer(ranks:Infantry[]){
    const v=this.view
    const officer=ranks.find(u=>u.slot===v?.captain||v?.companies?.some(c=>
      c.captain?.slot===u.slot&&c.captain.serial===u.serial))??
      ranks.find(u=>this.tested(u)||u.stands||u.rescues||u.victories&&u.merit>0)
    if(!officer)return
    const name=officer.slot===v?.captain?v.name:(this.life(officer).name??=rankName(officer.serial))
    return {slot:officer.slot,serial:officer.serial,name}
  }
  // A fighter can hold the line without landing a killing blow. Only count
  // action under fire on this life. Never pay extra merit for taking damage.
  private fieldService(){
    const j=this.b.journey!
    if(!j.memory||j.conquest?.rival?.trial||this.now%30)return
    const candidates:Infantry[]=[]
    for(const u of this.roster){
      if(!this.eligible(u)||u.actionAt===undefined||this.now-u.actionAt>300||
        u.struckAt===undefined||this.now-u.struckAt>300||this.b.frontier!.view.comrades?.[u.slot])continue
      const r=this.life(u)
      r.tested=true
      if(!this.view)candidates.push(u)
    }
    if(this.view)return
    // A group must have fought together. A solitary wound or a recruit
    // walking past the fight cannot found a legion.
    for(const u of candidates){
      if(!candidates.some(v=>v!==u&&v.group===u.group&&dist2(u,v)<245**2))continue
      this.feat(u,'line')
      break
    }
  }
  officerName(u:Infantry){
    const life=this.life(u),v=this.view!
    if(life.name)return life.name
    if(companyOf(v,u))return life.name=rankName(u.serial)
    const seed=u.slot+this.b.worldSeed+this.heir
    const used=new Set([v.name,v.lieutenant?.name,...v.previous,...(v.companies??[]).flatMap(c=>c.lineage.map(t=>t.name))])
    for(let i=0;;i++){
      const base=names[((seed+i)>>>0)%names.length],generation=Math.floor(i/names.length)
      const name=generation?base+' '+(generation+1):base
      if(!used.has(name))return life.name=name
    }
  }
  // An officer is an existing soldier. Keep their name even if they
  // temporarily leave this company. A replacement in the slot starts fresh.
  deputy(troops:Infantry[]){
    const v=this.view
    if(!v)return
    const prior=v.lieutenant
    const veterans=troops.filter(u=>{
      if(u===this.bearer||!this.eligible(u)||u.guard||u.slot===this.hero.slot)return false
      if(companyOf(v,u)?.primary===false)return false
      const life=this.life(u)
      return life.sworn&&(life.tested||u.merit>=3||u.rescues>0||u.stands>0||u.merit>0&&(life.alongside??0)>=60)
    })
    const members=veterans.filter(u=>companyOf(v,u)?.primary)
    const pool=members.length?members:veterans
    const u=this.candidate(pool,pool.find(u=>u.slot===prior?.slot&&u.serial===prior.serial))
    if(!u)return
    const life=this.life(u)
    return {slot:u.slot,serial:u.serial,name:this.officerName(u),role:u.kind,merit:u.merit,rescues:u.rescues,frosthaven:life.frosthaven}
  }
  // Checkpoint history. Their fate from this point on belongs to combat.
  stageVeteran(u:Infantry,name:string){
    Object.assign(this.life(u),{name,frosthaven:true,sworn:true})
    this.view!.lieutenant=this.deputy([u])
    this.broken=true
  }
  inherit(u:Infantry,officer:Lieutenant,decision:FieldDecision,town?:number){
    const v=this.view
    if(!v?.fallen||v.carried||this.bearer||!this.eligible(u)||u.slot!==officer.slot||
      u.serial!==officer.serial||dist2(u,v.fallen)>155**2)return false
    const mentor=v.name
    this.promote(u,true)
    Object.assign(v.story.at(-1)!,{mentor,decision,town})
    return true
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
    const name=names[(seed+this.heir++*5)%names.length]
    v.name=v.companies?.length?this.officerName(u):this.life(u).name??name
    if(v.name===v.previous.at(-1))v.name=names[(names.indexOf(v.name)+1)%names.length]
    delete v.fallen
    delete v.lieutenant
    u.merit+=4
    u.inspiredUntil=this.now+160
    this.swear(u)
    this.spark(u,heir?'heir':'rise',v.first)
    if(heir)inheritCompany(this.b,v,u)
    // Inheriting the standard readies the horn, but never clears its cooldown.
    if(heir)this.b.game.asCaptain(u.captain??0,()=>{this.b.teams[0].horn=100})
  }
  lost(u:Infantry):void{
    if(this.visiting(u))return this.b.game.asCaptain(u.captain!,()=>this.b.journey!.legion.lost(u))
    const v=this.view
    if(!v || u.side)return
    const service=this.service.get(u)
    const former=leaveCompany(this.b,v,u,service?.serial===u.serial?service.name:undefined)
    if(former)this.life(u).former=former
    if(v.members.includes(u.slot))v.members=v.members.filter(s=>s!==u.slot)
    if(v.lieutenant?.slot===u.slot&&v.lieutenant.serial===u.serial)delete v.lieutenant
    if(this.bearer!==u || this.serial!==u.serial)return
    this.dropBanner(u)
  }
  private dropBanner(u:Vec){
    const v=this.view!
    v.captain=-1
    v.previous.push(v.name)
    if(v.previous.length>6)v.previous.shift()
    // Dead slots disappear from both company lists and can be reused.
    v.fallen={...at(u),at:this.now,seat:this.b.game.partner?this.b.game.seatId:undefined}
    this.spark(u,'fall')
    this.bearer=undefined
  }
  private succession(){
    const v=this.view!,flag=v.fallen!,age=this.now-flag.at
    const h=this.carrier??(this.b.realms?this.hero:this.b.game.nearestHero(0,flag))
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
    const nearby=this.nearby(flag,v.carried?210:155).filter(u=>companyOf(v,u)?.primary!==false)
    const veterans=nearby.filter(u=>companyOf(v,u)?.primary)
    const row=veterans.length?veterans:nearby
    const heir=this.candidate(row,row.find(u=>u.slot===v.lieutenant?.slot&&u.serial===v.lieutenant.serial))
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
    const a=this.b.journey!.legionFor(u).brace.get(u)
    return !u.side && a?.serial===u.serial && a.until>this.now
  }
  defend(u:Infantry,damage:number,from:Vec):number{
    if(this.visiting(u))return this.b.game.asCaptain(u.captain!,()=>this.b.journey!.legion.defend(u,damage,from))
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
    this.fieldService()
    const v=this.view
    if(!v)return
    if(this.pulse)this.echoes(this.pulse)
    while(v.sparks.length && this.now-v.sparks[0].at>180)v.sparks.shift()
    if(this.now%6)return
    advanceCompanies(this.b,v)
    advanceMemorials(this.b,v)
    if(this.bearer&&this.bearer.serial!==this.serial){
      const fallen=v.companies?.find(c=>c.primary)?.fallen
      this.dropBanner(fallen??this.bearer)
    }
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
      const rank=this.nearby(c,243,c.group)
      for(const u of rank)if(u!==c){
        const record=this.life(u)
        record.alongside=(record.alongside??0)+1
      }
      // A mission has one chain of command. Never announce another
      // lieutenant mid-operation after the first one took the banner.
      const rival=this.b.journey!.conquest?.rival,order=rival?.siege?.active??rival?.raid
      const prior=v.lieutenant,deputy=prior&&this.roster[prior.slot]
      if(order&&order.slot===c.slot&&order.serial===c.serial)v.lieutenant=order.lieutenant
      else if(!prior||!deputy||deputy.serial!==prior.serial||!this.eligible(deputy)||deputy.group!==c.group)
        v.lieutenant=this.deputy(rank)
      this.teach(c)
    }
  }
}
