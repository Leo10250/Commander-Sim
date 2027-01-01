import {kindIndex} from '../game/content'
import {defaultFlag,flagChoices,type FlagDesign} from '../game/flagDesign'
import {foundingDeeds,traditions,type Tradition} from '../game/founding'
import type {Frame,Side} from '../game/model'
import {say,t} from '../i18n'
import {miniFigure} from './basinArt'
import {councilScene} from './councilScene'
import type {FieldAction} from './fieldActions'
import {deedText,homeland,royalOrder} from './foundingText'
import {districtName,townName,traditionName} from './frontierText'
import {icon} from './icons'
import {traditionSeal} from './kingdomStories'
import {localSeat} from './playerColors'
import {flagPreview} from './townFlags'
import {deedTrail} from './trails'
import './council.css'
const lock='<svg class="ico" aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M3 7V3h2V1h6v2h2v4h2v8H1V7zm2 0h6V3H5z" fill-rule="evenodd"/></svg>'

function raidLesson(kind:Tradition){
  const order=royalOrder(kind)
  const effect=kind==='orcHunter'?
    say('Hunters focus fire on the wounded giant for 4s.','猎手集火受伤的巨人 4 秒。'):
    kind==='healer'?say('Gain a shield. Nearby healers restore allies to full health.','自己获得护盾，附近的治疗师给友军回满血。'):order.effect
  return `<div class="oath-trial"><strong>${say('Practice · An enemy giant attacks from the east 3s after founding.','教学演练 · 建国 3 秒后，敌方巨人从东边来袭。')}</strong>
    <span><kbd>R</kbd> ${say('Sound the '+order.name+' horn. ','吹响「'+order.name+'」号角，')}${effect}</span></div>`
}

const parts=['shape','pattern','emblem'] as const
const flagOptions=()=>({
  shape:{label:say('Shape','旗形'),values:[say('Square','方旗'),say('Pointed','尖尾'),say('Swallowtail','燕尾')]},
  pattern:{label:say('Pattern','底纹'),values:[say('Solid','纯色'),say('Diagonal','斜带'),say('Stripe','横带'),say('Border','镶边')]},
  emblem:{label:say('Emblem','徽章'),values:[say('Crown','王冠'),say('Sword','剑'),say('Star','星'),say('Wings','翼'),say('Shield','盾'),say('Flame','火焰')]},
})

// Reopening the council in this round restores the local draft. The HUD
// element goes away with the game, so drafts cannot carry into a new room.
const drafts=new WeakMap<HTMLElement,{round:number;seat:Side;shared:boolean;flag:FlagDesign}>()

// Two seats stay visible. Selecting a third tradition replaces only the
// unselected one, so any two can be compared without a separate submenu.
export class Council {
  private eligible:Tradition[]
  private options:Tradition[]
  private seats:number[]=[0,1]
  private selected=0
  private reviewing=false
  private seat:Side
  private shared:boolean
  private flag:FlagDesign
  private fields=flagOptions()
  constructor(private menu:HTMLElement,private f:Frame,private more:boolean,
    private leave:()=>void,private nearby:()=>void,private execute:(choice:FieldAction)=>void){
    const j=f.basin!.journey!
    this.shared=!!f.partner&&!j.realms
    this.seat=this.shared?0:localSeat(f)
    const draft=drafts.get(menu)
    this.flag=draft&&draft.round===f.round&&draft.seat===this.seat&&draft.shared===this.shared?
      draft.flag:defaultFlag(this.seat,this.shared)
    this.eligible=traditions(j.founding!)
    this.options=j.founding?.undying?this.eligible:[...this.eligible,...foundingDeeds.filter(k=>!this.eligible.includes(k))]
    if(j.founding?.undying)this.reviewing=true
    this.render()
  }
  back(){
    if(!this.reviewing||this.options.length===1)return this.leave()
    this.reviewing=false
    this.render()
  }
  private select(index:number){
    if(this.reviewing||!this.options[index]||this.selected===index)return
    if(!this.seats.includes(index))this.seats[this.seats.indexOf(this.selected)===0?1:0]=index
    this.selected=index
    this.render()
  }
  private confirm(){
    const kind=this.options[this.selected]
    if(!this.eligible.includes(kind)){
      const lead=deedTrail(this.f,'deed/'+kind)
      if(lead)this.execute({id:'track',label:lead.title,track:lead.target})
      return
    }
    if(!this.reviewing){
      this.reviewing=true
      this.render()
      return
    }
    this.execute({id:'council',label:traditionName(kind),message:{type:'pledge',round:this.f.round,
      town:this.f.basin!.journey!.seat,banner:kindIndex[kind],flag:{...this.flag}}})
  }
  click(btn:HTMLButtonElement){
    if(this.reviewing&&btn.dataset.council==='random'){
      btn.focus({preventScroll:true})
      const next={...this.flag}
      for(const part of parts)next[part]=Math.floor(Math.random()*flagChoices[part])
      if(parts.every(part=>next[part]===this.flag[part]))next.emblem=(next.emblem+1)%flagChoices.emblem
      return this.updateFlag(next)
    }
    if(this.reviewing&&btn.dataset.step){
      const row=btn.closest<HTMLElement>('[data-flag-part]')
      const part=parts.find(k=>k===row?.dataset.flagPart)
      if(!part)return
      btn.focus({preventScroll:true})
      const n=flagChoices[part]
      return this.updateFlag({...this.flag,[part]:(this.flag[part]+Number(btn.dataset.step)+n)%n})
    }
    if(btn.dataset.oath!==undefined)this.select(Number(btn.dataset.oath))
    if(btn.dataset.council==='confirm'||btn.dataset.council==='track')this.confirm()
    if(btn.dataset.council==='nearby')this.nearby()
  }
  key(code:string){
    if(code==='Escape')return this.back()
    if(code==='KeyF')return this.confirm()
    if(code==='PageUp'||code==='PageDown'){
      const body=this.menu.querySelector<HTMLElement>('.council-body')!
      body.scrollTop+=(code==='PageUp'?-1:1)*body.clientHeight*.85
      return
    }
    if(this.reviewing)return this.flagKey(code)
    if(code==='Enter'||code==='NumpadEnter')return this.confirm()
    if(this.more&&code==='KeyN')return this.nearby()
    if(/^(Digit|Numpad)[1-5]$/.test(code))this.select(+code.slice(-1)-1)
    if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Tab'].includes(code)){
      const offset=code==='ArrowUp'||code==='ArrowLeft'?-1:1
      this.select((this.selected+offset+this.options.length)%this.options.length)
    }
  }
  private flagKey(code:string){
    const active=document.activeElement
    const focus=active instanceof HTMLButtonElement&&this.menu.contains(active)?active:undefined
    if(['Enter','NumpadEnter','Space'].includes(code)){
      if(focus)return focus.click()
      if(code!=='Space')this.confirm()
      return
    }
    if(code==='Tab')return this.menu.querySelector<HTMLButtonElement>('[data-step]')!.focus()
    if(code==='KeyS')return this.menu.querySelector<HTMLButtonElement>('[data-council=random]')!.click()
    if(!code.startsWith('Arrow'))return
    const row=focus?.closest<HTMLElement>('[data-flag-part]')
    let index=Math.max(0,parts.findIndex(k=>k===row?.dataset.flagPart))
    const move=code==='ArrowUp'||code==='ArrowDown'
    if(move)index=(index+(code==='ArrowDown'?1:-1)+parts.length)%parts.length
    const step=move?focus?.dataset.step??'1':code==='ArrowLeft'?'-1':'1'
    const button=this.menu.querySelector<HTMLButtonElement>(`[data-flag-part="${parts[index]}"] [data-step="${step}"]`)!
    button.focus()
    if(!move)button.click()
  }
  private description(){
    return parts.map(k=>this.fields[k].values[this.flag[k]]).join(' · ')
  }
  private updateFlag(flag:FlagDesign){
    this.flag=flag
    drafts.set(this.menu,{round:this.f.round,seat:this.seat,shared:this.shared,flag})
    // Keep focus and scroll position steady when stepping through designs.
    for(const part of parts){
      const value=this.menu.querySelector<HTMLOutputElement>(`[data-flag-part="${part}"] output`)!
      if(value.dataset.index===String(flag[part]))continue
      value.dataset.index=String(flag[part])
      value.value=this.fields[part].values[flag[part]]
    }
    const img=this.menu.querySelector<HTMLImageElement>('.flag-preview img')!
    img.src=flagPreview(flag,this.seat,this.shared)
    img.alt=this.description()
  }
  private flagEditor(){
    const title=this.shared?say('Shared flag','共同旗帜'):say('Kingdom flag','王国旗帜')
    const rows=parts.map(part=>{
      const {label,values}=this.fields[part],index=this.flag[part]
      const arrow=(step:number)=>{
        const name=step<0?say('Previous '+part,'上一个'+label):say('Next '+part,'下一个'+label)
        return `<button class="ui-button" type="button" data-step="${step}" aria-label="${name}" aria-controls="flag-${part}">${icon('arrow')}</button>`
      }
      return `<div data-flag-part="${part}" role="group" aria-label="${label}">
        <span>${label}</span>${arrow(-1)}<output id="flag-${part}" data-index="${index}">${values[index]}</output>${arrow(1)}
      </div>`
    }).join('')
    return `<div class="flag-editor">
      <div class="flag-head"><h3>${title}</h3><button class="ui-button" type="button" data-council="random"><kbd>S</kbd>${say('Shuffle','随机')}</button></div>
      <div class="flag-preview"><img draggable="false" src="${flagPreview(this.flag,this.seat,this.shared)}" alt="${this.description()}"></div>
      <div class="flag-controls">${rows}</div>
      ${this.shared?`<small>${say('Both rulers must agree to this flag and tradition.','两人同意后才会采用这面旗帜和立国传统。')}</small>`:''}
    </div>`
  }
  private card(i:number){
    const kind=this.options[i],order=royalOrder(kind),available=this.eligible.includes(kind)
    const b=this.f.basin!,j=b.journey!,founding=j.founding!,town=founding.deeds[kind]?.town
    const proof=deedText(kind,available,town===undefined?'':townName(b.frontier!.towns[town]),!!j.realms)
    const recruit=!available?say('If chosen','立国兵种'):j.realms?say('Joins if space allows','有空位时加入'):
      founding.full?say('Future recruits','后续招募'):say('Joins your party','加入队伍')
    return `<button class="oath-card ui-button" data-oath="${i}" data-kind="${kind}" aria-pressed="${i===this.selected}" ${this.reviewing?'disabled':''}>
      <span class="oath-scene" style="background-image:url(${councilScene(kind)})">${miniFigure(kind)}</span>
      <span class="oath-copy">
        <strong>${traditionName(kind)}</strong>
        <span class="oath-deed ${available?'earned':''}">${available?icon('check'):lock}${proof}</span>
        <span class="oath-fact">${icon('create')}<b>${districtName(kind)}</b></span>
        <span class="oath-note">${homeland(kind)}</span>
        <span class="oath-fact">${icon('people')}<b>${t(kind)}</b> · ${recruit}</span>
        <span class="oath-fact horn-order"><kbd>R</kbd><b>${order.name}</b></span>
        <span class="oath-note">${order.effect}</span>
      </span></button>`
  }
  private render(){
    const j=this.f.basin!.journey!,kind=this.options[this.selected],name=traditionName(kind)
    const home=townName(this.f.basin!.frontier!.towns[j.seat])
    const yes=this.eligible.includes(kind),review=this.reviewing
    const question=review?say('Found the '+name+'?','建立'+name+'？'):
      say('Which tradition will shape your kingdom?','哪项传统将塑造你的王国？')
    const troops=j.founding!.full?say('Roster full. You keep every soldier and workshop.','军队已满，保留所有士兵和工坊。'):
      say('You keep your soldiers, veterans and workshops.','保留现有士兵、老兵与工坊。')
    const learned=j.schools.length?say('Training retained · ','保留军学 · ')+j.schools.map(k=>t(k)).join(' · '):
      say('Your towns will favor the chosen recruit.','城镇将优先训练你所选择的兵种。')
    const tabs=this.options.map((k,i)=>`<button data-oath="${i}" aria-pressed="${i===this.selected}" class="ui-button${this.eligible.includes(k)?'':' locked'}">
      <kbd>${i+1}</kbd>${traditionSeal(k)}${traditionName(k)}${this.eligible.includes(k)?'':lock}</button>`).join('')
    const lead=yes?undefined:deedTrail(this.f,'deed/'+kind)
    const action=review?this.shared?say('Propose oath','提议立国'):say('Swear the oath','立誓建国'):lead?say('Track ','追踪')+lead.mark:say('Review oath','查看誓言')
    const back=review&&this.options.length>1?say('Back','返回'):say('Leave','离开')
    const note=review&&this.shared?say('Stay by the council until your co-ruler agrees. This choice binds both armies.','请留在议会旁等候同意。立国传统会影响双方的军队。'):
      review?say('Your founding tradition is permanent.','立国传统一经选定，无法更改。'):
      !yes?(lead?say('Leave to earn this tradition. You can return.','离开并完成壮举后再回来立誓。'):
        kind==='healer'?say('Protect fleeing families when an orchard town is raided.','果园村镇遭袭时，护送逃难的村民。'):
        kind==='fireDrake'?say('Travel and fight alongside your dragon.','与龙并肩战斗，同行成长。'):
          say('Return after this deed to take the oath.','完成此壮举后再回来立誓。')):
      '<span class="oath-keys">'+say('← → Compare · ','← → 比较 · ')+'</span>'+say('Choose one tradition','选择一种传统')
    this.menu.innerHTML=`<section class="council ui-sheet" data-stage="${review?'oath':'compare'}">
      <header><div><small>${home} · ${say('Founding council','立国议会')}</small><h2 id="road-title">${question}</h2></div>
        ${this.more&&!review?`<button class="ui-button" data-council="nearby">${say('Nearby','附近')}<kbd>N</kbd></button>`:''}
        <button class="ui-button" data-road="close">${back}<kbd>Esc</kbd></button></header>
      <div class="council-body">
      ${review?'':'<div class="oath-list ui-group">'+tabs+'</div>'}
      <div class="oath-pair">${review?this.flagEditor()+this.card(this.selected):this.seats.map(i=>this.card(i)).join('')}</div>
      <div class="oath-keep"><b>${troops}</b><span>${learned}</span></div>
      ${review&&j.heart?.trial==='council'?raidLesson(kind):''}
      </div>
      <footer><span>${note}</span>${yes||lead?`<button class="ui-button${yes?' primary':''}" data-council="${yes?'confirm':'track'}"><kbd>F</kbd>${action}</button>`:''}</footer>
    </section>`
    if(review){
      const root=this.menu.querySelector<HTMLElement>('.council')!
      // The field command handler blurs every button it receives. Keep the
      // editor's clicks local so arrows and Enter stay on the chosen row.
      root.querySelector<HTMLElement>('.flag-editor')!.onclick=e=>{
        const button=(e.target as Element).closest('button')
        if(!button)return
        e.stopPropagation()
        this.click(button)
      }
      // The field normally consumes Tab. Keep native forward/backward focus
      // within the editor, including the Back and Swear buttons.
      root.onkeydown=e=>{
        if(e.key!=='Tab')return
        e.stopPropagation()
        const buttons=root.querySelectorAll<HTMLButtonElement>('button:enabled')
        const first=buttons[0],last=buttons[buttons.length-1]
        if(document.activeElement===(e.shiftKey?first:last)){
          e.preventDefault()
          const next=e.shiftKey?last:first
          next.focus()
        }
      }
    }
  }
}
