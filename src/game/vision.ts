import { homeCart } from './mountainRoad'
import { wildPlaces, type WildState } from './wilderness'
import { atlas, onFieldResize, worldKey } from './atlas'
import { SETTLEMENTS } from './kingdom'
import { siteOutput } from './siteYield'
import { lightWatchfires,watchfires } from './beacons'
import { cityRelation,freeCity } from './cityStates'
import type { Basin } from './basin'
import type { BasinView, Site, Structure, TeamView } from './content'
import { CAMPS, FIELD, MID, dist2, foe, type Frame, type Side, type Unit, type Vec } from './model'

// Discovery belongs to each seat, including in the host's reconnect snapshots.
// Live sight is rebuilt from positions. Only the explored bit needs persistence.
export const CELL = 64
export let COLS = Math.ceil(FIELD.width / CELL)
export let ROWS = Math.ceil(FIELD.height / CELL)
let N = COLS * ROWS
onFieldResize(() => {
  COLS = Math.ceil(FIELD.width / CELL)
  ROWS = Math.ceil(FIELD.height / CELL)
  N = COLS * ROWS
})
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const index = (p:Vec) => p.x<0 || p.x>=FIELD.width || p.y<0 || p.y>=FIELD.height ? -1 :
  Math.floor(p.y/CELL)*COLS + Math.floor(p.x/CELL)
const pack = (a:Uint8Array) => {
  // Long empty runs between explored islands made /A+$/ rescan every
  // suffix. Remember the last nonempty word during the existing pass.
  let data = '', end = 1
  for(let i=0;i<N;i+=6){
    let word=0
    for(let j=0;j<6;j++) if(a[i+j])word|=1<<j
    data+=digits[word]
    if(word)end=data.length
  }
  return data.slice(0,end)
}
function illuminate(a:Uint8Array,p:Vec,radius:number){
  const cx = p.x/CELL-.5, cy=p.y/CELL-.5, r=radius/CELL
  for(let y=Math.max(0,Math.ceil(cy-r));y<=Math.min(ROWS-1,cy+r);y++){
    const dx=Math.sqrt(Math.max(0,r*r-(y-cy)**2))
    const l=Math.max(0,Math.ceil(cx-dx)), h=Math.min(COLS,Math.floor(cx+dx)+1)
    if(h>l)a.fill(2,y*COLS+l,y*COLS+h)
  }
}
function light(a:Uint8Array, v:BasinView, s:Side, hero:Unit|Vec & {hp:number}, units:readonly Unit[], sim?:Basin){
  if(v.ford){
    illuminate(a,MID,1120)
    for(const r of v.ford.reserves)illuminate(a,r.center,390)
  }
  const t=v.teams[s]
  const realms=s===0 ? v.journey?.realms ?? sim?.realms?.view() : undefined
  const ownsTown=(id:number)=>v.frontier!.towns[id].owner===s && !realms?.otherTowns.includes(id)
  if(s!==0 || v.journey?.founded!==false)illuminate(a,realms ? v.journey!.home : CAMPS[s],515)
  if(t.fires)watchfires().forEach((p,i)=>{if(t.fires!&(1<<i))illuminate(a,p,495)})
  for(const town of v.frontier?.towns??[])if(ownsTown(town.id)){
    // The expanded capital includes a market and bridge beyond the old walls.
    illuminate(a,town,s===0&&v.starAge?.street&&town.id===0?785:475)
  }
    if(s===0&&v.starAge?.network)for(const wagon of v.starAge.network.trips)illuminate(a,wagon,260)
  if(hero.hp)illuminate(a,hero,v.journey?560:480)
  if(s===0&&v.journey?.harvest?.forge.ally&&(!realms||!v.journey.harvest.partnerForge)){
    for(const m of v.journey.harvest.machines)if(m.ally&&m.hp)illuminate(a,m,m.role==='forge'?400:245)
  }
  const culture=v.journey?.heart
  if(culture){
    for(const l of culture.wolves.lodges)if(l.owner===s){
      const scout=l.pack.find(w=>w.hp)
      if(scout)illuminate(a,scout,270)
      if(l.pack[1]?.hp)illuminate(a,l.pack[1],220)
    }
    for(const w of culture.dragons.wings)if(w.owner===s&&w.hp)illuminate(a,w,335)
    for(const m of culture.gardens.teams)if(ownsTown(m.town))illuminate(a,m,265)
    for(const g of culture.gardens.gardens)if(g.camp&&ownsTown(g.town))illuminate(a,g.camp,225)
    for(const m of culture.travelers)if(ownsTown(m.to))illuminate(a,m,145)
  }
  const city=v.journey?.walking
  if(s===0 && city?.ally && city.hp && (!realms||!city.partnerOwned))illuminate(a,city,466)
  if(s===0 && v.journey?.afterlife){
    for(const t of v.journey.afterlife.bells)if((t.state==='free'||t.state==='bound')&&
      (!realms || t.captain===realms.captain))illuminate(a,t,380)
    for(const m of v.journey.afterlife.allies)if(m.hp&&(!realms||m.undead.captain===realms.captain))illuminate(a,m,251)
  }
  for(const [i,site] of v.sites.entries()){
    if(site.owner!==s || realms?.otherTowns.some(id=>v.frontier!.towns[id].site===i))continue
    // Captains share a side index. Only the current holder scouts from
    // the flag, even if the other ruler earned the first capture.
    if(realms && siteOutput(site.name) && !t.siteYields?.[i]?.work)continue
    illuminate(a,site,386)
  }
  for(const [i,post] of v.buildings.entries())if(post.owner===s&&post.hp&&!post.vacant && !realms?.otherPosts.includes(i))
    illuminate(a,post,post.kind==='tower' && post.progress===1?572:285)
  // A column can have hundreds of soldiers sharing the same footprint.
  const seen=new Set<number>()
  const partnerScouts=!s&&!sim&&v.journey?.partnerScouts?new Set(v.journey.partnerScouts):undefined
  const company=realms && new Set(v.journey?.company ?? sim?.units(0).filter(u=>u.hp && sim.realms!.mine(u)).map(u=>u.slot))
  for(let i=0;i<units.length;i++){
    const u=units[i]
    if(!u.hp || 'away' in u&&u.away || (company && !company.has(i)))continue
    const scout=u.kind==='scout'||partnerScouts?.has(i)||
      !!(u.group && (sim?sim.squadsFor(sim.units(s)[i]):t.squads)[u.group-1]?.scout)
    const key=index(u)+(scout?N:0)
    if(seen.has(key))continue
    seen.add(key)
    illuminate(a,u,scout?555:312)
  }
}
export class Survey {
  private chart = new Uint8Array(N)
  private encoded=''
  known(p:Vec){return !!this.chart[index(p)]}
  live(p:Vec){return this.chart[index(p)]===2}
  refresh(b:Basin,s:Side){
    if(this.chart.length!==N){
      this.chart=new Uint8Array(N)
      this.encoded=''
    }
    if(!s && b.realms && !b.game.visitingPartner)b.game.withPartner(()=>b.survey[0].refresh(b,0))
    const a=this.chart,t=b.teams[s]
    // The founders know the road to Ashwick. Mark the terrain as memory
    // only, leaving today's owners and defenders for the expedition to find.
    if (!this.encoded && s === 0 && b.game.soloGrowth && !b.journey) {
      const road = atlas.trails.find(trail => trail.points.at(-1) === atlas.sites[0])
      if (road) for (const p of road.points) illuminate(a,p,236)
      illuminate(a,b.sites[0],340)
    }
    for(let i=0;i<N;i++) if(a[i])a[i]=1
    if(!b.frontier)lightWatchfires(b,s)
    light(a,b,s,b.game.heroes[s],b.units(s),b)
    if (!s && b.game.partner?.hp && !b.realms) illuminate(a,b.game.partner,560)
    const next=pack(a)
    if(!b.wandering(foe(s)) && this.live(CAMPS[foe(s)]) && t.sightedAt===undefined)t.sightedAt=b.game.tick
    if(next===this.encoded)return
    this.encoded=t.explored=next
    for(let i=0;i<b.sites.length;i++) {
      if(!this.live(b.sites[i]) || ((t.surveyed??0)&(1<<i)))continue
      t.surveyed=(t.surveyed??0)|(1<<i)
      b.award(s,'survey',i)
    }
  }
}

const views=new WeakMap<Frame, Partial<Record<Side,Uint8Array>>>()
// Distant lookouts report the walking city only when it approaches a town.
export function tuskerReport(v:BasinView) {
  if(v.journey && !v.journey.discoveries.includes('drum'))return
  const world=v.frontier, horde=world?.horde
  if(!world || !horde?.drum || horde.mountain===undefined)return
  const body=v.creatures.find(m=>m.id===horde.mountain)
  if(!body)return
  const pack=horde.packs.find(p=>dist2(p,body)<370**2 && dist2(body,world.towns[p.to])<1100**2)
  if(pack)return {body,town:world.towns[pack.to],pack}
}
export function sight(f:Frame, s:Side): Uint8Array {
  let pair=views.get(f)
  if(!pair){pair={};views.set(f,pair)}
  if(pair[s]?.length===N)return pair[s]!
  const a=pair[s]=new Uint8Array(N)
  if(!f.basin || f.outcome!==null)return a.fill(2)
  const data=f.basin.teams[s].explored??''
  for(let i=0;i<data.length;i++){
    const word=digits.indexOf(data[i])
    for(let j=0;j<6;j++)if(word&(1<<j))a[i*6+j]=1
  }
  light(a,f.basin,s,f.heroes[s],f.armies[s])
  if (!s && f.partner?.hp && !f.basin.journey?.realms) illuminate(a,f.partner,560)
  reports(a,f.basin,s,f.tick)
  // In solo campaigns both courts learn a walled town's flag. Mark only
  // its map cell as distant intelligence. This grants no vision or XP.
  if (f.basin.empire && !f.basin.journey) for (const p of f.basin.sites)
    if ((p.prosperity ?? 0) >= SETTLEMENTS[2]) a[index(p)] ||= 1
  return a
}

function reports(a:Uint8Array,b:BasinView,s:Side,tick:number) {
  // Market squares and caravans can be watched from afar. This public
  // view grants neither discovery rewards nor targeting to the rival AI.
  if(b.frontier && !b.journey) {
    for(const town of b.frontier.towns)illuminate(a,town,365)
    for(const cart of b.frontier.wagons)illuminate(a,cart,228)
  }
  // A besieged square rings its alarm bell. This brief report shows the
  // battle on N without charting the route there or awarding exploration.
  if(b.journey && b.frontier){
    const v=b.frontier
    // Wagons we direct report danger around themselves without charting
    // the road permanently or granting exploration rewards.
    if(s===0 && b.journey.opening){
      const seat=b.journey.realms?.captain
      for(const w of v.wagons)if(w.requested&&(seat===undefined||seat===(w.requestedBy??0)))illuminate(a,w,155)
      const road=b.journey.pass?.road,cart=road?.convoy&&homeCart(road)
      if(cart&&(seat===undefined||seat===road!.convoy!.owner))illuminate(a,cart,155)
    }
    // The caller can see the charge without granting permanent discovery
    // or turning the tusker into a scout after it leaves the impact site.
    const herd=v.horde
    if(s===0 && (herd?.charge || herd?.crush)){
      const beast=b.creatures.find(m=>m.id===herd.mountain)
      if(beast)illuminate(a,beast,242)
    }
    const sighting=tuskerReport(b)
    if(sighting){
      illuminate(a,sighting.body,418)
      illuminate(a,sighting.town,328)
    }
    for(const pack of v.horde?.packs??[]) {
      const t=v.towns[pack.to]
      if(t && (!b.journey.conquest||a[index(t)]) && (pack.x-t.x)**2+(pack.y-t.y)**2<325**2)illuminate(a,t,346)
    }
    for(const t of v.towns)if(t.orcs && t.changed && tick-t.changed<480 && (!b.journey.conquest||a[index(t)]))illuminate(a,t,346)
  }
}

// A projected map includes last sightings. They are useful for drawing the
// map, but only a current sighting can authorize a new ferry raid.
const projected = new WeakMap<BasinView, {seat:Side; cells:Uint8Array}>()
export function targetSight(v:BasinView,s:Side) {
  const view=projected.get(v)
  if(view)return (p:Vec)=>view.seat===s && view.cells.length===N && view.cells[index(p)]===2
  if(!('game' in v))return // Unprojected simulation snapshots.
  return liveSight(v as Basin,s)
}

// Rebuild current sight at decision time. Survey refreshes less often and
// refreshing it here would grant exploration rewards for issuing orders.
export function liveSight(b:Basin,s:Side) {
  const cells=new Uint8Array(N), snapshot=b.snapshot()
  light(cells,snapshot,s,b.game.heroes[s],b.units(s))
  if (!s && b.game.partner?.hp && !b.realms) illuminate(cells,b.game.partner,560)
  if(!b.game.soloGrowth || s===0)reports(cells,snapshot,s,b.game.tick)
  return (p:Vec)=>cells[index(p)]===2
}
export function visibility(f:Frame,s:Side,p:Vec):0|1|2{
  return (sight(f,s)[index(p)]??0) as 0|1|2
}
// Temporary wagon reports light up the map but never chart a supply source.
export function exploredCell(data:string,p:Vec){
  const i=index(p)
  if(i<0||i>=data.length*6)return false
  const word=digits.indexOf(data[Math.floor(i/6)])
  return word>=0&&!!(word&(1<<(i%6)))
}
export const onChart=(t:TeamView,i:number)=>!!((t.surveyed??0)&(1<<i))

// Apply the same view to all presentation surfaces, including library, audio,
// combat effects, overlays and targeting. Slot IDs must survive occlusion.
export class FieldIntel {
  private sites: (Site|undefined)[]=[]
  private wild: (WildState|undefined)[]=[]
  private posts: (Structure|undefined)[]=[]
  private towns: import('./frontier').FrontierTown[]=[]
  private lastSeed?:number
  private round=-1
  project(f:Frame, s:Side){
    const b=f.basin
    if(!b||f.outcome!==null)return
    // A classic save already stores its raw seed here. Keep those sightings
    // when restoring it after an expanded campaign with the same seed.
    const key=b.worldSeed===undefined?undefined:worldKey(b.worldSeed,b.borderlands)
    if(key!==this.lastSeed || f.round!==this.round) {
      this.lastSeed=key
      this.round=f.round
      this.wild=[]
      this.posts=[]
      this.towns=[]
      this.sites=[]
    }
    const a=sight(f,s)
    projected.set(b,{seat:s,cells:a})
    const live=(p:Vec)=>a[index(p)]===2, e=foe(s)
    const realms=s===0 ? b.journey?.realms : undefined
    // Word of a lost flag reaches the map and the order picker together.
    // Retain only the reported owner, never unseen defenders or progress.
    const lost=s===0?b.journey?.conquest?.lost:undefined
    const reportedOwner=(kind:'site'|'wild',i:number)=>{
      const loss=lost?.find(p=>b.frontier?.towns[p.town]?.[kind]===i)
      return loss ? loss.flag==='rival' ? 1 as const : -1 as const : undefined
    }
    b.sites=b.sites.map((site,i)=>{
      if(live(site))return this.sites[i]=site
      const memory=this.sites[i]
      if (b.empire && !b.journey && (site.prosperity ?? 0) >= SETTLEMENTS[2]) {
        return this.sites[i] = { x: site.x, y: site.y, name: site.name, owner: site.owner,
          raisedAt: site.raisedAt, prosperity: SETTLEMENTS[2], contested: false, raising: -1, progress: 0, spent: false }
      }
      return {...(memory??site), owner:reportedOwner('site',i)??memory?.owner??-1, contested:false, progress:0, raising:-1,
        guarded:false, prosperity:memory?.prosperity, spent:memory?.spent??false, inside:undefined, evacuation:undefined, rescue:memory?.rescue}
    })
    b.buildings=b.buildings.map((p,i)=>{
      if(live(p)||(p.owner===s && !realms?.otherPosts.includes(i)))return this.posts[i]=p
      const previous=this.posts[i]
      if(previous && previous.owner!==s && previous.serial===p.serial)return previous
      return {...p, x:-9999, y:-9999, hp:0, vacant:true}
    })
    const places=wildPlaces(b)
    b.wilderness=b.wilderness?.map((state,i)=>{
      if((state.owner===s && !realms?.otherWild.includes(i)) ||
        (places[i] && live(places[i])))return this.wild[i]=state
      // Never disclose a distant fight through a missing marker or countdown.
      const last=this.wild[i]
      const owner=reportedOwner('wild',i)??last?.owner??-1
      return last ? {...last, owner, claim:-1, progress:0} :
        {guards:0,claim:-1,owner,progress:0,at:0,trained:0}
    })
    if(b.journey && b.frontier){
      const v=b.frontier, flag=b.journey.localFlag
      const visibleFlag=(report:NonNullable<typeof flag>)=>{
        const square=report.town===undefined?b.sites[report.site]:v.towns[report.town]
        return !!square && live(square)
      }
      if(flag && !visibleFlag(flag))delete b.journey.localFlag
      if(b.journey.companyFlags)b.journey.companyFlags=b.journey.companyFlags.filter(visibleFlag)
      // Remember the flag last witnessed by this viewer. Do not reveal a
      // distant conquest (or liberation) through the map or town tooltip.
      const bells=b.journey.afterlife?.bells
      v.towns=v.towns.map(t=>{
        if(live(t))return this.towns[t.id]={...t,blackBell:bells?.some(k=>k.town===t.id&&k.state==='black')}
        const memory=this.towns[t.id]
        const loss=lost?.find(p=>p.town===t.id)
        const last={...(memory??t),owner:memory?.owner??-1,orcs:memory?.orcs,blackBell:memory?.blackBell,scorched:memory?.scorched,
          rank:memory?.rank??0,population:memory?.population??0,danger:false}
        if(t.city){
          // A demand or truce reaches our court even after the scout leaves.
          // It grants no view of guards, retaliation parties or the other
          // court's treaties. Annexation also cancels outstanding offers.
          const seat=realms?.captain??0,terms=cityRelation(t,seat)
          last.city=freeCity(t.city.kind)
          last.city.guards=0
          if(!terms)last.city.annexed=true
          if(terms&&!s)last.city.relations[seat]={...terms}
        }
        if(loss)return this.towns[t.id]={...last,owner:loss.flag==='rival'?1:-1,orcs:loss.flag==='orc',blackBell:loss.flag==='dead'}
        return last
      })
      v.wagons=v.wagons.filter(live)
      if(realms)v.wagons=v.wagons.map(w=>w.requested&&realms.captain!==(w.requestedBy??0)?
        {...w,bannerSeat:w.bannerSeat??w.requestedBy??0,requested:undefined,requestedBy:undefined,convoy:undefined}:w)
      v.folk=v.folk?.filter(live)
      if(v.horde)v.horde.packs=v.horde.packs.filter(live)
      if(v.escape && !live(v.escape.wagon))delete v.escape
    }
    b.creatures=b.creatures.filter(live)
    b.loot=b.loot.filter(p=>p.owner===s||live(p))
    b.zones=b.zones.filter(z=>live(z)||live({x:z.tx,y:z.ty}))
    f.fx=f.fx.filter(live)
    if(f.contacts)f.contacts=f.contacts.filter(live)
    f.releases=f.releases.filter(r=>live(r)||live({x:r.endX,y:r.endY}))
    for(const u of f.armies[e])if(!live(u)){u.hp=0;u.x=u.y=-9999;u.group=0}
    if(realms) {
      for(const i of b.journey!.partnerCompany??[]){
        const u=f.armies[0][i]
        if(u && !live(u)){u.hp=0;u.x=u.y=-9999;u.group=0}
      }
      const rival=f.partner
      if(realms.mode==='war' && rival && !live(rival)){
        rival.x=rival.y=-9999;rival.hp=rival.back=0;rival.slot=-1;rival.post=null
      }
    }
    const h=f.heroes[e]
    if(!live(h)){h.x=h.y=-9999;h.hp=0;h.back=0;h.slot=-1;h.post=null}
    const t=b.teams[e]
    delete t.siteYields
    t.squads=[null,null,null]
    if(t.pin&&!live(t.pin))t.pin=null
    t.sailing=t.ferry=0
  }
}
