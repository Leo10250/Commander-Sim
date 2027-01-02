import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { gzipSync } from 'node:zlib'
import { CampaignSession } from '../src/campaignSession'
import { Battle } from '../src/game/battle'
import { CampaignSave, DamagedCampaign } from '../src/game/campaignSave'
import { defaultPlan } from '../src/game/content'
import type { Control, SaveReply } from '../src/game/runner'
import { pack, unpackSolo } from '../src/game/wire'

const compressed=(text:string)=>new Uint8Array(gzipSync(text)).buffer

test('Invalid gzip and broken JSON allow recovery, an unknown campaign version does not',async()=>{
  const future=compressed('{"version":99}')
  await assert.rejects(CampaignSave.read(future.slice(0,-4)),DamagedCampaign)
  await assert.rejects(CampaignSave.read(compressed('{')),DamagedCampaign)
  await assert.rejects(CampaignSave.read(future),error=>
    error instanceof Error&&!(error instanceof DamagedCampaign)&&error.message==='Unknown campaign format')
})

function stub(t:TestContext,key:string,value:unknown){
  const old=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,key,old)
    else Reflect.deleteProperty(globalThis,key)
  })
}

// The header and both byte slots are read with the real CampaignStore.
// The first worker's response can arrive after another tab has saved.
type SaveRequest=Extract<Control,{type:'saveCampaign'}>
function setup(t:TestContext,failure?:'timeout'|'error'|'messageerror'|'incompatible'|'corrupt'|'race'){
  const info={id:'solo',tick:120,manual:false,era:0,towns:1,savedAt:5}
  const head={revision:2,slot:1,info,previous:{...info,tick:60}}
  const slots:number[]=[]
  const requests:SaveRequest[]=[],writes:number[]=[]
  const db={
    close(){},
    transaction(){
      const tx={
        oncomplete:()=>{},
        abort(){},
        objectStore:()=>({
          put(value:object,key:string|number){
            if(key==='head')Object.assign(head,value)
            else if(value instanceof ArrayBuffer)writes.push(new Uint8Array(value)[0])
          },
          get(key:string|number){
            if(typeof key==='number')slots.push(key)
            const read={result:key==='head'?{...head}:new ArrayBuffer(2),onsuccess:()=>{}}
            if(key==='head')queueMicrotask(()=>{read.onsuccess();tx.oncomplete()})
            return read
          },
        }),
      }
      return tx
    },
  }
  const databases:string[]=[]
  stub(t,'indexedDB',{open(name:string){
    databases.push(name)
    const request={result:db,onsuccess:()=>{}}
    queueMicrotask(()=>request.onsuccess())
    return request
  }})
  let terminated=0
  stub(t,'window',{setTimeout:(callback:()=>void)=>setTimeout(callback,0)})
  stub(t,'Worker',class extends EventTarget{
    terminate(){terminated++}
    postMessage(msg:Control){
      if(msg.type==='saveCampaign'){requests.push(msg);return}
      if(failure&&slots.length===1){
        if(failure==='timeout')return
        if(failure==='error'||failure==='messageerror')return this.dispatchEvent(new Event(failure))
        if(failure==='race')head.revision++
        return this.dispatchEvent(new MessageEvent('message',{data:{type:'loadFailed',corrupt:failure!=='incompatible'}}))
      }
      const tick=slots.at(-1)===1?head.info.tick:head.previous.tick
      this.dispatchEvent(new MessageEvent('message',{data:{type:'loaded',tick,round:1}}))
    }
  })
  return {session:new CampaignSession(),slots,terminated:()=>terminated,requests,writes,databases}
}

test('Only official Pages branch previews open separate campaign databases',async t=>{
  const {session,databases}=setup(t)
  await session.check()
  assert.equal(databases.pop(),'commander-sim')

  const root='https://leo10250.github.io/Commander-Sim/'
  const page=new URL(root)
  stub(t,'location',page)
  async function check(path:string,expected='commander-sim'){
    page.href=new URL(path,root).href
    await new CampaignSession().check()
    assert.equal(databases.pop(),expected,page.href)
  }
  const preview='branches/feature--unknown-world-integration/'
  const name='commander-sim:branch:feature--unknown-world-integration'
  await check(preview,name)
  await check(preview+'index.html?world=frontier#join=ABC234',name)
  await check('branches/other/','commander-sim:branch:other')
  for(const path of ['', 'index.html', 'progression-v1/', 'unknown-world/', 'branches/', preview+'nested/',
    '/other/'+preview, 'https://commander-sim-beta.vercel.app/Commander-Sim/'+preview,
    'http://192.168.1.12:4212/Commander-Sim/'+preview])await check(path)
})

for(const failure of ['timeout','error','messageerror','incompatible','race'] as const){
  test('Keep the latest kingdom intact on '+failure,async t=>{
    const {session,slots,terminated}=setup(t,failure)
    await session.check()
    assert.equal(await session.open(),undefined)
    assert.deepEqual(slots,[1])
    assert.equal(terminated(),1)
    assert.equal(session.info?.tick,120)
    assert.ok(session.problem)
    assert.equal(session.loading,false)
    const retry=await session.open()
    assert.equal(retry?.recovered,false)
    assert.equal(retry?.info.tick,120)
    assert.deepEqual(slots,[1,1])
    assert.equal(session.problem,'')
  })
}

test('A confirmed damaged file still restores the previous kingdom in a fresh worker',async t=>{
  const {session,slots,terminated}=setup(t,'corrupt')
  await session.check()
  const restored=await session.open()
  assert.ok(restored?.recovered)
  assert.equal(restored.info.tick,60)
  assert.deepEqual(slots,[1,0])
  assert.equal(terminated(),1)
  assert.equal(session.problem,'')
})

async function paused(t:TestContext){
  const {session,requests,writes}=setup(t)
  await session.check()
  const restored=await session.open()
  assert.ok(restored)
  session.start(true,restored)
  const g=new Battle(40,1,{plans:[defaultPlan(),defaultPlan()],seed:351,growth:true,adventure:true,opening:true},true)
  g.tick=restored.info.tick
  const frame=unpackSolo(pack(g))
  const save=(manual=false)=>session.save(restored.worker,frame,undefined,{intel:{},feed:{}},manual)
  const reply=({requestId,round}:SaveRequest,marker:number)=>{
    const data:SaveReply={type:'campaignData',requestId,round,tick:frame.tick,data:new Uint8Array([marker]).buffer}
    restored.worker.dispatchEvent(new MessageEvent('message',{data}))
  }
  return {session,requests,writes,save,reply,tick:frame.tick}
}

test('A timed-out snapshot cannot satisfy Save & leave, even on the same paused tick',async t=>{
  const {session,requests,writes,save,reply,tick}=await paused(t)
  assert.equal(await save(),false)
  session.noteCommand({type:'talent',branch:'blade',from:0,round:1})
  assert.ok(session.needsSave(tick))
  const retry=save(true)
  const [old,current]=requests
  assert.notEqual(current.requestId,old.requestId)
  reply(old,1)
  reply({...current,round:2},2)
  reply(current,3)
  assert.equal(await retry,true)
  assert.deepEqual(writes,[3])
  assert.equal(session.needsSave(tick),false)
})

test('Hiding the tab saves paused orders, including edits made while another save was running',async t=>{
  const {session,requests,save,reply,tick}=await paused(t)
  session.noteCommand({type:'sync'})
  session.noteCommand({type:'pause',paused:true})
  assert.equal(session.needsSave(tick),false)
  session.noteCommand({type:'field',round:1,order:{banners:{action:'garrison',town:1,count:3}}})
  assert.ok(session.needsSave(tick))
  const first=save()
  session.noteCommand({type:'equip',round:1,slot:'weapon',item:null})
  reply(requests[0],1)
  assert.ok(await first)
  assert.ok(session.unsavedOrders)
  assert.ok(session.needsSave(tick))
  const second=save()
  reply(requests[1],2)
  assert.ok(await second)
  assert.equal(session.needsSave(tick),false)
  assert.ok(session.needsSave(tick+1))
  session.start(true)
  session.noteCommand({type:'talent',branch:'wind',from:0,round:2})
  assert.equal(session.needsSave(tick),false)
})
