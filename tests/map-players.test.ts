import assert from 'node:assert/strict'
import test from 'node:test'
import { FIELD, type Frame, type Side } from '../src/game/model'
import { armyColor, armyPips, cartPins, chartPartner, chartTownColor, otherPin, roadColor, townPin } from '../src/view/mapPlayers'

const blue = '#2874ff', yellow = '#ffe42b'
const actor = (x: number) => ({ x, y: 1000, hp: 50 })

function frame(seat: Side, mode: 'war' | 'peace' | 'shared') {
  const other = seat ? 0 : 1
  const town = (id: number) => ({ id, x: 1050 + 50 * id, y: 1000, owner: 0 })
  return {
    outcome: null, tick: 1, visiting: seat === 1,
    heroes: [actor(1000), actor(1300)], partner: actor(1150),
    armies: [[actor(1000), actor(1150)], [actor(1300)]],
    basin: {
      teams: [{}, {}], sites: [], buildings: [],
      journey: {
        founded: false, discoveries: [], company: [seat], partnerCompany: [other],
        realms: mode === 'shared' ? undefined : {
          mode, captain: seat, otherTowns: [other, other + 2], otherPosts: [], otherWild: [],
        },
        pass: { road: { phase: 'home', path: [actor(1200), actor(1400)], progress: 50, length: 200, convoy: { owner: 1 } } },
      },
      frontier: {
        towns: [town(0), town(1), town(2), town(3)],
        wagons: [{ ...actor(1110), requestedBy: 0, load: 1, cargo: 'steel' },
          { ...actor(9000), requestedBy: 1, load: 1, cargo: 'steel' }],
      },
    },
  } as unknown as Frame
}

function brush() {
  const colors: string[] = []
  const positions: number[] = []
  const g = {
    fillStyle: '', fillRect() { colors.push(this.fillStyle) },
    save() {}, restore() {}, translate(x:number) { positions.push(x) }, rotate() {}, strokeRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  }
  return { g: g as unknown as CanvasRenderingContext2D, colors, positions }
}

for (const mode of ['war', 'peace', 'shared'] as const) {
  test(`both ${mode} charts keep captain dyes on soldiers, towns, roads and carts`, () => {
    for (const seat of [0, 1] as const) {
      const f = frame(seat, mode)
      const { g, colors } = brush()
      assert.equal(armyColor(f, 0), seat ? yellow : blue)
      armyPips(g, f, 0, 0, FIELD.width, FIELD.height, true)
      armyPips(g, f, 0, 1, FIELD.width, FIELD.height, true)
      assert.deepEqual(colors, [blue, yellow, '#ff735d'])
      otherPin(g, f, {x:1,y:2}, {x:64,y:90})
      assert.equal(colors[3], seat ? blue : yellow)
      const [a, b, c, d] = f.basin!.frontier!.towns
      if (mode === 'shared') {
        townPin(g, f, a, 12, 12, 4)
        assert.deepEqual(colors.slice(-2), [blue, yellow])
      } else {
        assert.equal(chartTownColor(f, a), blue)
        assert.equal(chartTownColor(f, b), yellow)
        assert.equal(roadColor(f, a, c, 'neutral'), blue)
        assert.equal(roadColor(f, b, d, 'neutral'), yellow)
        assert.equal(roadColor(f, a, b, 'neutral'), 'neutral')
      }
      colors.length = 0
      cartPins(g, f, 352, 184, 'trade', () => 'cargo')
      assert.deepEqual(colors.filter(c => [blue, yellow, 'cargo'].includes(c)), [blue, 'cargo', yellow])
    }
  })
}

test('the partner diamond stays visible when both captains stand on the same flag', () => {
  const f = frame(1, 'shared')
  const { g, positions, colors } = brush()
  otherPin(g, f, {x:60,y:40}, {x:60,y:40})
  assert.ok(Math.abs(positions[0]-60) >= 20)
  assert.equal(colors[0], blue)
})

test('war charts hide the other commander and army beyond sight and withhold current flag colours', () => {
  const f = frame(0, 'war')
  f.partner!.x = f.armies[0][1].x = 9000
  const town = f.basin!.frontier!.towns[1]
  town.x = 9000
  const { g, colors } = brush()
  assert.equal(chartPartner(f), undefined)
  armyPips(g, f, 0, 0, 352, 184, true)
  assert.deepEqual(colors, [blue])
  assert.equal(chartTownColor(f, town), '#9db6c0')
  f.basin!.journey!.realms!.otherTowns.length = 0
  assert.equal(chartTownColor(f, town), '#9db6c0')
})
