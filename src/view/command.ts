import { CAMPS, FIELD, MID, SIEGE_RADIUS, TILT, clamp, dist2, type Frame, type Vec } from '../game/model'
import { fordArt } from './fordArt'
import { bannerArt } from './bannerArt'
import { BannerPanel, armySummary, reliefAction, stanceLabel } from './bannerPanel'
import { postName } from './reinforcementText'
import { ForcePicker, type Force } from './forcePicker'
import { companyBadge, companyName } from './companyIdentity'
import { WatchTarget } from './watchTarget'
import { wingStatus } from './offensiveText'
import { supportOrder } from './tideBook'
import { fieldForce, fieldRole } from '../game/fieldRoles'
import { ORDERS, type Order } from '../game/model'
import { rosterSize, type BannerOrder } from '../game/bannerRules'
import { fordGroup, fordOrders, fordTarget, mountFordHud } from './fordHud'
import type { Control, FieldReply } from '../game/runner'
import type { Destination } from '../game/content'
import { canCall, fieldGoal, fieldRoster, type FieldGoal } from '../game/fieldCommand'
import { canLeap } from '../game/thunderstep'
import { visibility } from '../game/vision'
import { t } from '../i18n'
import { say, siteName } from './insight'
import { PLEDGE_RADIUS } from '../game/journey'
import { missionName, squadState, squadTarget } from './squadHud'
import { crown, icon } from './icons'
import { Front } from './front'
import { Realm } from './realm'
import { councilTown, townName } from './frontierText'
import type { FrontierTown } from '../game/frontier'
import { apron } from './terrain'
import { company, inks, label, lightning, pennant, ring, standard, trail } from './standards'
import { raidAction, raidingCaptain, roadCaptain, waitingCaptain } from './roadVigilArt'
import { bendName } from './raidOrders'
import { siegeCaptain } from './initiativeFront'
import { siegePhase } from './siegeOrders'
import './command.css'
import { RoadJournal, roadSigns } from './roadJournal'
import { regaliaArt } from './regaliaArt'
import { duelCue } from './duelCue'
import { treasureFX } from './treasureFX'
import { wildheartArt } from './wildheartArt'
import { dragonFX } from './dragonFX'
import { formationFX } from './formationFX'
import { traditions } from './traditions'
import { fellowshipArt } from './fellowshipArt'
import { Paths } from './paths'
import { councilHint } from './trails'
import { campaignGoal, posted, warFronts } from './conquestText'
import { invading } from '../game/rivalCampaign'

type Action = Extract<Control, {type: 'field'}>['order']
type Drag = { id: number; start: Vec; last: Vec; pan: boolean; moved: boolean; add: boolean }
const point = (e: MouseEvent) => ({x:e.clientX, y:e.clientY})
const write = (el: Element, text: string) => {
  if (el.textContent !== text) el.textContent = text
}

function markup() {
  return `<div id="field-orders">
    <button type="button" id="command-key" data-direct="open">
      ${pennant(0)}<span>${say('Command','指挥')}<small></small></span><kbd>Tab</kbd>
    </button>
    <div id="command-view">
      <div class="command-surface"></div>
      <header><b>${say('Command','指挥')}</b><span>${say('Paused','已暂停')}</span></header>
      <button class="battle-key" data-direct="close">${icon('solo')}${say('Resume','继续战斗')}<kbd>Tab</kbd></button>
      <nav>
        <button data-direct="minus" aria-label="${say('Zoom out','缩小')}">−</button>
        <button data-direct="plus" aria-label="${say('Zoom in','放大')}">+</button>
      </nav>
      <div class="command-sites"></div>
      <div class="company-pins">${[1,2,3].map(i=>`<button data-direct="${i}" style="--color:${inks[i]}" hidden>${pennant(i)}${i}</button>`).join('')}</div>
      <div class="command-strip">
        <button data-direct="council" hidden>${crown}<span></span></button>
        <div class="command-receipt" role="status"></div>
        <div class="command-detail">
          <div class="selection-total">${icon('follow')}<strong></strong>${say('selected','人已选')}</div>
          <button data-direct="half" title="${say('Select half of your available troops','选择一半可调动的士兵')}">${say('Select Half','选一半')}</button>
          <button data-direct="all" title="${say('Select all available troops','选择所有可调动的士兵')}">${say('Select All','全选')}</button>
          <button data-direct="recall">${say('Rejoin','归队')}<kbd>R</kbd></button>
          <button data-direct="leap" hidden>${icon('bolt')}${say('Thunderstep','雷霆降临')}<kbd>Space</kbd></button>
        </div>
        <div class="command-tips">${say('Drag to select  ·  Click to order  ·  WASD to pan  ·  Wheel to zoom','拖选士兵　·　点击下令　·　WASD 移动视角　·　滚轮缩放')}</div>
      </div>
    </div>
    <section id="command-roster">
      <h3>${icon('people')}${say('Units & objectives','部队与任务')}</h3>
      <div id="war-orders" hidden></div>
      <button data-direct="home" style="--color:${inks[0]}">
        ${pennant(0)}<span><b></b><small></small></span><kbd>0</kbd>
      </button>
      <div id="companies">${[1,2,3].map(i=>`<button data-direct="${i}" style="--color:${inks[i]}" hidden>
        ${pennant(i)}<span><b></b><small></small></span><kbd>${i}</kbd></button>`).join('')}</div>
    </section>
  </div>`
}

export class Command {
  private root!: HTMLElement
  private buttons: HTMLButtonElement[] = []
  private pins: HTMLButtonElement[] = []
  private follow!: HTMLElement
  private armyLink?: HTMLButtonElement
  private sites: HTMLButtonElement[] = []
  private f?: Frame
  private slots: number[] = []
  private selected = new Set<number>()
  private force?:ForcePicker
  private scope:Force|'custom'='all'
  private field:number[]=[]
  private highlightUntil=0
  private tacticalReceipt=''
  private sent=0
  private keys = new Set<string>()
  private drag?: Drag
  private hover?: Vec
  private site = -1
  private pending = false
  private receipt = ''
  private struck?: Vec & {at: number}
  private camera = {x:0,y:0,z:1}
  front?: Front
  realm?: Realm
  paths?: Paths
  private watchOrder=false
  private objectives:FieldGoal[]=[]
  private warMarkup=''
  private fordHud?:ReturnType<typeof mountFordHud>
  private bannerPanel?:BannerPanel
  private bannerOrder?:BannerOrder
  private armyOpen=false
  private aiming=false
  private journal?:RoadJournal
  open = false

  constructor(
    private hud: HTMLElement,
    private pause: (open: boolean, live?:boolean) => boolean,
    private issue: (order: Action) => void,
    private chime: (special: boolean) => void,
  ) {
    window.addEventListener('keyup', e => this.keys.delete(e.code))
  }

  mount(enabled: boolean, ford=false) {
    this.paths?.close()
    this.paths=undefined
    this.journal?.clear()
    this.journal=undefined
    this.hud.classList.toggle('campaign',enabled)
    this.hud.classList.remove('kingsford','mobilizing')
    this.force?.destroy()
    this.force=undefined
    this.scope='all'
    this.highlightUntil=0
    this.field=[]
    this.selected.clear()
    this.tacticalReceipt=''
    this.sent=0
    this.armyLink?.remove()
    this.armyLink=undefined
    this.fordHud=undefined
    this.bannerPanel=undefined
    this.bannerOrder=undefined
    this.aiming=this.armyOpen=false
    this.f = this.struck = undefined
    this.sites = []
    this.warMarkup=''
    this.objectives=[]
    this.pending = false
    this.watchOrder=false
    this.realm?.close()
    this.realm=undefined
    this.front = undefined
    if (!enabled) return
    this.hud.insertAdjacentHTML('beforeend',markup())
    this.root = this.hud.querySelector('#field-orders')!
    this.buttons = [...this.root.querySelectorAll<HTMLButtonElement>('#companies button')]
    this.pins = [...this.root.querySelectorAll<HTMLButtonElement>('.company-pins button')]
    const follow=this.hud.querySelector<HTMLButtonElement>('[data-order=follow]')!
    follow.querySelector('#follow-hint')!.textContent=say(
      'Call the main force and nearby squads. Hold to recall every squad. The home guard stays at camp.',
      '召集主力及附近小队。长按召回所有小队。主营守军留守。')
    this.follow=follow.querySelector('span')!
    this.follow.innerHTML='<b></b><small></small>'
    if(!ford){
      const link=this.armyLink=document.createElement('button')
      link.type='button'
      link.id='army-link'
      link.innerHTML=icon('horn')+'<b>'+say('Army','军队')+'</b><span></span><strong>›</strong>'
      link.onclick=()=>{
        this.launch()
        if(this.open)this.bannerPanel?.show()
      }
      follow.before(link)
      this.bannerPanel=new BannerPanel(this.root,o=>this.mobilize(o),()=>this.aim(true),active=>{
        this.armyOpen=active
        this.aim(false)
        if(!this.open||!this.f)return
        this.site=-1
        this.hover=undefined
        this.tell('')
        if(active){
          this.armyCamera()
          this.tell(this.f.basin?.journey?.banners?.mode?
            say('Orders stay active · Drag to pan · Tab to resume','军令持续生效 · 拖动平移 · Tab 继续'):
            say('Choose who to call · Drag to pan · Wheel to zoom','选择军队 · 拖动平移 · 滚轮缩放'))
        }else{
          this.focus(this.f.heroes[0])
          this.refresh()
        }
      },point=>{
        this.aim(false)
        this.focus(point)
        this.tell(say('Drag to pan · Wheel to zoom · Tab to resume','拖动平移 · 滚轮缩放 · Tab 继续'))
      },group=>this.action(String(group)))
      this.journal=new RoadJournal(this.hud,this.root)
      this.paths=new Paths(this.hud,this.root,this.pause,()=>this.realm?.untrack(),o=>this.mobilize(o),
        (color,slot)=>{if(this.f)this.realm?.observe(slot===undefined?WatchTarget.standard(this.f,color):WatchTarget.unit(this.f,slot))})
      const focus=(p:Vec,id:number)=>{
        this.launch(id)
        if(this.open)this.focus(p)
      }
      this.realm = new Realm(this.hud,this.root,()=>this.pause(true,true),
        town=>this.expedition(town),town=>focus(town,0),this.paths,focus)
      this.front = new Front(this.hud, id=>this.launch(id),this.realm)
    }
    this.root.onclick = e => {
      const button = (e.target as Element).closest('button')
      if (!button || button.disabled || !this.f) return
      button.blur()
      if(button.hasAttribute('data-offensive-orders'))this.paths?.show()
      else if(button.dataset.pinCompany!==undefined&&this.realm){
        const color=Number(button.dataset.pinCompany),watch=this.realm.watch
        watch.pinned=watch.pinned?.color===color?undefined:WatchTarget.standard(this.f,color)
      }else if (button.dataset.site) {
        this.send(this.siteGoal(Number(button.dataset.site)))
      } else if (button.dataset.direct) this.action(button.dataset.direct)
    }
    const surface = this.find('.command-surface')
    surface.oncontextmenu = e => e.preventDefault()
    surface.onpointerdown = e => {
      if (this.drag) return
      e.preventDefault()
      surface.setPointerCapture(e.pointerId)
      this.drag = { id:e.pointerId, start:point(e), last:point(e), pan:this.armyOpen || e.button!==0 || e.altKey, moved:false, add:e.shiftKey }
    }
    surface.onpointermove = e => {
      const d = this.drag
      if (!d) {
        this.hover = point(e)
        return
      }
      if (e.pointerId !== d.id) return
      const p = point(e)
      d.moved ||= dist2(d.start,p)>16
      if (d.pan && d.moved) this.pan(d.last.x-p.x,d.last.y-p.y)
      d.last = p
    }
    surface.onpointerup = e => {
      const d = this.drag
      if (!d || e.pointerId!==d.id) return
      this.drag = this.hover = undefined
      const p = point(e)
      if(this.armyOpen){
        if(!d.moved&&this.aiming&&e.button===0)this.mobilize({action:'rally',point:this.world(p)})
        return
      }
      if (d.moved) {
        if (!d.pan) this.choose(this.box(d.start,p),d.add)
      } else {
        const unit = this.hit(p)
        if (!d.pan && unit!==undefined) this.choose([unit],d.add)
        else if (!this.selected.size) this.tell(say('Drag across your soldiers first','请先拖选士兵'))
        else this.send(this.goal(p))
      }
    }
    surface.onpointercancel = () => { this.drag = undefined }
    surface.onpointerleave = () => { this.hover = undefined }
    surface.addEventListener('wheel', e => {
      e.preventDefault()
      this.zoom(clamp(-e.deltaY*(e.deltaMode ? .045 : .002),-.35,.35),point(e))
    },{passive:false})
  }

  private find(selector: string) { return this.root.querySelector<HTMLElement>(selector)! }

  update(f: Frame) {
    if (!f.soloGrowth || !f.basin) return
    this.f = f
    const v=f.basin, team=v.teams[0]
    if(v.journey?.opening){
      if(!this.force){
        this.force=new ForcePicker(this.hud,this.root,role=>this.pick(role),order=>this.tactic(order))
        this.hud.querySelector('#follow-hint')!.textContent=say('Bring selected troops to you. Press 0 to select the whole field army.','召集选中部队。按 0 选择全部出征部队。')
      }
      this.field=fieldForce(f)
      this.root.classList.toggle('field-control',!!this.field.length||!!v.journey.banners||!!v.journey.standard?.companies?.some(c=>c.members.length))
      this.syncSelection()
    }
    this.bannerPanel?.update(f,this.open)
    if(v.ford){
      this.fordHud??=mountFordHud(this.hud)
      this.fordHud(f)
    }
    if(v.journey){
      this.paths?.update(f)
      this.journal?.update(f,this.paths?.hint)
    }
    if (f.outcome!==null) this.close()
    if (this.open) {
      this.slots = this.force?fieldForce(f,true):fieldRoster(f,0)
      for (const i of this.selected) if (!this.slots.includes(i)) this.selected.delete(i)
      const main=this.find('[data-direct=home]'), h=f.heroes[0]
      write(main.querySelector('b')!,say('Main force','主力')+' · '+this.column().length)
      write(main.querySelector('small')!,h.order==='follow'?say('Follow commander','跟随统帅'):t(h.order))
      if (!v.ford && !this.sites.length) {
        const host=this.find('.command-sites')
        this.sites = this.targets().map((p,i)=>{
          const button=document.createElement('button')
          button.dataset.site=String(i)
          button.onpointerenter=()=>{this.site=i}
          button.onpointerleave=()=>{this.site=-1}
          // Site numbers address orders. Frontier town IDs address the story.
          const title='culture' in p ? townName(p) : siteName(v,i)
          button.innerHTML=icon('hold')+crown+'<span>'+title+'</span><small></small>'
          host.append(button)
          return button
        })
      }
      const targets=this.targets(), seat=councilTown(v)
      this.sites.forEach((button,i)=>{
        const p=targets[i]
        button.hidden=!visibility(f,0,p)
        if (button.hidden) return
        const council=seat && ('culture' in p ? p.id===seat.id : i===seat.site)
        button.classList.toggle('coronation',!!council)
        button.style.setProperty('--color',council?'#ffe087':p.owner===0?inks[1]:p.owner===1?'#ff9677':inks[0])
        const war=v.journey?.conquest
        const threatened=war?.fronts.find(a=>a.town>=0 && dist2(p,v.frontier!.towns[a.town])<1)
        const occupied=war?.lost.find(a=>dist2(p,v.frontier!.towns[a.town])<1)
        button.classList.toggle('under-attack',!!threatened||!!occupied)
        const action=threatened?(threatened.near?say('Under attack','遭到攻击'):say('Targeted','来袭目标')):occupied?say('Reclaim','收复'):council ? (v.journey!.envoy!.arrived?say('Coronation','加冕地点'):say('Meet the envoy','信使会合点')) :
          v.journey?.founded===false?say('Rally here','到此集结'):p.owner===0?say('Defend','驻守'):say('Take & hold','占领并驻守')
        write(button.lastElementChild!,action)
      })
    }
    const a=v.journey?.banners
    this.hud.classList.toggle('mobilizing',!!a)
    if(a&&this.armyLink){
      write(this.armyLink.querySelector('span')!,armySummary(a))
      this.armyLink.classList.toggle('exposed',a.all)
      this.armyLink.classList.toggle('road-blocked',!!a.support?.blocks.some(r=>!r.patrol))
    }
    write(this.find('#command-key small'),a ?
      (a.mode&&!a.rally?a.joined+a.party+say(' with you',' 人同行'):this.field.length+say(' in field',' 人出征'))+' · '+
        rosterSize(a)+say(' total',' 人总计') :
      v.journey?.opening && !f.count[0] ? say('Map & trade','地图与贸易') :
      f.count[0]+(f.count[0]===1?say(' soldier',' 士兵'):say(' troops',' 士兵')))
    const nearby=team.squads.reduce((n,q)=>q && canCall(f.heroes[0],q)?n+q.left:n,0)
    const deployed=team.squads.some(Boolean)
    write(this.follow.querySelector('b')!,t('follow')+(!this.force&&nearby?' +'+nearby:''))
    write(this.follow.querySelector('small')!,!this.force&&deployed?say('Hold for all squads','长按召回所有小队'):'')
    this.buttons.forEach((button,i)=>{
      const q=team.squads[i]
      button.hidden=!q
      if(!q)this.pins[i].hidden=true
      if (!q) return
      const ready=!v.ford && v.journey?.leap!==false && canLeap(f.heroes[0],q)
      const town=q.mission==='guard' && v.frontier?.towns.find(t=>dist2(q,t)<118**2)
      const patrol=q.roadPatrol===undefined?undefined:v.frontier?.towns[q.roadPatrol]
      const captain=roadCaptain(f,i+1),raid=raidingCaptain(f,i+1),standby=waitingCaptain(f,i+1)
      const relief=v.journey?.conquest?.rival?.initiative?.active.find(r=>r.side===0&&r.group===i+1&&r.ordered===q.ordered&&r.slot===q.captain&&q.mission==='guard')
      const siege=siegeCaptain(f,i+1),plan=v.journey?.conquest?.rival?.siege
      const staged=plan?.staged?.group===i+1&&plan.staged.ordered===q.ordered&&q.captain===plan.staged.ranks[0].slot
      const unit=v.journey?.standard?.companies?.find(c=>c.members.length &&
        (siege||staged||raid||standby ? c.primary : c.captain?.slot===q.captain))
      const operation=v.journey?.conquest?.rival?.offensive
      const tide=v.journey?.conquest?.rival?.tide
      const wing=tide&&tide.ended===undefined&&unit&&unit.color===tide.supportColor&&tide.post!==undefined?supportOrder(f,tide):
        operation?.phase==='active'&&operation.supportColor===unit?.color&&
        operation.wing!=='overridden'&&operation.wing!=='return'?wingStatus(f,operation):undefined
      const crest=unit ? String(unit.color) : ''
      if((button.dataset.crest??'')!==crest){
        button.dataset.crest=crest
        button.firstElementChild!.outerHTML=unit?companyBadge(unit.color):pennant(i+1)
      }
      const name=siege?.name??(staged?plan.name:undefined)??relief?.name??raid?.name??standby?.name??captain?.name??unit?.captain?.name??company(i+1)
      const mission=siege?siegePhase(siege,true):relief?reliefAction(relief):standby||staged?say('Awaiting orders','待命'):raid?raidAction(raid):
        captain?say('Guard','守卫'):patrol?say('Patrol','巡逻'):(q.scout||q.searching)&&q.mission!=='return'?say('Scout','侦察'):town && town.owner!==0 ?
        v.journey?.founded===false?say('Rally','集结'):missionName('capture') : missionName(q.mission)
      const target=siege?postName(f,siege.town):relief?postName(f,relief.phase==='return'?relief.home:relief.town):
        standby||staged?say('P → Rival','P → 敌情'):raid?.bend?bendName(raid.bend):raid?townName(v.frontier!.towns[raid.from]):
        captain?say('Pass','山隘'):patrol?townName(patrol):(v.ford && fordTarget(q))??squadTarget(f,0,q)
      button.classList.toggle('fighting',q.state==='combat')
      button.classList.toggle('charged',ready)
      button.title=(unit?companyName(unit.color)+' · ':'')+[name,squadState(q.state),wing??mission+' · '+target].join(' · ')
      if(ready)button.title+=say(' · Thunderstep ready',' · 可雷霆降临')
      const squad=siege??relief??raid
      write(button.querySelector('b')!,name+' · '+(squad?squad.left+'/'+squad.sent:q.left))
      const raidDetail=raid?.phase!=='battle'?target:raid.remainingAtBend!==undefined?
        say('Patrol of '+raid.foes,'巡逻队 '+raid.foes+' 人'):say(raid.foes+(raid.foes===1?' guard':' guards'),raid.foes+' 名护卫')
      write(button.querySelector('small')!,wing??(standby||staged?target:raid?mission+(raid.phase==='return'||raid.handoff!==undefined?'':' · '+raidDetail):
        v.ford?target+' · '+squadState(q.state):mission+(siege?.phase==='retreat'?' · ':' → ')+target))
      this.pins[i].title=button.title
    })
    this.root.classList.toggle('deployed',deployed)
    this.realm?.update(f,this.realm.active?this.reserve().length:0)
    const live=this.realm?.watch.pinned?.color
    if(live===undefined){
      if(this.hud.dataset.liveCompany!==undefined)delete this.hud.dataset.liveCompany
    }else if(this.hud.dataset.liveCompany!==String(live))this.hud.dataset.liveCompany=String(live)
    this.front?.update(f,this.open || !!this.realm?.active)
    if(this.open) this.refresh()
    else this.updateForce()
  }

  // The same selection drives the live hotkeys and the paused map. Filters
  // track reinforcements and casualties. A box selection keeps its members.
  private syncSelection(){
    if(this.scope==='custom'){
      const available=new Set(fieldForce(this.f!,true))
      for(const i of this.selected)if(!available.has(i))this.selected.delete(i)
    }else{
      this.selected.clear()
      if(typeof this.scope==='number'){
        const unit=this.f!.basin?.journey?.standard?.companies?.find(c=>c.color===this.scope)
        if(!unit)return
        const available=new Set(this.field)
        for(const {slot} of unit.members)if(available.has(slot))this.selected.add(slot)
        return
      }
      for(const i of this.field){
        if(this.scope==='all'||fieldRole(this.f!.armies[0][i].kind!)===this.scope)this.selected.add(i)
      }
    }
  }
  private updateForce(){
    if(!this.force||!this.f)return
    const f=this.f,v=f.basin!,j=v.journey!
    const current=(i:number):Order|undefined=>{
      const u=f.armies[0][i]
      if(u.group){
        const q=v.teams[0].squads[u.group-1]
        return q?.mission==='attack'||q?.mission==='siege'?'charge':undefined
      }
      return j.stances?.[i]??(j.banners?.rally&&j.banners.detached.includes(i)?'hold':f.heroes[0].order)
    }
    const selected=[...this.selected],first=selected.length?current(selected[0]):undefined
    this.force.update(f,this.field,this.scope,selected,first&&selected.every(i=>current(i)===first)?first:undefined)
  }
  pick(scope:Force){
    if(!this.force)return
    this.force.close()
    this.scope=scope
    this.syncSelection()
    this.highlightUntil=performance.now()+1600
    this.tell('')
    if(this.open)this.refresh()
    else this.updateForce()
  }
  tactic(order:Order){
    if(!this.force)return false
    if(this.pending||!this.selected.size){
      if(this.open&&!this.selected.size)this.tell(say('Choose soldiers first','请先选择士兵'))
      return true
    }
    this.pending=true
    this.tacticalReceipt=this.force.describe(this.scope,this.selected.size,order)
    this.issue({tactic:order,whole:this.scope==='all',slots:[...this.selected]})
    return true
  }

  private targets() {
    const v=this.f!.basin!
    return [...v.sites,...(v.frontier?.towns.filter(t=>t.wild>=0)??[])]
  }
  private reserve(){
    this.slots=fieldRoster(this.f!,0)
    return this.column().filter((_,i)=>!(i%2))
  }
  private expedition(town:FrontierTown) {
    if(this.pending)return
    const slots=this.reserve()
    if(!slots.length || !this.pause(true))return
    const goal:Destination=town.site>=0 ? this.siteGoal(town.site) :
      {x:town.x,y:town.y,mission:'guard',site:-1,post:-1}
    this.watchOrder=this.pending=true
    // Pause, order, resume in the same worker queue. The town view stays live.
    this.issue({slots,goal})
    this.pause(false)
  }
  private group() {
    const groups = new Set([...this.selected].map(i=>this.f!.armies[0][i].group))
    return groups.size===1 ? [...groups][0] ?? 0 : 0
  }

  private column() {
    const detached=this.f!.basin?.journey?.banners?.detached
    return this.slots.filter(i=>{
      const u=this.f!.armies[0][i]
      return !u.group && !u.guard && !u.busy && !u.recovering && !detached?.includes(i)
    })
  }

  private choose(slots: number[], add=false) {
    if(this.force)this.scope='custom'
    if(!add) this.selected.clear()
    for(const i of slots) {
      if(add && this.selected.has(i)) this.selected.delete(i)
      else this.selected.add(i)
    }
    this.tell('')
    this.refresh()
  }
  private tell(text: string) {
    this.receipt=text
    if(text)this.find('[data-direct=council]').hidden=true
    write(this.find('.command-receipt'),text)
  }
  private refresh() {
    const f=this.f!, id=this.group(), q=f.basin!.teams[0].squads[id-1]
    this.updateForce()
    this.warOrders(f)
    write(this.find('.selection-total strong'), String(this.selected.size))
    const main=this.column()
    this.find('[data-direct=home]').setAttribute('aria-pressed',String(!!main.length && main.every(i=>this.selected.has(i)) && main.length===this.selected.size))
    this.buttons.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(id===i+1))
      this.pins[i].setAttribute('aria-pressed',String(id===i+1))
    })
    this.find('.command-detail').style.setProperty('--selection',inks[id])
    const leap=this.find('[data-direct=leap]')
    leap.hidden=!!f.basin?.ford || f.basin?.journey?.leap===false || !canLeap(f.heroes[0],q)
    this.find('[data-direct=recall]').hidden=![...this.selected].some(i=>f.armies[0][i].group || f.armies[0][i].guard)
    const seat=councilTown(f.basin), locate=this.find('[data-direct=council]')
    locate.hidden=!seat || !!this.receipt
    if (seat && !this.receipt) {
      write(locate.querySelector('span')!,say('Locate ','定位')+townName(seat)+' · '+councilHint(f))
      write(this.find('.command-receipt'),'')
    } else if(!this.receipt) write(this.find('.command-receipt'),
      !leap.hidden ? say('Teleport here and blast nearby enemies','传送到军旗处，雷击周围的敌人') :
      !this.selected.size ? say('Drag over soldiers or choose a squad','拖选士兵或选择小队') :
      f.basin?.ford?say('Pick an order or click the battlefield','选择命令或点击战场下令'):
      f.basin?.journey?.founded===false?say('Give field orders here · P in battle opens your journal','在此下达命令 · 战斗中按 P 查看日志'):
      (!id && !f.basin!.teams[0].squads.some(Boolean) && f.basin!.sites[0].owner!==0 && dist2(f.heroes[0],f.basin!.sites[0])<1900**2 ?
        say('Click Ashwick to take and hold the village','点击灰木村，占领并驻守') : ''))
  }

  launch(id=0) {
    const f=this.f
    if (!f || this.open || (f.basin?.journey?.founded===false && !f.basin.journey.opening && !f.count[0]) || !this.pause(true)) return
    this.open=true
    this.hud.classList.add('directing')
    if(!this.force)this.selected.clear()
    this.force?.close()
    this.tell('')
    this.update(f)
    const seat=councilTown(f.basin)
    const target=f.basin?.journey?.opening && (this.objectives[0]??this.paths?.tracked?.place)
    const scout=f.basin?.journey?.conquest?.invasion?.center
    if(scout&&target)this.focus(scout,target,true)
    else this.focus(f.heroes[0], seat ?? target ?? (f.basin!.sites[0].owner!==0 ? f.basin!.sites[0] : undefined), !!seat || !!target)
    if(id) this.action(String(id))
    else if(f.basin?.ford) {
      const main=this.column(), horse=fordGroup(f,main,'horse')!
      this.choose(horse.length?horse:main)
    }
    else if(!this.force)this.action(f.basin?.journey?.founded===false?'all':'half')
  }
  close() {
    this.paths?.close()
    this.realm?.close()
    if(!this.open) return
    this.open=false
    this.bannerPanel?.close()
    this.drag=this.hover=undefined
    this.site=-1
    this.keys.clear()
    this.hud.classList.remove('directing')
    this.pause(false)
  }

  key(code:string, repeat=false) {
    if (/^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(code)) this.keys.add(code)
    if (repeat) return
    if(this.aiming&&code==='Escape')return this.aim(false)
    if (['Tab','Escape','Enter'].includes(code)) this.close()
    if(this.armyOpen){
      if(code==='Equal'||code==='Minus')this.zoom(code==='Equal'?.25:-.25)
      if(/^(Digit|Numpad)[1-6]$/.test(code))this.bannerPanel?.officerKey(code.slice(-1))
      return
    }
    if (/^(Digit|Numpad)[0-3]$/.test(code)){
      if(this.force)return code.endsWith('0')?this.pick('all'):this.tactic(ORDERS[Number(code.slice(-1))-1])
      this.action(code.endsWith('0')?'home':code.slice(-1))
    }
    if (code==='KeyR') this.action('recall')
    if (code==='KeyF'&&this.objectives.length)this.action('war/0')
    if (code==='Space') this.action('leap')
    if (code==='Equal'||code==='Minus') this.action(code==='Equal'?'plus':'minus')
  }

  private action(key:string) {
    const f=this.f!
    const id=Number(key)
    if(!this.open) return this.launch(id || 0)
    if(key==='close') return this.close()
    if(f.basin?.ford){
      const units=fordGroup(f,this.column(),key)
      if(units)return this.choose(units)
      if(key==='leap')return
    }
    if(key.startsWith('war/')){
      const goal=this.objectives[Number(key.slice(4))]
      if(goal && this.selected.size && !f.basin?.ford)this.focus(f.heroes[0],goal,true)
      if(goal)this.send(goal)
      return
    }
    if(key==='council') {
      const seat=councilTown(f.basin)
      if(seat)this.focus(seat)
      return
    }
    if(key==='home') {
      this.focus(f.heroes[0])
      this.choose(this.column())
      if(!this.selected.size)this.tell(say('Main force deployed · Select a squad','主力已派出 · 请选择小队'))
    }
    if(key==='plus'||key==='minus') this.zoom(key==='plus'?.25:-.25)
    if (key==='half'||key==='all') {
      const group=this.group()
      const column=group?this.slots.filter(i=>f.armies[0][i].group===group):this.column()
      this.choose(key==='all' ? column : column.filter((_,i)=>!(i%2)))
      if(!column.length) this.tell(say('No free troops · Drag to select from a post','主力已派出 · 可拖选驻军'))
    }
    if (id) {
      const q=f.basin!.teams[0].squads[id-1]
      if (!q) return
      this.choose(this.slots.filter(i=>f.armies[0][i].group===id))
      this.focus(q.center,q,true)
    }
    if (key==='recall') {
      const {x,y}=f.heroes[0]
      this.send({x,y,mission:'return',post:-1,site:-1})
    }
    if (key==='leap' && !this.pending) {
      const group=this.group()
      if (f.basin?.journey?.leap!==false && canLeap(f.heroes[0],f.basin!.teams[0].squads[group-1])) {
        this.pending=true
        this.issue({leap:group})
      }
    }
  }

  // These shortcuts issue the same paused field orders as a map click.
  // No free reinforcements, no teleport and no remote claim of a flag.
  private warOrders(f:Frame) {
    const host=this.find('#war-orders'),v=f.basin!
    this.objectives=[]
    if(v.ford){
      host.hidden=false
      const html=fordOrders(f,this.column(),this.selected,this.objectives)
      if(this.warMarkup!==html)host.innerHTML=this.warMarkup=html
      return
    }
    host.hidden=!v.journey?.conquest
    if(host.hidden)return
    const tasks=warFronts(f),primary=campaignGoal(f)
    const scout=v.teams[0].sightedAt===undefined
    const invasion=v.journey!.conquest!.invasion, army=v.journey!.banners
    // Only the announced kingdom invasion takes priority over a known camp.
    const defense=invading(invasion)?tasks[0]:undefined
    // Local goals can describe a blocked road or a resident. Only an
    // actual conquest target is a valid destination for a military order.
    const actions=primary.target!=='conquest'||!primary.place?tasks:
      defense?[defense,primary,...tasks.slice(1)]:scout?[...tasks,primary]:[primary,...tasks]
    if(!actions.length){host.hidden=true;return}
    const count=this.selected.size
    const buttons=actions.map((task,i)=>{
      const p=task.place!,id=posted(f,p)
      const campaign=task===primary
      const town=campaign?undefined:v.frontier!.towns.find(t=>dist2(t,p)<1)
      const goal:FieldGoal=town&&town.site>=0?this.siteGoal(town.site):
        {x:p.x,y:p.y,site:-1,post:-1,mission:campaign&&!scout?'attack':'guard',
          ...(campaign&&scout&&v.journey!.conquest!.search?{searching:true as const}:{})}
      const call=task===defense&&this.scope==='all'&&army&&!army.active?army.available:0
      if(call)goal.defendTown=invasion!.town
      if(army?.mode&&!campaign){
        if(task.target?.startsWith('reclaim/'))goal.reclaimTown=town?.id
        else goal.reliefTown=town?.id??-1
      }
      this.objectives.push(goal)
      const action=campaign?(scout?say('Scout the road','侦察道路'):say('Attack rival camp','攻打敌营')):task.title
      const detail=goal.reliefTown!==undefined||goal.reclaimTown!==undefined?
        say('Send '+(count+call)+' · Resume orders when safe','派出 '+(count+call)+' 人 · 安全后回原岗位'):
        goal.searching&&army?.mode?say('Return after scouting','侦察后回原岗位'):
        call?say('Call '+call+' · Send '+(count+call),'召集 '+call+' · 派出 '+(count+call)):
        id?company(id)+' · '+say('Reinforce','增援'):campaign?task.mark:task.hint.split(' · ')[0]
      return `<button data-direct="war/${i}" class="${campaign?'march':'defend'}" ${!count&&!call?'disabled':''}>
        <span><b>${action}</b><small>${detail}</small></span>${!i?'<kbd>F</kbd>':''}</button>`
    }).join('')
    const html='<b>'+(this.objectives[0]?.defendTown!==undefined?(army?.mode?say('Call reinforcements','召集援军'):say('Call the banners','召集各军')):
      count?say('Send selected · ','派遣选中士兵 · ')+count:say('Select troops for orders','选择士兵下令'))+'</b>'+buttons
    if(this.warMarkup!==html)host.innerHTML=this.warMarkup=html
  }
  private aim(on:boolean){
    this.aiming=on
    this.root.classList.toggle('aiming',on)
    if(this.armyOpen)this.tell(on?say('Click land to place your rally flag · Esc cancels','点击陆地设置集结点 · Esc 取消'): '')
  }
  private mobilize(order:BannerOrder){
    if(this.pending)return
    this.aim(false)
    this.bannerOrder=order
    this.pending=true
    this.issue({banners:order})
  }
  private armyCamera(){
    const f=this.f!,m=f.basin!.journey!.banners!,roster=this.find('#command-roster').offsetWidth+30
    const locations=[f.heroes[0],...m.posts.map(p=>p.town<0?CAMPS[0]:f.basin!.frontier!.towns[p.town]),...(m.rally?[m.rally]:[]),
      ...m.support?.blocks??[],...m.support?.columns??[]]
    const x=locations.map(p=>p.x),y=locations.map(p=>p.y)
    const z=Math.min(1.05,(innerWidth-roster)/(Math.max(...x)-Math.min(...x)+670),
      Math.max(235,innerHeight-170)/((Math.max(...y)-Math.min(...y)+640)*TILT))
    this.camera={x:(Math.max(...x)+Math.min(...x)-roster/z)/2,y:(Math.max(...y)+Math.min(...y))/2+60,z}
  }
  private send(goal:FieldGoal) {
    if(this.pending) return
    if(!this.selected.size&&goal.defendTown===undefined) return this.tell(say('Select soldiers first','请先选择士兵'))
    this.pending=true
    this.sent=this.selected.size+(goal.defendTown===undefined?0:this.f!.basin!.journey!.banners!.available)
    this.issue({slots:[...this.selected],goal})
  }
  receive(result:FieldReply['result']) {
    this.pending=false
    const f=this.f!
    if(this.tacticalReceipt){
      const receipt=this.tacticalReceipt
      this.tacticalReceipt=''
      if(result==='tactic')this.chime(false)
      const message=result==='tactic'?receipt:say('No available troops','暂无可用部队')
      if(this.open)this.tell(message+say(' · Tab to resume',' · Tab 继续'))
      else this.force?.confirm(message)
      return
    }
    if(this.bannerOrder){
      const o=this.bannerOrder,v=f.basin?.journey?.banners
      this.bannerOrder=undefined
      if(o.action==='siege'||o.action==='recallSiege'||o.action==='recallGuard'){
        const ok=result==='banners'
        const msg=!ok?say('Orders changed · Check the target and available troops','军情有变 · 请检查目标和可用兵力'):
          o.action==='recallGuard'?say('Guard recalled · The town must hold alone','已召回守军 · 城镇将独自防守'):
          o.action==='recallSiege'?say('Siege called off · Survivors resume their duties','已取消围城 · 幸存者返回原岗位'):
          postName(f,o.town)+' · '+(o.wait?say('Waiting for scouts to confirm an opening','等待侦察兵确认出击时机'):
            say('Siege ordered','已下令攻城'))
        if(ok)this.chime(false)
        if(this.open)this.tell(msg+say(' · Tab to resume',' · Tab 继续'))
        else if(!ok)this.realm?.note(msg)
        return
      }
      if(o.action==='offensive'||o.action==='tide'){
        if(result==='banners')this.chime(false)
        else this.force?.confirm(say('Orders changed · P → Legion','军情有变 · P → 军团战史'))
        return
      }
      if(o.action==='raid'||o.action==='recallRaid'){
        const ok=result==='banners'
        const msg=!ok?say('Orders changed · Check the convoy and captain','军情有变 · 请查看车队与队长状态'):
          o.action==='recallRaid'?say('Raid ended · Survivors resume their duties','结束袭击 · 幸存者恢复原任务'):
          o.bend?say('Ambush ordered · ','已下令伏击 · ')+bendName(o.bend):
          o.standing?say('Captain assigned to raid this route','队长将持续伏击此路车队'):
          say('Captain assigned to one interception','队长将拦截本次车队')
        if(ok)this.chime(false)
        if(this.open)this.tell(msg+say(' · Tab to resume',' · Tab 继续'))
        else if(!ok)this.realm?.note(msg)
        return
      }
      if(!this.open||!this.armyOpen)return
      if(result!=='banners'||!v){
        this.tell(o.action==='rally'?say('Choose dry land inside the map · Try again','请在地图内选择陆地，重新集结'):
          o.action==='patrol'?say('Patrol unavailable · Check the road','暂无法派出巡逻队 · 请检查道路'):
          say('Order unavailable · Check your posts','命令不可用 · 请检查驻地'))
        return
      }
      this.chime(false)
      if(o.action==='stance'||o.action==='recallRelief'){
        const message=o.action==='stance'?stanceLabel(o.order):say('Squad recalled · Standing orders unchanged','已召回小队 · 常驻军令不变')
        this.tell(postName(f,o.town)+' · '+message+say(' · Tab to resume',' · Tab 继续'))
        return
      }
      if(o.action==='patrol'){
        const road=v.support?.blocks.find(b=>b.town===o.town)
        if(road)this.focus(road)
        this.tell(say('Patrol dispatched · Tab to resume','巡逻队已出发 · Tab 继续'))
        return
      }
      if(this.force)this.pick('all')
      else this.choose([])
      if(v.mode&&o.action!=='captain'){
        const message=o.action==='rally'?say('Reinforcements will rally at the flag','援军将在旗帜处集结'):
          o.action==='all'?say('All troops called · Posts exposed','全军出征 · 驻地失去防御'):
          o.action==='home'?o.town===undefined?say('Army returning home · Reinforcements off','军队回防 · 停止增援'):
            say('This post will keep its troops','该驻地的部队将留守'):
          o.town===undefined?say('Reinforcements will join you automatically','援军将自动前来会合'):
            say('This post will send reinforcements when safe','该驻地安全时将派出援军')
        this.tell(message+say(' · Tab to resume',' · Tab 继续'))
        return
      }
      const troops=v.joined+v.marching
      this.tell(o.action==='captain'?(o.slot<0?say('Captain returning to you','队长正向你会合'):
        f.basin!.frontier!.comrades![o.slot]+say(' now leads the garrison',' 已接管驻军')):
        o.action==='home'?say('Returning to their posts · Tab to resume','返回驻地 · Tab 继续'):
        (o.action==='rally'?say('Rally flag set','已设置集结旗'):say('Banners called','已发出召集令'))+
        ' · '+troops+say(' mobilized · Tab to march',' 人出动 · Tab 出发'))
      return
    }
    if(this.watchOrder){
      this.watchOrder=false
      this.realm?.note(result==='full' ? say('All squads deployed · Tab to redirect','小队已全部派出 · 按 Tab 调遣') :
        typeof result==='number' ? company(result)+say(' is on the way','已出发') : say('No free troops','暂无空闲士兵'))
      return
    }
    if(result==='leap') {
      this.struck={...f.heroes[0],at:performance.now()}
      this.chime(true)
      return this.close()
    }
    if(!this.open) return
    if(result==='blocked')return this.tell(say('Objective changed · Choose a new order','任务已变更 · 请重新下令'))
    if(result==='full') return this.tell(say('Three banners in use · Rejoin or move a squad','三面军旗已用完 · 可召回或调遣小队'))
    if(typeof result!=='number') return this.tell(say('Select another squad','请重选小队'))
    this.chime(false)
    if(!this.force)this.choose([])
    const q=f.basin!.teams[0].squads[result-1]
    const goal=q&&((f.basin?.ford && fordTarget(q))??squadTarget(f,0,q))
    this.tell(q ? company(result)+' · '+this.sent+'  →  '+goal+say('   ·   Tab to march','　·　Tab 出发') :
      say('Rejoining the main force','正在返回主力'))
  }

  private focus(a:Vec, b=a, mission=false) {
    if(this.f?.basin?.ford){
      const west=this.find('#command-roster').offsetWidth+30
      const z=Math.min((innerWidth-west-46)/1350,(innerHeight-170)/480,1.55)
      this.camera={x:MID.x-west/(2*z),y:MID.y+20,z}
      return
    }
    // In the opening shot, fit both the player and the first known village.
    if(!mission && dist2(a,b)>1900**2) b=a
    const margin=this.armyOpen||this.f?.basin?.journey?.conquest?this.find('#command-roster').offsetWidth+30:0
    const z=Math.min(1.2,(innerWidth-margin)/(Math.abs(a.x-b.x)+640),
      Math.max(230,innerHeight-205)/(Math.abs(a.y-b.y)*TILT+360))
    this.camera={x:(a.x+b.x)/2, y:(a.y+b.y)/2, z:Math.max(z,innerWidth/FIELD.width,innerHeight/(FIELD.height*TILT))}
    this.camera.x-=margin/2/this.camera.z
  }
  private pan(x:number,y:number) {
    const c=this.camera
    const pad=apron(false)
    const mx=clamp(innerWidth/2/c.z-pad.x,0,FIELD.width/2)
    const my=clamp((innerHeight/2/c.z-pad.y)/TILT,0,FIELD.height/2)
    c.x=clamp(c.x+x/c.z,mx,FIELD.width-mx)
    c.y=clamp(c.y+y/c.z/TILT,my,FIELD.height-my)
  }
  private zoom(amount:number,p={x:innerWidth/2,y:innerHeight/2}) {
    const anchor=this.world(p), c=this.camera
    c.z=clamp(c.z*Math.exp(amount),Math.max(innerWidth/FIELD.width,innerHeight/(FIELD.height*TILT)),2.4)
    const after=this.world(p)
    this.pan((anchor.x-after.x)*c.z,(anchor.y-after.y)*TILT*c.z)
  }
  view(dt:number) {
    const down=(key:string,arrow:string)=>Number(this.keys.has('Key'+key)||this.keys.has('Arrow'+arrow))
    this.pan((down('D','Right')-down('A','Left'))*dt*810,(down('S','Down')-down('W','Up'))*dt*810)
    return this.camera
  }
  private world({x,y}:Vec) {
    const c=this.camera
    return {x:c.x+(x-innerWidth/2)/c.z,y:c.y+(y-innerHeight/2)/c.z/TILT}
  }
  private screen=({x,y}:Vec)=>{
    const c=this.camera
    return {x:innerWidth/2+(x-c.x)*c.z,y:innerHeight/2+(y-c.y)*c.z*TILT}
  }
  private feet(slot:number) { return this.screen(this.f!.armies[0][slot]) }
  private body(slot:number) {
    const p=this.feet(slot)
    return {x:p.x,y:p.y-10*this.camera.z}
  }
  private hit(p:Vec) {
    let slot:number|undefined, best=Math.max(8,12*this.camera.z)**2
    for (const i of this.slots) {
      const d=dist2(this.body(i),p)
      if(d<best){slot=i;best=d}
    }
    return slot
  }
  private box(a:Vec,b:Vec) {
    return this.slots.filter(i=>{
      const p = this.body(i)
      return (p.x-a.x)*(p.x-b.x)<=0 && (p.y-a.y)*(p.y-b.y)<=0
    })
  }
  private goal(p:Vec) {
    return fieldGoal(this.f!,0,this.world(p))
  }
  private siteGoal(site:number): Destination {
    const goal=this.targets()[site]
    const {x,y,owner}=goal
    if('culture' in goal)return {x,y,site:-1,post:-1,mission:'guard'}
    return {x,y,site,post:-1,mission:owner===0?'guard':owner===1?'attack':'capture'}
  }
  draw(g:CanvasRenderingContext2D,f:Frame,ox:number,oy:number,z:number,now:number,reduced:boolean,visualTick=f.tick,original=false) {
    const screen = (p:Vec)=>({x:ox+p.x*z,y:oy+p.y*TILT*z})
    const guided=f.basin?.onslaught&&f.basin.onslaught.mode!=='full'
    if(guided&&!this.open&&!this.realm?.active)return
    if(f.basin?.ford)fordArt(g,f,screen,z,reduced,this.open)
    const time=reduced?0:now
    if(f.basin?.journey?.banners)bannerArt(g,f,screen,z,reduced,this.open)
    if(!this.open&&this.force&&this.scope!=='all'&&performance.now()<this.highlightUntil){
      for(const i of this.selected)ring(g,screen(f.armies[0][i]),Math.max(7,14*z),'#ffdb74',true)
    }
    if(this.open&&this.armyOpen){
      if(this.aiming&&this.hover){
        ring(g,this.hover,Math.max(21,z*54),'#ffda73',true)
        standard(g,this.hover,0,time,true)
      }
      return
    }
    if(f.basin?.journey){
      if(!this.open && !this.realm?.active)treasureFX(g,f,screen,z,reduced)
      traditions(g,f,screen,z,reduced)
      wildheartArt(g,f,screen,z,reduced,visualTick)
      dragonFX(g,f,screen,z,reduced,visualTick)
      if(original && !guided)formationFX(g,f,screen,z,reduced)
      regaliaArt(g,f,screen,z,reduced)
      fellowshipArt(g,f,screen,z,reduced)
      if(!this.open&&!this.realm?.watch.subject)roadSigns(g,f,screen,z,reduced,!!this.realm?.active)
      if(this.open)this.paths?.commandRoute(g,f,screen,z)
      else if(!this.realm?.active)this.paths?.guide(g,f,screen,z,reduced)
      if(!this.open && !this.realm?.active)duelCue(g,f,screen)
      if(f.basin.journey.conquest && f.basin.teams[0].sightedAt!==undefined && visibility(f,0,CAMPS[1])===2){
        const p=screen(CAMPS[1]),r=SIEGE_RADIUS*z
        const ink=f.exposed[1]?'#ffcd64':'#90e5ff'
        g.save()
        g.beginPath()
        g.ellipse(p.x,p.y,r,r*TILT,0,0,2*Math.PI)
        g.strokeStyle='#121c31';g.lineWidth=4;g.stroke()
        g.strokeStyle=ink;g.lineWidth=2;g.stroke()
        if(!f.exposed[1])for(const side of [-1,1]){
          const x=p.x+side*(r+9)
          g.beginPath();g.moveTo(x+side*7,p.y-6);g.lineTo(x,p.y);g.lineTo(x+side*7,p.y+6)
          g.lineWidth=6;g.strokeStyle='#121c31';g.stroke()
          g.lineWidth=3;g.strokeStyle=ink;g.stroke()
        }
        if(p.x>=0 && p.x<=innerWidth && p.y>=0 && p.y<=innerHeight)label(g,{x:p.x,y:p.y+r*TILT+16},say('Rival camp','敌方主营')+' · '+
          (f.exposed[1]?say('Exposed','已暴露'):say('Shielded','有护盾')),ink)
        g.restore()
      }
    }
    if(this.struck) lightning(g,screen(this.struck),z,(now-this.struck.at)/870,reduced)
    const markers:Vec[]=[]
    f.basin!.teams[0].squads.forEach((q,i)=>{
      if (!q) return
      const p=screen(q)
      if(this.open) {
        const pin=this.pins[i], origin=screen(q.center)
        if(dist2(q.center,q)>105**2) trail(g,f,q.center,q,screen,inks[i+1],time)
        // The matching numbered tab moves with the troops. The flag stays
        // on their objective even when the two are on opposite riverbanks.
        const x=Math.round(origin.x), start=Math.round(origin.y+24)
        let y=start
        while(markers.some(p=>Math.abs(p.x-x)<52 && Math.abs(p.y-y)<32))y+=33
        markers.push({x,y})
        pin.hidden=false
        pin.style.left=x+'px'
        pin.style.top=y+'px'
      }
      if (q.mission!=='return' && (this.open || q.banner?.planted!==undefined)) {
        const dx=q.site>=0?54*z:0
        standard(g,{x:p.x+dx,y:p.y},i+1,time,q.banner?.planted!==undefined)
      }
    })
    if(!this.open) return
    const targets=this.targets()
    const seat=councilTown(f.basin)
    if(seat){
      // The throne belongs to the adventurer. Keep its circle distinct
      // from the dashed order preview that follows the cursor.
      const at=screen(seat)
      g.save()
      g.beginPath()
      g.ellipse(at.x,at.y,PLEDGE_RADIUS*z,PLEDGE_RADIUS*TILT*z,0,0,Math.PI*2)
      g.strokeStyle='#261827bf';g.lineWidth=6;g.stroke()
      g.strokeStyle='#ffde71';g.lineWidth=3;g.stroke()
      g.restore()
    }
    this.root.classList.toggle('distant',z<.49)
    this.sites.forEach((button,i)=>{
      if(button.hidden) return
      const p=screen(targets[i])
      button.style.left=Math.round(p.x)+'px'
      const town=f.basin!.frontier?.towns.find(t=>dist2(t,targets[i])<1)
      const offset=town ? [124,124,160,160,192][town.rank] : 68
      let top=p.y-offset*z-8
      if(button.classList.contains('coronation') && p.y>=0 && p.y<innerHeight)
        top=Math.max(Math.min(p.y-14,132),top)
      button.style.top=Math.round(top)+'px'
    })
    const d=this.drag, p=this.hover, selection=inks[this.group()]
    const over=p && !d ? this.hit(p) : undefined
    const box=d && !d.pan && d.moved ? new Set(this.box(d.start,d.last)) : undefined
    for(const i of this.slots) {
      const chosen = box ? (box.has(i)!==(d!.add && this.selected.has(i))) : this.selected.has(i)
      const pos=this.feet(i)
      if(chosen&&this.force&&this.scope==='all'&&!box&&i!==over){
        // A full army of overlapping selection circles hides the soldiers.
        // A short gold underline at each pair of feet keeps the line readable.
        const x=Math.round(pos.x),y=Math.round(pos.y+3*z),r=Math.max(2,Math.round(6*z))
        g.fillStyle='#0b1830'
        g.fillRect(x-r-1,y-1,2*r+2,4)
        g.fillStyle=selection
        g.fillRect(x-r,y,2*r,2)
      }else if(chosen||i===over)ring(g,pos,Math.max(6,13*z),i===over?'#fff':selection,true)
      else {
        const group=f.armies[0][i].group
        g.fillStyle=group ? inks[group] : '#e1efff'
        g.fillRect(Math.round(pos.x)-2,Math.round(pos.y)+2,5,3)
      }
    }
    if (box && d) {
      const w=d.last.x-d.start.x,h=d.last.y-d.start.y
      g.fillStyle='#ffda692e'
      g.fillRect(d.start.x,d.start.y,w,h)
      g.strokeStyle=inks[0]
      g.lineWidth=2
      g.strokeRect(d.start.x,d.start.y,w,h)
      label(g,{x:d.last.x,y:d.last.y-23},String(box.size),inks[0])
      return
    }
    if(!this.selected.size || d) return
    const goal=this.site>=0 ? this.siteGoal(this.site) : p && over===undefined ? this.goal(p) : undefined
    if(!goal) return
    const origin={x:0,y:0}
    for (const i of this.selected) {
      const u=f.armies[0][i]
      origin.x+=u.x/this.selected.size
      origin.y+=u.y/this.selected.size
    }
    const end=screen(goal)
    const color=goal.mission==='siege'||goal.mission==='attack'?'#ff9972':selection
    if (dist2(origin,goal)>70**2) trail(g,f,origin,goal,screen,color,time)
    ring(g,end,Math.max(19,z*(goal.site>=0?90:40)),color,true)
    const action=goal.site>=0 && goal.mission!=='guard'?say('Take & hold','占领并驻守'):
      goal.mission==='guard'?say('Hold','驻守'):goal.mission==='return'?say('Rejoin','归队'):
      goal.mission==='siege'?say('Breach & hold','破城并驻守'):say('Attack','进攻')
    label(g,{x:end.x,y:end.y+Math.max(42,68*z)},action+' · '+this.selected.size,color)
  }
}
