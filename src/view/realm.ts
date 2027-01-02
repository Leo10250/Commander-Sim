import { mapDeathPin } from './deathMark'
import { captureReadout } from './capture'
import { cityAlert, cityNews, knownTown } from './citySigns'
import { independentCity } from '../game/cityStates'
import { SETTLEMENTS } from '../game/kingdom'
import { settledProsperity } from '../game/campaignTime'
import { FIELD, TILT, dist2, clamp, type Frame, type Vec } from '../game/model'
import { wagonPosition, type FrontierTown, type FrontierWagon } from '../game/frontier'
import { linkRoad } from '../game/kingsRoad'
import { t as unitName } from '../i18n'
import { say, join } from './insight'
import { icon } from './icons'
import { company, crownPin, label } from './standards'
import { localSeat, playerColor, townSeat } from './playerColors'
import { cartPins, chartPartner, chartTownColor, enemyMapColor, heroPin, mapText, otherPin, strokeRoad, townPin } from './mapPlayers'
import { ceremonyTicks, councilTown, cultureName, otherTown, townColor, townName, townOwner, townRank, townRole, townTrait } from './frontierText'
import { apron, LAND_SCALE } from './terrain'
import type { Paths } from './paths'
import { distance, road } from './trails'
import './realm.css'
import { tuskerReport, visibility } from '../game/vision'
import { mapFog } from './mapFog'
import { vigilMarks } from './roadVigilArt'
import { rivalCaption } from './rivalArt'
import { sourceGoods } from './rivalIntel'
import { citadelLayout, townLabelX } from './citadelLayout'
import { CLAIM_RADIUS, wildPlaces } from '../game/wilderness'
import { SITE_RADIUS } from '../game/map'
import { fieldLabels, labelFits, originalMasks } from './fieldLabels'
import { availableRecruits, wildRewardText } from './wildGuide'
import { WatchTarget } from './watchTarget'
import { WatchView } from './watchView'

const markup=()=>`
<button id="realm-key" type="button" data-realm="watch">${icon('create')}<span>${say('Frontier','边境')}<small></small></span><kbd>N</kbd></button>
<div id="realm-view">
  <div class="realm-bar ui-card">
    <button class="ui-button" data-realm="prev" aria-label="${say('Previous town','上个城镇')}">${icon('arrow')}</button>
    <div class="town-title"><small></small><strong></strong></div>
    <button class="ui-button" data-realm="next" aria-label="${say('Next town','下个城镇')}">${icon('arrow')}</button>
    <button class="ui-button" data-realm="observe" hidden>${say('Watch army','观战')}</button>
  </div>
  <button class="ui-button" data-realm="back">${icon('solo')}${say('Back to battle','返回战场')} <kbd class="ui-key">N</kbd></button>
  <div class="realm-map ui-card">
    <span>${icon('create')}<b></b></span>
    <canvas width="424" height="370"></canvas>
    <button class="ui-button" data-realm="ride" hidden></button>
  </div>
  <section class="town-record">
    <div class="town-news" role="status"></div>
    <div class="town-data ui-card">
      <div>
        <div class="town-line"><b></b><span>${icon('people')}<i></i></span></div>
        <div class="town-meter"><div></div></div>
        <div class="town-gift"></div>
        <div class="town-masters"></div>
      </div>
      <button class="ui-button primary" data-realm="send">${icon('hold')}<span></span></button>
    </div>
    <div class="town-help">${say('← →  Visit towns      ·      Tab  Command      ·      Esc  Return','← →  巡视城镇　·　Tab 指挥　·　Esc 返回')}</div>
  </section>
</div>`

const supplier=(f:Frame,town:FrontierTown)=>
  f.basin?.journey?.conquest?.rival?.sources.find(s=>s.known&&s.town===town.id)

function headline(f:Frame,town:FrontierTown,ceremony=false) {
  const {tick}=f, v=f.basin!, {changed,built,enlisted,arrived}=town
  const other=otherTown(town,v.journey), home=town.owner===0&&!other
  const state=town.site>=0?v.sites[town.site]:v.wilderness![town.wild]
  const progress='raising' in state?state.progress:state.claim===-1?0:state.progress
  if(independentCity(town))return cityNews(f,town)??''
  if(v.journey && visibility(f,0,town)<2)return say('Last seen · Send scouts for news','上次探查 · 派斥候获取消息')
  const sighting=tuskerReport(v)
  if(sighting?.town.id===town.id && !sighting.pack.progress)
    return say('Old Mountain marches · Defeat the drummer to turn it back','古山巨象来袭 · 击败战鼓手令其撤退')
  const pack=v.frontier!.horde?.packs.find(p=>p.to===town.id&&dist2(p,town)<325**2)
  if(pack)return say('Orc siege','兽人围攻')+'  ·  '+pack.count+say(' raiders',' 名战士')+(pack.progress?'  ·  '+Math.round(pack.progress*100)+'%':'')
  if(town.orcs && progress<=0)return town.culture==='orc'?say('Orc stronghold · Trains warbands','兽人据点 · 招募战团'):say('Occupied by the orcs','被兽人占领')
  if(progress>0)return say('Taking the square','争夺广场')+'  '+Math.floor(100*progress)+'%'
  const source=supplier(f,town)
  if(source?.held&&source.sent&&source.at!==undefined&&tick-source.at<260){
    const armored=source.armored?say(` · ${source.armored} armored`,` · 重甲兵 ${source.armored} 人`):''
    return say(`${source.sent} marched out`,`${source.sent} 人出征`)+armored
  }
  if(town.danger && tick-changed>120){
    const fleeing=v.frontier!.wagons.find(w=>w.kind==='refugees' && w.from===town.id)
    return fleeing ? say('Families fleeing to ','居民逃往')+townName(v.frontier!.towns[fleeing.to]) :
      say('Under attack · Construction halted','交战中 · 暂停建设')
  }
  if(ceremony)return town.danger?say('Families taking shelter','居民避难中'):''
  if(other)return other==='war'?say('Clear the defenders · F at the flag','击退守军 · 到旗帜旁按 F'):say('At peace','和平共处')
  // The victory banner covers the new city. Released towns changed hands
  // on the same tick, but were not captured by the defeated army.
  if(changed && changed===v.journey?.peaceAt && tick-changed<170)
    return town.owner<0?say('Independent','独立'):''
  if(home && f.soloGrowth && town.wild>=0&&!town.city){
    const kind=wildPlaces(v)[town.wild].kind, trained=v.wilderness![town.wild].trained
    // Trained survives recapture. An old pledge must never promise a
    // second company or take credit for every recruit the town ever sent.
    if(trained<availableRecruits(f,kind) || (enlisted && tick-enlisted<135 && town.recruits===trained))
      return wildRewardText(f,0,kind,trained)
  }
  if(changed && tick-changed<170)return townName(town)+(home?say(' pledged to you','向你效忠'):say(' fell to the rival','被敌人占领'))
  if(town.founded && town.origin!==undefined && tick-town.founded<380)
    return townName(v.frontier!.towns[town.origin])+say(' families built a new quarter','的移民在此建起新街区')
  if(town.settling && town.settling.seconds<8)
    return townName(v.frontier!.towns[town.settling.from])+say(' families are settling here','的家庭正在此定居')
  if(enlisted && tick-enlisted<222)return join(townRole(town),say('Local recruits','本地征召')+' × '+town.recruits)
  if(built && tick-built<200)return join(townName(town),say('Grew into a ','发展为')+townRank(town))
  if(arrived && tick-arrived<242) {
    const what=town.received==='trade'?say('Trade wagon from ','商队来自'):town.received==='refugees'?say('Refugees from ','难民来自'):say('New families from ','移民来自')
    return what+townName(v.frontier!.towns[town.source])
  }
  const group=v.teams[0].squads.findIndex(q=>q && dist2(q,town)<118**2 && q.mission!=='return')
  if(group>=0){
    const q=v.teams[0].squads[group]!
    return join(company(group+1)+' × '+q.left,dist2(q.center,town)>180**2?say('On the way','行军中'):home?say('Holding the town','驻守中'):say('Fighting for the town','攻占中'))
  }
  if(town.danger)return say('Families taking shelter','居民避难中')
  const guards=v.wilderness?.[town.wild]?.guards
  if(guards)return say('Defenders','守卫')+' × '+guards
  return town.recruits ? say('Local recruits','本地征召')+' × '+town.recruits : ''
}

export class Realm {
  readonly watch:WatchView
  private g:CanvasRenderingContext2D
  private frame?:Frame
  private index=0
  private scale=1
  private lastMap=-1
  private ids:number[]=[]
  private ride?:FrontierWagon
  private wagon?:FrontierWagon
  private hint=''
  private until=0
  active=false
  constructor(private hud:HTMLElement,private host:HTMLElement,
    private enter:()=>boolean,private dispatch:(town:FrontierTown)=>void,private command:(town:FrontierTown)=>void,
    private paths:Paths,private focus:(p:Vec,group:number,support?:boolean)=>void) {
    host.insertAdjacentHTML('beforeend',markup())
    this.watch=new WatchView(this.node('#realm-view'),()=>this.close(),focus)
    this.g=host.querySelector<HTMLCanvasElement>('.realm-map canvas')!.getContext('2d')!
    for(const node of host.querySelectorAll<HTMLButtonElement>('[data-realm]')){
      node.onclick=()=>{node.blur();this.action(node.dataset.realm!)}
    }
    const map=this.g.canvas
    map.onclick=e=>{
      if(!this.frame||!this.ids.length)return
      const box=map.getBoundingClientRect(),towns=this.frame.basin!.frontier!.towns
      const p={x:(e.clientX-box.left)*FIELD.width/box.width,y:(e.clientY-box.top)*FIELD.height/box.height}
      this.pick(this.ids.map(id=>towns[id]).reduce((a,c)=>dist2(p,a)<dist2(p,c)?a:c).id)
    }
    this.node('#realm-view').onwheel=e=>{
      e.preventDefault()
      this.scale=clamp(this.scale*Math.exp(-e.deltaY*.001),.56,1.55)
    }
  }
  private node(selector:string){return this.host.querySelector<HTMLElement>(selector)!}
  private set(selector:string,text:string) {
    const n=this.node(selector)
    if(n.textContent!==text)n.textContent=text
  }
  private town(){return this.frame!.basin!.frontier!.towns[this.index]}
  private pick(i:number) {
    this.index=i
    this.ride=undefined
    this.hint=''
    this.lastMap=-1
    this.scale=1
    this.refresh()
  }
  close() {
    this.watch.close()
    this.active=false
    this.hud.classList.remove('watching')
  }
  observe(target?:WatchTarget){
    const f=this.frame
    if(!f||!target||target.round!==f.round||!f.heroes[0].hp||f.heroes[0].hurt||f.outcome!==null)return
    if(!this.active&&!this.enter())return
    this.active=true
    this.ride=undefined
    this.scale=1
    this.hud.classList.add('watching')
    this.watch.open(f,target)
  }
  commandWatch(w:WatchTarget){this.focus(w.point,w.partner?0:w.group,w.partner)}
  commandAt(p:Vec){this.focus(p,0)}
  note(value:string) {
    if(this.watch.subject)return this.watch.note(value)
    this.hint=value
    this.until=this.frame!.tick+139
  }
  action(key:string) {
    if(!this.frame)return
    if(!this.active) {
      if(key!=='watch'||!this.ids.length||!this.enter())return
      this.active=true
      this.hud.classList.add('watching')
      this.pick(this.alarm??(this.ids.includes(this.index)?this.index:this.ids[0]))
      return
    }
    switch(key){
      case 'observe':{
        const unit=this.watch.pinned??WatchTarget.options(this.frame)[0]
        if(unit)this.observe(unit)
        else this.note(say('No soldier to watch · Recruit a soldier or a companion first','暂无可观战士兵 · 先招募士兵或同伴'))
        break
      }
      case 'watch': case 'back': this.close(); break
      case 'tab': this.close(); this.command(this.town()); break
      case 'prev': case 'next': {
        const n=this.ids.length
        this.pick(this.ids[(this.ids.indexOf(this.index)+(key==='prev'?-1:1)+n)%n])
        break
      }
      case 'send': {
        if(this.tracking){
          if(this.track===this.index)this.untrack()
          else if(tuskerReport(this.frame.basin!)?.town.id===this.index)this.paths.followDrum()
          else {
            this.paths.stop()
            this.track=this.index
          }
          this.close()
        }else this.dispatch(this.town())
        break
      }
      case 'ride':
        if(this.ride)this.pick(this.ride.to)
        else if(this.wagon){
          this.index=this.wagon.to
          this.ride=this.wagon
          this.hint=''
          this.refresh()
        }
        break
    }
  }
  key(code:string) {
    if(this.watch.subject)return this.watch.key(code)
    if(code==='KeyN'||code==='Escape')this.close()
    if(code==='Tab')this.action('tab')
    if(code==='ArrowLeft'||code==='KeyA')this.action('prev')
    if(code==='ArrowRight'||code==='KeyD')this.action('next')
    if(code==='Enter')this.action('send')
    if(code==='Space')this.action('ride')
  }
  private ready=0
  private alarm?:number
  private track?:number
  untrack(){this.track=undefined}
  private tracking=false
  update(f:Frame,ready:number) {
    const v=f.basin!.frontier
    if(!v)return
    this.frame=f
    this.ready=ready
    this.watch.refresh(f)
    if(this.watch.subject){
      if(f.outcome!==null||!f.heroes[0].hp||f.heroes[0].hurt>0)this.close()
      return
    }
    if(f.basin?.journey){
      this.ids=v.towns.filter(t=>knownTown(f,t)).map(t=>t.id)
      this.alarm=v.horde?.packs.find(p=>this.ids.includes(p.to)&&dist2(p,v.towns[p.to])<325**2)?.to ??
        v.towns.find(t=>t.orcs && t.changed && f.tick-t.changed<480)?.id
      if(this.active && !this.ids.includes(this.index)) {
        if(!this.ids.length)this.close()
        else this.pick(this.ids[0])
      }
    }else if(!this.ids.length) {
      const types=new Set<string>()
      const rest:number[]=[]
      for(const q of v.towns){
        if(types.has(q.culture))rest.push(q.id)
        else this.ids.push(q.id)
        types.add(q.culture)
      }
      this.ids.push(...rest)
    }
    const count=f.basin?.journey?.pledged.length ?? v.towns.filter(t=>t.owner===0).length
    const march=tuskerReport(f.basin!)
    if(march)this.alarm=march.town.id
    this.node('#realm-key').classList.toggle('war-bell',this.alarm!==undefined)
    this.set('#realm-key small',march?say('Old Mountain','古山巨象'):this.alarm!==undefined?say('Orc raid!','兽人来袭！'):count?count+say(' held',' 座城镇'):
      f.basin?.journey?this.ids.length+say(' known',' 已知城镇'):say('Visit towns','巡访城镇'))
    if(!this.active)return
    if(f.outcome!==null || !f.heroes[0].hp || f.heroes[0].hurt>0)return this.close()
    this.set('.realm-map b',f.basin?.journey?.founded===false?say('Scouted','已知城镇')+'  '+this.ids.length:say('Your kingdom','你的王国')+'  '+count+' / '+v.towns.length)
    this.refresh()
  }
  private refresh() {
    const q=this.town(),f=this.frame!
    const free=independentCity(q)
    const unseen=!!q.city&&!visibility(f,0,q)
    this.node('[data-realm=observe]').hidden=!f.friendlyLives||!f.count[0]
    const {towns,wagons}=f.basin!.frontier!
    const trip=this.ride
    if(trip)this.ride=wagons.find(w=>w.from===trip.from && w.to===trip.to && w.kind===trip.kind)
    this.wagon=wagons.find(w=>w.from===q.id && w.kind==='refugees') ??
      wagons.find(w=>w.from===q.id) ?? wagons.find(w=>w.to===q.id)
    if(this.wagon && (unseen||!this.ids.includes(this.wagon.to)))this.wagon=undefined
    const w=this.ride??this.wagon
    const button=this.node('[data-realm=ride]')
    button.hidden=!w
    if(w){
      const who=w.kind==='refugees'?say('Follow refugees','跟随难民'):w.kind==='settlers'?say('Follow settlers','跟随移民'):say('Ride with traders','随商队同行')
      this.set('[data-realm=ride]',this.ride?say('Skip to town','跳至城镇'):who+' → '+townName(towns[w.to]))
      button.classList.toggle('fleeing',w.kind==='refugees')
    }
    const remembered=!free && f.basin?.journey?.realms && visibility(f,0,q)!==2
    const color=mapText(chartTownColor(f,q))
    this.host.style.setProperty('--realm',color)
    this.set('.town-title strong',this.ride?townName(towns[this.ride.from])+' → '+townName(q):townName(q))
    const council=councilTown(f.basin)===q
    this.set('.town-title small',this.ride?say('On the road','在路上'):join(remembered?say('Last seen','上次探查'):
      council?say('Coronation site','加冕地点'):townOwner(q,f.basin?.journey),cultureName(q)))
    this.set('.town-line i',unseen?'?':q.population+say(' residents',' 人'))
    const next=SETTLEMENTS[q.rank+1], start=SETTLEMENTS[q.rank]
    const wealth=f.basin?.journey?.memory?settledProsperity(q):q.prosperity
    const rate=next?clamp(Math.floor(100*(wealth-start)/(next-start)),0,100):100
    this.set('.town-line b',join(townRank(q),!!next&&!free&&rate+'% → '+townRank({...q,rank:q.rank+1})))
    this.node('.town-meter div').style.width=(unseen?0:rate)+'%'
    const extra=q.quarter?' + '+townRole({...q,culture:q.quarter}):''
    const awaiting=!q.city && q.wild>=0 && f.soloGrowth && q.owner!==0 ?
      availableRecruits(f,wildPlaces(f.basin)[q.wild].kind)-f.basin!.wilderness![q.wild].trained : 0
    const source=supplier(f,q)
    this.set('.town-gift',unseen?say('Uncharted · Send scouts','未知区域 · 派遣斥候'):
      source?.held?join(say('Rival draft','敌军征兵'),sourceGoods(source,!!f.basin?.journey?.conquest?.rival?.convoys)):
      join(townRole(q)+(awaiting>0?' × '+awaiting:'')+extra,townTrait(q)))
    const heart=f.basin!.journey?.heart
    const masters=heart&&visibility(f,0,q)===2?heart.homes.filter(a=>a.town===q.id).map(a=>{
      const craft=a.lantern?say('Lantern Wolves','提灯狼骑'):
        a.kind==='wolfRider'?say('Lodge','猎屋'):a.kind==='fireDrake'?say('Roost','龙巢'):
        a.kind==='healer'?say('Infirmary','医馆'):unitName(a.kind)
      const lineage=a.student?a.name+' → '+a.student:a.mentor?a.mentor+' → '+a.name:a.name
      const m=heart.mira
      const fieldMedic=a.kind==='healer'&&m.stage==='medic'&&m.town===q.id&&a.name!==m.name&&
        a.student!==m.name&&visibility(f,0,m)===2
      return craft+' · '+lineage+(fieldMedic?say(' + Mira',' + 米拉'):'')
    }):[]
    const fletcher=heart?.fletchers.find(a=>a.town===q.id)
    if(fletcher&&visibility(f,0,q)===2)masters.push(say('Winterglass','冰箭')+' · '+fletcher.name)
    this.set('.town-masters',masters.join('   /   '))
    const journey=this.ride?.kind==='refugees'?this.ride.load+say(' residents seeking shelter',' 位居民正在寻找避难所'):''
    const capture=captureReadout(f,q,true)
    this.set('.town-news',this.hint && f.tick<this.until?this.hint:journey||(capture?join(capture.title,capture.note):headline(f,q)))
    const action=this.node('[data-realm=send]') as HTMLButtonElement
    const dest=f.basin!.teams[0].squads.some(s=>s && s.mission!=='return' && dist2(s,q)<118**2)
    const drummer=tuskerReport(f.basin!)?.town.id===q.id
    const tracked=this.track===q.id || (drummer && this.paths.drummer)
    this.tracking=!!f.basin?.journey && (this.alarm===q.id || tracked || !this.ready)
    this.set('[data-realm=send] span',this.tracking?
      tracked?say('Stop tracking','取消追踪'):drummer?say('Track drummer','追踪鼓手'):say('Track town','追踪城镇'):
      !this.ready?say('No free troops','暂无空闲士兵'):
      (remembered||f.basin?.journey?.founded===false||free&&cityAlert(q,f.basin?.journey)!=='war'?say('Send party','派出队伍'):otherTown(q,f.basin?.journey)==='war'?
        say('Attack','进攻'):q.owner===0||dest?say('Reinforce','增援'):say('Conquer','征服'))+' · '+this.ready)
    action.disabled=!this.ready && !this.tracking
  }
  eye(f:Frame,dt:number){
    if(!this.active)return
    if(this.watch.subject)return this.watch.eye(f,dt,this.scale)
    const q=this.town(), z=clamp(Math.min(innerHeight/(q.rank>=2?558:482),innerWidth/684),.77,2.15)*this.scale
    const report=tuskerReport(this.frame!.basin!)
    if(!this.ride && report?.town.id===q.id){
      // Leave the lower third clear for the near flank and the war drum.
      const p=report.body,d=Math.sqrt(dist2(p,q)),k=Math.min(.48,80/Math.max(1,d))
      return {x:p.x+(q.x-p.x)*k,y:p.y+clamp((q.y-p.y)*k,-12,42)+19,z:z*.83}
    }
    const at=this.ride?wagonPosition(this.ride,q,this.frame!.tick):q
    return {x:at.x,y:at.y+23/TILT/z,z}
  }
  private map(f:Frame,land:HTMLCanvasElement) {
    if(this.lastMap>=0 && f.tick-this.lastMap<7)return
    this.lastMap=f.tick
    const g=this.g, a=apron(false), w=g.canvas.width,h=g.canvas.height
    const {towns,roads}=f.basin!.frontier!
    const x=(p:Vec)=>Math.round(p.x*w/FIELD.width)
    const y=(p:Vec)=>Math.round(p.y*h/FIELD.height)
    g.drawImage(land,a.x/LAND_SCALE,a.y/LAND_SCALE,FIELD.width/LAND_SCALE,FIELD.height*TILT/LAND_SCALE,0,0,w,h)
    g.fillStyle='#06182da1'
    g.fillRect(0,0,w,h)
    if(f.basin?.journey)mapFog(g,f,0,w,h,true)
    g.lineWidth=3
    for(const [i,j] of roads) {
      if(!this.ids.includes(i)||!this.ids.includes(j))continue
      if(!visibility(f,0,towns[i])||!visibility(f,0,towns[j]))continue
      const p=towns[i],q=towns[j]
      g.beginPath()
      const track=f.basin?.journey && linkRoad(i,j,f.basin.journey.walking?.breaches)
      g.moveTo(x(p),y(p))
      if(track?.length)for(const point of track)g.lineTo(x(point),y(point))
      else g.lineTo(x(q),y(q))
      strokeRoad(g,f,p,q,'#e8d8a386')
    }
    cartPins(g,f,w,h,'realm')
    for(const p of towns) {
      if(!this.ids.includes(p.id))continue
      const r=6+p.rank
      const c=chartTownColor(f,p)
      if(p.owner!==-1){
        g.fillStyle=c+'55'
        g.beginPath();g.arc(x(p),y(p),26+p.rank*3,0,Math.PI*2);g.fill()
      }
      if(p.id===this.index){
        g.strokeStyle='#ffffff'
        g.lineWidth=4
        g.strokeRect(x(p)-14,y(p)-14,28,28)
      }
      townPin(g,f,p,x(p),y(p),r)
    }
    vigilMarks(g,f,w,h)
    const h0=f.heroes[0]
    mapDeathPin(g,f,0)
    const partner=chartPartner(f)
    if (partner) otherPin(g,f,{x:x(partner),y:y(partner)},{x:x(h0),y:y(h0)})
    heroPin(g,x(h0),y(h0),playerColor(localSeat(f)).base)
    const seat=councilTown(f.basin)
    if(seat)crownPin(g,{x:x(seat),y:y(seat)},1.35)
  }

  draw(g:CanvasRenderingContext2D,f:Frame,ox:number,oy:number,z:number,land:HTMLCanvasElement,reduced:boolean) {
    if(!f.basin?.frontier)return
    if(this.active)this.watch.field(f,ox,oy,z)
    if(this.watch.subject)return this.watch.draw(g,f,ox,oy,z)
    if(this.active)this.map(f,land)
    const paused=this.hud.classList.contains('directing')
    if(!paused && !this.active && this.track!==undefined) {
      const town=f.basin.frontier.towns[this.track], hero=f.heroes[0]
      if(dist2(hero,town)<135**2)this.track=undefined
      else {
        const via=road(hero,town,f.basin.freeze,f.basin.journey?.walking?.breaches), p=via[1]
        const a=Math.atan2((p.y-hero.y)*TILT,p.x-hero.x)
        const x=ox+hero.x*z+Math.cos(a)*144,y=oy+hero.y*TILT*z+Math.sin(a)*125
        const color=chartTownColor(f,town)
        const seat=f.partner && visibility(f,0,town)===2 ? townSeat(town,f.basin.journey) : undefined
        g.save();g.translate(Math.round(x),Math.round(y));g.rotate(a)
        g.fillStyle=color;g.strokeStyle='#1b1628';g.lineWidth=3
        g.beginPath();g.moveTo(14,0);g.lineTo(-8,9);g.lineTo(-4,0);g.lineTo(-8,-9);g.closePath();g.stroke();g.fill();g.restore()
        label(g,{x,y:y+29},townName(town),mapText(color),distance(via),
          seat===undefined ? undefined : f.basin.journey?.realms ? seat : 'shared')
      }
    }
    const giant=f.basin.journey?.walking
    const city=giant?.hp&&visibility(f,0,giant)===2?
      citadelLayout(ox+giant.x*z,oy+giant.y*TILT*z,z,ox+f.heroes[0].x*z,innerWidth,innerHeight):undefined
    const used=fieldLabels(g)??[],original=originalMasks(g)
    if(city)used.push({left:city.cx-city.width/2,right:city.cx+city.width/2,
      top:city.cy-city.height/2,bottom:city.cy+city.height/2})
    for(const town of f.basin.frontier.towns) {
      if(!visibility(f,0,town))continue
      const x=ox+town.x*z,y=oy+town.y*TILT*z
      if(x < -60 || x>innerWidth+60 || y < -145 || y>innerHeight+220)continue
      const state=town.site>=0?f.basin.sites[town.site]:f.basin.wilderness![town.wild]
      const capture=captureReadout(f,town)
      const progress=visibility(f,0,town)<2?0:'raising' in state?state.progress:state.claim<0?0:state.progress
      if(capture?.radius && !paused && !this.active) {
        g.save()
        g.setLineDash([8,7])
        g.lineWidth=2
        g.strokeStyle=f.partner ? playerColor(localSeat(f)).base+'d9' : '#ffe69ed9'
        g.beginPath()
        g.ellipse(x,y,capture.radius*z,capture.radius*z*TILT,0,0,2*Math.PI)
        g.stroke()
        g.restore()
      }
      if(progress>0) {
        const radius=town.site>=0?SITE_RADIUS:CLAIM_RADIUS
        const j=f.basin.journey
        const flag=j?.localFlag?.town===town.id ? j.localFlag : j?.companyFlags?.find(v=>v.town===town.id)
        const side='raising' in state?state.raising:state.claim
        g.lineWidth=4
        g.strokeStyle=side===1 ? enemyMapColor : flag?.claimant!==undefined ? playerColor(flag.claimant).base : '#ffe69e'
        g.beginPath()
        g.ellipse(x,y,radius*z,radius*z*TILT,0,-Math.PI/2,2*Math.PI*progress-Math.PI/2)
        g.stroke()
      }
      if(!paused&&!this.active && x>0 && x<innerWidth && !(town.royalCamp && this.hud.classList.contains('celebrating'))) {
        // Leave room for the new roof and banners. A siege still interrupts.
        const j=f.basin.journey
        const remembered=j?.realms && visibility(f,0,town)!==2 && town.owner===0
        const other=remembered ? undefined : otherTown(town,j)
        const ceremony=!other&&!!j?.opening&&j.heart?.coronation?.town===town.id&&town.owner===0&&f.tick-j.foundedAt<ceremonyTicks
        const news=capture?.note??headline(f,town,ceremony)
        const inCapital=f.basin.starAge&&town.id===0&&town.owner===0&&!town.danger&&!capture
        if(!inCapital&&(!ceremony||news)){
          const council=councilTown(f.basin)===town
          // Avoid "Redwake · Citadel / Occupied by the orcs" on top of
          // an allied giant. Identify the settlement and flag explicitly.
          const near=city&&Math.abs(x-city.x)<city.radius+180&&Math.abs(y-city.y)<310*z
          const seat=f.partner && visibility(f,0,town)===2 ? townSeat(town,j) : undefined
          const source=remembered||other?undefined:supplier(f,town)
          const supply=source&&(source.held||town.changed&&f.tick-town.changed<480)
          const name=townName(town)+' · '+(capture?capture.title:town.city&&town.owner===-1||other?townOwner(town,j):
            supply?rivalCaption(source,false,!!j?.conquest?.rival?.convoys):council?say('Coronation site','加冕地点'):
            near&&!remembered?say('Town','城镇')+' · '+townOwner(town):townRank(town)+' · '+town.population)
          const h=town.city?Math.max(16,y-246*z-37):y-(town.rank<2?124:town.rank<4?158:192)*z-37
          g.save()
          g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
          const title=Math.ceil((g.measureText(name).width+(seat===undefined?0:28))/2)+10
          const sub=news&&(z>.8||capture)?Math.ceil(g.measureText(news).width/2)+10:0
          g.restore()
          // Keep the name anchored to the roof. If only the second line
          // is crowded, skip routine details. Give a warning both lines.
          const urgent=capture||town.danger||progress>0||supply||council||town.city&&cityAlert(town,j)||town.changed&&f.tick-town.changed<170
          const half=Math.max(title,sub)
          let spot:Vec|undefined,detail=false
          if(original){
            spot={x:city?townLabelX(city,x,h,half,innerWidth):x,y:h}
            detail=!!sub
          // A discovery toast already introduces a free city. Keep its
          // skyline clear until there is room above it for the name.
          }else for(const ty of town.city&&urgent?[h,h-62,h+62,h+124]:urgent||town.city?[h,h-62]:[h]){
            const tx=clamp(city?townLabelX(city,x,ty,half,innerWidth):x,half+6,innerWidth-half-6)
            if(ty<14||!labelFits(used,{left:tx-title,right:tx+title,top:ty-14,bottom:ty+14}))continue
            detail=!!sub&&labelFits(used,{left:tx-sub,right:tx+sub,top:ty+14,bottom:ty+42})
            if(!spot||detail)spot={x:tx,y:ty}
            if(!sub||detail)break
          }
          if(spot){
            label(g,spot,name,remembered?'#9db6c0':source?.held?'#ff9d83':council?'#ffde71':townColor(town,j),undefined,
              seat===undefined ? undefined : j?.realms ? seat : 'shared')
            if(detail)label(g,{x:spot.x,y:spot.y+28},news,'#f0e7cf')
          }
        }
      }
      if(!reduced && town.wild<0 && town.changed && f.tick-town.changed<129 && visibility(f,0,town)===2) {
        const age=(f.tick-town.changed)/129
        g.save()
        g.globalAlpha=Math.min(1,2-2*age)
        for(let i=0;i<76;i++){
          const a=i*2.4, speed=65+i*17%145
          const px=x+Math.cos(a)*speed*age*z,py=y+z*(Math.sin(a)*31-335*age+306*age*age-(i%5)*8)
          g.fillStyle=i%3===0?'#fff3bd':i%3===1?townColor(town,f.basin.journey):'#ffbf41'
          g.fillRect(Math.round(px),Math.round(py),Math.max(2,3*z),Math.max(2,(i%3+2)*z))
        }
        g.restore()
      }
    }
  }
}
