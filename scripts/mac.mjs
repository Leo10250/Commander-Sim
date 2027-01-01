import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { parentPort, Worker, workerData } from 'node:worker_threads'
import { licenseNotices } from './notices.mjs'

export function macHost(mode, adapters) {
  if (mode === 'local') return '127.0.0.1'
  if (mode !== 'lan') throw Error('请选择本机或局域网模式。')
  // macOS names its Wi-Fi and wired Ethernet interfaces en0, en1, ...
  const adapter = adapters.find(a => /^en\d+$/.test(a.name))
  if (!adapter) throw Error('没有可用的局域网地址。请连接家庭 Wi-Fi，或选择 1 在本机试玩。')
  return adapter.address
}

export async function startMacRoom(host, firstPort, automatic, listen) {
  for (let port = firstPort; port <= 65535; port++) {
    try {
      // Probe occupied ports cheaply. Each PeerServer instance starts timers,
      // even if its listen fails. Also retry a race at the real bind below.
      const probe = createServer(socket => socket.destroy())
      probe.listen(port, host)
      await once(probe, 'listening')
      probe.close()
      const app = await listen(host, port)
      if (port !== firstPort) console.log(`端口 ${firstPort} 已占用，已自动改用 ${port}。`)
      return { app, port }
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw Error('无法使用该地址，请检查网络。' + error.message)
      if (!automatic) throw Error(`端口 ${port} 已占用。去掉 --port 参数即可自动选择空闲端口。`)
    }
  }
  throw Error('没有空闲端口，请稍后重试。')
}

export async function macClient(mode) {
  console.log('正在构建当前版本，请稍候…')
  // Release Vite's compilation graph as soon as the game is ready.
  const builder = new Worker(new URL(import.meta.url), { workerData: { macBuild: mode } })
  const [files] = await once(builder, 'message')
  await builder.terminate()
  // Structured cloning turns each Buffer into a Uint8Array.
  for (const [name, data] of files) files.set(name, Buffer.from(data.buffer, data.byteOffset, data.byteLength))
  return files
}

if (workerData?.macBuild) {
  const { build } = await import('vite')
  const { output } = await build({
    // Only the loopback version includes campaign checkpoints.
    ...(workerData.macBuild === 'local' ? { mode: 'war' } : {}),
    logLevel: 'error', envFile: false, configLoader: 'runner',
    define: { 'import.meta.env.VITE_SIGNAL_URL': 'undefined' },
    // Each launcher owns its complete client. No common output directory,
    // stale files from earlier builds, or public directory served wholesale.
    build: { write: false, copyPublicDir: false },
  })
  const files = new Map([
    ['/alder.png', readFileSync('public/alder.png')],
    ['/crest.svg', readFileSync('public/crest.svg')],
    ...['manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','icon-maskable.png']
      .map(name => ['/' + name, readFileSync('public/' + name)]),
    ['/THIRD-PARTY-NOTICES.txt', Buffer.from(licenseNotices())],
  ])
  for (const asset of output) {
    const name = asset.fileName
    if (['index.html','sw.js','release.json'].includes(name) || (name.startsWith('assets/') && !name.endsWith('.map'))) {
      files.set('/' + name, Buffer.from(asset.type === 'chunk' ? asset.code : asset.source))
    }
  }
  parentPort.postMessage(files)
}

export function macReady(host, port, open) {
  const local = host === '127.0.0.1'
  const url = 'http://' + host + ':' + port + '/'
  console.log('\n' + (local ? '本机试玩，仅限这台 Mac' : '两台电脑连同一 Wi-Fi，打开同一个网址') + '  ' + url)
  if (!local) console.log('把上面的网址发给队友。Windows 电脑也只需用浏览器打开，无需安装游戏。')
  console.log('房主选「未知世界双人合作」，队友选「加入房间」并输入房间码。')
  console.log('队友点「准备」，房主点「一起出发」。保留终端和房主页面，按 Ctrl+C 停止。')
  if (open) {
    // Distinct URLs let the browser open two independent tabs in local mode.
    execFile('/usr/bin/open', local ? [url, url + 'index.html'] : [url], error => {
      if (error) console.error('未能打开浏览器，请手动打开上方网址。')
    })
  }
}
