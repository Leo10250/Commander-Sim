import { observeMuster } from './muster'
import { finishPlan, observeFinish, type FinishPlan } from './finish'
import { appendFileSync } from 'node:fs'
import { observe } from './engagements'
import { observeWork } from './works'
import { journey } from './journey'
import { personal } from './personal'
import { Battle } from '../src/game/battle'
import { aroundAllies,remotePlots,waypoint } from '../src/game/map'
import { defaultPlan, isProject } from '../src/game/content'
import {
  Button,
  CAMPS,
  MARCH_SPEED,
  RUN_SPEED,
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
type Push = 'rush' | 'march' | 'drive' | 'column'
type Policy = Push | 'escort' | 'charge' | 'village' | 'counter' | 'defend' | FinishPlan
type Against = Policy | 'ai'
const clean = (n: number) => Math.round(n * 10) / 10
function play(size: Army, policy: Policy, against: Against, seed: number) {
  const g = new Battle(size, 1, {
    plans: [defaultPlan(),defaultPlan()],
    growth: arg === 'growth' || undefined,
    seed,
  })
  const b = g.basin!
  const work = process.env.PACE_WORKS ? observeWork(g,process.env.PACE_WORKS) : undefined
  const observer = observe(g)
  const record = journey(g)
  const endgame = process.env.PACE_FINISH || ['forts','open','occupation','patrol','formation'].includes(only) ? observeFinish(g) : undefined
  const fortify = finishPlan(g)
  const skills = process.env.PACE_PERSONAL ? personal(g, process.env.PACE_PERSONAL) : undefined
  const muster = g.growth ? observeMuster(g, [size,policy,against,seed].join('/'),process.env.PACE_MUSTER) : undefined
  const events = new Set<string>()
  const decisions: {
    sec:number; state:string; startX:number; endX:number; y:number; hp:number; n:number; era:number; contact:number
    reserve:number;recruits:number; buildings:string; hurt:number; lead:number
  }[]=[]
  let raids=0,priorRaid=-1
  const reports = SIDES.map(() => ({ eras: [] as string[], firstBow: 0, firstBreach: 0, firstMajor: 0, peak: 0 }))
  const start = g.camps[0]
  const tactics=SIDES.map(()=>({clash:-1,peak:0,fallback:0}))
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
    if (strategy === 'turtle'||strategy === 'siege'||strategy==='open'||strategy==='occupation'||strategy==='patrol') {
      fortify(s,strategy,cmd)
      g.input(s,cmd)
      return
    }
    if (strategy === 'charge') {
      if (!g.tick) cmd.order = 'charge'
      g.input(s, cmd)
      return
    }
    const camp = CAMPS[foe(s)]
    if(strategy==='defend'||strategy==='counter'){
      // This is an additional scenario, never included in the historical five.
      // Both captains clear their home village. One can defend until challenged,
      // while the other expands then withdraws once after a costly engagement.
      const state=tactics[s],v=b.sites[s],supply=b.sites[s+4]
      const approaching=g.army.closest(foe(s),h,255)
      const push=team.era===3 && (strategy==='counter' || sec>260 || !!approaching || state.clash>=0)
      const live=g.army.count(h)
      if(push && state.clash<0 && approaching){state.clash=sec;state.peak=live}
      if(!state.fallback && state.clash>=0 && sec-state.clash>=9 &&
         (h.hp<340 || live<state.peak*.82)) state.fallback=sec+27
      const returning=state.fallback>sec
      const obstacle=b.buildings.find(p=>p.owner===foe(s) && p.hp && dist2(h,p)<180**2)
      const at=push&&!returning?obstacle??camp:sec>26 && sec<75?supply:v
      const goal=aroundAllies(h,waypoint(h,at,b.freeze),b,s)
      cmd.aim=facing(h,goal)
      cmd.auto=true
      if(dist2(h,goal)>(at===camp?65:at===obstacle?46:18)**2) {
        cmd.dx=Math.cos(cmd.aim)*(returning?.63:.32)
        cmd.dy=Math.sin(cmd.aim)*(returning?.63:.32)
      }
      const order=push&&!returning?'charge':!push && (sec>=80 || (sec>6&&sec<21))?'hold':'follow'
      if(h.order!==order)cmd.order=order
      if(g.tick%60===0 && !cmd.project && team.focus&&!isProject(team.focus.action)&&team.focus.action!=='sail')cmd.interact=true
      if(g.tick%160===0 && h.hp && approaching)cmd.press|=h.horn===0 && team.horn===100 ? Button.horn : Button.bash
      if(at===obstacle&&g.tick%120<28)cmd.held|=Button.attack
      g.input(s,cmd)
      return
    }
    // Use the same beeline, attacks and works choices as the historical
    // rush. Change just the Shift speed or just the initial 3 order.
    const march = strategy === 'march' || strategy === 'column'
    const charge = strategy === 'drive' || strategy === 'column'
    const direct = strategy === 'rush' || march || charge
    if (charge && !g.tick) cmd.order = 'charge'
    const target: Vec =
      direct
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
    const speed = dist2(h, target) > reach ** 2 ? (march ? MARCH_SPEED / RUN_SPEED : direct ? 1 : 0.37) : 0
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
    record.update()
    endgame?.update()
    skills?.update()
    work?.sample()
    muster?.update()
    if (g.tick % 2 === 0) g.fx.length = 0
    if (g.tick % 30 === 0 || g.outcome !== null) {
      observer.sample()
      if(against==='ai'){
        const h=g.heroes[1],t=b.teams[1],q=t.squads[0]
        let last=decisions.at(-1)
        if(q?.mission==='raid'&&q.ordered!==priorRaid){raids++;priorRaid=q.ordered}
        if(!last||last.state!==b.practice.state){
          last={sec:g.tick/60,state:b.practice.state,startX:Math.round(h.x),endX:0,y:Math.round(h.y),
             hp:Math.round(h.hp),n:b.strengths[1],era:t.era+1,contact:0,reserve:g.army.reserves[1],
             recruits:t.supply.produced,buildings:b.buildings.filter(p=>p.hp&&p.owner===1&&p.progress>=1).map(p=>p.kind).filter(k=>k!=='wall').join('+'),
             hurt:0,lead:0}
          decisions.push(last)
        }
        last.endX=Math.round(h.x)
        if(h.hp&&g.army.closest(0,h,230))last.contact+=.5
        if(h.hp&&!h.back&&h.hurt>0)last.hurt+=.5
        if(h.hp&&!h.back&&['light','heavy','rush','bash'].includes(h.act))last.lead+=.5
      }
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
  const sides = SIDES.map(s => ({...observer.result(s), journey:record.result(s),maintenance:work?.result(s),personal:skills?.result(s),muster:muster?.result(s),finish:endgame?.result(s)}))
  if (process.env.PACE_LOG) appendFileSync(process.env.PACE_LOG, JSON.stringify({
    size,growth:g.growth || undefined,policy,against,seed,loadouts,choice,seconds:clean(g.tick / 60),winner:g.outcome,timeout:g.tick>=72000 && g.camps.every(hp=>hp>0),
    events:[...events],peak,sides,...(against==='ai'?{decisions,raids}:{})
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
const size = arg === 'growth' ? 40 : Number(arg)
if (size !== 40 && size !== 100 && size !== 250) throw Error('Pass 40, 100, 250 or growth')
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
const additional:[Policy,Against][]=[['counter','counter'],['defend','counter'],['counter','defend'],['counter','ai']]
const pairs: [Policy, Against][] = [['rush','counter'],['counter','rush'],['village','rush'],['rush','village'],
  ['escort','defend'],['defend','escort'],['charge','charge'],['counter','defend'],['defend','counter']]
const trial: [Policy, Against][] = [...pairs, ['escort','village'], ['village','escort'], ['counter','counter']]
const forts:[Policy,Against][]=[['rush','turtle'],['turtle','rush'],['siege','turtle'],['turtle','siege'],['counter','turtle'],['turtle','counter']]
const open: [Policy,Against][] = forts.map(([a,b])=>[a==='turtle'?'open':a,b==='turtle'?'open':b])
const occupation: [Policy,Against][] = [['occupation','turtle'],['turtle','occupation']]
const patrol: [Policy,Against][] = [['patrol','turtle'],['turtle','patrol']]
const formation: [Policy, Against][] = []
for (const guard of ['turtle','open'] as const) {
  for (const push of ['march','drive','column'] as const) formation.push([push,guard],[guard,push])
}
const presets: Record<string,[Policy,Against][]> = {
  formation, occupation, patrol, open, forts, trial, all:cases, tactical:additional, pairs, ranks:[...cases.slice(1,4),additional[3]]
}
const chosen = Object.hasOwn(presets,only) ? presets[only] :
  [...cases,...additional,...pairs.slice(0,6),...forts,...open,...occupation,...patrol,...formation].filter(([a,b])=>only===a+'-'+b)
if (!chosen.length) throw Error('Unknown play policy pair')
for (const seed of seeds) for (const [a, b] of chosen) play(size, a, b, seed)
