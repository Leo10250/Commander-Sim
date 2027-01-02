import { buildSchedule, queueAction } from './buildQueueDesk'
import { constructionHeader, facilities, militaryDetails, militarySection } from './construction'
import { localMilitary, type Row } from './worksList'
import type { Office } from './office'
import type { BuildItem } from '../game/buildQueue'
import { guideButton, materialGuide, type MaterialGuide } from './materialGuide'
import { crewButton, crewSummary, dispatchAction } from './supplyCrewDesk'
import { reserved, supplyRows, townTradeSummary, tradeHeader, tradeTraffic } from './marketLedger'
import './marketLedger.css'
import './workshopCompare.css'
import { familyPlans, familyTowns, peopleKey, residentOffer } from './peopleDesk'
import type { Calling } from '../game/settlementTypes'
import { canMeet } from './peopleRoad'
import { foreignResidence } from '../game/residentVisits'
import { dist2, type Frame, type Vec } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import type { ProjectKind, TownOffer } from '../game/opening'
import { goods, stock, type Good, MOUNTAIN_SOURCE } from '../game/wealth'
import { say } from '../i18n'
import type { Hybrid } from '../game/diaspora'
import type { FieldAction } from './fieldActions'
import { homeland, projectArt } from './estateArt'
import { farmCost, options, specs, volume, type Pack, type Price, type Improvement, type Upgrade, type Ware } from '../game/estateRules'
import { benefit, upgradeName } from './estateText'
import { bagAt, farmPlans, improvement, levelTag, marketTown, supplyPlans } from './estatePlans'
import { compareTraining, controlsWorkshop, trainingComparison, trainingGrid } from './workshopTraining'
import { townName, townOwner, townRank } from './frontierText'
import { icon } from './icons'
import { building } from './roadReports'
import { deliveryCount, roadStatus } from './mountainRoadText'
import { captainPlans, residentHalls } from './stewardDesk'
import { identity } from './memoryText'
import { townRecord } from './townChronicle'
import { localHistory, localSummary, residentActivity, residentPlans, townReputation } from './residentDesk'
import { supplyRoute } from './supplyRoutes'
import { goodColor, goodName } from './wealthNames'

export type Plan={art:string;label:string;description:string;status:string;info:string;action?:FieldAction;site?:Vec;missing?:boolean;preview?:string
  supply?:{held:number;stored?:number;guide:MaterialGuide;preview?:number};training?:Hybrid;locked?:boolean;person?:number;craft?:Calling;upgrade?:Improvement;ware?:Ware;need?:Ware;links?:FieldAction[]}
export type TownPage=boolean|'captain'|'residents'|'family'|'farm'|'supplies'
type Page='build'|'workshop'|Exclude<TownPage,boolean>
const purpose=(kind:ProjectKind,free:boolean)=>({
  tower:say('Arrows cover the square.','箭雨掩护广场。')+(free?say(' An archer joins after victory.','守住后，弓手加入。'):''),
  barracks:say('Two wardens stay to guard the town.','两名卫士留守城镇。')+(free?say(' A shield bearer joins after victory.','守住后，盾兵加入。'):''),
  infirmary:say('Heals nearby allies every 3s.','每 3 秒治疗附近友军。')+(free?say(' A healer joins after victory.','守住后，医师加入。'):'')
})[kind]
const at=(town:Vec,p:Vec)=>[
  say('East','东'),say('Southeast','东南'),say('South','南'),say('Southwest','西南'),
  say('West','西'),say('Northwest','西北'),say('North','北'),say('Northeast','东北')
][(Math.round(Math.atan2(p.y-town.y,p.x-town.x)*4/Math.PI)+8)%8]
const watch=(track:string,label:string):FieldAction=>({id:'track',track,label})

function delivery(f:Frame,town:number,cargo:Good):Pick<Plan,'action'|'info'>{
  const {path,source,available}=supplyRoute(f,town,cargo)
  if(source)return {info:path.story,action:{id:'shipment',
    label:say('Request ','请求')+goodName(cargo),message:{type:'shipment',round:f.round,from:source.id,town,cargo}}}
  return {info:path.story,action:available?watch(path.target!,say('Track supply','追踪补给')):
    {id:'trade',label:say('View trade routes','查看商路')}}
}

export function buildPlan(f:Frame,o:TownOffer):Plan{
  const {kind,site,town,cost,project,reason}=o
  const label=f.basin!.journey!.founded && kind==='tower'?say('Town Watchtower','城镇箭塔'):
    f.basin!.journey!.founded && kind==='barracks'?say('Guard Barracks','守城兵营'):building(kind)
  const name=cost?goodName(cost):''
  const time=o.seconds+say('s','秒')
  const plan:Plan={art:projectArt(kind,project?.level,homeland(f)),label,site,description:purpose(kind,!cost&&!project),
    status:cost?name+' ×1 · '+time:say('Town funded · ','城镇出资 · ')+time,info:''}
  if(project){
    const left=Math.max(0,Math.ceil((project.done-f.tick)/60))
    plan.status=left?say('Building · ','施工中 · ')+left+say('s left','秒'):say('Built','已建成')
    plan.label=(project.level?upgradeName(project.level):label)+' · '+levelTag(project.level)
    if(project.level)plan.description=benefit(project.level)
    plan.upgrade=project
    if(project.job)plan.status=say('Upgrading','升级中')
  }else if(reason==='stock'&&cost){
    plan.missing=true
    plan.need=cost as Ware
    plan.status=say('Need ','缺少 ')+name+' ×1'
    Object.assign(plan,delivery(f,town,cost))
  }else if(reason){
    plan.info={
      first:say('Commission your first defense in the capital first.','请先在首城修建防御工事。'),
      site:say('No clear plot here.','没有可用空地。'),
      danger:say('Clear the square before starting construction.','开工前先清理广场。'),
      reserved:say('Supplies reserved for the Sun Gate.','物资已预留给太阳门。'),
      busy:say('The crew is finishing another building.','工匠正在修建其他建筑。'),
      built:'',stock:''
    }[reason]
    if(reason==='site')plan.site=undefined
    if(reason==='reserved')plan.need=cost as Ware
  }else{
    plan.info=cost?(o.carried&&(!o.stock||reserved(f,town,cost))&&!f.basin!.journey!.opening!.queue?.towns[town]?.items.length?
      say('Use ','使用行囊里的')+name+say(' from your pack.','。'):''):say('Prepare for a counterattack.','建成后准备迎敌。')
    plan.action={id:kind,label:say('Build ','建造')+label,message:{type:'commission',town,kind,round:f.round,cost,site:{x:site.x,y:site.y}}}
  }
  const pending=f.basin!.journey!.opening!.queue?.towns[town]?.items
  const position=pending?.findIndex(item=>item.kind===kind)??-1
  if(position>=0)plan.status=say('Queued #','队列第 ')+(position+1)+say('',' 项')+' · '+plan.status
  return plan
}

function workshopPlans(f:Frame,t:FrontierTown):Plan[]{
  const j=f.basin!.journey!,q=j.diaspora?.houses.find(q=>q.town===t.id)
  const plans=q?compareTraining(f,t,q):[]
  const current=plans[0]
  if(!current)return [{art:icon('hold'),label:say('Recruitment unavailable','暂时无法募兵'),description:'',status:'',
    info:say('Choose a town you control.','请选择己方城镇。')}]
  if(current.need&&!t.danger&&q?.established&&!j.opening?.estate?.pack[current.need]){
    // Preserve the existing option to request a shipment from a connected town.
    // Other sources and dispatches are available on both sides of a comparison.
    const route=delivery(f,t.id,current.need)
    current.action=route.action
  }
  return plans
}

// The field prompt and remote order share this paused preview and quote.
export class TownDesk {
  private index=0
  private selected=0
  private towns:FrontierTown[]
  private plans:Plan[]=[]
  private current?:FieldAction
  private enqueue?:FieldAction
  private pending?:{town:number;revision:number;report:number;tick:number}
  private branch?:Upgrade
  private links:FieldAction[]=[]
  private decision?:FieldAction
  private page:Page
  private visiting=false
  // Browsing a town's residents must never select it for kingdom orders.
  private familyTown?:number
  private header=''
  private focusWare?:Ware
  private focusPrice?:Price
  private military:Row[]=[]
  private militaryKey?:string
  private militaryNote?:{town:number;key:string;message:string;pending:boolean;until:number}
  constructor(private host:HTMLElement,private f:Frame,private done:(action?:FieldAction)=>void,town?:number,workshop:TownPage=false,focus?:number|Ware,
    private army?:Pick<Office,'orderAtTown'|'embedded'>){
    const b=f.basin!,o=b.journey!.opening!,h=f.heroes[0]
    this.towns=b.frontier!.towns.filter(t=>o.offers.some(x=>x.town===t.id))
      .sort((a,b)=>dist2(a,h)-dist2(b,h))
    const shop=marketTown(f)
    if(shop)this.towns.unshift(shop)
    // Residents may talk to a visitor even without a pledge. Keep their
    // town out of the list of places where the player may issue orders.
    const visit=town!==undefined&&workshop==='residents'?b.frontier!.towns[town]:
      !this.towns.length&&!workshop&&b.journey!.realms?.mode==='peace'?
        b.frontier!.towns.find(t=>foreignResidence(b,t)&&canMeet(f,t)):undefined
    if(visit&&!this.towns.includes(visit)){
      this.visiting=true
      this.towns=canMeet(f,visit)?[visit]:[]
    }
    const home=!o.project&&o.town>=0?o.town:this.towns.find(a=>a.owner===0)?.id
    this.index=Math.max(0,this.towns.findIndex(t=>t.id===(town??(workshop==='supplies'?shop?.id:home)??home)))
    this.page=workshop===true?'workshop':workshop||'build'
    if(!this.tabs.includes(this.page))this.page=this.tabs[0]??'build'
    if(this.page==='supplies'&&typeof focus==='string')this.focusWare=focus
    this.render()
    if(focus!==undefined){
      const index=this.plans.findIndex(p=>typeof focus==='number'?p.person===focus:p.ware===focus)
      if(index>0)this.pick(index)
    }
  }
  refresh(f:Frame,force=false){
    // Live co-op updates can rebuild the whole page between pointerdown and
    // click. Let the press finish on its original button and quote.
    if(!force&&f.partner&&this.host.querySelector('button:active'))return
    if(this.visiting){
      const id=this.towns[this.index]?.id
      if(id===undefined||!canMeet(f,f.basin!.frontier!.towns[id]))return this.done()
    }
    if(this.page==='residents'){
      // A request can be confirmed on the same paused tick. Acceptance can
      // reorder the list, so follow the speaker by ID rather than row number.
      const before=this.f.basin!.journey!.people?.family,after=f.basin!.journey!.people?.family
      const personal=(before?.serial??0)!==(after?.serial??0)
      const town=this.towns[this.index]?.id
      const message=this.decision?.message
      const confirming=message?.type==='people'&&message.order.action==='submit'?message.order.person:undefined
      if(!personal&&(town===undefined||this.decision&&confirming===undefined||
        residentOffer(this.f,town,confirming)===residentOffer(f,town,confirming)))return
      const person=this.plans[this.selected]?.person
      const offset=this.host.querySelector('article')?.scrollTop
      this.f=f
      this.towns=this.towns.map(a=>f.basin!.frontier!.towns[a.id])
      this.render()
      const row=this.plans.findIndex(p=>p.person===person)
      if(row>=0)this.pick(row)
      if(!personal&&offset!==undefined){
        this.host.querySelector('article')!.scrollTop=offset
        return
      }
      this.host.querySelector<HTMLElement>('[data-person-action="submit"],[data-person-action="findSupply"]')
        ?.scrollIntoView({block:'nearest',inline:'nearest'})
      return
    }
    if(this.page==='supplies')return this.refreshSupplies(f)
    if(this.page==='workshop')return this.refreshWorkshop(f)
    const t=this.towns[this.index]
    if(!t||!['build','farm'].includes(this.page))return
    const before=this.f.basin!.journey!.opening!,after=f.basin!.journey!.opening!
    if(!after.offers.some(a=>a.town===t.id))return this.done()
    const pending=this.pending
    const rejected=pending&&(f.basin!.journey!.reports?.some(e=>e.id>pending.report&&e.kind==='changed')||
      f.tick-pending.tick>180)
    const received=pending&&(after.queue?.towns[pending.town]?.revision??0)!==pending.revision
    if(received||rejected)this.pending=undefined
    const changed=force||before.queue?.towns[t.id]?.revision!==after.queue?.towns[t.id]?.revision||
      before.offers.length!==after.offers.length||
      this.f.basin!.buildings.length!==f.basin!.buildings.length||
      this.f.basin!.sites[t.site]?.raisedAt!==f.basin!.sites[t.site]?.raisedAt||
      this.f.basin!.teams[0].available!==f.basin!.teams[0].available||
      before.works.length!==after.works.length||before.estate?.serial!==after.estate?.serial
    if(!changed&&!received&&!rejected&&(!f.partner||Math.floor(this.f.tick/60)===Math.floor(f.tick/60)))return
    const pane=this.host.querySelector('article')!,offset=pane.scrollTop
    const side=this.host.querySelector('aside')!,left=side.scrollLeft,top=side.scrollTop
    const expanded=this.queueOpen
    this.f=f
    const towns=f.basin!.frontier!.towns,shop=marketTown(f)
    this.towns=this.towns.map(a=>towns[a.id]).filter(a=>a===shop||after.offers.some(o=>o.town===a.id))
    for(const a of towns)if(after.offers.some(o=>o.town===a.id)&&!this.towns.includes(a))this.towns.push(a)
    this.index=this.towns.indexOf(towns[t.id])
    this.render(true)
    if(expanded)this.setQueue(true)
    if(rejected&&pending?.town===t.id)this.host.querySelector('article>nav')?.insertAdjacentHTML('afterend',
      '<strong class="queue-wait" role="status">'+say('Check the queue and try again.','请核对当前队列后重试。')+'</strong>')
    const next=this.host.querySelector('aside')!
    next.scrollLeft=left
    next.scrollTop=top
    this.host.querySelector('article')!.scrollTop=offset
  }
  // Co-op keeps running. Follow the chosen unit across a switch, even on a
  // paused solo frame, without rebuilding a live grid every time the clock ticks.
  private refreshWorkshop(f:Frame){
    const id=this.towns[this.index].id,t=f.basin!.frontier!.towns[id]
    if(!controlsWorkshop(f,t))return this.done()
    const before=this.f.basin!.journey!,after=f.basin!.journey!
    const q=after.diaspora?.houses.find(q=>q.town===id)
    const changed=q?.unit!==this.plans[0]?.training||before.diaspora?.observed?.length!==after.diaspora?.observed?.length
    if(!changed&&before.opening?.estate?.serial===after.opening?.estate?.serial&&
        (!f.partner||Math.floor(f.tick/60)===Math.floor(this.f.tick/60)))return
    const role=this.plans[this.selected]?.training
    this.f=f
    this.towns=this.towns.map(a=>f.basin!.frontier!.towns[a.id])
    const plans=workshopPlans(f,t)
    if(changed){
      this.selected=Math.max(0,plans.findIndex(p=>p.training===role))
      return this.render()
    }
    const prev=this.plans[this.selected],next=plans[this.selected]
    const first=this.plans[0],active=plans[0]
    this.plans=plans
    this.host.querySelectorAll<HTMLButtonElement>('[data-plan]').forEach((button,i)=>{
      const missing=String(!!plans[i].missing)
      if(button.dataset.missing!==missing)button.dataset.missing=missing
    })
    if(prev.need||prev.info!==next.info||prev.status!==next.status||prev.action?.id!==next.action?.id||
        prev.description!==next.description||first.status!==active.status||first.description!==active.description)
      this.pick(this.selected,undefined,true)
  }
  // Co-op keeps running while the ledger is open. Keep the chosen ware
  // and scroll position, but never turn a lost market into a new order.
  private refreshSupplies(f:Frame){
    const current=this.towns[this.index],ware=this.plans[this.selected]?.ware
    const before=this.f.basin!.journey!.opening!,o=f.basin!.journey!.opening!
    const revised=before.estate?.serial!==o.estate?.serial||
      current&&before.queue?.towns[current.id]?.revision!==o.queue?.towns[current.id]?.revision
    if(!revised&&(!f.partner||Math.floor(f.tick/60)===Math.floor(this.f.tick/60)))return
    const shop=marketTown(f)
    const towns=f.basin!.frontier!.towns.filter(t=>o.offers.some(a=>a.town===t.id))
      .sort((a,b)=>dist2(a,f.heroes[0])-dist2(b,f.heroes[0]))
    if(shop)towns.unshift(shop)
    const index=towns.findIndex(t=>t.id===current?.id)
    if(current&&index<0)return this.done()
    const offset=this.host.querySelector('article')!.scrollTop
    const side=this.host.querySelector('aside'),top=side?.scrollTop??0,left=side?.scrollLeft??0
    this.towns=towns
    this.index=Math.max(0,index)
    this.f=f
    this.focusWare=ware
    this.selected=0
    this.render()
    const next=this.plans.findIndex(p=>p.ware===ware)
    if(next>0)this.pick(next)
    const aside=this.host.querySelector('aside')
    if(aside&&side){aside.scrollTop=top;aside.scrollLeft=left}
    this.host.querySelector('article')!.scrollTop=offset
  }
  private get tabs(){
    const town=this.towns[this.index],j=this.f.basin!.journey!
    if(!town&&!this.visiting)return ['supplies'] as Page[]
    const market=!this.visiting&&town?.owner===-1
    const pages:Page[]=this.visiting?[]:market?['supplies']:['build','farm','supplies','workshop']
    if(!this.visiting&&!market&&j.stewards)pages.push('captain')
    if(town?.life){
      pages.push('residents')
      if(j.people)pages.push('family')
    }
    return pages
  }
  private get queueOpen(){return !!this.host.querySelector('[data-queue="toggle"][aria-expanded="true"]')}
  private setQueue(expanded:boolean){
    const button=this.host.querySelector<HTMLButtonElement>('[data-queue="toggle"]')
    if(!button)return
    button.setAttribute('aria-expanded',String(expanded))
    if(!expanded)this.host.querySelector('article')!.scrollTop=0
  }
  key(key:string){
    if(key==='Escape')return this.cancel()||this.done()
    if(key==='KeyT'&&(this.page==='build'||this.page==='farm'))return this.setQueue(!this.queueOpen)
    if(this.queueOpen&&key==='KeyQ'){
      const button=this.host.querySelector<HTMLButtonElement>('[data-queue="gather"],[data-queue="stop"]')
      if(button)this.click(button)
      return
    }
    if(this.queueOpen&&!['PageUp','PageDown','KeyB','KeyG','KeyS','KeyA','KeyV','KeyC','KeyH','KeyR','Tab'].includes(key))return
    if(key==='KeyE'&&this.page==='supplies'){
      const button=this.host.querySelector<HTMLButtonElement>('[data-trail]')
      if(button)this.click(button)
      return
    }
    if(key==='KeyW'&&this.page==='supplies')return this.done({id:'trade',label:''})
    if(!this.towns.length&&this.visiting)return
    if(this.decision){
      if(['KeyF','Enter','NumpadEnter'].includes(key))this.done(this.decision)
      return
    }
    if(key==='KeyH')return this.tab('family')
    if(this.page==='family'){
      if(key==='KeyX')return this.browseFamily(this.familyTown===undefined)
      if(this.familyTown!==undefined&&(key==='ArrowLeft'||key==='ArrowRight'))
        return this.browseFamily(true,key==='ArrowRight'?1:-1)
    }
    if(this.page==='residents'||this.page==='family'){
      const link=this.links.find((_,i)=>key==='Key'+peopleKey(i))
      if(link)return this.perform(link)
    }
    if(key==='KeyQ'&&this.enqueue)return this.perform(this.enqueue)
    if(key==='KeyB')return this.tab('build')
    if(key==='KeyG')return this.tab('farm')
    if(key==='KeyS')return this.tab('supplies')
    if(key==='KeyX'||key==='KeyZ'){
      if(this.militaryKey)return
      const p=this.plans[this.selected]?.upgrade,choices=p?options(p):[]
      if(choices.length===2)this.pick(this.selected,choices[key==='KeyX'?1:0])
      return
    }
    if(key==='KeyA')return this.tab('workshop')
    if(this.page==='workshop'&&this.plans.length===12){
      if(key==='Digit0'||key==='Numpad0')return this.pick(9)
      if(key==='Minus'||key==='NumpadSubtract')return this.pick(10)
      if(key==='Equal'||key==='NumpadAdd')return this.pick(11)
    }
    if(key==='KeyC')return this.tab('captain')
    if(key==='KeyV')return this.tab('residents')
    if(key==='KeyR')return this.office()
    if(key==='Tab')return this.tab(this.tabs[(this.tabs.indexOf(this.page)+1)%this.tabs.length])
    if(key==='PageDown'||key==='PageUp'){
      const pane=this.host.querySelector('article')!
      pane.scrollBy(0,pane.clientHeight*.8*(key==='PageDown'?1:-1))
      return
    }
    if(this.towns.length&&(key==='ArrowLeft'||key==='ArrowRight'))return this.change(this.index+(key==='ArrowRight'?1:-1))
    if(key==='ArrowUp'||key==='ArrowDown'){
      const count=this.plans.length+this.military.length
      if(!count)return
      const current=this.militaryKey?this.plans.length+this.military.findIndex(r=>r.key===this.militaryKey):this.selected
      const i=(current+(key==='ArrowDown'?1:-1)+count)%count
      return this.plans[i]?this.pick(i):this.pickMilitary(this.military[i-this.plans.length])
    }
    if(/^(Digit|Numpad)[1-9]$/.test(key)){
      const i=Number(key.slice(-1))-1
      if(this.plans[i])this.pick(i)
      else if(this.military[i-this.plans.length])this.pickMilitary(this.military[i-this.plans.length])
    }
    if(['KeyF','Enter','NumpadEnter'].includes(key))this.confirm()
  }
  click(button:HTMLButtonElement){
    if(button.dataset.kingdomRecruit)return this.done({id:'kingdomRecruit',label:say('Kingdom recruitment','王国募兵')})
    const {town,plan,desk,branch,need,link,queue,row}=button.dataset
    if(button.dataset.crossWorks)return this.office()
    if(button.dataset.military){
      const item=this.military.find(r=>r.key===button.dataset.military&&r.site===Number(button.dataset.site))
      if(item)this.pickMilitary(item)
      return
    }
    if(button.dataset.family)return this.browseFamily(button.dataset.family==='locals')
    if(button.dataset.familyTown)return this.browseFamily(true,button.dataset.familyTown==='next'?1:-1)
    if(queue==='toggle')return this.setQueue(!this.queueOpen)
    if(button.dataset.dispatch){
      const order=dispatchAction(this.f,button)
      if(order)this.perform(order)
      else if(!this.host.querySelector('[data-supply-stale]'))this.host.querySelector('article>nav')?.insertAdjacentHTML('afterend',
        '<strong data-supply-stale role="status">'+say('Supply or price changed. Select the material again.',
          '货源、数量或价格有变化，请重新选择物资。')+'</strong>')
      return
    }
    if(queue==='add'&&this.enqueue)return this.perform(this.enqueue)
    if(queue==='up'||queue==='down'||queue==='cancel'||queue==='gather'||queue==='buy'||queue==='stop'){
      const id=this.towns[this.index].id
      const item=this.f.basin!.journey!.opening!.queue?.towns[id]?.items[Number(row)]
      if(item)this.perform(queueAction(this.f,id,item,queue,undefined,
        button.dataset.budget===undefined?undefined:Number(button.dataset.budget)))
      return
    }
    const {guide,guideTown}=button.dataset
    if(guide){
      const {action}=materialGuide(this.f,guide as Ware,guideTown===undefined?undefined:+guideTown)
      if(action)this.perform(action)
      return
    }
    if(desk==='trade')return this.done({id:'trade',label:''})
    if(button.dataset.trail)return this.done(watch(button.dataset.trail,''))
    if(desk==='cancel')return this.cancel()
    if(desk==='decision'&&this.decision)return this.done(this.decision)
    if(button.dataset.visit)return this.visit(+button.dataset.visit)
    if(branch)return this.pick(this.selected,branch as Upgrade)
    if(need){
      this.focusWare=need as Ware
      const project=this.plans[this.selected]?.upgrade
      const target=project&&(this.branch??options(project)[0])
      this.focusPrice=button.closest('.queue-row')?undefined:target?specs[target].cost:this.page==='farm'?farmCost:undefined
      this.tab('supplies')
      const i=this.plans.findIndex(p=>p.ware===need)
      if(i>=0)this.pick(i)
      return
    }
    if(link!==undefined)return this.perform(this.links[+link])
    if(town!==undefined)return this.change(+town)
    if(plan!==undefined)return this.pick(+plan)
    if(desk==='confirm')return this.confirm()
    if(desk==='office')return this.office()
    if(desk==='town'&&this.queueOpen)return this.setQueue(false)
    if(desk&&this.tabs.includes(desk as Page))this.tab(desk as Page)
  }
  private confirm(){
    if(this.militaryKey){
      const item=this.military.find(r=>r.key===this.militaryKey)
      if(!item||this.militaryNote?.pending||!(item.task||item.swap||item.service))return
      const town=this.towns[this.index].id
      const shell=this.host.querySelector('.town-desk')
      this.army?.orderAtTown(town,item,(f,message,pending)=>{
        this.militaryNote={town,key:item.key,message,pending,until:f.tick+145}
        if(this.army?.embedded||this.page!=='build'||!shell?.isConnected||
          shell!==this.host.querySelector('.town-desk')||town!==this.towns[this.index]?.id)return
        this.refresh(f,true)
      })
      return
    }
    const a=this.current
    if(a)this.perform(a)
  }
  private browseFamily(locals:boolean,step=0){
    if(this.page!=='family'||this.f.basin!.journey!.people?.family?.spouse)return
    const places=familyTowns(this.f)
    const current=this.familyTown??this.towns[this.index].id
    const i=Math.max(0,places.findIndex(t=>t.id===current))
    this.familyTown=!locals?undefined:places.length?places[(i+step+places.length)%places.length].id:-1
    this.selected=0
    this.render()
  }
  private visit(id:number){
    const t=this.f.basin!.frontier!.towns[Math.floor(id/100)]
    if(!t||!canMeet(this.f,t))return
    const local=this.towns.findIndex(a=>a.id===t.id)
    if(local<0){
      this.visiting=true
      this.towns=[t]
      this.index=0
    }else this.index=local
    this.tab('residents')
    const index=this.plans.findIndex(p=>p.person===id)
    if(index>=0)this.pick(index)
  }
  cancel(){
    if(this.queueOpen){this.setQueue(false);return true}
    if(!this.decision)return false
    this.pick(this.selected)
    return true
  }
  private perform(a:FieldAction){
    if(a.message?.type==='townQueue'){
      const {town,revision}=a.message.order
      if(this.pending?.town===town&&this.pending.revision===revision)return
      this.pending={town,revision,report:this.f.basin!.journey!.reports?.at(-1)?.id??0,tick:this.f.tick}
    }
    if(a.id.startsWith('visit/'))return this.visit(Number(a.id.split('/')[1]))
    if(!a.confirm||a.message?.type!=='people')return this.done(a)
    this.decision=a
    const box=this.host.querySelector<HTMLElement>('.resident-preview')!
    box.innerHTML='<div class="people-card people-confirm"><strong>'+this.plans[this.selected].label+'</strong><div>'+a.context+
      '</div><div class="people-actions"><button data-desk="decision"><kbd>F</kbd>'+a.confirm+
      '</button><button data-desk="cancel">'+say('Cancel','取消')+'</button></div></div>'
    box.scrollIntoView({block:'nearest'})
  }
  private office(){
    if(this.visiting||this.towns[this.index]?.owner!==0||!this.f.basin!.journey!.founded)return
    if(this.page!=='build')this.tab('build')
    const site=this.towns[this.index].site
    this.done({id:'office',town:site>=0?site:undefined,label:''})
  }
  private tab(page:Page){
    if(!this.tabs.includes(page))return
    this.familyTown=undefined
    this.decision=undefined
    if(page!=='supplies'){this.focusWare=undefined;this.focusPrice=undefined}
    else if(!this.militaryKey&&!this.focusWare&&(this.page==='build'||this.page==='farm')){
      const plan=this.plans[this.selected],choices=plan?.upgrade?options(plan.upgrade):[]
      const target=this.branch??(choices.length===1?choices[0]:undefined)
      this.focusPrice=target?specs[target].cost:this.page==='farm'&&plan?.need?farmCost:undefined
    }
    this.militaryKey=undefined
    this.page=page;this.selected=0;this.render()
  }
  private change(i:number){
    this.militaryKey=undefined
    this.focusWare=undefined
    this.focusPrice=undefined
    this.index=(i+this.towns.length)%this.towns.length
    if(this.familyTown!==undefined){
      this.familyTown=undefined
      return this.browseFamily(true)
    }
    if(!this.tabs.includes(this.page))this.page=this.tabs[0]??'build'
    this.selected=0
    this.render()
  }
  private pickMilitary(row:Row,refresh=false){
    const town=this.towns[this.index]
    if(this.page!=='build'||town.site!==row.site||row.site<0)return
    this.militaryKey=row.key
    this.branch=this.current=this.decision=this.enqueue=undefined
    this.links=[]
    this.host.querySelector('[data-supply-stale]')?.remove()
    this.host.querySelectorAll<HTMLButtonElement>('[data-plan],[data-military]').forEach(button=>
      button.setAttribute('aria-pressed',String(button.dataset.military===row.key)))
    const preview=this.host.querySelector<HTMLElement>('.town-preview')!
    const note=this.militaryNote
    const message=note?.town===town.id&&note.key===row.key&&(note.pending||note.until>this.f.tick)?note.message:undefined
    preview.innerHTML=militaryDetails(this.f,town,row,message)
    const links=this.host.querySelector('.town-links')!
    links.innerHTML=''
    let button=this.host.querySelector<HTMLButtonElement>('[data-desk=confirm]')!
    const key=JSON.stringify([town.id,row.key,row.task,row.existing,row.swap,row.service])
    if(button.dataset.localOrder!==key){
      const next=button.cloneNode(false) as HTMLButtonElement
      next.dataset.localOrder=key
      button.replaceWith(next)
      button=next
    }
    button.hidden=!(row.task||row.swap||row.service)
    button.disabled=button.hidden||!!note?.pending
    const label='<kbd>F</kbd>'+row.button+(row.task?' · '+townName(town):'')
    if(button.innerHTML!==label)button.innerHTML=label
    if(!refresh)preview.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  private pick(i:number,branch?:Upgrade,refresh=false){
    this.militaryKey=undefined
    this.host.querySelector('[data-military][aria-pressed=true]')?.setAttribute('aria-pressed','false')
    const previous=this.current
    this.host.querySelector('[data-supply-stale]')?.remove()
    this.decision=undefined
    this.enqueue=undefined
    this.current=undefined
    this.links=[]
    if(!this.plans.length)return
    this.selected=(i+this.plans.length)%this.plans.length
    const p=this.plans[this.selected], t=this.towns[this.index]
    const buttons=this.host.querySelectorAll<HTMLButtonElement>('[data-plan]')
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(this.selected===k)))
    if(this.page==='supplies'){
      const selected=buttons[this.selected]
      selected.dataset.note=p.info
      selected.setAttribute('aria-description',p.info)
      const dispatch=this.host.querySelector('.ledger-crew'),trip=this.host.querySelector('.ledger-trip')
      if(dispatch)dispatch.innerHTML=t&&p.ware?crewButton(this.f,p.ware,t.id,false,p.supply?.preview):''
      if(trip)trip.innerHTML=t?crewSummary(this.f,t.id):''
    }
    if(!branch&&!p.training)buttons[this.selected].scrollIntoView({block:'nearest',inline:'nearest'})
    this.branch=branch
    this.current=p.action
    this.links=p.links??[]
    let need=p.need,shortages:Ware[]=[],deficit:Pack|undefined
    if(this.page==='residents'||this.page==='family'){
      this.host.querySelector('.resident-preview')!.innerHTML=p.preview!
      return
    }else if(this.page==='captain'){
      this.host.querySelector('.captain-preview')!.innerHTML=p.preview!
    }else if(p.training){
      this.host.querySelector('.town-preview')!.innerHTML=trainingComparison(this.plans[0],p)
    }else if(p.upgrade){
      const next=improvement(this.f,t,p.upgrade,branch)
      const preview=this.host.querySelector<HTMLElement>('.town-preview')!
      preview.innerHTML=next.html
      this.current=next.action
      need=next.missing
      shortages=next.shortages??[]
      deficit=next.deficit
      if(branch&&!(refresh&&this.host.querySelector('[data-desk=confirm]:focus')))
        preview.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true})
    }else{
      this.host.querySelector('.town-preview')!.innerHTML='<div class="town-site"></div><div><strong class="town-location"></strong><div class="town-info"></div></div>'
      const diagram=this.host.querySelector<HTMLElement>('.town-site')!
      diagram.hidden=!p.site
      if(p.site){
        const x=50+(p.site.x-t.x)*.12,y=50+(p.site.y-t.y)*.1
        diagram.innerHTML='<i style="left:'+x+'%;top:'+y+'%">'+p.art+'</i><b>'+icon('hold')+'</b>'
      }
      this.host.querySelector('.town-info')!.textContent=p.info
      this.host.querySelector('.town-location')!.textContent=p.site?say('Site · ','选址 · 旗帜')+at(t,p.site)+say(' of the flag','侧'):''
    }
    const o=this.f.basin!.journey!.opening!
    let candidate:BuildItem|undefined
    if(p.upgrade){
      const choices=options(p.upgrade),target=choices.length===1?choices[0]:branch
      if(target&&choices.includes(target))candidate={kind:p.upgrade.kind,target}
    }else if(this.page==='build'){
      const offer=o.offers.filter(a=>a.town===t.id)[this.selected]
      if(o.project&&offer?.cost&&!offer.project)candidate={kind:offer.kind}
    }else if(this.page==='farm'&&o.project&&!o.estate?.farms.some(a=>a.town===t.id)){
      candidate={kind:'farm'}
    }
    if(candidate){
      const items=o.queue?.towns[t.id]?.items??[]
      const existing=items.findIndex(a=>a.kind===candidate!.kind)
      const type=this.current?.message?.type
      if(items.length&&(type==='commission'||type==='estate'))this.current=undefined
      if(existing<0){
        this.enqueue=queueAction(this.f,t.id,candidate,'add')
        this.current??=this.enqueue
      }
    }
    let b=this.host.querySelector<HTMLButtonElement>('[data-desk=confirm]')!
    // A changed quote needs a fresh target, even when its label is identical.
    if(b.dataset.localOrder||refresh&&JSON.stringify(previous)!==JSON.stringify(this.current)){
      const next=b.cloneNode(false) as HTMLButtonElement
      delete next.dataset.localOrder
      b.replaceWith(next)
      b=next
    }
    b.disabled=!this.current
    const label=this.current?'<kbd>F</kbd>'+this.current.label:''
    if(b.innerHTML!==label)b.innerHTML=label
    b.hidden=!this.current
    const missing=shortages.length?shortages:need?[need]:[]
    const source=missing.map(g=>'<span class="town-need"><button data-need="'+g+'">'+goodName(g)+'</button>'+
      guideButton(this.f,g,t.id)+crewButton(this.f,g,t.id,true,deficit?.[g])+'</span>').join('')
    const links=this.host.querySelector('.town-links')!
    const markup=source+(this.enqueue&&this.current!==this.enqueue?
      '<button data-queue="add"><kbd>Q</kbd>'+say('Add to queue','加入队列')+'</button>':'')+
      this.links.map((l,i)=>'<button data-link="'+i+'">'+l.label+'</button>').join('')
    // Keep held pointer targets and the grid's scroll position during live updates.
    if(!refresh||links.innerHTML!==markup)links.innerHTML=markup
    if(p.training&&!refresh)buttons[this.selected].scrollIntoView({block:'nearest',inline:'nearest'})
  }
  private planList(){
    if(this.page==='supplies')return supplyRows(this.plans)
    if(this.page==='workshop'&&this.plans[0]?.training)return trainingGrid(this.plans)
    return `<div class="town-plans">${this.plans.map((p,i)=>`<button data-plan="${i}"${p.ware?' data-ware="'+p.ware+'"':''}${p.person!==undefined?' data-person="'+p.person+'" data-craft="'+p.craft+'"':''} data-missing="${!!p.missing}">${p.art}<span>${p.label}<small>${p.description}</small><em>${p.status}</em></span><kbd>${i+1}</kbd></button>`).join('')}</div>`}
  private familyHeading(t:FrontierTown,place?:FrontierTown){
    const local=this.familyTown!==undefined
    const town=place?`<div class="family-place">
      <button data-family-town="prev" aria-label="${say('Previous town','上一座城镇')}">←</button>
      <strong>${townName(place)}</strong>
      <button data-family-town="next" aria-label="${say('Next town','下一座城镇')}">→</button>
    </div>`:'<strong>'+townName(t)+' · '+say('Family','家庭')+'</strong>'
    return `<div class="town-heading family-heading">${town}
      <div class="family-filter" role="group" aria-label="${say('Meet people','认识新朋友')}">
        <button data-family="court" aria-pressed="${!local}">${say('Royals & guilds','王族与会长')}${local?'<kbd>X</kbd>':''}</button>
        <button data-family="locals" aria-pressed="${local}">${say('Townsfolk','普通居民')}${local?'':'<kbd>X</kbd>'}</button>
      </div></div>`
  }
  private render(refresh=false){
    const f=this.f,b=f.basin!,j=b.journey!,o=j.opening!,t=this.towns[this.index]
    const tradeLabel=say('Supplies & trade','物资与贸易')
    const title=!t&&!this.visiting?tradeLabel:this.visiting?say('Residents','居民'):this.page==='build'?say('Construction','建设'):say('Towns','城镇')
    const unified=this.page==='build'&&t?.owner===0&&!this.visiting&&j.founded
    this.military=unified?localMilitary(f,t):[]
    const head=unified?constructionHeader():
      '<header><h2 id="road-title">'+icon('hold')+title+'</h2><button data-road="close">'+say('Back','返回')+' <kbd>Esc</kbd></button></header>'
    if(!t&&!this.visiting){
      this.plans=supplyPlans(f)
      this.host.innerHTML=`<section class="town-desk ui-sheet">${head}
        <div class="town-layout market-pack"><article class="supplies-page">
          <div class="town-heading"><span>${say('Coins ','金币 ')+j.wealth!.crown.coins+' · '+say('Pack ','行囊 ')+volume(o.estate?.pack)}</span></div>
          ${this.planList()}<div class="town-preview" aria-live="polite"></div>${tradeHeader(f)}${tradeTraffic(f)}
        </article></div>
        <footer><span class="town-hint">${f.partner?say('Live','实时'):say('Paused','已暂停')}</span><span class="town-links"></span><button data-desk="confirm"></button></footer>
      </section>`
      this.pick(this.selected)
      return
    }
    if(!t){
      this.host.innerHTML='<section>'+head+'<p>'+say('Accept a town’s pledge at its flag to commission your first building.','在旗帜旁接受城镇效忠，即可建造首座建筑。')+'</p></section>'
      return
    }
    const captain=this.page==='captain', family=this.page==='family',residents=this.page==='residents'||family
    const directory=family&&!j.people?.family?.spouse
    const place=directory&&this.familyTown!==undefined?b.frontier!.towns[this.familyTown]:undefined
    const memory=j.memory?.town===t.id?j.memory:undefined,foreign=foreignResidence(b,t)
    const store=j.wealth!.stores[t.id],post=j.banners?.posts.find(p=>p.town===t.id)
    const troops=post?post.stationed-(post.returning?.count??0):0
    const wardens=b.frontier!.folk?.filter(u=>u.posted&&u.hp&&u.home===t.id).length??0
    const strength=(post?say(troops+' on duty','在岗 '+troops)+' · '+
      say((post.returning?.count??0)+' returning','回城中 '+(post.returning?.count??0))+' · ':'')+
      wardens+say(' posted wardens',' 驻防卫士')
    if(family)this.plans=this.familyTown!==undefined&&!place?[]:familyPlans(f,place??t,!!place)
    else this.plans=residents?residentPlans(f,t):captain?captainPlans(f,t):this.page==='workshop'?workshopPlans(f,t):
      this.page==='farm'?farmPlans(f,t):this.page==='supplies'?supplyPlans(f,t,this.focusWare,this.focusPrice):o.offers.filter(x=>x.town===t.id).map(x=>buildPlan(f,x))
    const summary=(a:FrontierTown)=>this.page==='supplies'?townTradeSummary(f,a):a.owner===-1?say('Market','集市'):a.danger?say('In danger','战斗中'):residents?residentActivity(a):captain?
      j.banners?.posts.find(p=>p.town===a.id)?.captain??(j.memory?.town===a.id&&j.memory.successor?
        j.memory.successor+say(' · Physician',' · 医师'):say('No captain','队长空缺')):townRank(a)+' · '+townReputation(a)
    const stockpile=residents?'':goods.filter(g=>stock(store,g)||store.specialty===g)
      .map(g=>'<span style="color:'+goodColor(g)+'">'+goodName(g)+' × '+stock(store,g)+'</span>').join('')
    const context=this.page==='supplies'||foreign?'':residents?localSummary(t):captain&&j.memory?townRecord(t,memory):captain?`<strong>${say('Army orders','军队命令')}</strong>
      <small>${say('Captains stay home when you call the banners.','召集各军时，队长留守。')}</small>
      <small>${say('Choose “Bring everyone” to take them with you. Send the army home to resume work.','全军随我时，队长会随军出征。让军队归驻地即可复工。')}</small>`:
      `<strong>${say('Local produce','本地物产')}</strong>
      <b style="color:${goodColor(store.specialty)}">${goodName(store.specialty)}</b>
      ${j.pass?.road?.town===t.id?'<small>'+say('Frosthaven · ','霜港村 · ')+deliveryCount(j.pass.road.deliveries)+'<br>'+roadStatus(j.pass.road)+'</small>':''}
      ${store.last?'<small>'+say('Last delivery','上次送达')+' · '+goodName(store.last.good)+(store.last.from===MOUNTAIN_SOURCE?say(' · Frosthaven',' · 霜港村'):store.last.from>=0&&store.last.from!==t.id?' · '+townName(b.frontier!.towns[store.last.from]):'')+'</small>':''}`
    const labels={family:[say('Family','家庭'),'H'],farm:[say('Farm','农庄'),'G'],supplies:[say('Supplies','物资'),'S'],build:[say('Build','建造'),'B'],workshop:[say('Recruit','募兵'),'A'],captain:[say('Captain','队长'),'C'],residents:[say('Residents','居民'),'V']}
    const tabs=this.visiting&&this.tabs.length===1?'':'<nav>'+this.tabs.map(p=>
      `<button data-desk="${p}"${p==='supplies'?' title="'+tradeLabel+'"':''} aria-pressed="${this.page===p}">${labels[p][0]}<kbd>${labels[p][1]}</kbd></button>`).join('')+'</nav>'
    const hint=residents||this.page==='supplies'?say('↑ ↓ Choose · PgUp PgDn Scroll','↑ ↓ 选择 · PgUp PgDn 滚动'):say('↑ ↓ Select','↑ ↓ 选择')
    const details=family?say('Family','家庭'):residents?townReputation(t):captain&&memory?.lodge?identity(memory):''
    const empty=directory&&!this.plans.length?say('No one to meet here. Try another town.','这里暂时没有可拜访的人。去其他城镇看看吧。'):''
    const content=`<div class="town-layout">
        <aside><strong>${this.visiting?townOwner(t,j):say('Towns','城镇')+' · '+this.towns.length}</strong>
        <nav>${this.towns.map((a,i)=>`<button data-town="${i}" aria-pressed="${i===this.index}"><span>${townName(a)}<small>${summary(a)}</small></span></button>`).join('')}</nav>
          <div class="town-produce">${context}</div></aside>
        <article class="${family?'resident-page family-page':residents?'resident-page':this.page+'-page'}${unified?' by-place':''}">
          ${directory?this.familyHeading(t,place):`<div class="town-heading"><strong>${townName(t)}${details?' · '+details:''}</strong><span>${this.page==='supplies'||this.page==='farm'?
            say('Coins ','金币 ')+j.wealth!.crown.coins+' · '+say('Pack ','行囊 ')+volume(o.estate?.pack):
            t.population+' '+say('residents','居民')+' · '+(residents?townRank(t):strength)}</span></div>`}
          ${captain||residents||this.page==='supplies'||this.page==='workshop'?'':'<div class="town-stock"><b>'+say('Stores','库存')+'</b>'+stockpile+'</div>'}
          ${tabs}
          ${this.page==='workshop'&&j.banners?.recruitment?.posts.length?
            '<button type="button" class="ui-button recruit-link" data-kingdom-recruit="true"><b>'+say('Kingdom recruitment','王国募兵')+'</b><span>'+say('Set targets across towns','全境自动补员')+' ›</span></button>':''}
          ${this.page==='build'||this.page==='farm'?buildSchedule(f,t):''}
          ${unified?facilities(!!bagAt(f,t),!!o.queue?.towns[t.id]?.items.length):''}
          ${this.planList()}
          ${unified?militarySection(f,t,this.military,this.plans.length):''}
          ${residents?'<div class="resident-preview" aria-live="polite">'+empty+'</div>'+(family||foreign?'':localHistory(f,t)):captain?'<div class="captain-preview" aria-live="polite"></div>'+residentHalls(f,t):
            '<div class="town-preview" aria-live="polite"></div>'}
          ${this.page==='supplies'?tradeHeader(f,t)+tradeTraffic(f,t):''}
        </article>
      </div>`
    // A live timer update must not interrupt a click on Kingdom or Confirm.
    // Replace the navigation only when the available pages actually change.
    const layout=refresh&&this.host.querySelector('.town-desk > .town-layout')
    if(layout){
      if(this.header!==head&&layout.previousElementSibling)layout.previousElementSibling.outerHTML=head
      layout.outerHTML=content
    }else this.host.innerHTML=`<section class="town-desk ui-sheet">${head}${content}
      <footer><span class="town-hint">${f.partner?say('Live · ← → Town · ','实时 · ← → 城镇 · '):this.visiting?say('Paused · Visiting · ','已暂停 · 拜访 · '):say('Paused · ← → Town · ','已暂停 · ← → 城镇 · ')}${hint}</span><span class="town-links"></span>${this.page==='supplies'?'<span class="ledger-crew"></span>':''}${residents?'':'<button data-desk="confirm"></button>'}</footer>
    </section>`
    this.header=head
    this.host.querySelector<HTMLElement>('[data-town][aria-pressed=true]')!.scrollIntoView({block:'nearest'})
    const selected=this.plans[this.selected]?.upgrade
    const branch=refresh&&this.branch&&selected&&options(selected).includes(this.branch)?this.branch:undefined
    const military=this.military.find(r=>r.key===this.militaryKey)
    if(military)this.pickMilitary(military,refresh)
    else this.pick(this.selected,branch,refresh)
    if(this.page==='build'||this.page==='farm')this.host.querySelector('article')!.scrollTop=0
  }
}
