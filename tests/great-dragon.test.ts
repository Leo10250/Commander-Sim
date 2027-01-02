import assert from 'node:assert/strict'
import test from 'node:test'
import { dragon } from '../src/view/greatDragon'
import { wingMuzzle } from '../src/view/dragonPose'

test('Both guard saddles emit fire from the mirrored jaw at the rounded sprite origin', () => {
  for (const scale of [1.33,1.52]) for (const flip of [-1,1]) {
    const p = wingMuzzle({x:225.51,y:153.1},flip,1,{scale,height:11.9,tilt:0})
    assert.deepEqual(p, {x:226 + flip*(95-52)*scale, y:141 + (44-72)*scale})
  }
})

test('Flight, breath and fallen dragon portraits fit their tiles and share stable attachment points', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const document = {
    createElement() {
      return {
        width: 0, height: 0, seat: '', jaw: '',
        getContext() {
          const canvas = this
          return {
            canvas, fillStyle: '',
            fillRect(x: number, y: number, w: number, h: number) {
              if (x < 0 || y < 0 || x + w > canvas.width || y + h > canvas.height)
                assert.fail(`Clipped dragon pixel at (${x}, ${y})`)
              // Origin (52, 72), saddle (-3, -24), breath (43, -28).
              if (x <= 49 && 49 < x+w && y <= 48 && 48 < y+h) canvas.seat = this.fillStyle
              if (x <= 95 && 95 < x+w && y <= 44 && 44 < y+h) canvas.jaw = this.fillStyle
            },
          }
        },
      }
    },
  }
  Object.defineProperty(globalThis, 'document', {value: document, configurable: true})
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original)
    else Reflect.deleteProperty(globalThis, 'document')
  })

  const poses = new Set<HTMLCanvasElement>()
  for (let i = 0; i < 36; i++) {
    const frame = i / 3
    for (const [friendly, young, seat] of [
      [true,false,undefined], [false,false,undefined], [true,true,undefined],
      [true,false,0], [true,false,1], [true,true,0], [true,true,1],
    ] as const) {
      if ((!friendly || young) && i % 3) continue
      const draw = (open: boolean) => {
        const tile = dragon(friendly,frame,open,false,young,seat)
        assert.equal(tile, dragon(friendly,frame + 12,open,false,young,seat))
        assert.ok(!poses.has(tile))
        poses.add(tile)
        return tile as unknown as ReturnType<typeof document.createElement>
      }
      const idle = draw(false), attack = draw(true)
      assert.ok(idle.seat && attack.seat)
      assert.ok(attack.jaw)
      assert.notEqual(idle.jaw, attack.jaw)
    }
  }
  const fallen = dragon(false,0,false,true)
  assert.ok(!poses.has(fallen))
  assert.equal(fallen, dragon(false,11,false,true))
  for (const seat of [0,1] as const) {
    assert.equal(fallen,dragon(false,0,false,true,false,seat))
    assert.equal(dragon(false,0,false),dragon(false,0,false,false,false,seat))
    const down=dragon(true,0,false,true,false,seat)
    assert.ok(!poses.has(down) && down!==fallen)
    poses.add(down)
  }
})
