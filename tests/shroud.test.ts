import assert from 'node:assert/strict'
import test from 'node:test'
import type { Frame } from '../src/game/model'
import { COLS, ROWS, sight } from '../src/game/vision'
import { Shroud } from '../src/view/shroud'

// Emulate the canvas upload, including its clipping rectangle. Comparing
// only the backing ImageData would miss an omitted edge in a partial upload.
function surface() {
  let pixels: Uint8ClampedArray
  let uploads = 0
  const brush = {
    createImageData(width: number, height: number) {
      pixels = new Uint8ClampedArray(width * height * 4)
      return { width, height, data: pixels.slice() }
    },
    putImageData(image: ImageData, _dx: number, _dy: number, x = 0, y = 0, w = image.width, h = image.height) {
      uploads++
      for (let row = y; row < y + h; row++) {
        const start = (row * image.width + x) * 4
        pixels.set(image.data.subarray(start, start + w * 4), start)
      }
    },
  }
  return { getContext: () => brush, pixels: () => pixels, uploads: () => uploads }
}

test('partial shroud updates match full redraws pixel for pixel across distant and overlapping changes', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  let canvas = surface()
  Object.defineProperty(globalThis, 'document', { value: { createElement: () => canvas }, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  const live = canvas, shroud = new Shroud()
  const g = { save() {}, restore() {}, setTransform() {}, drawImage() {} } as unknown as CanvasRenderingContext2D
  const grid = new Uint8Array(COLS * ROWS)
  const draw = () => {
    const f = { outcome: null, basin: { teams: [{}], sites: [], buildings: [] }, heroes: [{ hp: 0 }], armies: [[]] } as unknown as Frame
    sight(f, 0).set(grid)
    shroud.draw(g, f, 0, 0, 0, 1, 1)
    return f
  }
  const compare = () => {
    const f = draw()
    canvas = surface()
    new Shroud().draw(g, f, 0, 0, 0, 1, 1)
    assert.deepEqual(live.pixels(), canvas.pixels())
  }
  draw()
  grid[0] = grid[grid.length - 1] = 2
  grid[COLS - 1] = grid[grid.length - COLS] = 1
  compare()
  const middle = Math.floor(grid.length / 2)
  grid[middle] = grid[middle + COLS] = 2
  grid[middle + 1] = 1
  compare()
  grid[0] = grid[middle] = 1
  grid[grid.length - 1] = 0
  grid[middle + 1] = 2
  compare()
  const count = live.uploads()
  const same = draw()
  shroud.draw(g, same, 0, 0, 0, 1, 1)
  assert.equal(live.uploads(), count)
})
