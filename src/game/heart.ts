import type {Basin} from './basin'
import type {Kind,Owner} from './content'
import type {FrontierTown,FrontierWagon} from './frontier'
import {linkRoad,roadPoint,trunk} from './kingsRoad'
import {BANK,inWoods} from './atlas'
import {obstaclesNear} from './landscape'
import {dist2,FIELD,MID,type Vec} from './model'
import {WolfCrown,type WolfView} from './wolfCrown'
import {EmberCrown,type EmberView} from './emberCrown'
import {OrchardCrown,type OrchardView} from './orchardCrown'
import {Court,crafts,type CourtView} from './court'
import type {Good} from './wealth'

export const heartStarts=['assembly','wolf','ember','refuge','lantern','pilgrim','hunt','skycall','sanctuary','pupil','exile','rival'] as const
export type HeartTrial=typeof heartStarts[number]
export const heartTrial=(id:string|null):id is HeartTrial=>heartStarts.some(x=>x===id)
export type Hearth=Vec & {
  town:number;kind:Kind;owner:Owner;born:number;level:number;name:string;deeds:number;capital:boolean
  path:Vec[];mentor?:string;student?:string;trained?:number
}
export type Delegate=Vec & {kind:Kind;at:number}
export type Artisan=Vec & {name:string;from:number;to:number;at:number;kind:Kind|'glass';mentor?:string;stranded?:number}
export type HeartView={
  homes:Hearth[];delegates:Delegate[];wolves:WolfView;dragons:EmberView;gardens:OrchardView
  court:CourtView;trial?:HeartTrial;travelers:Artisan[];fletchers:{town:number;name:string;at:number}[]
  coronation?:{kind:Kind;at:number;town:number};rival:Kind
}
const main:Kind[]=['wolfRider','fireDrake','healer']
const royal:Kind[]=[...main,'pike','armored','fireBow','spellblade','demolisher','orcHunter']
const names=['Suri','Dune','Nara','Rue','Tarin','Kiri','Bran','Yuna','Orrin','Isla','Wren','Roan','Cora','Eda','Perrin','Rook','Nell','Tess','Jori','Ravi','Enna','Hale','Vega','Bela','Gale','Kite','Val','Linn','Runa','Piper','Bao','Ivo']
export function chosen(people:Delegate[],h:Vec){
  let nearest=people[0],r=Infinity
  for(const person of people){
    const d=dist2(h,person)
    if(d<r){nearest=person;r=d}
  }
  return nearest
}
const point=(p:Vec)=>({x:p.x,y:p.y})

// A short branch from a real gate. Prefer the edge of a wood for the
// lodge, a high site for the roost and the busiest approach for the garden.
function outskirts(t:FrontierTown,kind:Kind,b:Basin,homes:Hearth[]){
  const f=b.frontier!,choices:{door:Vec;path:Vec[];cost:number}[]=[]
  for(const link of f.roads){
    if(!link.includes(t.id))continue
    const other=link.find(id=>id!==t.id)!
    const line=linkRoad(t.id,other)
    if(!line.length)continue
    const at=t.wild<0?278:231
    const p=roadPoint(line,at)
    for(const d of [-1,1]){
      const door={x:Math.round(p.x-d*123*Math.sin(p.dir)),y:Math.round(p.y+d*123*Math.cos(p.dir))}
      const crowded=homes.some(h=>dist2(h,door)<235**2)
      const cost=(crowded?3000:0)+(Math.abs(door.x-MID.x)<BANK+135?9000:0)+
        (door.x<125||door.y<195||door.y>FIELD.height-90||door.x>FIELD.width-125?4000:0)+
        obstaclesNear(door,92).length*100+(dist2(door,t)<210**2?750:0)+
        (kind==='wolfRider'&&!inWoods(door)?35:0)+(kind==='fireDrake'?(door.y-t.y)*.12:0)+
        (t.owner===0&&t.id===b.journey?.seat&&b.journey.heart.coronation?.at===b.game.tick?
          Math.sqrt(dist2(door,b.game.heroes[0]))*.35:0)-
        (kind==='healer'?f.towns[other].visits:0)
      choices.push({door,cost,path:[point(p),{x:(p.x+door.x)/2,y:(p.y+door.y)/2+17},door]})
    }
  }
  const best=choices.sort((a,c)=>a.cost-c.cost)[0]
  if(best&&best.cost<3000)return best
  const door={x:t.x+(t.x<MID.x?-230:230),y:t.y+160}
  return {door,path:[point(t),door]}
}

export class Heart {
  readonly view:HeartView
  readonly wolves:WolfCrown
  readonly dragons:EmberCrown
  readonly gardens:OrchardCrown
  readonly court:Court
  private aboard=new Map<FrontierWagon,Artisan>()
  private used=new Set<string>()
  private taught=new WeakMap<Hearth,number>()
  private passenger?:Artisan
  private assembly=-1
  private opened=new Map<number,number>()
  constructor(private b:Basin){
    this.wolves=new WolfCrown(b)
    this.dragons=new EmberCrown(b)
    this.gardens=new OrchardCrown(b)
    this.court=new Court(b)
    this.view={homes:[],delegates:[],travelers:[],fletchers:[],wolves:this.wolves.view,dragons:this.dragons.view,
      gardens:this.gardens.view,court:this.court.view,rival:royal[b.worldSeed%royal.length]}
  }
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  private get f(){return this.b.frontier!}
  private get stores(){return this.j.nations.view.stores}
  private name(id:number,first?:string){
    let n=first??names[(id+this.b.worldSeed)%names.length]
    for(let i=0;this.used.has(n);i++){
      const generation=Math.floor(i/names.length)+1
      n=names[(id+i)%names.length]+(generation>1?' '+generation:'')
    }
    this.used.add(n)
    return n
  }
  needs(town:number,good:Good){
    return this.view.homes.some(h=>h.town===town&&
      (h.kind==='wolfRider'?good==='steel':h.kind==='healer'?good==='fruit':
        h.kind==='fireDrake'?good==='timber'||good==='steel':crafts[h.kind]?.good===good))
  }
  dawn(){
    const towns=this.f.towns,rival=towns.find(t=>t.owner===1)
    if(!rival)return
    const kind=this.view.rival
    this.build(rival,kind,true,2)
    // Another free town has its own older tradition. Leave Ashwick's
    // opening rescue and the road to the first pledge to the adventurer.
    const free=towns.filter(t=>t.id>1&&t.owner===-1&&!t.orcs&&t.wild>=0)
      .sort((a,c)=>Number(c.x>MID.x)-Number(a.x>MID.x)||c.rank-a.rank)[0]
    if(free){
      const master=this.build(free,main[(this.b.worldSeed+1)%main.length],false,2)
      // The older free school already has a graduating apprentice.
      master.deeds=2
    }
  }
  build(t:FrontierTown,kind:Kind,capital=false,level=1,visitor?:Artisan,station?:Vec){
    const homes=this.view.homes,prior=homes.find(a=>a.town===t.id&&a.kind===kind)
    if(prior){
      prior.capital ||= capital
      return prior
    }
    const {door,path}=station?{door:station,path:[{x:station.x+10,y:trunk()!.bridge},station]}:outskirts(t,kind,this.b,homes)
    const favorite=t.owner===0?(kind==='wolfRider'?'Fen':kind==='healer'&&this.j.escort?'Mira':kind==='fireDrake'?'Sol':undefined):undefined
    this.view.court.remains=this.view.court.remains.filter(r=>r.town!==t.id||r.kind!==kind)
    const h:Hearth={...door,path,town:t.id,kind,born:level>1?-1800:this.now,name:visitor?.name??this.name(t.id*3,favorite),
      level,owner:t.owner,capital,deeds:0,mentor:visitor?.mentor}
    homes.push(h)
    this.opened.set(t.id,this.now)
    if(t.owner===0&&level===1)this.j.stand.emit('pledge',h,h,t,0,75,32,137,0)
    return h
  }
  gather(){
    const {seat,schools,envoy,founded}=this.j,t=this.f.towns[seat],v=this.view
    if(!t||founded||!envoy?.arrived){
      v.delegates.length=0
      this.assembly=-1
      return
    }
    if(this.assembly===seat&&v.delegates.length===schools.length)return
    this.assembly=seat
    v.delegates=schools.map((kind,i)=>{
      const angle=Math.PI/2+i*2*Math.PI/schools.length
      const row=schools.length<=3
      const side=t.y>FIELD.height-345?-1:1
      return {kind,x:t.x+(row?(i-(schools.length-1)/2)*122:237*Math.cos(angle)),
        y:t.y+(row?side*245:237*Math.sin(angle)),at:v.delegates.find(a=>a.kind===kind)?.at??this.now}
    })
  }
  coronation(){
    const j=this.j
    this.gather()
    const picked=chosen(this.view.delegates,this.b.game.heroes[0])?.kind??j.schools[0]
    if(!picked)return
    // Existing flags, the journal and the training rotation all follow
    // the chosen oath. No school is lost by taking another oath.
    j.schools.splice(j.schools.indexOf(picked),1)
    j.schools.unshift(picked)
    this.view.coronation={kind:picked,at:this.now,town:j.seat}
    const home=this.build(this.f.towns[j.seat],picked,true)
    this.b.game.emit('horn',0,home)
    this.view.delegates.length=0
  }
  private settle(){
    const j=this.j,homes=this.view.homes
    for(const t of this.f.towns){
      if(t.owner<0||t.danger||t.orcs||j.unliving.occupied(t)||t.owner===0&&!j.founded)continue
      const local=homes.filter(a=>a.town===t.id)
      if(local.length>=2||this.view.travelers.some(a=>a.to===t.id&&a.kind!=='glass')||
        this.now-Math.max(this.opened.get(t.id)??0,t.changed,j.foundedAt)<540)continue
      const schools=t.owner===1?[this.view.rival]:j.schools
      const has=(k:Kind)=>!local.some(a=>a.kind===k)&&!this.view.court.remains.some(a=>a.town===t.id&&a.kind===k)
      // Crafts are carried into a second settlement by actual teachers
      // or by the settlement's local materials and knowledge.
      const q=this.stores[t.id],house=j.guilds.house(t.id)
      const ready=(k:Kind)=>k==='healer'?t.culture==='orchard'||!!q.stock.fruit||!!t.sanctuary:
        k==='wolfRider'?t.culture==='raider'||inWoods(t)||!!q.stock.timber||house?.crafts.includes('wolf'):
        k==='fireDrake'?t.culture==='forge'||!!q.stock.scale||house?.crafts.includes('dragon'):
        this.court.supports(k,t)
      const fit=schools.find(k=>has(k)&&ready(k)&&k!==schools[0])
      const next=!local.length&&schools[0]&&has(schools[0])?schools[0]:fit??(schools[0]&&has(schools[0])&&ready(schools[0])?schools[0]:undefined)
      if(next)this.build(t,next)
    }
  }
  // The person rides on the same object that Frontier moves. Interception,
  // a walking city's evacuation and reopening a road can all change the end.
  board(w:FrontierWagon){
    if(!w.load||this.aboard.has(w)||w.flight||w.returning)return
    const from=this.f.towns[w.from],to=this.f.towns[w.to],v=this.view
    const exile=w.kind==='refugees'
    if(to.orcs||this.j.unliving.occupied(to))return
    const craft=exile&&v.fletchers.find(a=>a.town===w.from)
    let traveler:Artisan|undefined
    const coming=(kind:Artisan['kind'])=>v.travelers.some(a=>a.to===w.to&&a.kind===kind)
    if(craft&&this.stores[w.to].teacher===undefined&&!coming('glass')){
      delete this.stores[w.from].teacher
      v.fletchers.splice(v.fletchers.indexOf(craft),1)
      v.court.remains.push({x:from.x,y:from.y,town:from.id,at:this.now,name:craft.name,kind:'glass'})
      traveler={...point(w),name:craft.name,kind:'glass',from:w.from,to:w.to,at:this.now}
    }else{
      const invited=to.owner===from.owner||from.owner===-1&&to.owner===0&&this.j.founded
      if(!exile&&(to.danger||from.danger||!invited))return
      // Untrained households stay put. A master may flee a siege, leaving
      // their apprentice in charge if the pupil has not already set out.
      const original=v.homes.find(a=>a.town===from.id&&(exile?!a.capital&&a.deeds>=2:!!a.student)&&!coming(a.kind)&&
        !v.homes.some(k=>k.kind===a.kind&&k.town===w.to))
      if(!original||v.homes.filter(a=>a.town===w.to).length>=2)return
      traveler={...point(w),name:exile?original.name:original.student!,kind:original.kind,from:w.from,to:w.to,at:this.now,
        mentor:exile?original.mentor:original.name}
      if(exile&&!original.student){
        v.homes.splice(v.homes.indexOf(original),1)
        this.court.abandon(original)
      }else{
        if(exile){
          original.mentor=original.name
          original.name=original.student!
          original.deeds=0
        }
        this.taught.set(original,original.deeds)
        delete original.student
        delete original.trained
      }
    }
    this.aboard.set(w,traveler)
    v.travelers.push(traveler)
  }
  // A refugee wagon can be picked up by the walking city, rerouted to
  // another haven or put back down if the city falls in battle.
  embark(w:FrontierWagon){
    this.board(w)
    this.passenger=this.aboard.get(w)
    this.aboard.delete(w)
  }
  disembark(dest:FrontierTown,w?:FrontierWagon){
    if(!this.passenger)return
    if(w)this.aboard.set(w,this.passenger)
    else this.arrive(this.passenger,dest)
    delete this.passenger
  }
  private arrive(a:Artisan,dest:FrontierTown){
    const v=this.view
    v.travelers.splice(v.travelers.indexOf(a),1)
    if(a.kind==='glass'){
      const q=this.stores[dest.id]
      if(q.teacher===undefined){
        q.teacher=this.now
        v.fletchers.push({town:dest.id,name:a.name,at:this.now})
        v.court.remains=v.court.remains.filter(r=>r.town!==dest.id||r.kind!=='glass')
      }
    }else{
      const hearth=this.build(dest,a.kind,false,1,a)
      if(hearth.name!==a.name)hearth.student=a.name
    }
    if(a.stranded!==undefined||a.mentor&&this.f.towns[a.from].owner===-1)
      this.j.chronicle.tell(dest,`${a.name} has arrived to teach a craft learned far away.`,`${a.name} 远道而来，在此传授技艺。`)
    this.j.stand.emit('pledge',dest,dest,dest,0,85,24,160,0)
  }
  // A merchant's cargo and passenger have separate fates. A survivor
  // flags down a passing wagon or finishes the journey on foot.
  private onFoot(a:Artisan){
    const dest=this.f.towns[a.to]
    if(dest.orcs||this.j.unliving.occupied(dest)){
      if(a.from!==a.to)a.to=a.from
      return
    }
    if(dist2(a,dest)<67**2){this.arrive(a,dest);return}
    const cart=this.f.wagons.find(w=>w.load&&!w.stopped&&!w.returning&&!this.aboard.has(w)&&
      w.to===dest.id&&dist2(w,a)<88**2)
    if(cart){
      delete a.stranded
      this.aboard.set(cart,a)
      return
    }
    if(this.now-a.stranded!<96)return
    const goal=this.b.navigation.roam(a,dest)
    const step=dist2(this.b.game.heroes[0],a)<167**2?12:6
    const k=step/Math.max(step,Math.sqrt(dist2(a,goal)))
    a.x+=(goal.x-a.x)*k
    a.y+=(goal.y-a.y)*k
    this.b.constrain(a,dest.owner===1?1:0)
  }
  private passengers(){
    const v=this.view
    for(const a of [...v.travelers])if(a.stranded!==undefined)this.onFoot(a)
    for(const q of this.stores)if(q.teacher!==undefined&&!v.fletchers.some(a=>a.town===q.town))
      v.fletchers.push({town:q.town,name:this.name(q.town,'Iris'),at:q.teacher})
    const city=this.j.walking
    if(this.passenger&&city.families)Object.assign(this.passenger,point(city),{to:city.families.to})
    for(const w of this.f.wagons)if(!this.aboard.has(w)&&!w.returning&&dist2(this.f.towns[w.from],w)<32**2)this.board(w)
    for(const [w,a] of this.aboard){
      if(this.f.wagons.includes(w)){
        a.x=w.x;a.y=w.y;a.to=w.to
        continue
      }
      this.aboard.delete(w)
      const dest=this.f.towns[w.to]
      // The exchange empties the wagon before it leaves the road list.
      if(dist2(w,dest)<100**2&&!dest.orcs&&!this.j.unliving.occupied(dest))this.arrive(a,dest)
      else {
        Object.assign(a,point(w),{stranded:this.now,to:w.to})
        this.j.chronicle.tell(a,`${a.name} lost a ride and set out on foot.`,`${a.name} 失去了马车，只得徒步上路。`)
      }
    }
  }
  advance(){
    const v=this.view
    if(this.now%6===0){
      this.gather()
      this.passengers()
      for(const a of v.homes){
        const t=this.f.towns[a.town]
        a.owner=t.owner
        if(a.deeds>=(this.taught.get(a)??0)+2&&!a.student){
          a.student=this.name(a.town+this.now)
          a.trained=this.now
          a.level=Math.max(a.level,2)
          this.j.stand.emit('pledge',a,a,a,0,55,14,70,0)
        }
        if(a.deeds>=5)a.level=3
      }
      if(this.now%60===0)this.settle()
    }
    const active=v.homes.filter(a=>{
      const t=this.f.towns[a.town]
      return !t.orcs&&!this.j.unliving.occupied(t)&&t.population>0
    })
    this.wolves.advance(active.filter(a=>a.kind==='wolfRider'))
    this.dragons.advance(active.filter(a=>a.kind==='fireDrake'))
    this.gardens.advance(active.filter(a=>a.kind==='healer'))
    this.court.advance(active.filter(a=>!main.includes(a.kind)))
  }
}
