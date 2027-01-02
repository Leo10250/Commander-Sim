import { BEASTS, KINDS, WARNINGS, WEAPONS, type Zone } from '../game/content'
import { ORDERS, type Frame } from '../game/model'
import type { RoadRecord } from '../game/roadRecord'
import { affected, flight } from '../game/skirmish'
import { allowed, journalEntry, magic, number } from '../game/journalFacts'
import { familiars } from '../game/treasures'
import { JournalHistory, readFact, type JournalDiagnostics, type Minute } from '../game/journalHistory'
import { visibility } from '../game/vision'
import { maxHealth, maxStamina } from '../game/vitals'
import { alliedZone, localSeat, partnerSeat } from './playerColors'
import { gameRelease } from './release'

const actions = ['light','heavy','bash','rush','idle','dash','block','stagger','windup','dead']
const rites = ['curse','crush','shock','grasp','volley','bite','beam','sweep']

function zoneSource(f: Frame, z: Zone) {
  const j = f.basin!.journey!
  const creature = z.source <= -2 ? f.basin!.creatures.find(m=>m.id===-z.source-2) : undefined
  const caster = allowed(BEASTS,creature?.kind) ?? allowed(KINDS,z.trail) ??
    (z.owner !== -1 && z.source >= 0 ? allowed(KINDS,f.armies[z.owner][z.source]?.kind) : undefined)
  // Both humans belong to army zero, even at war. Prefer the original
  // caster's seat over a slot that might have changed hands mid-flight.
  let seat = z.owner===0 ? z.captain : undefined
  if (z.owner===0 && seat===undefined) {
    if (!f.partner || j.company?.includes(z.source)) seat=localSeat(f)
    else if (j.partnerCompany?.includes(z.source)) seat=partnerSeat(f)
  }
  const faction = z.owner === -1 ? (z.source <= -2 ? 'creature' : 'world') : z.owner === 1 ? 'ai' :
    !alliedZone(f,0,z) ? 'rival' : seat === localSeat(f) ? 'local' : 'allied'
  return { faction, caster, seat: seat === 0 || seat === 1 ? seat+1 : undefined }
}

type Signal = {
  tick:number; impactTick:number; source:'zone'|'undead'|'gear'; kind:string; faction:string
  x:number; y:number; radius:number; heroInRange:boolean; seat?:number; caster?:string
}
type PlaySample = { fps:number; updates:number }

// One entry per cast even across many worker snapshots. A guest can only
// summarize frames they received during this session.
export class JournalExport {
  private recent: Signal[] = []
  private last = -Infinity
  private view?:JournalHistory
  private seen=0
  private live=false
  private panel?:{startTick:number;openings:number;firstTick?:number;lastTick?:number;field?:import('./fieldReports').FieldReports['changes']}

  private sample(f:Frame):Minute {
    const j=f.basin!.journey!,h=f.heroes[0],m=j.banners,tick=f.tick
    const player=readFact({kind:'player',tick,seat:localSeat(f)+1,rank:h.growth,hp:h.hp,
      kills:h.kills,downs:h.downs,order:h.order,weapon:h.weapon,gear:j.hoard.worn.weapon,
      troops:j.company?.length??f.count[0],available:m?.available,marching:m?.marching,
      assigned:m?.assigned,joined:m?.joined,party:m?.party,towns:j.pledged.length,
      region:j.pass?.depth?.away?'mine':j.pass?.expedition?'pass':'world'},tick)
    return {tick,players:player?[player]:[]}
  }

  observe(f: Frame,viewOnly=true,live=false,changes?:import('./fieldReports').FieldReports['changes']) {
    const v = f.basin, j = v?.journey, h = f.heroes[0], tick = f.tick
    if(tick<this.last){
      this.view=undefined
      this.panel=undefined
      this.live=false
      this.recent=[]
      this.seen=0
      this.last=-Infinity
    }
    if(!v||!j)return
    this.panel??={startTick:tick,openings:0}
    if(changes?.length)this.panel.field=[...this.panel.field??[],...changes].slice(-96)
    if(live&&!this.live){
      this.panel.openings++
      this.panel.firstTick??=tick
      this.panel.lastTick=tick
    }
    this.live=live
    if(tick-this.last<4)return
    this.last = tick
    if(viewOnly){
      const log=this.view??=new JournalHistory(tick)
      for(const e of j.reports??[])if(e.id>this.seen){
        if(e.at>=log.log.startTick&&e.at<=tick)log.report(e,localSeat(f)+1)
        this.seen=e.id
      }
      if(log.due(tick))log.sample(this.sample(f))
    }
    for (const z of v.zones) {
      if (flight(z.kind) || z.kind === 'ward' || !WARNINGS.includes(z.kind) || !affected(z,h,300)) continue
      this.record({tick, impactTick:tick+Math.round(60*z.left), source:'zone', kind:z.kind, ...zoneSource(f,z),
        x:z.tx, y:z.ty, radius:z.radius, heroInRange:affected(z,h)})
    }
    for (const q of j.afterlife?.cues ?? []) {
      if (!q.wind || !rites.includes(q.kind)) continue
      const d = (h.x-q.tx)**2 + (h.y-q.ty)**2
      if (d <= (q.radius+300)**2 && (visibility(f,0,q)===2 || visibility(f,0,{x:q.tx,y:q.ty})===2))
        this.record({tick, impactTick:q.at+q.wind, source:'undead', kind:q.kind, faction:q.ally?'allied':'hostile',
          x:q.tx, y:q.ty, radius:q.radius, heroInRange:d<=q.radius**2})
    }
    for (const c of j.hoard.casts) {
      if (!c.radius || !magic.includes(c.id)) continue
      const d = (h.x-c.from.x)**2 + (h.y-c.from.y)**2
      if (d <= (c.radius+300)**2 && visibility(f,0,c.from)===2)
        this.record({tick, impactTick:c.at, source:'gear', kind:c.id, faction:c.enemy?'hostile':'local',
          x:c.from.x, y:c.from.y, radius:c.radius, heroInRange:d<=c.radius**2})
    }
  }

  private record(s:Signal) {
    if (![s.tick,s.impactTick,s.x,s.y,s.radius].every(Number.isFinite)) return
    s.x=Math.round(s.x)
    s.y=Math.round(s.y)
    s.radius=Math.round(s.radius)
    // Zone countdowns advance every other tick. The same landing can be
    // reported a tick apart on consecutive snapshots.
    const previous=this.recent.findLast(e=>e.source===s.source && e.kind===s.kind && e.faction===s.faction &&
      e.caster===s.caster && e.seat===s.seat && e.x===s.x && e.y===s.y && Math.abs(e.impactTick-s.impactTick)<=2)
    if (previous) {
      previous.heroInRange ||= s.heroInRange
      return
    }
    if (this.recent.length >= 48) this.recent.shift()
    this.recent.push(s)
  }

  report(f: Frame, entries:readonly RoadRecord[], ping?:number, play?:PlaySample, history?:JournalDiagnostics) {
    const j=f.basin!.journey!, h=f.heroes[0], worn=j.hoard.worn
    return {
      format:'commander-sim-journal-v1', ...gameRelease,
      mode: !f.partner ? 'solo' : j.realms?.mode==='war' ? 'rival' : j.realms?.mode==='peace' ? 'allied' : 'shared',
      seat: localSeat(f)===1 ? 2 : 1, worldSeed:number(f.basin!.worldSeed), tick:number(f.tick),
      hero: {
        x:number(h.x), y:number(h.y), hp:number(h.hp), maxHp:number(maxHealth(h)), stamina:number(h.stamina),
        maxStamina:number(maxStamina(h)), action:allowed(actions,h.act), rank:number(h.growth),
        weapon:allowed(WEAPONS,h.weapon), gear:allowed(magic,worn.weapon), armor:allowed(magic,worn.armor),
        familiar:allowed(familiars,worn.familiar), kills:number(h.kills), downs:number(h.downs),
      },
      company: { troops:number(j.company?.length ?? f.count[0]), order:allowed(ORDERS,h.order),
        founded:j.founded===true, towns:number(j.pledged.length), town:number(j.town), peaceAt:number(j.peaceAt) },
      multiplayer: f.partner ? { pingMs:number(ping), fps:number(play?.fps), updatesPerSecond:number(play?.updates) } : undefined,
      journal: entries.slice(-100).map(journalEntry),
      liveReports:this.panel&&{...this.panel},
      diagnostics:history??(this.view&&{...this.view.log,scope:localSeat(f)===1?'guest':'view',current:this.sample(f)}),
      nearby: this.recent.filter(e=>f.tick-e.tick<=60*90),
    }
  }

  download(f: Frame, entries:readonly RoadRecord[], ping?:number, play?:PlaySample, history?:JournalDiagnostics) {
    const report=this.report(f,entries,ping,play,history)
    const link=document.createElement('a')
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
    try {
      link.href=url
      link.download='commander-sim-journal-'+report.tick+'.json'
      document.body.append(link)
      link.click()
    } finally {
      link.remove()
      window.setTimeout(()=>URL.revokeObjectURL(url),1000)
    }
  }
}
