import type { Basin } from './basin'
import type { Infantry } from './army'
import { enemyKingdom } from './kingdomCombat'
import { TYPES, type Mob } from './content'
import type { Frontier, FrontierTown, FrontierWagon, Traveller } from './frontier'
import { dist2, facing, FIELD, MID, clamp, type Fighter, type Side, type Vec } from './model'
import { wildPlaces } from './wilderness'
import { stream } from './atlas'
import { Fellowship } from './fellowship'
import { linkRoad, roadAhead, roadLength, roadPoint } from './kingsRoad'
import { streetWaypoint } from './starStreet'

const adventurers=['Yrsa','Sable','Rook','Kesh','Fenn','Orla','Vale','Ilya']
export type Rescue = Vec & {
  phase:'scout'|'ambush'|'escort'|'waiting'|'company'|'missed'
  scout:number
  foes:number[]
  names:string[]
  joined?:number
}
export const GREETING_RADIUS=166
const INVITATION_TIME=15*60
const around=(p:Vec,a:number,n:number)=>({
  x:clamp(p.x+Math.cos(a)*n,58,FIELD.width-58),
  y:clamp(p.y+Math.sin(a)*n,58,FIELD.height-58),
})
const walk=(p:Vec & {dir:number},to:Vec,amount:number)=>{
  p.dir=facing(p,to)
  const step=Math.min(amount,Math.sqrt(dist2(p,to)))
  p.x+=Math.cos(p.dir)*step
  p.y+=Math.sin(p.dir)*step
  return step>1
}

// A guard is a person on the road until they take a commander's colours.
// The combatants and their wagon exist independently of the player's camera.
export class Roadfolk {
  private roll:()=>number
  private band:Mob[]=[]
  private escort:Traveller[]=[]
  private folk:Traveller[]=[]
  private next=0
  private goal=new Map<number,number>()
  private helped=new Map<Mob,{side:Side,elite:boolean}>()
  private partners=new WeakMap<Mob,{person:Traveller;at:number}>()
  private plunder=0
  private heardDrums=false
  readonly fellowship:Fellowship
  private scout?:Mob
  rescued=false
  constructor(private b:Basin,private frontier:Frontier,private flight:FrontierWagon,along:number) {
    this.roll=stream(b.worldSeed^0x785c02)
    const {towns,view}=frontier
    view.folk=this.folk
    this.fellowship=new Fellowship(b,view)
    const road=linkRoad(flight.from,flight.to),length=roadLength(flight.from,flight.to)
    const back=(n:number)=>length?roadPoint(road,along-n):around(flight,flight.dir+Math.PI,n)
    const p=back(92),h=b.game.heroes[0],bearing=facing(flight,p)
    const edge=(q:Vec)=>Math.min(q.x,q.y,FIELD.width-q.x,FIELD.height-q.y)
    const left=around(p,bearing+Math.PI/2,94),right=around(p,bearing-Math.PI/2,94)
    Object.assign(h,edge(left)>edge(right)?left:right)
    h.dir=facing(h,p)
    h.invuln=b.journey?.opening ? .5 : 2
    for(const [i,name] of ['Aldric','Mara'].entries()){
      const u=this.actor('guard',around(p,bearing+(i?.5:-.5)*Math.PI,35),flight.from,name)
      u.dir=bearing
      this.escort.push(u)
    }
    for(let i=0;i<3;i++){
      const from=back(206+i*53)
      const hp=b.journey?.opening?(i===2?205:135):(i===2?172:122)
      const m=b.wild.roamer('invader',around(from,bearing+Math.PI/2,[-43,32,2][i]),hp)
      m.dir=flight.dir
      this.band.push(m)
    }
    view.escape={wagon:flight,foes:this.band.map(m=>m.id)}
    if(b.journey?.opening){
      // Approach from a clear stretch away from the town and its defenders.
      // The outrider is the player's fight. His column is still on the road.
      const avoid=[...wildPlaces(),...towns,...this.band]
      let best=-Infinity
      for(let i=0;i<24;i++){
        const a=bearing+Math.PI*(.5+i/12)
        const start=around(flight,a,890), mid=around(flight,a,665)
        if((start.x-MID.x)*Math.sign(flight.x-MID.x)<155)continue
        const score=Math.min(edge(start)+220,Math.sqrt(dist2(start,flight)),
          ...avoid.map(q=>Math.min(Math.sqrt(dist2(start,q)),Math.sqrt(dist2(mid,q))+100)))
        if(score>best){best=score;Object.assign(h,start)}
      }
      h.dir=facing(h,flight)
      this.scout=b.wild.roamer('invader',around(h,h.dir,222),190)
      this.scout.dir=facing(this.scout,h)
      view.rescue={phase:'scout',x:this.scout.x,y:this.scout.y,scout:this.scout.id,foes:view.escape.foes,names:[]}
    }
    const routes=frontier.roads.filter(([i,j])=>i!==flight.from && j!==flight.from)
    for(const town of towns) {
      if(town.site<0)continue
      for(let i=0;i<2+town.rank;i++){
        const u=this.actor(i===0?'rider':'warden',around(town,i*2.4,92),town.id,'')
        u.side=town.owner
      }
    }
    // Independent swords cross the same frontier. One is already riding
    // toward the smoke. Another might win a fight before we ever meet.
    const start=Math.floor(this.roll()*adventurers.length)
    for(let i=0;i<6;i++) {
      const [a,c]=routes[(i+start)%routes.length]
      const at=i===0?1:a, dest=i===0?flight.from:c
      const p=towns[at],k=i===0?0:.28+.44*this.roll()
      const path=linkRoad(at,dest)
      const origin=path.length?roadPoint(path,k*roadLength(at,dest)!):p
      const u=this.actor('wanderer',origin,at,adventurers[(start+i)%adventurers.length])
      this.goal.set(u.id,dest)
    }
  }

  private actor(role:Traveller['role'],p:Vec,home:number,name:string){
    const hp=role==='wanderer'?365:role==='guard'?185:role==='rider'?155:120
    const u:Traveller={id:++this.next,x:p.x,y:p.y,role,name,side:-1,hp,max:hp,dir:0,moving:false,hit:-99,home}
    this.folk.push(u)
    return u
  }
  // These wardens defend their own gate even when the party rides away.
  // They never consume an army slot or become a detachment on recall.
  postWardens(t:FrontierTown,p:Vec,limit=2,hp=225){
    const watch=this.folk.filter(u=>u.posted&&u.home===t.id&&u.hp)
    for(const u of watch)if(u.max<hp){
      u.hp+=hp-u.max
      u.max=hp
    }
    const count=watch.length
    for(let i=count;i<limit;i++){
      const guard=this.actor('warden',around(p,i*2*Math.PI/limit,limit>2?38:24),t.id,'')
      guard.posted=true
      guard.side=0
      guard.hp=guard.max=hp
    }
    return Math.max(0,limit-count)
  }
  cache(_p:Vec) {
    return this.fellowship.cache()
  }
  aid(m:Mob,side:Side) {
    // A dead drummer and a dropped Crown lose their owner's id by the
    // time we settle the fight. Remember who faced them while still alive.
    const elite=m.id===this.frontier.horde?.drum || m.id===this.b.journey?.regalia.mob ||
      ['chief','colossus','drake','overlord','saucer','caller'].includes(m.kind)
    this.helped.set(m,{side,elite})
  }
  // The offer is attached to the actual surviving guards. Waiting to
  // accept it never gives the player their attacks or healing for free.
  acceptEscort(){
    const {b,frontier:f}=this,h=b.game.heroes[0],r=f.view.rescue
    if(!r||r.phase!=='waiting'||!h.hp||h.back||h.slot!==-1||b.journey?.dragon.mounted||
        b.journey?.walking.aboard||b.journey?.harvest.flight!==undefined||dist2(h,r)>GREETING_RADIUS**2)return false
    const joined:string[]=[]
    for(const u of this.escort)if(u.hp&&this.fellowship.enlist(u,u.name)){
      joined.push(u.name)
      u.hp=0
    }
    if(!joined.length)return false
    r.names=joined
    r.phase='company'
    r.joined=b.game.tick
    f.view.news={at:b.game.tick,type:'escort',name:joined.join(' + '),town:this.flight.to}
    b.journey!.report({kind:'guards', names:[...joined], gain:b.deeds?0:16})
    b.earn(h,16,'rescue')
    b.game.signal(h,'company')
    return true
  }
  // A shared kill makes an introduction. A passing traveller is still
  // independent until the hero approaches and invites that particular person.
  invite(actor:number){
    const b=this.b, j=b.journey, h=b.game.heroes[0]
    const u=this.folk.find(q=>q.id===actor)
    if(!j?.opening || !h.hp || h.back || h.slot!==-1 || j.dragon.mounted || j.walking.aboard ||
      j.harvest.flight!==undefined || !u?.hp || u.role!=='wanderer' ||
      (u.inviteUntil??0)<=b.game.tick || dist2(h,u)>GREETING_RADIUS**2)return false
    if(!this.fellowship.enlist(u,u.name))return false
    u.hp=0
    delete u.inviteUntil
    this.frontier.view.news={at:b.game.tick,type:'friend',name:u.name}
    j.report({kind:'ally', name:u.name})
    b.game.signal(u,'company')
    return true
  }
  private approach(r:Rescue){
    const scout=this.scout!,b=this.b,w=this.flight,h=b.game.nearestHero(0,w)
    if(r.phase==='scout'){
      r.x=scout.x;r.y=scout.y
      if(!scout.hp || dist2(h,w)<310**2 || this.band.some(m=>m.hp<m.max) || b.game.tick>=5400){
        r.phase='ambush'
        if(scout.hp){this.band.push(scout);r.foes.push(scout.id)}
        this.helped.delete(scout)
      } else {
        const target=b.game.nearestHero(0,scout)
        if(target.hp && b.wild.free(scout) && (dist2(target,scout)<174**2 || scout.hp<scout.max)){
          scout.dir=facing(scout,target)
          if(dist2(target,scout)>52**2||b.wild.sheltered(scout,target))walk(scout,b.navigation.roam(scout,target),12)
          else if(b.game.tick%72===0){scout.hit=.2;b.game.hitHero(target,scout,32,4)}
        }
        return
      }
    }
    if(r.phase==='ambush'){
      const target=this.band.filter(m=>m.hp).sort((a,c)=>dist2(h,a)-dist2(h,c))[0]??w
      r.x=target.x;r.y=target.y
      this.skirmish()
    }
    if(r.phase==='escort'||r.phase==='waiting'){
      const town=this.frontier.towns[w.to]
      r.x=w.x;r.y=w.y
      if(!this.frontier.wagons.includes(w)){
        r.x=town.x;r.y=town.y
        r.phase='waiting'
      }
      for(const [i,u] of this.escort.entries())if(u.hp){
        u.moving=this.walker(u,around(r,i?0:Math.PI,52),17)
        b.constrain(u,0)
      }
    }
  }
  private skirmish() {
    const {b,frontier:f,flight:w}=this
    const h=b.game.nearestHero(0,w),tick=b.game.tick
    const guards=this.escort.filter(g=>g.hp>0)
    let thief=false
    for(const [i,m] of this.band.entries()){
      if(!b.wild.free(m))continue
      const guard=guards.length?guards[i%guards.length]:undefined
      const rival=b.game.heroes[1]
      const defender=b.game.nearestHero(0,m)
      const hero=defender.hp && dist2(defender,m)<99**2?defender:rival.hp && dist2(rival,m)<99**2?rival:undefined
      const mark=hero??guard??w
      m.dir=facing(m,mark)
      if(dist2(mark,m)>54**2||b.wild.sheltered(m,mark))walk(m,b.navigation.roam(m,mark),10)
      else if(!guard && !hero)thief=true
      else if((tick/6+i*4)%14===0){
        m.hit=.17
        if(hero)b.game.hitHero(hero,m,f.view.rescue?32:23,4)
        else if(guard)guard.hp=Math.max(0,guard.hp-13)
      }
    }
    if(thief)this.plunder++
    const escaped=this.band.every(m=>!m.hp)
    if(!escaped && this.plunder<24)return
    delete f.view.escape
    w.stopped=false
    const helped=this.band.some(m=>this.helped.get(m)?.side===0)
    const r=f.view.rescue
    if(r)r.phase='missed'
    if(!escaped){
      // The pursuers carry stolen stores home. Surviving households set
      // off again once the looters have taken their prize.
      w.load=Math.max(1,w.load-2)
      if(b.survey[0].live(w))f.view.news={at:tick,type:'spoils'}
    }else if(r&&helped&&guards.length){
      r.phase='escort'
      r.names=guards.map(u=>u.name)
      b.deeds?.achieve('roadRescue',0)
      this.rescued=true
    }else if(helped && guards.length && h.hp && dist2(h,w)<550**2){
      this.rescued=true
      const joined:string[]=[]
      for(const u of guards)if(this.fellowship.enlist(u,u.name)){
        joined.push(u.name);u.hp=0
      }
      if(joined.length)f.view.news={at:tick,type:'escort',name:joined.join(' + '),town:w.to}
    }else{
      // An independent victor keeps the escort. They can be met again.
      const rescuer=this.folk.find(u=>u.hp && u.role==='wanderer' && dist2(w,u)<390**2)
      for(const u of guards){
        u.role='rider'
        u.home=w.to
        if(rescuer)this.goal.set(u.id,-rescuer.id)
      }
      if(b.survey[0].live(w))f.view.news={at:tick,type:'fell',name:rescuer?.name}
    }
    for(const m of this.band)this.helped.delete(m)
  }
  // The local street replaces wilderness navigation at the city edge.
  // Escorts, wandering merchants and defenders all need the same gate
  // steering when a moving target takes them off the surveyed road.
  private walker(u:Traveller,goal:Vec,step:number,roam=false){
    const b=this.b
    const street=b.starAge?.works?streetWaypoint(b.starAge,u,goal):undefined
    return walk(u,street??(roam?b.navigation.roam(u,goal):goal),step)
  }
  private roam(u:Traveller){
    const {b,frontier:f}=this
    const t=f.towns[u.home],tick=b.game.tick,goal=this.goal.get(u.id)
    if(goal!==undefined && goal<0){
      const lead=this.folk.find(p=>p.hp && p.id===-goal)
      if(lead){u.moving=this.walker(u,around(lead,u.id*2.4,43),13);return}
      this.goal.delete(u.id)
    }
    if(u.role==='wanderer'){
      if(u.inviteUntil){
        const h=b.game.nearestHero(0,u)
        if(h.hp && dist2(u,h)<380**2){
          u.dir=facing(u,h)
          if(dist2(u,h)>82**2)u.moving=this.walker(u,h,10,true)
        }
        return
      }
      const dest=f.towns[goal??u.home]
      if(dist2(u,dest)<92**2){
        const options=f.roads.filter(pair=>pair.includes(dest.id)).map(([i,j])=>i===dest.id?j:i)
        const forward=options.filter(id=>id!==u.home)
        u.home=dest.id
        this.goal.set(u.id,forward.length?forward[Math.floor(this.roll()*forward.length)]:options[0]??dest.id)
        u.hp=Math.min(u.max,u.hp+65)
      }
      const gaps=b.journey?.walking?.breaches
      const path=roadAhead(u,dest,gaps,u.home,b.starAge)
      u.moving=this.walker(u,path??dest,10,true)
    }else if(u.role==='guard'){
      // Remain between the orcs and the families.
      u.moving=this.walker(u,around(this.flight,this.flight.dir+Math.PI+.4*(u.id%2?1:-1),77),8)
    }else{
      u.side=t.owner
      const cycle=tick/310+u.id*2.4
      const patrol=around(t,cycle,u.posted?73:u.role==='rider'?208:105)
      u.moving=this.walker(u,patrol,u.role==='rider'?13:8)
      if(!t.danger && tick%60===0)u.hp=Math.min(u.max,u.hp+6)
    }
  }
  private defend(u:Traveller){
    const b=this.b,t=this.frontier.towns[u.home],rival=enemyKingdom(b,t)
    let enemy:Infantry|Fighter|undefined,distance=300**2
    const consider=(p:Infantry|Fighter)=>{
      if(!p.hp||dist2(p,t)>242**2||dist2(p,u)>=distance||b.fight.blocked(u,p,0))return
      if('formation' in p&&(p.captive||p.recovering||TYPES[p.kind].air))return
      enemy=p
      distance=dist2(p,u)
    }
    consider(b.game.heroes[1])
    if(rival!==undefined)consider(b.game.captain(rival))
    b.game.army.nearby(t,242,p=>{
      if(p.side||rival!==undefined&&p.captain===rival)consider(p)
    },rival===undefined?1:undefined)
    if(!enemy)return false
    const target=enemy
    u.dir=facing(u,target)
    if(distance>155**2){
      u.moving=this.walker(u,around(t,facing(t,target),92),12,true)
    }else if(b.game.tick-u.hit>=66){
      u.hit=b.game.tick
      u.target={x:target.x,y:target.y}
      b.fight.tracer('arrow',0,u,target)
      if('formation' in target)b.fight.hurt(target,13,u)
      else b.game.hitHero(target,u,21,3,'projectile')
    }
    return true
  }
  private fight(u:Traveller){
    if(u.posted&&this.defend(u))return
    const {b}=this, tick=b.game.tick
    const guard=u.role==='guard', roving=u.role==='wanderer'
    const raids=u.side!==0&&b.journey?.nations.princes.view.raids
    let d=(roving?295:guard?205:230)**2,mark:Mob|undefined
    for(const m of guard?this.band:b.creatures) {
      if(!m.hp)continue
      // Independent patrols witness robberies without hunting the messenger.
      if(raids&&raids.some(r=>r.witness===m.id||r.guards.includes(m.id)))continue
      if(this.frontier.view.rescue?.phase==='scout' && (this.band.includes(m)||this.scout===m))continue
      if(u.posted&&(m.undead?.ally||m.militia?.friendly||dist2(m,this.frontier.towns[u.home])>205**2))continue
      const r=dist2(m,u)
      if(r<d){d=r;mark=m}
    }
    if(!mark){this.roam(u);return}
    u.dir=facing(u,mark)
    if(d>53**2||b.wild.sheltered(mark,u))u.moving=this.walker(u,mark,roving?15:10,true)
    else if(tick-u.hit>=(roving?39:guard?72:60)){
      u.hit=tick;u.target={x:mark.x,y:mark.y}
      const hp=mark.hp
      b.wild.clash(mark,roving?31:u.posted?26:guard?10:13)
      if(roving&&b.journey?.opening&&mark.hp<hp)this.partners.set(mark,{person:u,at:tick})
      // Wild animals and sentries have no human army target on this road.
      if(mark.hp && mark.id!==b.frontier?.horde?.view.mountain && !this.band.includes(mark) && mark.kind!=='invader' && mark.kind!=='chief')
        u.hp=Math.max(0,u.hp-(mark.kind==='drake'?81:16))
    }
  }
  // Independent orchard and forge patrols let lone travelers pass. When an
  // army tries to raise its banner they become ordinary, targetable guards.
  private muster(u:Traveller) {
    if(u.name || u.side!==-1)return false
    const t=this.frontier.towns[u.home],site=this.b.sites[t.site]
    if(t.owner!==-1 || t.orcs || !site?.progress || site.raising===-1)return false
    this.b.journey!.stand.raise(t,false,this.b.game.heroes[site.raising])
    u.hp=0
    return true
  }
  advance(){
    const {b,frontier:f}=this,tick=b.game.tick
    const r=f.view.rescue
    const previous=r?.phase
    if(r&&r.phase!=='missed'&&r.phase!=='company')this.approach(r)
    else if(f.view.escape)this.skirmish()
    else for(const m of this.band)if(b.wild.free(m)){
      const to=f.towns.filter(t=>t.orcs).sort((a,c)=>dist2(a,m)-dist2(c,m))[0]
      if(!to || dist2(to,m)<90**2){if(to)to.prosperity+=24;m.hp=0}
      else walk(m,b.navigation.roam(m,to),13)
    }
    for(const u of this.folk)if(u.hp && !this.muster(u)){
      if(r&&(r.phase==='escort'||r.phase==='waiting')&&this.escort.includes(u))continue
      if(u.posted&&f.towns[u.home].owner!==0){u.hp=0;continue}
      if(u.inviteUntil && tick>=u.inviteUntil)delete u.inviteUntil
      u.moving=false
      if(tick-u.hit>20)delete u.target
      this.fight(u)
      b.constrain(u,u.side===1?1:0)
    }
    this.fellowship.advance()
    if(r&&(r.phase==='escort'||r.phase==='waiting')){
      r.names=this.escort.filter(u=>u.hp).map(u=>u.name)
      if(!r.names.length)r.phase='missed'
    }
    if(r?.phase==='missed' && previous!=='missed'&&!b.journey!.founded)b.journey!.report({kind:'missed'})
    for(const [m,{side,elite}] of this.helped){
      if(this.band.includes(m)||m===this.scout){
        if(!f.view.escape)this.helped.delete(m)
        continue
      }
      if(m.hp && b.creatures.includes(m))continue
      this.helped.delete(m)
      const hero=b.game.nearestHero(0,m)
      if(side!==0 || m.hp || !hero.hp || dist2(m,hero)>380**2)continue
      this.fellowship.victory(m,elite)
      if(b.journey?.opening){
        if(r?.phase!=='company' && b.journey.seat<0)continue
        const helped=this.partners.get(m)
        if(helped?.person.hp && tick-helped.at<INVITATION_TIME && dist2(m,helped.person)<260**2)
          helped.person.inviteUntil=tick+INVITATION_TIME
        continue
      }
      const ally=this.folk.find(u=>u.hp && u.role==='wanderer' && dist2(m,u)<260**2)
      if(ally && this.fellowship.enlist(ally,ally.name)){
        ally.hp=0
        for(const rider of this.folk)if(rider.hp && this.goal.get(rider.id)===-ally.id &&
          dist2(rider,ally)<200**2 && this.fellowship.enlist(rider,rider.name))rider.hp=0
        f.view.news={at:tick,type:'friend',name:ally.name}
      }
    }
    const army=f.view.horde
    if(this.heardDrums && !army?.drum && army?.mountain){
      const mountain=b.creatures.find(m=>m.id===army.mountain)
      if(mountain && b.survey[0].live(mountain))f.view.news={at:tick,type:'retreat'}
    }
    this.heardDrums=!!army?.drum
    for(let i=this.folk.length-1;i>=0;i--)if(!this.folk[i].hp)this.folk.splice(i,1)
    if(tick%60===0){
      for(const t of f.towns)if(t.scorched && !t.danger && (t.owner!==-1 || tick>5400))t.scorched=false
    }
  }
}
