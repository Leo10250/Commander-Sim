import { advancePeople } from './people'
import { stormStops } from './stormRules'
import { cityEnemy, freeCity, independentCity, type CityState } from './cityStates'
import { isEmbargoed } from './reprisals'
import { advanceConvoys, finishConvoy, planEscort, startConvoy, type Convoy, type Protection } from './convoy'
import { BANK, iceFord, stream } from './atlas'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Mob, type Owner } from './content'
import { advanceRule } from './frontierRule'
import { SETTLEMENTS } from './kingdom'
import { growSettlement, settledProsperity } from './campaignTime'
import { Settlement } from './settlements'
import { asTownOwner } from './settlementService'
import { advanceSiteYields } from './siteYield'
import { CAMPS, MID, SIDES, TILT, dist2, facing, type Side, type Vec } from './model'
import { healHero, maxHealth } from './vitals'
import { wildPlaces } from './wilderness'
import { townStore } from './wealth'
import { Horde, type HordeView } from './horde'
import { Roadfolk } from './roadfolk'
import { advanceWagon, alignWagon, installKingsRoad, placeWagon, roadLength, trunk } from './kingsRoad'
import { aroundAllies, waypoint } from './map'
import { streetWaypoint } from './starStreet'

export type Culture = 'orchard' | 'forge' | 'raider' | 'orc'
export type FrontierTown = Vec & {
  city?:CityState
  id:number; site:number; wild:number; culture:Culture; owner:Owner
  rank:number; prosperity:number; population:number; danger:boolean
  life?:import('./settlementTypes').SettlementLife
  safeSeconds?:number; lastTrade?:number
  settling?:{from:number;culture:Culture;seconds:number}
  alarm:number; changed:number; built:number; recruits:number; enlisted:number
  arrived:number; source:number; received:FrontierWagon['kind']; visits:number
  quarter?:Culture; founded?:number; origin?:number
  orcs?:boolean; blackBell?:boolean; scorched?:boolean; royalCamp?:true
  sanctuary?:number; salvage?:Vec
}
export type FrontierWagon = Vec & {
  storm?:true
  convoy?:Convoy; requestedBy?:Side; bannerSeat?:Side
  requested?:boolean
  from:number; to:number; kind:'trade'|'settlers'|'refugees'; dir:number; load:number
  flight?:boolean; stopped?:boolean; ford?:number
  lift?:number
  cargo?:import('./wealth').Good; returning?:boolean; blue?:boolean
  recoveredAt?:number;recoveredAtBridge?:number;recoveredByWatch?:boolean
  manifest?:import('./diaspora').Manifest
  escort?:{at:number; integrity:number; hit:number; close:number; hunters:number[]
    leg?:Vec;guardTicks?:number;road?:boolean;originalLoad?:number;heldOff?:boolean
    saved?:number; lost?:number; intercepted?:boolean; helped?:boolean}
}
export type Traveller = Vec & {
  id:number;name:string;role:'guard'|'warden'|'wanderer'|'rider';side:Owner
  hp:number;max:number;dir:number;moving:boolean;hit:number;target?:Vec;home:number
  posted?:true
  inviteUntil?:number
}
export type RoadNews = {at:number; type:'escort'|'fell'|'friend'|'refuge'|'spoils'|'hunt'|'retreat'|'veteran'|'captain'|'return'; name?:string; town?:number}
export type FrontierView = {
  rescue?: import('./roadfolk').Rescue
  towns:FrontierTown[]; wagons:FrontierWagon[]; roads:number[][]
  horde?:HordeView; folk?:Traveller[]; news?:RoadNews; escape?:{wagon:FrontierWagon; foes:number[]}
  comrades?:Record<number,string>
  fellowship?: import('./fellowship').Companion[]
}

export const frontierRank = (prosperity:number) =>
  SETTLEMENTS.reduce<number>((r,at,i)=>prosperity>=at?i:r,0)

// Towns on either bank build their own road network. Prefer local links,
// and bridge gaps only when necessary. No carts can cut across deep water.
function roads(towns:FrontierTown[]) {
  const pairs=towns.flatMap(a=>towns.filter(b=>a.id<b.id && (a.x<MID.x)===(b.x<MID.x))
    .map(b=>({a:a.id,b:b.id,d:dist2(a,b)}))).sort((a,b)=>a.d-b.d)
  const groups=towns.map(t=>t.id), links:number[][]=[]
  for(const {a,b} of pairs) {
    if(groups[a]===groups[b])continue
    const old=groups[b]
    for(const t of towns)if(groups[t.id]===old)groups[t.id]=groups[a]
    links.push([a,b])
  }
  // A minimum tree can leave a city surrounded by orc-only routes.
  // Give its merchant a real first customer on this bank. The atlas
  // guarantees one forge per bank. On a custom map without any buyer,
  // wait at the gate rather than drawing an unbridged river crossing.
  for(const city of towns)if(city.city){
    const buyer=(a:number,b:number)=>a===city.id&&towns[b].culture!=='orc'||b===city.id&&towns[a].culture!=='orc'
    if(links.some(([a,b])=>buyer(a,b)))continue
    const link=pairs.find(({a,b})=>buyer(a,b))
    if(link)links.push([link.a,link.b])
  }
  return links
}

function settlement(p:Vec,id:number,culture:Culture,site:number,wild:number,prosperity:number):FrontierTown {
  return {x:p.x,y:p.y,id,culture,site,wild,prosperity,rank:frontierRank(prosperity),
    population:7+Math.floor(prosperity/9),owner:-1,danger:false,alarm:0,changed:0,built:0,
    recruits:0,enlisted:0,arrived:0,source:-1,received:'trade',visits:0}
}

const speed = {trade:83,settlers:74,refugees:115}
// The worker moves a cart every six ticks. Both the riders and their
// tracking camera interpolate to the current tick along that same route.
export function wagonPosition(w:FrontierWagon,to:FrontierTown,tick:number) {
  const near = Math.sqrt(dist2(w, to))
  const ahead = w.stopped||w.storm||w.convoy?.paused?0:Math.min(near, speed[w.kind] * (tick % 6) / 60)
  return {x:w.x+Math.cos(w.dir)*ahead,y:w.y+Math.sin(w.dir)*ahead-(w.lift??0)/TILT,near,ahead}
}
function cart(a:FrontierTown,b:FrontierTown,kind:FrontierWagon['kind'],load:number,journey:boolean,progress=0):FrontierWagon {
  const w={from:a.id,to:b.id,x:a.x+(b.x-a.x)*progress,y:a.y+(b.y-a.y)*progress,
    dir:Math.atan2(b.y-a.y,b.x-a.x),kind,load}
  if(journey)placeWagon(w,progress*(roadLength(a.id,b.id)??0))
  return w
}

// This is an economy of actual travellers. Lost trade holds back construction.
// Evacuees move between the very same populations that grow and staff towns.
export class Frontier {
  convoyNumber?:number
  nextRaid?:number
  readonly view:FrontierView
  readonly settlements:Settlement[]=[]
  private royalHouseholds?:Settlement
  horde?:Horde
  roadsfolk?:Roadfolk
  get towns() {return this.view.towns}
  get wagons() {return this.view.wagons}
  get roads() {return this.view.roads}
  // A town order reserves one real load on an existing road. It enters
  // normal traffic and can still be robbed, delayed or turned back.
  request(from:number, to:number, cargo:import('./wealth').Good, b:Basin, protection?:Protection) {
    if(isEmbargoed(b,from)||isEmbargoed(b,to))return false
    const j=b.journey, a=this.towns[from], t=this.towns[to]
    const plan=j?.opening&&planEscort(b,protection)
    if (!plan || !j?.opening || !a || !t || a===t || !j.opening.construction.held(t) || a.owner===1 ||
        (b.realms && a.owner===0 && !b.realms.held(a)) ||
        a.orcs || t.orcs || t.danger || a.danger || j.unliving.occupied(a) || j.unliving.occupied(t) ||
        !this.roads.some(pair=>pair.includes(from)&&pair.includes(to)) ||
        !(j.nations.needsOutfit(to,cargo) || j.opening.offers.some(q=>q.town===to && q.cost===cargo && q.reason==='stock')) ||
        this.wagons.some(w=>w.requested && !w.returning && w.to===to && w.load && w.cargo===cargo) ||
        !j.nations.take(from,to,cargo)) return false
    const w:FrontierWagon=cart(a,t,'trade',1,true)
    w.cargo=cargo
    w.requested=true
    w.requestedBy=b.game.seatId
    w.bannerSeat=b.game.seatId
    this.wagons.push(w)
    j.report({kind:'shipment',town:to,from,cargo,state:'sent'})
    w.convoy=startConvoy(b,{from,town:to,cargo},w,plan)
    return true
  }
  private neighbors:FrontierTown[][]
  private next:number[]
  private harvest:number[]
  private peace:number[]
  constructor(b:Basin) {
    const roll=stream(b.worldSeed^0x72fa91)
    const towns:FrontierTown[]=[]
    const add=(p:Vec,culture:Culture,site:number,wild:number)=>{
      const id=towns.length
      const prosperity=site===0?23:id===0?35:Math.floor(roll()*98)+7
      if(site>=0)b.sites[site].prosperity=prosperity
      towns.push(settlement(p,id,culture,site,wild,prosperity))
    }
    const outlands=[...wildPlaces().entries()].filter(([,p])=>!p.city&&(p.kind==='camp'||p.kind==='stockade'))
      .sort(([,a],[,c])=>dist2(a,CAMPS[0])-dist2(c,CAMPS[0]))
    const first=outlands.find(([,p])=>p.kind==='camp' && (p.x<MID.x)===(CAMPS[0].x<MID.x)) ??
      outlands.find(([,p])=>p.kind==='camp')
    if(first)add(first[1],'raider',-1,first[0])
    add(b.sites[0],'orchard',0,-1)
    for(const entry of outlands)if(entry!==first)
      add(entry[1],entry[1].kind==='stockade'?'orc':'raider',-1,entry[0])
    for(const i of [4,5,1])add(b.sites[i],i===1?'orchard':'forge',i,-1)
    for(const [i,p] of wildPlaces().entries())if(p.city){
      add(p,p.city==='harbor'?'orchard':'forge',-1,i)
      towns.at(-1)!.city=freeCity(p.city)
    }
    const links=roads(towns)
    // Redwake trades with the nearest orchard over the old frontier road.
    const [port,orchard]=towns
    if(first && (port.x<MID.x)===(orchard.x<MID.x) && (b.journey||dist2(port,orchard)<2950**2) &&
       !links.some(([a,c])=>a===0&&c===1))links.push([0,1])
    if(b.journey)installKingsRoad(towns,links,!!b.journey.opening)
    const wagons=links.map(([a,c],i)=>cart(towns[c],towns[a],'trade',1,!!b.journey,i===0 ? .75 : .22+.6*roll()))
    const trunkRoad=b.journey&&trunk()
    if(trunkRoad){
      const {from,to,mid,length}=trunkRoad
      links.push([from,to])
      wagons.push(cart(towns[from],towns[to],'trade',3,true,(mid-412)/length))
    }
    this.view={towns,roads:links,wagons}
    this.neighbors=towns.map(t=>links.filter(pair=>pair.includes(t.id)).map(([a,c])=>towns[t.id===a?c:a]))
    this.next=towns.map(()=>0)
    this.harvest=towns.map(()=>0)
    this.peace=towns.map(()=>0)
  }

  dawn(b:Basin) {
    const roll=stream(b.worldSeed^0x71aae2)
    const {towns,roads,wagons}=this.view
    // A handful of trading seasons before play. Crossroads accumulate
    // wealth, families leave poor neighbors and the court has a seat.
    // The new timber crossing opens today. Its first load is on the road.
    const established=roads.filter(([a,c])=>(towns[a].x<MID.x)===(towns[c].x<MID.x))
    for(let season=0;season<9;season++)for(const [i,j] of established) {
      const [a,c]=roll()<.5?[towns[i],towns[j]]:[towns[j],towns[i]]
      c.prosperity+=Math.ceil(roll()*a.population*1.75)
      if(a.population>9 && c.prosperity>a.prosperity+70 && roll()<.4){
        a.population-=2
        c.population+=2
        c.origin=a.id
        if(a.culture!==c.culture)c.quarter=a.culture
      }
    }
    for(const t of towns) {
      if(t.city)t.prosperity=Math.max(t.prosperity,SETTLEMENTS[3])
      if(t.site===1) {
        t.owner=b.sites[1].owner=1
        b.sites[1].raisedAt=0
        t.prosperity=Math.max(285,t.prosperity)
      }
      if(t.site===0) {
        // The player should meet an orchard village, even on seeds where
        // the opening trade simulation would have built a town already.
        t.prosperity=b.journey?.memory ? Math.max(50,Math.min(85,t.prosperity)) : Math.min(167,t.prosperity)
        delete t.quarter
      }
      t.prosperity=Math.min(SETTLEMENTS[4],t.prosperity)
      t.rank=frontierRank(t.prosperity)
      t.population+=t.rank*4
      if(t.site>=0)b.sites[t.site].prosperity=t.prosperity
    }
    const refuge=towns[1]
    const origin=this.neighbors[1].find(t=>t.id===0)??this.neighbors[1][0]
    // The same wagon, passengers and guards go on to live in this world.
    origin.scorched=true
    const count=Math.min(5,origin.population-3)
    origin.population-=count
    const index=wagons.findIndex(w=>w.to===origin.id&&w.from===1||w.from===origin.id&&w.to===1)
    if(index>=0)wagons.splice(index,1)
    const length=roadLength(origin.id,refuge.id)??Math.sqrt(dist2(origin,refuge))
    // Leave a stretch of road to travel together after the fight. Keep
    // the ambush itself out of reach of Redwake's stationary garrison.
    const remaining=b.journey?.opening ? Math.max(309,Math.min(1580,length-770)) : 309
    const progress=Math.max(.38,1-remaining/length)
    const flight=cart(origin,refuge,'refugees',count,true,progress)
    flight.flight=flight.stopped=true
    wagons.push(flight)
    this.roadsfolk=new Roadfolk(b,this,flight,length*progress)
    this.horde=new Horde(b)
    this.view.horde=this.horde.view
    if(b.journey?.memory){
      for(const t of towns)this.settlements.push(new Settlement(b,t))
      // Seed the residents' callbacks with the other save services. There is
      // no active town, work, trade, vision or income here before victory.
      this.royalHouseholds=new Settlement(b,this.royalTown(b))
    }
  }

  private royalTown(b:Basin) {
    const t=settlement(CAMPS[1],this.towns.length,'raider',-1,b.wilderness.length,SETTLEMENTS[2])
    t.royalCamp=true
    return t
  }

  occupyRoyalCamp(b:Basin,at:number) {
    const existing=this.towns.find(t=>t.royalCamp)
    if(existing)return existing
    const t=this.royalHouseholds?.town??this.royalTown(b)
    const market=this.towns.find(t=>t.site===1)!
    t.owner=0
    t.changed=at
    b.wild.frontier.occupyRoyalCamp(at)
    this.towns.push(t)
    this.neighbors.push([market])
    this.neighbors[market.id].push(t)
    this.roads.push([t.id,market.id])
    this.next.push(0)
    this.harvest.push(0)
    this.peace.push(0)
    if(this.royalHouseholds)this.settlements.push(this.royalHouseholds)
    const j=b.journey!
    j.wealth.stores.push(townStore(t))
    if(b.realms)b.realms.occupiedWild(t.wild,b.game.seatId)
    else {
      if(j.seat<0)j.seat=j.opening!.town=t.id
      j.guilds.open(t)
      j.banners?.refresh()
    }
    return t
  }

  private govern(b:Basin,t:FrontierTown) {
    const tick=b.game.tick
    const site=b.sites[t.site], wild=b.wilderness[t.wild]
    const owner=site?.owner??wild.owner
    if(owner!==t.owner) {
      t.owner=owner
      if(owner!==-1)t.orcs=false
      t.changed=tick
      t.recruits=t.enlisted=0
      if(owner===0)b.journey?.guilds.open(t)
    }
    const raid=!!b.journey && t.culture==='orchard' && !t.orcs && t.owner!==1 &&
      this.horde?.packs.find(a=>a.to===t.id && dist2(a,t)<648**2)
    let threat=!!site?.progress || !!wild?.progress && wild.claim!==-1 || !!this.horde?.attacking(t.id) || !!raid || !!b.journey?.unliving?.threat(t)
    // A local garrison is part of independent life. Its own presence never
    // counts as a siege. Families flee on contact, before the banner changes.
    for(const s of [0,1] as const) {
      if(owner===s || threat)continue
      if(independentCity(t)){
        if(!s)threat=b.game.fighters.some(h=>!h.side&&h.hp&&cityEnemy(b,t.id,b.game.ownerOf(h))&&dist2(h,t)<225**2)
          ||b.units(0).some(u=>u.hp&&!u.away&&cityEnemy(b,t.id,u.captain??0)&&dist2(u,t)<225**2)
        continue
      }
      if(s===0 && owner===-1 && !t.orcs && (b.realms || b.wandering(s)))continue
      const h=b.game.nearestHero(s,t)
      if((h.hp && dist2(h,t)<225**2) || b.game.army.closest(s,t,225)) threat=true
    }
    if(owner>=0 && b.creatures.some(m=>m.hp && dist2(m,t)<200**2)) threat=true
    if(threat)this.peace[t.id]=tick+108
    const danger=tick<this.peace[t.id]
    if(t.danger===danger)return
    t.danger=danger
    t.alarm=tick
    if(!danger || t.population<=6)return
    const open=this.neighbors[t.id].filter(c=>!c.danger && (c.owner===t.owner||c.owner===-1 || (raid && c.owner===0)))
    const shelters=raid?open.filter(c=>!c.orcs):open
    const haven=shelters.find(c=>c.culture!==t.culture && !c.quarter && !c.settling)??shelters[0]
    if(!haven)return
    const load=Math.min(6,Math.floor(t.population/3))
    t.population-=load
    const w=cart(t,haven,'refugees',load,!!b.journey)
    if(t.culture!==haven.culture||b.journey?.guilds.house(t.id)?.established)w.manifest=b.journey?.guilds.manifest(t)
    if(raid){
      w.stopped=true
      w.escort={at:tick,integrity:100,hit:-80,close:0,hunters:this.horde!.cutters(t.id)}
      b.journey!.stand.emit('evacuate',t,t,haven,0,70,20,95,0)
    }
    this.view.wagons.push(w)
  }

  // A company can break the ambush even after coronation. Only blows
  // against the hunters assigned to this very wagon count.
  private interceptors=new WeakMap<FrontierWagon,number>()
  intercept(m:Mob,captain:Side){
    for(const w of this.wagons){
      const e=w.escort
      if(!e||e.saved||e.lost||!e.hunters.includes(m.id))continue
      if(e.road?dist2(m,w)<420**2:dist2(m,this.towns[w.from])>170**2){
        e.intercepted=true
        this.interceptors.set(w,(this.interceptors.get(w)??0)|(1<<captain))
      }
    }
  }

  // Families travel the entire trade route. The ambush ends when the
  // wagon clears the fighting, even on a long road across the map.
  private escort(b:Basin,w:FrontierWagon,from:FrontierTown,dest:FrontierTown){
    const rescue=w.escort!,tick=b.game.tick,h=b.game.nearestHero(0,w)
    const start=rescue.leg??from,onRoad=dist2(w,start)>150**2
    const nearby=(u:Vec)=>dist2(u,w)<136**2&&(!rescue.road||!b.blocked(u,w,0))
    const close=h.hp&&!h.back&&nearby(h)
    if(onRoad && close)rescue.close+=6
    const guard=(u:Infantry)=>u.group&&u.hp&&!u.captive&&!u.recovering&&nearby(u)
    const guarded=onRoad&&b.units(0).some(guard)
    if(guarded)rescue.guardTicks=(rescue.guardTicks??0)+6
    // Wagons already on the road don't need the loading delay at the gate.
    w.stopped=(!rescue.road&&(!rescue.leg||w.stopped)&&tick-rescue.at<156)||tick-rescue.hit<39
    if(rescue.integrity<=0){
      // The town evacuation carries medicine. An ordinary family carries
      // no such prize, and survivors alone cannot found a sanctuary.
      rescue.lost=tick
      w.stopped=false
      w.load=Math.max(1,w.load-2)
      if(!rescue.road)from.salvage={x:w.x,y:w.y}
      return
    }
    if(dist2(w,start)<650**2 && dist2(w,dest)>30**2)return
    rescue.saved=tick
    const cleared=rescue.intercepted && !b.creatures.some(m=>m.hp && rescue.hunters.includes(m.id))
    if(rescue.road&&!cleared&&!rescue.heldOff)return
    if(!cleared && !(close && rescue.close>=90)&&!(guarded&&(rescue.guardTicks??0)>=90))return
    rescue.helped=true
    if(from.culture==='orchard')b.journey!.earn('healer',from.id)
    if(rescue.road)return
    delete from.salvage
    const j=b.journey!
    j.win(from)
    j.legion.evacuated(from)
    j.stand.emit('pledge',w,w,w,0,60,16,110,0)
    // The town pledges to the kingdom. Refill the horns of the captains
    // who escorted the wagon, sent guards or broke the ambush.
    const clearedBy=cleared ? this.interceptors.get(w)??0 : 0
    for(const id of SIDES){
      if(id && !b.game.partner)continue
      const hero=b.game.captain(id)
      const accompanied=rescue.close>=90 && hero.hp && !hero.back && nearby(hero)
      const posted=(rescue.guardTicks??0)>=90 && b.units(0).some(u=>(u.captain??0)===id && guard(u))
      if(!b.game.partner || accompanied || posted || (clearedBy & (1<<id)))
        b.game.asCaptain(id,()=>{b.teams[0].horn=100})
    }
  }

  private refuge(b:Basin,t:FrontierTown) {
    const cache=t.salvage,h=b.game.nearestHero(0,cache??t)
    if(cache && h.hp && dist2(h,cache)<68**2 && !b.creatures.some(m=>m.hp && dist2(m,cache)<106**2)){
      delete t.salvage
      b.journey!.win(t)
      b.journey!.stand.emit('pledge',h,h,h,0,60,16,84,0)
    }
    if(!t.sanctuary || t.orcs || t.owner===1 || b.game.tick%150)return
    let healed=false
    for(const hero of b.game.fighters)if(!hero.side && hero.hp && hero.hp<maxHealth(hero) && dist2(hero,t)<228**2){
      healHero(hero,64)
      healed=true
    }
    b.game.army.nearby(t,228,u=>{
      if(!u.hp || u.hp>=TYPES[u.kind].hp)return
      u.hp=Math.min(TYPES[u.kind].hp,u.hp+18)
      healed=true
    },0)
    if(healed)b.journey!.stand.emit('mend',t,t,t,0,36,20,218,0)
  }

  private traffic(b:Basin) {
    const {towns,wagons,roads}=this.view, tick=b.game.tick
    if(b.journey)advanceConvoys(b)
    for(let i=wagons.length-1;i>=0;i--) {
      const w=wagons[i], dest=towns[w.to], from=towns[w.from]
      const rescue=w.escort
      if(rescue && !rescue.saved && !rescue.lost)this.escort(b,w,from,dest)
      if(w.convoy?.lost){w.load=0;wagons.splice(i,1);continue}
      if(w.kind==='trade'&&stormStops(b.event,w.from,w.to)){w.storm=true;continue}
      if(w.storm)delete w.storm
      if(w.stopped||w.convoy?.paused){
        if(b.starAge?.works)alignWagon(w,b.starAge)
        continue
      }
      let step=speed[w.kind]/10
      if(dist2(w,dest)>step*step) {
        if(advanceWagon(w,step,b.journey?.walking?.breaches,b.starAge))continue
        // Rescues at an ice ford or a fallen walking city start off the
        // surveyed roads. Use the receiving town's gates and ground routes.
        const side=dest.owner===1?1:0
        if(b.journey){
          const sign=Math.sign(dest.x-MID.x)
          const ford=w.ford
          const goal=ford!==undefined&&iceFord===ford&&(w.x-MID.x)*sign<BANK+18?
            {x:MID.x+sign*(BANK+27),y:ford}:dest
          const via=waypoint(w,goal,b.freeze,b.journey.walking?.breaches)
          const street=b.starAge?.works ? streetWaypoint(b.starAge,w,via) : undefined
          const next=street??aroundAllies(w,b.navigation.walk(w,via,side,goal),b,side)
          w.dir=facing(w,next)
          step=Math.min(step,Math.sqrt(dist2(w,next)))
        }
        w.x+=Math.cos(w.dir)*step
        w.y+=Math.sin(w.dir)*step
        if(b.journey)b.constrain(w,side)
        continue
      }
      if(w.kind==='trade') {
        const open=!dest.danger && (dest.owner===from.owner || dest.owner<0 || from.owner<0)
        const accepted=!b.journey?.nations||b.journey.nations.arrive(w,dest,open)
        if(w.convoy){
          finishConvoy(b,w.convoy,accepted,dest)
          delete w.convoy
        }
        if(!accepted){
          if(w.requested && w.returning && w.cargo){
            b.game.asCaptain(w.requestedBy??0,()=>b.journey!.report({kind:'shipment',town:dest.id,from:from.id,cargo:w.cargo!,state:'returned'}))
            w.requested=false
          }
          continue
        }
        if(!w.load){wagons.splice(i,1);continue}
        if(open||w.cargo==='quiver') {
          if(b.journey?.memory && open)dest.lastTrade=tick
          this.harvest[dest.id]+=w.load
          if(dest.owner!==-1)b.teams[dest.owner].points+=w.load
        } else {
          // Closed borders stop commerce. Evacuees can still cross them.
          wagons.splice(i,1)
          continue
        }
      } else {
        dest.population+=w.load
        this.settlements[dest.id]?.arrival(from,w.load,w.kind==='refugees',!!w.flight&&this.roadsfolk?.rescued)
        if(rescue?.helped){
          dest.sanctuary=tick
          b.journey!.stand.emit('mend',dest,dest,dest,0,50,30,178,0)
        }
        if(w.flight){
          // The opening fight rescues the escort. The families earn a
          // voice at the council only if the hero sees them into safety.
          const h=b.game.nearestHero(0,dest)
          if(this.view.rescue?.phase==='escort' && h.hp && !h.back && dist2(h,dest)<=230**2 &&
            dest.culture==='orchard' && !dest.orcs && dest.owner!==1 && !b.journey?.unliving.occupied(dest))
            b.journey?.earn('healer',dest.id)
          b.journey?.civilization.mira.arrive(w,dest)
          if(b.survey[0].live(dest))this.view.news={type:'refuge',at:tick,town:dest.id}
        }
        if(w.manifest || w.kind==='refugees' && from.culture!==dest.culture)
          b.journey?.guilds.refugees(dest,from,false,w.manifest)
        if(w.kind==='refugees' && from.culture!==dest.culture && !dest.quarter && !dest.settling) {
          if(b.journey?.memory)dest.settling={from:from.id,culture:from.culture,seconds:0}
          else{
            dest.quarter=from.culture
            dest.founded=tick
            dest.origin=from.id
          }
        }
      }
      if(b.journey){
        const bridge=rescue?b.journey.patrol.arrival(w):undefined
        b.journey.crossing.arrived(w,bridge)
      }
      dest.visits++
      dest.arrived=tick
      dest.received=w.kind
      dest.source=w.from
      wagons.splice(i,1)
      this.next[dest.id]=tick+108
    }
    for(const [a,c] of roads) {
      if(wagons.some(w=>(w.from===a&&w.to===c)||(w.from===c&&w.to===a)))continue
      let from=towns[a],to=towns[c]
      if(!!from.orcs!==!!to.orcs)continue
      if(from.danger||to.danger||(from.owner>=0 && to.owner>=0 && from.owner!==to.owner))continue
      if(to.population>from.population)[from,to]=[to,from]
      const settle=from.population-to.population>=6 && to.population<20+to.rank*10
      if(!settle && (to.source===from.id && to.arrived>from.arrived || from.visits<to.visits))[from,to]=[to,from]
      if(tick<this.next[from.id])continue
      const markets=b.journey?.nations
      const cargo=!settle&&markets?markets.take(from.id,to.id):undefined
      if(!settle&&markets&&!cargo)continue
      if(settle)from.population-=3
      const w=cart(from,to,settle?'settlers':'trade',settle?3:1+from.rank,!!b.journey)
      if(from.owner===0)w.bannerSeat=b.realms?.owner(from)??0
      if(cargo)w.cargo=cargo
      if(settle && b.journey?.guilds.house(from.id)?.established)w.manifest=b.journey.guilds.manifest(from)
      wagons.push(w)
    }
  }

  private grow(b:Basin,t:FrontierTown) {
    if(t.danger)return
    const tick=b.game.tick, id=t.id
    const deliveries=this.harvest[id]
    this.harvest[id]=0
    if(b.journey?.memory){
      const promoted=growSettlement(t,tick,deliveries)
      // Site prosperity drives the kingdom's walls and towers. A wealthy
      // village still has a village skyline until it earns the next rank.
      if(t.site>=0)b.sites[t.site].prosperity=settledProsperity(t)
      if(promoted){
        if(t.owner!==-1)b.award(t.owner,'develop',100+id*5+t.rank)
        if(t.owner===0)b.journey.report({kind:'townGrowth',town:id,rank:t.rank})
      }
      return
    }
    if(t.population<14+t.rank*12 && ((tick/60+id)%4===0 || deliveries))t.population++
    // A busy crossroads can outgrow a quiet backwater by several ranks.
    // Even an isolated town can prosper once a ruler invests in its safety.
    const boost=Number(t.population>=14)+Number(t.owner!==-1)
    const base=t.rank<2 || t.owner!==-1?2:0
    t.prosperity=Math.min(SETTLEMENTS[4],t.prosperity+base+boost+deliveries*5)
    if(t.site>=0)b.sites[t.site].prosperity=t.prosperity
    const rank=frontierRank(t.prosperity)
    if(rank>t.rank) {
      t.rank=rank
      t.built=tick
      if(t.owner!==-1)b.award(t.owner,'develop',100+id*5+rank)
    }
  }

  advance(b:Basin) {
    if(b.game.tick%6)return
    this.roadsfolk?.advance()
    this.horde?.advance(b)
    const {towns}=this.view
    for(const t of towns){
      this.govern(b,t)
      if(t.salvage || t.sanctuary)this.refuge(b,t)
    }
    b.journey?.advance()
    this.traffic(b)
    b.journey?.civilization.mira.ride()
    this.advanceTowns(b,false)
  }

  advanceTowns(b: Basin,away:boolean){
    advanceSiteYields(b)
    const {towns}=this.view
    if(b.game.tick%60===0)for(const t of towns)asTownOwner(b,t,()=>this.grow(b,t))
    if(away)b.journey!.banners!.drill.advance()
    else{
      advanceRule(b,towns)
      b.journey?.banners?.advance()
    }
    advancePeople(b)
    b.journey?.stewardService?.advance()
    if(b.journey?.memory)for(const town of this.settlements)asTownOwner(b,town.town,()=>town.advance())
  }
}
