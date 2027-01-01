import type {Basin} from './basin'
import {kindIndex,type Kind,type Owner} from './content'
import type {FrontierTown,FrontierWagon} from './frontier'
import {linkRoad,roadPoint,trunk} from './kingsRoad'
import {BANK,inWoods} from './atlas'
import {obstaclesNear} from './landscape'
import {dist2,FIELD,MID,type Vec} from './model'
import {WolfCrown,type WolfView} from './wolfCrown'
import {EmberCrown,type EmberView} from './emberCrown'
import {OrchardCrown,type OrchardView} from './orchardCrown'
import {Mira,medicName,type MiraView} from './mira'
import {Court,crafts,type CourtView} from './court'
import type {Good} from './wealth'
import {traditions} from './founding'
import {labels} from '../lexicon'
import {schoolLane,townPlots,urbanPlot} from './townLots'

export const heartStarts=['oaths','mira','assembly','wolf','refuge','ember','lantern','hunt','sanctuary','skycall','pilgrim','pupil','exile','rival','council'] as const
export type HeartTrial=typeof heartStarts[number]
export const heartTrial=(id:string|null):id is HeartTrial=>heartStarts.some(x=>x===id)
type Rescue={patientKind:Kind|'hero'|'traveler';hp:number;max:number}
export type LanternLesson={at:number;teacher:string;partner?:string;patient?:string;from?:number;rescue?:'relay'|'escort'}
export type Hearth=Vec & {
  town:number;kind:Kind;owner:Owner;born:number;level:number;name:string;deeds:number;capital:boolean
  path:Vec[];mentor?:string;student?:string;trained?:number;lantern?:LanternLesson
}
export type Delegate=Vec & {kind:Kind;at:number}
export type Artisan=Vec & {name:string;from:number;to:number;at:number;kind:Kind|'glass';mentor?:string;stranded?:number;lantern?:LanternLesson}
export type HeartView={
  homes:Hearth[];delegates:Delegate[];wolves:WolfView;dragons:EmberView;gardens:OrchardView
  court:CourtView;mira:MiraView;trial?:HeartTrial;travelers:Artisan[];fletchers:{town:number;name:string;at:number}[]
  coronation?:{kind:Kind;at:number;town:number};rival:Kind
}
const main:Kind[]=['wolfRider','fireDrake','healer']
// Local schools need time and work before they can sponsor another hall.
// A teacher arriving in person can still found one at any time.
export const foundingSeason=3*60*60
export function canSponsor(h:Hearth,now:number){
  return h.deeds>=2&&now-h.born>=foundingSeason
}
const royal:Kind[]=[...main,'pike','armored','fireBow','spellblade','demolisher','orcHunter']
const names=['Suri','Dune','Nara','Rue','Tarin','Kiri','Bran','Yuna','Orrin','Isla','Wren','Roan','Cora','Eda','Perrin','Rook','Nell','Tess','Jori','Ravi','Enna','Hale','Vega','Bela','Gale','Kite','Val','Linn','Runa','Piper','Bao','Ivo']
export function chosen(people:Delegate[],h:Vec){
  let nearest:Delegate|undefined,r=70**2
  for(const person of people){
    const d=dist2(h,person)
    if(d<=r){nearest=person;r=d}
  }
  return nearest
}
const point=(p:Vec)=>({x:p.x,y:p.y})

// Stay in the town's cleared ground, even at a map edge or riverbank.
function bannerSites(t:FrontierTown,count:number,b:Basin){
  const open=(p:Vec)=>{
    if(p.x<55||p.x>FIELD.width-55||p.y<110||p.y>FIELD.height-60||
      (p.x-MID.x)*Math.sign(t.x-MID.x)<BANK+42)return false
    const walk=point(p)
    b.constrain(walk,0)
    return dist2(walk,p)<1&&!b.navigation.separated(t,p,0)
  }
  if(count<=3){
    const y=t.y+(t.y>FIELD.height-345?-245:245)
    const row=Array.from({length:count},(_,i)=>({x:t.x+(i-(count-1)/2)*146,y}))
    if(row.every(open))return row
  }
  const ring=Array.from({length:48},(_,i)=>{
    const angle=Math.PI/2+i*Math.PI/24
    return {x:t.x+237*Math.cos(angle),y:t.y+237*Math.sin(angle)}
  }).filter(open)
  if(ring.length<count)return [] // Try again once the square is clear.
  return Array.from({length:count},(_,i)=>ring[Math.floor(i*ring.length/count)])
}

// A short branch from a real gate. Prefer the edge of a wood for the
// lodge, a high site for the roost and the busiest approach for the garden.
export function outskirts(t:FrontierTown,kind:Kind,b:Basin,homes:Hearth[]){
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
  const door={x:t.x+(t.x<MID.x?-230:230),y:t.y+160}
  const branch=best&&best.cost<3000?best:{door,path:[point(t),door]}
  if(t.site>=0&&b.journey?.opening){
    const lot=urbanPlot(b,t,'school',townPlots(b,t))
    if(lot)schoolLane(t,branch.path,lot)
  }
  return branch
}

export class Heart {
  readonly view:HeartView
  readonly wolves:WolfCrown
  readonly dragons:EmberCrown
  readonly gardens:OrchardCrown
  readonly mira:Mira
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
    this.mira=new Mira(b)
    this.court=new Court(b)
    this.view={homes:[],delegates:[],travelers:[],fletchers:[],wolves:this.wolves.view,dragons:this.dragons.view,
      gardens:this.gardens.view,mira:this.mira.view,court:this.court.view,rival:royal[b.worldSeed%royal.length]}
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
    const {door,path}=station?{door:station,path:[
      dist2(t,station)<450**2?point(t):{x:station.x+10,y:trunk()!.bridge},station,
    ]}:outskirts(t,kind,this.b,homes)
    const favorite=t.owner===0?(kind==='wolfRider'?'Fen':kind==='fireDrake'?'Sol':undefined):undefined
    this.view.court.remains=this.view.court.remains.filter(r=>r.town!==t.id||r.kind!==kind)
    const h:Hearth={...door,path,town:t.id,kind,born:level>1?-1800:this.now,name:visitor?.name??this.name(t.id*3,favorite),
      level,owner:t.owner,capital,deeds:0,mentor:visitor?.mentor}
    homes.push(h)
    this.opened.set(t.id,this.now)
    if(t.owner===0&&level===1)this.j.stand.emit('pledge',h,h,t,0,75,32,137,0)
    return h
  }
  teachLantern(h:Hearth,rescue:'relay'|'escort',partner?:string,patient?:string,details?:Rescue){
    if(h.kind!=='healer'||h.lantern)return
    const teacher=medicName(h,this.mira.view)
    h.lantern={at:this.now,teacher,partner,patient,rescue}
    const kind=details?.patientKind
    const [unit,cn]=kind==='hero'?['commander','统帅']:kind==='traveler'?['traveler','旅人']:kind?labels[kind]:['ally','友军']
    const wound=details&&rescue==='relay'?' ('+Math.ceil(details.hp)+'/'+Math.ceil(details.max)+' HP)':''
    const who=(patient??'a wounded '+unit.toLowerCase())+wound,rider=partner??'A wolf rider'
    const brief:[string,string]=rescue==='relay'?
      [rider+' delivered '+teacher+'’s medicine',(partner??'狼骑手')+' 送到了 '+teacher+' 的药剂']:
      [teacher+' and '+(partner??'a rider')+' saved a life',teacher+' 与'+(partner??'狼骑手')+'合力救人']
    const en=rescue==='relay'?`${rider} carried ${teacher}’s medicine to ${who} beyond the garden’s reach.`:
      `${teacher} and ${partner??'a wolf rider'} brought ${who} home on a stretcher.`
    const zh=rescue==='relay'?`${partner??'狼骑手'} 把 ${teacher} 的药送到了远处的${patient??cn}${wound}手中。`:
      `${teacher} 与${partner??'狼骑手'}合力把${patient??cn}抬回了医圃。`
    this.j.chronicle.tell(h,en+' The Lantern Wolves now ride from this garden.',zh+'第一支提灯狼骑从这座医圃出发。',
      h.owner===0?{chapter:'lantern',town:h.town,brief}:undefined)
    this.j.stand.emit('pledge',h,h,h,0,96,40,165,h.owner)
  }
  gather(){
    const {seat,schools,envoy,founded,founding}=this.j,t=this.f.towns[seat],v=this.view
    if(!t||founded||!envoy?.arrived){
      v.delegates.length=0
      this.assembly=-1
      return
    }
    const invites=founding?traditions(founding):schools
    if(this.assembly===seat&&v.delegates.length===invites.length&&v.delegates.every((d,i)=>d.kind===invites[i]))return
    this.assembly=seat
    // The opening council sits together. Its members are witnesses and
    // never act as collision targets for selecting the kingdom.
    const sites=founding?invites.map((_,i)=>({
      x:t.x+(i-(invites.length-1)/2)*58,y:t.y+(t.y>FIELD.height-170?-126:126),
    })):bannerSites(t,invites.length,this.b)
    v.delegates=sites.map((p,i)=>({...p,kind:invites[i],at:v.delegates.find(a=>a.kind===invites[i])?.at??this.now}))
  }
  // The oath is a property of this realm, never of the shared town. Existing
  // schools keep their teachers and apprentices but lose their royal privileges.
  becomeUndying(){
    const j=this.j,f=j.founding
    if(!f||f.undying)return
    f.undying=true
    if(!j.schools.includes('graveKnight'))j.schools.push('graveKnight')
    if(!j.founded){this.gather();return}
    const seat=this.f.towns[j.seat]
    this.view.coronation={kind:'graveKnight',at:this.now,town:j.seat}
    for(const home of this.view.homes)if(home.owner===0)home.capital=false
    if(seat?.owner===0&&(!this.b.realms||this.b.realms.held(seat)))this.build(seat,'graveKnight',true)
  }
  coronation(expected?:number,flag?:import('./flagDesign').FlagDesign){
    const j=this.j
    this.gather()
    const picked=j.founding?traditions(j.founding).find(k=>kindIndex[k]===expected):
      chosen(this.view.delegates,this.b.game.heroes[0])?.kind
    if(!picked||expected!==undefined&&expected!==kindIndex[picked])return false
    if(j.founding){
      if(!j.ready||j.town!==j.seat)return false
      if(flag)j.founding.flag={...flag}
      this.b.game.heroes[0].horn=0
    }else{
      // Legacy encounters choose a school by standing beside its banner.
      j.schools.splice(j.schools.indexOf(picked),1)
      j.schools.unshift(picked)
    }
    this.view.coronation={kind:picked,at:this.now,town:j.seat}
    const home=this.build(this.f.towns[j.seat],picked,true)
    if(j.founding||main.includes(picked)){
      this.b.teams[0].horn=100
      // The founding celebration unlocks the national horn for both captains.
      if (this.b.game.partner && !this.b.realms) this.b.game.withPartner(()=>{
        this.b.game.heroes[0].horn=0
        this.b.teams[0].horn=100
      })
    }
    this.b.game.emit('horn',0,home)
    this.view.delegates.length=0
    return true
  }
  private settle(){
    const j=this.j,homes=this.view.homes
    for(const t of this.f.towns){
      if(this.b.realms && (t.owner===0 ? !this.b.realms.held(t) : this.b.game.visitingPartner))continue
      if(t.owner<0||t.danger||t.orcs||j.unliving.occupied(t)||t.owner===0&&!j.founded)continue
      const local=homes.filter(a=>a.town===t.id)
      if(local.length>=2||this.view.travelers.some(a=>a.to===t.id&&a.kind!=='glass')||
        this.now-Math.max(this.opened.get(t.id)??0,t.changed,j.foundedAt)<540)continue
      const founder=t.owner===1?this.view.rival:this.view.coronation?.kind??j.schools[0]
      const has=(k:Kind)=>!local.some(a=>a.kind===k)&&!this.view.court.remains.some(a=>a.town===t.id&&a.kind===k)
      // A new subject inherits the oath and keeps its existing district.
      // Other great traditions travel with people, never with a stockpile.
      if(founder&&has(founder)){
        this.build(t,founder)
        continue
      }
      if(t.owner!==0||!local.some(h=>canSponsor(h,this.now)))continue
      const m=this.mira.view
      if(this.mira.posting===t.id&&m.rescued!==undefined&&m.trained!==undefined&&m.active===undefined&&
        local.some(h=>h.kind==='wolfRider')&&has('healer'))continue
      const craft=j.schools.find(k=>!main.includes(k)&&has(k)&&this.court.supports(k,t))
      if(craft)this.build(t,craft)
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
      const local=v.homes.filter(a=>a.town===w.to)
      const original=v.homes.find(a=>{
        if(a.town!==from.id||coming(a.kind)||(exile?a.capital||a.deeds<2:!a.student))return false
        // A second school sends out its own teachers after it has earned
        // mastery or made a breakthrough. Refugees can always flee.
        if(!exile&&from.owner===0&&main.includes(a.kind)&&a.kind!==v.coronation?.kind&&
          v.coronation&&a.level<3&&!a.lantern)return false
        const host=local.find(k=>k.kind===a.kind)
        return host?!!a.lantern&&!host.lantern&&!host.student:local.length<2
      })
      if(!original)return
      traveler={...point(w),name:exile?original.name:original.student!,kind:original.kind,from:w.from,to:w.to,at:this.now,
        mentor:exile?original.mentor:original.name,lantern:original.lantern&&{...original.lantern}}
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
      const newSchool=!v.homes.some(h=>h.town===dest.id&&h.kind===a.kind)
      const hearth=this.build(dest,a.kind,false,1,a)
      if(hearth.name!==a.name)hearth.student??=a.name
      if(a.lantern&&!hearth.lantern){
        hearth.lantern={at:this.now,teacher:a.name,from:a.from}
        const lineage=a.name===a.lantern.teacher?'':a.lantern.teacher
        this.j.chronicle.tell(dest,(lineage?lineage+' taught '+a.name+' to ride with the Lantern Wolves. ':'')+
          a.name+' took the road here and taught '+(lineage?'the same rescue to this garden.':'this garden to ride with the Lantern Wolves.'),
          a.name+' 远道而来，将'+(lineage?' '+lineage+' 的':'')+'提灯狼骑救援术教给了这座医圃。',
          dest.owner===0?{chapter:'teaching',town:dest.id,brief:[a.name+' taught the garden to ride',a.name+' 教会了医圃骑狼救人']}:undefined)
      }else if(newSchool&&dest.owner===0&&v.coronation&&a.kind!==v.coronation.kind&&main.includes(a.kind)){
        const school=a.kind==='healer'?['a medicine garden','医圃']:a.kind==='wolfRider'?['a wolf lodge','狼舍']:['a dragon roost','龙巢']
        this.j.chronicle.tell(dest,a.name+' arrived by road and opened '+school[0]+'.',
          a.name+' 远道而来，在镇里建起了'+school[1]+'。',{chapter:'visitor',town:dest.id,tradition:a.kind,
            brief:[a.name+' opened '+school[0],a.name+' 建起了'+school[1]]})
      }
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
        a.owner=this.b.realms && t.owner===0 && !this.b.realms.held(t) ? -1 : t.owner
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
      return (!this.b.realms || t.owner !== 0 || this.b.realms.held(t)) &&
        !t.orcs&&!this.j.unliving.occupied(t)&&t.population>0
    })
    this.wolves.advance(active.filter(a=>a.kind==='wolfRider'))
    this.dragons.advance(active.filter(a=>a.kind==='fireDrake'))
    this.gardens.advance(active.filter(a=>a.kind==='healer'))
    this.mira.advance()
    this.court.advance(active.filter(a=>!main.includes(a.kind)))
  }
}
