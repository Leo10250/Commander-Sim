import { CampaignStore, SaveError, type SaveInfo } from './campaignStore'
import type { ClientMemory } from './game/campaignSave'
import type { Frame } from './game/model'
import type { Control, LoadReply, SaveReply } from './game/runner'
import { townName } from './view/frontierText'
import { say } from './i18n'

export const gameWorker=()=>new Worker(new URL('./game/runner.ts',import.meta.url),{type:'module'})
export type Resumed={worker:Worker;reply:LoadReply;info:SaveInfo;recovered:boolean}

function errorText(error:unknown){
  switch(error instanceof SaveError?error.code:undefined){
    case 'quota':return say('Browser storage is full. Free some space, then try again.','浏览器存储空间已满，请清理空间后重试。')
    case 'unavailable':return say('Allow site storage in this browser to save your kingdom.','请允许此网站使用浏览器存储空间来保存进度。')
    case 'conflict':return say('Another tab saved more recently. Reopen the kingdom to avoid overwriting it.','另一标签页已经保存了更新的进度，请重新加载王国。')
    case 'protected':return say('Another kingdom is saved. Use Save now to replace it.','已有其他王国的存档。手动保存即可覆盖。')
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
    }
    const fail=()=>{finish();reject(new Error('Campaign worker failed'))}
    const receive=({data}:MessageEvent)=>{
      if(data?.type==='loadFailed')fail()
      if(data?.type!==expected)return
      finish()
      resolve(data)
    }
    const timer=window.setTimeout(fail,20000)
    worker.addEventListener('message',receive)
    worker.addEventListener('error',fail)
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

export class CampaignSession {
  private store=new CampaignStore()
  info?:SaveInfo
  problem=''
  loading=true
  saving=false
  manual=false
  id?:string
  next=Infinity
  get replacing(){return !!this.info&&this.info.id!==this.id}
  async check(){
    try{this.info=await this.store.latest()}
    catch(error){this.problem=errorText(error)}
    finally{this.loading=false}
  }

  start(eligible:boolean,resumed?:Resumed){
    this.id=eligible?(resumed?.info.id??crypto.getRandomValues(new Uint32Array(4)).join('-')):undefined
    this.next=eligible?(resumed?.reply.tick??0)+3600:Infinity
  }

  async save(worker:Worker,f:Frame,trial:string|undefined,client:ClientMemory,manual:boolean){
    const id=this.id
    if(!id||this.loading||this.saving||!manual&&this.replacing||f.outcome!==null)return false
    if(this.replacing&&!window.confirm(say('Replace the saved kingdom with this one?','确定要用当前王国覆盖原存档吗？')))return false
    this.saving=true
    this.manual=manual
    this.next=f.tick+3600
    try{
      const summary=describe(f)
      const {tick,data}=await request<SaveReply>(worker,{type:'saveCampaign',round:f.round,client},'campaignData')
      if(!data||id!==this.id)throw new Error('Save interrupted')
      const info={...summary,id,trial,tick,savedAt:Date.now(),manual}
      await this.store.write(info,data)
      this.info=info
      this.problem=''
      return true
    }catch(error){
      if(id===this.id)this.problem=errorText(error)
      return false
    }finally{
      this.saving=this.manual=false
    }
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
          const reply=await request<LoadReply>(worker,{type:'loadCampaign',data:saved.data},'loaded')
          if(reply.tick!==saved.info.tick||reply.trial!==saved.info.trial)throw new SaveError('corrupt')
          this.info=saved.info
          return {worker,reply,info:saved.info,recovered:previous}
        }catch(error){
          worker?.terminate()
          if(error instanceof SaveError&&error.code!=='corrupt')throw error
        }
      }
      throw new SaveError('corrupt')
    }catch(error){this.problem=errorText(error)}
    finally{this.loading=false}
  }
}
