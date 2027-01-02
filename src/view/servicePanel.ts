import { seniority } from '../game/merit'
import type { Frame, Vec } from '../game/model'
import type { ServiceRow } from '../game/soldierService'
import { say, t } from '../i18n'
import { rescueStories, serviceId, serviceName, serviceProfile, watchedSoldier } from './serviceBook'
import './servicePanel.css'

function paragraphs(host:HTMLElement,lines:string[]){
  const signature=lines.join('\n')
  if(host.dataset.lines===signature)return
  host.dataset.lines=signature
  host.replaceChildren(...lines.map(line=>{
    const p=document.createElement('p')
    p.textContent=line
    return p
  }))
}

// A pin is local to this command view. It never changes the field selection,
// recalls a guard, or issues an order in a live co-op game.
export class ServicePanel {
  private panel=document.createElement('section')
  private roll:HTMLDetailsElement
  private choice:HTMLSelectElement
  private rescue:HTMLDetailsElement
  private watch:HTMLButtonElement
  private locate:HTMLButtonElement
  private post:HTMLButtonElement
  private signature=''
  private frame?:Frame
  private pin?:{id:string;name:string;merit:number;rank:number;promotedUntil?:number}
  private preview?:{id:string;until:number}
  private picked?:string
  private selected?:number

  constructor(root:HTMLElement,focus:(p:Vec)=>void,review:(town:number,slot:number)=>void) {
    this.panel.className='service-panel'
    this.panel.hidden=true
    this.panel.innerHTML=`
      <details class="service-records">
        <summary></summary>
        <select aria-label="${say('Choose a soldier','选择士兵')}"></select>
        <strong></strong>
        <div class="service-lines"></div>
        <div class="service-tools">
          <button class="ui-button" type="button" data-service="watch"></button>
          <button class="ui-button" type="button" data-service="locate">${say('Locate','定位')}</button>
          <button class="ui-button" type="button" data-service="captain"></button>
        </div>
      </details>
      <details class="service-rescues"><summary></summary><div></div></details>`
    root.querySelector('#war-orders')!.before(this.panel)
    this.roll=this.panel.querySelector('.service-records')!
    this.choice=this.panel.querySelector('select')!
    this.rescue=this.panel.querySelector('.service-rescues')!
    this.watch=this.panel.querySelector('[data-service=watch]')!
    this.locate=this.panel.querySelector('[data-service=locate]')!
    this.post=this.panel.querySelector('[data-service=captain]')!
    for(const part of [this.roll,this.rescue])part.ontoggle=()=>{
      if(!this.frame||!part.open)return
      this.update(this.frame,this.selected)
      part.scrollIntoView({block:'nearest'})
    }
    this.choice.onchange=()=>this.render()
    this.watch.onclick=()=>{
      const f=this.frame!,id=this.choice.value
      this.preview=undefined
      if(this.pin?.id===id)this.pin=undefined
      else {
        const current=watchedSoldier(f,id)
        if(!current)return
        this.pin={id,name:current.name,merit:current.row[2],rank:seniority({merit:current.row[2]})}
        if(current.point)focus(current.point)
      }
      this.update(f,this.selected)
    }
    this.locate.onclick=()=>{
      const current=watchedSoldier(this.frame!,this.choice.value)
      if(current?.point){
        this.preview={id:this.choice.value,until:performance.now()+2600}
        focus(current.point)
      }
    }
    this.post.onclick=()=>{
      const f=this.frame!,current=watchedSoldier(f,this.choice.value)
      if(!current)return
      const post=serviceProfile(f,current.row).appointment
      if(post)review(post.town,post.slot)
    }
  }
  destroy(){this.panel.remove()}
  private tracked(f:Frame){
    if(this.pin)return watchedSoldier(f,this.pin.id)
  }
  marker(f:Frame){
    if(this.preview){
      if(performance.now()<this.preview.until){
        const current=watchedSoldier(f,this.preview.id)
        if(current)return {...current,promoted:false}
      }
      this.preview=undefined
    }
    const pin=this.pin, current=this.tracked(f)
    if(!pin||!current)return
    const rank=seniority({merit:current.row[2]})
    if(rank>pin.rank){
      pin.rank=rank
      pin.promotedUntil=f.tick+180
    }
    const promoted=(pin.promotedUntil??0)>f.tick
    const name=current.name+(promoted?' · '+t(rank===2?'elite':'veteran'):'')
    return {...current,name,promoted}
  }

  private options(f:Frame,rows:ServiceRow[]){
    const pinned=this.tracked(f)
    const titles=rows.map(row=>{
      const u=f.armies[0][row[0]]
      const label=[serviceName(f,row),u?.kind&&t(u.kind),t('merit')+' '+row[2]].filter(Boolean).join(' · ')
      return {id:serviceId(row),label}
    })
    if(this.pin&&!pinned)titles.unshift({id:this.pin.id,label:this.pin.name+say(' · No longer serving',' · 已离队')})
    const key=JSON.stringify(titles)
    if(key===this.signature)return
    this.signature=key
    const previous=this.choice.value
    this.choice.replaceChildren(...titles.map(({id,label})=>new Option(label,id)))
    if(titles.some(o=>o.id===previous))this.choice.value=previous
    else if(this.pin)this.choice.value=this.pin.id
  }

  private render(){
    const f=this.frame!,id=this.choice.value,tracked=this.pin?.id===id
    const current=watchedSoldier(f,id)
    const profile=current&&serviceProfile(f,current.row)
    this.watch.setAttribute('aria-pressed',String(tracked))
    this.watch.textContent=tracked?say('Untrack','取消关注'):say('Track','关注')
    this.locate.disabled=!current?.point
    this.post.hidden=!profile?.appointment
    if(profile?.appointment)this.post.textContent=profile.appointment.label
    const gain=tracked&&profile?profile.merit-this.pin!.merit:0
    const change=gain>0?say('Since tracking +','关注后 +')+gain+' '+t('merit'):''
    this.roll.querySelector('strong')!.textContent=profile?.progress??say('Left the army','已离队')
    paragraphs(this.roll.querySelector('.service-lines')!,[change,...(profile?.lines??[])].filter(Boolean))
  }

  update(f:Frame,selected?:number){
    this.frame=f
    this.selected=selected
    const b=f.basin!,rows=b.journey!.service??[]
    const stories=rescueStories(f)
    this.roll.hidden=!rows.length&&!this.pin
    this.rescue.hidden=!stories.length
    this.panel.hidden=this.roll.hidden&&this.rescue.hidden
    if(!this.roll.hidden){
      const pinned=this.tracked(f)
      const order=(a:ServiceRow,b:ServiceRow)=>b[2]-a[2]||
        Number(!!f.basin!.frontier!.comrades?.[b[0]])-Number(!!f.basin!.frontier!.comrades?.[a[0]])||a[0]-b[0]
      const top=rows.reduce<ServiceRow|undefined>((best,row)=>!best||order(row,best)<0?row:best,undefined)
      const picked=selected===undefined?undefined:rows.find(row=>row[0]===selected)
      const preview=picked??top
      const name=pinned?.name??this.pin?.name??(preview&&serviceName(f,preview))
      const summary=this.roll.querySelector('summary')!
      const heading=(this.pin?say('Tracking','已关注'):say('Service records','士兵履历'))+' · '+name+
        (pinned?' · '+t('merit')+' '+pinned.row[2]:'')
      if(summary.textContent!==heading)summary.textContent=heading
      const id=picked&&serviceId(picked)
      if(this.roll.open){
        this.options(f,[...rows].sort(order))
        if(id&&id!==this.picked)this.choice.value=id
        this.picked=id
        this.render()
      }else this.picked=undefined
    }
    if(stories.length){
      const summary=this.rescue.querySelector('summary')!,heading=say('People rescued','获救者近况')+' · '+stories.length
      if(summary.textContent!==heading)summary.textContent=heading
      if(this.rescue.open)paragraphs(this.rescue.querySelector('div')!,stories)
    }
  }
}
