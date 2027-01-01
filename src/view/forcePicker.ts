import { FIELD_ROLES, fieldRole, type FieldRole } from '../game/fieldRoles'
import { ORDERS, type Frame, type Order } from '../game/model'
import { say, t } from '../i18n'
import { miniFigure } from './basinArt'
import { companyBadge, companyName } from './companyIdentity'
import { icon } from './icons'
import './forcePicker.css'

// A company follows its colour through captain changes and squad assignments.
export type Force = 'all' | FieldRole | number
type Selection = Force | 'custom'

const figures = {
  infantry:'shield', cavalry:'cavalry', ranged:'archer', siege:'catapult', support:'healer'
} as const

function names() {
  return {
    all:say('All troops','全军'), infantry:say('Infantry','步兵'), cavalry:say('Cavalry','骑兵'),
    ranged:say('Ranged','远程'), siege:say('Siege','攻城'), support:say('Support','支援'),
    custom:say('Selection','已选部队')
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
  private label:HTMLElement
  private count:HTMLElement
  private choices:{button:HTMLButtonElement; force:'all'|FieldRole; count:HTMLElement|null}[]
  private companyLists:HTMLElement[]
  private companies = new Map<number,{button:HTMLButtonElement; count:HTMLElement}[]>()
  private tactics:HTMLButtonElement[]
  private active = false

  constructor(hud:HTMLElement, root:HTMLElement, private pick:(scope:Force)=>void, order:(o:Order)=>void) {
    const choice = (role:'all'|FieldRole) => `<button type="button" data-force="${role}">
      ${role === 'all' ? icon('people') : miniFigure(figures[role])}${this.labels[role]}<b></b></button>`
    const roles = FIELD_ROLES.map(choice).join('')
    const companies = `<div class="force-companies" hidden><div class="force-list-heading">
      ${say('Companies','战团')}<strong>${say('Ready / Total','可调动 / 总人数')}</strong></div></div>`
    this.panel.id = 'force-picker'
    this.panel.hidden = true
    this.panel.innerHTML = `<div class="force-heading">${say('Field army','出征部队')}<strong></strong></div>
      <div class="force-roles">${choice('all')}${roles}</div>
      ${companies}
      <div class="force-tactics">${ORDERS.map((o,i) =>
        `<button type="button" data-tactic="${o}">${t(o)}<kbd>${i+1}</kbd></button>`).join('')}</div>`
    root.querySelector('#war-orders')!.before(this.panel)
    this.selectedText = this.panel.querySelector('strong')!

    this.live.id = 'force-live'
    this.live.hidden = true
    this.live.innerHTML = `<button type="button" data-force-menu aria-expanded="false" aria-controls="force-options">
        <strong></strong><b></b></button>
      <button type="button" data-force="all" title="${this.labels.all}">${say('All','全选')}<kbd>0</kbd></button>
      <div id="force-options" hidden>${companies}${roles}</div>`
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
    this.companyLists = [this.panel,this.live].map(host => host.querySelector<HTMLElement>('.force-companies')!)
    this.choices = [this.panel,this.live].flatMap(host =>
      [...host.querySelectorAll<HTMLButtonElement>('[data-force]')].map(button => {
        const force = button.dataset.force as 'all'|FieldRole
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
          button.dataset.force = 'company/'+color
          button.innerHTML = companyBadge(color)+'<span>'+companyName(color)+'</span><b></b>'
          button.onclick = () => this.pick(color)
          list.append(button)
          return {button,count:button.querySelector('b')!}
        })
        this.companies.set(color,rows)
      }
      const ready = members.reduce((n,m) => n+Number(available.has(m.slot)),0)
      for (const {button,count} of rows) {
        write(count,ready+'/'+members.length)
        if (button.disabled !== !ready) button.disabled = !ready
        pressed(button,scope === color)
      }
    }
    for (const list of this.companyLists) if (list.hidden !== !this.companies.size) list.hidden = !this.companies.size
  }
  update(f:Frame, field:number[], scope:Selection, selected:number[], order?:Order) {
    const journey = f.basin?.journey
    const active = !!(journey?.opening && (field.length || journey.banners?.posts.length ||
      journey.standard?.companies?.some(c=>c.members.length)))
    if (active !== this.active) {
      this.active = active
      this.panel.hidden = this.live.hidden = !active
      if (!active) this.close()
    }
    if (!active) return

    const counts = {all:field.length, infantry:0, cavalry:0, ranged:0, siege:0, support:0}
    for (const i of field) counts[fieldRole(f.armies[0][i].kind ?? 'warrior')]++
    for (const {button,force,count} of this.choices) {
      if (count) write(count,counts[force])
      if (button.disabled !== !counts[force]) button.disabled = !counts[force]
      pressed(button,scope === force)
    }
    this.updateCompanies(f,field,scope)
    write(this.selectedText,say(`${selected.length} selected`,`已选 ${selected.length} 人`))
    write(this.label,this.name(scope))
    write(this.count,selected.length)
    for (const button of this.tactics) {
      pressed(button,!!order && order === (button.dataset.tactic ?? button.dataset.order))
      if (button.dataset.tactic && button.disabled !== !selected.length) button.disabled = !selected.length
    }
  }
}
