import { FAMILIES, PATHS, TECHNIQUES, majorFor, type Family, type Kind, type Lineage, type Path, type TeamView } from '../game/content'
import { synergyLabel, synergyText, towerText } from '../game/combinations'
import { lineageOptions } from '../game/lineage'
import { canBuild, plotLimit, structuresAt } from '../game/map'
import type { Frame, Side } from '../game/model'
import { detail, t, zh } from '../i18n'
import { miniFigure } from './basinArt'
import { join, say } from './insight'
import { details } from './legendDetails'
import type { LegendHud } from './legendHud'
import { realmName } from './frontierText'

const founding: Record<Family,[Kind,Kind]> = {
  industry:['knight','rifle'], arcane:['mage','healer'], savage:['orc','beast'],
}
const branches: Record<Path,[Kind,Kind]> = {
  modern:['gunner','artillery'], alien:['alienGuard','interceptor'], magic:['spellblade','tempest'],
  mythic:['drakeKnight','fireDrake'], horde:['furyAxe','wolfRider'], monster:['ravager','behemoth'],
}
const colors = ['#ffca72','#7ae7ff','#ff916e']
const heading = (phase:number) => [
  say('Choose a civilization','选择文明'), say('Choose a branch','选择进化分支'), say('Borrow a technique','选择辅修科技'),
][phase]
const stage = (phase:number) => ['II','III','IV'][phase]
const approach = (family:Family) => ({
  industry:say('Heavy armor and rifle volleys','重甲推进，远程齐射'),
  arcane:say('Spells and sustained healing','法术轰击，持续治疗'),
  savage:say('Break through at close range','近身冲锋，撕开防线'),
})[family]

// These portraits depict the actual fighters on the chosen path. A relic
// changes their livery, but never removes an option from the list.
function choice(team:TeamView,id:Lineage,side:Side) {
  const path = PATHS.find(k=>k===id)
  const technique = TECHNIQUES.find(k=>k===id)
  const family = technique ? FAMILIES[TECHNIQUES.indexOf(technique)] : team.primary ?? id as Family
  const pair = path ? branches[path] : founding[family]
  const troops = path ? [pair[0],majorFor(path)] : pair
  const attire={...team,phase:team.phase+1, primary:team.primary??family,path:path??team.path}
  const portraits = troops.map(k=>miniFigure(k,side,false,team.era,false,undefined,0,attire)).join('')
  return `<button type="button" data-lineage="${id}" aria-pressed="false" style="--banner:${colors[FAMILIES.indexOf(family)]}">
    <span class="civ-pair">${portraits}</span>
    <b>${t(id)}</b>
    <span>${technique ? detail(technique) : join(...pair.map(k=>t(k)))}</span>
    ${technique ? '' : `<small>${path ? 'IV · '+t(majorFor(path)) : approach(family)}</small>`}
    <i aria-hidden="true">✓</i>
  </button>`
}

export class LineagePicker {
  planning?: (open: boolean) => void
  private panel:HTMLElement
  private launcher:HTMLButtonElement
  private relic:HTMLElement
  private options:readonly Lineage[]=[]
  private selected?:Lineage
  private expanded=false
  private keyframe=''
  private team?:TeamView
  private appliedAt=-1
  constructor(root:HTMLElement,private side:Side,private apply:(id:Lineage)=>void){
    this.launcher=root.querySelector('#lineage-toggle')!
    this.launcher.dataset.civ='toggle'
    this.panel=document.createElement('section')
    this.panel.id='lineage'
    this.panel.hidden=true
    this.panel.setAttribute('aria-labelledby','lineage-title')
    root.append(this.panel)
    this.relic=root.querySelector('#legend-choice')!
  }
  get available(){return !!this.options.length}
  toggle(){
    if(!this.available)return
    this.expanded=this.panel.hidden
    if (!this.expanded || this.planning) this.display(this.expanded)
  }
  close() {
    this.expanded = false
    this.display(false)
  }
  key(key:string,repeat=false){
    if(this.panel.hidden)return false
    if(key==='Escape') {
      this.toggle()
      return true
    }
    if(key==='BracketLeft'||key==='BracketRight'){
      if(!repeat){
        const offset=key==='BracketRight'?1:-1
        const index=this.options.findIndex(k=>k===this.selected)
        const next=index<0 ? (offset>0?0:this.options.length-1) : (index+offset+this.options.length)%this.options.length
        this.preview(this.options[next])
      }
      return true
    }
    // A held Enter cannot spend the next choice during a catch-up.
    if((key==='Enter'||key==='NumpadEnter')&&this.selected&&!(document.activeElement instanceof HTMLButtonElement)){
      if(!repeat)this.confirm()
      return true
    }
    return false
  }
  preview(value:string){
    const id=this.options.find(k=>k===value)
    if(this.panel.hidden||!id||!this.team)return
    this.selected=id
    this.describe(this.team)
    this.panel.querySelector('#lineage-confirm')!.scrollIntoView({block:'nearest'})
  }
  confirm(){
    if(this.panel.hidden||!this.selected||!this.options.includes(this.selected))return
    this.apply(this.selected)
  }
  private display(open:boolean){
    if(this.panel.hidden!==open&&this.launcher.hidden===(open||!this.available))return
    this.panel.hidden=!open
    this.launcher.hidden=open||!this.available
    this.launcher.setAttribute('aria-expanded',String(open))
    this.planning?.(open)
  }
  private describe(team:TeamView){
    const id=this.selected
    const adopt=this.panel.querySelector<HTMLButtonElement>('#lineage-confirm')!
    const result=this.panel.querySelector<HTMLElement>('.civ-preview')!
    for(const card of this.panel.querySelectorAll<HTMLButtonElement>('[data-lineage]')){
      const picked=card.dataset.lineage===id
      card.setAttribute('aria-pressed',String(picked))
      if(picked)this.panel.style.setProperty('--chosen',card.style.getPropertyValue('--banner'))
    }
    adopt.disabled=!id
    if(!id){
      this.panel.style.removeProperty('--chosen')
      result.textContent=team.phase===0?say('Preview your army, towers and relic power.','选择后预览军队、箭塔与奇珍技能。'):
        team.phase===1?say('Preview a branch and its Era IV champion.','选择后预览分支及时代 IV 主力。'):
        say('Choose an extra bonus. Keep your branch.','额外获得一项加成，保留已有分支。')
      adopt.textContent=say('Select an option above','请先选择')
      return
    }
    adopt.textContent=team.phase===0?say('Adopt '+t(id),'确立'+t(id)+'文明'):
      team.phase===1?say('Follow '+t(id),'选择'+t(id)+'分支'):say('Learn '+t(id),'习得'+t(id))
    const family=FAMILIES.find(k=>k===id)
    const path=PATHS.find(k=>k===id)
    if(family){
      const start=FAMILIES.indexOf(family)*2
      const power=team.legend?details(team.legend.id).power:say('Relic','奇珍')
      result.innerHTML=`<b>III · ${t(PATHS[start])} / ${t(PATHS[start+1])}</b>
        <span>${t('tower')} · ${towerText(family,zh)}</span>
        <span>H · ${power} + ${synergyLabel(family,zh)}</span><span>${synergyText(family,zh)}</span>`
    }else if(path){
      result.innerHTML=`<b>${t(team.primary!)} → ${t(path)}</b>
        <span>${say('Era IV champion','时代 IV 主力')} · ${t(majorFor(path))}</span><span>${detail(majorFor(path))}</span>`
    }else{
      result.innerHTML=`<b>${join(t(team.primary!),t(team.path!),'+ '+t(id))}</b><span>${detail(id)}</span>`
    }
  }
  update(frame:Frame,busy:boolean,legend?:LegendHud){
    const basin=frame.basin!,team=basin.teams[this.side]
    const current=canBuild(basin,this.side) ? lineageOptions(team) : []
    this.team=team
    if(!current.length){
      this.options=[]
      this.expanded=false
      this.selected=undefined
      this.keyframe=''
      this.display(false)
      return
    }
    const change=this.options[0]!==current[0]
    this.options=current
    if(change){
      this.expanded=!this.planning
      this.selected=undefined
      if(team.chosenAt!==undefined)this.appliedAt=team.chosenAt
      // If a previous discovery was left open, C gets its own prompt.
      // The unspent relic remains on the hotbar until claimed with H.
      if(!this.planning && team.relic && frame.tick-team.relic.since>60)legend?.close()
    }
    const kingdom=!this.side&&basin.journey?.founded?realmName(basin.journey):undefined
    const title=kingdom&&!team.phase?say('Military path','军事路线'):heading(team.phase)
    const used=structuresAt(basin,this.side,-1).length
    const key=join(current[0],team.legend?.id??'',String(team.era),String(used),kingdom??'')
    if(this.keyframe!==key){
      this.keyframe=key
      this.launcher.innerHTML=`<kbd>C</kbd> ${title}<span>◆</span>`
      this.panel.innerHTML=`<header><span>${this.planning ? say('Paused · ', '已暂停 · ') : ''}${stage(team.phase)} · ${team.primary?t(team.primary):kingdom??say('Civilization','文明')}</span>
        <button type="button" data-office="open"><kbd>B</kbd> ${say('Build','建造')} ${used}/${plotLimit(-1,team.era)}</button></header>
        <div class="civ-title"><b id="lineage-title">${title}</b>
        <button type="button" data-civ="later">${say('Later','稍后')} <kbd>C</kbd></button></div>
        <p>${kingdom&&!team.phase?say('Your oath stands. Choose how your army and towers develop.','王国誓言不变。选择军队与箭塔的发展方向。'):say('Pick one for this battle · No plot required',team.phase?'二选一 · 本局锁定 · 不占地块':'三选一 · 本局锁定 · 不占地块')}</p>
        ${current.map(k=>choice(team,k,this.side)).join('')}
        <div class="civ-preview" aria-live="polite"></div>
        <button type="button" id="lineage-confirm" data-civ="confirm"></button>`
      this.describe(team)
      if(change)this.panel.scrollTop=0
    }
    // A short moment to see the new troops before showing the next step.
    const ready = !!this.planning || this.appliedAt < 0 || frame.tick - this.appliedAt >= 75
    this.display(this.expanded && !busy && this.relic.hidden && ready)
  }
}
