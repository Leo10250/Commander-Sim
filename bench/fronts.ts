// node --import tsx bench/fronts.ts [127,377,...] [0,1]
// A branch comparison after an identical shock. Keep both sides' legal
// rosters, the same road attack, the warning and a choice of two fronts.
import assert from 'node:assert/strict'
import { type Assignment, type Share } from '../src/game/content'
import { FULL_RECRUIT } from '../src/game/economy'
import { economicPoint, online, opposite } from '../src/game/map'
import { previewMission, previewOrder } from '../src/game/mission'
import { Button, SIDES, dist2, facing, foe, type Input, type Side, type Vec } from '../src/game/model'
import { RouteAtlas } from '../src/game/routes'
import { pack, unpack } from '../src/game/wire'
import { field } from '../tests/fixture'

const branches = [
  'away',
  'home',
  'T guard',
  'M guard',
  'T redirect',
  'M redirect',
  'T withdraw',
  'M withdraw',
  'T stay',
  'M stay',
  'T flank',
  'M flank',
] as const
type Branch = (typeof branches)[number]
const loss = 32
const sec = (n: number) => +(n / 60).toFixed(2)
type Attempt = {
  task: string
  time: number
  waived?: string
  expected?: number
  actual?: number
  out?: number
  changed?: number
  wrong?: boolean
  risk?: string
  eta?: number
}
function play(seed: number, me: Side, branch: Branch) {
  const { game, b, input } = field(100, {}, undefined, seed)
  const enemy = foe(me),
    team = b.teams[me],
    hero = game.heroes[me]
  const withSquad = branch.startsWith('M') || branch.startsWith('T')
  const quick = branch.endsWith('withdraw'),
    flank = branch.endsWith('flank'),
    north = flank || branch.endsWith('stay')
  const redirect = branch.endsWith('redirect') || quick || flank
  const recallAt = quick ? 38 : 61
  const preview = branch.startsWith('M') ? previewMission : previewOrder
  b.creatures = []
  const posts = SIDES.map((s) => {
    const ours = s === me,
      h = game.heroes[s],
      flag = b.sites[s]
    flag.owner = s
    b.teams[s].rally = s
    const post = b.land.add(s, s, 'barracks', economicPoint(flag, 0, false, s), true)
    b.supply.refresh(s)
    h.x = opposite(ours ? 690 : 1430, s)
    h.y = ours ? 1285 : 930
    game.army.command(h, 'hold', 0)
    for (const [i, u] of b.units(s).slice(0, 100).entries()) {
      if (i >= 100 - loss) {
        u.hp = 0
        game.fallen(u)
        continue
      }
      u.x = h.x + ((i % 9) - 4) * 17
      u.y = h.y + (Math.floor(i / 9) - 4) * 17
    }
    return post
  })
  // A capture keeps the array slot and changes the serial in-place.
  const original = posts.map((p) => p.serial)
  game.fx.length = 0
  game.army.refreshRoster(b)
  // No second hazard or attacking AI decisions in this controlled window.
  b.wild.schedule('merchant', 9)
  const home = posts[me],
    far = posts[enemy],
    outpost = b.sites[4 + me]
  let damage = 0,
    enemyDamage = 0,
    service = 0,
    farOff = 0,
    farLost = 0,
    hold = 0,
    lost = 0,
    firstContact = 0
  let secured = 0,
    protectedTicks = 0,
    retreated = 0,
    engaged = 0,
    stayed = 0
  const hit = b.land.hit.bind(b.land)
  b.land.hit = (...args) => {
    const [target, , by] = args,
      hp = target.hp
    hit(...args)
    if (target === home && target.owner === me && by === enemy) damage += hp - target.hp
    if (target === far && target.owner === enemy && by === me) enemyDamage += hp - target.hp
  }
  const atlas = new RouteAtlas()
  const attempts: Attempt[] = []
  const snapshots: string[] = []
  const group = () => team.squads[0]
  const order = (task: string, at: Vec, share: Share = 30, op: Assignment['op'] = 'send') => {
    const a: Attempt = { task, time: sec(game.tick) }
    attempts.push(a)
    const old = group()
    if (!old && task !== 'guard') {
      a.waived = 'no party'
      return
    }
    if (old?.mission === 'return') {
      a.waived = 'already returning'
      return
    }
    const f = unpack(pack(game, me)),
      troops = f.armies[me]
    const p = preview(f, me, at, 1, share, op)
    if ('blocked' in p && p.blocked) {
      a.waived = String(p.blocked)
      return
    }
    if (branch.startsWith('M') && op !== 'recall') {
      const walk = atlas.compare(f.basin!, me, p.goal, p.units, undefined, f.armies[enemy]).walk
      a.risk = walk.risk
      a.eta = walk.seconds
    }
    const add = !p.existing || op === 'reinforce'
    const expected = p.units.map((u) => troops.indexOf(u)).filter((i) => i >= 0)
    a.expected = add ? p.units.length + (old?.left ?? 0) : old!.left
    a.out = p.remaining
    const before = b.units(me).map((u) => u.group === 1)
    return {
      command: p.order,
      check: () => {
        const q = group()
        a.actual = q?.left ?? 0
        const slots = b
          .units(me)
          .flatMap((u, i) => (u.hp && u.group === 1 && (!add || !before[i]) ? [i] : []))
        a.changed = op === 'recall' ? 0 : expected.filter((i) => !slots.includes(i)).length
        a.wrong =
          op === 'recall'
            ? !!q && q.mission !== 'return'
            : !q ||
              q.mission !== p.goal.mission ||
              q.post !== p.goal.post ||
              q.site !== p.goal.site ||
              a.actual !== a.expected
      },
    }
  }
  while (game.tick < 76 * 60 && game.outcome === null) {
    let action: ReturnType<typeof order>
    if (game.tick === 60) {
      input({ dispatch: { x: home.x, y: home.y, slot: 1, share: 15 } }, enemy)
      if (withSquad) action = order('guard', home)
    }
    if (redirect) {
      if (game.tick === 26 * 60) action = order('raid', far)
      if (game.tick === 31 * 60) action = order('reinforce', far, 15, 'reinforce')
      if (game.tick === recallAt * 60) action = order('recall', hero, 15, 'recall')
    }
    // A northern march opens the central bridge. Compare staying on
    // guard against redirecting troops across it, with that same march.
    if (north && game.tick >= 21 * 60 && game.tick % 6 === 0) {
      const h = game.heroes[enemy],
        goal = b.sites[8 + enemy]
      const aim = facing(h, goal),
        go = dist2(goal, h) > 48 ** 2
      input(
        {
          dx: go ? Math.cos(aim) : 0,
          dy: go ? Math.sin(aim) : 0,
          aim,
          auto: true,
          ...(game.tick === 21 * 60 ? { order: 'follow' } : {}),
        },
        enemy,
      )
    }
    if (game.tick >= 60 && game.tick % 6 === 0) {
      const target = branch === 'home' ? home : outpost
      const aim = facing(hero, target),
        go = dist2(hero, target) > 48 ** 2
      const cmd: Partial<Input> = { dx: go ? Math.cos(aim) : 0, dy: go ? Math.sin(aim) : 0, aim, auto: true }
      if (game.tick === 60) cmd.order = 'follow'
      if (dist2(hero, game.heroes[enemy]) < 64 ** 2 && !hero.bash) cmd.press = Button.bash
      if (action) cmd.dispatch = action.command
      input(cmd, me)
    }
    game.advance()
    game.fx.length = 0
    action?.check()
    if (home.owner !== me) lost++
    else if (!online(home)) service++
    if (far.owner !== enemy || !online(far)) farOff++
    if (far.owner !== enemy) farLost++
    if (outpost.owner === me) {
      hold++
      secured ||= game.tick
    }
    const q = group()
    if (q?.state === 'combat') {
      engaged++
      firstContact ||= game.tick
    }
    if (q?.mission === 'guard' && dist2(q.center, home) < 150 ** 2) protectedTicks++
    if (q?.mission === 'return' && game.tick < recallAt * 60) retreated ||= game.tick
    if (q?.mission === 'guard' && game.tick > 60 * 60) stayed++
    if (game.tick % 600 === 0)
      snapshots.push(
        [
          q?.mission ?? '-',
          q?.left ?? 0,
          game.army.count(hero),
          game.army.count(game.heroes[enemy]),
          Math.ceil(home.hp),
          Math.ceil(far.hp),
          outpost.owner,
        ].join('/'),
      )
  }
  const forgone = (s: Side) =>
    (b.teams[s].raids ?? [])
      .filter((r) => r.serial === original[s])
      .reduce((sum, r) => sum + (r.missed ?? 0), 0) / FULL_RECRUIT
  return {
    seed,
    me,
    branch,
    attempts,
    secured: sec(secured),
    hold: sec(hold),
    lost: sec(lost),
    damage,
    enemyDamage,
    service: sec(service),
    farOff: sec(farOff),
    farLost: sec(farLost),
    // Compare actual admissions to storage including fractional credit.
    // Separate subsequent territorial denial from the raid receipt.
    enemyOutput: b.teams[enemy].supply.produced + b.teams[enemy].supply.progress / FULL_RECRUIT,
    output: team.supply.produced + team.supply.progress / FULL_RECRUIT,
    missed: forgone(me),
    enemyMissed: forgone(enemy),
    protected: sec(protectedTicks),
    firstContact: sec(firstContact),
    engaged: sec(engaged),
    retreated: sec(retreated),
    stayed: sec(stayed),
    dead: b.record[me].losses - loss,
    opposed: b.record[enemy].losses - loss,
    living: game.army.count(hero),
    enemyLiving: game.army.count(game.heroes[enemy]),
    snapshots,
  }
}

const seeds = (process.argv[2] ?? '127,377,17,1').split(',').map(Number)
const sides = (process.argv[3] ?? '0,1').split(',').map(Number)
for (const seed of seeds)
  for (const me of sides) {
    assert(me === 0 || me === 1)
    const played = branches.map((branch) => play(seed, me, branch))
    for (const r of played) {
      const id = [seed, me, r.branch].join('/')
      for (const a of r.attempts) {
        if (a.waived) {
          assert(a.task === 'recall' && ['no party', 'already returning'].includes(a.waived), id)
        } else {
          assert.equal(a.wrong, false, id)
          assert.equal(a.changed, 0, id)
        }
      }
      if (r.branch.startsWith('M')) {
        const other = played.find((x) => x.branch === r.branch.replace('M', 'T'))!
        const result = ({ branch, attempts, ...values }: typeof r) => ({
          ...values,
          attempts: attempts.map(({ risk, eta, ...task }) => task),
        })
        assert.deepEqual(result(r), result(other), id)
        const raid = r.attempts.find((a) => a.task === 'raid')
        if (raid) assert.equal(raid.risk === 'army', r.branch !== 'M flank', id)
      }
      console.log(JSON.stringify(r))
    }
  }
