import assert from 'node:assert/strict'
import test from 'node:test'
import { oval, random, rect, type FillBrush } from '../src/view/art'
import { paintGround } from '../src/view/terrainPixels'

function surface(failure?: 'allocate' | 'upload' | 'missing') {
  const width = 24, height = 5
  const calls: [string, number, number, number, number][] = []
  const uploads: Uint8ClampedArray[] = []
  const target = {
    canvas: { width, height },
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push([this.fillStyle, x, y, w, h])
    },
    createImageData: failure === 'missing' ? undefined : (w: number, h: number) => {
      if (failure === 'allocate') throw new RangeError()
      return { data: new Uint8ClampedArray(w * h * 4) }
    },
    putImageData(image: ImageData, x: number, y: number) {
      if (failure === 'upload') throw new Error('no upload')
      assert.deepEqual([x, y], [0, 0])
      uploads.push(image.data)
    },
  }
  const pixel = (x: number, y: number) => {
    const start = (y * width + x) * 4
    return [...uploads[0].slice(start, start + 4)]
  }
  return { target: target as unknown as CanvasRenderingContext2D, calls, uploads, pixel }
}

test('terrain spans clip to the canvas, preserve RGBA and upload one image', () => {
  const { target, calls, uploads, pixel } = surface()
  paintGround(target, '#112233', g => {
    rect(g, '#ABCDEF', -5, -1, 40, 2)
    rect(g, '#4080FF', 25, 6, -3, -3)
    rect(g, '#19393463', 1, 1, 4, 1)
    rect(g, '#3b572c77', 2, 1, 2, 1)
    oval(g, '#ef0001', 0, 4, 2, 1)
    rect(g, '#ffffff00', 0, 0, 24, 5)
  })
  assert.equal(calls.length, 0)
  assert.equal(uploads.length, 1)
  assert.equal(uploads[0].length, 24 * 5 * 4)
  assert.deepEqual(pixel(0, 0), [171, 205, 239, 255])
  assert.deepEqual(pixel(23, 0), [171, 205, 239, 255])
  assert.deepEqual(pixel(0, 1), [17, 34, 51, 255])
  assert.deepEqual(pixel(1, 1), [20, 43, 51, 255])
  assert.deepEqual(pixel(2, 1), [38, 64, 48, 255])
  assert.deepEqual(pixel(23, 2), [17, 34, 51, 255])
  assert.deepEqual(pixel(23, 4), [64, 128, 255, 255])
  assert.deepEqual(pixel(2, 4), [239, 0, 1, 255])
})

test('missing or failed image data replays the same seed and leaves the fence stream intact', () => {
  const draw = (g: FillBrush) => {
    const r = random(351)
    rect(g, '#aabbcc', r() * 20, r() * 4, 1, 1)
    return r
  }
  const reference = surface()
  const next = paintGround(reference.target, '#102030', draw)()
  for (const failure of ['allocate', 'upload', 'missing'] as const) {
    const { target, calls, uploads } = surface(failure)
    assert.equal(paintGround(target, '#102030', draw)(), next)
    assert.equal(uploads.length, 0)
    const r = random(351)
    assert.deepEqual(calls, [
      ['#102030', 0, 0, 24, 5],
      ['#aabbcc', Math.round(r() * 20), Math.round(r() * 4), 1, 1],
    ])
  }
})

test('transparent backgrounds and non-hex styles retain native canvas compositing', () => {
  for (const [base, ink] of [['#00112280', '#ff00ff'], ['#001122', 'red']]) {
    const { target, calls, uploads } = surface()
    paintGround(target, base, g => rect(g, ink, 1, 1, 1, 1))
    assert.equal(uploads.length, 0)
    assert.deepEqual(calls, [[base, 0, 0, 24, 5], [ink, 1, 1, 1, 1]])
  }
})
