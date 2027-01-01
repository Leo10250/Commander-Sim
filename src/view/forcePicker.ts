import { FIELD_ROLES, fieldRole, type FieldRole } from '../game/fieldRoles'
import { fieldSummons } from '../game/bannerRules'
import { ORDERS, type Frame, type Order, type Side } from '../game/model'
import { say, t } from '../i18n'
import { companyFigure } from './basinArt'
import { TYPES } from '../game/content'
import { rankRows } from './merit'
import { icon } from './icons'
import './forcePicker.css'

export type Force = 'all' | 'undead' | FieldRole
type Selection = Force | 'custom'

const figures = {
  infantry:'shield', cavalry:'cavalry', ranged:'archer', siege:'catapult', support:'healer', undead:'graveKnight'
} as const

function names() {
  return {
    all:say('All troops','全军'), infantry:say('Infantry','步兵'), cavalry:say('Cavalry','骑兵'),
    ranged:say('Ranged','远程'), siege:say('Siege','攻城'), support:say('Support','支援'),
    undead:say('Undead','亡军'),custom:say('Selection','已选部队')
  }
}

function pressed(button:HTMLButtonElement, on:boolean) {
  if (button.getAttribute('aria-pressed') !== String(on)) button.setAttribute('aria-pressed',String(on))
}

function write(el:Element, value:number | string) {
  if (el.textContent !== String(value)) el.textContent = String(value)
}

export class ForcePicker {
  private panel = document.createElement('section')
  private live = document.createElement('div')
  private labels = names()
  private toggle:HTMLButtonElement
  private menu:HTMLElement
  private feedback=document.createElement('div')
  private timeout=0
  private selectedText:HTMLElement
  private ranks:HTMLElement
  private muster:HTMLButtonElement
  private label:HTMLElement
  private count:HTMLElement
  private choices:{button:HTMLButtonElement; force:Force; count:HTMLElement|null}[]
  private tactics:HTMLButtonElement[]
  private active = false

  constructor(hud:HTMLElement, root:HTMLElement, pick:(scope:Force)=>void, order:(o:Order)=>void, seat?:Side) {
    const expedition=seat!==undefined
    if(expedition)this.labels.all=say('My army','我的军队')
    const choice = (role:Force) => `<button type="button" data-force="${role}">
      ${role === 'all' ? icon('people') : companyFigure(figures[role],seat)}${expedition && role==='all' ? say('In field','出征部队') : this.labels[role]}<b></b></button>`
    const roles = FIELD_ROLES.map(choice).join('')+choice('undead')
    this.panel.id = 'force-picker'
    this.panel.hidden = true
    this.panel.innerHTML = `<div class="force-heading">${expedition?this.labels.all:say('Field army','出征部队')}<strong></strong></div>
      <button type="button" data-direct="muster" hidden>${icon('horn')}<span><strong></strong><small>${say('Recalls squads and leaves posts exposed','召回小队，驻地将失去防御')}</small></span></button>
      <div class="force-roles">${choice('all')}${roles}</div>
      <div class="force-tactics">${ORDERS.map((o,i) =>
        `<button type="button" data-tactic="${o}">${t(o)}<kbd>${i+1}</kbd></button>`).join('')}</div>
      <details class="force-merit"><summary></summary>${rankRows()}</details>`
    this.ranks=this.panel.querySelector('.force-merit summary')!
    root.querySelector('#war-orders')!.before(this.panel)
    this.selectedText = this.panel.querySelector('strong')!
    this.muster = this.panel.querySelector('[data-direct=muster]')!

    this.live.id = 'force-live'
    this.live.hidden = true
    this.live.innerHTML = `<button type="button" data-force-menu aria-expanded="false" aria-controls="force-options">
        <strong></strong><b></b></button>
      <button type="button" data-force="all" title="${this.labels.all}">${say('All','全选')}<kbd>0</kbd></button>
      <div id="force-options" hidden>${roles}</div>`
    hud.querySelector('.orders [data-order=follow]')!.before(this.live)
    this.toggle = this.live.querySelector('[data-force-menu]')!
    this.menu = this.live.querySelector('#force-options')!
    this.feedback.id='force-confirm'
    this.feedback.setAttribute('role','status')
    this.feedback.hidden=true
    this.live.append(this.feedback)
    this.label = this.toggle.querySelector('strong')!
    this.count = this.toggle.querySelector('b')!
    this.toggle.onclick = () => {
      this.feedback.hidden=true
      this.menu.hidden = !this.menu.hidden
      this.toggle.setAttribute('aria-expanded',String(!this.menu.hidden))
    }
    this.choices = [this.panel,this.live].flatMap(host =>
      [...host.querySelectorAll<HTMLButtonElement>('[data-force]')].map(button => {
        const force = button.dataset.force as Force
        button.onclick = () => {
          this.close()
          pick(force)
        }
        return {button,force,count:button.querySelector<HTMLElement>('b')}
      }))
    for (const button of this.panel.querySelectorAll<HTMLButtonElement>('[data-tactic]')) {
      button.onclick = () => order(button.dataset.tactic as Order)
    }
    this.tactics = [...hud.querySelectorAll<HTMLButtonElement>('#force-picker [data-tactic],.orders [data-order]')]
    document.addEventListener('pointerdown',this.outside,true)
  }

  private outside = (e:PointerEvent) => {
    if (!this.menu.hidden && !this.live.contains(e.target as Node)) this.close()
  }

  close() {
    this.menu.hidden = true
    this.feedback.hidden=true
    this.toggle.setAttribute('aria-expanded','false')
  }

  destroy() {
    window.clearTimeout(this.timeout)
    document.removeEventListener('pointerdown',this.outside,true)
    this.panel.remove()
    this.live.remove()
  }

  describe(scope:Selection,count:number,order:Order){
    return this.labels[scope]+' · '+count+' → '+t(order)
  }
  confirm(text:string){
    this.close()
    this.feedback.textContent=text
    this.feedback.hidden=false
    window.clearTimeout(this.timeout)
    this.timeout=window.setTimeout(()=>this.feedback.hidden=true,1750)
  }
  update(f:Frame, field:number[], scope:Selection, selected:number[], total:number, order?:Order) {
    const journey = f.basin?.journey
    const summons=fieldSummons(journey?.banners)
    const active = !!(journey?.opening && (journey.company || field.length || journey.banners?.posts.length || summons))
    if (active !== this.active) {
      this.active = active
      this.panel.hidden = this.live.hidden = !active
      if (!active) this.close()
    }
    if (!active) return

    const posted=journey?.company && journey.banners?.homeSlots?.length
    this.muster.toggleAttribute('hidden', !posted)
    if(posted)write(this.muster.querySelector('strong')!,say('Call all guards','召回全部驻军')+' · '+posted)

    const counts = {all:field.length+summons, infantry:0, cavalry:0, ranged:0, siege:0, support:0, undead:summons}
    for (const i of field) counts[fieldRole(f.armies[0][i].kind ?? 'warrior')]++
    for (const {button,force,count} of this.choices) {
      if(force==='undead'&&button.hidden!==!summons)button.hidden=!summons
      if (count) write(count,counts[force])
      if (button.disabled !== !counts[force]) button.disabled = !counts[force]
      pressed(button,scope === force)
    }
    write(this.selectedText,say(`${total} selected`,`已选 ${total} 人`))
    let veterans=0,elite=0
    for(const i of selected){
      const u=f.armies[0][i]
      if(!u?.kind||TYPES[u.kind].major)continue
      if(u.veteran===2)elite++
      else if(u.veteran===1)veterans++
    }
    write(this.ranks,t('merit')+' · '+t('veteran')+' '+veterans+' · '+t('elite')+' '+elite)
    write(this.label,this.labels[scope])
    write(this.count,total)
    for (const button of this.tactics) {
      pressed(button,!!order && order === (button.dataset.tactic ?? button.dataset.order))
      if (button.dataset.tactic && button.disabled !== !total) button.disabled = !total
    }
  }
}
