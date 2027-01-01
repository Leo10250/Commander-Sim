import { expect, test, type Page } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname } from 'node:path'
import { act } from './players'

const mime:Record<string,string>={
  '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.woff':'font/woff',
  '.webmanifest':'application/manifest+json',
}

test.skip(!!process.env.PLAY_URL,'Requires a disposable local deployment')
test('Pages and two branches install, update and launch offline independently',async({context})=>{
  const {build}=await import('vite')
  const result=await build({logLevel:'error',envFile:false,build:{write:false,copyPublicDir:false}})
  if(Array.isArray(result)||!('output' in result))throw new Error('Expected one client')
  const files=new Map<string,Buffer>()
  for(const item of result.output)files.set(item.fileName,Buffer.from(item.type==='asset'?item.source:item.code))
  for(const file of readdirSync('public',{withFileTypes:true}))
    if(file.isFile())files.set(file.name,readFileSync('public/'+file.name))
  const id:string=JSON.parse(files.get('release.json')!.toString()).id
  const root='/Commander-Sim/'
  const sites=[
    {path:root,id},
    {path:root+'branches/feature--unknown-world-integration/',id:'aa0000000001'},
    {path:root+'branches/preview/',id:'bb0000000001'},
  ]
  // Serve one real bundle with distinct release stamps, as in installed.spec.ts.
  const server=createServer((req,res)=>{
    const {pathname}=new URL(req.url!,'http://localhost')
    const site=sites.findLast(s=>pathname.startsWith(s.path))
    const path=site && (pathname.slice(site.path.length)||'index.html')
    const file=path && files.get(path)
    if(!site||!path||!file){res.writeHead(404).end();return}
    res.setHeader('Content-Type',mime[extname(path)]??'application/octet-stream')
    res.setHeader('Cache-Control','no-store')
    res.end(['index.html','sw.js','release.json'].includes(path)?file.toString().replaceAll(id,site.id):file)
  })
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+(server.address() as AddressInfo).port
  const stamp=(page:Page)=>page.locator('meta[name=commander-release]')
  async function installed(page:Page,site:typeof sites[number]){
    await expect(stamp(page)).toHaveAttribute('content',new RegExp('/'+site.id+'$'))
    // On first visit, ready may still describe the parent worker. On update,
    // the new HTML can also arrive before its worker finishes downloading.
    await page.waitForFunction(async({path,id})=>{
      if(!(await caches.keys()).some(name=>name.endsWith('/'+id)))return false
      const reg=await navigator.serviceWorker.getRegistration()
      return reg?.scope===location.origin+path && reg.active?.state==='activated' &&
        !reg.installing && !reg.waiting && reg.active===navigator.serviceWorker.controller
    },site)
  }
  const pages:Page[]=[]
  try{
    for(const site of sites){
      const page=await context.newPage()
      pages.push(page)
      const invite=site===sites[2]?'?private=1#join=ABC234':''
      const response=await page.goto(origin+site.path+invite)
      expect(response?.fromServiceWorker()).toBe(false)
      if(invite)await expect(page.locator('#code')).toHaveValue('ABC234')
      else await expect(act(page,'solo')).toBeVisible()
      await installed(page,site)
    }
    for(const i of [1,0]){
      const page=pages[i]
      await page.bringToFront()
      await expect(act(page,'checkUpdate')).toHaveAttribute('aria-busy','false')
      sites[i].id=i===1?'aa0000000002':'cc0000000002'
      await act(page,'checkUpdate').click()
      await installed(page,sites[i])
    }
    await Promise.all(pages.map(page=>page.close()))
  }finally{
    server.close()
    server.closeAllConnections()
  }
  await context.setOffline(true)
  for(const site of sites){
    const page=await context.newPage()
    const response=await page.goto(origin+site.path)
    expect(response?.fromServiceWorker()).toBe(true)
    await expect(act(page,'solo')).toBeVisible()
    await expect(stamp(page)).toHaveAttribute('content',new RegExp('/'+site.id+'$'))
    await page.close()
  }
})
