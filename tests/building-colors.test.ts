import assert from 'node:assert/strict'
import test from 'node:test'
import { WORKSHOPS } from '../src/game/content'
import type { FrontierTown } from '../src/game/frontier'
import { colors } from '../src/view/art'
import { frontierArt, townMemory } from '../src/view/frontierArt'
import { playerColor } from '../src/view/playerColors'
import { illustration } from '../src/view/scenery'
import { drapery } from '../src/view/townFlags'

// Inspect the underlying sheet without the flag layer. The correct flag
// used to fly over the previous owner's roofs after a capture.
class Sheet {
  fillStyle = ''
  paints = new Set<string>()
  get canvas() { return this }
  getContext() { return this }
  fillRect() { this.paints.add(this.fillStyle) }
  translate() {} scale() {} save() {} restore() {}
}
const paints = (sheet:HTMLCanvasElement) => (sheet as unknown as Sheet).paints
const blue = [colors[0], playerColor(0).base, drapery(0).base, '#22428c', '#25568f', '#4269dc',
  '#395dc7', '#5199e4', '#3a8fdb', '#167acc']

test('Towns and enchanted workshops keep the owner’s colours under every roof style', t => {
  const old = Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>new Sheet()}})
  t.after(() => {
    if(old) Object.defineProperty(globalThis,'document',old)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const host = {dye:playerColor(0),shared:false,design:undefined,rival:false}
  const guest = {...host,dye:playerColor(1)}
  for (const culture of ['orchard','forge','raider','orc'] as const) {
    const town = {id:0,site:-1,x:0,y:0,culture,owner:0,rank:3} as FrontierTown
    for (const oath of [undefined,'pike','wolfRider'] as const) {
      const own = frontierArt(town,0,true,oath,host)
      const other = frontierArt(town,0,true,oath,guest)
      const both = frontierArt(town,0,true,oath,{...host,shared:true})
      assert.ok(paints(own).has(drapery(0).base))
      assert.ok(paints(other).has(drapery(1).base))
      assert.ok(!blue.some(c=>paints(other).has(c)))
      assert.ok(paints(both).has(drapery(0).base) && paints(both).has(drapery(1).base))
      assert.equal(frontierArt(town,0,true,oath,host),own)
    }
    const enemy = frontierArt({...town,owner:1},0,true)
    assert.ok(paints(enemy).has(colors[1]))
    assert.ok(!blue.some(c=>paints(enemy).has(c) || paints(townMemory(town)).has(c)))
    if (culture==='forge') assert.ok(paints(enemy).has('#279aab'), 'keep the water race')
  }
  for (const k of ['capital','citadel','keep',...WORKSHOPS] as const)
    for (const legend of ['storm','frost',undefined] as const)
      for (const owner of [-1,0,1]) {
        const sheet = illustration(k,owner,3,'arcane',legend,owner===0?guest.dye:undefined)
        for (const c of blue) assert.ok(!paints(sheet).has(c), [k,legend,owner,c].join('/'))
      }
})
