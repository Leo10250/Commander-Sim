import type { Basin } from './basin'
import type { Grave } from './afterlife'
import type { Kind, Mob } from './content'
import type { FrontierTown, FrontierWagon } from './frontier'
import { linkRoad, placeWagon, roadLength, roadPoint } from './kingsRoad'
import { dist2, facing, type Vec } from './model'
import { healHero, maxHealth } from './vitals'
import { ground } from './raids'
import { WILD_ID } from './wilderness'

export const GROVE_RADIUS=155
export type Chapter='arrival'|'training'|'medic'|'lantern'|'teaching'|'visitor'|'trophy'|'airlift'|'return'
type Moment={chapter:Chapter;town:number;brief?:[string,string];tradition?:Kind}
type Account=Vec & {id:number;at:number;town:number;en:string;zh:string} & Partial<Moment>
type Report=Account & {heard:number;source:string}
export type KingdomStory=Report & {chapter:Chapter}
type Witness={story:Account;bearers:WeakSet<Vec>;gates:Set<number>}
export type Scar=Vec & {
  id:number;town:number;at:number;kind:'battle'|'ruin'|'wreck'
  stage:'ash'|'crypt'|'grove'|'forge'|'stones'
  fallen:number;blue:number;red:number;resting:number;dragon:boolean
  tracks:Vec[];searched?:number;claimed?:number;name?:string;frozen?:boolean
}
export type ChronicleView={
  sites:Scar[]
  heard:Report[]
  chapters?:KingdomStory[]
  voices:Vec[]
  result?:Vec & {at:number;kind:'salvage'|'rally'|'cache';count:number}
}
const point=(v:Vec)=>({x:v.x,y:v.y})
export function nearbyScar(v:ChronicleView,h:Vec){
  let cost=92**2,site:Scar|undefined
  for(const a of v.sites){
    const d=dist2(a,h)
    if(a.searched===undefined&&a.claimed===undefined&&d<cost){site=a;cost=d}
  }
  return site
}
export function chroniclePrompt(v:ChronicleView,h:Vec,opening=false,horn=0){
  const a=nearbyScar(v,h)
  return a&&(a.kind==='wreck'?'cache':a.resting&&!opening?'rally':horn<100?'salvage':undefined)
}

type Battle=Vec & {last:number;site?:Scar;fallen:number;blue:number;red:number;dragon:boolean;name?:string}

// The message stays where the event occurred. Carriers acquire a copy by
// passing through the scene or a town where a traveller delivered the news.
// No reference to a living target survives in the player's copy.
export class Chronicle {
  readonly view:ChronicleView={sites:[],heard:[],voices:[]}
  private leads:Witness[]=[]
  private serial=0
  private lastGrave=0
  private fights:Battle[]=[]
  private conquered=new Set<number>()
  private ambushes=new Map<number,number>()
  private tracking=new Map<Scar,Mob>()
  private stolen=new Set<number>()
  constructor(private b:Basin){}
  private get j(){return this.b.journey!}
  private get f(){return this.b.frontier!}
  private get h(){return this.b.game.heroes[0]}
  private get now(){return this.b.game.tick}
  private closest(p:Vec){
    return this.f.towns.reduce((a,c)=>dist2(a,p)<=dist2(c,p)?a:c)
  }
  dawn(){
    // Initial residents know their own era. No false conquest reports.
    for(const t of this.f.towns)if(t.orcs||this.j.unliving.occupied(t))this.conquered.add(t.id)
    this.battlefields()
  }
  tell(p:Vec,en:string,zh:string,moment?:Moment){
    if(this.leads.some(l=>l.story.en===en&&this.now-l.story.at<180&&dist2(p,l.story)<210**2))return
    if(moment&&this.view.chapters?.some(a=>a.chapter===moment?.chapter))moment=undefined
    const story={...point(p),id:++this.serial,at:this.now,en,zh,town:this.closest(p).id,...moment}
    const lead:Witness={story,bearers:new WeakSet(),gates:new Set()}
    for(const w of this.carriers())if(dist2(p,w)<245**2)lead.bearers.add(w)
    this.leads.unshift(lead)
    if(this.h.hp&&!this.h.back&&dist2(this.h,p)<240**2)this.learn(lead,'field')
    else if(this.leads.length>32){
      const ordinary=this.leads.findLastIndex(l=>!l.story.chapter)
      if(ordinary<0)this.leads.pop()
      else this.leads.splice(ordinary,1)
    }
  }
  private carriers(){
    return [...this.f.wagons,...this.j.wealth.princes.merchants,
      ...(this.j.wanderers?.parties??[]).filter(p=>p.hp),
      ...(this.f.view.folk??[]).filter(a=>a.hp>0&&a.side!==1)]
  }
  private learn(lead:Witness,source:string){
    const report={...lead.story,heard:this.now,source}
    this.view.heard.unshift(report)
    if(this.view.heard.length>18)this.view.heard.pop()
    // Keep the first report of each milestone after the tavern forgets it.
    if(report.chapter){
      const book=this.view.chapters??=[]
      if(!book.some(a=>a.chapter===report.chapter)){
        book.push({...report,chapter:report.chapter})
        // A field witness can arrive before the messenger carrying the previous chapter.
        book.sort((a,b)=>b.at-a.at||b.id-a.id)
      }
    }
    this.leads.splice(this.leads.indexOf(lead),1)
  }
  private reports(){
    const v=this.view,h=this.h,live=h.hp&&!h.back
    v.voices=[]
    if(!this.leads.length)return
    const people=this.carriers().map(p=>({p,gate:this.f.towns.find(t=>dist2(p,t)<124**2)?.id}))
    const gate=live?this.f.towns.find(t=>dist2(h,t)<185**2):undefined
    const marked=new Set<Vec>()
    for(const lead of [...this.leads]){
      if(this.now-lead.story.at>60*300){this.leads.splice(this.leads.indexOf(lead),1);continue}
      if(live&&dist2(h,lead.story)<145**2){this.learn(lead,'field');continue}
      if(gate&&lead.gates.has(gate.id)){this.learn(lead,'town');continue}
      // Your own known towns send word even if no passing wagon finds you.
      if(live&&lead.story.chapter&&this.now-lead.story.at>=240){
        const town=this.f.towns[lead.story.town],map=this.b.survey[0]
        if(town.owner===0&&map.known(town)&&map.known(lead.story)){this.learn(lead,'courier');continue}
      }
      for(const {p,gate:place} of people){
        if(!lead.bearers.has(p)){
          if((place===undefined||!lead.gates.has(place))&&dist2(p,lead.story)>168**2)continue
          lead.bearers.add(p)
        }
        if(place!==undefined)lead.gates.add(place)
        if(live&&dist2(h,p)<138**2){
          this.learn(lead,'name' in p&&p.name?p.name:'kind' in p?p.kind:'rider')
          break
        }
        if(live&&dist2(h,p)<480**2&&!marked.has(p)&&v.voices.length<3){
          marked.add(p)
          v.voices.push(point(p))
        }
      }
    }
  }
  private site(p:Vec,kind:Scar['kind']){
    const a:Scar={...point(p),id:++this.serial,kind,town:this.closest(p).id,at:this.now,
      fallen:0,blue:0,red:0,resting:0,dragon:false,tracks:[],stage:'ash'}
    this.view.sites.unshift(a)
    if(this.view.sites.length>35)this.view.sites.pop()
    return a
  }
  wreck(p:Vec,to:Vec,robber?:number){
    const existing=this.view.sites.find(a=>a.kind==='wreck'&&dist2(a,p)<90**2&&this.now-a.at<540)
    const bow=this.j.relic.bow
    const frozen=bow.holder==='raider'&&bow.at===this.now&&dist2(p,bow)<96**2
    if(existing&&(!frozen||existing.frozen))return
    const a=this.site(p,'wreck')
    if(frozen)a.frozen=true
    if(!frozen)this.tell(p,'A cart was stripped. Follow the bootprints from the wreck.','马车被劫，沿残骸旁的足迹去找劫匪。')
    const thief=this.b.creatures.find(m=>m.id===(frozen?bow.mob:robber))
    if(thief){
      this.tracking.set(a,thief)
      return
    }
    // Older wrecks can predate the battle. Trace the approach to camp.
    const target=this.closest(to)
    let trace:Vec[]=[],best=155
    if(dist2(target,to)<120**2)for(const pair of this.f.roads){
      if(!pair.includes(target.id))continue
      const origin=pair.find(k=>k!==target.id)!
      const line=linkRoad(target.id,origin),length=roadLength(target.id,origin)??0
      let distance=0
      for(let i=1;i<line.length;i++){
        const prev=line[i-1],q=line[i],gap=Math.sqrt(dist2(prev,q))
        const along=Math.min(1,Math.max(0,((p.x-prev.x)*(q.x-prev.x)+(p.y-prev.y)*(q.y-prev.y))/(gap*gap||1)))
        const off=Math.hypot(prev.x+along*(q.x-prev.x)-p.x,prev.y+along*(q.y-prev.y)-p.y)
        if(off<best&&length){
          best=off
          trace=[]
          for(let d=distance+along*gap-48;d>82&&trace.length<39;d-=54)trace.push(point(roadPoint(line,d)))
        }
        distance+=gap
      }
    }
    a.tracks=trace
    if(!a.tracks.length){
      const angle=facing(p,to)
      for(let d=52;d<Math.min(1080,Math.sqrt(dist2(p,to)));d+=54)
        a.tracks.push(ground(this.b,{x:p.x+Math.cos(angle)*d,y:p.y+Math.sin(angle)*d}))
    }
  }
  private tracks(){
    for(const [a,m] of this.tracking){
      if(!m.hp||a.tracks.length>=84||!this.b.creatures.includes(m)||this.now-a.at>60*60){
        this.tracking.delete(a)
        continue
      }
      const last=a.tracks.at(-1)??a
      if(dist2(m,last)>=47**2)a.tracks.push({x:Math.round(m.x),y:Math.round(m.y)})
    }
  }
  private conquer(t:FrontierTown){
    const black=this.j.unliving.occupied(t)
    if(!t.orcs&&!black){
      if(this.conquered.delete(t.id))this.tell(t,'People are returning to the ruined gate.','人们重返残破的城门。')
      return
    }
    if(this.conquered.has(t.id))return
    this.conquered.add(t.id)
    const link=this.f.roads.find(pair=>pair.includes(t.id))
    const path=link&&linkRoad(t.id,link.find(i=>i!==t.id)!)
    const p=path&&path.length>1?roadPoint(path,294):ground(this.b,{x:t.x+184,y:t.y+158})
    const site=this.site(p,'ruin')
    site.town=t.id
    if(black)site.stage='crypt'
    this.tell(p,black?'The dead took the gate. A black shrine stands outside.':'Orcs overran the gate. Search the broken watchtower.',
      black?'亡者攻陷城门，城外立起黑色祭坛。':'兽人攻陷城门，去倒塌的哨塔搜寻遗物。')
  }
  private record(g:Grave){
    let k=this.fights.find(q=>dist2(q,g)<212**2&&this.now-q.last<660)
    if(!k){
      k={...point(g),last:this.now,fallen:0,blue:0,red:0,dragon:false}
      this.fights.push(k)
    }
    k.last=this.now
    k.fallen++
    if(g.side===0)k.blue++
    if(g.side===1)k.red++
    k.dragon||=!!g.vesper||g.kind==='fireDrake'||g.kind==='dragon'
    if(g.name)k.name=g.name
    if(!k.site&&(k.fallen>=5||k.dragon)){
      k.site=this.view.sites.find(a=>a.kind==='battle'&&dist2(k!,a)<180**2)
      if(k.site){
        k.fallen+=k.site.fallen
        k.blue+=k.site.blue
        k.red+=k.site.red
        k.name??=k.site.name
        k.dragon||=k.site.dragon
      }else{
        k.site=this.site(k,'battle')
        this.tell(k,k.dragon?'A dragon fell. Look for its bones.':'A company broke here. Their banner still stands.',
          k.dragon?'巨龙陨落，寻找它的遗骨。':'一支军团溃败，残旗仍在。')
      }
    }
    if(k.site)Object.assign(k.site,{fallen:k.fallen,blue:k.blue,red:k.red,name:k.name,dragon:k.dragon})
  }
  private resting(a:Scar){
    // Named, carried and medically recoverable bodies keep their own fate.
    return this.j.afterlife.graves.filter(g=>!g.name&&!g.vesper&&g.claimed===undefined&&
      (g.serial===undefined||this.now-g.at>1500)&&dist2(g,a)<212**2)
  }
  private battlefields(){
    this.fights=this.fights.filter(k=>this.now-k.last<660)
    const graves=this.j.afterlife.graves
    let latest=this.lastGrave
    for(const g of graves)if(g.id>this.lastGrave){
      latest=Math.max(latest,g.id)
      this.record(g)
    }
    this.lastGrave=latest
    for(const a of this.view.sites){
      if(a.kind!=='battle'||a.searched!==undefined||a.claimed!==undefined)continue
      a.resting=Math.min(4,this.resting(a).length)
    }
  }
  private age(a:Scar){
    if(a.kind==='wreck'||a.claimed!==undefined||a.searched!==undefined)return
    if(this.now-a.at<60*23)return
    const t=this.f.towns[a.town]
    // A working garden near the field can make a healing grove. A nearby
    // black bell gets the same unclaimed bodies the player could have saved.
    const bell=this.j.afterlife.bells.find(k=>k.state==='black'&&dist2(a,k)<790**2)
    if(bell){
      a.stage='crypt'
      const raised=this.resting(a).slice(0,3)
      for(const g of raised)this.j.unliving.raise(g,g,false,bell.id)
      a.claimed=this.now
      if(raised.length)this.tell(a,'The bell woke the dead on the old battlefield.','丧钟唤醒了古战场上的亡者。')
      return
    }
    const garden=this.j.heart.gardens.gardens.find(k=>dist2(a,this.f.towns[k.town])<1120**2&&k.doses&&
      this.f.towns[k.town].owner!==1&&!this.j.unliving.occupied(this.f.towns[k.town]))
    if(garden){
      garden.doses--
      a.stage='grove'
      a.claimed=this.now
      this.tell(a,'Healers planted a sanctuary around the broken standard.','医师在残旗旁栽下了疗愈林。')
      return
    }
    if(t.culture==='forge'||t.culture==='raider'){
      const cart=this.f.wagons.find(w=>w.kind==='trade'&&w.load&&!w.cargo&&!w.returning&&!w.stopped&&dist2(a,w)<145**2)
      if(cart){
        cart.cargo='scrap'
        a.stage='forge'
        a.claimed=this.now
        this.tell(a,'The salvage crew loaded the wreckage onto a trade cart.','拾荒者将废料装上商车。')
        return
      }
    }
    a.stage='stones'
  }
  private watch(){
    for(const t of this.f.towns)this.conquer(t)
    for(const m of this.j.wealth.princes.merchants){
      if(m.robbed===undefined||m.robbed===this.ambushes.get(m.id))continue
      this.ambushes.set(m.id,m.robbed)
      const thief=this.b.creatures.find(q=>q.id===m.thief)
      const home=(thief&&this.b.wild.post(thief))??Math.floor(((m.thief??0)-WILD_ID)/5)
      const camp=this.f.towns.find(t=>t.wild===home&&t.culture==='raider')
      if(camp)this.wreck(m,camp,m.thief)
    }
    for(const t of this.f.towns)if(t.salvage&&!this.stolen.has(t.id)){
      this.stolen.add(t.id)
      this.tell(t.salvage,'Medicine lies beside an abandoned refugee wagon.','难民遗失的药品就在路边。')
    }else if(!t.salvage)this.stolen.delete(t.id)
  }
  advance(){
    if(this.now%6)return
    this.battlefields()
    this.tracks()
    if(this.now%30===0){
      this.watch()
      for(const a of this.view.sites){
        this.age(a)
        if(a.stage==='grove'&&this.now%60===0)for(const hero of this.b.game.fighters){
          if(hero.side||!hero.hp||hero.back||hero.hp>=maxHealth(hero)||dist2(a,hero)>=GROVE_RADIUS**2)continue
          healHero(hero,55)
          this.j.stand.emit('mend',a,a,hero,0,36,14,134,0)
        }
      }
    }
    if(this.now%12===0)this.reports()
  }
  use(){
    const a=nearbyScar(this.view,this.h)
    if(!a||this.h.back||!this.h.hp)return false
    let count=0
    // In the opening the fallen stay on the field for a separate Crown rite.
    if(!this.j.opening && a.kind==='battle')for(const g of this.resting(a).slice(0,4)){
      if(this.j.unliving.raise(g,g,true,0))count++
    }
    const kind=count?'rally':a.kind==='wreck'?'cache':'salvage'
    if(kind==='salvage'&&this.b.teams[0].horn>=100)return false
    a.searched=this.now
    if(kind==='cache')this.j.treasures.award('magpie',a)
    this.b.teams[0].horn=100
    if(this.j.opening && kind==='salvage')this.j.report({kind:'horn',crown:!!this.j.afterlife.crown.stage})
    this.view.result={...point(a),at:this.now,kind,count}
    this.j.stand.emit('pledge',a,a,this.h,0,56,22,119,0)
    this.b.game.emit('horn',0,a)
    return true
  }
  trial(mode:'bones'|'echoes'){
    const pair=this.f.roads.find(([a,z])=>this.f.towns[a].culture==='raider'&&this.f.towns[z].culture==='forge'&&
      (roadLength(a,z)??0)>1060)??[0,1]
    const [from,to]=pair,route=linkRoad(from,to),camp=this.f.towns[from]
    if(route.length<2)return
    if(mode==='echoes'){
      const wreck=roadPoint(route,442)
      const witness:FrontierWagon={...point(wreck),dir:wreck.dir,from,to,kind:'trade',load:1}
      this.f.wagons.push(witness)
      this.wreck(wreck,camp)
      placeWagon(witness,584)
      Object.assign(this.h,roadPoint(route,778))
    }else{
      const at=roadPoint(route,674)
      const k=this.j.unliving
      for(const [i,kind] of (['shield','archer','pike','warrior','wolfRider','knight','archer','shield'] as const).entries()){
        const p=i?ground(this.b,{x:at.x+Math.cos(i*2.4)*(55+i*10),y:at.y+Math.sin(i*2.4)*(55+i*10)}):at
        k.remember(p,kind,{side:i%3===0?1:0,gear:i%3===0?1:0})
      }
      Object.assign(this.h,roadPoint(route,739))
      this.battlefields()
    }
    this.b.constrain(this.h,0)
    this.b.survey[0].refresh(this.b,0)
  }
}
