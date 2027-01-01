// Run node tests/serve.mjs 5364, then PLAY_URL=http://127.0.0.1:5364/ node bench/expedition-browser.mjs 250 300
// Local, real two-browser WebRTC. A paced FIFO in each direction adds a
// reproducible delay and serialization budget without changing play order.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const url = process.env.PLAY_URL ?? 'http://127.0.0.1:5364/'
assert.equal(new URL(url).hostname, '127.0.0.1')
const rtt = Number(process.env.RTT ?? 140)
const kbps = Number(process.env.KBPS ?? 1000)
const browser = await chromium.launch({args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
async function player(host) {
  const p = await browser.newPage({viewport:{width:1040,height:700},locale:'en-US'})
  p.on('pageerror',e=>{throw e})
  p.setDefaultTimeout(30000)
  await p.goto(url)
  await p.waitForSelector('[data-stage=home]')
  await p.evaluate(async ({rtt,kbps,host})=>{
    const {World} = await import('/src/view/world.ts')
    const {accept,paint} = World.prototype
    const stats = window.stats = {updates:[],draws:[],wire:[],keys:[]}
    const time = ()=>performance.timeOrigin+performance.now()
    World.prototype.accept = function(f){
      stats.updates.push([time(), f.tick, f.heroes[0].x, f.heroes[0].order, f.partner.x, ...f.count])
      return accept.call(this,f)
    }
    World.prototype.paint = function(...args){
      const start = time()
      const result = paint.apply(this,args)
      stats.draws.push([start,this.predicted.x,time()-start])
      return result
    }
    window.addEventListener('keydown',e=>stats.keys.push([time(),e.key]),true)
    let tail = 0
    const send = RTCDataChannel.prototype.send
    RTCDataChannel.prototype.send = function(data){
      const at = time(), size = data.byteLength ?? data.length
      tail = Math.max(tail,at) + size*8/kbps
      if (host && data instanceof ArrayBuffer) stats.wire.push([at,size,tail-at])
      setTimeout(()=>{if(this.readyState==='open')send.call(this,data)},tail-at+rtt/2)
    }
  },{rtt,kbps,host})
  return p
}
const act=(p,id)=>p.locator('[data-act="'+id+'"]').first().click()
const p95 = a=>Math.round(a.toSorted((x,y)=>x-y)[Math.floor(.95*a.length)])
const gaps = a=>a.slice(1).map((x,i)=>x[0]-a[i][0])
async function run(count){
  const h = await player(true), g = await player(false)
  await h.route('**/src/game/runner.ts*',async route=>{
    const response = await route.fetch()
    const source = (await response.text()).replace('msg.scenario','{...msg.scenario,seed:351}')
    assert.match(source,/solo\s*=\s*msg\.solo/)
    const body = "import {expeditionRanks} from '/bench/expeditionRanks.ts';\n"+
      source.replace(/solo\s*=\s*msg\.solo;?/, '$&;expeditionRanks(battle,'+count+');')
    await route.fulfill({response,body})
  })
  await act(h,'expedition')
  await act(g,'join')
  await g.locator('#code').fill(await h.locator('#room-code').innerText())
  await g.locator('#codeform button').click()
  await act(g,'ready')
  await act(h,'start')
  await g.waitForFunction(()=>window.stats.updates.length>=15)
  await g.locator('[data-order=follow][aria-pressed=true]').first().waitFor({state:'attached'})
  await g.waitForTimeout(600)
  const start = await g.evaluate(()=>performance.now()+performance.timeOrigin)
  await g.keyboard.down('d')
  await g.waitForTimeout(1100)
  await g.keyboard.press('3')
  await g.waitForTimeout(160)
  await g.keyboard.press('2')
  await g.waitForTimeout(450)
  await g.keyboard.up('d')
  await g.waitForTimeout(500)
  await g.keyboard.down('a')
  await g.waitForTimeout(1300)
  await g.keyboard.up('a')
  await g.waitForTimeout(700)
  const end = await g.evaluate(()=>performance.now()+performance.timeOrigin)
  const host = await h.evaluate(()=>window.stats), guest = await g.evaluate(()=>window.stats)
  const view = rows=>rows.filter(([at])=>at>=start && at<end)
  const rate = rows=>Math.round(rows.length*10000/(end-start))/10
  const frames = view(guest.updates), draws = view(guest.draws), wire = view(host.wire)
  const key = k=>guest.keys.find(([,name])=>name===k)[0]
  const walk = key('d'), base = guest.draws.findLast(([t])=>t<walk)?.[1] ?? draws[0][1]
  const first = draws.find(([t,x])=>t>=walk && x>base+1)
  const held = frames.find(([, , ,order])=>order==='hold')
  const walked = frames.find(([t,,x])=>t>=walk && x>frames[0][2]+1)
  const moving = draws.filter(([t])=>t>walk+200 && t<walk+1000)
  const progress = moving.length ? Math.round(moving.at(-1)[1]-moving[0][1]) : 0
  const hostFrames = view(host.updates)
  const result = {count,rtt,kbps,firstRoster:guest.updates[0].slice(-2),
    tickHz:Math.round((hostFrames.at(-1)[1]-hostFrames[0][1])*1000/(hostFrames.at(-1)[0]-hostFrames[0][0])),
    hostHz:rate(hostFrames), guestHz:rate(frames), guestGap95:p95(gaps(frames)), guestFps:rate(draws),
    paint95:p95(draws.map(a=>a[2])), bytes:Math.round(wire.reduce((s,a)=>s+a[1],0)/wire.length),
    queue95:p95(wire.map(a=>a[2])), walkMs:first ? Math.round(first[0]-walk) : null,confirmedMs: walked ? Math.round(walked[0]-walk) : null,
    holdMs:held ? Math.round(held[0]-key('2')) : null, progress}
  console.log(JSON.stringify(result))
  if(!walked || !held) console.error({frames, keys:guest.keys, wire:wire.slice(-5)})
  assert.deepEqual(result.firstRoster,[count,count])
  assert(first && walked && held && progress>40 && frames.at(-1)[3]==='hold' && hostFrames.at(-1)[3]==='follow')
  await g.close()
  await h.close()
}
try{
  const counts=process.argv.slice(2).map(Number)
  for(const n of counts.length ? counts : [250,300])await run(n)
}finally{await browser.close()}
