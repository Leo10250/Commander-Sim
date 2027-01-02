import { companyVictory } from './companies'
import { holdsTown } from './captainFront'
import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import { CAMPS, FIELD, clamp, dist2, type Vec } from './model'
import { isWater } from './map'
import { RivalCampaign, invading, type InvasionReport } from './rivalCampaign'

export type Invader='orc'|'rival'|'dead'
export type Flag=Invader|'ours'|'free'
export type Invasion={
  town:number // -1 is the home camp
  foe:Invader
  from?:number
  route?:number
  near:boolean
  engaged?:number
  since:number
}
export type ConquestView={
  rival?:import('./rivalEconomy').RivalView
  search?:Vec
  invasion?:InvasionReport
  fronts:Invasion[]
  lost:{town:number; flag:Flag}[]
}
export type WarReport=
  | {kind:'territory';town:number;flag:Flag;home:boolean;route?:number}
  | {kind:'front';town:number;foe:Invader;from?:number;route?:number;state:'incoming'|'held';squad?:number}
  | {kind:'siege';state:'sighted'|'breached'|'sealed'}

export const station=(p:Vec,q:Vec)=>dist2(q,p)<118**2
export const homeCamp=-1

// Track the last flag actually witnessed at each square. Losing our own
// lookout gives us one final report, never ongoing vision of that town.
export class Conquest {
  private rival:RivalCampaign
  readonly view:ConquestView={fronts:[],lost:[]}
  private flags=new Map<number,Flag|'ally'>()
  private routes=new Map<number,number>()
  private sighted=false
  private open?:boolean
  private sealedSince?:number

  constructor(private b:Basin){
    this.rival=new RivalCampaign(b)
    for(const t of b.frontier!.towns)if(holdsTown(b,t)||b.survey[0].live(t))this.flags.set(t.id,this.flag(t))
    this.recon()
  }
  // The council knows the rival's market road. Only the arrival of eyes
  // on the ground reveals banners, terrain and the actual camp. Sweep the
  // approaches in order of distance from the scouts, using charted cells.
  private recon(){
    const b=this.b,t=b.teams[0],seen=b.survey[0],v=this.view,market=b.sites[1]
    const patrols=t.squads.filter(q=>q?.searching && q.mission!=='return')
    if(t.sightedAt!==undefined) {
      delete v.search
      for(const q of patrols)if(q){
        const army=b.journey?.banners
        delete q.searching
        if(army?.standingOrders){army.finishOrder(q);continue}
        // Staged battle drills still hold at the sighting.
        q.x=q.center.x
        q.y=q.center.y
      }
      return
    }
    if(v.search && !seen.known(v.search))return
    const origin=patrols[0]?.center??b.game.heroes[0]
    const approach={x:Math.round(market.x/320)*320,y:Math.round(market.y/320)*320}
    let next:Vec|undefined
    if(!seen.known(approach)&&!seen.known(market)&&!isWater(approach,b.freeze))next=approach
    else {
      for(const radius of [1180,820,1520]){
        for(let i=0;i<20;i++){
          const a=i*Math.PI/10
          const p={x:clamp(approach.x+Math.cos(a)*radius,100,FIELD.width-100),
            y:clamp(approach.y+Math.sin(a)*radius,100,FIELD.height-100)}
          if(seen.known(p)||isWater(p,b.freeze))continue
          if(!next||dist2(p,origin)<dist2(next,origin))next=p
        }
        if(next)break
      }
    }
    v.search=next
    if(next)for(const q of patrols)if(q)Object.assign(q,next)
    if(!next&&b.journey?.banners?.standingOrders)for(const q of patrols)if(q)b.journey.banners.finishOrder(q)
  }
  private flag(t:FrontierTown):Flag|'ally' {
    return this.b.journey!.unliving.occupied(t)?'dead':t.orcs?'orc':holdsTown(this.b,t)?'ours':
      t.owner===1||t.owner===0&&this.b.game.kingdoms==='war'?'rival':t.owner===0?'ally':'free'
  }
  private get towns(){return this.b.frontier!.towns}
  private routesAt(t:FrontierTown){
    // Only name a known link with an actual friendly endpoint. Keep the
    // last working route through a siege, even after trading has stopped.
    const f=this.b.frontier!
    const active=f.wagons.find(w=>w.from===t.id||w.to===t.id)
    const other=active&&(active.from===t.id?active.to:active.from)
    const neighbor=other!==undefined && this.towns[other].owner===0 ? other :
      f.roads.find(([a,c])=>a===t.id&&this.towns[c].owner===0||c===t.id&&this.towns[a].owner===0)?.find(i=>i!==t.id)
    if(neighbor!==undefined)this.routes.set(t.id,neighbor)
    else this.routes.delete(t.id)
  }
  private witness(t:FrontierTown) {
    const b=this.b,prev=this.flags.get(t.id),wasOurs=prev==='ours'
    if(!wasOurs && !holdsTown(b,t) && !b.survey[0].live(t))return
    const observed=this.flag(t),flag=observed==='ally'?'free':observed
    if(flag==='ours')this.routesAt(t)
    if(prev===observed)return
    this.flags.set(t.id,observed)
    const lost=this.view.lost.find(q=>q.town===t.id)
    if(flag==='ours'){
      if(lost)this.view.lost.splice(this.view.lost.indexOf(lost),1)
    }else if(lost)lost.flag=flag
    else if(wasOurs)this.view.lost.push({town:t.id,flag})
    // A first glimpse of a foreign flag doesn't prove a conquest.
    if(prev===undefined || (flag==='free'&&!wasOurs))return
    // A new war with the other ruler does not itself change a flag.
    if(prev==='ally'&&flag==='rival'&&t.owner===0)return
    if(flag==='dead' && b.journey!.reports.some(e=>e.kind==='moon' && e.state==='fallen' && e.town===t.id && e.at>=b.game.tick-6))return
    if(flag==='ours')companyVictory(b,'capture',t.id,t)
    b.journey!.report({kind:'territory',town:t.id,flag,home:wasOurs||!!lost||flag==='ours',
      route:wasOurs?this.routes.get(t.id):undefined})
  }

  advance(driveRival=true,currentInvasion?:InvasionReport){
    const b=this.b,j=b.journey!,g=b.game,now=g.tick,seen=b.survey[0],f=b.frontier!
    const peace=j.peaceAt!==undefined
    const invasion=this.view.invasion=peace?undefined:driveRival?this.rival.advance():currentInvasion
    if(!peace)this.recon()
    for(const t of this.towns)this.witness(t)
    if(!peace&&b.teams[0].sightedAt!==undefined && seen.live(CAMPS[1])){
      if(!this.sighted){
        this.sighted=true
        this.open=g.exposed[1]
        j.report({kind:'siege',state:'sighted'})
      }else if(g.exposed[1]){
        if(!this.open)j.report({kind:'siege',state:'breached'})
        this.open=true
        this.sealedSince=undefined
      }else if(this.open){
        // Soldiers briefly swap places on the ring. Announce a sustained
        // closure, but always call out the next opportunity to strike.
        this.sealedSince??=now
        if(now-this.sealedSince>=90){
          j.report({kind:'siege',state:'sealed'})
          this.open=false
        }
      }
    }else this.sealedSince=undefined
    const previous=this.view.fronts, current:Invasion[]=[]
    const alarm=(town:number,foe:Invader,near:boolean,source?:FrontierTown)=>{
      const old=previous.find(v=>v.town===town&&v.foe===foe)
      const same=current.find(v=>v.town===town&&v.foe===foe)
      if(same){same.near ||= near;return}
      const from=source && seen.known(source)?source.id:old?.from
      const route=this.routes.get(town)
      current.push({town,foe,near,from,route,since:old?.since??now,engaged:old?.engaged??(near?now:undefined)})
      if(!old && !(foe==='dead'&&j.afterlife.moon?.town===town))
        j.report({kind:'front',state:'incoming',town,foe,from,route})
    }
    for(const pack of f.horde?.packs??[]){
      const town=this.towns[pack.to]
      // Riders report the destination of an incoming band, never its
      // coordinates outside vision or an uncharted staging town.
      if(holdsTown(b,town) && pack.count)alarm(town.id,'orc',dist2(pack,town)<410**2,this.towns[pack.from])
    }
    const raid=b.practice.empire?.report.raid
    const rivals=[g.heroes[1],...b.units(1)].filter(u=>u.hp&&seen.live(u))
    const column=j.pass?.vigil?.raid
    const raiders=column&&b.teams[1].squads[column.group-1]?.ordered===column.ordered?column.group:undefined
    for(const id of b.realms?j.pledged:[homeCamp,...j.pledged]){
      const t=this.towns[id],p=t??CAMPS[0]
      // A column bound for the road can skirt several towns. Only report
      // a second fight if it enters the town's actual danger radius.
      const close=rivals.some(u=>dist2(u,p)<(t&&raiders&&'group' in u&&u.group===raiders?225:445)**2)
      const heading=raid && raid.count>0 && ['muster','march','battle'].includes(raid.stage) &&
        (id===homeCamp?raid.target===-1:t.site>=0&&raid.target===t.site)
      if(close||heading||(invading(invasion)&&invasion?.town===id))
        alarm(id,'rival',close,heading?this.towns.find(t=>t.site===raid.source):undefined)
      if(!t)continue
      const moon=j.afterlife.moon
      const coming=moon?.town===id&&(now<moon.rises||moon.remaining>0)
      const attack=j.afterlife.bells.some(q=>q.town===id && q.state==='blight' && (q.siege??0)>0)
      if(coming||attack)alarm(id,'dead',attack||!!(coming&&now>=moon.rises))
    }
    for(const old of previous){
      const t=this.towns[old.town]
      if(t && !holdsTown(b,t) || current.some(a=>a.town===old.town&&a.foe===old.foe))continue
      // A passing scout is not a battle. The Moon records its own result.
      if(old.engaged===undefined || old.foe==='dead' || now-old.since<120)continue
      const squad=b.teams[0].squads.findIndex(q=>q&&q.left&&station(t??CAMPS[0],q)&&dist2(q.center,t??CAMPS[0])<420**2)
      companyVictory(b,'defense',old.town,t??CAMPS[0])
      j.report({kind:'front',state:'held',town:old.town,foe:old.foe,squad:squad>=0?squad+1:undefined},
        b.deeds?.defend(old.town,t??CAMPS[0]))
    }
    this.view.fronts=current.sort((a,c)=>Number(c.near)-Number(a.near)||Number(a.town!==homeCamp)-Number(c.town!==homeCamp)||a.since-c.since)
  }
}
