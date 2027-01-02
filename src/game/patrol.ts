import type {Infantry} from './army'
import type {Basin} from './basin'
import {CROSSINGS} from './atlas'
import {TYPES,type Dispatch} from './content'
import type {FrontierWagon} from './frontier'
import {sendFieldOrder} from './fieldCommand'
import {dist2,MID,type Side,type Vec} from './model'

type Duty='march'|'hold'|'escort'|'answer'|'chase'|'recover'|'carry'|'relieved'|'lost'
export type PatrolEvent='ordered'|'escort'|'chase'|'recover'|'carry'|'hold'|'wound'|'relief'|'lost'|
  'arrive'|'plunder'|'saved'|'recovered'|'quiver'|'escaped'|'peace'|'trade'|'returned'|'witness'|'survivors'|'bell'
export type DispatchNote={kind:PatrolEvent;at:number;en:string;zh:string}
export type Watch=Vec & {
  id:number;captain:number;owner?:Side;since:number;duty:Duty;changed:number;men:number;start:number
  wounded?:number;returned?:number;families?:number;conclusion?:'saved'|'recovered'|'escaped'
  safe?:number;visits:number;ended?:number;survivors?:number;notes:DispatchNote[]
  casualties?:number;raided?:number;rescuedAt?:number;recoveredAt?:number
  escortedAt?:number;pursuedAt?:number;revisited?:number
  bellAt?:number;familyAid?:boolean
}
export type PatrolView={
  trial?:'away'|'pursuit'
  leader?:number
  offer?:Vec & {count:number}
  watch?:Watch
  sites?:Watch[]
}
const point=(a:Vec)=>({x:a.x,y:a.y})
const bridge=(y:number)=>({x:MID.x,y})
const close=(a:Vec,b:Vec,r:number)=>dist2(a,b)<r*r

// The post is the order. Only the company's current rally point moves.
// Keep identity, the actual cart and any pursuit private to the simulation.
export class Patrol {
  readonly view:PatrolView={}
  private orderRef?:Dispatch
  private serial=-1
  private staged?:()=>void
  private wagon?:FrontierWagon
  private witnessed=false
  private sighted?:Vec & {at:number}
  private cargoSeen=false
  private started=false
  private nextLook=0
  private signalled=false
  private away=new Set<Watch>()
  private roster=new Map<number,number>()
  private escorts=new WeakMap<FrontierWagon,Watch>()
  private ready=false
  private lastOutcome=-1
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  private get frontier(){return this.b.frontier!}
  // There is one Mara and one physical crossing. A watch keeps its original
  // captain's orders even while Mara is wounded or a roster slot is reused.
  private get owner(){
    if(!this.b.game.partner)return 0
    const w=this.view.watch
    if(w?.owner!==undefined&&w.ended===undefined)return w.owner
    const m=this.frontier.view.fellowship?.find(a=>a.name==='Mara')
    return m?this.b.units(0)[m.index].captain??0:0
  }
  snapshot(){
    if(this.owner===this.b.game.seatId)return this.view
  }
  private member(w:Watch,u:Infantry|undefined){
    return !!u&&!u.side&&u.group===w.id&&(!this.b.game.partner||(u.captain??0)===(w.owner??this.owner))
  }
  private get mara(){
    const j=this.b.journey!
    // Bridge command used to rely on the whole party's automatic promotion.
    return this.frontier.view.fellowship?.find(a=>a.name==='Mara'&&
      (a.rank===2||(a.rank===1&&j.stewards&&j.seat>=0)))
  }
  private get road(){return this.b.journey!.road}
  private get squad(){return this.b.teams[0].squads}
  private nearest(at:Vec,radius:number){
    let y:number|undefined,d=radius*radius
    for(const candidate of CROSSINGS){
      const post=bridge(candidate),gap=dist2(at,post)
      if(gap<d&&this.b.survey[0].known(post)){d=gap;y=candidate}
    }
    return y
  }
  private note(kind:PatrolEvent,en:string,zh:string,w=this.view.watch!){
    w.notes.unshift({at:this.now,kind,en,zh})
    if(w.notes.length>16)w.notes.splice(15,1)
  }
  stage(trial:'away'|'pursuit',begin:()=>void){
    this.view.trial=trial
    this.staged=begin
    this.refresh()
  }
  private volunteers(){
    const team=this.b.teams[0],m=this.mara,h=this.hero,people=this.frontier.view.comrades
    if(!m||!h.hp||h.back||h.slot!==-1||!this.squad.includes(null))return
    const troops=this.b.units(0),c=troops[m.index]
    const army=this.b.journey?.stewards&&this.b.journey.banners
    if(!c?.hp||c.away||c.group||c.guard||c.duty||c.captive||c.recovering||m.down||army?.stationed(c))return
    if(this.b.game.partner&&c.captain!==this.b.game.seatId)return
    const others=troops.filter(u=>u.hp&&!u.away&&close(u,c,580)&&!u.group&&!u.guard&&!u.duty&&!u.captive&&!u.recovering&&
      (!this.b.game.partner||u.captain===c.captain)&&!people?.[u.slot]&&!army?.stationed(u)&&u.slot!==team.assetSlot&&u.slot!==team.crew&&!TYPES[u.kind].air&&!TYPES[u.kind].major)
      .sort((a,b)=>dist2(a,c)-dist2(b,c)).slice(0,5)
    if(others.length)return [m.index,...others.map(u=>u.slot)]
  }
  private refresh(){
    delete this.view.offer
    const m=this.mara
    this.view.leader=m&&!m.down&&!this.b.journey?.banners?.captainHome(this.b.units(0)[m.index])?m.index:undefined
    if(this.view.leader===undefined||(this.view.watch&&this.view.watch.ended===undefined))return
    const y=this.nearest(this.hero,570)
    if(y===undefined)return
    const slots=this.volunteers()
    if(slots)this.view.offer={...bridge(y),count:slots.length}
    return slots
  }
  dispatch(intent?:string){
    if(this.owner!==this.b.game.seatId)return false
    const slots=this.refresh(),post=this.view.offer
    if(!post||!slots||intent!==undefined&&intent!=='watch:'+post.y+':'+post.count)return false
    const result=sendFieldOrder(this.b,0,slots,{...point(post),mission:'guard',site:-1,post:-1})
    return typeof result==='number'&&this.view.watch?.id===result
  }
  onDuty(u:Infantry,y:number){
    const w=this.view.watch,q=this.b.squadsFor(u)[u.group-1]
    if(w&&this.member(w,u)&&w.y===y&&w.ended===undefined&&q&&q===this.orderRef&&q.mission==='guard'&&q.captain===w.captain)return w
  }
  order(q:Dispatch,id:number){
    const m=this.mara
    if(!m||q.mission!=='guard'||q.site>=0||q.post>=0)return
    const c=this.b.units(0)[m.index],y=this.nearest(q,235)
    if(!c.hp||c.away||c.group!==id||this.b.squadsFor(c)[id-1]!==q||c.captive||m.down||y===undefined)return
    const old=this.view.watch
    q.captain=m.index
    this.orderRef=q
    if(old&&old.id===id&&old.y===y&&old.ended===undefined&&!old.wounded&&this.serial===c.serial)return
    if(old&&old.ended===undefined){
      old.ended=this.now
      old.duty='relieved'
      old.men=0
    }
    this.serial=c.serial
    this.wagon=undefined
    this.sighted=undefined
    this.witnessed=this.cargoSeen=this.started=this.ready=this.signalled=false
    this.nextLook=0
    this.roster.clear()
    this.lastOutcome=this.road.outcome?.at??-1
    this.view.watch={...bridge(y),captain:m.index,...(this.b.game.partner&&{owner:this.b.game.seatId}),id,since:this.now,duty:'march',changed:this.now,
      start:q.left,men:q.left,visits:0,notes:[]}
    const sites=this.view.sites??=[]
    const previous=sites.findIndex(s=>s.y===y)
    if(previous>=0)this.away.delete(sites.splice(previous,1)[0])
    sites.push(this.view.watch)
    this.countLosses(this.view.watch,true)
    delete this.view.offer
    this.note('ordered','Mara took command of '+q.left+' at the crossing.','玛拉率领 '+q.left+' 人守卫渡口。')
    if(this.staged){
      const begin=this.staged
      this.staged=undefined
      this.started=this.b.journey!.crossing.patrol(y,true)
      begin()
    }
    this.decide(this.view.watch,q)
  }
  private move(w:Watch,q:Dispatch,duty:Duty,p:Vec){
    q.x=p.x;q.y=p.y
    if(duty===w.duty)return false
    w.duty=duty
    w.changed=this.now
    return true
  }
  private deliver(w:Watch,q:Dispatch){
    const cargo=this.road.cargo
    if(!cargo?.cart||cargo.yBridge!==w.y||cargo.carrier===undefined||
      !this.member(w,this.b.units(0)[cargo.carrier]))return false
    this.cargoSeen=true
    if(this.move(w,q,'carry',cargo.cart))this.note('carry',
      'A guard picked up the chest and set out for the waiting wagon.','一名守卫拾起宝箱，向等候的马车赶去。')
    return true
  }
  private countLosses(w:Watch,active:boolean){
    const troops=this.b.units(0)
    for(const [slot,serial] of this.roster){
      const u=troops[slot]
      if(u.serial!==serial||(!u.hp&&this.hero.slot!==slot)){
        w.casualties=(w.casualties??0)+1
        this.roster.delete(slot)
      }else if(!active||!this.member(w,u))this.roster.delete(slot)
    }
    if(active)for(const u of troops)if(u.hp&&this.member(w,u))this.roster.set(u.slot,u.serial)
  }
  private decide(w:Watch,q:Dispatch){
    const b=this.b,c=b.units(0)[w.captain],v=this.road
    const seen=(p:Vec)=>b.survey[0].live(p)&&close(p,w,1250)&&
      (close(c,p,580)||b.units(0).some(u=>u.hp&&this.member(w,u)&&close(u,p,340)))
    const crossing=b.journey!.crossing
    if(!this.started&&this.now>=this.nextLook&&close(c,w,570)){
      this.started=crossing.patrol(w.y)
      this.nextLook=this.now+120
    }
    if(!this.signalled&&!this.view.trial&&close(c,w,274)){
      this.signalled=true
      crossing.signal(w.y)
    }
    const raid=v.watch?.y===w.y?v.watch:undefined
    const thief=raid?.thief===undefined?undefined:b.creatures.find(a=>a.id===raid.thief&&a.hp&&seen(a))
    if(thief)this.sighted={...point(thief),at:this.now}
    const cargo=v.cargo?.yBridge===w.y&&seen(v.cargo)?v.cargo:undefined
    if(cargo)this.cargoSeen=true
    // Protect a real evacuation first. Once committed, do not drop the
    // wagon mid-ambush for a more lucrative pursuit.
    const carts=this.frontier.wagons
    if(!this.wagon||!carts.includes(this.wagon)||this.wagon.escort?.saved||this.wagon.escort?.lost)
      this.wagon=carts.find(a=>a.escort&&!a.escort.saved&&!a.escort.lost&&a.load&&close(a,w,630)&&seen(a))
    const a=this.wagon,e=a?.escort
    if(a&&e&&!e.lost&&!e.saved&&this.frontier.wagons.includes(a)&&seen(a)){
      this.move(w,q,'escort',a)
      if(!this.escorts.has(a)){
        this.escorts.set(a,w)
        w.escortedAt=this.now
        this.note('escort','Mara turned her company toward the wagon. '+a.load+' civilians needed cover.',
          '玛拉率队转身护送马车上的 '+a.load+' 名平民。')
      }
      if(thief&&!w.notes.some(n=>n.kind==='witness'))this.note('witness',
        'Mara saw the thief flee. She stayed with the civilians.','玛拉看见盗贼逃跑了。她选择留下保护平民。')
      return
    }
    if(cargo&&cargo.carrier===undefined){
      if(this.move(w,q,'recover',cargo))this.note('recover','The chest fell on the road. Mara sent the company to retrieve it.','宝箱掉在路上，玛拉带队前去取回。')
      return
    }
    if(this.sighted&&this.now-this.sighted.at<135&&w.men>=2&&!w.conclusion&&!this.cargoSeen){
      this.move(w,q,'chase',this.sighted)
      if(w.pursuedAt===undefined){
        w.pursuedAt=this.now
        this.note('chase','Mara left the bridge to catch the thief.','玛拉离开渡口，出击追赶盗贼。')
      }
      return
    }
    const alarm=crossing.alarm(w.y)
    if(alarm&&w.men>=2&&!this.sighted&&close(c,alarm,630)){
      this.move(w,q,'answer',b.survey[0].known(alarm)?alarm:{x:w.x+Math.sign(alarm.x-w.x)*190,y:w.y})
      return
    }
    const arrived=close(c,w,166)
    if(this.move(w,q,arrived?'hold':'march',w)&&arrived&&!this.ready){
      this.ready=true
      this.note('hold','Mara reached the crossing with '+w.men+' standing.','玛拉抵达渡口，队伍尚有 '+w.men+' 人。')
    }
  }
  quiverRestored(y:number){
    const w=this.view.watch
    if(!w||w.y!==y||w.ended!==undefined||!this.sighted)return
    this.sighted=undefined
    this.note('quiver','The blue quiver is back on its wagon.','蓝箭袋已回到马车上。')
  }
  answered(w:Watch,sheltered:boolean){
    if(w!==this.view.watch||w.ended!==undefined)return
    if(w.bellAt===undefined||sheltered&&!w.familyAid)this.note('bell',sheltered?
      'Sheltered families sent a runner to our wounded.':'The merchants sent a runner to our wounded.',
      sheltered?'获救的平民派人赶来救护伤兵。':'商人派人赶来救护伤兵。',w)
    if(sheltered)w.familyAid=true
    w.bellAt=this.now
  }
  arrival(cart:FrontierWagon){
    const w=this.escorts.get(cart)
    if(!w)return
    this.escorts.delete(cart)
    if(this.wagon===cart)delete this.wagon
    if(cart.escort?.helped){
      w.families=(w.families??0)+cart.load
      w.rescuedAt=this.now
      this.note('arrive',cart.load+' civilians reached safety and opened a sanctuary.',
        cart.load+' 名平民平安抵达，接纳他们的城镇建起了庇护所。',w)
      return w.y
    }else if(cart.escort?.lost){
      const lost=(cart.escort.originalLoad??cart.load)-cart.load
      w.raided=(w.raided??0)+lost
      this.note('plunder','The wagon was looted. Only '+cart.load+' civilians made it through.',
        '马车遭到劫掠，只有 '+cart.load+' 名平民抵达。',w)
    }else this.note('plunder',cart.load+' civilians made it through. They finished the road without the watch.',
      cart.load+' 名平民抵达，马车未能得到充分保护。',w)
  }
  private results(w:Watch){
    const {outcome:o,peace}=this.road
    if(o&&o.y===w.y&&o.at>this.lastOutcome&&o.at>=w.since&&
      (o.kind==='saved'?o.watchSince===w.since:this.witnessed||this.sighted||this.cargoSeen)){
      this.lastOutcome=o.at
      w.conclusion=o.kind
      if(o.kind==='escaped')this.note('escaped','The stolen cargo never came back. The thief escaped the watch.','货物未能追回，盗贼逃过了守卫。')
      if(o.kind==='saved')this.note('saved','The watch stopped a raider at the wagon. The cargo crossed intact.','守卫击退了劫匪，货物完好过桥。')
      if(o.kind==='recovered'){
        w.recoveredAt=o.at
        const yours=o.slot!==undefined&&o.slot>=0&&this.member(w,this.b.units(0)[o.slot])
        this.note('recovered',yours?'A guard brought the chest back to the wagon.':'The stolen cargo was returned to the wagon.',
          yours?'守卫队员将宝箱送回了马车。':'失窃的货物已送回马车。')
      }
    }
    if(o&&w.conclusion&&o.at===this.lastOutcome&&!this.road.watch&&w.survivors===undefined){
      w.survivors=o.survivors
      if(o.survivors)this.note('survivors',o.survivors===1?'One raider got away.':o.survivors+' raiders got away.',
        o.survivors+' 名劫匪逃脱了。')
    }
    if(peace?.y===w.y&&peace.at>=w.since&&(w.conclusion||this.witnessed)){
      if(w.safe===undefined){
        w.safe=peace.at
        this.note('peace','The ambush is over. The company is watching for the next caravan.','伏击结束，队伍正等候下一辆商车。')
      }
      if(peace.visits>w.visits){
        if(!w.visits)this.note('trade','A loaded caravan crossed safely after the fighting.','战斗结束后，第一辆满载货物的商车平安过桥。')
        w.visits=peace.visits
      }
    }
  }
  advance(){
    if(this.now%6)return
    const g=this.b.game
    if(g.partner&&this.owner!==g.seatId)return g.withPartner(()=>this.tick())
    this.tick()
  }
  private tick(){
    const hero=this.hero
    if(hero.hp&&!hero.back)for(const site of this.view.sites??[]){
      if(!close(hero,site,780))this.away.add(site)
      else if(close(hero,site,385)&&this.b.survey[0].live(site)&&this.away.delete(site)){
        site.revisited=this.now
        const peace=this.road.peace
        if(peace?.y===site.y&&peace.at>=site.since&&site.ended!==undefined)
          site.visits=Math.max(site.visits,peace.visits)
      }
    }
    const w=this.view.watch
    if(!w){if(this.now%12===0)this.refresh();return}
    const q=this.squad[w.id-1],c=this.b.units(0)[w.captain]
    if(w.wounded&&!w.returned&&c.hp&&this.mara?.returned&&this.mara.returned>=w.wounded){
      w.returned=this.now
      this.note('returned',w.ended?'Mara recovered beside you. Her watch has ended.':'Mara recovered beside you. Her survivors are still on watch.',
        w.ended?'玛拉回到你身边，值守任务已结束。':'玛拉回到你身边，幸存的部下仍在守卫渡口。')
    }
    if(w.ended!==undefined){if(this.now%12===0)this.refresh();return}
    const ordered=q&&q===this.orderRef&&q.mission==='guard'
    this.countLosses(w,!!ordered)
    w.men=ordered?q.left:0
    if(ordered)w.start=Math.max(w.start,q.start)
    const present=c.hp&&this.member(w,c)&&c.serial===this.serial
    if(!w.wounded&&!present&&!c.hp&&hero.slot!==w.captain){
      w.wounded=this.now
      this.note('wound',w.men?'Mara fell. The survivors kept her last orders.':'Mara fell at the crossing.',
        w.men?'玛拉负伤倒下，幸存者继续执行她的命令。':'玛拉在渡口负伤倒下。')
    }
    if(!ordered||(!present&&!w.wounded&&hero.slot!==w.captain)){
      const news=this.b.teams[0].squadNews
      const wiped=!q&&news?.id===w.id&&news.event==='lostSquad'&&news.at>=w.since
      w.duty=wiped||(!q&&!c.hp)?'lost':'relieved'
      w.men=0
      if(ordered)Object.assign(q,point(w))
      w.ended=this.now
      if(w.duty==='lost')this.note('lost','The company was lost at the crossing.','渡口守卫队全军覆没。')
      else this.note('relief','New orders ended Mara’s watch.','新命令结束了玛拉的守卫任务。')
      return
    }
    if(!this.deliver(w,q)){
      if(!w.wounded&&hero.slot!==w.captain)this.decide(w,q)
      else if(w.duty==='escort'&&this.wagon&&!this.wagon.escort?.saved&&!this.wagon.escort?.lost&&
        this.frontier.wagons.includes(this.wagon)&&this.b.survey[0].live(this.wagon))this.move(w,q,'escort',this.wagon)
      else this.move(w,q,'hold',w)
    }
    if(this.road.watch?.y===w.y&&this.road.watch.men.some(id=>this.b.creatures.some(a=>a.id===id&&a.hp&&close(a,w,590)&&this.b.survey[0].live(a))))
      this.witnessed=true
    this.results(w)
  }
}
