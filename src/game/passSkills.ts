import type { Basin } from './basin'
import type { Crown } from './crown'
import { defaultPlan, type BashStyle } from './content'
import { memory, spawn, type CombatTeam } from './heroControl'
import { PARRY, type Fighter } from './model'
import type { PassBattle, PassHero } from './passBattle'
import { armoring, canEcho, canWhirlwind, hornInterval, SKILLS } from './skillRules'
import { roadThreat } from './roadCombat'

// The physical actor belongs to the regional map. Its action state and
// buffered input use the same clock, in seconds, as an overworld fighter.
export type PassSkills = Fighter & {
  controls: ReturnType<typeof memory>
  team: CombatTeam
  now: number
  double: boolean; cleave: 0 | 1 | 2; style?: BashStyle
  charge: number; echo: number; interval: number
  armor: number; opening: boolean
  crown?: Crown
  riposte?: number; rallyStrike?: number
}

export function leaderSkills(h: PassHero): PassSkills {
  if (h.skills) return h.skills
  const plan = { ...defaultPlan(), weapon:h.weapon }
  const s:PassSkills = {
    ...spawn(0,false), x:h.x, y:h.y, dir:h.dir, hp:h.hp, stamina:h.stamina,
    now:0, weapon:h.weapon, controls:memory(), team:{plan,mastery:0,rageUntil:0},
    double:false, cleave:0, charge:0, echo:0, interval:hornInterval({plan}),
    dash:h.dashWait/60, armor:1, opening:false,
  }
  // Resume a pre-8.6 expedition with the dodge or guard already in progress.
  if(h.dash){
    s.act='dash'
    s.time=Math.max(0,SKILLS.dodgeTime-h.dash/60)
    s.invuln=SKILLS.evade-s.time
  }else if(h.guard){
    s.act='block'
    s.time=Math.max(0,PARRY-h.parry/60)
  }
  return h.skills=s
}

// Convert absolute deadlines between the two clocks once. Stairs and
// save/resume keep the same action in progress, including its windup.
export function configureLeader(p: PassBattle, b: Basin) {
  if (p.hero.skills) return
  const h = b.game.heroes[0], t = b.teams[0], s = leaderSkills(p.hero)
  for(const c of b.frontier?.view.fellowship??[]){
    const u=p.troops.find(u=>u.name===c.name && u.slot===c.index)
    if(!u)continue
    u.friend={...c,wait:b.frontier?.roadsfolk?.fellowship.giftWait(c)??0}
    delete u.friend.cast
  }
  s.now=p.tick
  if (t.crown) s.crown = {
    blades:t.crown.blades, x:p.hero.x, y:p.hero.y, at:s.now-(b.game.tick-t.crown.at),
  }
  const remaining = (until?:number) => Math.max(0,(until??0) - b.game.tick)
  const deadline = (until?:number) => remaining(until) ? p.tick + remaining(until) : undefined
  s.team = { plan:{...t.plan}, mastery:t.mastery, adventurer:t.adventurer,
    rageUntil:deadline(t.rageUntil) ?? 0 }
  s.growth = h.growth
  s.talents = h.talents
  s.look = h.look
  s.dash = Math.max(s.dash,h.dash)
  p.hero.dashWait = Math.ceil(s.dash*60)
  s.bash=h.bash; s.rush=h.rush; s.horn=h.horn; s.buff=h.buff
  s.charge=t.horn
  s.style=t.bashStyle
  s.echo=remaining(h.echoUntil)
  s.echoUntil=deadline(h.echoUntil)
  s.riposte=deadline(t.riposte)
  s.rallyStrike=deadline(t.rallyStrike)
  s.double=canEcho(t)
  s.cleave=canWhirlwind(t) ? 2 : t.mastery ? 1 : 0
  s.interval=hornInterval(t)
  s.opening=!!b.journey?.opening
  s.armor=armoring(t.plan.armor) * (s.opening && h.growth===undefined ? roadThreat(t.mastery) : 1)
}

export function restoreLeader(p: PassBattle, b: Basin) {
  const s = p.hero.skills
  if (!s) return
  const h = b.game.heroes[0], t = b.teams[0]
  for(const c of b.frontier?.view.fellowship??[]){
    const u=p.troops.find(u=>u.name===c.name && u.slot===c.index)
    if(u?.friend)b.frontier?.roadsfolk?.fellowship.resumeGift(c,u.friend.wait)
  }
  const deadline = (until?:number) => until && until > s.now ? b.game.tick + until - s.now : undefined
  h.dash=s.dash; h.bash=s.bash; h.rush=s.rush; h.horn=s.horn; h.buff=s.buff
  h.echoUntil=deadline(s.echoUntil)
  t.horn=s.charge
  t.riposte=deadline(s.riposte)
  t.rallyStrike=deadline(s.rallyStrike)
  t.rageUntil=deadline(s.team.rageUntil) ?? 0
}
