import type { Basin } from './basin'
import type { Kind } from './content'
import type { Culture, FrontierTown } from './frontier'
import { specialty, volunteer } from './frontierRule'
import { rosterLimit } from './muster'

// Each settlement fields a recognizable mix, with places for the schools
// the player established. Exceptionally powerful units still need a teacher.
const ranks: Record<Culture, Kind[]> = {
  orchard: ['healer', 'archer', 'pike', 'archer', 'shield', 'archer'],
  forge: ['knight', 'shield', 'pike', 'armored', 'knight', 'catapult'],
  raider: ['outrider', 'cavalry', 'horseBow', 'outrider', 'hunter', 'cavalry'],
  orc: ['giant', 'orc', 'thrower', 'shield', 'orc', 'pike'],
}
const civilians = 6
type School = { progress: number; trained: number; retry: number }

export class TownDrill {
  private schools = new Map<number, School>()
  constructor(private b: Basin) {}
  private get j() { return this.b.journey! }
  private get now() { return this.b.game.tick }

  role(t: FrontierTown): Kind { return specialty[t.culture] }
  progress(t: FrontierTown) { return this.schools.get(t.id)?.progress ?? 0 }
  private barracks(t: FrontierTown) {
    return this.j.opening!.works.some(p => p.town === t.id && p.kind === 'barracks' &&
      p.done <= this.now && p.paused === undefined)
  }
  private period(t: FrontierTown) {
    const activeRoad = t.arrived > 0 && this.now - t.arrived < 20 * 60
    if(this.j.memory){
      // Let players meet the first watch, then give the households time
      // to recover. A bigger settlement can train a larger class.
      if(!this.j.founded && !this.schools.get(t.id)?.trained)return 18
      return 46 - t.rank*2 - (activeRoad ? 4 : 0) - (this.barracks(t) ? 5 : 0)
    }
    return (this.j.founded ? 31 - t.rank : 14) - (activeRoad ? 3 : 0) - (this.barracks(t) ? 2 : 0)
  }
  seconds(t: FrontierTown) { return Math.ceil((1 - this.progress(t)) * this.period(t) - 1e-9) }
  private get households(){return this.j.memory ? 8 : civilians}

  batch(t: FrontierTown) {
    const team = this.b.teams[0], m = team.muster!, bar = this.barracks(t)
    const realms = this.b.realms
    const free = realms ? realms.limit - realms.population() : rosterLimit(team.era,m) - m.entered
    // Leave room for the early party, a personal hire and the coronation.
    // Liberating the same town twice never restarts its first class.
    const places = this.j.founded ? free + Math.min(m.eligible, this.b.game.army.reserves[0]) :
      Math.min(free - 8, (bar ? 6 : 4) - (this.schools.get(t.id)?.trained ?? 0))
    const size = this.j.memory ? this.j.founded ? 1 + Math.floor(t.rank / 2) : 1 :
      this.j.founded ? 2 + Math.floor(t.rank / 2) + Number(bar) : 2
    return Math.max(0, Math.min(places, size, t.population - this.households, this.j.unliving.vacancies()))
  }
  paused(t: FrontierTown): 'danger'|'full'|'population'|'defense'|undefined {
    const o = this.j.opening!
    if (!o.construction.held(t) || t.danger) return 'danger'
    if (!this.b.realms && !this.j.founded && (o.result !== 'saved' || !o.pledgedVolunteers.has(t.id))) return 'defense'
    if (t.population <= this.households) return 'population'
    if (!this.batch(t)) return 'full'
  }

  private train(t: FrontierTown, school: School) {
    const b = this.b, j = this.j, count = this.batch(t)
    let issued = 0
    for (let i = 0; i < count; i++) {
      // Keep the original wild company's real departure clock and roster.
      const first = !b.realms && i === 0 && j.founded && t.wild >= 0 && b.wilderness[t.wild].claim === -1 &&
        b.wild.frontier.depart(b, t.wild)
      const u = b.realms ? b.realms.recruit({x:t.x + 48 - i*24, y:t.y+65}, 'shield') :
        first || volunteer(b, t, 0, true)
      if (!u) break
      // Town volunteers alternate between the two household armies.
      if (b.game.partner && !b.realms) u.captain = school.trained % 2 ? 1 : 0
      const forge=j.pass?.tradeOnly?undefined:j.pass?.forge
      // Shared companies already alternate by parity. Train in pairs so
      // both captains get heavy infantry and regular recruits.
      const heavy=b.game.partner&&!b.realms ? school.trained%4<2 : school.trained%2===0
      if(!first&&forge?.town===t.id&&heavy){
        b.train(u,'armored')
        forge.trained++
      }else if (!first && !(j.founded && j.guilds.enlist(u,t))) {
        const local = ranks[t.culture]
        const guest = j.founded && (j.civilization.court.apprentice(t) ||
          (t.recruits % 4 === 1 && j.student(t)) ||
          (t.quarter && t.recruits % 6 === 2 && specialty[t.quarter]))
        b.train(u, guest || local[school.trained % local.length])
        j.war.enlist(u,t.wild,t.recruits)
      }
      u.trained = true
      j.legion.enlist(u,t)
      j.banners!.post(u,t.id)
      t.enlisted = this.now
      t.recruits++
      t.population--
      school.trained++
      issued++
    }
    if (issued) {
      school.progress = 0
      j.banners!.trained(t.id, issued)
    } else school.retry = this.now + 60
  }

  // Called with the town simulation every six ticks. Training pauses under
  // siege and a blocked square only ever holds one completed class.
  advance() {
    for (const t of this.b.frontier!.towns) {
      if (this.b.realms && !this.b.realms.held(t)) continue
      const school = this.schools.get(t.id) ?? {progress:0, trained:0, retry:0}
      if (!this.j.opening!.construction.held(t)) {
        school.progress = 0
        continue
      }
      this.schools.set(t.id, school)
      if (this.paused(t)) continue
      school.progress += 6 / (60 * this.period(t))
      if (school.progress >= 1 - 1e-9) school.progress = 1
      if (school.progress >= 1 && this.now >= school.retry) this.train(t,school)
    }
  }
}
