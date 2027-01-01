import { FIELD_ROLES, fieldRole, type FieldRole } from '../game/fieldRoles'
import { fieldSummons } from '../game/bannerRules'
import { ORDERS, type Frame, type Order, type Side } from '../game/model'
import { say, t } from '../i18n'
import { companyFigure } from './basinArt'
import { companyBadge, companyName } from './companyIdentity'
import { TYPES } from '../game/content'
import { rankRows } from './merit'
import { armyCapacity } from './bannerOrders'
import { icon } from './icons'
import './forcePicker.css'

type Role = 'all' | 'undead' | FieldRole
// A company stays selectable by its colour through captain changes.
export type Force = Role | number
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
  private capacity:HTMLElement
  private ranks:HTMLElement
  private muster:HTMLButtonElement
  private label:HTMLElement
  private count:HTMLElement
  private choices:{button:HTMLButtonElement; force:Role; count:HTMLElement|null}[]
  private companyLists:HTMLElement[]
  private companies = new Map<number,{button:HTMLButtonElement; count:HTMLElement; hint:HTMLElement}[]>()
  private tactics:HTMLButtonElement[]
  private active = false

  constructor(hud:HTMLElement, root:HTMLElement, private pick:(scope:Force)=>void, order:(o:Order)=>void, seat?:Side) {
    const expedition=seat!==undefined
    if(expedition)this.labels.all=say('My army','我的军队')
    const choice = (role:Role) => `<button class="ui-button" type="button" data-force="${role}">
      ${role === 'all' ? icon('people') : companyFigure(figures[role],seat)}${expedition && role==='all' ? say('In field','出征部队') : this.labels[role]}<b></b></button>`
    const roles = FIELD_ROLES.map(choice).join('')+choice('undead')
    const companies = `<div class="force-companies" hidden><div class="force-list-heading">
      ${say('Companies','战团')}<strong>${say('Ready / Total','可调动 / 总人数')}</strong></div></div>`
    this.panel.id = 'force-picker'
    this.panel.hidden = true
    this.panel.innerHTML = `<div class="force-heading">${expedition?this.labels.all:say('Field army','出征部队')}<strong></strong></div>
      <div class="army-capacity"></div>
      <button class="ui-button" type="button" data-direct="muster" hidden>${icon('horn')}<span><strong></strong><small>${say('Recalls your squads too · Fewer defenders','同时召回你的小队，驻地守军减少')}</small></span></button>
      <div class="force-roles">${choice('all')}${roles}</div>
      ${companies}
      <div class="force-tactics">${ORDERS.map((o,i) =>
        `<button class="ui-button" type="button" data-tactic="${o}">${t(o)}<kbd class="ui-key">${i+1}</kbd></button>`).join('')}</div>
      <details class="force-merit"><summary></summary>${rankRows()}</details>`
    this.ranks=this.panel.querySelector('.force-merit summary')!
    root.querySelector('#war-orders')!.before(this.panel)
    this.selectedText = this.panel.querySelector('strong')!
    this.capacity = this.panel.querySelector('.army-capacity')!
    this.muster = this.panel.querySelector('[data-direct=muster]')!

    this.live.id = 'force-live'
    this.live.hidden = true
    this.live.innerHTML = `<button class="ui-button" type="button" data-force-menu aria-expanded="false" aria-controls="force-options">
        <strong></strong><b></b></button>
      <button class="ui-button" type="button" data-force="all" title="${this.labels.all}">${say('All','全选')}<kbd class="ui-key">0</kbd></button>
      <div id="force-options" class="ui-sheet" hidden>${companies}${roles}</div>`
    hud.querySelector('.orders [data-order=follow]')!.before(this.live)
    this.toggle = this.live.querySelector('[data-force-menu]')!
    this.menu = this.live.querySelector('#force-options')!
    this.feedback.id='force-confirm'
    this.feedback.className='ui-card'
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
    this.companyLists = [this.panel,this.live].map(host => host.querySelector<HTMLElement>('.force-companies')!)
    this.choices = [this.panel,this.live].flatMap(host =>
      [...host.querySelectorAll<HTMLButtonElement>('[data-force]')].map(button => {
        const force = button.dataset.force as Role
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

  private name(scope:Selection) {
    return typeof scope === 'number' ? companyName(scope) : this.labels[scope]
  }
  describe(scope:Selection,count:number,order:Order){
    return this.name(scope)+' · '+count+' → '+t(order)
  }
  confirm(text:string){
    this.close()
    this.feedback.textContent=text
    this.feedback.hidden=false
    window.clearTimeout(this.timeout)
    this.timeout=window.setTimeout(()=>this.feedback.hidden=true,1750)
  }
  private updateCompanies(f:Frame, field:number[], scope:Selection) {
    const companies = f.basin?.journey?.standard?.companies
    if (!companies?.length && !this.companies.size) return
    const available = new Set(field)
    for (const [color,rows] of this.companies) {
      if (companies?.some(c => c.color === color && c.members.length)) continue
      for (const {button} of rows) button.remove()
      this.companies.delete(color)
    }
    for (const {color,members} of companies ?? []) {
      if (!members.length) continue
      let rows = this.companies.get(color)
      if (!rows) {
        rows = this.companyLists.map(list => {
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'ui-button'
          button.dataset.force = 'company/'+color
          button.innerHTML = companyBadge(color)+'<span>'+companyName(color)+'<small></small></span><b></b>'
          button.onclick = () => { this.close(); this.pick(color) }
          list.append(button)
          return {button,count:button.querySelector('b')!,hint:button.querySelector('small')!}
        })
        this.companies.set(color,rows)
      }
      const ready = members.reduce((n,m) => n+Number(available.has(m.slot)),0)
      const reason=ready?'':members.some(m=>f.basin?.journey?.banners?.homeSlots?.includes(m.slot))?
        say('On watch · Call them from Army','驻守中 · 在军队页召集'):
        members.some(m=>f.armies[0][m.slot]?.group)?
          say('Deployed · Check their squad orders','出征中 · 查看小队军令'):
          say('On duty or recovering · Wait for their return','执行任务或休养中 · 等待归队')
      for (const {button,count,hint} of rows) {
        write(count,ready+'/'+members.length)
        write(hint,reason)
        if (button.disabled !== !ready) button.disabled = !ready
        pressed(button,scope === color)
      }
    }
    for (const list of this.companyLists) if (list.hidden !== !this.companies.size) list.hidden = !this.companies.size
  }
  update(f:Frame, field:number[], scope:Selection, selected:number[], total:number, order?:Order) {
    const journey = f.basin?.journey
    const summons=fieldSummons(journey?.banners)
    const active = !!(journey?.opening && (journey.company?.length || field.length || journey.banners?.posts.some(p=>p.slots.length) || summons ||
      journey.standard?.companies?.some(c=>c.members.length)))
    if (active !== this.active) {
      this.active = active
      this.panel.hidden = this.live.hidden = !active
      if (!active) this.close()
    }
    if (!active) return

    const posted=journey?.company && journey.banners?.homeSlots?.length
    this.muster.toggleAttribute('hidden', !posted)
    if(posted)write(this.muster.querySelector('strong')!,say('Call my guards','召回我的驻军')+' · '+posted)

    const counts = {all:field.length+summons, infantry:0, cavalry:0, ranged:0, siege:0, support:0, undead:summons}
    for (const i of field) counts[fieldRole(f.armies[0][i].kind ?? 'warrior')]++
    for (const {button,force,count} of this.choices) {
      if(force==='undead'&&button.hidden!==!summons)button.hidden=!summons
      if (count) write(count,counts[force])
      if (button.disabled !== !counts[force]) button.disabled = !counts[force]
      pressed(button,scope === force)
    }
    this.updateCompanies(f,field,scope)
    write(this.capacity,armyCapacity(f))
    write(this.selectedText,say(`${total} selected`,`已选 ${total} 人`))
    let veterans=0,elite=0
    for(const i of selected){
      const u=f.armies[0][i]
      if(!u?.kind||TYPES[u.kind].major)continue
      if(u.veteran===2)elite++
      else if(u.veteran===1)veterans++
    }
    write(this.ranks,t('merit')+' · '+t('veteran')+' '+veterans+' · '+t('elite')+' '+elite)
    write(this.label,this.name(scope))
    write(this.count,total)
    for (const button of this.tactics) {
      pressed(button,!!order && order === (button.dataset.tactic ?? button.dataset.order))
      if (button.dataset.tactic && button.disabled !== !total) button.disabled = !total
    }
  }
}
