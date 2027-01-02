import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import test from 'node:test'

const { macHost, startMacRoom } = await import(new URL('../scripts/mac.mjs', import.meta.url).href)
const loopback = '127.0.0.1'

async function bind(host: string, port: number) {
  const server = createServer()
  server.listen(port, host)
  await once(server, 'listening')
  return server
}

test('Mac LAN needs a physical adapter and never falls back to a loopback or VPN address', () => {
  const vpn = { name: 'utun0', address: '10.20.0.1' }
  const wifi = { name: 'en0', address: '192.168.0.42' }
  assert.equal(macHost('local', [wifi]), loopback)
  assert.equal(macHost('lan', [vpn, wifi]), wifi.address)
  assert.throws(() => macHost('lan', [vpn]), /Wi-Fi/)
  assert.throws(() => macHost('lan', []), /Wi-Fi/)
  assert.throws(() => macHost('public', [wifi]))
})

test('Mac automatic launches skip busy ports and recover if another process wins the bind', async t => {
  const messages: string[] = []
  t.mock.method(console, 'log', (message: string) => { messages.push(message) })
  const { app: existing, port: first } = await startMacRoom(loopback, 5487, true, bind)
  t.after(() => { existing.close() })
  await assert.rejects(startMacRoom(loopback, first, false, bind), new RegExp(first + ' 已占用'))

  let raced = 0
  const { app, port } = await startMacRoom(loopback, first, true, (host: string, candidate: number) => {
    if (!raced) {
      raced = candidate
      throw Object.assign(new Error('busy'), { code: 'EADDRINUSE' })
    }
    return bind(host, candidate)
  })
  t.after(() => { app.close() })
  assert.ok(raced > first && port > raced)
  assert.equal(app.address().port, port)
  assert.equal(existing.listening, true)
  assert.match(messages.at(-1) ?? '', new RegExp(first + '.*' + port))
})
