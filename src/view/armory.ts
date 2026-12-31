import {pieces,type Legacy,type RelicId} from '../game/relics'
import {dist2} from '../game/model'
import type { Frame } from '../game/model'
import { armors, slots, slotOf, weapons, type Blade, type Suit, type Hoard, type Find, type Slot } from '../game/treasures'
import { armoring, recovery, recoverRate, strikePower } from '../game/skillRules'
import { t, say, zh } from '../i18n'
import { miniFigure } from './basinArt'
import { itemIcon, light, shine } from './treasureArt'
import { locality, regionName } from './regions'
import { itemName, description } from './treasureText'
import './armory.css'

const slotName=(slot:Slot)=>slot==='armor'?say('Armor','防具'):slot==='weapon'?say('Weapon','武器'):say('Familiar','灵宠')
const original=(v:Hoard,slot:Slot)=>slot==='familiar'?say('Travel alone','收起灵宠'):t(v.original[slot])
const icon=(id:Find)=>`<i style="--tone:${shine(id)}">${itemIcon(id)}</i>`

// Compare unbuffed physical hits alongside each item's separate magic effect.
function equipmentStats(f:Frame,slot:Slot,id:Find|null){
  const b=f.basin!,team=b.teams[0],starter=b.journey!.hoard.original
  if(!team.adventurer || slot==='familiar')return ''
  if(slot==='armor'){
    const armor=id?armors[id as Suit]:starter.armor
    const taken=Math.round(100*(armoring(armor)-1)),delay=Math.round(100*(recoverRate(armor)-1))
    if(!taken && !delay)return t(armor)+say(' · Standard protection and recovery',' · 标准防护与攻击后摇')
    const change=(n:number)=>(n>0?'+':'')+n+'%'
    return t(armor)+say(' · Damage taken ',' · 承伤 ')+change(taken)+
      say(' · Attack recovery time ',' · 攻击后摇 ')+change(delay)
  }
  const weapon=id?weapons[id as Blade]:starter.weapon
  const h={...f.heroes[0],weapon,kind:undefined,back:0}
  const power=(move:'light'|'heavy')=>strikePower(h,move,team,Infinity,true)
  return t(weapon)+say(' · Tap ',' · 轻击 ')+power('light')+say(' · Hold ',' · 蓄力 ')+power('heavy')+
    say(' · Tap recovery ',' · 轻击后摇 ')+recovery(h,'light',team).toFixed(2)+say('s','秒')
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
  bestow?:(id:RelicId,serial:number)=>void
  private tab:Slot='weapon'
  private panel:HTMLElement
  private trigger:HTMLButtonElement
  private preview:HTMLElement
  private list:HTMLElement
  private notice:HTMLElement
  private f?:Frame
  private signature=''
  private openedAt=-1
  constructor(root:HTMLElement,private wear:(slot:Slot,id:Find|null)=>void) {
    root.insertAdjacentHTML('beforeend',`
      <button type="button" id="kit-key" hidden data-kit="toggle"></button>
      <div id="kit-notice" role="status" hidden></div>
      <section id="armory" hidden role="dialog" aria-label="${say('Equipment','装备')}">
        <article>
          <header><strong>${say('Equipment','装备')}</strong><span>${say('Ⅱ Paused','Ⅱ 已暂停')}</span>
            <button data-kit="close">${say('Resume','继续')} <kbd>U</kbd></button></header>
          <div class="kit-layout">
            <aside><div class="kit-land"><canvas></canvas><div class="kit-figure"></div></div>
            <div class="kit-tabs"></div></aside>
            <div class="kit-inventory"></div>
          </div>
          <footer>${say('Personal finds equip immediately. Squad finds stay here. Visit a captain to lend or recover a relic.','亲自找到的装备会自动穿戴。小队带回的物品存放在这里。可当面将神器托付给队长，或取回神器。')}</footer>
        </article>
      </section>`)
    this.panel=root.querySelector('#armory')!
    this.trigger=root.querySelector('#kit-key')!
    this.notice=root.querySelector('#kit-notice')!
    this.preview=this.panel.querySelector('.kit-figure')!
    this.list=this.panel.querySelector('.kit-inventory')!
    landscape(this.panel.querySelector('canvas')!)
  }
  get open(){return !this.panel.hidden}
  close(){
    if(!this.open)return
    this.panel.hidden=true
    if(!this.trigger.hidden)this.trigger.focus({preventScroll:true})
    this.planning?.(false)
  }
  press(what:string) {
    const v=this.f?.basin?.journey?.hoard
    if(!v)return
    if(this.open&&what.startsWith('give-')){
      const [,item,serial]=what.split('-')
      this.bestow?.(item as RelicId,Number(serial))
      return
    }
    if(what==='close'||what==='toggle'&&this.open)return this.close()
    if(what==='toggle') {
      this.planning?.(true)
      this.openedAt=v.latest?.at??-1
      this.panel.hidden=false
      this.notice.hidden=true
      if(v.latest)this.tab=slotOf(v.latest.items[0])
      this.draw()
      this.panel.querySelector<HTMLButtonElement>('[data-kit=close]')!.focus({preventScroll:true})
    } else if (this.open && slots.includes(what as Slot)) {
      this.tab=what as Slot
      this.draw()
    } else if(this.open && (what==='starter'||v.found.includes(what as Find))) {
      this.wear(this.tab,what==='starter'?null:what as Find)
    }
  }
  key(key:string, repeat=false, backwards=false) {
    if(key==='Tab'){
      const choices=[...this.panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
      const i=choices.indexOf(document.activeElement as HTMLButtonElement)
      choices[(i+(backwards?-1:1)+choices.length)%choices.length]?.focus()
    }
    if(key==='Enter'||key==='Space')return false
    if(!repeat && (key==='KeyU'||key==='Escape')) this.close()
    if(!repeat && /^Digit[123]$/.test(key))this.press(slots[Number(key.slice(-1))-1])
    return true
  }

  update(f:Frame) {
    this.f=f
    const v=f.basin?.journey?.hoard
    this.trigger.hidden=!v?.found.length
    if(!v){this.notice.hidden=true;return}
    const {worn,latest}=v
    const relic=f.basin?.journey?.relic
    const signature=[v.found.length,worn.weapon,worn.armor,worn.familiar,latest?.at,
      ...(relic?pieces(relic).map(r=>r.holder+r.at):[])].join('/')
    if(this.signature!==signature){
      this.signature=signature
      const id=worn.weapon??worn.armor??worn.familiar
      this.trigger.innerHTML=(id?icon(id):'')+say('Gear','装备')+' <kbd>U</kbd>'
      if(latest) this.notice.innerHTML=`<strong>${latest.stored?say('Stored · U to equip','已收下 · 按 U 装备'):say('Equipped','已装备')+' · '+locality(latest,zh)}</strong>`+
        latest.items.map(it=>`<div>${icon(it)}<span><b style="color:${light(it)}">${itemName(it)}</b><small>${description(it,f.heroes[0])}</small></span></div>`).join('')
      if(this.open)this.draw()
    }
    this.notice.hidden=!!f.basin?.journey?.opening || this.open || !latest || f.tick-latest.at>285 || latest.at===this.openedAt
  }

  private handoff(r:Legacy){
    const f=this.f!,v=f.basin!.journey!.relic!
    const history=r.past.map(p=>p.holder==='enemy'?say('Rival army','敌军'):p.name||say('You','你'))
    const held=r.holder==='you'
    if(!held)history.push(r.name||(r.holder==='courier'?say('Your squad','你的小队'):say('Lost','失落')))
    if(r.tainted&&(held||r.holder==='ally'))history.push(say('Marked by the Unliving','亡者烙印'))
    const names=history.length?'<small class="kit-past">'+history.join('  →  ')+'</small>':''
    if(!held){
      const nearby=(r.holder==='captain'||r.holder==='ally')&&dist2(f.heroes[0],r)<=246**2
      const call=nearby?'<button data-kit="give-'+r.id+'-'+r.serial+'">'+say('Take back','取回')+'</button>':''
      return '<div class="kit-loan">'+names+call+'</div>'
    }
    const candidates=v.officers.filter(o=>!pieces(v).some(a=>a.serial===o.serial&&slotOf(a.id)===slotOf(r.id)))
    if(!candidates.length)return names
    const copy=say('If the captain falls, you or a squad can recover the relic.','若队长阵亡，可亲自或派小队找回神器。')
    const risk=candidates.some(p=>p.companion)?say(' Companions lose automatic recovery while carrying it.',' 携带神器时，同伴阵亡将无法自动复活。'):''
    return '<div class="kit-loan">'+names+'<small>'+copy+risk+'</small>'+
      candidates.map(o=>'<button data-kit="give-'+r.id+'-'+o.serial+'">'+say('Entrust to ','托付给 ')+o.name+'</button>').join('')+'</div>'
  }
  private draw() {
    const b=this.f!.basin!, v=b.journey!.hoard, team=b.teams[0]
    const {worn}=v, tab=this.tab
    const focus=this.panel.contains(document.activeElement) ? (document.activeElement as HTMLElement)?.dataset.kit : undefined
    this.preview.innerHTML=miniFigure(team.plan.weapon,0,false,team.era,true,team.plan,team.mastery,team,worn)+
      (worn.familiar?itemIcon(worn.familiar):'')
    this.panel.querySelector('.kit-tabs')!.innerHTML=slots.map((slot,i)=>{
      const id=worn[slot]
      return `<button data-kit="${slot}" aria-pressed="${tab===slot}">${id?icon(id):'<i>—</i>'}
        <span><small>${slotName(slot)}</small><b>${id?itemName(id):original(v,slot)}</b></span><kbd>${i+1}</kbd></button>`
    }).join('')
    const choices:(Find|null)[]=v.found.filter(id=>slotOf(id)===tab).reverse()
    const header=`<h3>${slotName(tab)}<small>${say('Found','已收集')} · ${choices.length}</small></h3>`
    choices.push(null)
    const scroll=this.list.dataset.slot===tab ? this.list.scrollTop : 0
    this.list.dataset.slot=tab
    this.list.innerHTML=header+choices.map(id=>{
      const equipped=(worn[tab]??null)===id
      const origin=id&&v.origins?.[id]
      const stats=equipmentStats(this.f!,tab,id)
      const relic=b.journey!.relic
      const r=id&&relic?pieces(relic).find(a=>a.id===id):undefined
      const away=r&&r.holder!=='you'
      const label=r?.holder==='courier'?say('In transit','运送中'):away?say('On loan','已托付'):equipped?say('Equipped','已装备'):say('Equip','装备')
      return `<button ${away?'disabled':''} data-kit="${id??'starter'}" aria-pressed="${equipped}">
        ${id?icon(id):'<i>—</i>'}
        <span><b style="color:${id?light(id):'#dbeaff'}">${id?itemName(id):original(v,tab)}</b>
        ${stats?'<small class="kit-stats">'+stats+'</small>':''}
        <small>${origin?regionName(origin,zh)+' · ':''}${id?description(id,this.f!.heroes[0]):say('Starting loadout','初始装备')}</small></span>
        <em>${label}</em>
      </button>${r?this.handoff(r):''}`
    }).join('')
    this.list.scrollTop=scroll
    if(focus)this.panel.querySelector<HTMLButtonElement>(`[data-kit="${focus}"]`)?.focus({preventScroll:true})
  }
}
