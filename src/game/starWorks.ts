import type { Basin } from './basin'
import { buildSeconds } from './buildCosts'
import { TYPES } from './content'
import { dist2, facing, type Vec } from './model'
import type { StarAge } from './starAge'
import { containStreet, fromStreet, toStreet, workSites } from './starStreet'
import { ramparts } from './starWalls'
import { incomeSeconds, maintainTown, note, operating, type DefenseEvent, type Front, type Site, type StarDefense } from './starDefense'
import { advanceGuard } from './starGuard'
import { townRaid } from './starRaids'
import { maintainForts, refreshForts, type FortMark } from './starFort'
import { bridge, plot } from './streetMap'
import { healHero, maxHealth } from './vitals'
import { stock, STORE_LIMIT } from './wealth'

export const workKinds = ['farm', 'tower', 'wall', 'academy', 'shrine', 'barracks'] as const
export type WorkKind = typeof workKinds[number]
export type WorkOrder = `${'build'|'first'|'cancel'}:${WorkKind}` | `move:${WorkKind}:${number}` |
  'works:auto' | 'works:manual' | 'works:read'
export const projects = {
  farm: { cost: 6, seconds: 14 },
  tower: { cost: 6, seconds: buildSeconds.tower },
  wall: { cost: 10, seconds: 28 },
  academy: { cost: 8, seconds: 16 },
  shrine: { cost: 7, seconds: 18 },
  barracks: { cost: 9, seconds: 24 },
} satisfies Record<WorkKind, { cost:number; seconds:number }>

type WorkEvent = 'built' | 'growth' | 'trained' | 'healed' | 'repelled' | 'raid' | 'lost' | 'saved'
  | 'siege' | 'strike' | 'breach' | 'restored'
export type WorkLog = { at:number; event:WorkEvent|DefenseEvent; amount:number; kind?:WorkKind; site?:Site; front?:Front; mark?:FortMark }
type ReportStats = {disabled:number;fixed:number;losses:number}
type Totals = { population:number; trained:number; healed:number; repelled:number; lost:number; materials:number; saved:number; breaches:number }
export type WorkRecap = Totals & ReportStats & { at:number; seconds:number; built:WorkKind[] }
export type StarWorks = Totals & {
  auto:boolean; kit:number; nextKit:number; queue:WorkKind[]; done:WorkKind[]
  current?:{kind:WorkKind; start:number; end:number}
  nextRaid:number; raiders:number[]; fleeing:boolean; wallAt?:number
  gateHp:number; sieger?:number; gateStrike?:number; gateHitAt?:number; repairAt?:number
  triage:boolean; nextGrowth?:number; nextTraining?:number; nextHealing?:number
  defense?:StarDefense
  rivets?:true
  log:WorkLog[]; away?:Totals & ReportStats & {at:number; count:number}; recap?:WorkRecap
}

const second = 60
const east = ramparts.find(w => w.name === 'east')!
const west = ramparts.find(w => w.name === 'west')!
export const gateSite = {x:east.line, y:(east.gap[0]+east.gap[1])/2}
export const gateMax = 100
export const gateBlow = 20
const eastComplete = (v:StarAge) => (v.wallProgress??0) >= (ramparts.indexOf(east)+1)/ramparts.length
export const stockpile = {x:plot.x-12, y:bridge.y-5}
const wardRadius = 260
const barracks = workSites.find(site => site.kind === 'barracks')!
const shrine = workSites.find(site => site.kind === 'shrine')!
export const materialSeconds = incomeSeconds

function inTown(v:StarAge, position:Vec) {
  const p = toStreet(v,position)
  return p.x >= west.line && p.x <= east.line && p.y >= east.start && p.y <= east.end
}

export function createWorks(tick:number): StarWorks {
  return {
    auto:false, kit:10, queue:[], done:[], log:[], nextKit:tick+8*second,
    population:0, trained:0, healed:0, repelled:0, lost:0, materials:0, saved:0, breaches:0, gateHp:gateMax,
    nextRaid:tick+42*second, raiders:[], fleeing:false, triage:false,
  }
}

const available = (w:StarWorks, k:WorkKind) => w.current?.kind !== k && !w.done.includes(k)

// Manual orders are binding even when the crown may choose subsequent work.
// A missing material delays the next job instead of silently reordering it.
export function nextWork(v:StarAge): WorkKind | undefined {
  const w = v.works
  if (!w) return
  if (w.queue.length) return w.queue[0]
  if (!w.auto) return
  if (w.triage && available(w,'shrine')) return 'shrine'
  if (available(w,'farm')) return 'farm'
  if (available(w,'tower')) return 'tower'
  if (w.raiders.length && available(w,'wall')) return 'wall'
  if (v.mentorBy && !v.tech.includes('seal') && available(w,'academy')) return 'academy'
  return (['wall','barracks','academy','shrine'] as const).find(k => available(w,k))
}

// The council can be open with simulation time paused. Only the next live
// tick commits materials, so even the first choice can still be rearranged.
export function worksOrder(b:Basin, v:StarAge, order:string) {
  const w = v.works
  if (!w || b.game.outcome !== null) return
  if (order === 'works:read') { delete w.recap; return }
  if (order === 'works:auto' || order === 'works:manual') {
    w.auto = order === 'works:auto'
    return
  }
  const [action,kind,position] = order.split(':')
  const k = workKinds.find(entry => entry === kind)
  if (!k || !available(w,k)) return
  const i = w.queue.indexOf(k)
  if (action === 'move') {
    const to = Number(position)
    if (i < 0 || i === to || !position || !Number.isInteger(to) || to < 0 || to >= w.queue.length) return
    w.queue.splice(i,1)
    w.queue.splice(to,0,k)
    return
  }
  if (action === 'build' && i === -1) w.queue.push(k)
  if (action === 'cancel' && i !== -1) w.queue.splice(i,1)
  if (action === 'first') {
    if (i !== -1) w.queue.splice(i,1)
    w.queue.unshift(k)
  }
}

function record(w:StarWorks, at:number, event:WorkEvent, amount:number, kind?:WorkKind) {
  note(w,{at,event,amount,kind})
}

function build(b:Basin, v:StarAge, w:StarWorks, now:number) {
  if (now >= w.nextKit) {
    w.kit++
    w.materials++
    w.nextKit = now + materialSeconds(w)*second
  }
  if (w.current) {
    if (now < w.current.end) return
    const {kind} = w.current
    w.done.push(kind)
    delete w.current
    record(w,now,'built',1,kind)
    if (kind === 'wall' && !w.defense && !w.raiders.length) w.nextRaid = Math.min(w.nextRaid,now+14*second)
    if (kind === 'farm') {
      // Preserve the fraction of the ongoing delivery already earned.
      w.nextKit = now + Math.ceil((w.nextKit-now)*incomeSeconds(w)/(incomeSeconds(w)+4))
      w.nextGrowth = now
    }
    if (kind === 'barracks') w.nextTraining = now
    if (kind === 'shrine') w.nextHealing = now
    if (kind !== 'tower') b.game.emit('return',0,v)
  }
  const kind = nextWork(v)
  if (!kind || w.kit < projects[kind].cost) return
  if (w.queue[0] === kind) w.queue.shift()
  w.kit -= projects[kind].cost
  w.current = {kind,start:now,end:now+projects[kind].seconds*second}
  // The existing tower renderer, workers and projectiles use this clock.
  if (kind === 'tower') v.towerAt = now
}

function services(b:Basin, v:StarAge, w:StarWorks, now:number) {
  const h = b.game.heroes[0], j = b.journey!
  if (w.nextGrowth !== undefined && now >= w.nextGrowth && operating(w,'farm')) {
    const town = b.frontier!.towns[j.seat], store = j.nations.view.stores[j.seat]
    const n = stock(store,'fruit')
    if (n < STORE_LIMIT) store.stock.fruit = n+1
    if (w.population < 12) {
      town.population += 2
      w.population += 2
      record(w,now,'growth',2,'farm')
    }
    w.nextGrowth = now + 30*second
  }
  if (w.nextTraining !== undefined && now >= w.nextTraining && operating(w,'barracks')) {
    if (j.join(fromStreet(v,{x:barracks.x,y:barracks.y+24}),'mage')) {
      w.trained++
      record(w,now,'trained',1,'barracks')
      w.nextTraining = w.trained < 6 ? now+45*second : undefined
    } else w.nextTraining = now+5*second
  }
  if (w.nextHealing !== undefined && now >= w.nextHealing && operating(w,'shrine')) {
    let amount = inTown(v,h) ? healHero(h,80) : 0
    for (const u of b.units(0)) {
      if (!u.hp || u.captive || u.away || u.recovering || !inTown(v,u)) continue
      const aid = Math.min(25, TYPES[u.kind].hp-u.hp)
      if (aid <= 0) continue
      u.hp += aid
      amount += aid
    }
    if (amount) {
      w.healed = Math.round((w.healed+amount)*10)/10
      record(w,now,'healed',Math.round(amount*10)/10,'shrine')
      const p = fromStreet(v,shrine)
      b.fight.warn('ward',0,p,p,64,1,0)
    }
    w.nextHealing = now + 5*second
  }
}

// The first real obstacle on the bridge is the east ward. Only its opening
// can be breached. The adjoining stone and the other gates stay solid.
function raid(b:Basin, v:StarAge, w:StarWorks, now:number) {
  if (w.repairAt !== undefined && now >= w.repairAt) {
    w.gateHp = gateMax
    delete w.repairAt
    record(w,now,'restored',gateMax,'wall')
  }
  if (now >= w.nextRaid) {
    w.nextRaid = now + 60*second
    w.fleeing = false
    const siege = eastComplete(v)
    for (const side of siege ? [0] : [-1,1]) {
      const p = fromStreet(v,{x:bridge.x+44+side*14,y:bridge.y+side*8})
      const m = b.journey!.unliving.spawn(siege?'giant':'revenant',p,b.journey!.seat)
      if (siege) w.sieger = m.id
      m.undead.pause = now + 30*second
      w.raiders.push(m.id)
    }
    record(w,now,siege?'siege':'raid',w.raiders.length)
    b.game.signal(fromStreet(v,gateSite),'raid')
  }
  if (!w.raiders.length) return
  for (let i=w.raiders.length-1; i>=0; i--) {
    const m = b.creatures.find(m => m.id === w.raiders[i])
    if (!m?.hp || !m.undead) { w.raiders.splice(i,1); continue }
    if (now - m.undead.born >= 30*second) {
      b.wild.retireRoamer(m)
      w.raiders.splice(i,1)
      continue
    }
    if (!b.wild.free(m)) continue
    if (m.id===w.sieger && !w.fleeing && w.gateHp>0) {
      const feet = toStreet(v,m)
      if (feet.x>=gateSite.x && feet.x<=gateSite.x+17 && Math.abs(feet.y-gateSite.y)<22) {
        m.dir = Math.PI
        m.undead.moving = false
        w.gateStrike ??= now+96
        if (now>=w.gateStrike) {
          delete m.undead.cast
          w.gateHp = Math.max(0,w.gateHp-gateBlow)
          w.gateHitAt = now
          if (w.gateHp) {
            record(w,now,'strike',w.gateHp,'wall')
            w.gateStrike = now+144
          } else {
            w.breaches++
            record(w,now,'breach',1,'wall')
            delete w.gateStrike
          }
        }
        if (w.gateStrike && now>=w.gateStrike-54) m.undead.cast = w.gateStrike
        continue
      }
      delete m.undead.cast
      delete w.gateStrike
    }
    const p = fromStreet(v,w.fleeing ? {x:bridge.x+72,y:bridge.y+(m.id%2 ? 8 : -8)} : stockpile)
    const d = Math.sqrt(dist2(m,p))
    if (d < 15) {
      if (w.fleeing) {
        b.wild.retireRoamer(m)
        w.raiders.splice(i,1)
      } else {
        w.fleeing = true
        const stolen = Math.min(2,w.kit)
        w.kit -= stolen
        w.lost += stolen
        if (stolen) record(w,now,'lost',stolen)
      }
      continue
    }
    m.dir = facing(m,p)
    m.undead.moving = true
    const pace = (w.fleeing ? 105 : w.sieger===m.id ? 56 : 70) / second / d
    m.x += (p.x-m.x)*pace
    m.y += (p.y-m.y)*pace
    containStreet(v,m,true)
  }
  if (!w.raiders.length) {
    delete w.sieger
    delete w.gateStrike
    if (w.gateHp<gateMax) w.repairAt = now+8*second
    if (!w.fleeing) {
      w.saved++
      record(w,now,'saved',1)
    }
    w.fleeing = false
  }
}

function defend(b:Basin, v:StarAge, w:StarWorks, now:number) {
  if (now%10 || !w.done.includes('wall') || w.wallAt !== undefined && now-w.wallAt < 3*second) return
  if (!(v.forts?v.forts.towns[0].parts.find(p=>p.gate&&p.side==='east')?.hp:w.gateHp))return
  const gate = fromStreet(v,gateSite)
  let hits = 0
  for (const m of b.creatures) {
    if (!m.hp || m.undead?.ally || m.militia?.friendly || dist2(m,gate) > wardRadius**2) continue
    if (m.id!==w.sieger && m.undead?.role !== 'revenant' && m.kind !== 'wolf' && m.kind !== 'invader' && m.kind !== 'raider') continue
    const before = m.hp
    b.wild.damage(m,85,0,m.id!==w.sieger,true)
    if (m.hp < before) hits++
  }
  if (!hits) return
  w.wallAt = now
  w.repelled += hits
  record(w,now,'repelled',hits,'wall')
  b.fight.warn('ward',0,gate,gate,wardRadius,1,0)
}

function travel(b:Basin, v:StarAge, w:StarWorks, now:number) {
  const h = b.game.heroes[0]
  if (!h.hp || h.back) return
  const d = dist2(h,v)
  const losses=()=>v.forts?.towns.reduce((n,t)=>n+t.guard.losses,0)??w.defense?.guard.losses??0
  if (!w.away && d > 450**2 && !inTown(v,h)) {
    const {population,trained,healed,repelled,lost,materials,saved,breaches} = w
    w.away = {at:now,count:w.done.length,population,trained,healed,repelled,lost,materials,saved,breaches,
      disabled:w.defense?.disabled??0,fixed:w.defense?.fixed??0,losses:losses()}
  }
  if (w.away && (d < 330**2 || inTown(v,h))) {
    const start = w.away
    delete w.away
    const built = w.done.slice(start.count)
    const seconds = Math.floor((now-start.at)/second)
    if (!built.length && seconds < 4) return
    w.recap = {
      at:now, seconds, built,
      population:w.population-start.population, trained:w.trained-start.trained,
      healed:Math.round((w.healed-start.healed)*10)/10, repelled:w.repelled-start.repelled, saved:w.saved-start.saved,
      lost:w.lost-start.lost, materials:w.materials-start.materials, breaches:w.breaches-start.breaches,
      disabled:(w.defense?.disabled??0)-start.disabled,fixed:(w.defense?.fixed??0)-start.fixed,
      losses:losses()-start.losses,
    }
  }
}

export function advanceWorks(b:Basin, v:StarAge) {
  const w = v.works
  if (!w || b.game.outcome !== null) return
  const now = b.game.tick, h = b.game.heroes[0]
  w.triage = !!h.hp && h.hp < maxHealth(h)*.55
  if(v.forts)maintainForts(b,v)
  if(w.defense)maintainTown(b,v)
  build(b,v,w,now)
  // A raid arriving on the tick the east gate closes sees the finished ward.
  const p = w.current
  v.wallProgress = w.done.includes('wall') ? 1 :
    p?.kind === 'wall' ? Math.min(1,(now-p.start)/(p.end-p.start)) : 0
  if(v.forts)refreshForts(b,v)
  services(b,v,w,now)
  if(w.defense){
    advanceGuard(b,v)
    townRaid(b,v,w,now)
  }
  else raid(b,v,w,now)
  defend(b,v,w,now)
  travel(b,v,w,now)
}
