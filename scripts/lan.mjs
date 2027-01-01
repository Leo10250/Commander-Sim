import { existsSync, readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { extname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { PeerServer } from 'peer'
import { macClient, macHost, macReady, startMacRoom } from './mac.mjs'
import { writeNotices } from './notices.mjs'

function fail(message) {
  console.error('Commander Sim · ' + message)
  process.exit(1)
}

function settings() {
  const { values } = parseArgs({
    options: {
      host: { type: 'string' },
      port: { type: 'string' },
      'no-build': { type: 'boolean' },
      mac: { type: 'string' },
      'no-open': { type: 'boolean' },
    },
  })
  const port = Number(values.port ?? '4212')
  if (!Number.isInteger(port) || port < 1025 || port > 65535) fail('Choose a port from 1025 to 65535 with --port.')

  // Bind only one private interface. Prefer physical adapters over VPNs and VMs.
  const adapters = []
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    for (const { family, address, internal } of addresses ?? []) {
      if (family !== 'IPv4' || internal || !/^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(address)) continue
      const virtual = /virtual|vEthernet|docker|wsl|vmware|vpn|tun|tap|wireguard|warp|tailscale/i.test(name)
      adapters.push({ address, name, virtual })
    }
  }
  adapters.sort((a, b) => Number(a.virtual) - Number(b.virtual))
  const mac = values.mac
  if (mac === '') fail('请选择本机或局域网模式。')
  if (mac && values.host !== undefined) fail('Mac 启动器会自动选择地址，请移除 --host。')
  const host = mac ? macHost(mac, adapters) : values.host ?? adapters[0]?.address
  if (host !== '127.0.0.1' && !adapters.some(a => a.address === host)) {
    if (!adapters.length) fail('Connect to your home Wi-Fi or Ethernet and try again.')
    fail('Choose a private address with --host from ' + adapters.map(a => a.address).join(', '))
  }
  return {
    host, port, adapters, mac,
    automatic: values.port === undefined,
    open: process.stdin.isTTY && !values['no-open'],
    skipBuild: !mac && values['no-build'],
  }
}

function listen(host, port) {
  return new Promise((resolve, reject) => {
    const app = PeerServer({ host, port, path: '/rooms', corsOptions: { origin: false } }, () => {
      app.off('error', reject)
      app.on('error', error => console.warn('Room connection error', error.message))
      resolve(app)
    })
    // peer 1.0.2 reuses the client when a device resumes Wi-Fi before
    // its previous socket has closed. Only the first socket gets OPEN.
    // PeerJS needs that acknowledgement on every signaling connection.
    const sockets = new WeakMap()
    app.on('connection', client => {
      const socket = client.getSocket()
      const previous = sockets.get(client)
      sockets.set(client, socket)
      if (previous && previous !== socket) {
        client.setLastPing(Date.now())
        client.send({ type: 'OPEN' })
        previous.close()
      }
    })
    app.once('error', reject)
  })
}

async function start() {
  const { host, port, adapters, mac, automatic, open, skipBuild } = settings()
  // Bind the real room before building so simultaneous launches cannot collide.
  const room = mac ? await startMacRoom(host, port, automatic, listen) : { app: await listen(host, port), port }
  const { app } = room
  let index
  if (mac) {
    const files = await macClient(mac)
    index = files.get('/index.html')?.toString('utf8')
    files.delete('/index.html')
    app.get('*', (req, res, next) => {
      const file = files.get(req.path)
      if (!file) return next()
      res.type(extname(req.path)).send(file)
    })
  } else {
    if (!skipBuild) {
      const { build } = await import('vite')
      await build()
      writeNotices()
    }
    const file = resolve('dist/client/index.html')
    if (!existsSync(file)) fail('Run npm run lan without --no-build to build the game first.')
    index = readFileSync(file, 'utf8')
  }
  // Mark only pages served here. The same build can still use regular online rooms.
  const html = index?.replace('<head>', '<head><meta name="commander-lan" content="1">')
  if (!html?.includes('<meta name="commander-lan" content="1">')) fail('无法启用本地房间，请检查 index.html。')
  app.get(['/', '/index.html'], (_req, res) => res.set('Cache-Control', 'no-store').send(html))
  if (mac) return macReady(host, room.port, open)

  const root = resolve('dist/client')
  app.get('*', (req, res) => {
    res.sendFile(req.path, { root }, error => {
      if (error && !res.headersSent) res.sendStatus(error.statusCode ?? 404)
    })
  })
  console.log('\nCommander Sim · Open this address on both computers on your home network')
  console.log('http://' + host + ':' + port + '/')
  console.log('Keep this window and the host tab open. Press Ctrl+C to stop serving.')
  if (host !== '127.0.0.1') {
    for (const a of adapters) {
      if (a.address !== host) console.log('To use ' + a.name + ' instead, restart with npm run lan -- --host ' + a.address)
    }
  }
}

start().catch(error => fail(error.code === 'EADDRINUSE'
  ? 'Port ' + error.port + ' is busy. Try npm run lan -- --port 4312'
  : error.message))
