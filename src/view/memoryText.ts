import type { District, MemoryReport, TownMemory } from '../game/townMemory'
import { say } from '../i18n'

export function districtName(kind: District['kind']) {
  switch(kind){
    case 'homes':return say('Cottages','民居')
    case 'orchard':return say('Medicinal Orchard','药果园')
    case 'sanctuary':return say('Sanctuary','疗养院')
  }
}

export const reliefName = () => say('Medicine cart','药车')
export const districtOrder = ['homes','orchard','sanctuary'] as const
export const completed=(m:TownMemory,k:District['kind'])=>m.districts.some(d=>d.kind===k && d.done!==undefined)

export function duration(seconds:number){
  const n=Math.max(0,Math.ceil(seconds)),whole=Math.floor(n/60),rest=n%60
  return (whole?whole+say('m','分'):'')+(rest||!whole?(whole?' ':'')+rest+say('s','秒'):'')
}

export function milestone(event: MemoryReport['event'],name:string){
  switch(event){
    case 'apprentice':return say(name+' began training',name+'开始学医')
    case 'successor':return say(name+' became a physician',name+'成为医师')
    case 'independent':return say(name+' took charge',name+'接掌疗愈所')
    case 'homes':return say('Cottages built','民居建成')
    case 'orchard':return say('Orchard planted','药果园落成')
    case 'sanctuary':return say('Sanctuary opened','疗养院开张')
    case 'sent':return say('Medicine sent','药车已出发')
    case 'delivered':return say('Medicine delivered','药车已送达')
    case 'lost':return say('Medicine cart lost','药车损失')
    case 'return':return say('Homecoming','回到家乡')
  }
}

export function waitingFor(m:TownMemory){
  switch(m.reason){
    case 'danger':return say('Work paused during the attack.','受袭期间暂停建设。')
    case 'lost':return say('Retake the town to resume work.','收复城镇以继续建设。')
    case 'captain':return say('Training resumes when '+m.founder+' returns to duty.',m.founder+'重新到岗后恢复教学。')
    case 'residents':return say('Waiting for more families to settle.','等待更多家庭定居。')
    case 'fruit':return say('Waiting for fruit from the orchard.','等待果园送来水果。')
    case 'trade':return say('Waiting for a trade delivery.','等待商队到达。')
    default:return ''
  }
}

export function identity(m:TownMemory){
  return completed(m,'sanctuary')?say('Regional sanctuary','地区疗养中心'):
    completed(m,'orchard')?say('Medicinal orchard','药果园'):
    m.lodge?say('Healing Lodge','疗愈所'):''
}
