import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { spawn } from '../src/game/heroControl'
import { deathLabel, deathMark, deathPin } from '../src/view/deathMark'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { dist2, FIELD, SIDES, STEP, type Vec } from '../src/game/model'
import { pack, packSeats, unpack, unpackExpedition } from '../src/game/wire'

const scenario = (): Scenario => ({
  seed: 351, growth: true, adventure: true, opening: true, plans: [defaultPlan(), defaultPlan()],
})
const position = ({ x, y }: Vec) => ({ x, y })

test('the last death survives revival and a save, is replaced on death and clears on return or restart', async () => {
  const s = scenario(), game = new Battle(40, 1, s, true)
  const save = new CampaignSave(game, s)
  const h = game.heroes[0], first = position(h)
  h.hp = 0
  game.advance()
  assert.deepEqual(h.lastDeath, first)
  assert.ok(h.back > 0)
  h.back = STEP
  game.advance()
  game.advance()
  assert.ok(h.hp && dist2(h, first) > 60 ** 2)
  assert.deepEqual(h.lastDeath, first)
  const second = position(h)
  h.hp = 0
  game.advance()
  assert.deepEqual(h.lastDeath, second)
  const restored = (await CampaignSave.read(await save.write({ intel: {}, feed: {} }))).save.battle
  const hero = restored.heroes[0]
  assert.deepEqual(hero.lastDeath, second)
  hero.back = STEP
  restored.advance()
  restored.advance()
  assert.deepEqual(hero.lastDeath, second)
  Object.assign(hero, second)
  restored.advance()
  assert.equal(hero.lastDeath, undefined)
  assert.equal(new Battle(40, 2, s, true).heroes[0].lastDeath, undefined)
})

test('two allied captains see only their own death site, even on a simultaneous defeat', () => {
  const game = new Battle(40, 1, { ...scenario(), expedition: true }, true)
  const sites = SIDES.map(i => position(game.captain(i)))
  for (const i of SIDES) game.captain(i).hp = 0
  game.advance()
  for (const i of SIDES) {
    const view = game.asCaptain(i, () => unpackExpedition(pack(game)))
    const mark = view.heroes[0].lastDeath
    assert.ok(mark && dist2(mark, sites[i]) < 0.001 ** 2)
    assert.equal(view.partner?.lastDeath, undefined)
  }
  assert.notDeepEqual(sites[0], sites[1])
  assert.deepEqual(game.partner!.lastDeath, sites[1])
})

test('losing a borrowed soldier keeps the original site and paired snapshots hide the enemy marker', () => {
  const game = new Battle(40)
  const sites = game.heroes.map(position)
  for (const h of game.heroes) h.hp = 0
  game.advance()
  const h = game.heroes[0]
  assert.ok(h.back && h.hp && h.slot >= 0)
  h.hp = 0
  game.advance()
  assert.deepEqual(h.lastDeath, sites[0])
  const frames = packSeats(game).map(unpack)
  for (const i of SIDES) {
    assert.deepEqual(frames[i].heroes[i].lastDeath, sites[i])
    assert.equal(frames[i].heroes[1 - i].lastDeath, undefined)
  }
  h.lastDeath = { x: FIELD.width + 1, y: 100 }
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

test('a cooperative revival avoids an enemy at the usual landing while staying beside the ally', () => {
  const game = new Battle(40, 1, { ...scenario(), expedition: true }, true)
  const host = game.heroes[0], guest = game.partner!, enemy = game.heroes[1]
  guest.hp = 0
  game.advance()
  guest.back = STEP
  Object.assign(enemy, { x: host.x, y: host.y - 130 })
  assert.ok(!game.basin!.supply.clear(0, { x: host.x, y: host.y + 34 }))
  game.advance()
  assert.ok(guest.hp && guest.invuln && dist2(guest, host) < 120 ** 2)
  assert.ok(dist2(guest, enemy) >= 200 ** 2)
})

test('the bearing clears HUD panels and is replaced with a grounded skull once in sight', () => {
  const positions: Vec[] = [], labels: string[] = [], rotations: number[] = []
  const g = {
    canvas: { width: 352, height: 184 },
    translate(x: number, y: number) { positions.push({ x, y }) },
    measureText(text: string) { return { width: text.length * 8 } },
    fillText(text: string) { labels.push(text) },
    rotate(a: number) { rotations.push(a) },
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    fill() {}, stroke() {}, fillRect() {},
  } as unknown as CanvasRenderingContext2D
  const h = spawn(0, false)
  Object.assign(h, { x: 400, y: 300, lastDeath: { x: 1400, y: 300 } })
  const panel = { left: 640, right: 800, top: 100, bottom: 400 } as DOMRectReadOnly
  deathMark(g, h, 0, 0, 1, 800, 600, [panel])
  assert.ok(positions[0].x > h.x && positions[0].x < panel.left - 60)
  assert.equal(labels[0], deathLabel() + ' · 100')
  assert.deepEqual(rotations, [0])
  h.lastDeath = { x: 520, y: 300 }
  deathMark(g, h, 0, 0, 1, 800, 600, [panel])
  assert.deepEqual(positions[1], { x: 520, y: 227 })
  assert.equal(labels[1], deathLabel())
  assert.equal(rotations.length, 1)
  deathPin(g, 100, 6, { x: 100, y: 28 })
  assert.ok(positions[2].y >= 10 && Math.abs(positions[2].x - 100) >= 21)
  // On a 2x canvas there is no room below the keep. Avoid both the
  // town and the commander above it without clipping the skull.
  const keep = { x: 100, y: 50 }
  const pin = deathPin(g, keep.x, keep.y, { x: 100, y: 16 }, keep, 2)
  assert.deepEqual(pin, positions[3])
  assert.ok(Math.abs(pin.x - keep.x) >= 22 && pin.y <= 82)
})
