import { CampaignStore, SaveError, type SaveInfo } from './campaignStore'
import type { ClientMemory, SaveScope } from './game/campaignSave'
import { MAX_BACKUP_BYTES } from './game/campaignImport'
import type { Frame } from './game/model'
import type { Control, LoadReply, SaveReply } from './game/runner'
import { townName } from './view/frontierText'
import { say } from './i18n'

export const gameWorker=()=>new Worker(new URL('./game/runner.ts',import.meta.url),{type:'module'})
export type Resumed={worker:Worker;reply:LoadReply;info:SaveInfo;recovered:boolean}

export function errorText(error:unknown){
  switch(error instanceof SaveError?error.code:undefined){
    case 'quota':return say('Browser storage is full. Free some space, then try again.','浏览器存储空间已满，请清理空间后重试。')
    case 'unavailable':return say('Allow site storage in this browser to save your kingdom.','请允许此网站使用浏览器存储空间来保存进度。')
    case 'conflict':return say('Another tab saved more recently. Reopen the kingdom to avoid overwriting it.','另一标签页已经保存了更新的进度，请重新加载王国。')
    case 'protected':return say('Another kingdom is saved. Use Save now to replace it.','已有其他王国的存档。手动保存即可覆盖。')
    case 'interrupted':return say('Could not open the latest save. It is unchanged. Try again or check the game version.','未能打开最新存档，进度已保留。请重试或检查游戏版本。')
    case 'corrupt':return say('This save could not be opened in this build. It is still on this device.','此版本无法读取该存档。原存档仍留在此设备上。')
    default:return say('Could not save the kingdom. Stay in the game and try again.','未能保存王国进度，请留在游戏中重试。')
  }
}

function request<T extends SaveReply|LoadReply>(worker:Worker,message:Control,expected:T['type']){
  return new Promise<T>((resolve,reject)=>{
    const finish=()=>{
      clearTimeout(timer)
      worker.removeEventListener('message',receive)
      worker.removeEventListener('error',fail)
      worker.removeEventListener('messageerror',fail)
    }
    const fail=()=>{finish();reject(new Error('Campaign worker failed'))}
    const receive=({data}:MessageEvent)=>{
      if(expected==='loaded'&&data?.type==='loadFailed'){
        finish()
        reject(new SaveError(data.corrupt===true?'corrupt':'interrupted'))
        return
      }
      if(data?.type!==expected)return
      // A timed-out compression can finish during a same-tick retry.
      if(message.type==='saveCampaign'&&(data.requestId!==message.requestId||data.round!==message.round))return
      finish()
      resolve(data)
    }
    const timer=window.setTimeout(fail,20000)
    worker.addEventListener('message',receive)
    worker.addEventListener('error',fail)
    worker.addEventListener('messageerror',fail)
    try{worker.postMessage(message,message.type==='loadCampaign'?[message.data]:[])}
    catch{fail()}
  })
}

function describe(f:Frame){
  const b=f.basin!,j=b.journey!,owned=b.frontier!.towns.filter(t=>t.owner===0)
  const recent=owned.flatMap(t=>[...t.life?.projects??[],...j.stewards?.filter(v=>v.town===t.id)??[]]
    .flatMap(p=>p.line?[{town:t,line:p.line,at:p.line.inherited??p.line.start}]:[]))
    .sort((a,b)=>b.at-a.at)[0]
  const latest=recent?.line
  const home=recent?.town??owned.find(t=>t.id===(j.memory?.successor?j.memory.town:j.seat))??owned[0]
  const story=latest?latest.inherited===undefined?
    say(latest.mentor+' is teaching '+latest.heir.name,latest.mentor+' 正在教导 '+latest.heir.name):
    say(latest.heir.name+' took over from '+latest.mentor,latest.heir.name+' 接替了 '+latest.mentor):
    j.memory?.successor?say(j.memory.successor+' runs the lodge',j.memory.successor+' 管理疗愈所'):undefined
  return {home:home&&townName(home),story,towns:owned.length,era:b.teams[0].era}
}

const kingdomID=()=>crypto.getRandomValues(new Uint32Array(4)).join('-')
export type Backup={info:SaveInfo;data:ArrayBuffer}

export async function inspectBackup(file:Blob):Promise<Backup>{
  if(!file.size||file.size>MAX_BACKUP_BYTES)throw new SaveError('corrupt')
  const data=await file.arrayBuffer()
  const worker=gameWorker()
  try{
    // Transfer a copy so the only bytes eligible for commit are the exact
    // ones we tested, even if the file on disk changes before confirmation.
    const reply=await request<LoadReply>(worker,{type:'loadCampaign',data:data.slice(0),preview:true},'loaded')
    if(!reply.preview||reply.preview.tick!==reply.tick)throw new SaveError('corrupt')
    const info={...describe(reply.preview),id:kingdomID(),trial:reply.trial,tick:reply.tick,savedAt:Date.now(),manual:true}
    return {info,data}
  }finally{worker.terminate()}
}

export class CampaignSession {
  private store:CampaignStore
  constructor(readonly scope:SaveScope='solo'){
    this.store=new CampaignStore(scope)
  }
  private requestId=0
  private orders=0
  private savedOrders=0
  private requestedPersistence=false
  info?:SaveInfo
  problem=''
  loading=true
  saving=false
  manual=false
  id?:string
  next=Infinity
  get replacing(){return !!this.info&&this.info.id!==this.id}
  get unsavedOrders(){return this.orders!==this.savedOrders}
  // A paused officer assignment, equipment change or talent point can be
  // queued ahead of the save before the worker sends a fresh frame.
  noteCommand(msg:Control){
    if(this.id&&'round' in msg&&msg.type!=='start'&&msg.type!=='saveCampaign'&&
        msg.type!=='input'&&msg.type!=='mountainInput'&&msg.type!=='guestSeen')this.orders++
  }
  needsSave(tick:number){
    return !!this.id&&!this.replacing&&(this.unsavedOrders||this.info?.tick!==tick)
  }
  private async protect(){
    if(!this.info||this.requestedPersistence)return
    this.requestedPersistence=true
    // Persistence is best effort. A refusal must never fail or delay a save.
    try{
      const storage=navigator.storage
      if(!await storage?.persisted?.())await storage?.persist?.()
    }catch{/* Storage policy or private browsing. */}
  }
  async check(){
    try{this.info=await this.store.latest();void this.protect()}
    catch(error){this.problem=errorText(error)}
    finally{this.loading=false}
  }

  start(eligible:boolean,resumed?:Resumed){
    this.id=eligible?(resumed?.info.id??kingdomID()):undefined
    this.orders=this.savedOrders=0
    this.next=eligible?(resumed?.reply.tick??0)+3600:Infinity
  }

  async save(worker:Worker,f:Frame,trial:string|undefined,client:ClientMemory,manual:boolean){
    const id=this.id
    if(!id||this.loading||this.saving||!manual&&this.replacing||f.outcome!==null)return false
    const together=this.scope==='expedition'
    if(!!f.partner!==together||f.visiting)return false
    if(this.replacing&&!window.confirm(together?
      say('Replace the other two-player adventure saved on this device? Your solo save stays separate.','要覆盖本机的另一场双人征程吗？单人存档会保留。'):
      say('Replace the saved kingdom with this one?','确定要用当前王国覆盖原存档吗？')))return false
    this.saving=true
    this.manual=manual
    this.next=f.tick+3600
    try{
      const summary=describe(f)
      const orders=this.orders,requestId=++this.requestId
      const {tick,data,expedition}=await request<SaveReply>(worker,{type:'saveCampaign',round:f.round,requestId,client,scope:this.scope},'campaignData')
      if(!data||id!==this.id||together!==(expedition!==undefined))throw new Error('Save interrupted')
      const info:SaveInfo={...summary,id,trial,tick,savedAt:Date.now(),manual}
      // A host can change diplomacy and save before the next rendered frame.
      // Only the worker knows which rule was frozen with these exact bytes.
      if(together)info.expedition=expedition
      await this.store.write(info,data)
      if(id===this.id)this.savedOrders=orders
      this.info=info
      void this.protect()
      this.problem=''
      return true
    }catch(error){
      if(id===this.id)this.problem=errorText(error)
      return false
    }finally{
      this.saving=this.manual=false
    }
  }

  backup(){
    return this.store.backup()
  }

  async importBackup({info,data}:Backup){
    if(this.scope!=='solo'||this.loading||this.saving||this.id)throw new SaveError('conflict')
    this.loading=true
    try{
      await this.store.write(info,data,true)
      this.info=info
      this.problem=''
      void this.protect()
    }finally{this.loading=false}
  }

  async open():Promise<Resumed|undefined>{
    this.loading=true
    this.problem=''
    try{
      for(const previous of [false,true]){
        let worker:Worker|undefined
        try{
          const saved=await this.store.read(previous)
          if(!saved)break
          worker=gameWorker()
          const reply=await request<LoadReply>(worker,{type:'loadCampaign',data:saved.data,scope:this.scope},'loaded')
          const expedition=reply.scenario?.expedition?reply.scenario.kingdoms??'shared':undefined
          if(reply.tick!==saved.info.tick||reply.trial!==saved.info.trial||expedition!==saved.info.expedition)
            throw new SaveError('corrupt')
          this.info=saved.info
          return {worker,reply,info:saved.info,recovered:previous}
        }catch(error){
          worker?.terminate()
          if(!(error instanceof SaveError))throw new SaveError('interrupted')
          if(error.code!=='corrupt')throw error
        }
      }
      throw new SaveError('corrupt')
    }catch(error){
      this.problem=errorText(error)
      // Another host tab may have replaced the adventure since the title
      // was drawn. Refresh the displayed entry, but never open it on the
      // click that referred to a different save.
      if(this.scope==='expedition'&&error instanceof SaveError&&error.code==='conflict'){
        this.problem=say('Another tab updated the co-op save. Check it before choosing Continue co-op again.',
          '另一标签页已更新双人存档。请核对进度后，再选择「继续双人征程」。')
        await this.check()
      }
    }
    finally{this.loading=false}
  }
}
