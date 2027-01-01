import { danger } from './guidance'
import {inCollection,pieces,type RelicId} from '../game/relics'
import {handoff,handoffKey} from './captainGear'
import type { Frame } from '../game/model'
import { armors, slots, slotOf, weapons, type Blade, type Suit, type Hoard, type Find, type Slot } from '../game/treasures'
import { gearComparison } from './gearComparison'
import { acceptsChoice, type WeaponDecision } from '../game/weaponChoice'
import { weaponOffer, weaponStyle } from './weaponOffer'
import './weaponOffer.css'
import { t, say, zh } from '../i18n'
import { miniFigure } from './basinArt'
import { itemIcon, light, shine } from './treasureArt'
import { locality, regionName } from './regions'
import { itemName, description } from './treasureText'
import { canLearn, pointsLeft, talentRank, type Branch, type Learn } from '../game/talents'
import { talentChoices, talentTree } from './talentTree'
import { weaponIcon } from './heroWeapon'
import './armory.css'

const slotName=(slot:Slot)=>slot==='armor'?say('Armor','防具'):slot==='weapon'?say('Weapon','武器'):say('Familiar','灵宠')
const firstSlot=(items:Find[])=>slots.find(slot=>items.some(id=>slotOf(id)===slot))??'weapon'
const original=(v:Hoard,slot:Slot)=>slot==='familiar'?say('Travel alone','收起灵宠'):t(v.original[slot])
const icon=(id:Find)=>`<i style="--tone:${shine(id)}">${itemIcon(id)}</i>`

// Compare unbuffed physical hits alongside each item's separate magic effect.
function equipmentStats(f:Frame,slot:Slot,id:Find|null){
  const starter=f.basin!.journey!.hoard.original
  if(slot==='familiar')return ''
  if(slot==='armor'){
    const armor=id?armors[id as Suit]:starter.armor
    return (id?t(armor):'')+gearComparison(f,{armor})
  }
  const blade=id as Blade|null
  const weapon=blade?weapons[blade]:starter.weapon
  return weaponStyle(weapon,blade??undefined)+gearComparison(f,{weapon})
}

// Pixel ridge behind the actual equipped sprite. Paint once per bag.
function landscape(canvas:HTMLCanvasElement) {
  const g=canvas.getContext('2d')!
  const w=canvas.width=148,h=canvas.height=99
  const grad=g.createLinearGradient(0,0,0,h)
  for(const [at,color] of ['#282952','#904b7d','#ff9460','#fff09a'].entries())grad.addColorStop(at/3,color)
  g.fillStyle=grad;g.fillRect(0,0,w,h)
  for(let i=0;i<37;i++){
    g.fillStyle=i%2?'#ffe58b':'#dfa5ba'
    g.fillRect(i*41%w,i*i*13%46,1,1)
  }
  g.fillStyle='#fff1ae'
  for(let y=-18;y<=18;y++){
    const r=Math.floor(Math.sqrt(18*18-y*y))
    if(y<4||y%4)g.fillRect(107-r,50+y,r*2,1)
  }
  for(const [i,color] of ['#a65765','#66365a','#37274b','#172139'].entries()){
    g.fillStyle=color
    for(let x=0;x<w;x++){
      const y=Math.round(57+i*10-10*Math.sin(.064*x+i*2)-6*Math.sin(x*.15-i*3))
      g.fillRect(x,y,1,99)
      if(i===3 && x%6===1){
        for(let j=0;j<9+x%9;j++)g.fillRect(x-Math.floor(j/4),y+j-8-x%9,1+2*Math.floor(j/4),2)
      }
    }
  }
  g.fillStyle='#171931';g.fillRect(0,89,w,10)
  g.fillStyle='#634458';g.fillRect(36,84,79,4)
  g.fillStyle='#ed9b69';g.fillRect(40,83,71,2)
  g.fillStyle='#27233e';g.fillRect(32,87,88,8)
}

export class Armory {
  planning?:(open:boolean)=>void
  learn?:(order:Learn)=>void
  chooseWeapon?:(order:WeaponDecision)=>void
  private tree=false
  private quick=false
  private choiceKey=''
  lastPrompt=0
  skipInitial=false
  private safeAfter=0
  readyForSkills?:()=>boolean
  private choices:HTMLElement
  private layout:HTMLElement
  private title:string
  bestow?:(id:RelicId,serial:number,action:'lend'|'recover')=>void
  private tab:Slot='weapon'
  private panel:HTMLElement
  private trigger:HTMLButtonElement
  private preview:HTMLElement
  private list:HTMLElement
  private notice:HTMLElement
  private pickup:HTMLElement
  private f?:Frame
  private signature=''
  private openedAt=-1
  constructor(root:HTMLElement,private wear:(slot:Slot,id:Find|null)=>void,expedition=false) {
    const title=expedition?say('My gear','我的装备'):say('Equipment','装备')
    this.title=title
    root.insertAdjacentHTML('beforeend',`
      <button type="button" id="kit-key" hidden data-kit="toggle"></button>
      <div id="kit-notice" role="status" hidden></div>
      <aside id="weapon-offer" class="ui-card" hidden aria-label="${say('New weapon','新武器')}" aria-live="polite"></aside>
      <section id="armory" hidden role="dialog" aria-label="${title}">
        <article class="ui-sheet">
          <header><strong>${title}</strong><span>${expedition ? say('Battle continues','战斗继续') : say('Paused','已暂停')}</span>
            <button class="ui-button" data-kit="close">${say('Resume','继续')} <kbd class="ui-key">U</kbd></button></header>
          <div class="skill-choices" hidden></div>
          <div class="kit-layout">
            <aside><div class="kit-land"><canvas></canvas><div class="kit-figure"></div></div>
            <div class="kit-tabs"></div></aside>
            <div class="kit-inventory"></div>
          </div>
          <footer>${say('Meet a captain, companion or elite to lend gear. One weapon each. Take it back in person.','靠近队长、同伴或精锐可托付装备。每人一把武器，可当面取回。')}</footer>
        </article>
      </section>`)
    this.panel=root.querySelector('#armory')!
    this.choices=this.panel.querySelector('.skill-choices')!
    this.layout=this.panel.querySelector('.kit-layout')!
    this.trigger=root.querySelector('#kit-key')!
    this.notice=root.querySelector('#kit-notice')!
    this.pickup=root.querySelector('#weapon-offer')!
    this.preview=this.panel.querySelector('.kit-figure')!
    this.list=this.panel.querySelector('.kit-inventory')!
    landscape(this.panel.querySelector('canvas')!)
  }
  get open(){return !this.panel.hidden}
  close(){
    if(!this.open)return
    this.panel.hidden=true
    const quick=this.quick
    this.quick=false
    this.choices.replaceChildren()
    this.choiceKey=''
    this.planning?.(false)
    if(!quick&&!this.trigger.hidden)this.trigger.focus({preventScroll:true})
  }
  press(what:string) {
    const v=this.f?.basin?.journey?.hoard
    if(!v)return
    if(!this.open&&what.startsWith('pick-')){
      const [,action,id,at]=what.split('-')
      const f=this.f!
      const order:WeaponDecision={type:'weaponChoice',round:f.round,action:action as WeaponDecision['action'],id:id as Blade,at:Number(at)}
      if(acceptsChoice(v,order,f.tick))this.chooseWeapon?.(order)
      return
    }
    if(this.open&&(what.startsWith('give-')||what.startsWith('take-'))){
      const [,item,serial]=what.split('-')
      this.bestow?.(item as RelicId,Number(serial),what.startsWith('take-')?'recover':'lend')
      return
    }
    if(what==='close'||what==='toggle'&&this.open)return this.close()
    const h=this.f!.heroes[0], skills=h.growth!==undefined
    if(this.open && this.tree && what.startsWith('learn-')){
      const [,path,from,index]=what.split('-')
      const branch=path as Branch
      const order:Learn={type:'talent',branch,from:Number(from),round:this.f!.round}
      if(canLearn(h,order)&&Number(index)===talentRank(h,branch))this.learn?.(order)
      return
    }
    if(what==='talents' && !skills)return
    if(what==='talents' && this.open){
      this.quick=false
      this.tree=true
      this.draw()
      this.panel.querySelector<HTMLButtonElement>('[data-kit=talents]')!.focus({preventScroll:true})
      return
    }
    if(what==='toggle'||what==='talents'||what==='compare'||what==='prompt') {
      this.quick=what==='prompt'
      this.tree=skills && (this.quick||what==='talents'||what==='toggle'&&!v.offer&&pointsLeft(h)>0&&!h.back&&!!h.hp)
      this.planning?.(true)
      this.openedAt=v.latest?.at??-1
      this.panel.hidden=false
      this.notice.hidden=true
      if(v.offer || v.pending?.length && !v.latest)this.tab='weapon'
      else if(v.latest)this.tab=firstSlot(v.latest.items)
      if(v.offer||what==='compare')this.list.scrollTop=0
      this.draw()
      this.panel.querySelector<HTMLButtonElement>('[data-kit=close]')!.focus({preventScroll:true})
    } else if (this.open && slots.includes(what as Slot)) {
      this.tree=false
      this.tab=what as Slot
      this.draw()
    } else if(this.open && (what==='starter'||v.found.includes(what as Find))) {
      this.wear(this.tab,what==='starter'?null:what as Find)
    }
  }
  key(key:string, repeat=false, backwards=false) {
    if(key==='Tab'){
      const choices=[...this.panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter(el=>el.getClientRects().length)
      const i=choices.indexOf(document.activeElement as HTMLButtonElement)
      choices[(i+(backwards?-1:1)+choices.length)%choices.length]?.focus()
    }
    if(key==='Enter'||key==='Space')return false
    if(this.quick){
      if(!repeat && key==='Escape')this.close()
      if(!repeat && key==='KeyU')this.press('talents')
      return true
    }
    if(!repeat && (key==='KeyU'||key==='Escape')) this.close()
    if(!repeat && key==='Digit4')this.press('talents')
    if(!repeat && /^Digit[123]$/.test(key))this.press(slots[Number(key.slice(-1))-1])
    return true
  }

  get promptingSkills(){return this.open&&this.quick}

  // Called after story, culture and victory panels have had first refusal.
  // Mark a level as seen only once the choices are actually on screen.
  promptSkills() {
    const f=this.f, h=f?.heroes[0], b=f?.basin, j=b?.journey
    if(!f||!h?.growth||!j||this.open||h.growth<=this.lastPrompt||pointsLeft(h)<1)return
    if(!h.hp||h.back||h.slot>=0||f.outcome!==null||b.teams[0].editing>=0||b.onslaught?.frozen||
        j.pass?.panel||j.pass?.expedition||j.hoard.offer||!this.readyForSkills?.())return
    // Co-op keeps running while a menu is open. Save the point and leave
    // movement and attack inputs alone until this captain has a quiet moment.
    if(f.partner){
      if(h.act!=='idle'||danger(f,0))this.safeAfter=f.tick+120
      if(f.tick<this.safeAfter)return
    }
    this.press('prompt')
  }

  update(f:Frame) {
    // Mid-campaign scenarios supply a starting rank. Those points were not
    // just earned. A saved kingdom, in contrast, should offer its banked points.
    if(!this.f&&this.skipInitial)this.lastPrompt=f.heroes[0].growth??0
    this.f=f
    const v=f.basin?.journey?.hoard
    this.trigger.toggleAttribute('hidden', !v?.found.length)
    if(!v){
      this.pickup.toggleAttribute('hidden', true)
      this.notice.toggleAttribute('hidden', true)
      return
    }
    const {worn,latest}=v
    const recent=latest && latest.at!==this.openedAt && f.tick-latest.at<=285
    const relic=f.basin?.journey?.relic
    const h=f.heroes[0]
    if(this.quick&&(!h.hp||h.back||h.slot>=0||f.outcome!==null||pointsLeft(h)<=0||f.partner&&h.hurt>0))this.close()
    this.pickup.toggleAttribute('hidden', !v.offer || this.open || !h.hp || !!h.back || h.slot>=0 || !!f.basin?.journey?.pass?.expedition)
    const signature=[v.offer?.id,v.offer?.at,v.pending?.join(','),h.look,h.growth,h.talents,h.battleMarks,
      !!h.hp,!!h.back,f.basin?.teams[0].renown,v.found.length,worn.weapon,worn.armor,worn.familiar,latest?.at,
      recent,f.basin?.teams[0].mastery,relic&&this.open?handoffKey(f,relic):'',
      ...(relic?pieces(relic).map(r=>r.holder+r.at):[])].join('/')
    if(this.signature!==signature){
      this.signature=signature
      const id=worn.weapon??worn.armor??worn.familiar
      if(v.offer)this.pickup.innerHTML=weaponOffer(f,v.offer,weaponIcon)
      const slot=latest && recent && !v.offer ? firstSlot(latest.items) : undefined
      const shortcut=slot==='armor' || slot==='weapon'&&!f.basin?.journey?.opening ? slots.indexOf(slot)+1 : 0
      this.trigger.dataset.kit=shortcut||v.pending?.length&&!v.offer?'compare':'toggle'
      this.trigger.innerHTML=shortcut?
        say('Compare','比较')+' <kbd>U → '+shortcut+'</kbd>':
        (id?icon(id):'')+say('Gear','装备')+(v.pending?.length&&!v.offer?' •':'')+' <kbd>U</kbd>'
      if(latest) this.notice.innerHTML=`<strong>${latest.stored?say('Stored · U to equip','已收下 · 按 U 装备'):say('Equipped','已装备')+' · '+locality(latest,zh)}</strong>`+
        latest.items.map(it=>`<div>${icon(it)}<span><b style="color:${light(it)}">${itemName(it)}</b><small>${description(it,f.heroes[0])}</small></span></div>`).join('')
      if(this.open)this.draw()
    }
    this.notice.toggleAttribute('hidden', !!f.basin?.journey?.opening || this.open || !recent)
  }

  private draw() {
    const b=this.f!.basin!, v=b.journey!.hoard, team=b.teams[0]
    const {worn}=v, tab=this.tab
    const focus=this.panel.contains(document.activeElement) ? (document.activeElement as HTMLElement)?.dataset.kit : undefined
    const h=this.f!.heroes[0], skillTab=h.growth!==undefined, left=pointsLeft(h)
    if(this.tree&&left>0&&h.hp&&!h.back&&h.slot<0)this.lastPrompt=h.growth!
    const title=this.quick?say('Choose a skill','选择技能'):this.tree?say('Hero skills','英雄技能'):this.title
    this.panel.setAttribute('aria-label',title)
    this.panel.setAttribute('aria-modal','true')
    this.panel.querySelector('header strong')!.textContent=title
    this.panel.classList.toggle('talent-tree',this.tree&&!this.quick)
    this.panel.querySelector('footer')!.hidden=this.tree
    if(this.panel.classList.contains('quick-skills')!==this.quick){
      this.panel.classList.toggle('quick-skills',this.quick)
      this.layout.hidden=this.quick
      this.choices.hidden=!this.quick
      if(this.quick){
        this.list.replaceChildren()
        this.panel.querySelector('.kit-tabs')!.replaceChildren()
        this.panel.querySelector('article')!.scrollTop=0
      }else this.choices.replaceChildren()
      this.panel.querySelector('[data-kit=close]')!.innerHTML=this.quick?
        say('Later','稍后')+' <kbd class="ui-key">Esc</kbd>':say('Resume','继续')+' <kbd class="ui-key">U</kbd>'
      this.choiceKey=''
    }
    if(this.quick){
      const key=h.growth+'/'+h.talents
      if(key!==this.choiceKey){
        this.choiceKey=key
        this.choices.innerHTML=talentChoices(this.f!)
        if(focus?.startsWith('learn-'))this.panel.querySelector<HTMLButtonElement>('[data-kit=close]')!.focus({preventScroll:true})
      }
      return
    }
    const tabArt=(slot:Slot,id?:Find|null)=>skillTab&&slot==='weapon'?
      '<i>'+weaponIcon(id?weapons[id as Blade]:v.original.weapon,team.mastery,id as Blade||undefined)+'</i>':
      id?icon(id):'<i>—</i>'
    this.preview.innerHTML=miniFigure(team.plan.weapon,0,false,team.era,true,team.plan,team.mastery,team,worn,h.look)+
      (worn.familiar?itemIcon(worn.familiar):'')
    this.panel.querySelector('.kit-tabs')!.innerHTML=slots.map((slot,i)=>{
      const id=worn[slot]
      return `<button class="ui-button" data-kit="${slot}" aria-pressed="${!this.tree&&tab===slot}">${tabArt(slot,id)}
        <span><small>${slotName(slot)}${skillTab&&slot==='weapon'?' · Lv.'+(team.mastery+1):''}</small><b>${id?itemName(id):original(v,slot)}</b></span><kbd class="ui-key">${i+1}</kbd></button>`
    }).join('')+(skillTab?`<button class="ui-button" data-kit="talents" aria-pressed="${this.tree}"><i>${left?'+'+left:'✦'}</i>
      <span><small>${say('Skills','技能树')}</small><b>${left?say('Points ','可用技能点 ')+left:say('View paths','查看流派')}</b></span><kbd class="ui-key">4</kbd></button>`:'')
    if(this.tree){
      const offset=this.list.dataset.slot==='talents'?this.list.scrollTop:0
      this.list.dataset.slot='talents'
      this.list.innerHTML=talentTree(this.f!)
      this.list.scrollTop=offset
      if(focus){
        const selector=focus.startsWith('learn-')?'[data-kit^="learn-'+focus.split('-')[1]+'-"]:enabled':'[data-kit="'+focus+'"]'
        const target=this.panel.querySelector<HTMLButtonElement>(selector)??this.panel.querySelector<HTMLButtonElement>('[data-kit=talents]')
        target?.focus({preventScroll:true})
      }
      return
    }
    const choices:(Find|null)[]=v.found.filter(id=>slotOf(id)===tab).reverse()
    const compare=tab!=='familiar' && choices.length?say('± vs equipped','与当前装备相比'):''
    const header=`<h3>${slotName(tab)} · ${choices.length}<small>${compare}</small></h3>`
    choices.push(null)
    const scroll=this.list.dataset.slot===tab ? this.list.scrollTop : 0
    this.list.dataset.slot=tab
    this.list.innerHTML=header+choices.map(id=>{
      const equipped=(worn[tab]??null)===id
      const origin=id&&v.origins?.[id]
      const pending=id && tab==='weapon' && v.pending?.includes(id as Blade)
      const stats=equipmentStats(this.f!,tab,id)
      const relic=b.journey!.relic
      const r=id&&relic?inCollection(relic,id):undefined
      const away=r&&r.holder!=='you'
      const label=r?.holder==='courier'?say('In transit','运送中'):away?r.name||say('Dropped','已掉落'):equipped?say('Equipped','已装备'):say('Equip','装备')
      return `<button class="ui-button" ${away?'disabled':''} data-kit="${id??'starter'}" aria-pressed="${equipped}">
        ${tabArt(tab,id)}
        <span><b style="color:${id?light(id):'#dbeaff'}">${id?itemName(id):original(v,tab)}${pending?' · '+say('To review','待比较'):''}</b>
        ${stats?'<small class="kit-stats">'+stats+'</small>':''}
        <small>${origin?regionName(origin,zh)+' · ':''}${id?description(id,this.f!.heroes[0]):say('Starting loadout','初始装备')}</small></span>
        <em>${label}</em>
      </button>${r?handoff(this.f!,r):''}`
    }).join('')
    this.list.scrollTop=scroll
    if(focus)this.panel.querySelector<HTMLButtonElement>(`[data-kit="${focus}"]`)?.focus({preventScroll:true})
  }
}
