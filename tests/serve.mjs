import { PeerServer } from 'peer'
import { createServer } from 'vite'

// Loopback game and signaling only. No public broker, STUN or TURN.
// Playwright uses the default. npm run local uses a separate pair of ports.
const host = '127.0.0.1'
const port = Number(process.argv[2] ?? 4252)
if (!Number.isInteger(port) || port <= 1024 || port >= 65535) throw Error('Expected a port from 1025 to 65534')
process.env.VITE_SIGNAL_URL = 'http://' + host + ':' + (port + 1) + '/'
PeerServer({ host, port: port + 1, path: '/' })
const server = await createServer({
  server: { host, port, strictPort: true, hmr: false, watch: null },
})
await server.listen()
console.log('Commander Sim  http://' + host + ':' + port + '/  ·  Local rooms only')
