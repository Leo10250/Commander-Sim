import { independentCity } from './cityStates'
import { siegeSeconds } from './townDefense'
import type { Basin } from './basin'
import type { Infantry } from './army'
import { TYPES, type Mob, type Structure } from './content'
import type { FrontierTown, FrontierWagon, Traveller } from './frontier'
import { isTraveller } from './contact'
import { fortification } from './map'
import { terrainBlocked } from './landscape'
import { MID, dist2, facing, type Fighter, type Vec } from './model'
import { ground } from './raids'
import { contact } from './rampart'
import { musterSize, publicDefenses, spottedGuard, type Scouting } from './raidStrength'

export type HordeView = {
  packs: (Vec & { from: number; to: number; count: number; progress: number; fighting: boolean; contact?:Vec; gathering?:boolean })[]
  mountain?: number
  drum?: number
  drumsAt?: Vec
  spoils?: Vec
  stolen?: number
  charge?: Vec
  crush?: Vec & {at:number}
}
type Warrior = { body: Mob; ready: number }
type Band = { from: number; to: number; warriors: Warrior[]; hold: number; engaged: number
  clash?:Vec & {at:number}; rendezvous?:Vec & {until:number} }
type Tusker = Warrior & { drummer: Mob; band: Band; impact?: Vec & {at:number} }
type Victim = Fighter | Infantry | Mob | Traveller
const seconds = 60, siege = 6 * seconds

function flank(body: Mob, behind: number, across: number) {
  const dx = Math.cos(body.dir), dy = Math.sin(body.dir)
  return {x:body.x - behind*dx - across*dy, y:body.y - behind*dy + across*dx}
}

// Stay on the near flank where the rider can see the drummer.
function drumPosition(body: Mob) {
  return flank(body, 85, Math.cos(body.dir) > 0 ? 126 : -126)
}

function march(b: Basin, m: Mob, to: Vec, speed: number) {
  const p = b.navigation.roam(m,to), distance = Math.sqrt(dist2(m, p))
  if (distance < 2) return
  m.dir = facing(m, p)
  const step = Math.min(distance, speed / 10)
  m.x += Math.cos(m.dir) * step
  m.y += Math.sin(m.dir) * step
  ground(b, m)
}

// Pledges and captures change the actual flag before Frontier synchronizes
// its towns. A muster or a guard shift on that same beat must see the flag.
function occupied(b: Basin, town: FrontierTown) {
  return town.orcs && town.owner === -1 &&
    (town.site >= 0 ? b.sites[town.site] : b.wilderness[town.wild]).owner === -1
}

// The original stockade defenders belong to Wilderness. Men who march
// out keep their identity and injuries, even if their home later falls.
export class Horde {
  readonly view: HordeView = { packs: [] }
  get packs() {return this.view.packs}
  get mountain() {return this.view.mountain}
  get drum() {return this.view.drum}
  private readonly towns: FrontierTown[]
  private readonly bands: Band[] = []
  private tusker?: Tusker
  drummer?: Fighter
  private nextMarch = 23 * seconds
  private rested: number[]
  private nextGuard: number[]
  // Lazily allocated so the initial identity table matches IV.5.3 saves.
  private sightings?:Record<number,Scouting>
  private volleys = new WeakMap<Mob, number>()

  constructor(b: Basin) {
    this.towns = b.frontier!.towns
    if(b.journey?.memory)this.nextMarch=110*seconds
    this.rested = this.towns.map(() => 0)
    this.nextGuard = this.towns.map(t => (15 + t.id) * seconds)
    for (const t of this.towns) if (t.culture === 'orc' && t.owner === -1) t.orcs = true
    this.muster(b, true)
    this.report(b.game.tick)
  }

  guardCount(id: number) {
    const t = this.towns[id]
    let n = this.tusker?.drummer.hp && this.tusker.body.hp && dist2(this.tusker.body,t)<230**2 ? 1 : 0
    for (const a of this.bands) if (a.to === id)
      for (const w of a.warriors) if (w.body.hp && dist2(w.body,t)<235**2) n++
    return n
  }
  guarded(id: number) { return this.guardCount(id)>0 }
  attacking(id: number) {
    return !this.towns[id].orcs && this.guarded(id)
  }
  destination(m: Mob) {
    if (m === this.tusker?.drummer || m === this.tusker?.body) return this.tusker.band.to
    return this.bands.find(a=>a.warriors.some(w=>w.body===m))?.to
  }
  cutters(id:number){
    // Pick actual members of this expedition once. Cutting them down
    // on the road opens the route for the rest of this evacuation.
    const band=this.bands.find(a=>a.to===id && a.from!==id)
    return band?.warriors.filter(w=>w.body.hp && w.body.kind!=='chief').slice(0,2).map(w=>w.body.id)??[]
  }
  beat(at: Fighter) {
    if (this.tusker?.body.hp && this.drummer === at) this.view.charge = { x:at.x, y:at.y }
  }

  // The drum marks one patch of ground. A charge can break a garrison,
  // including its own escort, but the caller has to get out of the way.
  private stampede(b:Basin, body:Mob) {
    const v=this.view, now=b.game.tick
    if (v.spoils) {
      const h=b.game.nearestHero(0,v.spoils)
      if (h.hp && !h.back && dist2(v.spoils,h)<86**2) {
        delete v.spoils
        v.stolen=now
        this.drummer=h
        h.horn=0
      }
    }
    const caller=this.drummer
    if (caller && !caller.horn) b.game.asCaptain(b.game.ownerOf(caller),()=>{b.teams[0].horn=100})
    if (v.crush && now-v.crush.at>54) delete v.crush
    const p=v.charge
    if (!p) return false
    if (!b.wild.free(body)) return true
    if (dist2(p,body)>52**2) {
      const before = dist2(p,body)
      march(b,body,p,381)
      if (before-dist2(p,body)>1) return true
      // An intact rampart stops the charge. Hit that wall instead of
      // running indefinitely against it at the edge of a settlement.
      if (b.buildings.some(w=>w.hp && fortification(w.kind) && dist2(contact(w,body),body)<94**2)) {
        p.x=body.x
        p.y=body.y
      }
      return true
    }
    if (!b.fight.warn('slam',-1,body,p,202,.6,92,body)) return true
    v.crush={...p,at:now+36}
    delete v.charge
    return true
  }

  // Adjacent roads are attractive, but a broken line of trade doesn't
  // wall off a whole region. The first march is already at the outskirts.
  muster(b: Basin, dawn = false) {
    const now = b.game.tick
    if (this.bands.filter(a => a.from !== a.to).length >= 3) return
    let from: FrontierTown | undefined, to: FrontierTown | undefined, best = Infinity
    for (const home of this.towns) {
      if (!occupied(b, home) || home.danger || home.population < 7 || this.rested[home.id] > now) continue
      for (const target of this.towns) {
        // A sovereign garrison is not an undefended village. After a
        // conquest the new ruler must provide their own watch.
        const contested=independentCity(target)||b.journey?.unliving?.occupied(target)
        if (contested&&(dawn||!b.journey?.memory)||target.orcs||this.bands.some(a=>a.to===target.id&&a.from!==a.to))continue
        // The scripted first defense has its own expedition. Let the
        // settlement have a quiet season before it becomes a target again.
        if(b.journey?.memory && target.owner===0 && (!b.journey.founded ||
          now-Math.max(target.changed,b.journey.foundedAt)<4*60*seconds ||
          b.journey.afterlife.moon || b.journey.conquest?.invasion))continue
        const refugeRaid=target.site===0 && b.journey?.escort && !b.journey.founded &&
          !b.journey.pledged.includes(target.id) && !b.journey.offers.includes(target.id)
        if (!refugeRaid && now < 50 * seconds && (target.id < 2 || target.site === 1)) continue
        const road = b.frontier!.roads.some(pair => pair.includes(home.id) && pair.includes(target.id))
        const crossing = (target.x < MID.x) !== (home.x < MID.x)
        let score = Math.sqrt(dist2(home, target)) * (road ? .65 : 1) + (crossing ? 2500 : 0)
          - home.rank * 95 - home.population * 11
        // Once the crown is raised, strike at its supply towns. Use the
        // normal muster, its finite population and the same roads as ever.
        const j=b.journey
        if(j?.conquest && target.owner===0 && now-j.foundedAt>=15*seconds && !j.afterlife.moon &&
           !target.danger && !this.packs.some(p=>this.towns[p.to].owner===0)){
          score-=target.id===j.seat?1600:3100
        }
        if(!dawn&&b.journey?.memory){
          if(b.journey.unliving.occupied(target))score-=1950
          else if(target.owner===1)score-=1550
        }
        if(refugeRaid)score-=9000
        if (dawn) {
          const refuge = this.towns[1], distance = Math.sqrt(dist2(target, refuge))
          if ((refuge.x < MID.x) !== (target.x < MID.x)) score += 16000
          if (distance < 1000 || distance > 3000) score += 5400
          if (target.site >= 0) score -= 1200
          if (dist2(home, target) < 990 ** 2) score += 1500
        }
        if (score < best) { best = score; from = home; to = target }
      }
    }
    if (from && to){
      if(!dawn&&b.journey?.memory&&(to.owner!==-1||to.city||b.journey.unliving.occupied(to)))this.plan(b,from,to)
      else this.send(b,from,to,dawn)
    }
  }

  // Commit a real expedition when the first hall opens. If another band
  // is already coming, the settlement faces that attack just once.
  retaliate(b: Basin, town: FrontierTown) {
    if (this.packs.some(a => a.to === town.id)) return
    const cost = (t: FrontierTown) => Math.sqrt(dist2(t, town)) +
      ((t.x < MID.x) === (town.x < MID.x) ? 0 : 2500)
    const source = this.towns.filter(t => occupied(b, t) && !t.danger && t.population >= 7)
      .sort((a, c) => cost(a) - cost(c))[0]
    if (!source) return
    // Scripted rehearsals pre-resolve this encounter to stock a later
    // battle. Keep that withdrawal fixed. Ordinary campaigns have town life.
    if(b.journey?.memory)this.plan(b,source,town)
    else this.send(b,source,town,false,[],5)
    this.report(b.game.tick)
  }

  private plan(b:Basin,from:FrontierTown,to:FrontierTown){
    const now=b.game.tick, distance=(p:Vec)=>Math.sqrt(dist2(p,to))
    const wanted=musterSize(now,to,publicDefenses(b,to),this.sightings?.[to.id])
    const available=(p:FrontierTown)=>Math.min(7+p.rank,p.population-3)+
      Math.min(2,Math.max(0,(this.bands.find(a=>a.to===p.id&&a.from===p.id)?.warriors.length??0)-1))
    const neighbors=this.towns.filter(p=>p!==from&&occupied(b,p)&&!p.danger&&p.population>=7&&
      this.rested[p.id]<=now&&distance(p)<=distance(from)+1900&&(p.x<MID.x)===(from.x<MID.x))
      .sort((a,c)=>distance(a)-distance(c)).slice(0,2)
    const camps=[from,...neighbors]
    // A hopeless siege can leave the road quiet. The opening then credits
    // the peaceful defense just like a campaign with no surviving outpost.
    if(camps.reduce((n,p)=>n+available(p),0)<wanted*.6&&wanted>11)return
    const group:Band[]=[]
    let need=wanted
    for(const camp of camps){
      if(need<=0)break
      const party=this.send(b,camp,to,false,[],Math.min(available(camp),Math.max(3,need)))
      group.push(this.bands[this.bands.length-1])
      need-=party.length
    }
    if(group.length>1){
      const scale=Math.min(.66,540/Math.max(1,distance(from)))
      const point=ground(b,{x:to.x+(from.x-to.x)*scale,y:to.y+(from.y-to.y)*scale})
      const until=now+Math.min(48,Math.ceil(Math.max(...group.map(a=>distance(this.towns[a.from])))/115)+4)*seconds
      for(const a of group)a.rendezvous={...point,until}
    }
  }

  send(b:Basin,from:FrontierTown,to:FrontierTown,dawn=false,escort:Mob[]=[],limit=Math.min(7,5+from.rank)){
    const now=b.game.tick
    const warriors: Warrior[] = []
    // Leave a chief at the stockade. Draw the rest from its guards, a
    // previous expedition, then residents willing to take up an axe.
    if (from.culture === 'orc') {
      const guards = b.wild.muster(from.wild).filter(m => m.kind === 'invader' && b.wild.free(m))
      for (const m of guards.slice(0, Math.min(2,limit))) {
        b.wild.march(m)
        warriors.push({ body: m, ready: now })
      }
    }
    const home = this.bands.find(a => a.from === from.id && a.to === from.id)
    if (home && home.warriors.length > 1)
      warriors.push(...home.warriors.splice(1, Math.min(2,limit-warriors.length)))
    const count = limit
    while (warriors.length < count && from.population > 3) {
      const chief = warriors.length === count - 1
      const body = b.wild.roamer(chief ? 'chief' : 'invader', from,
        chief ? 420 + from.rank * 45 : 140 + from.rank * 22)
      warriors.push({ body, ready: now })
      from.population--
    }
    const angle = facing(from, to)
    const band = { from: from.id, to: to.id, warriors, hold: 0, engaged: -1 }
    if (dawn) {
      const start = {x:to.x - Math.cos(angle)*835, y:to.y - Math.sin(angle)*835}
      const body = b.wild.roamer('colossus', ground(b, start), 2650)
      body.dir = angle
      const drummer = b.wild.roamer('invader', ground(b, drumPosition(body)), 130)
      drummer.dir = angle
      this.view.mountain = body.id
      this.view.drum = drummer.id
      this.tusker = {body, drummer, band, ready:now}
    }
    for (const [i, { body }] of warriors.entries()) {
      if (dawn && this.tusker) {
        Object.assign(body, this.escort(i))
      } else {
        body.x += Math.sin(i * 2.4) * 39
        body.y += Math.cos(i * 2.4) * 39
      }
      body.dir = angle
      ground(b, body)
    }
    for(const body of escort)warriors.push({body,ready:now})
    this.bands.push(band)
    this.rested[from.id] = now + 67 * seconds
    return warriors.map(w=>w.body)
  }

  private escort(i: number) {
    return flank(this.tusker!.body, 158 + Math.floor(i/2)*44, i%2 ? 42 : -42)
  }

  private drive(b: Basin, train: Tusker) {
    const {body:m, drummer} = train, now = b.game.tick
    if (!m.hp) {
      if (drummer.hp) {
        train.band.warriors.push({body:drummer, ready:now})
        if (!this.bands.includes(train.band)) this.bands.push(train.band)
      }
      delete this.tusker
      delete this.view.mountain
      delete this.view.drum
      delete this.view.spoils
      delete this.view.charge
      delete this.view.crush
      return
    }
    if (!drummer.hp) {
      const refuge = this.towns.filter(t=>t.orcs && t.culture === 'orc')
        .sort((a,c)=>dist2(m,a)-dist2(m,c))[0] ?? this.towns[train.band.from]
      if (this.view.drum !== undefined) {
        delete this.view.drum
        this.view.spoils={x:drummer.x,y:drummer.y}
        b.fight.stop(m)
        delete train.impact
        // Its escort breaks ranks and follows it home. Troops already
        // fighting far away never hear the drum fall silent.
        const escort = train.band.warriors.filter(w=>w.body.hp && dist2(w.body,m)<360**2).slice(1)
        if (escort.length) {
          train.band.warriors = train.band.warriors.filter(w=>!escort.includes(w))
          this.bands.push({from:refuge.id,to:refuge.id,warriors:escort,hold:0,engaged:-1})
        }
      }
      const impact=this.view.crush
      if (this.drummer && impact && now>=impact.at && now-impact.at<6) b.game.asCaptain(b.game.ownerOf(this.drummer),()=>{
        for (const mob of b.creatures)
          if (mob!==m && mob.hp && dist2(mob,impact)<212**2) b.wild.damage(mob,520,0,true,true)
        for (const wall of b.buildings)
          if (wall.hp && wall.owner===1 && dist2(wall,impact)<212**2) b.land.hit(wall,630,0,m)
      })
      if (this.stampede(b,m)) return
      if (b.wild.free(m) && dist2(m,refuge) > 117 ** 2) march(b,m,refuge,118)
      return
    }
    // An occupation leaves its survivors behind. The tusker walks over
    // the actual terrain and crossings to the next siege, even if it is late.
    if (train.band.from === train.band.to || !train.band.warriors.length) {
      // The first town's counterattack is for a small party. Keep the
      // roaming colossus with a different expedition until it is over.
      const first = b.journey?.opening
      const next = this.bands.filter(a=>a.from!==a.to && a.warriors.length &&
        !(first?.project && !first.result && first.town===a.to))
        .sort((a,c)=>dist2(m,this.towns[a.to])-dist2(m,this.towns[c.to]))[0]
      if (next) train.band = next
    }
    if (b.wild.free(drummer)) march(b,drummer,drumPosition(m),147)
    const t = this.towns[train.band.to], folk = b.frontier!.view.folk ?? []
    const guards = !t.orcs && t.wild >= 0 ? b.wild.militia(t.wild) : b.journey?.stand.defenders(t.id)??[]
    // Skirmish resolves the marked hit on armies and architecture. Apply
    // the same footprint to independent defenders who are still inside.
    if (train.impact && now >= train.impact.at) {
      const p = train.impact
      for (const u of folk) if (dist2(u,p)<132**2 && !b.wild.sheltered(m,u)) u.hp = Math.max(0,u.hp-108)
      for (const g of guards) if (dist2(g,p)<132**2 && !b.wild.sheltered(m,g)) b.wild.clash(g,108,m)
      m.hit = .28
      delete train.impact
    }
    if (!b.wild.free(m)) return
    if (train.impact) delete train.impact // interrupted before impact
    if (now >= train.ready) {
      let d = 161 ** 2, target: Vec | undefined
      const consider = (p: Vec) => {
        if (dist2(m,p)<d) { d=dist2(m,p); target=p }
      }
      for (const u of [...folk,...guards,...b.game.fighters]) if (u.hp) consider(u)
      b.game.army.nearby(m,161,u=>{if (u.hp && !TYPES[u.kind].air) consider(u)})
      for (const wall of b.buildings) if (wall.hp && !wall.vacant && fortification(wall.kind))
        consider(contact(wall,m))
      if (target && b.fight.warn('slam',-1,m,target,132,1.2,76,m)) {
        train.band.engaged = now
        train.impact = {x:target.x,y:target.y,at:now+72}
        train.ready = now+224
        return
      }
    }
    if (dist2(m,t)>105**2) march(b,m,t,40)
  }

  private reinforce(b: Basin, t: FrontierTown) {
    if (t.danger || t.population < 6 || b.game.tick < this.nextGuard[t.id]) return
    this.nextGuard[t.id] = b.game.tick + (29 - t.rank * 3) * seconds
    let guard = this.bands.find(a => a.from === t.id && a.to === t.id)
    const count = (guard?.warriors.length ?? 0) + (b.wilderness[t.wild]?.guards ?? 0)
    if (count >= 3 + t.rank) return
    if (!guard) {
      guard = { from: t.id, to: t.id, warriors: [], hold: 0, engaged: -1 }
      this.bands.push(guard)
    }
    // The original chief dies once. Only an expedition can bring another
    // leader into the square, never the unattended garrison timer.
    const body = b.wild.roamer('invader', t, 155 + t.rank * 24)
    guard.warriors.push({ body, ready: b.game.tick + 30 })
    t.population--
  }

  private capture(b: Basin, t: FrontierTown, band: Band) {
    const now = b.game.tick
    if (t.site >= 0) {
      const site = b.sites[t.site]
      if (site.owner !== -1) {
        const former = b.teams[site.owner]
        if (former.rally === t.site) former.rally = -1
        // Use normal destruction so workers leave, beds close and the
        // ruins remain on their real footprints for the next conqueror.
        for (const post of b.buildings)
          if (post.site === t.site && post.hp && !post.vacant) b.land.hit(post, post.hp, -1, t)
      }
      site.owner = site.raising = -1
      site.raisedAt = now
      site.progress = 0
      delete site.evacuation
    } else {
      const wild = b.wilderness[t.wild]
      wild.owner = wild.claim = -1
      wild.at = now
      wild.progress = 0
    }
    t.owner = -1
    b.journey?.unliving?.parish.dislodge(t.id)
    t.orcs = true
    t.changed = now
    t.recruits = t.enlisted = 0
    t.population = Math.max(3, t.population - 2)
    this.nextGuard[t.id] = now + 23 * seconds
    this.rested[t.id] = now + 32 * seconds
    // Survivors keep the square. Kill them before fresh guards arrive.
    b.journey?.guilds?.occupy(t,band.warriors.map(w=>w.body))
    // An allied column arriving later reinforces the captured square.
    for(const a of this.bands)if(a.to===band.to){
      a.from=a.to
      a.hold=0
      delete a.rendezvous
    }
  }

  private fight(b: Basin, w: Warrior, target: Victim) {
    const m = w.body, now = b.game.tick, chief = m.kind === 'chief'
    if (dist2(m, target) > (chief ? 71 : 40) ** 2 || (b.journey && terrainBlocked(m,target))) {
      march(b, m, target, 146)
      return
    }
    if (w.ready > now || b.wild.sheltered(m, target)) return
    m.dir = facing(m, target)
    const damage = chief ? 53 : 28
    if (chief && 'side' in target && !isTraveller(target)) {
      w.ready = now + (b.fight.warn('slam', -1, m, target, 85, .79, 40, m) ? 143 : 12)
      return
    }
    w.ready = now + (chief ? 84 : 59)
    m.hit = .18
    if (isTraveller(target)) target.hp = Math.max(0, target.hp - damage)
    else if ('formation' in target) b.fight.hurt(target, damage, m)
    else if ('back' in target) {
      if (b.game.hitHero(target, m, damage + 8, 6) === 'parry') w.ready += 57
    } else b.wild.clash(target, damage, m)
  }

  private siege(b: Basin, w: Warrior, post: Structure) {
    const m = w.body, p = contact(post, m)
    m.mark = b.buildings.indexOf(post)
    if (dist2(m, p) > 74 ** 2) { march(b, m, p, 123); return }
    if (w.ready > b.game.tick) return
    m.dir = facing(m, p)
    m.hit = .18
    b.land.hit(post, m.kind === 'chief' ? 245 : 104, -1, m)
    w.ready = b.game.tick + 65
  }

  private cutRoad(b:Basin,w:Warrior,cart:FrontierWagon,foes:Victim[]){
    const e=cart.escort!,m=w.body,now=b.game.tick
    const t=this.towns[cart.from],forward=Math.cos(cart.dir),across=Math.sin(cart.dir)
    const lead=Math.min(312,Math.sqrt(dist2(t,this.towns[cart.to]))*.48)
    const approaching=dist2(cart,t)<(lead-65)**2
    const offset=e.hunters[0]===m.id ? 36 : -36
    const mark=approaching ?
      {x:t.x+lead*forward-across*offset,y:t.y+lead*across+forward*offset}:cart
    // Ambush beyond the gate. Draw them off with your own shield or
    // station an advance guard across the road to seal the escape.
    let protector:Victim|undefined,nearest=Infinity
    for(const v of foes){
      if(!v.hp)continue
      const d=dist2(v,m)
      if(d>=nearest)continue
      const guarding=dist2(v,cart)<111**2 && !approaching && d<165**2
      if(guarding || (d<66**2 && dist2(v,t)>168**2)){
        protector=v
        nearest=d
      }
    }
    if(protector)return this.fight(b,w,protector)
    if(approaching || dist2(m,cart)>51**2)return march(b,m,mark,217)
    if(w.ready>now)return
    w.ready=now+63
    m.dir=facing(m,cart)
    m.hit=.19
    e.hit=now
    e.integrity=Math.max(0,e.integrity-26)
  }

  private act(b: Basin, a: Band) {
    const t = this.towns[a.to], home = a.from === a.to, now = b.game.tick
    if(!home&&a.rendezvous&&(now>=a.rendezvous.until||this.bands.every(other=>
      other.to!==a.to||!other.rendezvous||other.warriors.some(w=>w.body.hp&&dist2(w.body,other.rendezvous!)<144**2)))){
      for(const other of this.bands)if(other.to===a.to)delete other.rendezvous
    }
    if(!home&&now%60===0&&a.warriors.some(w=>w.body.hp&&dist2(w.body,t)<385**2))
      (this.sightings??={})[t.id]={guards:spottedGuard(b,t),at:now,owner:t.owner}
    const beast = this.tusker?.band===a && this.tusker.drummer.hp ? this.tusker.body : undefined
    const defenders = t.wild >= 0 && !t.orcs ? b.wild.militia(t.wild) : []
    const foes: Victim[] = [...defenders,...(b.journey?.stand.defenders(t.id)??[]), ...b.game.fighters, ...(b.frontier!.view.folk ?? []), ...(b.journey?.unliving?.hostiles??[])]
    for (const h of b.game.heroes)
      for (const u of b.units(h.side)) if (u.hp && !TYPES[u.kind].air) foes.push(u)
    if(b.journey?.memory&&b.cityGuards)foes.push(...b.cityGuards)
    // Local archers can thin the pack before it reaches the square.
    for (const guard of defenders) {
      if ((this.volleys.get(guard) ?? 0) > now || !b.wild.free(guard)) continue
      const victim = beast && dist2(guard,beast)<207**2 ? beast :
        a.warriors.find(({body}) => body.hp && dist2(guard, body) < 207 ** 2)?.body
      if (!victim || b.wild.sheltered(guard, victim)) continue
      guard.dir = facing(guard, victim)
      guard.hit = .14
      b.fight.warn('arrow', -1, guard, victim, 0, .18, 0)
      b.wild.clash(victim, 27 + t.rank * 4)
      a.clash={x:victim.x,y:victim.y,at:now}
      this.volleys.set(guard, now + 65)
      a.engaged = now
    }
    const cart=!home && b.frontier!.wagons.find(w=>w.from===t.id && w.escort && !w.escort.road && !w.escort.saved && !w.escort.lost)
    for (const [i, w] of a.warriors.entries()) {
      const m = w.body
      if (!b.wild.free(m) || m.hybrid&&b.journey?.guilds.casting(m)) continue
      if(m.hit>0)a.clash={x:m.x,y:m.y,at:now}
      // Keep a visible front line as the band closes around one defender.
      for (let j = 0; j < i; j++) {
        const other = a.warriors[j].body
        if (!other.hp || dist2(m, other) > 26 ** 2) continue
        const away = facing(other, m), push = 26 - Math.sqrt(dist2(m, other))
        m.x += Math.cos(away) * push
        m.y += Math.sin(away) * push
        ground(b, m)
      }
      m.mark = -1
      let d = 228 ** 2, target: Victim | undefined
      for (const v of foes) if (v.hp && (!home || dist2(v, t) < 224 ** 2) && dist2(m, v) < d) {
        d = dist2(m, v)
        target = v
      }
      // Walls can be breached even before the garrison comes into view.
      let obstacle: Structure | undefined
      for (const post of b.buildings) {
        if (!post.hp || post.vacant || !fortification(post.kind)) continue
        const range = dist2(m, contact(post, m))
        if (range >= 96 ** 2 || range >= d) continue
        obstacle = post
        d = range
      }
      if(cart && cart.escort!.hunters.includes(m.id) && !obstacle){
        this.cutRoad(b,w,cart,foes)
        a.engaged=now
        continue
      }
      const ready=w.ready
      if (obstacle) this.siege(b, w, obstacle)
      else if (target) this.fight(b, w, target)
      else if (!home && beast && dist2(beast,t)>200**2 && dist2(m,beast)<400**2) {
        march(b,m,this.escort(i),91)
        continue
      }
      else {
        const angle = i * 2.4 + (home ? now / 211 : 0)
        const radius = home ? 69 : 24 + i * 6
        const goal=a.rendezvous??t
        march(b, m, { x: goal.x + Math.cos(angle) * radius, y: goal.y + Math.sin(angle) * radius },
          home ? 66 : 115)
        continue
      }
      a.engaged = now
      if(w.ready!==ready)a.clash={x:m.x,y:m.y,at:now}
    }
    if (home) return
    const present = a.warriors.some(w => w.body.hp && dist2(w.body, t) < 108 ** 2)
    const defended = foes.some(v => v.hp && (!isTraveller(v)||v.role!=='wanderer'||v.target&&now-v.hit<60) && dist2(v, t) < 169 ** 2)
    a.hold = present && !defended ? a.hold + 36/siegeSeconds(b,t,6) : Math.max(0, a.hold - 12)
    if (a.hold >= siege) this.capture(b, t, a)
  }

  private report(tick: number) {
    const signal=this.tusker?.drummer
    this.view.drumsAt=signal?.hp ? {x:signal.x,y:signal.y} : undefined
    this.view.packs = []
    for (const a of this.bands) {
      if (a.from === a.to) continue
      let x = 0, y = 0, count = 0
      for (const { body } of a.warriors) if (body.hp) {
        x += body.x
        y += body.y
        count++
      }
      if (this.tusker?.band === a && this.tusker.drummer.hp) {
        for (const m of [this.tusker.body, this.tusker.drummer]) if (m.hp) {
          x+=m.x
          y+=m.y
          count++
        }
      }
      if (count) this.view.packs.push({
        from: a.from, to: a.to, x: x / count, y: y / count, count,
        gathering:a.rendezvous?true:undefined,
        contact:a.clash&&tick-a.clash.at<100?{x:a.clash.x,y:a.clash.y}:undefined,
        progress: a.hold / siege, fighting: a.engaged >= 0 && tick - a.engaged < 75,
      })
    }
  }

  advance(b: Basin) {
    if (this.tusker) this.drive(b, this.tusker)
    for (let i = this.bands.length - 1; i >= 0; i--) {
      const band = this.bands[i]
      band.warriors = band.warriors.filter(w => w.body.hp)
      if (!band.warriors.length) this.bands.splice(i, 1)
      else this.act(b, band)
    }
    for (const t of this.towns) if (t.orcs) {
      if (!occupied(b, t)) delete t.orcs
      else {
        // Native guards already protect their stockade against both
        // armies. They also strike back when adventurers raid on foot.
        if (t.culture === 'orc') for (const m of b.wild.militia(t.wild)) {
          if ((this.volleys.get(m) ?? 0) > b.game.tick || !b.wild.free(m)) continue
          const raider = b.frontier!.view.folk?.find(u => u.hp && dist2(m, u) < 68 ** 2)
          if (raider) {
            const w = {body: m, ready: 0}
            this.fight(b, w, raider)
            this.volleys.set(m, w.ready)
          }
        }
        this.reinforce(b, t)
      }
    }
    if (b.game.tick >= this.nextMarch) {
      this.muster(b)
      this.nextMarch = b.game.tick + (b.journey?.memory?68:32) * seconds
    }
    this.report(b.game.tick)
  }
}
