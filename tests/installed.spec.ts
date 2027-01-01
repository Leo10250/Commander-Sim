import { expect, test } from '@playwright/test'
import { createServer, type Server } from 'node:http'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import type { AddressInfo } from 'node:net'
import { act, shot, stage } from './players'

// This server is disposable and never handles a real save, checkout or room.
// It serves the actual production bundle from a subdirectory and can present
// another revision while the player has an open game.
const mime:Record<string,string>={
  '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.woff':'font/woff',
  '.webmanifest':'application/manifest+json',
}
const files = new Map<string,Buffer>()
let server:Server, origin:string, id:string
let next=false,down=false,denied=false,requests=0
let pauseRelease:Promise<void>|undefined
const other='deafbeef0000'
const prefix='/campaign/'
test.skip(!!process.env.PLAY_URL,'Requires a disposable local deployment')
test.beforeAll(async()=>{
  const {build} = await import('vite')
  const result = await build({logLevel:'error',envFile:false,build:{write:false,copyPublicDir:false},
    define:{'import.meta.env.VITE_WEB_ANALYTICS':'undefined','import.meta.env.VITE_SUPPORT_URL':'undefined'}})
  if(Array.isArray(result)||!('output' in result)) throw new Error('Expected one client')
  for(const item of result.output)files.set(item.fileName,Buffer.from(item.type==='asset'?item.source:item.code))
  for(const path of ['alder.png','crest.svg','manifest.webmanifest','icon-192.png','icon-512.png',
    'icon-maskable.png','apple-touch-icon.png'])files.set(path,readFileSync('public/'+path))
  id=JSON.parse(files.get('release.json')!.toString()).id
  server=createServer((req,res)=>{
    if(down)return req.socket.destroy()
    const {pathname}=new URL(req.url!,'http://localhost')
    const path=pathname.slice(prefix.length)||'index.html'
    const data=files.get(path)
    if(!pathname.startsWith(prefix)||!data){res.writeHead(404).end();return}
    if(denied&&path==='index.html'){res.writeHead(403,{'Content-Type':'text/plain'}).end('Denied');return}
    res.setHeader('Content-Type',mime[extname(path)]??'application/octet-stream')
    res.setHeader('Cache-Control','no-store')
    const body=next&&['release.json','index.html','sw.js'].includes(path)?data.toString().replaceAll(id,other):data
    if(path==='release.json')requests++
    if(path==='release.json'&&pauseRelease)void pauseRelease.then(()=>res.end(body))
    else res.end(body)
  })
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  origin='http://127.0.0.1:'+(server.address() as AddressInfo).port+prefix
})
test.beforeEach(()=>{next=down=denied=false;requests=0})
test.afterAll(()=>{server?.close();server?.closeAllConnections()})

test('The installed shell launches offline without caching an invite or a login response',async({page})=>{
  await page.goto(origin+'?local_check=123')
  await expect(act(page,'solo')).toBeVisible()
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  const cached=await page.evaluate(async()=>{
    const name=(await caches.keys()).find(k=>k.startsWith('commander-sim/'))!
    return (await (await caches.open(name)).keys()).map(item=>item.url)
  })
  expect(cached.length).toBeGreaterThan(10)
  expect(cached.every(url=>url.startsWith(origin)&&!new URL(url).search)).toBe(true)
  expect(cached.some(url=>url.endsWith('/release.json'))).toBe(false)
  await expect(page.locator('script[data-commander-analytics],a[href^="https://buy.stripe.com/"]')).toHaveCount(0)
  const install=JSON.parse(files.get('manifest.webmanifest')!.toString())
  expect(install).toMatchObject({display:'standalone',scope:'./',start_url:'./',orientation:'any'})
  for(const {src} of install.icons)expect(cached).toContain(new URL(src,origin).href)
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveCount(1)
  await act(page,'checkUpdate').click()
  await expect(act(page,'checkUpdate')).toHaveText('Up to date')
  down=true
  await page.context().setOffline(true)
  await page.reload()
  await expect(act(page,'solo')).toBeVisible()
  await act(page,'checkUpdate').click()
  await expect(act(page,'checkUpdate')).toHaveText('Offline · Retry')
  await shot(page,'offline-menu')
  await act(page,'solo').click()
  await act(page,'start').click()
  await expect(page.locator('#field canvas')).toHaveCount(2)
  down=false
  await page.context().setOffline(false)
  denied=true
  const result=await page.goto(origin)
  expect(result?.status()).toBe(403)
  await expect(page.locator('body')).toContainText('Denied')
})

test('An update may refresh an idle home but cannot interrupt play or a save dialog',async({page})=>{
  await page.goto(origin)
  const stamp=page.locator('meta[name=commander-release]')
  const check=act(page,'checkUpdate')
  // Hold the real response until the protected activity has started. Then
  // wait for the app to process the update before asserting it stayed put.
  async function updateDuring(newVersion:boolean,activity:()=>Promise<void>){
    const previous=await page.evaluateHandle(async()=>(await navigator.serviceWorker.ready).active)
    await expect(check).toHaveAttribute('aria-busy','false')
    next=newVersion
    const seen=requests
    let resume!:()=>void
    pauseRelease=new Promise<void>(resolve=>{resume=resolve})
    try{
      await check.click()
      await expect.poll(()=>requests).toBeGreaterThan(seen)
      await activity()
    }finally{
      pauseRelease=undefined
      resume()
    }
    await expect(check).toHaveText('Update now')
    // The worker can still be downloading the new shell when the label changes.
    await page.waitForFunction(old=>{
      const current=navigator.serviceWorker.controller
      return current!==old && current?.state==='activated'
    },previous)
  }
  await expect(stamp).toHaveAttribute('content',new RegExp(id+'$'))
  await updateDuring(true,async()=>{
    await act(page,'localSave').click()
    await expect(page.locator('#campaign-backup')).toBeVisible()
  })
  await expect(stamp).toHaveAttribute('content',new RegExp(id+'$'))
  await page.keyboard.press('Escape')
  await expect(page.locator('#campaign-backup')).toBeHidden()
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await expect(stamp).toHaveAttribute('content',new RegExp(other+'$'))
  await updateDuring(false,async()=>{
    await act(page,'solo').click()
    await act(page,'start').click()
    await stage(page,'game')
  })
  await expect(page.locator('#field canvas')).toHaveCount(2)
  await expect(stamp).toHaveAttribute('content',new RegExp(other+'$'))
})

test('An opt-in host strips room links from analytics and keeps support outside the game',async({browser})=>{
  // Exercise an isolated HTTPS document. No telemetry or checkout touches the network.
  const {build}=await import('vite')
  const result=await build({logLevel:'error',envFile:false,build:{write:false,copyPublicDir:false},
    define:{'import.meta.env.VITE_WEB_ANALYTICS':'"1"','import.meta.env.VITE_SUPPORT_URL':'"https://buy.stripe.com/demoOnly"'}})
  if(Array.isArray(result)||!('output' in result))throw new Error('Expected one client')
  const custom=new Map(files)
  for(const item of result.output)custom.set(item.fileName,Buffer.from(item.type==='asset'?item.source:item.code))
  const base='https://example.test/campaign/'
  const context=await browser.newContext({serviceWorkers:'block',locale:'en-US',isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
  const outside:string[]=[]
  const script='https://example.test/_vercel/insights/script.js'
  let scripts=0
  await context.route('**/*',route=>{
    const url=route.request().url()
    if(url===script){
      scripts++
      return route.fulfill({contentType:'text/javascript',body:`
        const scrub=window.vaq.find(a=>a[0]==='beforeSend')[1]
        window.sample=[scrub({type:'pageview',url:location.href}),scrub({type:'event',url:location.href})]
      `})
    }
    if(!url.startsWith(base)){outside.push(new URL(url).origin);return route.abort()}
    const path=new URL(url).pathname.slice(prefix.length)||'index.html',body=custom.get(path)
    return body?route.fulfill({contentType:mime[extname(path)],body}):route.abort()
  })
  try{
    const page=await context.newPage()
    await page.goto(base+'?sample=private#invite=DEMO')
    await page.waitForFunction(()=>'sample' in window)
    expect(await page.evaluate(()=>Reflect.get(window,'sample'))).toEqual([{type:'pageview',url:base},null])
    const link=page.locator('.release-links a')
    await expect(link).toHaveAttribute('target','_blank')
    await expect(link).toHaveAttribute('rel','noopener noreferrer')
    await expect(link).toHaveAttribute('href','https://buy.stripe.com/demoOnly')
    await expect(act(page,'checkUpdate')).toBeInViewport({ratio:1})
    await shot(page,'hosted-phone')
    await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}))
    await page.reload()
    await expect(act(page,'solo')).toBeVisible()
    await expect(page.locator('script[data-commander-analytics]')).toHaveCount(0)
    expect(scripts).toBe(1)
    expect(outside).toEqual([])
  } finally {await context.close()}
})

test('The Pages build sends one fixed signal without the invite or referrer and honors privacy settings',async({browser})=>{
  const context=await browser.newContext({serviceWorkers:'block',locale:'en-US',isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
  const root='https://leo10250.github.io/Commander-Sim/progression-v1/'
  const other='https://leo10250.github.io/unrelated/'
  const counter='https://tongze-analytics.vercel.app/commander-sim.html'
  const receivers:string[]=[],outside:string[]=[]
  await context.route('**/*',route=>{
    const url=route.request().url()
    if(url===counter){
      receivers.push(route.request().headers().referer || '')
      return route.fulfill({contentType:'text/html',body:`<script>
        window.messages=[]
        window.addEventListener('message',e=>messages.push([e.source===parent,e.origin,e.data,document.referrer]))
      </script>`})
    }
    const base=[root,other].find(path=>url.startsWith(path))
    if(!base){outside.push(new URL(url).origin);return route.abort()}
    const path=new URL(url).pathname.slice(new URL(base).pathname.length)||'index.html',body=files.get(path)
    return body?route.fulfill({contentType:mime[extname(path)],body}):route.abort()
  })
  try{
    const page=await context.newPage()
    await page.goto(root+'?secret=PRIVATE#invite=DEMO')
    await expect(act(page,'solo')).toBeVisible()
    const frame=page.locator('iframe[data-commander-analytics=pages]')
    await expect(frame).toHaveCount(1)
    await expect(frame).toBeHidden()
    await expect(frame).toHaveAttribute('referrerpolicy','no-referrer')
    await expect.poll(()=>page.frame({url:counter})?.evaluate(()=>Reflect.get(window,'messages'))).toEqual(
      [[true,'https://leo10250.github.io','commander-sim:pages-view:v1','']])
    const sponsor=page.locator('.release-links a')
    await expect(sponsor).toHaveText(/Support T-Mao/)
    await expect(sponsor).toHaveAttribute('href','https://buy.stripe.com/4gM3cwekGgA8cdj72K8IU00')
    await expect(sponsor).toHaveAttribute('rel','noopener noreferrer')
    await expect(sponsor).toBeInViewport({ratio:1})
    await expect(act(page,'checkUpdate')).toBeInViewport({ratio:1})
    await act(page,'checkUpdate').click()
    await expect(act(page,'checkUpdate')).toHaveText('Up to date')
    await expect(page.locator('script[data-commander-analytics]')).toHaveCount(0)
    await page.goto(other)
    await expect(act(page,'solo')).toBeVisible()
    await expect(frame).toHaveCount(0)
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}))
    await page.goto(root)
    await expect(act(page,'solo')).toBeVisible()
    await expect(frame).toHaveCount(0)
    expect(receivers).toEqual([''])
    expect(outside).toEqual([])
  } finally {await context.close()}
})
