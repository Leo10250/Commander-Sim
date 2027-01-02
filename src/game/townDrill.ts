import type { Basin } from './basin'
import type { Infantry } from './army'
import type { Kind } from './content'
import type { FrontierTown } from './frontier'
import { specialty, volunteer } from './frontierRule'
import { rosterLimit } from './muster'
import type { Side } from './model'
import { goods } from './wealth'
import { planRecruitment, ranks, regulars, specialist, teaches, validGoals,
  type RecruitCompany, type RecruitGoal, type RecruitRole, type RecruitmentPost, type RecruitmentView } from './recruitmentPlan'
const civilians = 6
type School = { progress: number; trained: number; retry: number }

export class TownDrill {
  private schools = new Map<number, School>()
  // Keep new state out of the seed graph. Existing saves start on local policy.
  private goals?:Partial<Record<Side,RecruitGoal[]>>
  private next?:Side
  constructor(private b: Basin) {}
  private get j() { return this.b.journey! }
  private get now() { return this.b.game.tick }

  private get shared(){return !!this.b.game.partner&&!this.b.realms}
  private get directed(){
    return !!(this.shared?(this.goals?.[0]?.length||this.goals?.[1]?.length):this.goals?.[this.b.game.seatId]?.length)
  }
  // Home waves still run on their own clock. Only earmark places that
  // a safe town could fill in its next class with current supplies.
  reservedPlaces(){
    if(!this.directed)return 0
    let count=0
    for(const batch of planRecruitment(this.snapshot()).values())for(const a of batch)if(a.role)count++
    return count
  }
  setGoals(goals:RecruitGoal[]){
    if(!validGoals(goals))return false
    const seat=this.b.game.seatId, old=this.goals?.[seat]??[]
    const posts=this.sources()
    for(const g of goals){
      // An order can survive the loss of its only post. Allow reducing or
      // clearing it, but never add a unit the acting ruler cannot train.
      if(old.some(x=>x.role===g.role&&g.count<=x.count))continue
      if(!posts.some(p=>teaches(p,g.role))||specialist(g.role)&&!this.j.guilds.observed(seat).includes(g.role))return false
    }
    this.goals??={}
    this.goals[seat]=goals.map(({role,count})=>({role,count}))
    return true
  }

  private sources(){
    const posts:RecruitmentPost[]=[],j=this.j
    for(const t of this.b.frontier!.towns){
      if(!j.opening!.construction.held(t))continue
      const q=j.guilds.house(t.id), forge=!j.pass?.tradeOnly&&j.pass?.forge?.town===t.id
      const paused=this.paused(t)??((this.schools.get(t.id)?.retry??0)>this.now?'space':undefined)
      const p:RecruitmentPost={town:t.id,culture:t.culture,quarter:t.quarter,forge:forge||undefined,
        seconds:this.seconds(t),size:paused?0:this.batch(t),paused}
      if(this.shared)p.firstSeat=(this.schools.get(t.id)?.trained??0)%2?1:0
      if(q?.established){
        p.free=Math.max(0,2-q.made)
        p.stock={...j.nations.view.stores[t.id]?.stock}
        for(const good of goods)if(p.stock[good]&&j.nations.crown.needs(t.id,good))delete p.stock[good]
        const guards=j.guilds.view.members.filter(k=>k.town===t.id&&k.resident?.hp)
        if(guards.length)p.guards=guards.map(k=>k.kind)
        if(!q.idle&&j.guilds.observed().includes(q.unit))p.local=q.unit
      }
      posts.push(p)
    }
    return posts
  }

  snapshot():RecruitmentView{
    const b=this.b,seat=b.game.seatId,j=this.j
    const companies:RecruitCompany[]=(this.shared?[0,1] as const:[seat]).map(id=>({
      seat:id,goals:this.goals?.[id]??[],serving:{}
    }))
    // Use bodies, including posted, deployed and marching troops. A hybrid
    // has its own identity even when two designs share the same base kind.
    for(const u of b.units(0)){
      const owner=u.captain??0
      if(b.realms&&owner!==seat)continue
      if(!u.hp&&!b.companion(u))continue
      const role=j.guilds.member(u)?.kind??regulars.find(r=>r===u.kind)
      if(!role)continue
      const counts=companies[this.shared?owner:0].serving
      counts[role]=(counts[role]??0)+1
    }
    return {seat,companies,founded:j.founded,posts:this.sources(),places:j.unliving.vacancies(),
      next:this.shared?this.next??0:seat}
  }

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

  private outfit(u:Infantry,t:FrontierTown,index:number,request?:RecruitRole,reserveWorkshop=false){
    const b=this.b,j=this.j,forge=j.pass?.tradeOnly?undefined:j.pass?.forge
    if(request){
      if(specialist(request)){
        if(j.guilds.enlist(u,t,{requested:request}))return
      }else{
        b.train(u,request)
        if(request==='armored'&&forge?.town===t.id)forge.trained++
        j.war.enlist(u,t.wild,t.recruits)
        return
      }
    }
    // Keep untargeted places local. A town's default specialty mustn't
    // keep spending material after the captain has enough of that unit.
    const goals=this.goals?.[u.captain??0]
    const managed=(kind?:string)=>goals?.some(g=>g.role===kind)
    const heavy=this.shared?index%4<2:index%2===0
    if(forge?.town===t.id&&heavy&&!managed('armored')){
      b.train(u,'armored')
      forge.trained++
      return
    }
    if(j.founded&&!reserveWorkshop&&!managed(j.guilds.house(t.id)?.unit)&&j.guilds.enlist(u,t))return
    const local=ranks[t.culture]
    const guest=j.founded&&(j.civilization.court.apprentice(t)||
      (t.recruits%4===1&&j.student(t))||
      (t.quarter&&t.recruits%6===2&&specialty[t.quarter]))
    let ordinary=local[index%local.length]
    for(let n=1;n<=local.length&&managed(ordinary);n++)ordinary=local[(index+n)%local.length]
    b.train(u,guest&&!managed(guest)?guest:ordinary)
    j.war.enlist(u,t.wild,t.recruits)
  }

  private train(t: FrontierTown, school: School) {
    const b = this.b, j = this.j, count = this.batch(t)
    const assignments=this.directed?planRecruitment(this.snapshot()).get(t.id):undefined
    if(assignments&&!assignments.length)return
    const localSlot=assignments?.findIndex(a=>!a.role)??0
    let issued = 0
    for (let i = 0; i < (assignments?.length??count); i++) {
      // Keep the original wild company's real departure clock and roster.
      const first = !b.realms && i === localSlot && j.founded && t.wild >= 0 && b.wilderness[t.wild].claim === -1 &&
        b.wild.frontier.depart(b, t.wild)
      const u = b.realms ? b.realms.recruit({x:t.x + 48 - i*24, y:t.y+65}, 'shield') :
        first || volunteer(b, t, 0, true)
      if (!u) break
      const assignment=assignments?.[i]
      if(this.shared){
        u.captain=assignment?.seat??(school.trained%2?1:0)
        this.next=u.captain?0:1
      }
      // A local levy earlier in this class cannot consume equipment that
      // the other captain's confirmed commission still needs.
      const reserved=assignments?.some((a,n)=>n>i&&a.role&&specialist(a.role))
      if(!first)this.outfit(u,t,school.trained,assignment?.role,reserved)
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
