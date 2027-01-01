import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { landmarks } from '../src/game/landscape'
import { TILT } from '../src/game/model'
import { pack, unpackSolo } from '../src/game/wire'
import type { FieldAction } from '../src/view/fieldActions'
import { nearbyWork } from '../src/view/nearbyWork'
import { rememberTarget, roadTarget } from '../src/view/roadTarget'
import { reachMarks, targetMark } from '../src/view/targetMarks'

function drawing() {
  const rectangles: number[][] = [], arcs: number[][] = [], opacity: number[] = []
  const state: number[] = []
  const pen = {
    globalAlpha: 1,
    save() { state.push(pen.globalAlpha) },
    restore() { pen.globalAlpha = state.pop()! },
    beginPath() {}, moveTo() {}, stroke() { opacity.push(pen.globalAlpha) },
    fillRect(...r: number[]) { rectangles.push(r) },
    ellipse(...p: number[]) { arcs.push(p) },
  }
  return {g: pen as unknown as CanvasRenderingContext2D, rectangles, arcs, opacity, state}
}

test('Selection leaves the centre clear and stays still with reduced motion at any zoom', () => {
  const render = (width: number, tick: number, quiet: boolean) => {
    const {g, rectangles, arcs, opacity, state} = drawing()
    targetMark(g, 300.3, 179.9, width, tick, quiet)
    assert.equal(state.length, 0)
    assert.equal(g.globalAlpha, 1)
    assert.equal(arcs.length, 1)
    assert.ok(arcs[0][2] < 75 && arcs[0][6] - arcs[0][5] < Math.PI)
    assert.ok(rectangles.length > 0)
    for (const [x,y,w,h] of rectangles) {
      assert.ok([x,y,w,h].every(Number.isInteger))
      assert.ok(Math.min(Math.abs(x-300),Math.abs(x+w-300)) >= 8)
    }
    return {rectangles, arcs, opacity}
  }
  for (const width of [6, 36, 240]) {
    assert.deepEqual(render(width, 0, true), render(width, 40, true))
    assert.notDeepEqual(render(width, 0, false).opacity, render(width, 40, false).opacity)
  }
})

test('Interaction ticks keep the true projected radius regardless of marker size', () => {
  for (const radius of [28, 116, 405]) {
    const {g, arcs, rectangles} = drawing()
    reachMarks(g, {x: 230, y: 120}, radius, '#ffdf88')
    assert.equal(arcs.length, 4)
    assert.equal(rectangles.length, 0)
    for (const arc of arcs) {
      assert.deepEqual(arc.slice(0,4), [230,120,radius,radius*TILT])
      assert.ok((arc[6]-arc[5])*radius <= 20.001)
    }
  }
})

test('The F marker uses the chosen resource and disappears with the prompt or sight', () => {
  const game = new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  const tree = landmarks().find(p=>p.kind==='tree')!
  Object.assign(game.heroes[0], {x:tree.x-tree.r-22, y:tree.y})
  game.basin!.survey[0].refresh(game.basin!,0)
  const f = unpackSolo(pack(game)), actions: FieldAction[] = []
  nearbyWork(f, actions, 'extract/'+tree.id)
  const action = actions.find(a=>a.id==='extract/'+tree.id)!
  assert.ok(action)
  rememberTarget(f,action)
  assert.equal(roadTarget(f),tree)
  assert.equal(roadTarget({...f,basin:{...f.basin!}}),tree)
  assert.equal(roadTarget(unpackSolo(pack(game))),undefined)
  rememberTarget(f)
  assert.equal(roadTarget(f),undefined)
  rememberTarget(f,{...action,spot:{x:-100,y:-100}})
  assert.equal(roadTarget(f),undefined)
})

test('A displayed notice marks its town only when visible and yields to the F choice', () => {
  const game = new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  const place = game.basin!.frontier!.towns[0]
  Object.assign(game.heroes[0], {x:place.x-45, y:place.y})
  const f = unpackSolo(pack(game)), town = f.basin!.frontier!.towns[0]
  const notice = {kind:'townGrowth' as const, id:1, at:f.tick, town:0, rank:2}
  rememberTarget(f,undefined,notice)
  assert.equal(roadTarget(f),town)
  const spot = {x:town.x+25, y:town.y+42}
  rememberTarget(f,{id:'test',label:'test',spot},notice)
  assert.equal(roadTarget(f),spot)
  rememberTarget(f,undefined,{...notice,town:999})
  assert.equal(roadTarget(f),undefined)
})
