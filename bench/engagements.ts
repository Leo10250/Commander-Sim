import {formations} from '../src/game/doctrine'
import type { Battle } from '../src/game/battle'
import { TYPES, type Kind, type Owner, type Path, type Structure } from '../src/game/content'
import { CAMPS,CAMP_HP, SIDES, type Side, type Vec } from '../src/game/model'

// A scripted opportunity, never a claim about a human's participation.
// Split on ten quiet seconds. Count distinct active seconds, not the span
// between two isolated hits. Require counterfire in the same area.
export type Contact = Vec & {
  tick: number
  attacker: Side
  damage: number
  killed: boolean
  late: string[]
  camp?: boolean
  current?: string
}

export function windows(hits: Contact[]) {
  // Filter locally *before* splitting by time. Fighting at the far bridge
  // cannot keep a quiet front alive. Nearby simultaneous fights count once.
  // Camp damage needs an answering attack within three seconds.
  const cell=(h:Contact)=>Math.floor(h.x/180)*50 + Math.floor(h.y/180)
  function proximity(check:(h:Contact)=>boolean, margin:number) {
    const cells=new Map<number,number[]>()
    for(const h of hits) if(check(h)) {
      const key=cell(h)
      const times=cells.get(key)??[]
      times.push(h.tick)
      cells.set(key,times)
    }
    const pos=new Map<number,number>()
    return (h:Contact)=>{
      const key=cell(h)
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        const k=key+dx*50+dy, a=cells.get(k)
        if(!a) continue
        let i=pos.get(k)??0
        while(i<a.length && a[i]<h.tick-margin)i++
        pos.set(k,i)
        if (i<a.length && a[i]<=h.tick+margin)return true
      }
      return false
    }
  }
  const answer=SIDES.map(s=>proximity(h=>!h.camp && h.attacker!==s,180))
  const contested=hits.filter(h=>!h.camp || answer[h.attacker](h))
  hits=contested
  const local=proximity(h=>!!h.late.length,599)
  const groups:Contact[][]=[]
  for(const h of contested) {
    if(!local(h)) continue
    const group=groups.at(-1)
    if(!group || h.tick-group.at(-1)!.tick>=600) groups.push([h])
    else group.push(h)
  }
  return groups.flatMap((nearby) => {
    const special=nearby.filter(h=>h.late.length)
    if(!special.length) return []
    const active = new Set(nearby.map((h) => Math.floor(h.tick / 60))).size
    const actions = SIDES.map((s) => nearby.filter((h) => h.attacker === s).length)
    const first = nearby[0], last = nearby.at(-1)!
    return [{
      start: sec(first.tick), end: sec(last.tick), active,
      substantial: active >= 5 && last.tick - first.tick >= 300 && actions.every((n) => n > 0),
      participants: [...new Set(special.flatMap((h) => h.late))],
      actions, damage: Math.round(nearby.reduce((sum,h) => sum + h.damage,0)),
      kills: nearby.filter((h) => h.killed).length,
      location: [Math.round(special[0].x), Math.round(special[0].y)],
    }]
  })
}

const sec = (tick: number) => Math.round(tick / 6) / 10
const capstones: Record<Path, Kind> = {
  modern:'artillery', alien:'interceptor', magic:'mage', mythic:'scout', horde:'swarm', monster:'giant',
}
type Participant = Vec & { side?: Side; owner?: Owner; kind?: string; slot?: number }
type Deployment = { slot: number; kind: Kind; source: string; at: number; contact?: number; combat?:number; death?: number; attacks:number; damage:number; lastStrike?:number; healedFor:number }

// Only the benchmark installs observers. No counters or callbacks on the
// shipped combat hot path. These work with the archived baseline as well.
export function observe(g: Battle) {
  const b = g.basin!
  const metrics = SIDES.map((s) => ({
    recoveredFor:0,startPool:g.army.reserves[s],deaths:0,firstEmpty:0,emptySeconds:0,firstCounter:0,refilled:0,
    byMinute:[] as {second:number; produced:number; deaths:number; field:number; reserves:number}[],
    hits: [] as Contact[], deployments: [] as Deployment[],
    eras: [] as { at: number; live: number; reserves: number; eligible: number }[],
    projects: [] as { at: number; kind: string; site: number }[],
    waves: [] as { at: number; count: number }[],
    pending: new Set<Structure>(), stopped: 0, waiting: 0, preIV: 0, behind: 0,
    uncrewed: 0, blocked: 0, firstReady: 0, lostCampAt: 0, legacyFirst:0, crewReady:0, offline:0,
  }))
  function late(s: Side, participant: Participant) {
    const kind = participant.kind as Kind
    if (!kind || participant.slot == null || participant.slot < 0 || !Object.hasOwn(TYPES,kind)) return ''
    const t = b.teams[s]
    let stolen = participant.slot === t.assetSlot
    if (TYPES[kind].major) {
      const deployment = metrics[s].deployments.at(-1)
      if (deployment && deployment.slot===participant.slot && deployment.kind===kind) {
        stolen=deployment.source==='captured'
        if(deployment.contact==null) deployment.contact=sec(g.tick)
      }
    } else if (t.phase < 2 || !t.path || capstones[t.path] !== kind) return ''
    return (stolen ? 'captured-' : 'native-') + kind
  }
  function impact(from: Participant, to: Participant, damage: number, killed: boolean, camp=false) {
    const attacker = from.side ?? from.owner, defender = to.side ?? to.owner
    if (damage <= 0 || attacker == null || attacker === -1 || defender == null || defender === -1 || attacker === defender) return
    for (const s of SIDES) {
      const actor=s===attacker?from:to
      const label=late(s,actor)
      const t=b.teams[s]
      // The old one-kind proxy remains available for matched comparisons.
      // v1 counts all live final-branch graduates, ignoring family-only mages.
      const k=actor.kind as Kind
      const body=k && actor.slot!=null && actor.slot>=0 && Object.hasOwn(TYPES,k)
      const current=body&&TYPES[k].major ? label :
        body&&t.phase>=2&&t.path&&formations[t.path].some(([role])=>role===k)?
        (actor.slot===t.assetSlot?'captured-':'native-')+k:''
      const asset=metrics[s].deployments.at(-1)
      if(!camp&&asset&&body&&asset.slot===actor.slot&&asset.kind===k&&asset.combat==null)
        asset.combat=sec(g.tick)
      if(s===attacker && label){
        const major=metrics[s].deployments.at(-1)
        if(major && from.kind===major.kind && from.slot===major.slot){
          if(major.lastStrike!==sec(g.tick))major.attacks++
          major.lastStrike=sec(g.tick)
          major.damage+=damage
        }
      }
      if (b.teams[s].era < 3) {
        if (label.startsWith('captured-')) metrics[s].preIV++
        continue
      }
      metrics[s].hits.push({ tick:g.tick, attacker, damage, killed, x:to.x, y:to.y, camp, current, late: label ? [label] : [] })
    }
  }
  const hurt = b.fight.hurt.bind(b.fight)
  b.fight.hurt = (victim, power, from, player) => {
    const hp = victim.hp
    const killed = hurt(victim, power, from, player)
    impact(from, victim, hp - victim.hp, killed)
    return killed
  }
  const hero = g.hitHero.bind(g)
  g.hitHero = (victim,from,...args) => {
    const hp = victim.hp
    const result=hero(victim, from, ...args)
    impact(from, victim, hp - victim.hp, !victim.hp)
    return result
  }
  const siege = b.land.hit.bind(b.land)
  b.land.hit = (p, power, attacker, from) => {
    const hp = p.hp
    siege(p,power,attacker,from)
    impact(from??{owner: attacker, x:p.x, y:p.y}, p, hp - p.hp, false)
  }
  const campHit=g.campHit.bind(g)
  g.campHit=(s,power,from)=>{
    const before=g.camps[s]
    campHit(s,power,from)
    impact(from,{...CAMPS[s],owner:s},before-g.camps[s],false,true)
  }
  const arrive = b.arrive.bind(b)
  b.arrive = (u,i,...args) => {
    const m = metrics[u.side]
    if (i === 0) m.waves.push({at: sec(g.tick), count:0})
    m.waves.at(-1)!.count++
    arrive(u,i,...args)
  }
  const train = b.train.bind(b)
  b.train = (u,k) => {
    const before = u.kind
    train(u,k)
    if (before !== k && u.kind === k && TYPES[k].major) {
      const t = b.teams[u.side]
      const stolen = t.assetSlot === u.slot || b.loot.some((p) => p.owner === u.side && (p.kind === 'egg' || p.kind === 'salvage'))
      metrics[u.side].deployments.push({at:sec(g.tick),slot:u.slot,kind:k,attacks:0,damage:0,healedFor:0,source:stolen?'captured':'native'})
    }
  }
  const loss = b.lost.bind(b)
  b.lost = (u) => {
    metrics[u.side].deaths++
    const d = metrics[u.side].deployments.at(-1)
    if (d && d.slot === u.slot && d.death == null) d.death = sec(g.tick)
    loss(u)
  }
  function economy(s:Side) {
    const m=metrics[s], t=b.teams[s], waves=m.waves.reduce((sum,w)=>sum+w.count,0)
    const grant='bonusUsed' in t && t.bonusUsed?Math.floor(g.size/5):0
    const produced=g.army.reserves[s]+waves-m.startPool-grant
    return {produced,wavesSent:waves,grant}
  }
  return {
    sample() {
      for (const s of SIDES) {
        const m = metrics[s], t = b.teams[s], h = g.heroes[s]
        m.recoveredFor=Math.round(t.aid?.restored??0)
        const major=m.deployments.at(-1)
        if(major && t.aid && t.aid.post>=0 && major.slot===t.major)major.healedFor+=.5
        if (!g.army.reserves[s]) {
          if(!m.firstEmpty)m.firstEmpty=sec(g.tick)
          m.emptySeconds+=.5
        } else if(m.firstEmpty&&!m.refilled) m.refilled=sec(g.tick)
        if(m.behind && g.camps[s]>g.camps[1-s]&&!m.firstCounter)m.firstCounter=sec(g.tick)
        if(g.tick%3600===0||g.outcome!==null) m.byMinute.push({
          second:sec(g.tick),produced:economy(s).produced,deaths:m.deaths,
          field:g.army.count(h),reserves:g.army.reserves[s]
        })
        if (m.eras.length < t.era) m.eras.push({
          at: sec(g.tick), live:g.army.count(h), reserves:g.army.reserves[s],
          eligible:b.units(s).filter(u => !u.hp && u.slot !== h.slot && u.slot < t.cap && u.rest <= 0).length,
        })
        if (h.hp <= 0) m.waiting += 0.5
        if (t.major>=0 && !m.legacyFirst)m.legacyFirst=sec(g.tick)
        if (t.crew>=0 && !m.crewReady)m.crewReady=sec(g.tick)
        if (t.phase >= 2 && b.tech[s]<2) m.offline+=.5
        if (g.camps[s] < g.camps[1-s]) m.behind += 0.5
        if (t.phase > b.tech[s]) m.stopped += 0.5
        if (b.tech[s] >= 2 && !m.firstReady) m.firstReady = sec(g.tick)
        if (t.era === 3 && !m.deployments.length && b.tech[s] >= 2) {
          if (b.loot.some((l) => l.owner === s && (l.kind === 'egg' || l.kind === 'salvage'))) m.blocked += 0.5
          else m.uncrewed += 0.5
        }
        if (g.camps[s] < CAMP_HP && !m.lostCampAt) m.lostCampAt = sec(g.tick)
        for (const p of b.buildings) if (p.owner === s && !m.pending.has(p)) {
          m.pending.add(p)
          m.projects.push({at:sec(g.tick),kind:p.kind,site:p.site})
        }
      }
    },
    result(s: Side) {
      const {hits, pending, ...report} = metrics[s]
      const reference=windows(hits).filter(w=>w.substantial)
      const legacy={fights:reference.length,active:reference.reduce((n,w)=>n+w.active,0),engagements:reference}
      const engagements = windows(hits.map(h=>({...h,late:h.current?[h.current]:[]})))
      const substantial = engagements.filter((w) => w.substantial)
      const d = report.deployments[0]
      const reason = substantial.length >= 2 ? 'repeat' : !report.eras[2] ? 'early end'
        : !report.eras[2].live && !report.eras[2].reserves ? 'empty at IV'
        : !d ? (report.blocked ? 'slot' : report.uncrewed ? 'crew' : report.stopped ? 'offline' : 'no finished branch')
        : !d.combat ? 'no contact' : d.death ? 'major lost' : 'single or short fight'
      return { ...report,...economy(s), legacy, branch:b.teams[s].phase >= 2 ? b.teams[s].path : null,
        downs:g.heroes[s].downs, firstBow:sec(b.teams[s].firstBow), left:d ? +(sec(g.tick)-d.at).toFixed(1) : null,
        fights:substantial.length, active:substantial.reduce((sum,f) => sum+f.active,0), reason, engagements }
    },
  }
}
