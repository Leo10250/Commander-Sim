import type { Basin } from './basin'
import type { Mob } from './content'
import type { Frontier, FrontierWagon, Traveller } from './frontier'
import { dist2, facing, FIELD, clamp, type Side, type Vec } from './model'
import { stream } from './atlas'
import { Fellowship } from './fellowship'
import { linkRoad, roadAhead, roadLength, roadPoint } from './kingsRoad'

const adventurers=['Yrsa','Sable','Rook','Kesh','Fenn','Orla','Vale','Ilya']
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
  private plunder=0
  private heardDrums=false
  private fellowship:Fellowship
  rescued=false
  constructor(private b:Basin,private frontier:Frontier,private flight:FrontierWagon) {
    this.roll=stream(b.worldSeed^0x785c02)
    const {towns,view}=frontier
    view.folk=this.folk
    this.fellowship=new Fellowship(b,view)
    const road=linkRoad(flight.from,flight.to),length=roadLength(flight.from,flight.to)
    const back=(n:number)=>length?roadPoint(road,length-309-n):around(flight,flight.dir+Math.PI,n)
    const p=back(92),h=b.game.heroes[0],bearing=facing(flight,p)
    const edge=(q:Vec)=>Math.min(q.x,q.y,FIELD.width-q.x,FIELD.height-q.y)
    const left=around(p,bearing+Math.PI/2,94),right=around(p,bearing-Math.PI/2,94)
    Object.assign(h,edge(left)>edge(right)?left:right)
    h.dir=facing(h,p)
    h.invuln=2
    for(const [i,name] of ['Aldric','Mara'].entries()){
      const u=this.actor('guard',around(p,bearing+(i?.5:-.5)*Math.PI,35),flight.from,name)
      u.dir=bearing
      this.escort.push(u)
    }
    for(let i=0;i<3;i++){
      const from=back(206+i*53)
      const m=b.wild.roamer('invader',around(from,bearing+Math.PI/2,[-43,32,2][i]),i===2?172:122)
      m.dir=flight.dir
      this.band.push(m)
    }
    view.escape={wagon:flight,foes:this.band.map(m=>m.id)}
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
  private skirmish() {
    const {b,frontier:f,flight:w}=this
    const h=b.game.heroes[0],tick=b.game.tick
    const guards=this.escort.filter(g=>g.hp>0)
    let thief=false
    for(const [i,m] of this.band.entries()){
      if(!b.wild.free(m))continue
      const guard=guards.length?guards[i%guards.length]:undefined
      const rival=b.game.heroes[1]
      const hero=h.hp && dist2(h,m)<99**2?h:rival.hp && dist2(rival,m)<99**2?rival:undefined
      const mark=hero??guard??w
      m.dir=facing(m,mark)
      if(dist2(mark,m)>54**2||b.wild.sheltered(m,mark))walk(m,b.navigation.roam(m,mark),10)
      else if(!guard && !hero)thief=true
      else if((tick/6+i*4)%14===0){
        m.hit=.17
        if(hero)b.game.hitHero(hero,m,23,4)
        else if(guard)guard.hp=Math.max(0,guard.hp-13)
      }
    }
    if(thief)this.plunder++
    const escaped=this.band.every(m=>!m.hp)
    if(!escaped && this.plunder<24)return
    delete f.view.escape
    w.stopped=false
    const helped=this.band.some(m=>this.helped.get(m)?.side===0)
    if(!escaped){
      // The pursuers carry stolen stores home. Surviving households set
      // off again once the looters have taken their prize.
      w.load=Math.max(1,w.load-2)
      if(b.survey[0].live(w))f.view.news={at:tick,type:'spoils'}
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
  private roam(u:Traveller){
    const {b,frontier:f}=this
    const t=f.towns[u.home],tick=b.game.tick,goal=this.goal.get(u.id)
    if(goal!==undefined && goal<0){
      const lead=this.folk.find(p=>p.hp && p.id===-goal)
      if(lead){u.moving=walk(u,around(lead,u.id*2.4,43),13);return}
      this.goal.delete(u.id)
    }
    if(u.role==='wanderer'){
      const dest=f.towns[goal??u.home]
      if(dist2(u,dest)<92**2){
        const options=f.roads.filter(pair=>pair.includes(dest.id)).map(([i,j])=>i===dest.id?j:i)
        const forward=options.filter(id=>id!==u.home)
        u.home=dest.id
        this.goal.set(u.id,forward.length?forward[Math.floor(this.roll()*forward.length)]:options[0]??dest.id)
        u.hp=Math.min(u.max,u.hp+65)
      }
      const gaps=b.journey?.walking?.breaches
      const path=roadAhead(u,dest,gaps,u.home)
      u.moving=walk(u,b.navigation.roam(u,path??dest),10)
    }else if(u.role==='guard'){
      // Remain between the orcs and the families.
      u.moving=walk(u,around(this.flight,this.flight.dir+Math.PI+.4*(u.id%2?1:-1),77),8)
    }else{
      u.side=t.owner
      const cycle=tick/310+u.id*2.4
      const patrol=around(t,cycle,u.role==='rider'?208:105)
      u.moving=walk(u,patrol,u.role==='rider'?13:8)
      if(!t.danger && tick%60===0)u.hp=Math.min(u.max,u.hp+6)
    }
  }
  private fight(u:Traveller){
    const {b}=this, tick=b.game.tick
    const guard=u.role==='guard', roving=u.role==='wanderer'
    let d=(roving?295:guard?205:230)**2,mark:Mob|undefined
    for(const m of guard?this.band:b.creatures) {
      if(!m.hp)continue
      const r=dist2(m,u)
      if(r<d){d=r;mark=m}
    }
    if(!mark){this.roam(u);return}
    u.dir=facing(u,mark)
    if(d>53**2||b.wild.sheltered(mark,u))u.moving=walk(u,b.navigation.roam(u,mark),roving?15:10)
    else if(tick-u.hit>=(roving?39:guard?72:60)){
      u.hit=tick;u.target={x:mark.x,y:mark.y}
      b.wild.clash(mark,roving?31:guard?10:13)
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
    if(f.view.escape)this.skirmish()
    else for(const m of this.band)if(b.wild.free(m)){
      const to=f.towns.filter(t=>t.orcs).sort((a,c)=>dist2(a,m)-dist2(c,m))[0]
      if(!to || dist2(to,m)<90**2){if(to)to.prosperity+=24;m.hp=0}
      else walk(m,b.navigation.roam(m,to),13)
    }
    for(const u of this.folk)if(u.hp && !this.muster(u)){
      u.moving=false
      if(tick-u.hit>20)delete u.target
      this.fight(u)
      b.constrain(u,u.side===1?1:0)
    }
    this.fellowship.advance()
    for(const [m,{side,elite}] of this.helped){
      if(this.band.includes(m)){
        if(!f.view.escape)this.helped.delete(m)
        continue
      }
      if(m.hp && b.creatures.includes(m))continue
      this.helped.delete(m)
      if(side!==0 || m.hp || !b.game.heroes[0].hp || dist2(m,b.game.heroes[0])>380**2)continue
      this.fellowship.victory(m,elite)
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
