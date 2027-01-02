import { advanceQueue, type BuildQueue } from './buildQueue'
import { advanceFarms } from './estates'
import type { Estate } from './estateRules'
import type { Basin } from './basin'
import type { Kind } from './content'
import type { HordeView } from './horde'
import { dist2 } from './model'
import { nearestRefuge } from './roadCombat'
import type { RoadEvent } from './roadRecord'
import { TownWorks, type Project, type ProjectKind, type TownOffer } from './townWorks'
export type { Project, ProjectKind, TownOffer } from './townWorks'
type Raid = HordeView['packs'][number] & { at: number }
type Outcome = Extract<RoadEvent, {kind:'defense'}>['result']
export type OpeningView = {
  queue?: BuildQueue
  estate?: Estate
  trialLead?: 'walking'|'gods'|'blades'
  town: number
  rest?: number
  ready: boolean
  project?: Project
  works: Project[]
  offers: TownOffer[]
  raid?: Raid
  result?: 'saved' | 'lost'
  outcome?: Outcome
  ended?: number
  reward?: Kind
}

export const volunteers = { tower: 'archer', barracks: 'shield', infirmary: 'healer' } as const

export class Opening implements OpeningView {
  declare queue?: BuildQueue
  trialLead?: OpeningView['trialLead']
  estate?: Estate
  town = -1
  readonly construction: TownWorks
  get project(): Project | undefined { return this.works[0] }
  get works() { return this.construction.projects }
  get offers() { return this.construction.offers }
  raid?: Raid
  result?: OpeningView['result']
  outcome?: Outcome
  ended?: number
  reward?: Kind
  private spottedRaid = false
  private reachedTown = false
  // Count shots launched, wardens posted or actual HP restored up to the outcome.
  private contribution = 0
  readonly pledgedVolunteers = new Set<number>()
  constructor(private b: Basin) { this.construction = new TownWorks(b) }

  private get seat() { return this.b.frontier!.towns[this.town] }
  private get now() { return this.b.game.tick }
  get ready() {
    const t = this.seat, h = this.b.game.heroes[0]
    const j=this.b.journey!
    return !this.project && t?.owner === 0 && (!this.b.realms||this.b.realms.held(t)) && !t.danger && h.hp > 0 && !h.back &&
      !j.dragon.mounted && !j.walking.aboard && j.harvest.flight===undefined &&
      h.slot === -1 && dist2(t, h) < 215 ** 2
  }
  get view(): OpeningView {
    const { town, ready, project, raid, result, outcome, ended, reward } = this
    const rest = nearestRefuge(this.b, this.b.game.heroes[0])?.id
    return { queue:this.queue, estate:this.estate, town, rest, ready, project, works:this.works, offers:this.offers, raid, result, outcome, ended, reward, trialLead:this.trialLead }
  }
  build(kind: ProjectKind, town?: number) {
    // The field shortcut requires proximity. Town orders target a specific
    // owned square and remain available when the party is away.
    if (town === undefined && !this.ready) return false
    return this.construction.start(kind, town ?? this.town)
  }

  private secured(p: Project, outcome: Exclude<Outcome, 'lost'>) {
    this.result = 'saved'
    this.outcome = outcome
    this.ended = this.now
    delete this.raid
    const j = this.b.journey!, role = volunteers[p.kind]
    if (j.join(p, role)) this.reward = role
    const credit=outcome!=='safe' ? this.b.deeds?.defend(this.town,this.seat) : undefined
    j.report({ kind:'defense', town:this.town, result:outcome, reward:this.reward,
      project:p.kind, contribution:Math.round(this.contribution) },credit)
    j.stand.emit('pledge', p, p, this.seat, 0, 82, 32, 142, 0)
    if (outcome !== 'safe') {
      this.b.game.signal(this.seat, 'defended')
      if(outcome!=='reclaimed')this.b.frontier!.settlements[this.town]?.defended(!!credit)
    }
  }

  advance() {
    if(this.estate)advanceFarms(this.b,this.estate)
    const p = this.project
    if (!p) {
      this.town = this.b.journey!.seat
      return
    }
    const t = this.seat
    this.contribution += this.construction.advance()
    if(this.queue)advanceQueue(this.b,this.queue)
    if (p.paused !== undefined) {
      if (!this.result) {
        this.result = 'lost'
        this.outcome = 'lost'
        this.ended = this.now
        delete this.raid
        this.b.journey!.report({ kind:'defense', town:this.town, result:'lost',
          project:p.kind, contribution:Math.round(this.contribution) })
        this.contribution = 0
      }
      return
    }
    if (this.result === 'saved') return
    if (this.result === 'lost') {
      if (this.now >= p.done && !t.danger) this.secured(p, 'reclaimed')
      return
    }
    const horde = this.b.frontier!.horde!
    // An expedition already on the road counts even when intercepted
    // during construction. Don't replace it with a second attack.
    if (!this.spottedRaid && this.now >= p.done) horde.retaliate(this.b, t)
    const columns=horde.packs.filter(a=>a.to===t.id)
    const band=columns.sort((a,c)=>dist2(a,t)-dist2(c,t))[0]
    if (!band) {
      delete this.raid
      if (this.now < p.done) return
      this.secured(p, !this.spottedRaid ? 'safe' : this.reachedTown ? 'saved' : 'intercepted')
      return
    }
    if (!this.raid) {
      this.spottedRaid = true
      this.b.game.signal(p, 'raid')
      this.b.journey!.stand.emit('pledge', p, p, p, 0, 74, 30, 110, 0)
    }
    const close = dist2(band,t) < 365**2
    if (close || band.progress > 0) this.reachedTown = true
    // A broken bridge or a drawn-out fight elsewhere mustn't prevent
    // a peaceful town from sending its envoy indefinitely.
    const at = this.raid?.at ?? this.now
    if (this.now - at >= 100 * 60 && !t.danger && dist2(band,t)>600**2) this.secured(p, 'safe')
    else this.raid = { ...band, at, count:columns.reduce((n,p)=>n+p.count,0), fighting: band.fighting && close }
  }
}
