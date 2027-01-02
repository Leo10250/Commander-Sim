import { mapDeathPin } from './deathMark'
import type {Decree} from '../game/charters'
import type { BannerOrder } from '../game/bannerRules'
import { onRoad } from '../game/ironConvoy'
import { raidSites } from '../game/captainRaid'
import {wealthBook,wealthMap} from './wealthBook'
import type { CityOrder } from '../game/cityStates'
import { cityClaim, cityQuote, cityRoutes } from './cityDiplomacy'
import { CAMPS, FIELD, TILT, clamp, dist2, type Frame, type Vec } from '../game/model'
import { TYPES } from '../game/content'
import { visibility } from '../game/vision'
import { t } from '../i18n'
import { realmName, townName } from './frontierText'
import { account, kingdom, pastTrail, TrailTracker, road, distance, type Tale } from './trails'
import { badge, glyphs } from './trailBadges'
import { icon } from './icons'
import { say } from './insight'
import { label } from './standards'
import { targetCorners, targetMark, reachMarks } from './targetMarks'
import { roadTarget } from './roadTarget'
import { localSeat, partnerSeat, playerColor } from './playerColors'
import { cartPins, chartPartner, heroPin, mapText, otherPin, townPin } from './mapPlayers'
import { cargoAnchor, cargoGuide } from './cargoArt'
import { escortCue } from './escort'
import { apron, LAND_SCALE } from './terrain'
import { mapFog } from './mapFog'
import { chronicle, firstStandard } from './legionBook'
import { companyHue } from './companyIdentity'
import { sharedLegion, supportRoutes } from './legionSupport'
import { offensiveBlock } from './offensiveBook'
import { walkingRecord } from './walkingBook'
import { harvestRecord } from './harvestBook'
import { godRecord, godTrail } from './godBook'
import { kinRecord, kinTrail } from './kinBook'
import { royalSeal, storyBook, storySeal, storyTitle, unreadStory } from './kingdomStories'
import {watchBook,watchSeal} from './patrolBook'
import {roadHistory} from './roadReports'
import { coronationChecklist } from './coronation'
import { raidMarks, vigilObjective } from './roadVigilArt'
import { convoyPin, convoyRoute } from './convoyArt'
import { convoyId } from './convoyIntel'
import { diversionMarks, rematchMarks } from './cartography'
import { rivalBook } from './rivalBook'
import { raidOrder } from './raidOrders'
import { siegeOrder, siegeOrders } from './siegeOrders'
import { rivalId, rivalTrail } from './rivalIntel'
import { rivalBadge } from './rivalArt'
import { currentTide, tideRoutes, tideBook, tideDebrief } from './tideBook'
import './paths.css'
import './rivalBook.css'
import './companyBook.css'
import './offensiveBook.css'

const colors={rival:'#ffad83',people:'#9be5bc',front:'#ff9977',deed:'#ffd58c',supply:'#ffe382',escort:'#76ebe4',rumor:'#ffdc8d',dragon:'#ffab67',blades:'#c9aeff',drum:'#fc8081',kingdom:'#8cebd4',unliving:'#bcabff',walking:'#d8f68a',harvest:'#8ceeff',gods:'#ffcc83',army:'#ffacc6'}
const symbols={rival:8,people:9,front:2,deed:3,supply:9,escort:9,rumor:9,dragon:0,blades:1,drum:2,kingdom:3,unliving:4,walking:5,harvest:6,gods:7,army:8}
const tabs=()=>[
  ['trails','trails','T',say('Trails','线索')],
  ['history','history','Y',say('History','历程')],
  ['rival','rival','R',say('Rival','敌情')],
  ['wealth','wealth','W',say('Trade','商路')],
  ['army','army','A',say('Hybrid troops','混合兵')],
  ['gods','gods','O',say('Gods','诸神')],
  ['harvest','harvest','H',say('Harvesters','收割者')],
  ['walking','walk','K',say('Citadel','行走巨城')],
  ['legion','roll','L',say('Legion','军团战史')],
] as const
type Page=ReturnType<typeof tabs>[number][0]

// An opening illustration fills the space where discoveries will be
// written. It has no relationship to the terrain or number of secrets.
const frontispiece=()=>`<figure>
  <svg viewBox="0 0 220 126" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">
    <defs>
      <linearGradient id="trail-sky" x2="0" y2="1">
        <stop stop-color="#25284f"/><stop offset=".37" stop-color="#b96374"/>
        <stop offset=".55" stop-color="#ffb565"/><stop offset=".7" stop-color="#ffdf8d"/>
      </linearGradient>
      <path id="trail-pine" d="M0 0l-4 10h2l-5 8h3l-6 9h8v6h4v-6h8l-6-9h3l-5-8h2z"/>
    </defs>
    <path fill="url(#trail-sky)" d="M0 0h220v126H0z"/>
    <path fill="#ffd69c" d="M27 21h3v1h-3zM28 20h1v3h-1zM74 15h2v2h-2zM158 25h1v3h-1zM157 26h3v1h-3zM188 12h1v1h-1zM57 32h1v1h-1z"/>
    <path fill="#fff1ae" d="M106 43h10v2h4v3h3v4h2v14h-2v5h-24v-5h-2V52h2v-4h3v-3h4z"/>
    <path fill="#f99968" d="M11 47h41v2H11zM62 51h16v1H62zM90 54h17v1H90zM119 50h18v1h-18zM170 41h30v2h-30z"/>
    <path fill="#9f576c" d="M0 58l28-15 23 16 9-4 25 12 16-6 20 10 29-16 17 8 23-14 30 11v66H0z"/>
    <path fill="#643f60" d="M0 72l49-15 28 14 15-4 19 10 17-6 6 2 11-9 18 5 34-15 23-2v74H0z"/>
    <path fill="#392f51" d="M147 71V55h2v2h3v-2h2v7h4V48h-2l6-11 6 11h-2v9h4V46h3v2h4v-2h3v16h7v-9h3v2h3v-2h2v25z"/>
    <path fill="#ffc782" d="M161 50h2v4h-2zM174 52h2v4h-2zM150 60h1v3h-1zM189 59h2v3h-2z"/>
    <path fill="#91e8db" d="M162 37v-8h10l-2 2 2 2h-9v4z"/>
    <path fill="#342b4d" d="M0 59l34 12 12-4 35 14 37 3 32-16 12-7 23 3 35-9v71H0z"/>
    <path fill="#b8686a" d="M132 76h5l-29 10 33 4v3l-51 22H67l66-23-33-4v-2z"/>
    <path fill="#fcad6c" d="M132 76h2l-30 11 33 4-2 1-32-4h-2v-2z"/>
    <g fill="#212240"><use href="#trail-pine" x="17" y="37"/><use href="#trail-pine" x="30" y="55"/>
      <use href="#trail-pine" x="192" y="62"/><use href="#trail-pine" x="208" y="49"/></g>
    <path fill="#121c32" d="M0 69l38 13 30 2 12-2 26 16 37 8 35-18 13-3 29-17v58H0z"/>
    <path fill="#ffc571" d="M64 85h18v1H64zM81 86h6v1h-6zM91 91h4v1h-4zM45 83h5v2h-5z"/>
    <g transform="translate(67 61)">
      <path fill="#111a2f" d="M0 0h8v2h3v7H9v3h4v6h-2v7H8v-4H5v4H1v-6h-4v-7h3V7h-2V2h2z"/>
      <path fill="#efa24a" d="M1 0h7v1H1zM8 1h2v2H8zM9 4h2v3H9zM14 11h1v15h-1z"/>
      <path fill="#ffda89" d="M14 4h1v2h1v5h-3V6h1zM11 16h3v1h-3z"/>
      <path fill="#246283" d="M1 10h8v5H7v4H4v2H0v2h-10v-2h4v-3h3v-5h4z"/>
      <path fill="#60cebf" d="M0 10h9v2H1v2h-4v-2h3zM-3 16h1v2h-1zM-6 18h3v1h-3z"/>
    </g>
  </svg>
  <figcaption>${say('Explore on foot to discover new trails.','亲自探索世界，发现新的线索。')}</figcaption>
</figure>`

function targetSize(p: Vec) {
  if ('population' in p) return 54
  if ('r' in p && typeof p.r === 'number') return clamp(p.r+5,24,46)
  if ('done' in p || 'gift' in p || 'cargo' in p || 'load' in p) return 40
  return 25
}

// A second commander can change a mission while a finger is down. A
// launch, a redirect and a dismissal can all occupy the same button.
function orderContext(f:Frame){
  const r=f.basin!.journey!.conquest?.rival,o=r?.offensive,t=r?.tide,s=r?.siege
  return JSON.stringify([
    o?.main,o?.flank,o?.phase,o?.plan,o?.started,o?.reason,o?.lead,o?.support,
    o?.phase==='ready'||t&&t.ended===undefined?f.basin!.teams[0].squads.filter(q=>!q).length:undefined,
    t?.towns.map(id=>f.basin!.journey!.pledged.includes(id)),
    t?.since,t?.phase,t?.post,t?.regrouped,t?.supportColor,
    s?.active?.town,s?.active?.phase,s?.active?.name,s?.occupation?.at,s?.occupation?.outcome,
    r?.raid?.wagon,r?.raid?.name,r?.raider?.name,r?.raider?.reason,
    r?.convoys?.filter(c=>c.known&&onRoad(c)).map(c=>c.id)
  ])
}

export class Paths {
  onTrade?:(cmd:Decree,id:number)=>void
  onDiplomacy?:(order:CityOrder)=>void
  onExport?:()=>void
  private cityReview?:string
  private claim=false
  open=false
  private f?:Frame
  private book:HTMLElement
  private trigger:HTMLButtonElement
  private list:Tale[]=[]
  private clues:Tale[]=[]
  private past=false
  private cluesAt=0
  private clueState=''
  private rivals:Tale[]=[]
  private tracker=new TrailTracker()
  private escortAbove=false
  private get chosen(){return (this.record?this.list:this.clues).findIndex(t=>t.kind===this.tracked?.kind&&t.target===this.tracked.target)}
  private get pinned(){return this.tracker.pinned}
  private hover=-1
  private readRumor=-1
  private readAt=-1
  private cover?:number
  private seal=''
  private read=0
  private readShrines=0
  private readWorkshops=0
  private bannerAt=-1
  private record?:Exclude<Page,'trails'>
  private peerBook=false
  private attackReady=false
  private browsing?:Tale
  private ink=glyphs()
  private painted=false
  private ordersAt=0
  private context=''
  private lastOrders=''
  private messageTimer?:number
  bookmark(){
    const {tracker,read,readAt,readRumor,readShrines,readWorkshops,bannerAt}=this
    return {tracker,read,readAt,readRumor,readShrines,readWorkshops,bannerAt}
  }
  restore(bookmark:ReturnType<Paths['bookmark']>){
    const {tracker,...progress}=bookmark
    Object.assign(this.tracker,tracker)
    if(this.tracker.pinned?.startsWith('caravan/'))this.tracker.clear()
    Object.assign(this,progress)
  }
  constructor(private hud:HTMLElement,host:HTMLElement,private pause:(open:boolean)=>boolean,private untrack:()=>void,
    private mobilize:(order:BannerOrder)=>void,observe:(color:number,slot?:number)=>void) {
    host.insertAdjacentHTML('beforeend',`
      <button id="paths-key" hidden><i>${icon('book')}</i> <span>${say('Journal','日志')}<small></small></span><kbd>P</kbd></button>
      <div id="paths" role="dialog" aria-label="${say('Field journal','冒险日志')}" hidden>
        <article class="ui-sheet">
          <header>${icon('book')}<b>${say('Field journal','冒险日志')}</b><small></small>
            <button class="ui-button" id="paths-export" type="button" title="${say('Download a local JSON file for debugging','下载本地 JSON 文件，用于排查问题')}">${say('Export log','导出日志')}</button>
            <button class="ui-button" id="paths-close">${say('Resume','继续')} <kbd class="ui-key">P</kbd></button>
            <nav class="ui-group" aria-label="${say('Journal pages','日志页面')}">
              ${tabs().map(([page,id,key,name])=>`<button class="ui-button" id="${id}-key" data-page="${page}" aria-keyshortcuts="${key}" hidden>${name} <kbd class="ui-key">${key}</kbd></button>`).join('')}
            </nav>
            <output hidden role="status"></output>
          </header>
          <div class="paths-body">
            <div class="paths-map ui-card"><canvas width="620" height="548"></canvas><div></div></div>
            <section></section>
            <div class="legion-record" hidden></div>
          </div>
          <footer><div></div><aside></aside></footer>
        </article>
      </div>`)
    this.trigger=host.querySelector('#paths-key')!
    this.book=host.querySelector('#paths')!
    this.trigger.onclick=()=>{this.trigger.blur();this.show()}
    this.book.onclick=e=>{
      const btn=(e.target as Element).closest('button')
      if(btn?.disabled)return
      if(btn?.matches('[data-siege],[data-raid],[data-tide],[data-offensive]')&&this.f?.partner&&this.context!==orderContext(this.f)){
        const offer=btn.dataset.offensive&&this.f.basin!.journey!.conquest?.rival?.offensive
        this.refreshOrders(true)
        this.notify((offer&&offensiveBlock(this.f,offer))||say('Orders changed. Review the current mission and choose again.','军令已变，请核对最新战况后重新选择。'))
        return
      }
      if(btn?.id==='paths-export')this.onExport?.()
      else if(btn?.dataset.decree)this.onTrade?.(btn.dataset.decree as Decree,Number(btn.dataset.town))
      else if(btn?.dataset.cityChoice)this.cityDecision(btn.dataset.cityChoice)
      else if(btn?.dataset.cityConfirm)this.cityDecision(btn.dataset.cityConfirm,true)
      else if(btn?.hasAttribute('data-city-back'))this.cityDecision()
      else if(btn?.dataset.cityTrack){
        const i=this.pages.findIndex(route=>route.target===btn.dataset.cityTrack)
        if(i>=0)this.choose(i)
        else this.notify(say('This city is no longer independent.','该城已不再独立。'))
      }
      else if(btn?.dataset.trails)this.switchTrails(btn.dataset.trails==='past')
      else if(btn?.dataset.turn)this.turn(Number(btn.dataset.turn))
      else if(btn?.dataset.page)this.page(btn.dataset.page as Page)
      else if(btn?.dataset.legionOwner)this.switchLegion(btn.dataset.legionOwner==='partner')
      else if(btn?.dataset.support){
        const route=this.pages.findIndex(p=>p.target===btn.dataset.support)
        if(route>=0&&this.peerBook)this.choose(route)
        else this.notify(say('The company has left the field. Check the roster for news.','战团已离开战场，请查看名册。'))
      }
      else if(btn?.hasAttribute('data-company-ride'))this.close()
      else if(btn?.dataset.tide!==undefined){
        this.mobilize({action:'tide',town:Number(btn.dataset.tide),regroup:btn.hasAttribute('data-regroup')})
        this.close()
      }
      else if(btn?.dataset.offensive){
        const o=this.f?.basin?.journey?.conquest?.rival?.offensive,plan=btn.dataset.offensive
        if(o&&(plan==='screen'||plan==='reinforce'||plan==='cancel')){
          this.mobilize({action:'offensive',main:o.main,flank:o.flank,plan})
          this.close()
        }
      }
      else if(btn?.dataset.observe!==undefined){
        if(btn.dataset.siege)this.mobilize(siegeOrder(btn))
        this.close()
        observe(Number(btn.dataset.observe),btn.dataset.soldier===undefined?undefined:Number(btn.dataset.soldier))
      }
      else if(btn?.dataset.siegeTown){
        const town=Number(btn.dataset.siegeTown)
        btn.closest('.siege-orders')!.outerHTML=siegeOrders(this.f!,'journal',town)
        this.lastOrders=''
        this.preview(this.rivals.findIndex(r=>r.target==='rival/'+town))
      }
      else if(btn?.dataset.raid||btn?.dataset.siege){
        // Field orders must reach the worker before the journal unpauses.
        this.mobilize(btn.dataset.siege?siegeOrder(btn):raidOrder(btn))
        this.close()
      }
      else if(btn?.hasAttribute('data-rival-track'))this.choose(Number(btn.dataset.rivalTrack))
      else if(btn?.dataset.kin)this.showKin(btn.dataset.kin)
      else if(btn?.id==='army-track')this.choose(this.list.findIndex(t=>t.kind==='army'))
      else if(btn?.dataset.god)this.showGod(btn.dataset.god)
      else if(btn?.id==='gods-track')this.choose(this.list.findIndex(t=>t.kind==='gods'))
      else if(btn?.id==='harvest-track')this.choose(this.list.findIndex(t=>t.kind==='harvest'))
      else if(btn?.id==='walk-track')this.choose(this.list.findIndex(t=>t.kind==='walking'))
      else if(btn?.hasAttribute('data-route'))this.choose(Number(btn.dataset.route))
      else if(btn || e.target===this.book)this.close()
    }

    const map=this.book.querySelector('canvas')!
    const hit=(e:MouseEvent)=>{
      const box=map.getBoundingClientRect()
      // The canvas fits inside the space left by the tabs and caption.
      const scale=Math.min(box.width/map.width,box.height/map.height)
      const x=map.width/2+(e.clientX-box.x-box.width/2)/scale
      const y=map.height/2+(e.clientY-box.y-box.height/2)/scale
      let best=25, index=-1
      for (const [i,path] of this.pages.entries()) if (path.place) {
        const p=path.place, d=Math.hypot(clamp(p.x*map.width/FIELD.width,24,map.width-24)-x,
          clamp(p.y*map.height/FIELD.height,26,map.height-24)-y)
        if(d<best){best=d;index=i}
      }
      return index
    }
    map.onclick=e=>this.choose(hit(e))
    map.onpointermove=e=>{
      const i=hit(e)
      if(i!==this.hover)this.preview(i)
    }
    map.onpointerleave=()=>this.preview(-1)
    const section=this.book.querySelector('section')!
    section.onpointermove=e=>{
      const btn=(e.target as Element).closest('button')
      if(btn?.dataset.route!==undefined&&Number(btn.dataset.route)!==this.hover)this.preview(Number(btn.dataset.route))
    }
    section.onpointerleave=()=>this.preview(-1)
  }
  notify(message:string){
    if(!this.open)return false
    const note=this.book.querySelector('output')!
    window.clearTimeout(this.messageTimer)
    note.textContent=message
    note.hidden=!message
    this.messageTimer=window.setTimeout(()=>{note.hidden=true},4500)
    return true
  }
  update(f:Frame) {
    const changed=this.f!==f
    const before=this.f?.basin?.journey
    this.f=f
    this.trigger.hidden=false
    const j=f.basin!.journey!
    this.tracker.update(f)
    const claim=!!j.wealth&&cityClaim(f)
    if(this.claim!==claim){
      this.claim=claim
      const trade=this.book.querySelector('#wealth-key')!
      trade.classList.toggle('has-claim',claim)
      trade.firstChild!.textContent=(claim?say('Trade · Claim','商路 · 索赔'):say('Trade','商路'))+' '
    }
    if(this.open&&this.record==='wealth'&&(changed||f.partner)&&!this.book.matches(':active'))this.showTrade()
    if(this.open&&f.partner&&!this.book.matches(':active')){
      this.updateAttack(f)
      if(!this.record&&f.tick-this.cluesAt>=30)this.refreshClues(f)
      if((this.record==='rival'||this.record==='legion')&&
        (f.tick-this.ordersAt>=30||this.context!==orderContext(f)))this.refreshOrders(true)
    }
    // Co-op keeps running under the book. Refresh the first row without
    // reordering the other routes or stealing their number keys.
    if(this.open&&!this.record&&f.partner&&before?.opening&&(!before.founded||before.peaceAt!==j.peaceAt)&&this.list[0]?.kind==='kingdom'){
      const previous=this.list[0],tracked=this.tracker.tracked
      const next=tracked?.kind==='kingdom'?tracked:kingdom(f,previous.target)
      const changed=j.founded||j.seat!==before.seat||j.pledged.join()!==before.pledged.join()||
        j.opening?.result!==before.opening.result||j.envoy?.arrived!==before.envoy?.arrived||
        next.title!==previous.title||next.story!==previous.story||next.target!==previous.target
      this.list[0]={...next,kind:'kingdom'}
      const i=this.clues.indexOf(previous)
      if(i>=0)this.clues[i]=this.list[0]
      if(changed){
        const section=this.book.querySelector('section')!,top=section.scrollTop
        this.fill()
        section.scrollTop=top
      }else if(next.hint!==previous.hint&&j.envoy&&!j.envoy.arrived){
        const checks=this.book.querySelector('[data-story="kingdom"] small')
        if(checks)checks.innerHTML=next.story+coronationChecklist(j)
      }
      if(changed||next.hint!==previous.hint)this.preview(this.hover)
    }
    const banner=j.standard?.story.at(-1)?.at
    const newShrine=(j.forgotten?.shrines.filter(s=>s.seen).length??0)>this.readShrines
    const newWorkshop=(j.diaspora?.houses.filter(q=>q.known).length??0)>this.readWorkshops
    const testimony=(j.history?.heard[0]?.id??-1)!==this.readRumor
    const news=unreadStory(j.history,this.readAt)
    const report=(j.posting?.watch?.notes[0]?.at??-1)>this.readAt
    const seal=j.opening&&j.founded?royalSeal(f):news?storySeal(news):report?watchSeal:royalSeal(f)
    if(this.seal!==seal){
      this.seal=seal
      this.trigger.querySelector('i')!.innerHTML=seal||icon('book')
    }
    this.trigger.classList.toggle('story-ready',!j.opening&&(!!news||report))
    const unread=!!news || report || testimony || newShrine || newWorkshop || j.discoveries.length>this.read || (banner!==undefined && banner>this.bannerAt)
    this.trigger.classList.toggle('unread',unread)
    const title=this.tracked?.mark??(newShrine?say('New shrine','新神殿'):newWorkshop?say('New workshop','新工坊'):testimony?say('Word from the road','路上见闻'):unread?(j.discoveries.length>this.read?say('New trail','新线索'):say('Legion record','军团战史')):
      j.discoveries.length?say('Choose a trail','选择踪迹'):say('Road to the crown','加冕之路'))
    const node=this.trigger.querySelector('small')!
    const caption=claim?say('Claim · P → W','索赔 · P → W'):news?storyTitle(news):report?say('Mara’s report','玛拉的战报'):title
    if(node.textContent!==caption)node.textContent=caption
    if(this.trigger.title!==caption)this.trigger.title=caption
  }
  show() {
    if(!this.f || this.open || !this.pause(true))return
    this.open=true
    this.past=false
    this.book.hidden=false
    this.hud.classList.add('reading')
    this.list=this.tracker.pages(this.f)
    const history=this.f.basin!.journey!.history
    this.cover=(unreadStory(history,this.readAt)??history?.chapters?.[0])?.id
    this.updateAttack(this.f)
    this.fill()
    const rival=this.f.basin!.journey!.conquest?.rival
    const operation=rival?.offensive
    const orders=operation&&(operation.trial||operation.phase==='active'||this.f.tick-(operation.ended??-Infinity)<12*60)
    this.page(currentTide(this.f)||rival?.tide?.trial||orders||rival?.siege?.brothers?'legion':rival?.trial||rival?.initiative?.rematchTrial||rival?.siege?.trial||this.tracked?.kind==='rival'?'rival':'trails')
    this.readRumor=this.f.basin!.journey!.history?.heard[0]?.id??-1
    this.readAt=this.f.tick
    this.read=this.f.basin!.journey!.discoveries.length
    this.readShrines=this.f.basin!.journey!.forgotten?.shrines.filter(s=>s.seen).length??0
    this.readWorkshops=this.f.basin!.journey!.diaspora?.houses.filter(q=>q.known).length??0
    this.trigger.classList.remove('unread')
  }
  close() {
    if(!this.open)return
    this.open=false
    this.cityReview=undefined
    this.browsing=undefined
    this.record=undefined
    this.peerBook=false
    this.lastOrders=''
    window.clearTimeout(this.messageTimer)
    this.book.querySelector('output')!.hidden=true
    this.hud.classList.remove('reading')
    this.book.hidden=true
    this.pause(false)
  }
  // Browsing a shrine or workshop previews the route before it's pinned.
  private get pages(){
    if(this.record==='wealth'&&this.f)return cityRoutes(this.f)
    if(this.record==='rival')return this.rivals
    if(this.peerBook&&this.f)return supportRoutes(this.f)
    const j=this.f?.basin?.journey
    const tide=j?.conquest?.rival?.tide
    if(this.record==='legion'&&tide&&tide.ended===undefined)return tideRoutes(this.f!,tide)
    if(this.record==='legion'&&j?.standard?.companies?.length){
      const op=j.conquest?.rival?.offensive
      if(op&&op.phase!=='ended')return [op.main,op.flank].flatMap(id=>rivalTrail(this.f!,'rival/'+id)??[])
      // Keep map clicks and the route caption tied to the one visible mission.
      if(this.tracked?.target?.startsWith('memorial/'))return this.list.filter(t=>t.target===this.tracked?.target)
      const s=j.conquest?.rival?.siege
      const target=s?.active?.town??(s?.brothers&&!s.last?s.target:undefined)
      return target===undefined?[]:this.list.filter(t=>t.target==='rival/'+target)
    }
    const preview=this.browsing
    const list=this.record?this.list:this.clues
    if(!preview)return list
    return list.map(t=>t.kind===preview.kind?preview:t)
  }
  private turn(step:number){
    const f=this.f!,reports=f.basin!.journey!.history!.heard,i=this.clues.findIndex(t=>t.kind==='rumor')
    if(i<0||reports.length<2)return
    const at=reports.findIndex(r=>'rumor'+r.id===this.pages[i].target)
    const next=reports[(at+reports.length+step)%reports.length]
    this.browsing=account(f,'rumor'+next.id)
    this.fill()
    this.preview(i)
    const button=this.book.querySelector<HTMLElement>('[data-turn="'+step+'"]')
    button?.focus({preventScroll:true})
    button?.scrollIntoView({block:'nearest'})
  }
  private showGod(name?:string){
    const f=this.f!,i=this.list.findIndex(t=>t.kind==='gods')
    const site=f.basin!.journey!.forgotten!.shrines.find(s=>s.kind===name)
    this.browsing={kind:'gods',...godTrail(f,this.pinned,site?.kind)}
    const page=this.book.querySelector<HTMLElement>('.legion-record')!
    godRecord(page,f,this.browsing,i,this.chosen===i&&this.pinned===this.browsing.target)
    this.preview(-1)
  }
  diplomacy(town?:number){
    if(!this.f?.basin?.journey?.wealth)return
    if(!this.open)this.show()
    if(!this.open)return
    this.page('wealth')
    if(town===undefined)return
    const i=this.pages.findIndex(route=>route.target==='city/'+town)
    if(i<0)return this.notify(say('Only independent cities you have met can negotiate.',
      '只能与已接触的独立城邦交涉。'))
    this.preview(i)
    this.book.querySelector('[data-city="'+town+'"]')?.scrollIntoView({block:'nearest'})
  }
  private showTrade(){
    const page=this.book.querySelector<HTMLElement>('.legion-record')!
    const scroll=page.scrollTop
    if(this.cityReview){
      const current=cityQuote(this.f!,this.cityReview)
      if(!current||current.blocked){
        this.cityReview=undefined
        this.notify(current?.blocked??say('Terms changed. Review the current offer.','交涉条件已变，请重新核对。'))
      }
    }
    wealthBook(page,this.f!,this.pinned,this.cityReview)
    page.scrollTop=scroll
    this.painted=false
  }
  private cityDecision(id?:string,confirm=false){
    if(!this.open||this.record!=='wealth')return
    if(confirm&&id&&this.cityReview===id){
      const current=cityQuote(this.f!,id)
      if(current&&!current.blocked){
        if(!this.onDiplomacy)return this.notify(say('Reconnect to send a reply.','请重新连接后答复。'))
        this.close()
        this.onDiplomacy(current.order)
        return
      }
    }
    this.cityReview=id
    this.showTrade()
    if(this.cityReview)this.book.querySelector('.city-review')?.scrollIntoView({block:'nearest'})
  }
  private showKin(route?:string){
    const f=this.f!,i=this.list.findIndex(t=>t.kind==='army')
    this.browsing={kind:'army',...kinTrail(f,route??this.pinned)}
    const page=this.book.querySelector<HTMLElement>('.legion-record')!
    kinRecord(page,f,this.browsing,i,this.chosen===i&&this.pinned===this.browsing.target)
    this.preview(-1)
  }
  // The journal is live in co-op. Keep the selected town, route, expanded
  // histories and scroll position while the armies move underneath it.
  private switchLegion(peer:boolean){
    if(this.record!=='legion'||!this.f)return
    const j=this.f.basin!.journey!
    const own=j.standard||tideDebrief(this.f)||j.memory&&j.seat>=0
    if(peer?!sharedLegion(this.f):!own)return
    this.peerBook=peer
    this.refreshOrders()
    this.book.querySelector<HTMLElement>('.legion-record')!.scrollTop=0
    this.preview(-1)
  }
  private refreshOrders(live=false){
    const f=this.f!,j=f.basin!.journey!,l=j.standard,tide=tideDebrief(f)
    const partner=sharedLegion(f)
    const page=this.book.querySelector<HTMLElement>('.legion-record')!
    const own=l||tide||j.memory&&j.seat>=0
    if(this.record==='rival'&&!j.conquest?.rival||this.record==='legion'&&!own&&!partner){
      this.page()
      this.notify(say('This mission has ended. See History for the outcome.','任务已结束，可在「历程」中查看结果。'))
      return
    }
    this.ordersAt=f.tick
    this.context=f.partner?orderContext(f):''
    const target=live?this.pages[this.hover]?.target:undefined
    let html:string
    if(this.record==='rival'){
      const selected=live?page.querySelector<HTMLElement>('[data-siege-town][aria-pressed=true]')?.dataset.siegeTown:undefined
      const report=rivalBook(f,this.pinned,selected===undefined?undefined:Number(selected))
      this.rivals=report.routes
      html=report.html
    }else{
      this.peerBook=!!partner&&(this.peerBook||!own)
      const toggle=partner&&own?`<div class="legion-owner" role="group" aria-label="${say('Commander','指挥官')}">
        <button data-legion-owner="local" aria-pressed="${!this.peerBook}" style="--flag:${playerColor(localSeat(f)).ink}">${say('My legion','我的军团')}</button>
        <button data-legion-owner="partner" aria-pressed="${this.peerBook}" style="--flag:${playerColor(partnerSeat(f)).ink}">${say('Co-ruler’s legion','共治者军团')}</button>
      </div>`:''
      if(this.peerBook)html=toggle+chronicle(f,partner!,true,this.pinned)
      else{
        this.bannerAt=l?.story.at(-1)?.at??-1
        this.trigger.classList.remove('unread')
        html=toggle+(tide&&!l?.companies?.length?'<div class="company-book">'+tideBook(f,tide)+'</div>':'')+(l?chronicle(f,l):tide?'':firstStandard(f))
      }
    }
    if(live&&this.lastOrders===html)return
    this.lastOrders=html
    const scroll=page.scrollTop
    const expanded=new Set([...page.querySelectorAll<HTMLDetailsElement>('details[open]')].map(d=>d.dataset.entry))
    page.innerHTML=html
    for(const btn of page.querySelectorAll<HTMLButtonElement>('[data-rival-track]')){
      const row=btn.closest<HTMLElement>('.raid-load')??btn
      row.onpointerenter=()=>this.preview(Number(btn.dataset.rivalTrack))
      row.onpointerleave=()=>this.preview(-1)
    }
    for(const btn of page.querySelectorAll<HTMLButtonElement>('[data-support]')){
      btn.onpointerenter=()=>this.preview(this.pages.findIndex(p=>p.target===btn.dataset.support))
      btn.onpointerleave=()=>this.preview(-1)
    }
    if(live){
      for(const d of page.querySelectorAll<HTMLDetailsElement>('details[data-entry]'))d.open=expanded.has(d.dataset.entry)
      page.scrollTop=scroll
      this.preview(target?this.pages.findIndex(t=>t.target===target):-1)
    }
  }
  // Ordinary campaigns can unlock this while the players are reading.
  // Offer it on the existing tab without taking over another pinned task.
  private updateAttack(f:Frame){
    const j=f.basin!.journey!,o=j.conquest?.rival?.offensive
    const ready=!!(o?.phase==='ready'&&!o.trial&&j.standard?.companies?.length&&!tideDebrief(f)&&!offensiveBlock(f,o))
    if(ready===this.attackReady)return
    this.attackReady=ready
    const button=this.book.querySelector<HTMLButtonElement>('#roll-key')!
    if(ready)button.hidden=false
    button.firstChild!.textContent=(ready?say('Legion · Attack ready','军团战史 · 可两路进攻'):say('Legion','军团战史'))+' '
  }
  private page(to:Page='trails'){
    const f=this.f!,j=f.basin!.journey!,l=j.standard
    const returning=to==='trails'&&!!this.record
    if(returning&&f.partner)this.list=this.tracker.pages(f)
    const index=this.list.findIndex(t=>t.kind==='walking')
    const fleet=this.list.findIndex(t=>t.kind==='harvest')
    const temples=this.list.some(t=>t.kind==='gods')
    const crafts=this.list.some(t=>t.kind==='army')
    const available:Record<Page,boolean>={trails:true,history:!!j.opening,rival:!!j.conquest?.rival,wealth:!!j.wealth,
      legion:!!l||!!sharedLegion(f)||!!tideDebrief(f)||!!j.memory&&j.seat>=0,walking:index>=0,harvest:fleet>=0,gods:temples,army:crafts}
    if(!available[to])return
    this.cityReview=undefined
    if(to!=='legion'||this.record!==to||this.attackReady)this.peerBook=to==='legion'&&!this.attackReady&&!!this.pinned?.startsWith('partner-company/')
    this.browsing=undefined
    this.record=to==='trails'?undefined:to
    if(returning)this.fill()
    for(const button of this.book.querySelectorAll<HTMLButtonElement>('[data-page]')){
      const id=button.dataset.page as Page
      button.hidden=!available[id]
      button.setAttribute('aria-pressed',String(to===id))
    }
    this.book.querySelector('header nav')!.setAttribute('data-pages',String(Object.values(available).filter(Boolean).length))
    const page=this.book.querySelector<HTMLElement>('.legion-record')!
    page.hidden=!this.record
    this.book.classList.toggle('company-page',!!this.record)
    if(this.record==='history'){
      page.innerHTML=roadHistory(f)
    }else if(this.record==='rival'||this.record==='legion'){
      this.refreshOrders()
    }else if(this.record==='wealth'){
      this.showTrade()
    }else if(this.record==='army'){
      this.showKin()
    }else if(this.record==='gods'){
      this.showGod()
    }else if(this.record==='harvest'){
      harvestRecord(page,f,fleet,this.chosen===fleet)
    }else if(this.record==='walking'){
      walkingRecord(page,f,index,this.chosen===index)
    }
    page.scrollTop=0
    this.preview(-1)
  }
  key(key:string) {
    if(this.record==='wealth'){
      if(this.cityReview&&key==='Escape')return this.cityDecision()
      if(this.cityReview&&['KeyF','Enter','NumpadEnter'].includes(key))return this.cityDecision(this.cityReview,true)
      if(/^(Digit|Numpad)[1-9]$/.test(key)){
        if(!this.cityReview)this.book.querySelector<HTMLButtonElement>('[data-city-choice][aria-keyshortcuts="'+key.slice(-1)+'"]')?.click()
        return
      }
    }
    if(!this.record&&key==='KeyG'&&this.book.querySelector('[data-trails]'))return this.switchTrails(!this.past)
    if(!this.record&&(key==='KeyD'||key==='KeyS')||this.record==='rival'&&key==='KeyD'){
      if(!this.record&&this.past)this.switchTrails(false)
      const selector=this.record==='rival'?'.officer-log':key==='KeyD'?'.watch-book details':'.story-book details'
      const details=this.book.querySelector<HTMLDetailsElement>(selector)
      if(details){
        details.open=!details.open
        if(this.record==='rival')details.scrollIntoView({block:'nearest'})
        else if(details.open)details.scrollIntoView({block:'start'})
        else details.parentElement!.scrollIntoView({block:'start'})
      }
      return
    }
    const tab=tabs().find(([,,shortcut])=>key==='Key'+shortcut)
    if(tab)return this.page(tab[0])
    if(key==='Escape'&&this.record)return this.page()
    if(key==='Escape'||key==='KeyP')return this.close()
    if(this.record==='legion'&&(key==='ArrowLeft'||key==='ArrowRight')&&this.book.querySelector('[data-legion-owner]'))
      return this.switchLegion(key==='ArrowRight')
    if(this.peerBook&&/^(Digit|Numpad)[1-4]$/.test(key))return this.choose(Number(key.slice(-1))-1)
    if(this.record==='legion'&&/^(Digit|Numpad)[123]$/.test(key)){
      const choice=this.book.querySelector<HTMLButtonElement>('[data-company-choice="'+key.slice(-1)+'"]')
      if(choice)return choice.click()
    }
    if(this.record==='rival'){
      if(/^(Digit|Numpad)[1-6]$/.test(key)){
        const orders=this.book.querySelectorAll<HTMLButtonElement>(`:is([data-raid],[data-siege])[aria-keyshortcuts="${key.slice(-1)}"]`)
        if(orders.length===1)orders[0].click()
        return
      }
      if(key==='Enter'||key==='KeyF')return this.choose(this.active)
      if((key==='ArrowDown'||key==='ArrowUp'||key==='Tab')&&this.rivals.length){
        const n=this.rivals.length
        this.preview((this.active+(key==='ArrowUp'?-1:1)+n)%n)
        const target=this.book.querySelector(`[data-rival-track="${this.active}"]`)
        if(target)(target.closest('.raid-load')??target).scrollIntoView({block:'nearest'})
        return
      }
    }
    if(this.record==='gods'||this.record==='army'){
      if(key==='ArrowLeft'||key==='ArrowRight'){
        const tabs=[...this.book.querySelectorAll<HTMLButtonElement>('[data-god],[data-kin]')]
        const i=tabs.findIndex(t=>t.getAttribute('aria-pressed')==='true')
        if(tabs.length>1){
          const tab=tabs[(i+(key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length]
          if(this.record==='army')this.showKin(tab.dataset.kin)
          else this.showGod(tab.dataset.god)
        }
        return
      }
      if((key==='Enter'||key==='KeyF')&&this.hover<0)return this.choose(this.active)
    }
    if(key==='Enter'||key==='KeyF'){
      if(this.record==='wealth'||this.record==='history')return
      return this.hover>=0?this.choose(this.hover):this.close()
    }
    if(/^(Digit|Numpad)[1-9]$/.test(key)){
      const i=Number(key.slice(-1))-1
      if(!this.record)return this.choose(this.routeIndices()[i]??-1)
      if(this.record!=='rival'&&this.list[i]?.kind===this.record)return this.choose(i)
    }
    if(this.record){
      const page=this.book.querySelector<HTMLElement>('.legion-record')!
      if(key==='ArrowDown'||key==='ArrowUp'||key==='PageDown'||key==='PageUp')
        page.scrollTop+=(key.endsWith('Up')?-1:1)*(key.startsWith('Page')?page.clientHeight*.85:80)
      return
    }
    if(key==='PageDown'||key==='PageUp'){
      const list=this.book.querySelector('section')!
      list.scrollTop+=list.clientHeight*(key==='PageUp'?-.85:.85)
      return
    }
    if((key==='ArrowLeft'||key==='ArrowRight')&&this.f?.basin?.journey?.history?.heard.length)
      return this.turn(key==='ArrowLeft'?-1:1)
    if(key==='ArrowDown'||key==='ArrowUp'||key==='Tab'){
      const step=key==='ArrowUp'?-1:1
      const indices=this.routeIndices()
      if(!indices.length)return
      const current=indices.indexOf(this.hover>=0?this.hover:this.chosen)
      const i=indices[current<0 ? (step>0?0:indices.length-1) : (current+step+indices.length)%indices.length]
      this.preview(i)
      const route=this.book.querySelector<HTMLButtonElement>('[data-route="'+i+'"]')!
      route.focus({preventScroll:true})
      route.scrollIntoView({block:'nearest'})
    }
  }
  stop(){this.tracker.clear()}
  followTownLead(target:string){
    if(!this.f)return
    this.untrack()
    this.tracker.follow(this.f,target)
  }
  get hint() {
    const path=this.tracked
    return path?[path.mark,path.hint]:undefined
  }
  get drummer(){return this.tracked?.kind==='drum'}
  followDrum() {
    if(!this.f)return
    const path=this.tracker.pages(this.f).find(t=>t.kind==='drum')
    if(!path?.place)return
    this.untrack()
    this.tracker.select(path)
    this.close()
  }
  private choose(i:number) {
    let path=this.pages[i]
    if(!path?.place)return
    if(!this.record&&this.f?.partner&&path.kind!=='rumor'){
      const current=this.tracker.pages(this.f).find(p=>p.kind===path.kind&&p.target===path.target)
      if(!current?.place||current.action!==path.action){
        this.refreshClues(this.f)
        this.notify(say('This lead changed. Pick a current destination.','线索已经变化，请重新选择要追踪的地点。'))
        return
      }
      path=current
    }
    this.untrack()
    this.tracker.select(path)
    this.close()
  }
  private get active() {
    if(this.hover>=0)return this.hover
    if(this.record==='wealth')return this.pages.findIndex(t=>t.target===this.pinned)
    if(this.peerBook)return this.pages.length?Math.max(0,this.pages.findIndex(route=>route.target===this.pinned)):-1
    if(this.record==='legion'&&this.f&&(this.f.basin?.journey?.standard?.companies?.length||currentTide(this.f)))return this.pages.length?0:-1
    if(this.record==='rival'){
      const pinned=this.rivals.findIndex(p=>this.tracker.selected(p))
      if(pinned>=0)return pinned
      const diversion=this.f?.basin?.journey?.conquest?.rival?.siege?.diversion
      return diversion===undefined?0:Math.max(0,this.rivals.findIndex(p=>p.target==='rival/'+diversion))
    }
    if(this.record&&this.record!=='legion'&&this.record!=='history')return this.list.findIndex(t=>t.kind===this.record)
    if(this.chosen>=0)return this.chosen
    return this.pages.findIndex(p=>p.place)
  }
  private preview(i:number) {
    const pages=this.pages
    this.hover=pages[i]?.place?i:-1
    const path=pages[this.active]
    const el=this.book.querySelector<HTMLElement>('.paths-map div')!
    el.style.color=path?colors[path.kind]:''
    el.textContent=path?[path.mark,path.hint||path.status].filter(Boolean).join('   ·   '):say('Your travels','旅途足迹')
    if(!this.record&&this.past)el.textContent=say('Past leads · No new route selected','过往线索 · 不改变当前追踪')
    if(!path&&this.record==='legion'&&this.f?.basin?.journey?.standard?.companies?.length)
      el.textContent=say('Company standards   ·   White diamond marks your position','战团军旗   ·   白色菱形是你的位置')
    if(!path&&this.peerBook)el.textContent=this.f?.basin?.journey?.carryingPartnerStandard?
      say('Keep the banner until a co-ruler soldier arrives','守住军旗，等待队友的士兵到来'):
      say('No co-ruler company in the field','王国地图上暂无共治者的战团')
    if(this.record==='wealth'&&!path)el.textContent=say('Trade routes   ·   Merchants   ·   Discoveries','商路 · 商人 · 探索发现')
    if(this.record==='rival'){
      const rival=this.f!.basin!.journey!.conquest?.rival
      const raid=rival?.raid
      if(!path)el.textContent=say('No known enemy suppliers','暂无已知敌军补给地')
      if(path?.target?.startsWith('rival/convoy/'))el.textContent=raid?say(
        `Gold · ${raid.name}   /   Red · Convoy   /   Blue · You`,`金色 · ${raid.name}   /   红色 · 车队   /   蓝色 · 你`):say(
        'Gold · Your route to the wagon     /     Red · Convoy route','金色 · 你的拦截路线     /     红色 · 车队路线')
      const convoy=rival?.convoys?.find(c=>c.known&&onRoad(c)&&convoyId(c)===path?.target)
      const plan=!raid&&rival&&!rival.siege?.active&&convoy?raidSites(rival,convoy):undefined
      if(plan?.crossing||plan?.downstream)el.textContent=[
        plan.crossing&&say('Gold × Old bend','金色 × 旧弯道'),
        plan.downstream&&say('Cyan » Downstream','青色 » 下游'),say('Red · Convoy','红色 · 车队')
      ].filter(Boolean).join('   /   ')
      for(const btn of this.book.querySelectorAll<HTMLElement>('[data-rival-track]'))
        btn.classList.toggle('preview',Number(btn.dataset.rivalTrack)===this.active)
      const loads=this.book.querySelectorAll<HTMLElement>('.raid-load')
      for(const load of loads){
        const active=loads.length===1||!!load.querySelector('.preview')
        for(const order of load.querySelectorAll<HTMLButtonElement>('[data-raid]')){
          if(active&&!order.disabled&&order.dataset.raidKey)order.setAttribute('aria-keyshortcuts',order.dataset.raidKey)
          else order.removeAttribute('aria-keyshortcuts')
        }
      }
    }
    for (const btn of this.book.querySelectorAll<HTMLElement>('[data-route]'))
      btn.classList.toggle('preview',Number(btn.dataset.route)===this.active)
    this.painted=false
  }
  private routeIndices(){
    return this.pages.flatMap((path,i)=>path.place?[i]:[])
  }
  private switchTrails(past:boolean){
    if(this.record||this.past===past)return
    this.past=past
    this.browsing=undefined
    this.fill()
    this.preview(-1)
  }
  private trailState(f:Frame,list:Tale[]){
    return JSON.stringify(list.map(p=>{
      const past=pastTrail(f,p)
      return [p.kind,p.target,p.action,!!p.place,past,p.mark,p.kind!=='rumor'&&p.title,
        !p.place&&!past&&p.status,!p.place&&p.story]
    }))
  }
  private refreshClues(f:Frame){
    this.cluesAt=f.tick
    const next=this.tracker.pages(f)
    if(this.trailState(f,next)===this.clueState){
      // Follow moving wagons and people on the map without disturbing
      // the row under the cursor or resetting the reader's scroll.
      this.list=next
      this.clues=next.filter(path=>pastTrail(f,path)===this.past)
      return
    }
    const old=this.pages[this.hover]
    const section=this.book.querySelector('section')!,scroll=section.scrollTop
    const open=[...section.querySelectorAll('details')].map(d=>d.open)
    this.list=next
    this.fill()
    section.querySelectorAll('details').forEach((d,i)=>d.open=!!open[i])
    section.scrollTop=scroll
    this.preview(old?this.pages.findIndex(p=>p.kind===old.kind&&p.target===old.target):-1)
  }
  private fill() {
    const f=this.f!,v=f.basin!,j=v.journey!
    const companions=v.frontier!.fellowship?.filter(c=>!j.company || j.company.includes(c.index))??[]
    const role=j.founded?realmName(j):j.seat>=0?say('Lord of ','领主 · ')+townName(v.frontier!.towns[j.seat]):
      j.followers || (j.opening && companions.length)?say('Party leader','队长'):say('Wanderer','旅人')
    this.book.querySelector('header small')!.textContent=role+'   ·   '+(f.partner ? say('Live','实时') : say('Paused','已暂停'))
    const section=this.book.querySelector('section')!
    const active:Tale[]=[],past:Tale[]=[]
    for(const path of this.list)(pastTrail(f,path)?past:active).push(path)
    if(!past.length)this.past=false
    this.clues=this.past?past:active
    this.cluesAt=f.tick
    this.clueState=this.trailState(f,this.list)
    section.dataset.count=String(Math.min(9,this.clues.length+(!this.past&&j.history&&j.history.heard.length>1?1:0)))
    section.scrollTop=0
    const dispatches=this.past?'':watchBook(f),stories=this.past?'':storyBook(f,this.cover)
    const news=j.posting?.watch?dispatches+stories:stories+dispatches
    const group=(past:boolean,label:string,count:number)=>`<button type="button" data-trails="${past?'past':'active'}"
      aria-pressed="${past===this.past}"${past===this.past?'':' aria-keyshortcuts="G"'}>${label} <b>${count}</b>${past===this.past?'':' <kbd>G</kbd>'}</button>`
    const switcher=!past.length?'':`<div class="trail-filter" role="group" aria-label="${say('Filter leads','筛选线索')}">
      ${group(false,say('In progress','进行中'),active.length)}${group(true,say('Past','过往'),past.length)}
    </div>`
    const indices=this.routeIndices()
    const routes=this.pages.map((path,i)=>{
      const reports=j.history?.heard??[]
      const pages=path.kind==='rumor'&&reports.length>1?
        '<div class="memory-turn"><button data-turn="-1">‹ '+say('Newer','较新')+'</button><span>'+
        (1+reports.findIndex(r=>'rumor'+r.id===path.target))+' / '+reports.length+
        '</span><button data-turn="1">'+say('Older','较早')+' ›</button></div>':''
      const d=path.place && distance(road(f.heroes[0],path.place,v.freeze,v.journey?.walking?.breaches))
      const selected=i===this.chosen&&path.target===this.tracked?.target
      const description=this.cover!==undefined&&path.target==='rumor'+this.cover?say('Follow the trail back to the scene.','追踪线索，重返故事发生的地方。'):path.story
      const progress=path.kind==='kingdom'&&j.opening&&!j.founded?coronationChecklist(j):''
      const status=selected&&path.place?
        (j.opening&&(path.kind==='kingdom'||(path.kind==='escort'&&!path.action))?say('Active','当前'):say('Untrack','取消')):
        this.tracker.selected(path)?say('Paused','暂停中'):d!==undefined?say('Track','追踪')+' · '+d:path.status??''
      const key=indices.indexOf(i)+1,shortcut=key>0&&key<10
      return `<button style="--ink:${colors[path.kind]}" data-route="${i}" data-story="${path.kind}" ${path.place?'':'disabled'} aria-pressed="${selected}"${shortcut?' aria-keyshortcuts="'+key+'"':''}>
        ${badge(symbols[path.kind])}<span><strong>${path.title}</strong><small>${description}${progress}</small></span><b>${shortcut?'<kbd>'+key+'</kbd> ':''}${status}</b></button>${pages}`
    }).join('')
    const empty=routes?'':'<p class="trails-clear">'+say('No open leads. Explore the roads or speak to the townsfolk.','暂无进行中的线索。去路上探索，或找城镇居民聊聊。')+'</p>'
    section.innerHTML=switcher+empty+routes+news+(!this.past&&this.clues.length<=2&&!news?frontispiece():'')
    this.book.querySelector('footer div')!.innerHTML=companions.length?companions.map(c=>{
      const gift=c.gift==='oath'?say('Healing ward','治疗结界'):c.gift==='volley'?say('Arrow rain','箭雨'):say('Chain lightning','连锁闪电')
      const u=f.armies[0][c.index], controlled=f.heroes[0].slot===c.index
      const hp=controlled?f.heroes[0].hp:u?.hp??0
      const left=Math.max(0,Math.ceil((c.down-f.tick)/60))
      const rank=c.rank===2?say('Captain','队长'):c.rank?say('Veteran','老兵'):say('Ally','同伴')
      const title=left?say('Wounded · ','受伤 · ')+left+'s':rank
      const saved=v.frontier!.rescue?.names.includes(c.name) && v.frontier!.rescue?.phase==='company'
      const detail=c.trained?gift+' · '+c.trained+say(' trained',' 名学徒'):gift+(saved?say(' · Wagon guard',' · 马车护卫'):'')
      const pct=u?.kind?clamp(hp/TYPES[u.kind].hp*100,0,100):0
      return `<span class="companion${left?' wounded':''}"><b>${c.name}</b> ${title}<small>${detail}</small><i style="--hp:${pct}%"></i></span>`
    }).join(''):j.opening&&!j.founded&&j.seat<0?say('No companions yet','暂无同伴'):say('Fight alongside travelers to win companions.','与旅人并肩作战，赢得他们的追随。')
    const towns=j.pledged.map(id=>townName(v.frontier!.towns[id]))
    const rule=j.founded?towns.length+say(towns.length===1?' town':' towns',' 座城镇'):towns.length?towns.join(' · '):say('No towns yet','尚无领地')
    const legacy=j.schools.length?j.schools.map(k=>t(k)).join(' · '):j.opening?
      (j.founded?say('Local recruits','当地新兵'):''):
      say('Unite two towns and teach them a new way to fight.','联合两座城镇，并传授新的战斗方式。')
    this.book.querySelector('aside')!.innerHTML='<b>'+(towns.length&&!j.founded?say('Towns · ','领地 · '):'')+rule+'</b><small>'+
      (j.schools.length?say('Training · ','军学 · '):'')+(j.opening&&!j.schools.length&&!towns.length&&!j.founded?'':legacy)+'</small>'
  }
  private mapTick=-1
  map(f:Frame,land:HTMLCanvasElement) {
    if(!this.open||this.painted&&(!f.partner||f.tick-this.mapTick<6))return
    this.mapTick=f.tick
    const g=this.book.querySelector('canvas')!.getContext('2d')!
    const a=apron(false),w=g.canvas.width,h=g.canvas.height,hero=f.heroes[0],v=f.basin!,j=v.journey!
    const x=(p:Vec)=>Math.round(p.x*w/FIELD.width),y=(p:Vec)=>Math.round(p.y*h/FIELD.height)
    g.save()
    g.drawImage(land,a.x/LAND_SCALE,a.y/LAND_SCALE,FIELD.width/LAND_SCALE,FIELD.height*TILT/LAND_SCALE,0,0,w,h)
    g.globalAlpha=.79
    mapFog(g,f,0,w,h)
    g.globalAlpha=1
    if(this.record==='wealth'){
      wealthMap(g,f,x,y)
      const city=this.pages[this.active]?.place
      if(city){
        g.strokeStyle='#fff2af'
        g.lineWidth=3
        g.beginPath();g.arc(x(city),y(city),18,0,Math.PI*2);g.stroke()
      }
      g.restore()
      this.painted=true
      return
    }
    const pages=this.pages
    const companyMap=this.record==='legion'&&!this.peerBook&&j.standard?.companies?.length
    const tide=this.record==='legion'&&!this.peerBook?currentTide(f):undefined
    const operation=!tide&&companyMap&&j.conquest?.rival?.offensive?.phase!=='ended'?j.conquest?.rival?.offensive:undefined
    const carts=j.conquest?.rival?.convoys?.filter(c=>c.known&&onRoad(c)&&pages.some(p=>p.target===convoyId(c)))??[]
    // The intercepted manifest identifies the wagon and its route. Keep
    // the ordinary fog on the road, the towns and their defenders.
    const project=(p:Vec)=>({x:x(p),y:y(p)})
    for(const c of carts)convoyRoute(g,c,project,v.teams[0].sightedAt!==undefined)
    const own=playerColor(localSeat(f)).base
    const partner=chartPartner(f)
    cartPins(g,f,w,h,'chart')
    for(const p of v.frontier!.towns)if(visibility(f,0,p))townPin(g,f,p,x(p),y(p),5)
    for(const t of j.afterlife?.bells??[])if(t.known){
      const px=x(t),py=y(t)
      g.fillStyle='#1a112f'
      g.fillRect(px-9,py-10,18,20)
      g.fillStyle=f.partner&&t.captain!==undefined&&visibility(f,0,t)===2 ? playerColor(t.captain).base :
        t.state==='free'?'#ffda78':t.state==='bound'?'#73f5f2':'#c696ff'
      g.fillRect(px-4,py-5,8,9)
      g.fillRect(px-6,py+2,12,3)
      g.fillRect(px-1,py-7,2,14)
    }
    // Reserve room for the other markers before labeling a close chase.
    const pins=pages.flatMap(path=>path.place?[{x:x(path.place),y:y(path.place)}]:[])
    pins.push({x:x(hero),y:y(hero)})
    if (partner) pins.push({ x: x(partner), y: y(partner) })
    const raid=this.record==='rival'?j.conquest?.rival?.raid:undefined
    if(raid)pins.push(project(raid.point),project(raid.target))
    const active=this.active
    const dest=pages[active]?.place
    const chase=carts.find(c=>convoyId(c)===pages[active]?.target)
    const route=(from:Vec,to:Vec,ink:string)=>{
      const via=road(from,to,v.freeze,v.journey?.walking?.breaches)
      g.beginPath()
      g.moveTo(x(from),y(from))
      for(const p of via.slice(1))g.lineTo(x(p),y(p))
      g.lineJoin='round';g.lineWidth=6;g.strokeStyle='#081225cc';g.stroke()
      g.setLineDash([7,5]);g.lineWidth=3;g.strokeStyle=ink;g.stroke();g.setLineDash([])
      g.fillStyle=ink
      for(const p of via.slice(1,-1))g.fillRect(x(p)-3,y(p)-3,6,6)
    }
    if(tide&&tide.ended===undefined){
      const base=v.frontier!.towns[tide.base]
      for(const id of tide.towns){
        if(tide.target===undefined||tide.target===id)route(base,v.frontier!.towns[id],tide.target===id?'#ff805a':'#c47864')
      }
      const captain=j.standard?.companies?.find(c=>c.color===tide.supportColor)?.captain
      if(captain&&tide.post!==undefined&&tide.post>=0)route(f.armies[0][captain.slot],v.frontier!.towns[tide.post],companyHue(tide.supportColor!))
      if(dest&&this.hover>=0)route(hero,dest,'#ffdb78')
    }else if(operation){
      const main=v.frontier!.towns[operation.main],flank=v.frontier!.towns[operation.flank]
      if(!operation.mainTaken)route(hero,main,'#ffdb78')
      for(const c of j.standard!.companies!){
        if(!c.captain)continue
        const unit=f.armies[0][c.captain.slot]
        if(!unit?.hp)continue
        pins.push(project(unit))
        if(c.color===operation.leadColor&&!operation.flankEnded)route(unit,flank,companyHue(c.color))
        if(c.color===operation.supportColor&&operation.phase==='active'){
          const formation=v.teams[0].squads.find(q=>q?.captain===c.captain!.slot)
          if(formation)route(unit,formation,companyHue(c.color))
        }
      }
    }else if(dest)route(hero,dest,chase?(raid?'#87e4ff':'#fff6be'):f.partner?own:colors[pages[active].kind])
    const used:Vec[]=[]
    const caption=(at:Vec,text:string,ink:string)=>{
      const px=clamp(x(at),60,w-60),py=y(at)
      const positions=[[0,-39],[0,39],[75,0],[-75,0],[0,70],[0,-70]]
      if(companyMap)positions.push([-75,43],[-75,-43],[75,43],[75,-43],[0,98],[0,-98])
      for(const [dx,dy] of positions){
        const xx=clamp(px+dx,60,w-60),yy=py+dy
        if(yy<15||yy>h-15 || pins.some(q=>Math.abs(q.x-xx)<68 && Math.abs(q.y-yy)<36) ||
          used.some(q=>Math.abs(q.x-xx)<104 && Math.abs(q.y-yy)<30)) continue
        const p={x:xx,y:yy}
        label(g,p,text,mapText(ink))
        used.push(p)
        break
      }
    }
    const r=j.regalia
    if(this.record==='rival'&&!j.conquest?.rival?.siege?.active){
      const marks=rematchMarks(g,f,project)
      for(const mark of marks)pins.push(project(mark.point))
      for(const mark of marks)caption(mark.point,mark.label,mark.color)
    }
    const fronts=this.record==='rival'?diversionMarks(g,f,project):[]
    for(const mark of fronts)pins.push(project(mark.point))
    for(const mark of fronts)caption(mark.point,mark.label,mark.color)
    const pageInk=(i:number)=>pages[i].target?.startsWith('tide/')&&pages[i].kind==='front'?'#88e7d3':colors[pages[i].kind]
    if(dest&&!fronts.some(m=>dist2(m.point,dest)<1))caption(dest,pages[active].mark,pageInk(active))
    if(raid)caption(raid.point,raid.name,'#ffe08a')
    if(chase&&chase.to<0&&v.teams[0].sightedAt!==undefined)caption(chase.path.at(-1)!,say('Rival camp','敌方主营'),colors.rival)
    const watch=j.posting?.watch
    if(watch&&visibility(f,0,watch)){
      const px=x(watch),py=y(watch),color=watch.ended===undefined?'#8cffe0':'#e7bc95'
      pins.push({x:px,y:py})
      g.fillStyle='#0e172e'
      g.fillRect(px-3,py-22,6,25)
      g.fillRect(px-3,py-22,20,14)
      g.fillStyle=color
      g.fillRect(px-1,py-20,2,22)
      g.fillRect(px+1,py-20,14,10)
      g.fillStyle='#1d5968'
      g.fillRect(px+6,py-17,4,4)
      caption(watch,watch.ended===undefined?say('Mara’s watch','玛拉守桥'):say('Old watch','旧哨所'),color)
    }
    if(j.discoveries.includes('blades') && r.rivalPosition && r.holder==='king'){
      const p=r.rivalPosition
      g.setLineDash([4,5]);g.lineWidth=2;g.strokeStyle='#e9c7ffb0'
      g.beginPath();g.moveTo(x(p),y(p));g.lineTo(x(r),y(r));g.stroke();g.setLineDash([])
      g.fillStyle='#ffffff';g.fillRect(x(p)-4,y(p)-4,8,8)
      if(dist2(p,r)>510**2)caption(p,r.rival,'#ecd6ff')
    }
    const e=j.envoy
    if(e && !e.arrived)caption(e,say('Envoy','信使'),'#fff4ac')
    const entries=[...pages.entries()].sort(([a],[b])=>Number(a===active)-Number(b===active))
    for(const [i,{place:p,mark,kind}] of entries)if(p) {
      if(fronts.some(m=>dist2(m.point,p)<1))continue
      const ink=pageInk(i),px=clamp(x(p),24,w-24),py=clamp(y(p),26,h-24)
      const cart=carts.find(c=>convoyId(c)===pages[i].target)
      g.save()
      g.translate(px,py)
      if(i===active)targetCorners(g,0,0,24,24,f.partner?own:undefined)
      else if(dest)g.globalAlpha=.78
      g.fillStyle='#0a1428';g.strokeStyle=ink;g.lineWidth=2
      g.beginPath();g.arc(0,0,cart?16:21,0,Math.PI*2);g.fill();g.stroke()
      g.scale(1.25,1.25)
      const source=kind==='rival'&&j.conquest?.rival?.sources.find(s=>s.known&&rivalId(s)===pages[i].target)
      if(cart)convoyPin(g,cart,()=>({x:0,y:0}))
      else if(source)rivalBadge(g,source)
      else{
        g.translate(-12,-12)
        for(const {path,c} of this.ink[symbols[kind]]){g.fillStyle=c;g.fill(path)}
      }
      g.restore()
      if(i!==active)caption(p,mark,ink)
    }
    // On the partner page the live support routes already mark each
    // company, which may be using the same colours as our own standards.
    const banner=this.peerBook?undefined:j.standard
    const site=banner && (banner.fallen??f.armies[0][banner.captain])
    const onTrail=banner&&site&&this.list.some(t=>t.kind==='harvest'&&t.place&&dist2(t.place,site)<30**2)
    if(raid)raidMarks(g,raid,w,h)
    else if(this.record==='legion'&&banner?.companies?.length){
      for(const roll of banner.companies){
        const p=roll.primary?site:roll.fallen??(roll.captain&&f.armies[0][roll.captain.slot])
        if(!p||!roll.members.length||j.realms&&visibility(f,0,p)!==2)continue
        const px=x(p),py=y(p),c=companyHue(roll.color)
        g.fillStyle='#14223c';g.fillRect(px-2,py-22,5,22);g.fillRect(px,py-22,17,13)
        g.fillStyle=c;g.fillRect(px,py-20,2,19);g.fillRect(px+2,py-20,13,9)
        caption(p,roll.primary&&j.partnerStandard?say('Carried by co-ruler','队友护旗中'):roll.captain?.name??say('Fallen banner','遗落军旗'),c)
      }
    }
    else if(banner && site && !onTrail&&(!j.realms||visibility(f,0,site)===2)&&!(this.record==='rival'&&j.conquest?.rival?.siege?.active)){
      const px=x(site),py=y(site)
      const other=j.partnerStandard||j.partnerCompany?.includes(banner.captain)
      const c=banner.fallen?'#ff9d7e':f.partner?playerColor(other?partnerSeat(f):localSeat(f)).base:'#ffdf75'
      g.fillStyle='#14223c';g.fillRect(px-2,py-27,5,26);g.fillRect(px,py-27,21,16)
      g.fillStyle=c;g.fillRect(px,py-25,2,23);g.fillRect(px+2,py-25,17,12)
      caption(site,j.partnerStandard?say('Carried by co-ruler','队友护旗中'):banner.fallen?say('Fallen banner','遗落军旗'):banner.name,c)
    }
    mapDeathPin(g,f,0)
    if (partner) otherPin(g,f,{x:x(partner),y:y(partner)},{x:x(hero),y:y(hero)})
    heroPin(g,x(hero),y(hero),own)
    g.restore()
    this.painted=true
  }
  // The journal's personal route is dotted. Troop orders keep their
  // dashed arrows. A town in the fog gets a label, never a clickable site.
  commandRoute(g:CanvasRenderingContext2D,f:Frame,screen:(p:Vec)=>Vec,z:number) {
    const entry=this.tracked, hero=f.heroes[0]
    if (!entry?.place || !hero.hp) return
    const target=entry.place, at=screen(target), ink=colors[entry.kind]
    const council=entry.kind==='kingdom' && f.basin!.journey?.envoy
    const via=road(hero,target,f.basin!.freeze,f.basin!.journey?.walking?.breaches).map(screen)
    g.save()
    g.lineCap='round'
    g.beginPath()
    for(const p of via)g.lineTo(p.x,p.y)
    g.setLineDash([.1,13])
    g.strokeStyle='#0d1b30';g.lineWidth=7;g.stroke()
    g.strokeStyle=ink;g.lineWidth=4;g.stroke()
    g.setLineDash([])
    // The invasion standard already marks this town and its square.
    const invasion=f.basin!.journey?.conquest?.invasion
    if(entry.kind==='escort'){
      // A moving cargo target has no capture perimeter.
      targetMark(g,at.x,at.y,32*z,f.tick,true,ink)
      if(at.x>=0&&at.x<=innerWidth)label(g,{x:at.x,y:at.y+36},entry.mark,ink)
    }else if(!council&&!(invasion&&entry.target==='defend/'+invasion.town+'/rival')) {
      const size=targetSize(target)*z
      targetMark(g,at.x,at.y,size,f.tick,true,ink)
      if(entry.radius)reachMarks(g,at,entry.radius*z,ink)
      if(at.x>=0 && at.x<=innerWidth && (!entry.target?.startsWith('town') || !visibility(f,0,target)))
        label(g,{x:at.x,y:at.y+clamp(size*.34+26,34,52)},entry.mark,ink)
    }
    g.restore()
  }
  guide(g:CanvasRenderingContext2D,f:Frame,screen:(p:Vec)=>Vec,z:number,reduced:boolean,alarm?:import('./fieldReports').FieldReport) {
    if(f.basin?.gauntlet||f.basin?.starAge&&!alarm&&!this.tracker.pinned)return
    const trail:Tale|undefined=alarm?{kind:'front',title:alarm.title,mark:alarm.title,hint:alarm.detail,story:'',place:alarm.destination}:this.tracked, h=f.heroes[0]
    if(!h.hp || this.open)return
    const basin=f.basin!, local=roadTarget(f), plot=basin.teams[0].focus
    if(local && (!plot || dist2(plot,local)>20**2)){
      const at=screen(local)
      if(at.x>=-80&&at.x<=innerWidth+80&&at.y>=-26&&at.y<=innerHeight+120)
        targetMark(g,at.x,at.y,targetSize(local)*z,f.tick,reduced)
    }
    if(!trail?.place)return
    // Keep a chosen detour. The automatic enemy-camp arrow would point
    // away from the very road the captain is asking us to defend.
    if(trail.target==='conquest'&&!this.tracker.pinned&&(vigilObjective(f)||f.basin?.journey?.conquest?.rival?.trial))return
    const ink=colors[trail.kind]
    const cart=trail.kind==='escort' ? basin.journey?.wealth?.princes.merchants.find(m=>trail.target==='merchant/'+m.id) : undefined
    const cue=cart?.contract===undefined?undefined:escortCue(cart,basin.creatures)
    // Use the same interpolated position as the badge at the edge of view.
    const p=cue?.target??cart??trail.place
    // The visible camp already has a shield readout and a health strip.
    // Keep the route arrow for fog and off-screen approaches only.
    if(trail.target==='conquest'&&dist2(p,CAMPS[1])<1&&visibility(f,0,p)===2){
      const at=screen(p)
      if(at.x>46&&at.x<innerWidth-46&&at.y>60&&at.y<innerHeight-68)return
    }
    const via=road(h,p,basin.freeze,basin.journey?.walking?.breaches), step=via[1]
    // Once the wagon is in view its own pennant, escort count and
    // capture ring take over from the off-screen arrow.
    if(trail.target?.startsWith('rival/convoy/')&&step===p&&z>=.46&&visibility(f,0,p)===2){
      const at=screen(p)
      if(at.x>50&&at.x<innerWidth-50&&at.y>80*z&&at.y<innerHeight-85)return
    }
    if(trail.kind==='escort'){
      if(!cart)return
      const q=screen(p),pt=screen(h)
      // Hand over to the compass as soon as the order leaves the play area.
      if(step===p&&visibility(f,0,p)===2&&(cue?cargoAnchor(cue,q,pt,z):
        q.x>45&&q.x<innerWidth-45&&q.y>85*z&&q.y<innerHeight-85))return
      const bearing=Math.atan2((step.y-h.y)*TILT,step.x-h.x)
      const x=pt.x+Math.cos(bearing)*150, y=pt.y+Math.sin(bearing)*Math.min(130,innerHeight*.18)
      const edge=cargoGuide(g,cue?.state??'offer',x,y,bearing)
      // Leave a margin before switching back below the arrow. Otherwise
      // hovering at the bottom HUD boundary can flip the label every frame.
      if(y>innerHeight-200)this.escortAbove=true
      else if(y<innerHeight-224)this.escortAbove=false
      label(g,{x,y:y+(this.escortAbove?-42:42)},cue?.action??trail.mark,edge,distance(via))
      return
    }
    if(step===p && dist2(p,h)<260**2){
      if(trail.target==='conquest'||visibility(this.f??f,0,p)!==2)return
      const q=screen(p)
      // Keep a single frame when the selected route becomes the F prompt.
      if((!local || dist2(local,p)>58**2) && (!plot || dist2(plot,p)>20**2))
        targetMark(g,q.x,q.y,targetSize(p)*z,f.tick,reduced,ink)
      if(trail.radius && !(trail.kind==='kingdom' && basin.journey!.ready))
        reachMarks(g,q,trail.radius*z,ink)
      return
    }
    const bearing=Math.atan2((step.y-h.y)*TILT,step.x-h.x),lift=reduced?0:Math.sin(f.tick/13)*4
    // Animate the arrow without bobbing the text beneath it.
    const pt=screen(h)
    let x=pt.x+Math.cos(bearing)*150,y=pt.y+Math.sin(bearing)*130
    if(alarm){
      const aim=screen(step),dx=aim.x-pt.x,dy=aim.y-pt.y
      const edge=Math.min(1,(dx>0?innerWidth-96-pt.x:pt.x-96)/Math.max(1,Math.abs(dx)),
        (dy>0?innerHeight-170-pt.y:pt.y-175)/Math.max(1,Math.abs(dy)))
      if(edge>0&&edge<1){x=pt.x+dx*edge;y=pt.y+dy*edge}
    }
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(bearing);g.translate(lift,0)
    g.fillStyle=ink;g.strokeStyle='#0e1629';g.lineWidth=4;g.lineJoin='round'
    g.beginPath();g.moveTo(15,0);g.lineTo(-9,-11);g.lineTo(-4,0);g.lineTo(-9,11);g.closePath();g.stroke();g.fill()
    g.restore()
    label(g,{x,y:y+28},trail.mark,ink,distance(via))
  }
  get tracked() {
    return this.tracker.tracked
  }
  get objective(){return this.tracker.objective}
}
