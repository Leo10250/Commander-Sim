import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { STEP, type Side } from '../src/game/model'
import { passOrder } from '../src/game/mountainPass'
import { deployTrial } from '../src/game/warTrial'
import { pack, packSeats, unpack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { language, say, t, zh } from '../src/i18n'
import { fallState, fallText } from '../src/view/fallNotice'
import { passCard } from '../src/view/passCards'

const scenario = (): Scenario => ({
  seed:351, growth:true, adventure:true, opening:true, plans:[defaultPlan(),defaultPlan()],
})
const solo = (game: Battle) => unpackSolo(pack(game))

test('a local fall has one impact, a live clock in both languages and a confirmed landing', ctx => {
  const game = new Battle(40, 1, scenario(), true), h = game.heroes[0]
  const alive = solo(game)
  h.hp = 0
  game.advance()
  const down = solo(game), state = fallState(down, 0, alive)!
  assert.equal(state.kind, 'fallen')
  assert.ok(state.impact)
  assert.equal(fallState(down, 0, down, state), state)
  assert.equal(fallState(down, 0)?.impact, false) // reconnect during recovery
  assert.equal(fallState({...down, tick:100}, 0, alive)?.impact, false)

  const initial = zh
  Object.defineProperty(globalThis, 'document', {value:{documentElement:{}}, configurable:true})
  ctx.after(() => { language(initial); Reflect.deleteProperty(globalThis, 'document') })
  language(false)
  assert.deepEqual(fallText(state, down, 0), ['You died', 'Respawn in 2.5s'])
  language(true)
  assert.deepEqual(fallText(state, down, 0), ['你已阵亡', '2.5 秒后复活'])
  h.back = STEP
  const almost = solo(game)
  assert.equal(fallText(state, almost, 0)[1], '0.1 秒后复活')
  game.advance()
  const up = solo(game), back = fallState(up, 0, almost, state)!
  assert.equal(back.kind, 'returned')
  assert.deepEqual(fallText(back, up, 0), ['已在旧要塞附近复活', ''])
  assert.equal(fallState({...up, tick:up.tick + 80}, 0, up, back), undefined)
})

test('a failed safe landing stops promising a time until the captain actually returns', () => {
  const game = new Battle(40, 1, scenario(), true), h = game.heroes[0]
  const alive = solo(game)
  h.hp = 0
  game.advance()
  h.back = STEP
  const almost = solo(game), state = fallState(almost, 0, alive)
  game.basin!.supply.clear = () => false
  game.advance()
  const blocked = solo(game), waiting = fallState(blocked, 0, almost, state)!
  assert.ok(waiting.searching)
  assert.equal(fallText(waiting, blocked, 0)[1], say('Finding a safe spot', '正在寻找安全地点'))
})

test('each co-op seat sees only its own fall, even though both captains are blue', () => {
  const game = new Battle(40, 1, {...scenario(), expedition:true}, true)
  const view = (i: Side) => game.asCaptain(i, () => unpackExpedition(pack(game)))
  const host = view(0), guest = view(1)
  game.captain(1).hp = 0
  game.advance()
  assert.equal(fallState(view(0), 0, host), undefined)
  const down = view(1), state = fallState(down, 0, guest)
  assert.ok(state?.impact)
  game.captain(1).back = STEP
  game.advance()
  const up = view(1), back = fallState(up, 0, down, state)!
  assert.equal(fallText(back, up, 0)[0], say('Back beside your partner', '已在队友身边复活'))
})

test('a borrowed soldier changes the displayed unit without replaying the captain’s death', () => {
  const game = new Battle(40), h = game.heroes[1]
  const before = packSeats(game).map(unpack)
  h.hp = 0
  game.advance()
  const [host, guest] = packSeats(game).map(unpack)
  assert.equal(fallState(host, 0, before[0]), undefined)
  const state = fallState(guest, 1, before[1])!
  assert.ok(state.impact && h.hp && h.slot >= 0)
  assert.ok(fallText(state, guest, 1)[1].includes(t(h.kind ?? 'soldier')))
  h.hp = 0
  game.advance()
  const next = unpack(packSeats(game)[1])
  assert.notEqual(next.heroes[1].life, guest.heroes[1].life)
  assert.equal(fallState(next, 1, guest, state), state)
  const later = {...next, tick:next.tick + 80}
  assert.equal(fallState(later, 1, next, state), state)
  assert.equal(fallState({...later, tick:later.tick + 60}, 1, later, state), undefined)
})

test('a long wait without a soldier hands the countdown back to the portrait only once', () => {
  const game = new Battle(40)
  for (const unit of game.army.troops[0]) unit.hp = 0
  const before = unpack(pack(game))
  game.heroes[0].hp = 0
  game.advance()
  const down = unpack(pack(game)), state = fallState(down, 0, before)!
  assert.ok(state.impact && !down.heroes[0].hp && down.heroes[0].back > 3)
  const later = {...down, tick:down.tick + 80}
  const clear = {...later, tick:later.tick + 60}
  assert.equal(fallState(clear, 0, later, state), undefined)
  assert.equal(fallState({...clear, tick:clear.tick + 1}, 0, clear), undefined)
})

test('a lethal duel never promises a respawn to the defeated player', () => {
  const game = new Battle(0)
  const before = unpack(pack(game))
  game.heroes[0].hp = 0
  game.advance()
  const after = unpack(pack(game)), state = fallState(after, 0, before)!
  assert.equal(state.kind, 'final')
  assert.equal(fallText(state, after, 0)[1], '')
  assert.equal(fallState(after, 1, before), undefined)
})

test('Eternal Crown rebirth still explains a death even with no zero-HP frame', () => {
  const game = new Battle(40, 1, {...scenario(), opening:undefined}, true)
  const b = game.basin!, dead = b.journey!.unliving, town = b.frontier!.towns[0]
  town.owner = 0
  dead.view.bells.push({state:'bound',town:0,x:town.x,y:town.y,id:100,level:1,at:0,known:true,bones:0,souls:0})
  dead.crown.take(game.heroes[0])
  dead.crown.view.stage = 5
  const before = solo(game)
  game.heroes[0].hp = 0
  game.advance()
  const after = solo(game), state = fallState(after, 0, before)!
  assert.equal(state.kind, 'reborn')
  assert.equal(fallText(state, after, 0)[1], say('Reborn at the bell', '已在丧钟旁重生'))
})

test('the mountain expedition owns its death card, with no field overlay or respawn timer', () => {
  const game = new Battle(40, 1, scenario(), true), b = game.basin!
  deployTrial(game, 'skadi')
  assert.ok(passOrder(b, 'prepare') && passOrder(b, 'field'))
  const before = solo(game)
  b.journey!.pass!.expedition!.hero.hp = 0
  game.advance()
  const after = solo(game), pass = after.basin!.journey!.pass!
  assert.equal(fallState(after, 0, before), undefined)
  const card = passCard(after, pass)
  assert.ok(card.includes(say('You died', '你已阵亡')))
  assert.ok(card.includes('data-pass="return"'))
})
