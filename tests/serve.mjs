import { PeerServer } from 'peer'
import { createServer } from 'vite'

// No external signaling, STUN, or TURN requests in the local test suite.
process.env.VITE_SIGNAL_URL = 'http://127.0.0.1:4253/'
PeerServer({ host:'127.0.0.1', port:4253, path:'/' })
const server = await createServer({ server:{ host:'127.0.0.1', port:4252, strictPort:true, hmr:false, watch:null } })
await server.listen()
