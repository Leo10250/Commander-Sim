import {kindIndex} from '../game/content'
import {foundingDeeds,traditions,type Tradition} from '../game/founding'
import type {Frame} from '../game/model'
import {say,t} from '../i18n'
import {miniFigure} from './basinArt'
import {councilScene} from './councilScene'
import type {FieldAction} from './fieldActions'
import {deedText,homeland,royalOrder} from './foundingText'
import {districtName,townName,traditionName} from './frontierText'
import {icon} from './icons'
import {traditionSeal} from './kingdomStories'
import {deedTrail} from './trails'
import './council.css'
const lock='<svg class="ico" aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M3 7V3h2V1h6v2h2v4h2v8H1V7zm2 0h6V3H5z" fill-rule="evenodd"/></svg>'

// Two seats stay visible. Selecting a third tradition replaces only the
// unselected one, so any two can be compared without a separate submenu.
export class Council {
  private eligible:Tradition[]
  private options:Tradition[]
  private seats:number[]=[0,1]
  private selected=0
  private reviewing=false
  constructor(private menu:HTMLElement,private f:Frame,private more:boolean,
    private leave:()=>void,private nearby:()=>void,private execute:(choice:FieldAction)=>void){
    this.eligible=traditions(f.basin!.journey!.founding!)
    this.options=[...this.eligible,...foundingDeeds.filter(k=>!this.eligible.includes(k))]
    this.render()
  }
  back(){
    if(!this.reviewing)return this.leave()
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
      town:this.f.basin!.journey!.seat,banner:kindIndex[kind]}})
  }
  click(btn:HTMLButtonElement){
    if(btn.dataset.oath!==undefined)this.select(Number(btn.dataset.oath))
    if(btn.dataset.council==='confirm'||btn.dataset.council==='track')this.confirm()
    if(btn.dataset.council==='nearby')this.nearby()
  }
  key(code:string){
    if(['KeyF','Enter','NumpadEnter'].includes(code))return this.confirm()
    if(this.reviewing)return
    if(this.more&&code==='KeyN')return this.nearby()
    if(/^(Digit|Numpad)[1-5]$/.test(code))this.select(+code.slice(-1)-1)
    if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Tab'].includes(code)){
      const offset=code==='ArrowUp'||code==='ArrowLeft'?-1:1
      this.select((this.selected+offset+this.options.length)%this.options.length)
    }
  }
  private card(i:number){
    const kind=this.options[i],order=royalOrder(kind),available=this.eligible.includes(kind)
    const b=this.f.basin!,j=b.journey!,founding=j.founding!,town=founding.deeds[kind]?.town
    const proof=deedText(kind,available,town===undefined?'':townName(b.frontier!.towns[town]))
    const recruit=!available?say('If chosen','立国兵种'):founding.full?say('Future recruits','后续招募'):say('Joins your party','加入队伍')
    return `<button class="oath-card" data-oath="${i}" data-kind="${kind}" aria-pressed="${i===this.selected}" ${this.reviewing?'disabled':''}>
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
    const tabs=this.options.map((k,i)=>`<button data-oath="${i}" aria-pressed="${i===this.selected}" class="${this.eligible.includes(k)?'':'locked'}">
      <kbd>${i+1}</kbd>${traditionSeal(k)}${traditionName(k)}${this.eligible.includes(k)?'':lock}</button>`).join('')
    const lead=yes?undefined:deedTrail(this.f,'deed/'+kind)
    const action=review?say('Swear the oath','立誓建国'):lead?say('Track ','追踪')+lead.mark:say('Review oath','查看誓言')
    const back=review?say('Back','返回'):say('Leave','离开')
    const note=review?say('Your founding tradition is permanent.','立国传统一经选定，无法更改。'):
      !yes?(lead?say('Leave to earn this tradition. You can return.','离开并完成壮举后再回来立誓。'):
        kind==='healer'?say('Protect fleeing families when an orchard town is raided.','果园村镇遭袭时，护送逃难的村民。'):
        kind==='fireDrake'?say('Travel and fight alongside your dragon.','与龙并肩战斗，同行成长。'):
          say('Return after this deed to take the oath.','完成此壮举后再回来立誓。')):
      say('← → Compare · Choose one tradition','← → 比较 · 选择一种传统')
    this.menu.innerHTML=`<section class="council" data-stage="${review?'oath':'compare'}">
      <header><div><small>${home} · ${say('Founding council','立国议会')}</small><h2 id="road-title">${question}</h2></div>
        ${this.more&&!review?`<button data-council="nearby">${say('Nearby','附近')}<kbd>N</kbd></button>`:''}
        <button data-road="close">${back}<kbd>Esc</kbd></button></header>
      ${review?'':'<div class="oath-list">'+tabs+'</div>'}
      <div class="oath-pair">${(review?[this.selected]:this.seats).map(i=>this.card(i)).join('')}</div>
      <div class="oath-keep"><b>${troops}</b><span>${learned}</span></div>
      ${review&&j.heart?.trial==='council'?'<div class="oath-trial">'+say('Raid from the east in 3s after the oath. Sound R when the giant appears.','立誓 3 秒后敌军从东边来袭。巨人出现时按 R。')+'</div>':''}
      <footer><span>${note}</span>${yes||lead?`<button data-council="${yes?'confirm':'track'}"><kbd>F</kbd>${action}</button>`:''}</footer>
    </section>`
  }
}
