import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { act, stage } from './players'

// Set PLAY_URL to the printed address and PLAY_MAC to 1 (--local) or lan (--lan).
test('Mac launcher keeps both players and room signaling on one private origin', async ({ browser, context, baseURL }) => {
  const lan = process.env.PLAY_MAC === 'lan'
  test.skip(!lan && process.env.PLAY_MAC !== '1', 'Requires the Mac launcher')
  expect(process.env.PLAY_URL).toMatch(lan ? /^http:\/\/(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./ : /^http:\/\/127\.0\.0\.1:/)
  const origin = new URL(baseURL!)
  const outside: string[] = []
  const sockets: string[] = []
  // Separate browser storage for two computers, shared storage for two Mac tabs.
  const host = await context.newPage()
  const guest = lan ? await browser.newPage({ baseURL, locale: 'en-US' }) : await context.newPage()
  for (const client of new Set([host.context(), guest.context()])) {
    await client.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === origin.origin || !url.protocol.startsWith('http')) return route.continue()
      outside.push(url.origin)
      return route.abort()
    })
    await client.addInitScript(() => {
      const RTC = window.RTCPeerConnection
      window.RTCPeerConnection = class extends RTC {
        constructor(config?: RTCConfiguration) {
          super(config)
          document.body.dataset.ice = JSON.stringify(this.getConfiguration().iceServers ?? [])
        }
      }
    })
  }
  for (const page of [host, guest]) {
    page.on('websocket', socket => {
      const url = new URL(socket.url())
      sockets.push(url.origin + url.pathname)
    })
    await page.goto(lan || page === host ? './' : './index.html')
    await expect(page.locator('meta[name=commander-lan]')).toHaveAttribute('content', '1')
    await stage(page, 'home')
  }
  await guest.goto('./?world=frontier')
  await stage(guest, lan ? 'home' : 'lobby')
  if (!lan) await expect(guest.locator('#veil')).toContainText('A New Frontier')
  await guest.goto('./index.html')
  await stage(guest, 'home')
  await act(host, 'expedition').click()
  const code = await host.locator('#room-code').innerText()
  if (lan) await expect(host.locator('.go .status')).toContainText(origin.origin)
  else await expect(host.locator('#veil')).not.toContainText(origin.origin)
  await act(guest, 'join').click()
  await guest.locator('#code').fill(code)
  await guest.locator('#codeform button').click()
  await expect(guest.locator('#room-code')).toHaveText(code)
  await act(guest, 'ready').click()
  await act(host, 'start').click()
  for (const page of [host, guest]) {
    await stage(page, 'game')
    // The game stage starts before the first authoritative army snapshot.
    await expect(page.locator('[data-force-menu] b')).toHaveText('2')
    await expect(page.locator('[data-order=follow]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('body')).toHaveAttribute('data-ice', '[]')
  }
  await guest.keyboard.press('2')
  await expect(guest.locator('[data-order=hold]')).toHaveAttribute('aria-pressed', 'true')
  await expect(host.locator('[data-order=follow]')).toHaveAttribute('aria-pressed', 'true')
  expect(outside).toEqual([])
  const local = 'ws://' + origin.host + '/rooms/peerjs'
  expect(sockets.length).toBeGreaterThanOrEqual(2)
  expect(new Set(sockets)).toEqual(new Set([local]))
  for (const art of ['alder.png', 'crest.svg']) {
    const response = await context.request.get('/' + art)
    expect(response.ok()).toBe(true)
    expect((await response.body()).equals(readFileSync('public/' + art))).toBe(true)
  }
  expect(await (await context.request.get('/THIRD-PARTY-NOTICES.txt')).text()).toContain('pixi.js')
  for (const path of ['/src/main.ts', '/package.json', '/scripts/lan.mjs', '/.env', '/.nojekyll', '/assets/fake.js.map', '/.git/config']) {
    expect((await context.request.get(path)).status()).toBe(404)
  }
  if (lan) await guest.close()
})

test('a LAN guest can replace a half-open signaling socket after a Wi-Fi change',async({page})=>{
  test.skip(!['1','lan'].includes(process.env.PLAY_MAC??''),'Requires the Mac launcher')
  await page.goto('./')
  const sequence=await page.evaluate(async()=>{
    const id='resume-'+crypto.getRandomValues(new Uint32Array(1))[0]
    const url='ws://'+location.host+'/rooms/peerjs?key=peerjs&id='+id+'&token='
    function connect(token:string){
      const socket=new WebSocket(url+token)
      const state=new Promise<string>((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('No opening message')),4000)
        socket.addEventListener('message',e=>{
          clearTimeout(timer)
          resolve(JSON.parse(e.data).type)
        },{once:true})
      })
      return {socket,state}
    }
    const a=connect('test')
    const first=await a.state
    const collision=connect('other')
    const denied=await collision.state
    const close=new Promise<void>(resolve=>a.socket.onclose=()=>resolve())
    const b=connect('test')
    const next=await b.state
    await close
    const result=[first,denied,next,b.socket.readyState]
    b.socket.close()
    return result
  })
  expect(sequence).toEqual(['OPEN','ID-TAKEN','OPEN',1])
})
