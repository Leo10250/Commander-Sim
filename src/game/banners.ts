import type { Infantry } from './army'
import type { Basin } from './basin'
import type { BannerOrder, BannerPost, BannersView } from './bannerRules'
import { guardPost, homeAlarm, HOME_RADIUS, HOME_SHARE } from './homeGuard'
import { isWater } from './map'
import { CAMPS, FIELD, dist2, type Vec } from './model'
import { TownDrill } from './townDrill'
import { FieldTactics } from './fieldTactics'
import { sendFieldOrder } from './fieldCommand'

// The soldier keeps a posting even while serving a field order. The posting
// belongs to this person, never the next recruit issued the same roster slot.
type Posting = {town:number; serial:number; called:boolean; delivered:boolean; target?:Vec}
const xy=(p:Vec)=>({x:p.x,y:p.y})
const empty=():BannersView=>({
  posts:[],detached:[],party:0,assigned:0,available:0,marching:0,joined:0,active:false,all:false,
})

export class KingdomBanners implements BannersView {
  posts:BannerPost[]=[]
  detached:number[]=[]
  homeSlots:number[]=[]
  unavailable:number[]=[]
  readonly tactics:FieldTactics
  party=0
  assigned=0
  available=0
  marching=0
  joined=0
  active=false
  all=false
  rally?:Vec
  note?:BannersView['note']
  private postings=new Map<Infantry,Posting>()
  private captains=new Map<number,number>()
  private announced=new Set<number>()
  private previous=new Map<number,number>()
  private drill:TownDrill
  private hundred=false
  constructor(private b:Basin){
    this.drill=new TownDrill(b)
    this.tactics=new FieldTactics(b)
  }

  get view():BannersView|undefined{
    if(!this.posts.length)return
    const {posts,detached,party,assigned,available,marching,joined,active,all,rally,note}=this
    return {posts,detached,homeSlots:this.homeSlots,party,assigned,available,marching,joined,active,all,rally,note}
  }

  private held(id:number){
    const j=this.b.journey!,town=this.b.frontier!.towns[id]
    return id===-1?j.founded:!!town&&j.opening!.construction.held(town)
  }

  post(u:Infantry,town:number){
    if(u.side || !u.hp || !this.held(town))return
    this.tactics.forget(u)
    u.guard=false
    u.rotation=undefined
    this.postings.set(u,{town,serial:u.serial,called:this.all,delivered:false})
  }

  private announce(kind:NonNullable<BannersView['note']>['kind'],town:number,count:number){
    this.note={kind,town,count,at:this.b.game.tick}
    if(kind!=='lost')this.b.journey!.report({kind:'muster',state:kind,town,count,
      captain:this.b.frontier!.view.comrades?.[this.captains.get(town)??-1],flag:!!this.rally})
  }

  trained(town:number,count:number){
    if(!count)return
    if(!this.announced.has(town)){
      this.announced.add(town)
      this.announce('ready',town,count)
    }else if(this.b.game.tick-(this.note?.at??0)>900)this.announce('trained',town,count)
  }

  // No squad slot is consumed. Squads, medical recovery and civilian work
  // temporarily supersede the standing order and release it when done.
  target(u:Infantry){
    if(u.side||u.group||u.duty||u.recovering)return
    if(this.tactics.directive(u))return this.tactics.target(u)
    const p=this.postings.get(u)
    if(p?.serial===u.serial)return p.target
  }
  posted(u:Infantry){return this.postings.get(u)?.serial===u.serial}
  stationed(u:Infantry){
    const p=this.postings.get(u)
    return p?.serial===u.serial&&!p.called&&!u.group
  }
  // An explicit change of camp policy (including "Send help" during a
  // siege) can recall a watch without disturbing the town companies.
  setCampWatch(){
    const camp=this.posts.find(p=>p.town===-1)
    if(!camp)return
    const watch=Math.ceil(camp.slots.length*HOME_SHARE[this.b.teams[0].policy??1]/100)
    let need=watch-camp.stationed
    if(need>0)this.all=false
    for(const i of camp.slots){
      const a=this.postings.get(this.b.units(0)[i])
      if(need<=0)break
      if(a?.called){a.called=false;this.tactics.forget(this.b.units(0)[i]);need--}
    }
    this.refresh()
  }
  private busy(u:Infantry){
    const t=this.b.teams[0]
    return u.group||u.duty||u.captive||u.recovering||u.slot===t.crew||u.slot===t.assetSlot
  }
  private appoint(town:number,slot:number){
    if(town<0 || !this.held(town))return false
    const troop=this.b.units(0), old=this.captains.get(town)
    if(slot!==-1){
      const c=this.b.frontier!.view.fellowship?.find(v=>v.index===slot)
      if(!c||c.rank!==2||c.down||!troop[slot]?.hp||this.busy(troop[slot]))return false
      for(const [id,i] of this.captains)if(i===slot)this.captains.delete(id)
      this.captains.set(town,slot)
      this.post(troop[slot],town)
      if(this.posts.find(p=>p.town===town)?.slots.some(i=>this.postings.get(troop[i])?.called))
        this.postings.get(troop[slot])!.called=true
    }else this.captains.delete(town)
    if(old!==undefined&&old!==slot)this.postings.delete(troop[old])
    return true
  }

  // A regular call leaves a local watch. Recall the entire field army only
  // on the explicit all-in order. Neither order creates or teleports a body.
  order(order:BannerOrder){
    this.refresh()
    if(!this.posts.length)return false
    const {action}=order
    if(action==='captain'){
      if(!this.appoint(order.town,order.slot))return false
      this.refresh()
      return true
    }
    const town='town' in order?order.town:undefined
    if(town!==undefined&&!this.held(town))return false
    if(action==='rally'){
      const {x,y}=order.point
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<20||y<20||x>FIELD.width-20||y>FIELD.height-20||
          isWater(order.point,this.b.freeze))return false
      this.rally={x,y}
      this.regroup()
    }else if(town===undefined)this.rally=undefined
    if(action==='all'){
      this.tactics.clear()
      this.b.recall(0)
      this.b.teams[0].pin=null
      this.refresh()
    }
    if(action==='all')this.all=true
    else if(action==='home')this.all=false
    const troops=this.b.units(0)
    for(const p of this.posts){
      if(town!==undefined&&p.town!==town)continue
      let leave=action==='all'?0:p.guards
      for(const i of p.slots){
        const u=troops[i],a=this.postings.get(u)!
        if(action!=='home'&&!a.called&&i!==p.captainSlot&&leave>0){leave--;continue}
        a.called=action!=='home'
        a.delivered=false
        u.rotation=undefined
        u.guard=false
      }
      this.previous.delete(p.town)
    }
    if(action==='home'){
      this.regroup(town,true)
    }else if(action==='all'){
      for(const p of this.postings.values())p.called=true
    }
    if((action==='call'||action==='all'||(action==='home'&&town===undefined))&&!this.rally){
      this.b.teams[0].pin=null
      this.b.game.army.command(this.b.game.heroes[0],'follow',this.b.game.tick)
    }
    this.refresh()
    return true
  }

  // Disband the summoned companies on a full stand-down. Party members
  // fighting alongside them rejoin the hero. Independent scouts stay out.
  private regroup(town?:number,home=false){
    const returning:number[]=[]
    for(const [u,p] of this.postings)if(p.called&&(town===undefined||p.town===town)){
      if(u.group&&u.hp)returning.push(u.slot)
      this.tactics.forget(u)
      p.delivered=false
      p.called=!home
    }
    if(home&&town===undefined){
      this.tactics.clear()
      const troops=this.b.units(0)
      const groups=new Set(returning.map(i=>troops[i].group))
      for(const u of troops)if(u.hp&&!this.posted(u)&&groups.has(u.group))returning.push(u.slot)
    }
    if(returning.length)sendFieldOrder(this.b,0,returning,{mission:'return',site:-1,post:-1,x:0,y:0})
  }

  // An explicit Follow/Hold/Charge after staging at a map flag returns
  // control of the summoned ranks to the commander, leaving homes alone.
  lead(){
    this.tactics.clear()
    this.rally=undefined
    for(const a of this.postings.values())if(a.called)a.delivered=false
    this.refresh()
  }
  advance(){
    this.drill.advance()
    this.refresh()
  }
  refresh(){
    const b=this.b, h=b.game.heroes[0], f=b.frontier!,units=b.units(0)
    const next=empty(),posts=new Map<number,BannerPost>()
    for(const t of f.towns)if(this.held(t.id)){
      posts.set(t.id,{town:t.id,role:this.drill.role(t),slots:[],stationed:0,guards:0,marching:0,joined:0,
        center:xy(t),drill:this.drill.progress(t),nextBatch:this.drill.batch(t),
        seconds:this.drill.seconds(t),paused:this.drill.paused(t)})
    }
    if(this.held(-1))posts.set(-1,{town:-1,role:'shield',slots:[],stationed:0,guards:0,marching:0,joined:0,
      center:xy(CAMPS[0]),drill:0,seconds:0,nextBatch:0})
    for(const [town,i] of this.captains){
      const p=posts.get(town)
      if(!p||!this.posted(units[i])){this.captains.delete(town);this.postings.delete(units[i]);continue}
      p.captainSlot=i
      p.captain=f.view.comrades?.[i]
    }
    for(const p of this.posts)if(!posts.has(p.town)){
      this.announced.delete(p.town)
      this.previous.delete(p.town)
      if(p.slots.length)this.announce('lost',p.town,p.slots.length)
    }
    let assembled=0,dispatched=false
    const unavailable:number[]=[],homeSlots:number[]=[]
    const destination=this.rally??h
    for(const u of units){
      let a=this.postings.get(u)
      if(a&&a.serial!==u.serial){this.postings.delete(u);a=undefined}
      if(a&&!posts.has(a.town)){
        // Survivors of a lost post fall back to the closest safe flag.
        const fallback=[...posts.values()].sort((x,y)=>dist2(x.center,u)-dist2(y.center,u))[0]
        if(fallback)a.town=fallback.town
        else {this.postings.delete(u);a=undefined}
      }
      if(a)a.target=undefined
      if(!u.hp){
        this.tactics.forget(u)
        if(u.slot===h.slot&&h.hp)next.assigned++
        continue
      }
      const directive=this.tactics.directive(u)
      const fieldOrder=directive?directive!=='follow'||!!this.rally:!this.rally&&h.order!=='follow'
      if(this.busy(u)||(a?.called&&fieldOrder)){
        if(u.duty||u.captive||u.recovering||u.slot===b.teams[0].crew||u.slot===b.teams[0].assetSlot)unavailable.push(u.slot)
        else if(a?.called){
          const p=posts.get(a.town)!
          p.deployed=(p.deployed??0)+1
          dispatched=true
        }
        next.assigned++
        continue
      }
      if(!a){
        next.party++
        if(dist2(u,destination)<260**2)assembled++
        continue
      }
      posts.get(a.town)!.slots.push(u.slot)
    }
    let flagIndex=0
    const called=[...posts.values()].reduce((n,p)=>n+p.slots.filter(i=>this.postings.get(units[i])!.called).length,0)
    const width=Math.ceil(Math.sqrt(called))
    for(const p of posts.values()){
      const home=p.center
      const homeCount=p.slots.filter(i=>!this.postings.get(units[i])!.called).length
      const alarm=homeCount?homeAlarm(b,0,home,p.town<0?HOME_RADIUS:360):undefined
      let x=0,y=0,arrived=0
      for(const i of p.slots){
        const u=units[i],a=this.postings.get(u)!
        if(a.called){
          if(this.rally){
            const n=flagIndex++,line=Math.min(width,called-Math.floor(n/width)*width)
            a.target={x:this.rally.x+(n%width-(line-1)/2)*27,
              y:this.rally.y+(Math.floor(n/width)-(Math.ceil(called/width)-1)/2)*26}
            b.constrain(a.target,0)
          }
          const goal=a.target??h
          if(dist2(goal,u)<(this.rally?105:206)**2)a.delivered=true
          if(!a.delivered&&!a.target)a.target=xy(h)
          if(a.delivered)p.joined++
          else {p.marching++;x+=u.x;y+=u.y}
          if(dist2(u,destination)<260**2)arrived++
        }else{
          homeSlots.push(i)
          const n=p.stationed++,row=Math.floor(n/8)
          const columns=Math.min(8,homeCount-row*8)
          a.target=alarm?guardPost(u,alarm,home):
            {x:home.x+(n%8-(columns-1)/2)*27,y:home.y+170+row*26}
          b.constrain(a.target,0)
          if(dist2(u,home)>380**2&&dist2(u,a.target)>120**2){
            const column=p.returning??={x:0,y:0,count:0}
            column.x+=u.x;column.y+=u.y;column.count++
          }
        }
        if(a.target)next.detached.push(i)
      }
      const n=p.marching+p.joined
      if(p.marching)p.center={x:x/p.marching,y:y/p.marching}
      if(p.returning){
        p.returning.x/=p.returning.count
        p.returning.y/=p.returning.count
      }
      const watch=Math.ceil((p.slots.length+(p.deployed??0))*(p.town<0?HOME_SHARE[b.teams[0].policy??1]:20)/100)
      p.guards=Math.min(watch,p.stationed,p.slots.filter(i=>i!==p.captainSlot&&!this.postings.get(units[i])!.called).length)
      next.available+=p.stationed-p.guards
      next.marching+=p.marching
      next.joined+=p.joined
      assembled+=arrived
      if(n&&arrived>=Math.ceil(n*.75)&&(this.previous.get(p.town)??0)<Math.ceil(n*.75))
        this.announce('arrived',p.town,arrived)
      this.previous.set(p.town,Math.max(arrived,this.previous.get(p.town)??0))
    }
    this.posts=[...posts.values()]
    if(!this.posts.length)this.all=false
    this.detached=next.detached
    this.homeSlots=homeSlots
    this.unavailable=unavailable
    this.party=next.party
    this.assigned=next.assigned
    this.available=next.available
    this.joined=next.joined
    this.marching=next.marching
    this.active=this.joined+this.marching>0||dispatched
    if(!this.active)this.rally=undefined
    if(!this.hundred&&assembled>=100&&this.active){
      this.hundred=true
      this.announce('army',-1,assembled)
    }
  }
}
