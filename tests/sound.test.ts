import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { Sound } from '../src/sound'

function setup(t: TestContext) {
  const contexts: Device[] = []
  class Device {
    state = 'suspended'
    sampleRate = 8
    gain = { value: 0, setTargetAtTime(level: number) { this.value = level } }
    sinkId?: { type: 'none' }
    constructor(options: { sinkId?: { type: 'none' } }) {
      this.sinkId = options.sinkId
      contexts.push(this)
    }
    createGain() { return { gain: this.gain, connect() {} } }
    createBuffer() { return { getChannelData: () => new Float32Array(this.sampleRate) } }
    async suspend() { this.state = 'suspended' }
    async resume() { this.state = 'running' }
    async close() { this.state = 'closed' }
  }
  const browser = { AudioContext: Device }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { value: browser, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  return { sound: new Sound(), browser, Device, contexts }
}

test('Keep the first gesture synchronous and the clock paused until the default output connects', async t => {
  const { sound, browser, Device, contexts } = setup(t)
  let connect!: () => void
  const output = new Promise<void>(resolve => { connect = resolve })
  const requested: string[] = []
  browser.AudioContext = class extends Device {
    state = 'running'
    setSinkId(id: string) { requested.push(id); return output }
  }
  assert.equal(contexts.length, 0)
  sound.unlock()
  assert.equal(contexts[0].sinkId?.type, 'none')
  assert.equal(contexts[0].state, 'suspended')
  sound.unlock()
  await Promise.resolve()
  assert.deepEqual(requested, [''])
  assert.equal(contexts[0].state, 'suspended')
  sound.enabled = false
  connect()
  await output
  assert.equal(contexts[0].gain.value, 0)
  assert.equal(contexts[0].state, 'running')
  sound.enabled = true
  sound.reset()
  sound.unlock()
  assert.equal(contexts[0].gain.value, 0.42)
  assert.equal(contexts.length, 1)
})

test('Muted startup opens no device and browsers without sink selection resume during the gesture', t => {
  const { sound, contexts } = setup(t)
  sound.enabled = false
  sound.unlock()
  assert.equal(contexts.length, 0)
  sound.enabled = true
  sound.unlock()
  assert.equal(contexts[0].sinkId, undefined)
  assert.equal(contexts[0].state, 'running')
  contexts[0].state = 'suspended'
  sound.unlock()
  assert.equal(contexts[0].state, 'running')
  assert.equal(contexts.length, 1)
})

test('Rejected output selection closes the silent context and falls back on the next gesture', async t => {
  const { sound, browser, Device, contexts } = setup(t)
  browser.AudioContext = class extends Device {
    async setSinkId() { throw Error('unavailable') }
  }
  sound.unlock()
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(contexts[0].state, 'closed')
  sound.unlock()
  assert.equal(contexts[1].sinkId, undefined)
  assert.equal(contexts[1].state, 'running')
})

test('Device creation failure leaves the game usable and the next gesture can recover', t => {
  const { sound, browser, Device, contexts } = setup(t)
  browser.AudioContext = class extends Device {
    createGain(): never { throw Error('unavailable') }
  }
  sound.unlock()
  sound.click()
  assert.equal(contexts[0].state, 'closed')
  browser.AudioContext = Device
  sound.unlock()
  assert.equal(contexts[1].state, 'running')
})

test('Missing Web Audio or a blocked constructor does not interrupt the first click', t => {
  const { sound, browser, contexts } = setup(t)
  Reflect.deleteProperty(browser, 'AudioContext')
  sound.unlock()
  sound.click()
  Reflect.set(browser, 'AudioContext', class {
    constructor() { throw Error('blocked') }
  })
  sound.unlock()
  sound.click()
  assert.equal(contexts.length, 0)
})
