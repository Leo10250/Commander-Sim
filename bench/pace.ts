import { appendFileSync } from 'node:fs'
import { observe } from './engagements'
import { Battle } from '../src/game/battle'
import { remotePlots } from '../src/game/map'
import { defaultPlan, isProject } from '../src/game/content'
import {
  Button,
  CAMPS,
  MID,
  SIDES,
  dist2,
  facing,
  foe,
  neutral,
  type Army,
  type Side,
  type Vec,
} from '../src/game/model'
import { pack, unpack } from '../src/game/wire'

// Play through full matches with the same inputs on every run. These are
// deliberately simple policies, useful for spotting changes in attrition.
type Policy = 'escort' | 'charge' | 'rush' | 'village'
type Against = Policy | 'ai'
const clean = (n: number) => Math.round(n * 10) / 10
function play(size: Army, policy: Policy, against: Against, seed: number) {
  const g = new Battle(size, 1, {
    plans: [defaultPlan(),defaultPlan()],
    seed,
  })
  const b = g.basin!
  const observer = observe(g)
  const events = new Set<string>()
  const reports = SIDES.map(() => ({ eras: [] as string[], firstBow: 0, firstBreach: 0, firstMajor: 0, peak: 0 }))
  const start = g.camps[0]
  function steer(s: Side, strategy: Policy) {
    const h = g.heroes[s],
      cmd = neutral(),
      sec = g.tick / 60
    const team = b.teams[s]
    if (g.tick % 60 === 0 && h.hp && !team.commitAt && team.era > team.phase &&
        choice !== 'none' && (choice !== 'late' || team.era === 3)) {
      const mythic = (loadouts === 'mixed' && s === 1) || (loadouts === 'swap' && s === 0)
      const intent = mythic ? ['sanctuary','roost','plating'] : ['foundry','factory','enchant']
      const plot = remotePlots(b,s,h).find((p) => intent.includes(p.action))
      if (plot) cmd.project = {target:plot.target,action:plot.action}
    }
    if (strategy === 'charge') {
      if (!g.tick) cmd.order = 'charge'
      g.input(s, cmd)
      return
    }
    const camp = CAMPS[foe(s)]
    const target: Vec =
      strategy === 'rush'
        ? camp
        : sec < 32
          ? b.sites[s]
          : sec < 72
            ? b.sites[4 + s]
            : sec < 108
              ? b.sites[3]
              : sec < 185
                ? b.sites[1 - s]
                : camp
    const reach = target === camp ? 93 : 44
    cmd.aim = facing(h, target)
    const speed = dist2(h, target) > reach ** 2 ? (strategy === 'rush' ? 1 : 0.37) : 0
    cmd.dx = Math.cos(cmd.aim) * speed
    cmd.dy = Math.sin(cmd.aim) * speed
    cmd.auto = true
    if (strategy === 'village') {
      if (sec === 8) cmd.order = 'hold'
      if (sec === 100) cmd.order = 'follow'
      if (sec === 128) cmd.pin = true
      if (sec === 130) cmd.order = 'charge'
      if (sec === 166) cmd.order = 'follow'
      if (sec === 48) cmd.dispatch = { x: MID.x, y: 285 }
    }
    if (g.tick % 60 === 0 && !cmd.project && team.focus && !isProject(team.focus.action)) cmd.interact = true
    if (g.tick % 360 === 35 && g.army.closest(foe(s), h, 240)) cmd.press = Button.rush
    if (g.tick % 540 === 134) cmd.press = Button.horn
    g.input(s, cmd)
  }
  let peak = 0
  while (g.outcome === null) {
    steer(0, policy)
    if (against !== 'ai') steer(1, against)
    g.advance(against === 'ai')
    if (g.tick % 2 === 0) g.fx.length = 0
    if (g.tick % 30 === 0 || g.outcome !== null) {
      observer.sample()
      const data = pack(g)
      peak = Math.max(peak, data.byteLength)
      const f = unpack(data)
      if (b.event?.active) events.add(b.event.name)
      for (const s of SIDES) {
        const r = reports[s],
          t = b.teams[s],
          sec = clean(g.tick / 60)
        r.peak = Math.max(r.peak, f.count[s])
        if (!r.firstBreach && g.camps[s] < start) r.firstBreach = sec
        if (t.era > r.eras.length) r.eras.push(sec + 's/' + f.count[s])
        if (!r.firstBow && t.firstBow) r.firstBow = clean(t.firstBow / 60)
        if (!r.firstMajor && t.major >= 0) r.firstMajor = sec
      }
    }
  }
  const sides = SIDES.map(observer.result)
  if (process.env.PACE_LOG) appendFileSync(process.env.PACE_LOG, JSON.stringify({
    size,policy,against,seed,loadouts,choice,seconds:clean(g.tick / 60),winner:g.outcome,timeout:g.tick>=72000,
    events:[...events],peak,sides
  })+'\n')
  const describe = (s: Side) => {
    const r = reports[s]
    return [
      r.eras.join(','),
      r.firstBow,
      r.firstMajor,
      r.firstBreach,
      g.army.count(g.heroes[s]),
      g.heroes[s].downs,
      sides[s].fights,
      sides[s].active,
    ].join(' | ')
  }
  console.log(
    [
      size,
      policy,
      against,
      seed,
      clean(g.tick / 60),
      g.outcome,
      describe(0),
      describe(1),
      [...events].join('+'),
      peak,
    ].join('  '),
  )
}
const [arg = '100', rng = '127', only = 'all', loadouts = 'mixed', choice = 'now'] = process.argv.slice(2)
// Keep the same 32 maps across balance passes. The first eight were
// used for the opening experiments, followed by 24 widely spaced seeds.
const seeds =
  rng === 'audit'
    ? [127, 377, 512, 937, 73, 137, 193, 227, ...Array.from({ length: 24 }, (_, i) => 1 + 15485863 * (i + 1))]
    : rng.split(',').map(Number)
if (seeds.some((n) => !Number.isSafeInteger(n) || n < 0 || n > 0xffffffff))
  throw Error('Expected integer map seeds or audit')
if (!['mixed','equal','swap'].includes(loadouts)) throw Error('Expected mixed, equal or swap')
if (!['now','none','late'].includes(choice)) throw Error('Expected now, none or late')
const size = Number(arg)
if (size !== 40 && size !== 100 && size !== 250) throw Error('Pass 40, 100 or 250')
const cases: [Policy, Against][] = [
  ['charge', 'charge'],
  ['escort', 'ai'],
  ['village', 'ai'],
  ['rush', 'ai'],
  ['escort', 'escort'],
]
console.log(
  'Size · Blue · Red · Seed · Seconds · Winner (0 blue) · [era time/living | bow | major | first damage | survivors | downs | late fights | exchange seconds] per side · Events · Peak sample bytes',
)
const chosen = cases.filter(([a, b]) => only === 'all' || only === a + '-' + b)
if (!chosen.length) throw Error('Unknown play policy pair')
for (const seed of seeds) for (const [a, b] of chosen) play(size, a, b, seed)
