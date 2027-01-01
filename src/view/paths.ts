import { mapDeathPin } from './deathMark'
import type {Decree} from '../game/charters'
import {wealthBook,wealthMap} from './wealthBook'
import { FIELD, TILT, clamp, dist2, type Frame, type Vec } from '../game/model'
import { TYPES } from '../game/content'
import { visibility } from '../game/vision'
import { t } from '../i18n'
import { realmName, townName } from './frontierText'
import { account, kingdom, TrailTracker, road, distance, type Tale } from './trails'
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
import { chronicle } from './legionBook'
import { walkingRecord } from './walkingBook'
import { harvestRecord } from './harvestBook'
import { godRecord, godTrail } from './godBook'
import { kinRecord, kinTrail } from './kinBook'
import { royalSeal, storyBook, storySeal, storyTitle, unreadStory } from './kingdomStories'
import {watchBook,watchSeal} from './patrolBook'
import {roadHistory} from './roadReports'
import { coronationChecklist } from './coronation'
import './paths.css'

const colors={people:'#9be5bc',front:'#ff9977',deed:'#ffd58c',supply:'#ffe382',escort:'#76ebe4',rumor:'#ffdc8d',dragon:'#ffab67',blades:'#c9aeff',drum:'#fc8081',kingdom:'#8cebd4',unliving:'#bcabff',walking:'#d8f68a',harvest:'#8ceeff',gods:'#ffcc83',army:'#ffacc6'}
const symbols={people:9,front:2,deed:3,supply:9,escort:9,rumor:9,dragon:0,blades:1,drum:2,kingdom:3,unliving:4,walking:5,harvest:6,gods:7,army:8}
const tabs=()=>[
  ['trails','trails','T',say('Trails','线索')],
  ['history','history','Y',say('History','历程')],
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

export class Paths {
  onTrade?:(cmd:Decree,id:number)=>void
  onExport?:()=>void
  open=false
  private f?:Frame
  private book:HTMLElement
  private trigger:HTMLButtonElement
  private list:Tale[]=[]
  private tracker=new TrailTracker()
  private escortAbove=false
  private get chosen(){return this.list.findIndex(t=>t.kind===this.tracked?.kind&&(t.kind!=='front'&&t.kind!=='people'||t.target===this.tracked.target))}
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
  private browsing?:Tale
  private ink=glyphs()
  private painted=false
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
  constructor(private hud:HTMLElement,host:HTMLElement,private pause:(open:boolean)=>boolean,private untrack:()=>void) {
    host.insertAdjacentHTML('beforeend',`
      <button id="paths-key" hidden><i>${icon('book')}</i> <span>${say('Journal','日志')}<small></small></span><kbd>P</kbd></button>
      <div id="paths" role="dialog" aria-label="${say('Field journal','冒险日志')}" hidden>
        <article>
          <header>${icon('book')}<b>${say('Field journal','冒险日志')}</b><small></small>
            <button id="paths-export" type="button" title="${say('Download a local JSON file for debugging','下载本地 JSON 文件，用于排查问题')}">${say('Export log','导出日志')}</button>
            <button id="paths-close">${say('Resume','继续')} <kbd>P</kbd></button>
            <nav aria-label="${say('Journal pages','日志页面')}">
              ${tabs().map(([page,id,key,name])=>`<button id="${id}-key" data-page="${page}" aria-keyshortcuts="${key}" hidden>${name} <kbd>${key}</kbd></button>`).join('')}
            </nav>
          </header>
          <div class="paths-body">
            <div class="paths-map"><canvas width="620" height="548"></canvas><div></div></div>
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
      if(btn?.id==='paths-export')this.onExport?.()
      else if(btn?.dataset.decree)this.onTrade?.(btn.dataset.decree as Decree,Number(btn.dataset.town))
      else if(btn?.dataset.turn)this.turn(Number(btn.dataset.turn))
      else if(btn?.dataset.page)this.page(btn.dataset.page as Page)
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
      if(btn && Number(btn.dataset.route)!==this.hover)this.preview(Number(btn.dataset.route))
    }
    section.onpointerleave=()=>this.preview(-1)
  }
  update(f:Frame) {
    if(this.f!==f&&this.open&&this.record==='wealth'){
      const page=this.book.querySelector<HTMLElement>('.legion-record')!
      const scroll=page.scrollTop
      wealthBook(page,f)
      page.scrollTop=scroll
      this.painted=false
    }
    const before=this.f?.basin?.journey
    this.f=f
    this.trigger.hidden=false
    const j=f.basin!.journey!
    this.tracker.update(f)
    // Co-op keeps running under the book. Refresh the first row without
    // reordering the other routes or stealing their number keys.
    if(this.open&&f.partner&&before?.opening&&(!before.founded || before.peaceAt!==j.peaceAt)&&this.list[0]?.kind==='kingdom'){
      const previous=this.list[0],tracked=this.tracker.tracked
      const next=tracked?.kind==='kingdom'?tracked:kingdom(f,previous.target)
      const changed=j.founded||j.seat!==before.seat||j.pledged.join()!==before.pledged.join()||
        j.opening?.result!==before.opening.result||j.envoy?.arrived!==before.envoy?.arrived||
        next.title!==previous.title||next.story!==previous.story||next.target!==previous.target
      this.list[0]={...next,kind:'kingdom'}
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
    const caption=news?storyTitle(news):report?say('Mara’s report','玛拉的战报'):title
    if(node.textContent!==caption)node.textContent=caption
    if(this.trigger.title!==caption)this.trigger.title=caption
  }
  show() {
    if(!this.f || this.open || !this.pause(true))return
    this.open=true
    this.book.hidden=false
    this.hud.classList.add('reading')
    this.list=this.tracker.pages(this.f)
    const history=this.f.basin!.journey!.history
    this.cover=(unreadStory(history,this.readAt)??history?.chapters?.[0])?.id
    this.fill()
    this.page()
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
    this.browsing=undefined
    this.hud.classList.remove('reading')
    this.book.hidden=true
    this.pause(false)
  }
  // Browsing a shrine or workshop previews the route before it's pinned.
  private get pages(){
    const preview=this.browsing
    if(!preview)return this.list
    return this.list.map(t=>t.kind===preview.kind?preview:t)
  }
  private turn(step:number){
    const f=this.f!,reports=f.basin!.journey!.history!.heard,i=this.list.findIndex(t=>t.kind==='rumor')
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
  private showKin(route?:string){
    const f=this.f!,i=this.list.findIndex(t=>t.kind==='army')
    this.browsing={kind:'army',...kinTrail(f,route??this.pinned)}
    const page=this.book.querySelector<HTMLElement>('.legion-record')!
    kinRecord(page,f,this.browsing,i,this.chosen===i&&this.pinned===this.browsing.target)
    this.preview(-1)
  }
  private page(to:Page='trails'){
    const f=this.f!,j=f.basin!.journey!,l=j.standard
    const index=this.list.findIndex(t=>t.kind==='walking')
    const fleet=this.list.findIndex(t=>t.kind==='harvest')
    const temples=this.list.some(t=>t.kind==='gods')
    const crafts=this.list.some(t=>t.kind==='army')
    const available:Record<Page,boolean>={trails:true,history:!!j.opening,wealth:!!j.wealth,
      legion:!!l,walking:index>=0,harvest:fleet>=0,gods:temples,army:crafts}
    if(!available[to])return
    this.browsing=undefined
    this.record=to==='trails'?undefined:to
    for(const button of this.book.querySelectorAll<HTMLButtonElement>('[data-page]')){
      const id=button.dataset.page as Page
      button.hidden=!available[id]
      button.setAttribute('aria-pressed',String(to===id))
    }
    const page=this.book.querySelector<HTMLElement>('.legion-record')!
    page.hidden=!this.record
    this.book.classList.toggle('company-page',!!this.record)
    if(this.record==='history'){
      page.innerHTML=roadHistory(f)
    }else if(this.record==='wealth'){
      wealthBook(page,f)
    }else if(this.record==='army'){
      this.showKin()
    }else if(this.record==='gods'){
      this.showGod()
    }else if(this.record==='harvest'){
      harvestRecord(page,f,fleet,this.chosen===fleet)
    }else if(this.record==='walking'){
      walkingRecord(page,f,index,this.chosen===index)
    }else if(this.record==='legion'&&l){
      this.bannerAt=l.story.at(-1)?.at??-1
      this.trigger.classList.remove('unread')
      page.innerHTML=chronicle(f,l)
    }
    page.scrollTop=0
    this.preview(-1)
  }
  key(key:string) {
    if(!this.record&&(key==='KeyD'||key==='KeyS')){
      const details=this.book.querySelector<HTMLDetailsElement>(key==='KeyD'?'.watch-book details':'.story-book details')
      if(details){
        details.open=!details.open
        if(details.open)details.scrollIntoView({block:'start'})
        else details.parentElement!.scrollIntoView({block:'start'})
      }
      return
    }
    const tab=tabs().find(([,,shortcut])=>key==='Key'+shortcut)
    if(tab)return this.page(tab[0])
    if(key==='Escape'&&this.record)return this.page()
    if(key==='Escape'||key==='KeyP')return this.close()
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
      if(!this.record||this.list[i]?.kind===this.record)return this.choose(i)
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
      const indices=this.list.flatMap((t,i)=>t.place?[i]:[])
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
    this.list=this.tracker.pages(this.f)
    this.choose(this.list.findIndex(t=>t.kind==='drum'))
  }
  private choose(i:number) {
    const path=this.pages[i]
    if(!path?.place)return
    this.untrack()
    this.tracker.select(path)
    this.close()
  }
  private get active() {
    if(this.hover>=0)return this.hover
    if(this.record&&this.record!=='legion'&&this.record!=='history')return this.list.findIndex(t=>t.kind===this.record)
    if(this.chosen>=0)return this.chosen
    return this.list[0]?.place?0:-1
  }
  private preview(i:number) {
    const pages=this.pages
    this.hover=pages[i]?.place?i:-1
    const path=pages[this.active]
    const el=this.book.querySelector<HTMLElement>('.paths-map div')!
    el.style.color=path?colors[path.kind]:''
    el.textContent=path?[path.mark,path.hint||path.status].filter(Boolean).join('   ·   '):say('Your travels','旅途足迹')
    if(this.record==='wealth')el.textContent=say('Trade routes   ·   Merchants   ·   Discoveries','商路 · 商人 · 探索发现')
    for (const btn of this.book.querySelectorAll<HTMLElement>('[data-route]'))
      btn.classList.toggle('preview',Number(btn.dataset.route)===this.active)
    this.painted=false
  }
  private fill() {
    const f=this.f!,v=f.basin!,j=v.journey!
    const companions=v.frontier!.fellowship?.filter(c=>!j.company || j.company.includes(c.index))??[]
    const role=j.founded?realmName(j):j.seat>=0?say('Lord of ','领主 · ')+townName(v.frontier!.towns[j.seat]):
      j.followers || (j.opening && companions.length)?say('Party leader','队长'):say('Wanderer','旅人')
    this.book.querySelector('header small')!.textContent=role+'   ·   '+(f.partner ? say('Live','实时') : say('Paused','已暂停'))
    const section=this.book.querySelector('section')!
    section.dataset.count=String(Math.min(9,this.list.length+(j.history&&j.history.heard.length>1?1:0)))
    section.scrollTop=0
    const dispatches=watchBook(f),stories=storyBook(f,this.cover)
    const news=j.posting?.watch?dispatches+stories:stories+dispatches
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
      return `<button style="--ink:${colors[path.kind]}" data-route="${i}" data-story="${path.kind}" ${path.place?'':'disabled'} aria-pressed="${selected}">
        ${badge(symbols[path.kind])}<span><strong>${path.title}</strong><small>${description}${progress}</small></span><b>${path.place&&i<9?'<kbd>'+(i+1)+'</kbd> ':''}${status}</b></button>${pages}`
    }).join('')
    section.innerHTML=(j.opening?routes+news:news+routes)+(this.list.length<=2?frontispiece():'')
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
      g.restore()
      this.painted=true
      return
    }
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
    const pages=this.pages
    const pins=pages.flatMap(path=>path.place?[{x:x(path.place),y:y(path.place)}]:[])
    pins.push({x:x(hero),y:y(hero)})
    if (partner) pins.push({ x: x(partner), y: y(partner) })
    const active=this.active
    const dest=pages[active]?.place
    if(dest) {
      const via=road(hero,dest,v.freeze,v.journey?.walking?.breaches)
      g.beginPath()
      g.moveTo(x(hero),y(hero))
      for(const p of via.slice(1))g.lineTo(x(p),y(p))
      g.lineJoin='round';g.lineWidth=6;g.strokeStyle='#081225cc';g.stroke()
      const routeColor=f.partner?own:colors[pages[active].kind]
      g.setLineDash([7,5]);g.lineWidth=3;g.strokeStyle=routeColor;g.stroke();g.setLineDash([])
      g.fillStyle=routeColor
      for(const p of via.slice(1,-1))g.fillRect(x(p)-3,y(p)-3,6,6)
    }
    const used:Vec[]=[]
    const caption=(at:Vec,text:string,ink:string)=>{
      const px=clamp(x(at),60,w-60),py=y(at)
      const positions=[[0,-39],[0,39],[75,0],[-75,0],[0,70],[0,-70]]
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
    if(dest)caption(dest,pages[active].mark,colors[pages[active].kind])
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
      const ink=colors[kind],px=clamp(x(p),24,w-24),py=clamp(y(p),26,h-24)
      g.save()
      g.translate(px,py)
      if(i===active)targetCorners(g,0,0,24,24,f.partner?own:undefined)
      else if(dest)g.globalAlpha=.78
      g.fillStyle='#0a1428';g.strokeStyle=ink;g.lineWidth=2
      g.beginPath();g.arc(0,0,21,0,Math.PI*2);g.fill();g.stroke()
      g.scale(1.25,1.25);g.translate(-12,-12)
      for(const {path,c} of this.ink[symbols[kind]]){g.fillStyle=c;g.fill(path)}
      g.restore()
      if(i!==active)caption(p,mark,ink)
    }
    const banner=j.standard
    const site=banner && (banner.fallen??f.armies[0][banner.captain])
    const onTrail=banner&&site&&this.list.some(t=>t.kind==='harvest'&&t.place&&dist2(t.place,site)<30**2)
    if(banner && site && !onTrail && (!j.realms || visibility(f,0,site)===2)){
      const px=x(site),py=y(site)
      const other=j.partnerStandard||j.partnerCompany?.includes(banner.captain)
      const c=banner.fallen?'#ff9d7e':f.partner?playerColor(other?partnerSeat(f):localSeat(f)).base:'#ffdf75'
      g.fillStyle='#14223c';g.fillRect(px-2,py-27,5,26);g.fillRect(px,py-27,21,16)
      g.fillStyle=c;g.fillRect(px,py-25,2,23);g.fillRect(px+2,py-25,17,12)
      caption(site,banner.fallen?say('Fallen banner','遗落军旗'):banner.name,c)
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
  guide(g:CanvasRenderingContext2D,f:Frame,screen:(p:Vec)=>Vec,z:number,reduced:boolean) {
    if(f.basin?.gauntlet)return
    const trail=this.tracked, h=f.heroes[0]
    if(!h.hp || this.open)return
    const basin=f.basin!, local=roadTarget(f), plot=basin.teams[0].focus
    if(local && (!plot || dist2(plot,local)>20**2)){
      const at=screen(local)
      if(at.x>=-80&&at.x<=innerWidth+80&&at.y>=-26&&at.y<=innerHeight+120)
        targetMark(g,at.x,at.y,targetSize(local)*z,f.tick,reduced)
    }
    if(!trail?.place)return
    const ink=colors[trail.kind]
    const cart=trail.kind==='escort' ? basin.journey?.wealth?.princes.merchants.find(m=>trail.target==='merchant/'+m.id) : undefined
    const cue=cart?.contract===undefined?undefined:escortCue(cart,basin.creatures)
    // Use the same interpolated position as the badge at the edge of view.
    const p=cue?.target??cart??trail.place
    const via=road(h,p,basin.freeze,basin.journey?.walking?.breaches), step=via[1]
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
    const pt=screen(h),x=pt.x+Math.cos(bearing)*150,y=pt.y+Math.sin(bearing)*130
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(bearing);g.translate(lift,0)
    g.fillStyle=ink;g.strokeStyle='#0e1629';g.lineWidth=4;g.lineJoin='round'
    g.beginPath();g.moveTo(15,0);g.lineTo(-9,-11);g.lineTo(-4,0);g.lineTo(-9,11);g.closePath();g.stroke();g.fill()
    g.restore()
    label(g,{x,y:y+28},trail.mark,ink,distance(via))
  }
  get tracked() {
    return this.tracker.tracked
  }
}
