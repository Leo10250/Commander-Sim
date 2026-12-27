import { found, discoverable, salvageRole, riteOpen, markFound, reservedMajor, techniques } from './discoveries'
import {startCrossing,updateCrossing} from './ferry'
import { attachment, layout, segmentHP } from './rampart'
import {generation} from './doctrine'
import type { Basin } from './basin'
import type { Infantry } from './army'
import { CAMPS, MID, SIDES, dist2, foe, type Side, type Vec } from './model'
import {
  BUILDINGS,
  ECONOMY,
  BUILDER_RATE,
  COMMIT_TICKS,
  type WorksOrder, type FindOrder, type Opportunity,
  RECOVERY_TIME,
  FAMILIES,
  FINALS,
  LANDMARKS,
  PATHS,
  TECHNIQUES,
  TYPES,
  isProject,
  type ProjectOrder,
  type Building,
  type Loot,
  type Owner,
  type Plot,
  type Prize,
  type Structure,
} from './content'
import {
  structureHealth,
  buildTime,
  buildingRadius,
  PIERS,
  SITE_RADIUS,
  USE,
  keyVillage,
  editable,
  mayEdit,
  landmarkPoint,
  online,
  producer,
  captureNeeded,
  choices,
  wallOffsets,
  structuresAt,
  plotLimit,
  techLevel,
  town,
} from './map'

const STEP = 1 / 30

export class Construction {
  private b: Basin
  private owners = new Map<Structure | Loot, Infantry>()
  // Pending intentions remain worker-private until construction actually starts.
  private pending: (ProjectOrder | undefined)[] = []
  private nextId = 0
  private bonus = [0, 0]
  private disarmed = new Set<number>()
  private disputed = new Set<number>()
  private projectNo=0
  constructor(b: Basin) {
    this.b = b
  }

  add(s: Side, site: number, kind: Building, p: Vec, built = false, replace?:number, section?:number) {
    const plan=kind==='gate'&&layout(site,s)
    const span=section??(plan && dist2(plan.edges[0],p)<1?0:undefined)
    const tier=this.b.teams[s].era
    const max = span===undefined?structureHealth(kind):segmentHP(kind==='gate',tier)
    const project: Structure = {
      serial: ++this.projectNo,
      ...(span===undefined?{}:{span,tier}),
      x: p.x,
      y: p.y,
      owner: s,
      kind,
      site,
      hp: built ? max : Math.floor(max * 0.35),
      max,
      progress: built ? 1 : 0,
      worker: -1,
      down: 0,
      upgrade: null,
    }
    const plots=this.b.buildings
    const ordinary=ECONOMY.some(k=>k===kind)
    const index=replace??plots.findIndex(old=>old.vacant && old.owner===s && old.site===site &&
      (section!==undefined ? old.span===section : !attachment(old) && (ordinary ? ECONOMY.some(k=>k===old.kind) : kind==='wall' && old.kind==='wall' && dist2(old,p)<1)))
    // Preserve stable array addresses. The capture/production reward ledger
    // is keyed by slot, so rebuilding cannot farm era points or grow packets.
    if(index<0) plots.push(project)
    else plots[index]=project
    this.b.plots.invalidate()
    if(built && span===0) this.enclose(project)
    return project
  }
  private enclose(root:Structure){
    if(this.b.buildings.some(a=>!a.vacant && attachment(a)&&a.site===root.site && a.owner===root.owner))return
    for(const edge of layout(root.site,root.owner)!.edges.slice(1))
      this.add(root.owner,root.site,edge.gate?'gate':'wall',edge,true,undefined,edge.index)
  }
  dropMajor(u: Infantry) {
    const prizes: Partial<Record<typeof u.kind, Prize>> = {
      tank: 'salvage',
      ufo: 'emitter',
      dragon: 'egg',
      wizard: 'relic',
      troll: 'survivors',
      titan: 'device',
    }
    const prize = prizes[u.kind]
    const kind=u.kind==='dragon'?'taming':u.kind==='ufo'?'arsenal':undefined
    if (prize) this.drop(prize,u,kind&&u.defeatedBy!==undefined?found(kind,1<<u.defeatedBy,this.b.game.tick):undefined)
  }
  drop(kind: Prize, pos: Vec,offer?:Opportunity) {
    this.b.loot.push({
      x: pos.x,
      y: pos.y,
      kind,
      progress: 0,
      owner: -1,
      id: ++this.nextId,
      worker: -1,
      expires: 100,
      ...(offer?{offer}:{}),
    })
  }
  hit(b: Structure, power: number, attacker: Owner, from?:Vec) {
    if (!b.hp || attacker === b.owner) return
    const side = b.owner
    if (
      attacker === -1 &&
      b.site === -1 &&
      (b.kind === 'yard' || ['bastion', 'fort', 'castle'].includes(b.kind))
    ) {
      if (
        !this.b.buildings.some(
          (v) =>
            v !== b &&
            v.site === -1 &&
            v.owner === side &&
            online(v) &&
            ['yard', 'bastion', 'fort', 'castle'].includes(v.kind),
        )
      )
        power = Math.min(power, b.hp - 1)
    }
    if(power>0)this.b.recovery.struck(b)
    const producing=producer(b.kind)&&online(b)
    b.hp = Math.max(0, b.hp - Math.max(0, Math.round(power)))
    if (b.hp){if(power>0)this.b.cohesion.attacked(b);return}
    if(producing && attacker!==-1 && from) {
      const team=this.b.teams[attacker], hero=this.b.game.heroes[attacker]
      const source=from===hero && hero.slot>=0 ? this.b.units(attacker)[hero.slot] : from
      const id='group' in source && typeof source.group==='number' ? source.group : 0
      const q=team.squads[id-1]
      if(q && this.b.buildings[q.post]===b && (q.postSerial===undefined||q.postSerial===b.serial)){
        const to=this.b.buildings.filter(p=>p.owner===side&&p.kind==='barracks'&&online(p)).length
        team.squadNews=b.kind==='barracks' ?
          {id,event:'raided',at:this.b.game.tick,from:to+1,to} :
          {id,event:'sacked',at:this.b.game.tick,building:b.kind}
      }
    }
    const complete = b.progress === 1 && b.down <= 0
    b.down = 9
    b.upgrade = null
    b.work = undefined
    this.release(b)
    if (attacker !== -1 && complete && producer(b.kind)) {
      this.b.award(attacker, 'production', this.b.buildings.indexOf(b))
      // A working factory contains one chassis per match. A disabled field
      // vehicle also leaves a wreck, but recovered machines never drop another.
      const id = this.b.buildings.indexOf(b)
      if (b.kind === 'factory' && !this.disarmed.has(id)) {
        this.disarmed.add(id)
        this.drop('salvage', b)
      }
    }
    this.b.say(side, 'lost', b.kind)
  }
  disable(b: Structure, seconds: number) {
    this.b.recovery.close(b)
    b.down = Math.max(b.down, seconds)
    this.b.say(b.owner, 'disabled', b.kind)
  }
  private release(p: Structure | Loot) {
    const u = this.owners.get(p)
    if (u && u.duty === p) u.duty = undefined
    this.owners.delete(p)
    p.worker = -1
  }
  available(u: Infantry, releasing?:Structure) {
    const t = this.b.teams[u.side]
    return u.hp > 0 && !u.recovering && !u.group && (!u.duty || u.duty===releasing) && u.slot !== t.assetSlot &&
      !TYPES[u.kind].major && !TYPES[u.kind].air && !this.b.fight.locked(u) &&
      !(t.pin && TYPES[u.kind].job === 'support')
  }
  private work(p: Structure | Loot, s: Side) {
    const reward='site' in p ? undefined : salvageRole(p)
    let worker = this.owners.get(p)
    if (!worker?.hp || worker.duty !== p || worker.group || worker.kind===reward) {
      this.release(p)
      let best = Infinity
      worker = undefined
      for (const u of this.b.units(s)) {
        if (!this.available(u) || u.kind===reward) continue
        // Use expected completion time, so a distant specialist does not
        // displace a nearby helper who can finish the job sooner.
        const seconds = 'site' in p ? buildTime(p.upgrade ?? p.kind) : RECOVERY_TIME
        const cost = Math.sqrt(dist2(p, u)) / Math.max(1, u.speed) + seconds / (u.kind === 'builder' ? BUILDER_RATE : 1)
        if (cost < best) {
          best = cost
          worker = u
        }
      }
      if (!worker) return 0
      worker.duty = p
      p.worker = worker.slot
      this.owners.set(p, worker)
    }
    // Measure access from the edge of the structure. A castle footprint is
    // larger than the interaction range at an ordinary foundation.
    const reach = 'site' in p ? buildingRadius(p.kind) + 30 : 57
    if (worker.stun > 0 || worker.hurt > 0 || dist2(worker, p) > reach ** 2) return 0
    const enemy = this.b.game.heroes[foe(s)]
    if ((enemy.hp && dist2(enemy, p) < 48 ** 2) || this.b.game.army.closest(foe(s), p, 35)) return 0
    return worker.kind === 'builder' ? BUILDER_RATE : 1
  }
  wreck(s: Side, l: Loot) {
    if (l.kind !== 'salvage' || l.owner !== foe(s) || l.expires <= 0) return
    this.release(l)
    l.expires = 0
    this.b.say(l.owner, 'interrupted')
    this.b.say(s, 'repelled')
    this.b.game.emit('siege', s, l)
  }
  study(s:Side,o:FindOrder){
    const b=this.b,t=b.teams[s],h=b.game.heroes[s],now=b.game.tick
    if(!h.hp||t.editing>=0)return b.say(s,'missedFind')
    if(o.kind==='bloodRite'){
      if(h.back||o.id!== -t.research.blood||!riteOpen(t,now))return b.say(s,'missedFind')
      const p=techniques.bloodRite
      if(!b.fight.warn('spell',s,h,h,p.radius,p.wind,p.power))return b.say(s,'sealed')
      t.ward=0
      t.research.blood=t.research.until=0
      markFound(t,'bloodRite',now)
      b.say(s,'uncovered')
      return
    }
    const l=b.loot.find(x=>x.id===o.id)
    if(!l||l.offer?.kind!==o.kind||!discoverable(b,s,now,l))return b.say(s,'missedFind')
    this.claim(s,l,true)
  }
  private claim(s: Side, l: Loot,study=false) {
    const t = this.b.teams[s]
    if (
      l.owner !== -1 ||
      t.asset !== null ||
      this.b.loot.some((a) => a.owner === s) ||
      (!study && t.major >= 0 && reservedMajor(l))
    ) {
      this.b.say(s, 'full')
      return
    }
    const reward=salvageRole(l,study)
    if (!this.b.units(s).some((u) => this.available(u) && u.kind!==reward)) {
      this.b.say(s, 'noCrew')
      return
    }
    l.owner = s
    if(study&&l.offer)l.offer.studying=true
    this.work(l, s)
    this.b.say(s,study?'finding':'recovering', l.kind)
  }
  private recover(l: Loot, s: Side) {
    const t = this.b.teams[s]
    if ((reservedMajor(l) && t.major >= 0) || t.asset) {
      this.b.say(s, 'full')
      this.release(l)
      l.owner = -1
      if(l.offer)delete l.offer.studying
      l.progress = 0
      return
    }
    const u = this.owners.get(l)
    if (!u?.hp) return
    t.asset = l.kind
    if(l.offer?.studying)markFound(t,l.offer.kind,this.b.game.tick)
    const unit=salvageRole(l)
    if(unit){
      this.b.train(u,unit)
      t.assetSlot=u.slot
    }
    this.b.say(s, l.offer?.studying?'uncovered':'recovered', l.kind)
    this.release(l)
    l.expires = 0
  }
  private remove(b:Structure) {
    this.b.recovery.close(b)
    const alerts=this.b.teams[b.owner].signals
    if(this.b.buildings[alerts.risk]===b)alerts.risk=-1
    this.release(b)
    this.b.fight.stop(b)
    b.hp=0
    b.vacant=true
    b.down=0
    b.work=b.stalled=undefined
    b.upgrade=null
    for (const m of this.b.creatures) if(this.b.buildings[m.mark]===b) m.mark=-1
  }
  private clearPlot(old:Structure) {
    this.remove(old)
    if (old.kind==='gate') {
      for(const wall of this.b.buildings)
        if(wall.owner===old.owner && wall.site===old.site &&
            (attachment(wall) || (old.span===undefined && wall.kind==='wall' && wall.x===old.x &&
              wallOffsets.some(dy=>wall.y===old.y+dy)))) this.remove(wall)
    }
  }
  private swap(s:Side,p:Plot,remote=false) {
    const b=this.b,t=b.teams[s],h=b.game.heroes[s],i=remote?p.replaces!:t.editing
    const old=b.buildings[i]
    const legal=choices(b,s,false,i).find(v=>v.replaces===i && v.target===p.target && v.action===p.action)
    if (!h.hp || i<0 || i!==p.replaces || !editable(b,s,i) || !legal ||
       (!remote&&(!mayEdit(b,s,h,i)||dist2(h,legal)>=USE**2)) || (p.action!=='removePlot'&&!ECONOMY.some(k=>k===p.action))) {
      b.say(s,'changedSite')
      return
    }
    const next=ECONOMY.find(k=>k===p.action)
    if (next && !b.units(s).some(u=>this.available(u,old))) {
      b.say(s,'noCrew')
      return
    }
    this.clearPlot(old)
    t.editing=-1
    t.focus=null
    if(next) {
      const foundation=this.add(s,legal.target,next,legal,false,i)
      this.work(foundation,s)
      b.say(s,'working',next)
    } else b.say(s,'removed',old.kind)
  }

  // Validate a live B order against the same state as F. Neither a stale
  // site, a reused footprint, nor a forged coordinate can select a new job.
  request(s:Side,o:WorksOrder){
    const b=this.b,t=b.teams[s],site=b.sites[o.site]
    const fail=()=>b.say(s,'changedSite')
    if(!b.game.heroes[s].hp || t.editing>=0||o.site< -1||
       (o.site>=0&&(!site||site.owner!==s||site.contested))||
       (site?.raisedAt??0)!==o.raised)return fail()
    const action=o.action
    const service=action==='mend'||action==='fort'||action==='castle'
    if(o.slot>=0){
      const p=b.buildings[o.slot]
      if(!p||p.owner!==s||p.vacant||p.site!==o.site||p.serial!==o.serial)return fail()
    }else if(o.slot!==-1||o.serial!==0||service||action==='removePlot')return fail()
    const replacing=!service&&o.slot>=0
    if(replacing&&action!=='removePlot'&&!ECONOMY.some(k=>k===action))return fail()
    const target=service?o.slot:o.site
    const p=choices(b,s,false,replacing?o.slot:-1).find(p=>p.target===target&&p.action===action&&
      (action!=='sail'||p.x===PIERS[s].x))
    if(!p||p.replaces!==(replacing?o.slot:undefined))return fail()
    if(replacing)this.swap(s,p,true)
    else this.act(s,p)
  }

  act(s: Side, p: Plot | null) {
    if (!p) {
      this.b.say(s, 'noTarget')
      return
    }
    if (p.replaces!==undefined || p.action==='removePlot') {
      this.swap(s,p)
      return
    }
    if (p.blocked) {
      this.b.say(s, p.blocked)
      return
    }
    const b = this.b,
      t = b.teams[s],
      i = p.target
    const action = p.action
    if (action === 'rally') {
      t.rally = i
      b.say(s, 'raised')
      return
    }
    if (action === 'sail') {
      startCrossing(b,s,p.x===MID.x?s:p.x<MID.x?0:1)
      return
    }
    if (action === 'cancelClaim') {
      const l = b.loot.find((a) => a.id === i)
      if (l && l.owner === foe(s)) {
        this.release(l)
        l.owner = -1
        if(l.offer)delete l.offer.studying
        l.progress = 0
        b.say(foe(s), 'interrupted')
        b.say(s, 'repelled')
      }
      return
    }
    if (isProject(action)) {
      this.order(s, { action, target: i })
      return
    }
    if (BUILDINGS.some((k) => k === action) || action === 'mend') {
      if (!this.b.units(s).some((u) => this.available(u))) {
        b.say(s, 'noCrew')
        return
      }
    }
    if (action === 'mend' || action === 'fort' || action === 'castle') {
      const target = b.buildings[i]
      if (!target || target.owner !== s || target.down > 0) return
      target.upgrade = action === 'mend' ? target.kind : action
      if (target.hp <= 0) {
        target.hp = Math.round(target.max * 0.22)
        target.progress = 0
      }
      target.work = target.progress < 1 ? undefined : 0
      this.work(target, s)
      b.say(s, 'working', target.upgrade)
      return
    }
    if (!BUILDINGS.some((k) => k === action)) {
      const l = b.loot.find((a) => a.id === i)
      if (l) this.claim(s, l)
      return
    }
    const key = action as Building
    const next = this.add(s, i, key, p)
    this.work(next, s)
    b.say(s, 'working', key)
  }

  private project(s: Side, order: ProjectOrder) {
    return choices(this.b,s,false).find((p) => p.target === order.target && p.action === order.action && !p.blocked)
  }

  order(s: Side, order: ProjectOrder) {
    const b = this.b, t = b.teams[s]
    if (!isProject(order.action) || !this.project(s, order)) {
      b.say(s, 'changedSite')
      return
    }
    if (!b.units(s).some((u) => this.available(u))) {
      b.say(s, 'noCrew')
      return
    }
    // A short grace window allows a different F order to supersede this one.
    this.pending[s] = {action: order.action, target: order.target}
    t.commitAt = b.game.tick + COMMIT_TICKS
    b.say(s, 'queued')
  }

  private landmark(s: Side) {
    const b = this.b, t = b.teams[s], order = this.pending[s]
    if (!order || b.game.tick < t.commitAt) return
    this.pending[s] = undefined
    t.commitAt = 0
    const p = this.project(s,order)
    if (!p) {
      b.say(s, 'changedSite')
      return
    }
    if (!b.units(s).some((u) => this.available(u))) {
      b.say(s, 'noCrew')
      return
    }
    const key = order.action, level = techLevel(key)
    if (level === 1) t.primary = FAMILIES[LANDMARKS.findIndex((k) => k === key)]
    else if (level === 2) t.path = PATHS[FINALS.findIndex((k) => k === key)]
    else t.secondary = FAMILIES[TECHNIQUES.findIndex((k) => k === key)]
    this.work(this.add(s, p.target, key, p), s)
    b.say(s, 'choiceLocked', key)
  }
  private finish(b: Structure) {
    const s = b.owner,
      t = this.b.teams[s]
    const isRepair = b.upgrade === b.kind
    b.work = undefined
    b.stalled = undefined
    if (b.upgrade) b.kind = b.upgrade
    b.upgrade = null
    b.progress = 1
    if(b.span!==undefined){
      b.tier=t.era
      b.hp=b.max=segmentHP(b.kind==='gate',t.era)
      if(b.span===0)this.enclose(b)
    }else b.hp = b.max = structureHealth(b.kind)
    const worker = this.owners.get(b)
    if (worker) worker.merit++
    this.release(b)
    const level = techLevel(b.kind)
    if (level > t.phase) t.phase = level
    t.completion = { at: this.b.game.tick, kind:b.kind, repair:isRepair }
    if (
      ((b.kind === 'gate' && b.span===undefined) || b.kind === 'fort') &&
      !this.b.buildings.some((w) => !w.vacant && w.kind === 'wall' && dist2(w, b) < 84 ** 2)
    ) {
      for (const dy of wallOffsets) this.add(s, b.site, 'wall', { x: b.x, y: b.y + dy }, true)
    }
    if (!isRepair) this.b.award(s, 'build', this.b.buildings.indexOf(b))
    this.b.say(s, isRepair ? 'repaired' : level ? 'readyTech' : 'bonus', b.kind)
  }
  private occupy(i: number, s: Side) {
    const b = this.b,
      site = b.sites[i],
      t = b.teams[s]
    site.owner = s
    site.raisedAt = b.game.tick
    site.progress = 0
    site.raising = -1
    t.captures++
    if (town(site)) b.award(s, 'capture', i)
    if (keyVillage(site) || (site.name==='outpost' && t.rally<0)) t.rally = i
    const former = b.teams[foe(s)]
    if (former.rally === i) former.rally = -1
    // Occupying a forward outpost restores a light garrison on the river
    // approach. Its upgrades are independent of the camp's two outer posts.
    if (
      site.name === 'outpost' &&
      !b.buildings.some((p) => p.site === i && ['bastion', 'fort', 'castle'].includes(p.kind))
    ) {
      this.add(s, i, 'bastion', { x: site.x + (site.x < MID.x ? 148 : -148), y: site.y - 12 }, true)
    }
    for (const post of b.buildings)
      if (post.site === i && post.owner !== s) {
        b.recovery.close(post)
        this.release(post)
        if (techLevel(post.kind)) {
          const displaced = post.owner
          const j = techLevel(post.kind) - 1
          post.site = -1
          let at = landmarkPoint(CAMPS[displaced], displaced, true, j)
          for (const k of [j, (j + 1) % 3, (j + 2) % 3]) {
            at = landmarkPoint(CAMPS[displaced], displaced, true, k)
            if (!b.buildings.some((v) => v !== post && dist2(v, at) < 62 ** 2)) break
          }
          Object.assign(post, at)
          if (post.progress >= 1) {
            post.hp = 0
            post.down = 6
            post.upgrade = null
            post.work = undefined
          } else post.down = 4
          b.say(displaced, 'relocated', post.kind)
        } else {
          post.owner = s
          if(post.vacant) continue
          // Repair restores only the defensive tier the new owner can maintain.
          if(post.kind==='castle' && t.era<2)post.kind='fort'
          if(post.kind==='fort' && !t.era)post.kind='bastion'
          if(post.kind==='fort'||post.kind==='bastion')post.max=structureHealth(post.kind)
          post.hp = 0
          post.down = 6
          post.upgrade = null
          post.work = undefined
        }
      }
    // Capture leaves repairable ruins up to the conqueror's era and capacity.
    // Clear the rest, including any attached wings, to avoid a hidden second plot.
    let open=plotLimit(i,t.era)
    for(const old of structuresAt(b,s,i)) {
      const locked=t.era===0 && old.kind!=='gate' && ECONOMY.slice(3).some(k=>old.kind===k)
      if(locked || !open) this.clearPlot(old)
      else open--
    }
    if (!town(site) && site.name !== 'ferry' && !site.spent) {
      site.spent = true
      if (site.name === 'mine') this.bonus[s] = 1
      if (site.name === 'ruins') this.drop('device', site,found('lostArts',1<<s,b.game.tick))
      if (site.name === 'den') this.drop('egg', site)
      if (site.name === 'shrine') {t.ward = 30; t.research.blood=t.research.until=0}
      if (site.name === 'wagon' || site.name === 'smithy') {
        const group = b
          .units(s)
          .filter((u) => this.available(u) && u.slot!==t.crew && generation(u.kind)===0 && !u.swing && u.kind!=='builder')
          .sort((a, c) => dist2(a, site) - dist2(c, site))
          .slice(0, Math.min(6, Math.ceil(b.game.size * 0.05)))
        for (const u of group) b.train(u, site.name === 'wagon' ? 'cavalry' : 'shield')
        if (site.name === 'wagon') t.rescues += group.length
      }
      b.earn(b.game.heroes[s], 3)
    }
    b.say(s, 'siteReward')
  }
  private flags() {
    const b = this.b,
      game = b.game
    const ground = SIDES.map((s) => (b.teams[s].ground = b.onGround(s)))
    for (const [id, v] of b.sites.entries()) {
      const n = [0, 0]
      // The edge of a capture circle can extend beyond the keep. A unit
      // outside a sealed wall cannot raise or dispute a flag through it.
      const reachesFlag=(p:Vec,s:Side)=>!b.navigation.cuts(p,v,s)
      game.army.nearby(v, SITE_RADIUS, (u) => {
        if (!TYPES[u.kind].air && reachesFlag(u,u.side)) n[u.side]++
      })
      const present = game.heroes.map((h) => !!(h.hp && h.slot < 0 && dist2(v, h) < SITE_RADIUS ** 2 && reachesFlag(h,h.side)))
      for (const s of SIDES) {
        const h = game.heroes[s]
        if (h.hp && h.slot >= 0 && dist2(v, h) < SITE_RADIUS ** 2 && reachesFlag(h,s)) n[s]++
      }
      v.inside = [n[0], n[1]]
      const threshold = SIDES.map((s) => captureNeeded(ground[s]))
      const press = SIDES.map((s) => n[s] >= threshold[s] || (!ground[s] && present[s]))
      const resist = SIDES.map((s) => present[s] || n[s] >= Math.ceil(threshold[s] * 0.65))
      const guard = b.wild.guarded(id)
      v.guarded = guard
      const taking: Owner = press[0] && !resist[1] ? 0 : press[1] && !resist[0] ? 1 : -1
      v.contested = guard || (v.owner === -1 ? resist[0] && resist[1] : resist[foe(v.owner)])
      if (v.owner !== -1 && press[foe(v.owner)]) this.disputed.add(id)
      if (!guard && taking !== -1 && taking !== v.owner) {
        if (v.raising !== taking) {
          v.raising = taking
          v.progress = 0
        }
        v.progress += 0.1 / 6
        if (v.progress >= 1 - 1e-6) {
          this.disputed.delete(id)
          this.occupy(id, taking)
        }
      } else {
        if (!v.contested && v.owner !== -1 && resist[v.owner] && this.disputed.delete(id))
          b.award(v.owner, 'defend', id)
        v.progress = Math.max(0, v.progress - 0.027)
        if (!v.progress) v.raising = -1
      }
    }
  }
  update() {
    const b = this.b
    if (b.game.tick % 6 === 0) this.flags()
    for (const s of SIDES) {
      if (b.game.tick % 6 === 0) this.landmark(s)
      updateCrossing(b,s)
    }
    for (const p of b.buildings) {
      if (p.down > 0) {
        p.down = Math.max(0, p.down - STEP)
        continue
      }
      if (!p.hp || (p.progress === 1 && !p.upgrade)) continue
      const effort = this.work(p, p.owner)
      p.stalled = !effort || undefined
      if (!effort) continue
      const bonus = this.bonus[p.owner] && p.progress < 1 ? 0.5 : 0
      this.bonus[p.owner] -= bonus ? 1 : 0
      const next = (STEP * effort) / buildTime(p.upgrade ?? p.kind) + bonus
      if (p.progress < 1) {
        p.progress = Math.min(1, p.progress + next)
        if (p.progress === 1) this.finish(p)
      } else {
        p.work = (p.work ?? 0) + next
        if (p.work >= 1) this.finish(p)
      }
    }
    for (const l of b.loot) {
      l.expires -= STEP
      if (l.expires <= 0) {
        this.release(l)
        continue
      }
      if (l.owner === -1) continue
      l.progress += (this.work(l, l.owner) * STEP) / RECOVERY_TIME
      if (l.progress >= 1) this.recover(l, l.owner)
    }
    b.loot = b.loot.filter((l) => l.expires > 0)
  }
}
