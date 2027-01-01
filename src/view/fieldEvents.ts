import type { Frame } from '../game/model'
import { say } from '../i18n'
import { crownProgress } from './crownChoices'
import { itemIcon } from './treasureArt'
import type { FieldAction } from './fieldActions'

export type FieldGroup = {
  id?:string
  title?:string
  intro?:string
  items:FieldAction[]
}

export const isRite=(a:FieldAction)=>a.message?.type==='rite'

export function riteTitle(a:FieldAction){
  if(a.message?.type!=='rite')return ''
  if(a.message.expect!=='crown')return say('The Black Bell','丧钟的归属')
  return a.remote?say('Eternal Crown','永恒王冠'):say('Souls on the battlefield','战场上的亡魂')
}

export function fieldGroups(f:Frame,options:FieldAction[]){
  const groups:FieldGroup[]=[]
  for(const a of options){
    const id=a.message?.type==='rite'?'rite/'+a.message.expect:undefined
    const group=id?groups.find(g=>g.id===id):undefined
    if(group)group.items.push(a)
    else groups.push({id,items:[a]})
  }
  for(const g of groups){
    const a=g.items[0], m=a.message
    if(m?.type==='rite'){
      g.title=riteTitle(a)
      const c=f.basin!.journey!.afterlife!.crown
      const progress=c.stage?(a.remote?say('Rank ','阶位 '):say('Eternal Crown ','永恒王冠 '))+['','I','II','III','IV','V'][c.stage]+' · '+crownProgress(c)+'\n':''
      const effect=m.expect!=='crown'?
        say('Choose once. Both retake the bell and keep your allegiance.','只能选一次。两种选择都收复丧钟，阵营不变。'):
        a.remote?say('No graves in reach. Both cast a wall and share a cooldown.','附近没有遗骸。两种仪式都会升起骨墙，共用冷却。'):
        g.items.length===1?say('Only release is available at this rank. It spends the grave and empowers the Crown.',
          '当前阶位只能让这些亡魂安息，消耗遗骸并提升王冠。'):
        say('Each grave can be used once. Both rites empower the Crown without changing sides.','每具遗骸只能用一次。两种仪式都提升王冠，阵营不变。')
      g.intro=progress+effect
    }
  }
  return groups
}

// Use the same flattened ordering for the buttons, their number keys and
// the command sent on confirmation, even when a quest has split a pair.
export function fieldMenu(f:Frame,options:FieldAction[]){
  const groups=fieldGroups(f,options),choices=groups.flatMap(g=>g.items)
  const title=groups.length===1?groups[0].title:undefined
  const single=options.length===1&&!title&&!choices[0].replacement
  let slot=0
  const rows=groups.map(group=>{
    const buttons=group.items.map(a=>{
      const i=slot++,art=a.art??(a.item?itemIcon(a.item):'')
      const key=i<9?'<kbd>'+(i+1)+'</kbd>':''
      if(single)return a.detail?`<div class="road-summary">${art}<span>${a.detail}</span></div>`:''
      return `<button data-option="${i}" aria-pressed="false">${art}<span>${a.label}
        ${a.detail?'<small>'+a.detail+'</small>':''}</span>${key}</button>`
    }).join('')
    if(!group.title)return buttons
    return `<div class="road-event" role="group" aria-label="${group.title}">
      ${title?'':'<strong>'+group.title+'</strong>'}<p>${group.intro}</p>${buttons}</div>`
  }).join('')
  // Never preselect an irreversible rite, even if only one is available.
  const initial=choices.length&&(isRite(choices[0])||choices[0].replacement)?-1:0
  return {choices,title,single,rows,initial}
}

export function moveFieldSelection(current:number,step:1|-1,total:number){
  if(current<0)return step>0?0:total-1
  return (current+step+total)%total
}
