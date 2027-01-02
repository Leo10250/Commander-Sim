import type { LegacyLayout } from './campaignV1'
import { Conquest } from './conquest'
import { Charters } from './charters'
import { Empire } from './empire'
import { EternalCrown } from './eternalCrown'
import { Formation } from './formation'
import { Gatekeeper } from './giants'
import { WorkQueue } from './maintenance'
import { Navigation } from './navigation'
import { RivalCampaign } from './rivalCampaign'
import { RivalLevy } from './rivalLevy'
import { Pursuit } from './royalHorn'
import { RouteAtlas } from './routes'

// A seeded Battle constructs the simulation services and closes callbacks over
// them. Reuse those same instances on load. Only a few controllers can first
// appear later in play. Never resolve a constructor or run code from a save.
const late=[Conquest,Empire,Gatekeeper,RivalCampaign,RivalLevy,Navigation,RouteAtlas,Pursuit]
// The host instances were already seeded in v1/v2 and keep their original
// "service" tags. Only the guest's lazily-created instances need factories.
const guestServices=[Formation,WorkQueue,EternalCrown,Charters]
const buffers=[Uint8Array,Uint16Array,Uint32Array,Int8Array,Int16Array,Int32Array,Float32Array,Float64Array]
type Value=number|string|boolean|null|[number]
type Row=[number,string,Value[]]
export type Graph={anchors:number;rows:Row[]}
const special=[undefined,Infinity,-Infinity,NaN,-0]
const fields=(o:object)=>o instanceof RouteAtlas?[]:o instanceof Navigation?['v']:Object.keys(o)
function tag(o:object,seeded=true){
  if(Array.isArray(o))return 'list'
  if(typeof o==='function')return 'callback'
  if(o instanceof Map)return 'map'
  if(o instanceof Set)return 'set'
  if(o instanceof WeakMap)return 'weakMap'
  if(o instanceof WeakSet)return 'weakSet'
  const proto=Object.getPrototypeOf(o)
  if(proto===Object.prototype)return 'object'
  if(proto===null)return 'dict'
  if(ArrayBuffer.isView(o))return 'data'+buffers.findIndex(c=>c.prototype===proto)
  if(!seeded){
    const guest=guestServices.findIndex(c=>c.prototype===proto)
    if(guest>=0)return 'guest'+guest
  }
  const k=late.findIndex(c=>c.prototype===proto)
  return k<0?'service':'late'+k
}

function allocate(kind:string,size:number,expedition:boolean):object{
  switch(kind){
    case 'object':return {}
    case 'dict':return Object.create(null)
    case 'list':return []
    case 'set':return new Set()
    case 'map':return new Map()
    case 'weakMap':return new WeakMap()
    case 'weakSet':return new WeakSet()
  }
  if(kind.startsWith('late'))return Object.create(late[Number(kind.slice(4))].prototype)
  if(expedition&&kind.startsWith('guest'))return Object.create(guestServices[Number(kind.slice(5))].prototype)
  if(kind.startsWith('data'))return new buffers[Number(kind.slice(4))](size)
  throw new Error('Missing campaign service')
}

function reference(x:unknown):x is object{
  return typeof x==='function'||typeof x==='object'&&x!==null
}

// Preserve sharing across all owners, including object-keyed maps. For
// example the office serving a hall must use the very same hall as its key.
export class CampaignGraph {
  private ids=new WeakMap<object,number>()
  private anchors=0

  constructor(seed:object,targets?:object[],legacy?:LegacyLayout){
    const queue=targets??[]
    const add=(x:unknown)=>{
      if(reference(x)&&!this.ids.has(x)){
        this.ids.set(x,queue.length)
        queue.push(x)
      }
    }
    add(seed)
    for(const item of queue){
      if(item instanceof Map||item instanceof Set)item.forEach((v,k)=>{add(k);add(v)})
      else if(!ArrayBuffer.isView(item))for(const k of fields(item)){
        if(legacy)legacy.visit(item,k,add)
        else add(Reflect.get(item,k))
      }
    }
    this.anchors=queue.length
  }

  capture(root:object):Graph{
    const rows:Row[]=[],seen=new Map<object,number>(),queue:object[]=[]
    const weak:{set:WeakMap<object,unknown>|WeakSet<object>;values:Value[];cursor:number}[]=[]
    const encode=(value:unknown):Value=>{
      if(reference(value)){
        let i=seen.get(value)
        if(i===undefined){
          i=queue.length
          seen.set(value,i)
          queue.push(value)
        }
        return [i]
      }
      if(value===undefined)return [-1]
      if(typeof value==='number'&&(!Number.isFinite(value)||Object.is(value,-0)))
        return [-1-special.findIndex(n=>Object.is(n,value))]
      if(value===null||typeof value==='number'||typeof value==='string'||typeof value==='boolean')return value
      throw new Error('Unknown campaign field')
    }
    encode(root)
    let i=0
    while(i<queue.length){
      for(;i<queue.length;i++){
        const obj=queue[i],anchor=this.ids.get(obj)??-1,kind=tag(obj,anchor>=0),values:Value[]=[]
        if(anchor<0&&(kind==='callback'||kind==='service'))throw new Error('Unregistered service '+obj.constructor.name)
        rows.push([anchor,kind,values])
        if(obj instanceof WeakMap||obj instanceof WeakSet)weak.push({set:obj,values,cursor:0})
        else if(obj instanceof Map)obj.forEach((v,k)=>values.push(encode(k),encode(v)))
        else if(obj instanceof Set)obj.forEach(k=>values.push(encode(k)))
        else if(ArrayBuffer.isView(obj)){
          for(const n of obj as Uint8Array)values.push(encode(n))
        }else{
          if(Array.isArray(obj))values.push('length',obj.length)
          for(const k of fields(obj))values.push(k,encode(Reflect.get(obj,k)))
        }
      }
      // Weak collections cannot be enumerated. Only save entries for live
      // objects. Values can themselves make other keys reachable.
      const limit=queue.length
      for(const store of weak){
        const {set,values}=store
        while(store.cursor<limit){
          const index=store.cursor++,key=queue[index]
          if(set.has(key)){
            values.push([index])
            if(set instanceof WeakMap)values.push(encode(set.get(key)))
          }
        }
      }
    }
    return {anchors:this.anchors,rows}
  }

  static restore<T extends object>(seed:T,data:Graph,legacy?:LegacyLayout,expedition=false):T{
    const anchors:object[]=[]
    new CampaignGraph(seed,anchors,legacy)
    if(anchors.length!==data.anchors||data.rows[0]?.[0]!==0)throw new Error('Incompatible campaign layout')
    const used=new Set<number>()
    const all=data.rows.map(([anchor,kind,values])=>{
      if(anchor===-1)return allocate(kind,values.length,expedition)
      const target=anchors[anchor]
      if(!target||used.has(anchor)||tag(target)!==kind)throw new Error('Campaign object mismatch')
      used.add(anchor)
      return target
    })
    const decode=(v:Value)=>{
      if(v===null||typeof v==='boolean'||typeof v==='string'||Number.isFinite(v))return v
      if(!Array.isArray(v)||v.length!==1)throw new Error('Invalid campaign value')
      const id=v[0]
      if(!Number.isInteger(id)||id< -special.length||id>=all.length)throw new Error('Invalid reference')
      return id<0?special[-id-1]:all[id]
    }
    for(let n=0;n<all.length;n++){
      const target=all[n],values=data.rows[n][2]
      if(target instanceof Map||target instanceof WeakMap){
        if(target instanceof Map)target.clear()
        else for(const k of anchors)target.delete(k)
        for(let i=0;i<values.length;i+=2)target.set(decode(values[i]) as object,decode(values[i+1]))
      }else if(target instanceof Set||target instanceof WeakSet){
        if(target instanceof Set)target.clear()
        else for(const k of anchors)target.delete(k)
        for(const key of values)target.add(decode(key) as object)
      }else if(ArrayBuffer.isView(target)){
        const list=target as Uint8Array
        if(list.length!==values.length)throw new Error('Invalid campaign buffer')
        for(let i=0;i<list.length;i++)list[i]=decode(values[i]) as number
      }else{
        const keys=new Set<string>()
        for(let i=0;i<values.length;i+=2){
          let key=values[i]
          if(typeof key!=='string'||key==='__proto__'||key==='prototype'||key==='constructor')
            throw new Error('Invalid property')
          if(legacy)key=legacy.key(target,key)
          keys.add(key)
          const value=decode(values[i+1])
          if((!Object.hasOwn(target,key)||!Object.is(Reflect.get(target,key),value))&&!Reflect.set(target,key,value))
            throw new Error('Cannot restore campaign field')
        }
        // Absent optional flags are significant (e.g. a recalled captain).
        for(const k of fields(target))if(!keys.has(k)&&!legacy?.keep(target,k))Reflect.deleteProperty(target,k)
      }
    }
    legacy?.finish()
    return seed
  }
}
