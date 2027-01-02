import type { Battle } from './battle'
import { diagnostics, passObservers } from './diagnosticHooks'
import { JournalHistory, readFact, type Block, type History, type JournalDiagnostics, type Minute } from './journalHistory'
import { FIELD, dist2, type Fighter, type Side, type Strike, type Vec } from './model'
import { passGoal, type PassActor, type PassBattle, type PassHero, type PassTroop } from './passBattle'
import { foreignWagon, raidWagon } from './princes'
import { rivalRanks } from './rivalEconomy'
import type { RoadRecord } from './roadRecord'
import { maxHealth } from './vitals'
import { huntingFrom, wildPlaces } from './wilderness'

function totals(){
  return {
    attacks:0,hits:0,damageTaken:0,gearDamage:0,personalDamage:0,troopDamage:0,
    rosterIn:0,rosterOut:0,seconds:0,threatSeconds:0,rivalSeconds:0,nearRaidSeconds:0,
    firstRival:-1,firstContact:-1,lastCombat:-1,longestQuiet:0,wolfHuntSeconds:0,drakeHuntSeconds:0,
  }
}
type Totals=ReturnType<typeof totals>
const kindOf=(v?:object)=>v&&'kind' in v&&typeof v.kind==='string'?v.kind:undefined

// Host only. Read the canonical world without switching seats, refreshing
// orders, revealing terrain, or touching a simulation random stream.
export class CampaignDiagnostics extends JournalHistory {
  private seats:Side[]
  private stats=[totals(),totals()]
  private previousScene:string[]=[]
  private previousOrder:string[]=[]
  private previousFront?:string
  private previousEvent?:{id:number;name:string;active:boolean}
  private previousSecond:number
  private previousMode?:string
  private previousEra:number
  private peakArmy=0
  private roster:Map<number,number>[]=[]
  constructor(private g:Battle,data?:History){
    super(g.tick,data)
    const b=g.basin!
    this.seats=g.partner&&!b.realms?[0,1]:[0]
    this.previousSecond=Math.floor(g.tick/60)
    this.previousEra=b.teams[1].era
    this.peakArmy=g.army.count(g.heroes[1])
    for(const seat of this.seats){
      this.roster[seat]=this.roll(seat)
      const last=this.log.checkpoint?.find(p=>p.seat===seat+1)
      if(!last)continue
      this.peakArmy=Math.max(this.peakArmy,Number(last.peakArmy??0))
      const t=this.stats[seat]
      for(const key of Object.keys(t) as (keyof Totals)[]){
        const n=last[key]
        if(typeof n==='number'&&n>=0)t[key]=n
      }
    }
    delete this.log.checkpoint
    diagnostics.set(g,this)
    this.track(false)
    if(this.due(g.tick))this.sample(this.snapshot())
  }

  save():History{
    return {...this.log,checkpoint:this.seats.map(s=>({
      kind:'player',tick:this.g.tick,seat:s+1,peakArmy:this.peakArmy,...this.currentTotals(s),
    }))}
  }
  exportLog():JournalDiagnostics{
    return {...this.log,scope:!this.g.partner?'solo':this.g.basin!.realms?'host':'shared',current:this.snapshot()}
  }
  road(e:RoadRecord,seat:Side){
    // Never expose the other kingdom's personal road feed.
    if(seat===1&&this.g.basin!.realms)return
    this.report(e,seat+1)
  }
  private roll(s:Side){
    const live=new Map<number,number>()
    for(const u of this.g.basin!.units(0))
      if(u.hp&&(!this.g.partner||u.captain===s))live.set(u.slot,u.serial)
    return live
  }
  // A save or export may fall between sampling ticks. Include those changes
  // in the snapshot without advancing the running observer's baseline.
  private currentTotals(s:Side,after=this.roll(s)){
    const t={...this.stats[s]},before=this.roster[s]
    for(const [slot,id] of after)if(before.get(slot)!==id)t.rosterIn++
    for(const [slot,id] of before)if(after.get(slot)!==id)t.rosterOut++
    return t
  }
  mobilization(reason?:Block){
    const a=this.log.blocked
    if(reason)a[reason]=(a[reason]??0)+1
  }
  private seatOf(h:Fighter):Side|undefined{
    if(h===this.g.captain(0))return 0
    if(this.seats.length===2&&h===this.g.captain(1))return 1
  }
  private contact(seat:Side){
    const t=this.stats[seat],now=this.g.tick
    if(t.firstContact<0)t.firstContact=now
    t.longestQuiet=Math.max(t.longestQuiet,now-(t.lastCombat<0?this.log.startTick:t.lastCombat))
    t.lastCombat=now
    return t
  }
  hurt(h:Fighter,from:Vec,damage:number){
    const seat=this.seatOf(h)
    if(seat===undefined||damage<=0)return
    this.contact(seat).damageTaken+=damage
    this.add('combat',{tick:this.g.tick,kind:'hurt',seat:seat+1,source:kindOf(from),damage,
      hp:h.hp-damage,order:h.order,distance:Math.sqrt(dist2(h,from))})
  }
  strike(h:Fighter,move:Strike,reach:number,distance:number|undefined,hits:number,damage:number,first?:object){
    const seat=this.seatOf(h)
    if(seat===undefined)return
    const t=this.stats[seat]
    t.attacks++
    if(damage>0)this.contact(seat).hits++
    this.add('combat',{tick:this.g.tick,kind:'strike',seat:seat+1,state:move,weapon:h.weapon,
      gear:this.g.basin!.journey!.treasures.forSeat(seat).worn.weapon,reach,distance,
      hitCount:hits,damage,target:hits?kindOf(first):undefined})
  }
  cast(h:Fighter,id:string,from:Vec,to:Vec[],radius:number){
    const seat=this.seatOf(h)
    if(seat===undefined)return
    let distance=0
    for(const p of to)distance=Math.max(distance,dist2(from,p))
    this.add('combat',{tick:this.g.tick,kind:'cast',seat:seat+1,item:id,radius,distance:Math.sqrt(distance)})
  }
  enchanted(h:Fighter,v:Vec,damage:number){
    const seat=this.seatOf(h)
    if(seat===undefined||damage<=0)return
    this.contact(seat).gearDamage+=damage
    this.add('combat',{tick:this.g.tick,kind:'enchanted',seat:seat+1,damage,
      target:kindOf(v),distance:Math.sqrt(dist2(h,v))})
  }
  bossHit(seat:Side,p:PassBattle,from:PassHero|PassTroop,enemy:PassActor,damage:number){
    if(damage<=0)return
    const soldier='slot' in from
    this.contact(seat)[soldier?'troopDamage':'personalDamage']+=damage
    this.add('combat',{tick:this.g.tick,kind:'bossHit',seat:seat+1,regionTick:p.tick,damage,
      target:enemy===p.boss?'boss':enemy===p.siege?.gate?'gate':'marshal',targetHp:enemy.hp,
      source:soldier?'unit':'hero',unit:kindOf(from)})
  }
  private pass(seat:Side){
    const j=this.g.basin!.journey!
    return seat?j.sharedPass():j.pass
  }
  private track(write:boolean){
    const g=this.g,b=g.basin!,j=b.journey!,tick=g.tick
    const r=j.conquest?.invasion
    if(r&&r.stage!==this.previousFront&&write)this.add('events',{
      kind:'invasion',tick,state:r.stage,town:r.town,count:r.count,start:r.start,
      counter:Number(!!r.counter),defender:r.defender===undefined?undefined:r.defender+1,
    })
    this.previousFront=r?.stage
    const e=b.event,prev=this.previousEvent
    if(prev?.id!==e?.serial||prev?.active!==e?.active){
      if(write&&prev&&prev.id!==e?.serial)this.add('events',{kind:'disaster',event:prev.name,tick,id:prev.id,state:'end'})
      if(write&&e)this.add('events',{kind:'disaster',event:e.name,tick,id:e.serial,state:e.active?'started':'warning'})
      this.previousEvent=e?{id:e.serial,name:e.name,active:e.active}:undefined
    }
    if(this.previousEra!==b.teams[1].era){
      this.previousEra=b.teams[1].era
      if(write)this.add('milestones',{kind:'era',tick,era:this.previousEra,foe:'rival'})
    }
    if(g.kingdoms!==this.previousMode){
      this.previousMode=g.kingdoms
      if(write)this.add('milestones',{kind:'kingdoms',tick,state:g.kingdoms})
    }
    for(const s of this.seats){
      const pass=this.pass(s),mine=pass?.depth?.away?pass.depth.room:undefined,p=mine??pass?.expedition
      if(p&&!passObservers.has(p.hero))passObservers.set(p.hero,{log:this,seat:s})
      const region=mine?'mine':p?'pass':'world'
      const state=p&&(p.outcome??(mine?'mine':passGoal(p)))
      const scene=p?region+'/'+state+'/'+(p.siege?.started!==undefined):region
      if(scene!==this.previousScene[s]){
        this.previousScene[s]=scene
        if(write)this.add('milestones',{kind:'scene',tick,region,seat:s+1,state,regionTick:p?.tick,
          passArmy:p?.troops.filter(u=>u.hp).length,bossHp:p?.boss.hp,active:Number(p?.siege?.started!==undefined)})
      }
      const order=p?.order??g.captain(s).order
      if(order!==this.previousOrder[s]){
        this.previousOrder[s]=order
        if(write)this.add('events',{kind:'order',tick,seat:s+1,region,order})
      }
    }
  }
  step(){
    const g=this.g,b=g.basin!,j=b.journey!
    this.track(true)
    const second=Math.floor(g.tick/60)
    if(this.previousSecond!==second){
      this.previousSecond=second
      const rival=b.units(1).filter(u=>u.hp)
      this.peakArmy=Math.max(this.peakArmy,g.army.count(g.heroes[1]))
      const market=j.nations.princes.view
      const sites=wildPlaces(b),hunters=b.borderlands?b.creatures.filter(m=>huntingFrom(m,sites)!==undefined):[]
      for(const s of this.seats){
        const h=g.captain(s)
        // Arrival/training notices are deliberately throttled. Compare
        // identities instead, including a replacement in the same slot.
        const after=this.roll(s),t=this.stats[s]=this.currentTotals(s,after)
        this.roster[s]=after
        if(!h.hp||h.away||this.pass(s)?.expedition)continue
        t.seconds++
        // Proximity samples count time near units, not line of sight or hits.
        const close=(v:Vec)=>dist2(h,v)<=480**2
        if(hunters.some(m=>m.kind==='wolf'&&close(m)))t.wolfHuntSeconds++
        if(hunters.some(m=>m.kind==='drake'&&close(m)))t.drakeHuntSeconds++
        const red=rival.some(close)||g.heroes[1].hp>0&&close(g.heroes[1])
        if(red){
          t.rivalSeconds++
          if(t.firstRival<0)t.firstRival=g.tick
        }
        if(red||b.creatures.some(m=>m.hp&&!m.militia?.friendly&&!m.undead?.ally&&close(m)))t.threatSeconds++
        if(market.merchants.some(w=>close(w)&&raidWagon(market,w,b.frontier!.towns,j.relics.view.bow.merchant)))t.nearRaidSeconds++
      }
    }
    if(this.due(g.tick))this.sample(this.snapshot())
  }

  private snapshot():Minute{
    const g=this.g,b=g.basin!,j=b.journey!,tick=g.tick,towns=b.frontier!.towns
    const market=j.nations.princes.view,wagons=market.merchants,r=j.conquest?.rival
    const hostile=b.creatures.filter(m=>m.hp&&!m.militia?.friendly&&!m.undead?.ally)
    const army=g.army.count(g.heroes[1])
    const world=readFact({
      kind:'world',tick,width:FIELD.width,height:FIELD.height,era:b.teams[1].era,
      towns:towns.filter(t=>t.owner===0&&(!b.realms||b.realms.owner(t)===0)).length,
      rivalTowns:towns.filter(t=>t.owner===1).length,danger:towns.filter(t=>t.danger&&t.owner===0&&(!b.realms||b.realms.owner(t)===0)).length,
      army,peakArmy:Math.max(this.peakArmy,army),enemyLosses:b.record[1].losses,homeHp:g.camps[1],
      capital:r?.capital,food:r?.food,iron:r?.iron,wave:r?.wave,capacity:r?.capacity,planned:r?.planned,
      reserve:r?.reserve,mobilize:r?.mobilize,availableRanks:r?rivalRanks(b).length:undefined,
      merchants:wagons.length,foreign:wagons.filter(w=>foreignWagon(w,towns)).length,
      loaded:wagons.filter(w=>w.load).length,raidable:wagons.filter(w=>raidWagon(market,w,towns,j.relics.view.bow.merchant)).length,
      hostiles:hostile.length,strongEnemies:hostile.filter(m=>m.max>=400).length,
      blackBells:j.unliving.view.bells.filter(t=>t.state==='black').length,
      deathHosts:hostile.filter(m=>m.undead).length,raisedTroops:hostile.filter(m=>m.undead?.memory).length,
      hearseLoad:hostile.reduce((n,m)=>n+(m.undead?.cargo??0),0),graves:j.unliving.view.graves.length,
      orcTowns:towns.filter(t=>t.orcs).length,
      wildGuards:b.wilderness.reduce((n,w)=>n+w.guards,0),
      foundedAt:j.founded?j.foundedAt:undefined,peaceAt:j.peaceAt,
    },tick)!
    const players=this.seats.map(s=>{
      const h=g.captain(s),worn=j.treasures.forSeat(s).worn,m=j.banners?.musterSnapshot(s)
      const l=s?j.sharedLegion():j.legion.view,pass=this.pass(s)
      const p=pass?.depth?.away?pass.depth.room:pass?.expedition
      const t=this.currentTotals(s)
      return readFact({
        tick,kind:'player',seat:s+1,region:p?p.foundry?'mine':'pass':'world',regionTick:p?.tick,
        hp:p?.hero.hp??h.hp,maxHp:p?.hero.max??maxHealth(h),rank:h.growth,kills:h.kills,downs:h.downs,
        weapon:h.weapon,gear:worn.weapon,armor:worn.armor,familiar:worn.familiar,order:p?.order??h.order,
        troops:b.units(0).filter(u=>u.hp&&(!g.partner||u.captain===s)).length,passArmy:p?.troops.filter(u=>u.hp).length,
        stationed:m?.posts.reduce((n,x)=>n+x.stationed,0),assigned:m?.assigned,available:m?.available,
        marching:m?.marching,joined:m?.joined,party:m?.party,
        commanders:Number(!!l&&l.captain>=0),companies:l?.companies?.length??0,...t,
        longestQuiet:Math.max(t.longestQuiet,tick-(t.lastCombat<0?this.log.startTick:t.lastCombat)),
      },tick)!
    })
    return {tick,world,players}
  }
}
