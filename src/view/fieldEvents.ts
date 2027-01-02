import type { Frame } from '../game/model'
import { say } from '../i18n'
import { armyPlaces, crownProgress } from './crownChoices'
import { itemIcon } from './treasureArt'
import { icon } from './icons'
import { traditionSeal } from './kingdomStories'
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
  if(a.message.expect==='throne')return say('The Eternal Crown','永恒王冠的抉择')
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
      const dead=f.basin!.journey!.afterlife!,c=dead.crown
      const progress=c.stage?(a.remote?say('Rank ','阶位 '):say('Eternal Crown ','永恒王冠 '))+['','I','II','III','IV','V'][c.stage]+' · '+crownProgress(c)+'\n':''
      const effect=m.expect==='throne'?say('The Crown commands fallen souls. This choice is permanent. Leave to decide later.',
          '王冠能号令亡魂。确认后无法更改，也可离开，稍后再决定。'):
        m.expect!=='crown'?c.path==='mercy'?say('Your vow allows you to free this bell.','你已立下安息之誓，可解放这座丧钟。'):
        m.convert?say('Both choices reclaim the bell. Binding permanently transforms your kingdom and army.',
          '两种选择都能收复丧钟。收服亡者将永久改变王国与军队。'):
        say('Reclaim this bell. Choose its fate once.','收复丧钟，决定此地的归属。'):
        c.path==='mercy'?say('You renounced summoning. Release souls to heal and gain strength.','已放弃召唤。安息仪式可治疗友军、提升王冠。'):
        a.remote?say('No graves in reach. A wall shares the Crown cooldown.','附近没有遗骸。骨墙与王冠仪式共用冷却。'):
        dead.ranks&&dead.ranks.used>=dead.ranks.limit?armyPlaces(dead)+say(' · Army full. Grow your army limit or wait for a vacancy to summon.',
          ' · 兵额已满。提升兵力上限或等到有空位再召唤。'):
        g.items.length===1?say('Only release is available at this rank. It spends the grave and empowers the Crown.',
          '当前阶位只能让这些亡魂安息，消耗遗骸并提升王冠。'):
        say('Each grave can be used once. Both rites empower the Crown.','每具遗骸只能用一次，两种仪式都能提升王冠。')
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
      const i=slot++,m=a.message
      const art=a.art??(a.item?itemIcon(a.item):m?.type==='rite'?
        (m.mercy?icon('heart'):traditionSeal('graveKnight')):'')
      const key=i<9?'<kbd>'+(i+1)+'</kbd>':''
      if(single)return a.detail?`<div class="road-summary ui-card">${art}<span>${a.detail}</span></div>`:''
      return `<button class="ui-button" data-option="${i}" aria-pressed="false">${art}<span>${a.label}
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
