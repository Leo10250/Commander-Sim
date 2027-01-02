import { FAMILIES, PATHS, TECHNIQUES, majorFor, type Family, type Kind, type Lineage, type Path, type TeamView } from '../game/content'
import { synergyLabel, synergyText, towerText } from '../game/combinations'
import { lineageOptions } from '../game/lineage'
import { canBuild, plotLimit, structuresAt } from '../game/map'
import type { Frame, Side } from '../game/model'
import { detail, t, zh } from '../i18n'
import { miniFigure } from './basinArt'
import { counter, join, say } from './insight'
import { details } from './legendDetails'
import { realmName } from './frontierText'

const founding: Record<Family,[Kind,Kind]> = {
  industry:['knight','rifle'], arcane:['mage','healer'], savage:['orc','beast'],
}
const branches: Record<Path,[Kind,Kind]> = {
  modern:['gunner','artillery'], alien:['alienGuard','interceptor'], magic:['spellblade','tempest'],
  mythic:['drakeKnight','fireDrake'], horde:['furyAxe','wolfRider'], monster:['ravager','behemoth'],
}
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
  return `<button type="button" class="ui-button" data-lineage="${id}" aria-pressed="false">
    <span class="civ-pair">${portraits}</span>
    <b>${t(id)}</b>
    <span>${technique ? detail(technique) : join(...pair.map(k=>t(k)))}</span>
    ${technique ? '' : `<small>${path ? 'IV · '+t(majorFor(path)) : approach(family)}</small>`}
    <i aria-hidden="true">✓</i>
  </button>`
}

export class LineagePicker {
  planning?: (open: boolean) => void
  ready = () => true
  skipInitial:boolean|'checkpoint' = false
  lastPrompt?: Lineage
  private panel:HTMLElement
  private launcher:HTMLButtonElement
  private relic:HTMLElement
  private options:readonly Lineage[]=[]
  private selected?:Lineage
  private keyframe=''
  private team?:TeamView
  constructor(root:HTMLElement,private side:Side,private apply:(id:Lineage)=>void){
    this.launcher=root.querySelector('#lineage-toggle')!
    this.launcher.dataset.civ='toggle'
    this.launcher.setAttribute('aria-haspopup','dialog')
    this.launcher.setAttribute('aria-expanded','false')
    const layer=document.createElement('div')
    layer.className='lineage-layer'
    this.panel=document.createElement('section')
    this.panel.id='lineage'
    this.panel.className='ui-sheet'
    this.panel.hidden=true
    this.panel.tabIndex=-1
    this.panel.setAttribute('role','dialog')
    this.panel.setAttribute('aria-labelledby','lineage-title')
    layer.append(this.panel)
    root.append(layer)
    this.relic=root.querySelector('#legend-choice')!
  }
  get available(){return !!this.options.length}
  get open(){return !this.panel.hidden}
  toggle(){
    if(!this.available)return
    this.display(!this.open)
  }
  close() {
    this.display(false)
  }
  key(key:string,repeat=false,backwards=false){
    if(this.panel.hidden)return false
    if(key==='Escape') {
      if(!repeat)this.close()
      return true
    }
    if(key==='Tab' && this.planning){
      const buttons=[...this.panel.querySelectorAll<HTMLButtonElement>('button:enabled')]
      const index=buttons.findIndex(button=>button===document.activeElement)
      const next=backwards ? (index<=0?buttons.length-1:index-1) : (index+1)%buttons.length
      buttons[next].focus()
      return true
    }
    if(key==='BracketLeft'||key==='BracketRight'||(this.planning&&(key==='ArrowLeft'||key==='ArrowRight'))){
      if(!repeat){
        const offset=key.endsWith('Right')?1:-1
        const index=this.options.findIndex(k=>k===this.selected)
        const next=index<0 ? (offset>0?0:this.options.length-1) : (index+offset+this.options.length)%this.options.length
        this.panel.focus({preventScroll:true})
        this.preview(this.options[next])
      }
      return true
    }
    // Tabbed buttons keep native activation. Held keys never activate the
    // next decision, even if several eras were earned before choosing.
    if(key==='Enter'||key==='NumpadEnter'){
      if(repeat)return true
      if(document.activeElement instanceof HTMLButtonElement)return false
      this.confirm()
      return true
    }
    return false
  }
  preview(value:string){
    const id=this.options.find(k=>k===value)
    if(this.panel.hidden||!id||!this.team)return
    this.selected=id
    this.describe(this.team)
    this.panel.querySelector('.civ-preview')!.scrollIntoView({block:'nearest'})
  }
  confirm(){
    if(this.panel.hidden||!this.selected||!this.options.includes(this.selected))return
    this.apply(this.selected)
    this.close()
  }
  private display(open:boolean){
    const hideLauncher=open||!this.available
    if(this.launcher.hidden!==hideLauncher)this.launcher.hidden=hideLauncher
    if(this.open===open)return
    this.panel.hidden=!open
    this.launcher.setAttribute('aria-expanded',String(open))
    this.planning?.(open)
    if(open){
      this.lastPrompt=this.options[0]
      this.panel.setAttribute('aria-modal',String(!!this.planning))
      this.panel.focus({preventScroll:true})
    }
  }
  private describe(team:TeamView){
    const id=this.selected
    const adopt=this.panel.querySelector<HTMLButtonElement>('#lineage-confirm')!
    const result=this.panel.querySelector<HTMLElement>('.civ-preview')!
    for(const card of this.panel.querySelectorAll<HTMLButtonElement>('[data-lineage]')){
      card.setAttribute('aria-pressed',String(card.dataset.lineage===id))
    }
    adopt.disabled=!id
    if(!id){
      result.textContent=team.phase===0?say('Preview your army, towers and relic power.','选择后预览军队、箭塔与奇珍技能。'):
        team.phase===1?say('Preview a branch and its Era IV champion.','选择后预览分支及时代 IV 主力。'):
        say('Choose an extra bonus. Keep your branch.','额外获得一项加成，保留已有分支。')
      adopt.textContent=say('Select an option','请先选择')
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
        <span>${counter(path)}</span><span>${say('Era IV champion','时代 IV 主力')} · ${t(majorFor(path))}</span>`
    }else{
      result.innerHTML=`<b>${join(t(team.primary!),t(team.path!),'+ '+t(id))}</b><span>${counter(id)}</span>`
    }
  }
  update(frame:Frame,busy:boolean){
    const basin=frame.basin!,team=basin.teams[this.side]
    const current=!basin.ford && canBuild(basin,this.side) ? lineageOptions(team) : []
    // Fresh checkpoints can start several eras in. Only an actual unlock
    // or a restored save should interrupt play, never a staged starting roster.
    if(!this.team && this.skipInitial && (this.skipInitial==='checkpoint'||!team.advanceAt&&!team.chosenAt))
      this.lastPrompt=current[0]
    this.team=team
    const hero=frame.heroes[this.side], pass=basin.journey?.pass
    if(!current.length || frame.outcome!==null || !hero.hp || hero.back || hero.slot>=0 ||
       team.editing>=0 || basin.onslaught?.frozen || pass?.panel || pass?.expedition || basin.journey?.hoard.offer){
      this.options=[]
      this.selected=undefined
      this.keyframe=''
      this.display(false)
      return
    }
    const change=this.options[0]!==current[0]
    this.options=current
    if(change){
      this.selected=undefined
      // A partner may have spent this shared choice while it was open.
      this.close()
    }
    const kingdom=!this.side&&basin.journey?.founded?realmName(basin.journey):undefined
    const title=basin.firstAge&&team.phase===0?say('Army tradition','军备路线'):heading(team.phase)
    const used=structuresAt(basin,this.side,-1).length
    const key=join(current[0],team.legend?.id??'',String(team.era),String(used),kingdom??'')
    if(this.keyframe!==key){
      this.keyframe=key
      this.launcher.innerHTML=`<kbd>C</kbd> ${title}`
      const status=this.planning?say('Paused','已暂停'):say('Battle continues','战斗继续')
      const label=join(say('Era ','时代 ')+stage(team.phase),team.primary?t(team.primary):kingdom,status)
      const rule=join(kingdom&&!team.phase&&say('Your oath stands','王国誓言不变'),say('Permanent this battle','本局锁定'),say('No plot required','不占地块'))
      this.panel.innerHTML=`<header><div><span>${label}</span><h2 id="lineage-title">${title}</h2></div>
        <button type="button" class="ui-button" data-civ="later">${say('Later','稍后选择')} <kbd class="ui-key">Esc</kbd></button></header>
        <article>
          <div class="civ-options">${current.map(k=>choice(team,k,this.side)).join('')}</div>
          <div class="civ-preview" aria-live="polite"></div>
        </article>
        <footer>
          <button type="button" class="ui-button" data-office="open"><kbd class="ui-key">B</kbd> ${say('Build','建造')} ${used}/${plotLimit(-1,team.era)}</button>
          <span>${rule}</span>
          <button type="button" class="ui-button primary" id="lineage-confirm" data-civ="confirm"></button>
        </footer>`
      this.describe(team)
    }
    if(!this.open && this.lastPrompt===current[0])return
    this.display(!busy && this.relic.hidden && this.ready())
  }
}
