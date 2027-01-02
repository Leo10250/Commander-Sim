import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import type { Farm } from '../src/game/estateRules'
import type { Frame } from '../src/game/model'
import type { RoadRecord } from '../src/game/roadRecord'
import type { Project } from '../src/game/townWorks'
import type { Brush } from '../src/view/art'
import { buildingSprite } from '../src/view/estateArt'
import { firstTown } from '../src/view/firstTown'
import { playerColor } from '../src/view/playerColors'
import { buildingTrim, drapery } from '../src/view/townFlags'

// Record the real world layer separately from the cached sprite sheets.
function renderer(t: TestContext) {
  const document = {createElement: () => {
    const paints = new Set<string>()
    return {paints, getContext() {
      return {canvas:this, fillStyle:'', translate(){}, fillRect(){paints.add(this.fillStyle)}}
    }}
  }}
  for (const [key, value] of Object.entries({document, innerWidth:800, innerHeight:600})) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(() => {
      if (original) Object.defineProperty(globalThis,key,original)
      else Reflect.deleteProperty(globalThis,key)
    })
  }
  return (p: Project | Farm, tick: number, reports: RoadRecord[] = [], reduced = false,
    view: {owner?:number; captain?:number; other?:boolean; shared?:boolean} = {}) => {
    const images: {image:HTMLCanvasElement; args:number[]}[] = []
    const pixels: [string,number,number,number,number][] = []
    let depth = 0
    const g = {
      fillStyle:'', globalAlpha:1,
      save(){depth++}, restore(){depth--}, translate(){}, scale(){},
      drawImage(image:HTMLCanvasElement,...args:number[]){images.push({image,args})},
      fillRect(x:number,y:number,w:number,h:number){pixels.push([this.fillStyle,x,y,w,h])},
    }
    const opening = p.kind === 'farm' ? {works:[],estate:{farms:[p]}} : {works:[p]}
    const realms = view.captain === undefined ? undefined : {captain:view.captain,otherTowns:view.other?[0]:[]}
    const f = {tick,outcome:0,heroes:[{x:700,y:500}],basin:{
      frontier:{towns:[{id:0,x:100,y:100,owner:view.owner??0}]},
      journey:{opening,seat:0,reports,realms,company:view.shared||realms?[]:undefined},
    }} as unknown as Frame
    firstTown(g as unknown as Brush,f,pos=>pos,1,reduced)
    assert.equal(depth,0)
    return {images,pixels}
  }
}

const plot = {x:200,y:200,town:0,start:0,done:360}
test('Estate roofs, upgrade layers and pennants follow the town on either screen', t => {
  const draw = renderer(t)
  const farm: Farm = {...plot,kind:'farm',level:'farm',greens:0,eggs:0}
  const paint = (image:HTMLCanvasElement) => (image as HTMLCanvasElement & {paints:Set<string>}).paints
  for (const captain of [0,1]) {
    for (const holder of [0,1] as const) {
      const view = {captain,other:captain!==holder}
      const result = draw(farm,600,[],true,view)
      assert.ok(result.pixels.some(([c]) => c===playerColor(holder).base))
      assert.ok(!result.pixels.some(([c]) => c===playerColor(1-holder).base))
      assert.ok(paint(result.images[0].image).has(drapery(holder).base))
      const project: Project = {...plot,kind:'tower',level:'tower',job:{target:'volley',start:360,done:1080}}
      const upgrading = draw(project,660,[],true,view)
      for (const {image} of upgrading.images.slice(0,2)) {
        assert.ok(paint(image).has(drapery(holder).base))
        assert.ok(!paint(image).has(drapery(holder?0:1).base))
      }
    }
  }
  const shared = draw(farm,600,[],true,{shared:true})
  for (const seat of [0,1] as const) {
    assert.ok(shared.pixels.some(([c]) => c===playerColor(seat).base))
    assert.ok(paint(shared.images[0].image).has(seat?playerColor(1).base:drapery(0).base))
  }
  for (const owner of [-1,1]) {
    const lost = draw({...farm,paused:500},600,[],true,{owner})
    assert.ok(lost.pixels.some(([c]) => c===buildingTrim(owner).base))
    assert.ok(!lost.pixels.some(([c]) => c===playerColor(0).base))
    const roof = paint(lost.images[0].image)
    assert.ok(roof.has(buildingTrim(owner).base))
    assert.ok(!roof.has(drapery(0).base) && !roof.has('#296bce'))
  }
})

test('Construction raises the scaffold and replaces only completed rows. Paused work stays still.', t => {
  const draw = renderer(t)
  const p: Project = {...plot,kind:'tower',level:'tower',job:{target:'volley',start:360,done:1080}}
  const early = draw(p,400), late = draw(p,960)
  assert.equal(early.images[0].image,buildingSprite('tower','tower','pike',drapery(0)))
  assert.equal(early.images[1].image,buildingSprite('tower','volley','pike',drapery(0)))
  assert.ok(early.images[1].args[1] > late.images[1].args[1])
  assert.equal(late.images[0].args[3],late.images[1].args[1])
  assert.ok(late.images.length > early.images.length)
  assert.ok(late.images.slice(2).every(i=>i.image===early.images[2].image))
  p.job!.paused = 960
  assert.deepEqual(draw(p,980),draw(p,1550))
  const fresh: Project = {...plot,kind:'tower'}
  assert.ok(draw(fresh,330).images.length > draw(fresh,30).images.length)
  assert.equal(draw(fresh,360).images.length,1)
})

test('Only a recent, completed upgrade on this plot raises the pennant. Reduced motion keeps it still.', t => {
  const draw = renderer(t)
  const p: Project = {...plot,kind:'barracks',level:'muster'}
  const ready: RoadRecord = {kind:'upgrade',id:1,at:600,ready:true,target:'muster',town:0}
  const normal = draw(p,600)
  assert.notDeepEqual(draw(p,600,[ready]),normal)
  assert.deepEqual(draw(p,600,[{...ready,town:1}]),normal)
  assert.deepEqual(draw(p,600,[{...ready,ready:false}]),normal)
  assert.deepEqual(draw(p,600,[{...ready,target:'bastion'}]),normal)
  assert.deepEqual(draw(p,648,[ready]),draw(p,648))
  assert.deepEqual(draw(p,600,[ready],true),draw(p,648,[ready],true))
  const farm: Farm = {...plot,kind:'farm',greens:0,eggs:0,coop:{left:0,total:1200,yield:1}}
  const ripe = draw(farm,600)
  assert.deepEqual(ripe,draw(farm,606))
  assert.notDeepEqual(ripe,draw({...farm,coop:undefined},600))
})
