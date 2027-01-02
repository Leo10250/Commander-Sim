import type { Bell, Dead, DeadRole } from './afterlife'
import type { Basin } from './basin'
import { companyVictory } from './companies'
import { DAY_SECONDS, PHASE_SECONDS } from './campaignTime'
import { localEncounter } from './calendar'
import type { WorldEvent } from './content'
import type { FrontierTown } from './frontier'
import { dist2, facing, type Side } from './model'
import type { Unliving } from './unliving'

export type MoonReport = {
  kind:'moon'
  state:'warning'|'silent'|'held'|'fallen'|'withdrawn'
  town?:number
}

export type MoonView = {
  town:number
  at:number
  rises:number
  ends:number
  remaining:number
  siege:number
  echoes?:number
}

const night = 40 * 60
const firstWarning = 42 * 60
const respite = 155 * 60

// The calendar's old four-lane outbreak is a different encounter. Here the
// bells can open a second front while the king and his court keep marching.
export class BloodMoon {
  private next = 0
  private first = true
  private bell?:Bell
  private silent = false
  private source?:Bell
  private defender?:Side
  constructor(private b:Basin,private u:Unliving){}
  private get now(){return this.b.game.tick}
  private get towns(){return this.b.frontier!.towns}
  private get v(){return this.u.view}

  // Only project the threatened square onto the map. Its bell of origin
  // stays in the fog. Never pass the local siege into Encounters.finish(),
  // which would disband unrelated seasonal enemies and clear their bites.
  get event():WorldEvent|undefined{
    const q=this.v.moon
    if(!q)return
    const {x,y}=this.towns[q.town],active=this.now>=q.rises
    return {name:'blood',serial:-q.at-1,route:0,stage:this.b.stage,active,points:[{x,y}],
      warning:(q.rises-q.at)/60,duration:(q.ends-q.rises)/60,left:((active?q.ends:q.rises)-this.now)/60,
      startedAt:active?q.rises:undefined,remaining:active?q.remaining:undefined}
  }

  private held(t:FrontierTown){
    return t.owner===0 && (t.site>=0?this.b.sites[t.site]:this.b.wilderness[t.wild]).owner===0
  }

  warn(delay=14,at?:number){
    const j=this.b.journey!,v=this.v
    const {game,realms}=this.b
    if(realms && !j.founded && game.seatId===0 && realms.founded(1)){
      game.asCaptain(1,()=>this.warn(delay,at))
      return
    }
    if(!j.founded || v.moon || this.now<this.next || (at===undefined && this.now-j.foundedAt<firstWarning))return
    if(j.memory && at===undefined){
      // Give the player a full stretch of daylight after coronation. A
      // warning can only herald a real night, and never a second invasion.
      const time=(this.now/60)%DAY_SECONDS,dusk=PHASE_SECONDS*3
      if(this.now-j.foundedAt<4*60*60 || time<dusk-35 || time>dusk+25 || j.conquest?.invasion)return
      delay=Math.max(25,Math.ceil(dusk-time))
    }
    const sources=v.bells.filter(t=>t.state==='black')
    if(!sources.length){
      if(!this.silent)j.report({kind:'moon',state:'silent'})
      this.silent=true
      this.first=false
      return
    }
    const target=this.towns.filter(t=>this.held(t) && (!realms || realms.founded(realms.owner(t)??game.seatId)) &&
      !v.bells.some(p=>p.town===t.id) &&
      (at!==undefined?t.id===at:!t.danger && !this.b.frontier!.horde?.packs.some(p=>p.to===t.id)))
      .sort((a,b)=>Number(a.id===j.seat)-Number(b.id===j.seat)||dist2(j.home,a)-dist2(j.home,b))[0]
    if(!target)return
    this.defender=realms?.owner(target)
    this.source=sources.sort((a,b)=>dist2(a,target)-dist2(b,target))[0]
    this.silent=false
    this.first=false
    const rises=this.now+delay*60
    v.moon={town:target.id,at:this.now,rises,ends:rises+night+(this.u.expanding?20*60:0),remaining:0,siege:0}
    game.asCaptain(this.defender??game.seatId,()=>j.report({kind:'moon',state:'warning',town:target.id}))
  }

  // Secondary fronts resolve in the same simulation as the local defense.
  // A victory at home never ends a siege in a different kingdom.
  private echoes?:{bell:Bell;source:Bell;until:number}[]
  private awakenFronts(until:number,local:number){
    const sources=this.v.bells.filter(t=>t.state==='black')
    const targets=this.towns.filter(t=>t.id>1&&t.id!==local&&t.owner!==0&&
      !this.v.bells.some(p=>p.town===t.id))
    const scores=targets.map(t=>{
      const source=sources.reduce((p,q)=>dist2(t,p)<dist2(t,q)?p:q)
      const fallen=this.v.graves.filter(g=>!g.claimed&&dist2(t,g)<500**2).length
      const score=Math.sqrt(dist2(t,source))-Math.min(7,fallen)*460-(t.orcs||t.owner===1?650:0)
      return {t,source,score}
    }).sort((a,c)=>a.score-c.score)
    for(const {t,source} of scores.slice(0,Math.min(2,sources.length))){
      const bell=this.raiseHost(t,source)
      this.echoes??=[]
      this.echoes.push({bell,source,until})
    }
  }
  private withdraw(bell:Bell,source?:Bell){
    if(bell.state!=='blight')return
    const v=this.v,b=this.b
    v.bells=v.bells.filter(p=>p!==bell)
    b.bites=b.bites.filter(q=>q.bell!==bell.id)
    const column=this.u.hostiles.filter(m=>m.undead.home===bell.id)
    const survivors=column.filter(m=>this.u.expanding&&m.undead.memory&&source?.state==='black')
    for(const m of column){
      this.u.guard.interrupt(m)
      if(survivors.includes(m)||m.undead.role==='standard'&&survivors.some(k=>k.id===m.undead.leader))continue
      this.u.emit('burn',m,m,0,49,39)
      b.wild.retireRoamer(m)
    }
    if(source&&survivors.length){
      this.u.parish.transfer(survivors,source)
      this.u.recordFront('retreated',source,survivors.length,undefined,bell.town)
    }
  }
  private otherSieges(){
    if(!this.echoes?.length||this.now%6)return
    this.echoes=this.echoes.filter(({bell,source,until})=>{
      const party=this.u.hostiles.filter(m=>m.undead.home===bell.id&&m.undead.role!=='standard')
      if(!party.length||this.now>=until||source.state!=='black'||this.towns[bell.town].owner===0){
        this.withdraw(bell,source)
        return false
      }
      this.u.parish.siege(bell,party)
      return bell.state==='blight'
    })
  }

  private rise(t:FrontierTown,source:Bell){
    const q=this.v.moon!
    this.v.blood=q.ends
    this.bell=this.raiseHost(t,source)
    this.bell.known=true
    if(this.u.expanding){
      this.awakenFronts(q.ends,t.id)
      q.echoes=this.echoes?.length
    }
  }

  private raiseHost(t:FrontierTown,source:Bell){
    const u=this.u,bell=u.parish.bell(t,t.id,t.wild<0?undefined:t.wild)
    // Each surviving bell has a real settlement level. The summoner can
    // raise battlefield casualties during the siege, including defenders.
    const roles:DeadRole[]=['giant','caller','revenant','revenant','ghoul','ghoul','ghoul','ghoul']
    if(source.level>=2)roles.push('giant','revenant')
    if(source.level>=3)roles.push('giant')
    if(u.expanding)roles.push('revenant','revenant','ghoul','ghoul')
    const direction=facing(t,source)
    let caller:Dead|undefined
    for(const [i,role] of roles.entries()){
      // The inner ring is the marked, haunted square. Its larger outer
      // host still has to break gates and contend with any watchtowers.
      const a=direction+(i%2?1:-1)*Math.ceil(i/2)*.47
      const r=i===0||i===2||i===4||i===5?134:role==='caller'?401:300+23*(i%3)
      const p={x:t.x+Math.cos(a)*r,y:t.y+Math.sin(a)*r}
      const m=u.spawn(role,p,bell.id)
      if(role==='caller')caller=m
      if(caller&&u.expanding&&(i===3||i===6||i===7)){
        m.undead.escort=caller.id
        Object.assign(m,{x:caller.x+Math.cos(i*2.4)*47,y:caller.y+Math.sin(i*2.4)*47})
      }
      m.undead.pause=this.now+48
      u.emit('raise',m,m,0,54,role==='giant'?89:41)
    }
    u.recordFront('battlefront',bell,roles.length,undefined,source.town)
    return bell
  }

  private finish(state:Exclude<MoonReport['state'],'warning'>){
    const v=this.v,b=this.b,t=v.moon!.town,bell=this.bell
    if(bell)this.withdraw(bell,this.source)
    if(state==='held'){
      companyVictory(b,'defense',t,b.frontier!.towns[t])
      b.award(0,'survived',-v.moon!.at-1)
      b.teams[0].ward=Math.max(15,b.teams[0].ward)
    }
    this.silent=state==='silent'
    this.next=this.now+(this.b.journey!.memory?DAY_SECONDS*60:respite)
    b.journey!.report({kind:'moon',state,town:t},
      state==='held' ? b.deeds?.defend(t,b.frontier!.towns[t]) : undefined)
    delete v.moon
    delete v.blood
    delete this.bell
    delete this.source
    delete this.defender
  }

  advance(){
    const b=this.b,j=b.journey!,v=this.v,q=v.moon
    // Both kingdoms are blue. Keep the warning, siege and award with
    // the threatened town even when the world tick starts on the host.
    const seat=q ? this.defender : !j.founded && b.realms?.founded(1) ? 1 : undefined
    if(seat!==undefined && seat!==b.game.seatId){
      b.game.asCaptain(seat,()=>this.advance())
      return
    }
    this.otherSieges()
    if(!q){
      // The first defense must finish before this can become a decision.
      // An unattended market can last indefinitely. Don't let it block
      // the first moon or reroll unrelated events on the calendar.
      if((this.first || j.memory && !this.silent) && j.founded && this.now%60===0 && this.now-j.foundedAt>=firstWarning &&
          (!b.event || localEncounter(b.event.name) ||
            b.event.active && this.now-(b.event.startedAt??this.now)>=60*60))this.warn()
      return
    }
    const t=this.towns[q.town]
    if(!this.held(t)||b.realms&&!b.realms.held(t))return this.finish('withdrawn')
    if(!v.bells.some(p=>p.state==='black'))return this.finish('silent')
    if(this.source?.state!=='black')return this.finish('withdrawn')
    if(this.now<q.rises)return
    if(!this.bell)this.rise(t,this.source)
    const bell=this.bell!
    const attackers:Dead[]=this.u.hostiles.filter(m=>m.undead.home===bell.id && m.undead.role!=='standard')
    q.remaining=attackers.length
    if(!q.remaining || this.now>=q.ends)return this.finish('held')
    if(this.now%6===0){
      this.u.parish.siege(bell,attackers)
      q.siege=(bell.siege??0)/240
      if(bell.state==='black')this.finish('fallen')
    }
  }
}
