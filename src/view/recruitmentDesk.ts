import type { BannerOrder } from '../game/bannerRules'
import type { Frame } from '../game/model'
import { GROWTH_SLOTS } from '../game/muster'
import { deficit, equippedGoals, planRecruitment, ranks, regulars, specialist, teaches,
  type RecruitGoal, type RecruitmentPost, type RecruitmentView, type RecruitRole } from '../game/recruitmentPlan'
import { needs } from '../game/wealth'
import { say, t } from '../i18n'
import { miniFigure } from './basinArt'
import { townName, cultureName } from './frontierText'
import { icon } from './icons'
import { kinArt } from './kinFigures'
import { kinName, kinSkill, revivalStage } from './kinNames'
import { materialGuide } from './materialGuide'
import { goodName } from './wealthNames'
import './recruitmentDesk.css'

export const recruitmentLabel=()=>say('Kingdom recruitment','王国募兵')
const label=(k:RecruitRole)=>specialist(k)?kinName(k):t(k)
const portrait=(k:RecruitRole)=>specialist(k)?kinArt(k):miniFigure(k)
const view=(f:Frame)=>f.basin!.journey!.banners!.recruitment!
const mine=(v:RecruitmentView)=>v.companies.find(c=>c.seat===v.seat)!
const same=(a:RecruitGoal[],b:RecruitGoal[])=>a.length===b.length&&a.every(g=>b.some(x=>x.role===g.role&&x.count===g.count))
const seats=(v:RecruitmentView,seat:number)=>v.companies.length===2?(seat+1)+'P · ':''

function hold(p:RecruitmentPost,f:Frame){
  switch(p.paused){
    case 'danger':return say('Defend the town to resume','守城中 · 击退敌军后复训')
    case 'population':return say('Waiting for population growth','等待人口增长')
    case 'space':return say('Clear the square','移开广场附近的部队')
    case 'defense':return say('Complete the first defense','完成首次守城')
    case 'full':return !view(f).founded?say('Crown a ruler to expand','加冕后扩军'):
      !view(f).places?say('Waiting for army space','等待空余兵额'):
      say('Waiting for reserves or a free slot','等待预备兵或补员名额')
  }
}

// Estimates consume neither goods nor slots. Reuse the exact drill assignment
// rules with the local draft substituted for this captain's confirmed orders.
export class RecruitmentDesk {
  private dialog=document.createElement('dialog')
  private draft:RecruitGoal[]
  private saved:RecruitGoal[]
  private waiting=false
  private picking=false
  private message=''
  private lastTick=0
  private get v(){return view(this.f)}
  private get active(){return this.draft.filter(g=>g.count>0)}
  private get dirty(){return !same(this.active,this.saved)}
  private element<T extends HTMLElement=HTMLElement>(selector:string){return this.dialog.querySelector<T>(selector)!}

  constructor(private f:Frame,private send:(order:BannerOrder)=>void){
    this.saved=mine(this.v).goals
    this.draft=this.saved.map(g=>({...g}))
    const d=this.dialog
    d.className='ui-sheet'
    d.id='kingdom-recruitment'
    d.setAttribute('aria-labelledby','recruit-title')
    d.innerHTML=`<header><h2 id="recruit-title">${icon('people')}${recruitmentLabel()}</h2>
      <span class="capacity"></span><button class="ui-button" type="button" data-act="back" autofocus>${say('Back','返回')} <kbd class="ui-key">Esc</kbd></button></header>
      <section>
        <div class="recruit-top"><h3>${seats(this.v,this.v.seat)}${say('My targets','我的补员目标')}</h3>
        <button class="ui-button" type="button" data-act="add">＋ ${say('Add unit','添加兵种')}</button></div>
        <p>${say('Towns refill losses. Other places follow local traditions. Lowering a goal keeps your veterans.',
          '阵亡后自动补足，剩余兵额由各城自主训练。调低目标不会遣散老兵。')}</p>
        <div class="unit-picker" hidden></div>
        <div class="goal-list"></div><div class="partner-plan"></div>
        <div class="recruit-top"><h3>${say('Town training','各城训练')}</h3><span class="forecast"></span></div>
        <div class="recruit-posts"></div>
      </section>
      <footer><div><strong class="summary"></strong><p role="status"></p></div>
        <button class="ui-button primary" type="button" data-act="apply"></button></footer>`
    d.onkeydown=e=>{
      e.stopPropagation()
      if(e.key==='Escape'&&this.picking){e.preventDefault();this.pick(false)}
      if(e.key==='Enter'&&e.target instanceof HTMLInputElement)this.element('button[data-act=apply]').click()
    }
    d.oncancel=e=>{e.preventDefault();this.close()}
    d.onclick=e=>{
      const button=(e.target as Element).closest('button')
      if(!button||button.disabled)return
      const {act,role}=button.dataset
      if(act==='back')return this.close()
      if(this.waiting)return
      if(act==='add')return this.pick(!this.picking)
      if(act==='apply'){
        this.waiting=true
        this.message=say('Sending order…','正在下令…')
        this.render()
        this.send({action:'recruitment',goals:this.active.map(g=>({...g}))})
        return
      }
      this.message=''
      if(role){
        const key=role as RecruitRole
        this.draft.push({role:key,count:Math.min(GROWTH_SLOTS,(mine(this.v).serving[key]??0)+1)})
        this.pick(false)
        this.rows()
        this.element<HTMLInputElement>('[data-goal="'+key+'"] input').select()
        return
      }
      const goal=this.draft.find(g=>g.role===button.closest<HTMLElement>('[data-goal]')?.dataset.goal)
      if(!goal)return
      if(act==='remove'){
        this.draft=this.draft.filter(g=>g!==goal)
        this.rows()
      }else this.change(goal,goal.count+(act==='plus'?1:-1))
    }
    document.body.append(d)
    this.rows()
    d.showModal()
  }
  close(){this.dialog.close();this.dialog.remove()}
  update(f:Frame){
    if(!this.dialog.open)return
    if(!f.basin?.journey?.banners?.recruitment)return this.close()
    this.f=f
    if(f.partner&&f.tick-this.lastTick<12)return
    this.lastTick=f.tick
    this.render()
  }
  replied(ok:boolean,message:string){
    if(!this.dialog.open||!this.waiting)return
    this.waiting=false
    this.message=message
    if(ok){
      this.saved=this.active
      this.draft=this.saved.map(g=>({...g}))
      this.rows()
    }else this.render()
  }
  private pick(on:boolean){
    this.picking=on
    const box=this.element('.unit-picker')
    box.hidden=!on
    const toggle=this.element('[data-act=add]')
    toggle.setAttribute('aria-expanded',String(on))
    toggle.textContent=on?say('Done','收起'):'＋ '+say('Add unit','添加兵种')
    if(!on)return
    const v=this.v,seen=this.f.basin!.journey!.diaspora?.observed??[]
    const available=[...regulars,...seen].filter(k=>!this.draft.some(g=>g.role===k)&&v.posts.some(p=>teaches(p,k)))
    box.innerHTML=available.map(k=>{
      const info=specialist(k)?kinSkill(k,revivalStage(this.f))+' · '+goodName(needs[k]):
        v.posts.filter(p=>teaches(p,k)).map(p=>townName(this.f.basin!.frontier!.towns[p.town])).join(' · ')
      return `<button type="button" class="ui-button" data-role="${k}">${portrait(k)}<span>${label(k)}<small>${info}</small></span></button>`
    }).join('')+'<p>'+say('New towns teach local units. Meet specialists in the field to unlock them.',
      '占领不同文化的城镇可训练当地常备兵。探索时亲眼见过的专兵可在立国后补员。')+'</p>'
  }
  private rows(){
    this.element('.goal-list').innerHTML=this.draft.map(({role:k,count})=>
      `<div class="goal" data-goal="${k}">
        <div class="goal-name">${portrait(k)}<span>${label(k)}<small></small></span></div>
        <div class="goal-state"></div>
        <div class="goal-controls"><span>${say('Maintain','维持人数')}</span>
          <button type="button" class="ui-button" data-act="minus" aria-label="${say('Reduce ','减少')+label(k)}">−</button>
          <input type="number" min="0" step="1" max="${GROWTH_SLOTS}" value="${count}" aria-label="${label(k)+say(' target','目标人数')}">
          <button type="button" class="ui-button" data-act="plus" aria-label="${say('Increase ','增加')+label(k)}">＋</button>
          <button type="button" class="ui-button" data-act="remove" aria-label="${say('Remove ','移除')+label(k)}">×</button>
        </div></div>`).join('')||'<p class="local">'+say('Towns choose their own recruits. Add a unit to prioritize it.',
          '各城自主募兵。添加想优先补充的兵种。')+'</p>'
    this.draft.forEach(g=>{
      const input=this.element<HTMLInputElement>('[data-goal="'+g.role+'"] input')
      input.oninput=()=>{if(Number.isFinite(input.valueAsNumber))this.change(g,input.valueAsNumber)}
      input.onblur=()=>{input.value=String(g.count)}
    })
    if(this.picking)this.pick(true)
    this.render()
  }
  private change(g:RecruitGoal,n:number){
    g.count=Math.max(0,Math.min(GROWTH_SLOTS,Math.round(n)))
    this.message=''
    const input=this.element<HTMLInputElement>('[data-goal="'+g.role+'"] input')
    if(input.valueAsNumber!==g.count)input.value=String(g.count)
    this.render()
  }
  private render(){
    const v=this.v,me=mine(v),partner=v.companies.find(c=>c!==me),f=this.f
    const companies=v.companies.map(c=>c===me?{...me,goals:this.active}:c)
    const classes=planRecruitment({...v,companies})
    const equipped=this.draft.some(g=>specialist(g.role)&&deficit(me,g))?equippedGoals({...v,companies}):{}
    const capacity=f.basin!.journey!.afterlife!.ranks!
    this.element('.capacity').textContent=(partner?say('Shared limit','共用兵额'):say('Army','兵额'))+'　'+capacity.used+' / '+capacity.limit
    for(const g of this.draft){
      const role=g.role,have=me.serving[role]??0,gap=deficit(me,g)
      const row=this.element('[data-goal="'+role+'"]')
      row.querySelector('small')!.textContent=say('Serving '+have,'现役 '+have+' 人')
      const state=row.querySelector<HTMLElement>('.goal-state')!
      const posts=v.posts.filter(p=>teaches(p,role))
      let hint='',blocked=false
      if(gap){
        blocked=true
        if(!posts.length)hint=say('Reclaim a training town','需收复可训练该兵种的城镇')
        else if(specialist(role)&&!v.founded)hint=say('Crown a ruler first','立国后开始补员')
        else if(!posts.some(p=>!p.paused))hint=hold(posts[0],f)??''
        else if(specialist(role)){
          const good=needs[role],ready=posts.filter(p=>!p.paused)
          const stock=ready.reduce((n,p)=>n+(p.stock?.[good]??0),0)
          const free=ready.reduce((n,p)=>n+Math.max(p.free??0,p.guards?.filter(x=>x===role).length??0),0)
          const missing=Math.max(0,gap-(equipped[role]??0))
          blocked=missing>0
          hint=missing?say('Short ','缺 ')+goodName(good)+' ×'+missing+(good==='quiver'?'':' · '+materialGuide(f,good,ready[0].town).source):
            gap<=free?say('Workshop covers equipment','工坊提供装备'):goodName(good)+say(' · Available ',' · 可用 ')+stock
        }else blocked=false
      }
      const status=!g.count?say('Remove target','取消目标'):gap?say('Need '+gap,'待补 '+gap+' 人'):say('At target','已达目标')
      state.innerHTML=status+(hint?'<small class="'+(blocked?'short':'')+'">'+hint+'</small>':'')
      row.querySelector('input')!.disabled=this.waiting
      row.querySelectorAll('button').forEach(b=>b.disabled=this.waiting||b.dataset.act==='minus'&&!g.count||b.dataset.act==='plus'&&g.count>=GROWTH_SLOTS)
    }
    this.element('.partner-plan').textContent=partner?seats(v,partner.seat)+say('Co-ruler　','队友　')+
      (partner.goals.map(g=>label(g.role)+' '+(partner.serving[g.role]??0)+' / '+g.count).join(' · ')||say('Local policy','自主募兵')):''
    this.element('.forecast').textContent=(this.dirty?say('Preview','预计分工'):say('Next class','下一批'))+' · '+v.posts.length+say(' towns',' 座城镇')
    this.element('.recruit-posts').innerHTML=v.posts.map(p=>{
      const town=f.basin!.frontier!.towns[p.town],wait=hold(p,f)
      const jobs=classes.get(p.town)?.map(a=>(a.role?label(a.role):say('Local levy','本地募兵'))+(partner?' → '+(a.seat+1)+'P':''))
      const job=jobs?.filter((x,i)=>jobs.indexOf(x)===i).map(x=>{
        const n=jobs.filter(y=>y===x).length
        return x+(n>1?' ×'+n:'')
      }).join(' · ')
      const focus=p.local?label(p.local):ranks[p.culture].slice(0,2).map(label).join(' / ')
      const local=cultureName(town)+' · '+focus
      return `<div class="recruit-post"><span><b>${townName(town)}</b><small>${local}</small></span>
        <span>${wait?say('Paused','暂停训练'):job||say('Waiting for space','等待空位')}</span>
        <span class="${wait?'short':''}">${wait||(job?p.seconds+say('s to train',' 秒后出营'):'')}</span></div>`
    }).join('')
    const total=companies.reduce((n,c)=>n+c.goals.reduce((s,g)=>s+deficit(c,g),0),0)
    this.element('.summary').textContent=(partner?say('Combined need ','两人共需补 '):say('Needed ','待补 '))+total+
      (total>v.places?say(' · '+(total-v.places)+' waiting for places',' 人 · '+(total-v.places)+' 人需等空位'):
      say(' · '+(v.places-total)+' places left',' 人 · 剩余 '+(v.places-total)+' 个兵额'))
    this.element('footer p').textContent=this.message||(partner?say('Captains take turns. Your orders affect your army only.','双方轮流补员，只能修改自己的目标。'):'')
    const apply=this.element<HTMLButtonElement>('[data-act=apply]')
    apply.disabled=this.waiting||!this.dirty
    apply.textContent=this.waiting?say('Sending…','下令中…'):this.dirty?this.active.length?say('Confirm goals','确认目标'):
      say('Restore local policy','恢复自主募兵'):say('Saved','已生效')
    this.element<HTMLButtonElement>('[data-act=add]').disabled=this.waiting
  }
}
