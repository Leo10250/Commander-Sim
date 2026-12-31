import type { MemoryReport } from '../game/townMemory'
import { say } from '../i18n'
import { districtPortrait } from './memoryArt'
import { milestone, reliefName } from './memoryText'
import type { Notice } from './roadReports'
import { stewardPortrait } from './stewardArt'

export function memoryNotice(e:MemoryReport,town:string,destination:string):Notice{
  const {event,name,founder}=e
  const quote=(who:string,line:string)=>who+' · “'+line+'”'
  const note:Notice={art:stewardPortrait('oath',3),tone:'gold',title:town,detail:''}
  switch(event){
    case 'apprentice':
      note.title=town+say(' · A new apprentice',' · 新学徒')
      note.detail=quote(founder,say(name+' is learning to make medicine with me.',name+'在跟我学制药。'))
      note.extra=say('Keep '+founder+' here until '+name+' can run the lodge.', '让'+founder+'留守，直到'+name+'能独立管理疗愈所。')
      break
    case 'successor':
      note.title=name+say(' is now a physician','已成为医师')
      note.detail=quote(founder,say(name+' can run the lodge. I can ride with you again.',name+'能接手疗愈所了。我可以随你出征了。'))
      note.extra=town+' · '+say('B → Captain · Recall '+founder+' when ready','B → 队长 · 可随时召回'+founder)
      break
    case 'independent':
      note.title=name+say(' takes charge in ','接管疗愈所 · ')+town
      note.detail=quote(name,say('Leave the patients to me, '+founder+'.','病人就交给我吧，'+founder+'。'))
      note.extra=say('Care and construction continue without '+founder+'.',founder+'离开后，居民仍会治病和建设。')
      break
    case 'homes':
    case 'orchard':
    case 'sanctuary':
      note.art=districtPortrait(event)
      note.title=town+' · '+milestone(event,name)
      note.detail=quote(name,event==='homes'?
        say('Our neighbors built cottages by the lodge.', '镇上的人给疗愈所旁添了几间新房。'):
        event==='orchard'?say('We grow our own medicine now.', '现在药材可以自己种了。'):
          say('We can send medicine to our neighbors.', '我们可以派药车去支援邻镇了。'))
      note.extra=say('B → Captain · See what the town is building','B → 队长 · 查看本地建设进度')
      break
    case 'sent':
    case 'lost':
    case 'delivered':
      note.art=districtPortrait('sanctuary')
      note.title=event==='sent'?reliefName():milestone(event,name)
      note.detail=town+' → '+destination
      note.tone=event==='lost'?'danger':event==='delivered'?'gold':undefined
      if(e.healed)note.extra='+'+e.healed+say(' HP restored',' 生命已恢复')
      break
    case 'return':{
      const changes=Array.from(new Set(e.changes??[]))
      const latest=changes.slice().reverse().find(k=>k==='homes'||k==='orchard'||k==='sanctuary')
      if(latest)note.art=districtPortrait(latest)
      note.title=say('Welcome back to ','欢迎回到')+town
      const work=changes.filter(k=>k!=='sent'||!changes.includes('delivered')).map(k=>milestone(k,name))
      if(e.opened)work.unshift(say('Healing Lodge opened','疗愈所开张'))
      note.detail=work.length?(latest&&!changes.includes('successor')?name+' · ':'')+work.slice(-3).join(' · '):
        !e.stage?say('The lodge is still under construction.','疗愈所还在建设中。'):
          e.stage===2?say(name+' is learning medicine.',name+'正在学医。'):name+say(' · Healing Lodge',' · 疗愈所')
      note.extra=[e.before!==undefined&&say('Population ','人口 ')+e.before+' → '+e.population,
        e.healed&&e.healed+say(' HP restored',' 生命已恢复'),
        !changes.includes('successor')&&name!==founder&&say('Trained by '+founder,'师从'+founder)].filter(Boolean).join('　')
      if(changes.includes('successor')&&!changes.includes('independent'))note.extra+=say('　B → Captain · Recall '+founder,'　B → 队长 · 召回'+founder)
      break
    }
  }
  return note
}
