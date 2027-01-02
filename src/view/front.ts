import { CAMPS, SIDES, TILT, dist2, type Frame, type Side, type Vec } from '../game/model'
import { hasCamp } from '../game/map'
import { cityGuardTell } from './citySigns'
import { settlementRank } from '../game/kingdom'
import { wildPlaces } from '../game/wilderness'
import { visibility } from '../game/vision'
import { isUndying, type basinAtlas } from './basinArt'
import { illustration, buildingArt } from './scenery'
import { apron, LAND_SCALE } from './terrain'
import { wildArt } from './wildArt'
import { company, inks, squadSeat, standard } from './standards'
import { drawStorm } from './stormBanner'
import type { Shroud } from './shroud'
import { canvas } from './art'
import { squadState } from './squadHud'
import { say } from './insight'
import { frontierArt, frontierFlags, townBanner, townMemory } from './frontierArt'
import { flagKey, kingdomBanner } from './townFlags'
import { otherTown } from './frontierText'
import { townOath } from './oathArt'
import { strideHeading } from './frontierMotion'
import { gait } from './fieldPose'
import { workshopUnits } from './diasporaArt'
import { deadFigure, deadScale } from './unlivingFigures'
import { wolfPaint } from './wolfCrownArt'
import { localTroop } from '../game/stand'
import { militiaDye, soldierDye } from './companyArt'
import { EnemyRanks, wound } from './enemyHealth'
import { deadSilhouette } from './crowdVisibility'
import { localSeat, partnerSeat, townSeat, playerColor, postSeat, siteSeat } from './playerColors'
import { convoyPosition, onRoad } from '../game/ironConvoy'
import { drawIronCart } from './convoyArt'
import { raidAction, raidingCaptain, roadCaptain, vigilBadge, waitingCaptain } from './roadVigilArt'
import { InitiativeFront, siegeCaptain } from './initiativeFront'
import { WatchTarget } from './watchTarget'
import { FieldReports } from './fieldReports'
import type { Realm } from './realm'
import { companyRoll, legionFX, legionKit } from './legionArt'
import { fieldStandards } from './legionStandards'
import { enemyStandards } from './enemyHeraldry'
import { companyBadge, companyName } from './companyIdentity'
import { Ramparts } from './ramparts'
import type { Sprite } from 'pixi.js'

// A small, live second camera borrows the minimap's footprint. Reuse the
// actual terrain and animation atlas without a second WebGL context.
export class Front {
  private g=canvas(352,184)
  private button=document.createElement('button')
  private caption=document.createElement('span')
  private colors?:number
  private reports=new InitiativeFront()
  private scene?:ReturnType<InitiativeFront['update']>
  readonly fields=new FieldReports()
  onMap?:()=>void
  get liveReport(){return !!(this.scene||this.fields.current)&&!this.panel.hidden}
  private panel=document.createElement('div')
  private action=document.createElement('small')
  private sighting=document.createElement('small')
  private map:HTMLElement
  private houses=new Map<string,HTMLCanvasElement>()
  private walls?:Ramparts
  private id=0
  private hover=0
  private frame?:Frame
  private pin=document.createElement('button')
  private command=document.createElement('button')
  private defense?:WatchTarget
  private dismissed?:number
  private follow(){
    const f=this.frame,after=this.reports.aftermath
    if(!f)return
    if(this.realm.watch.pinned)return this.realm.watch.pinned
    if(this.defense)return this.defense
    if(after)return WatchTarget.aftermath(f,after)
    return WatchTarget.squad(f,this.id)
  }

  constructor(hud:HTMLElement, focus:(id:number)=>void,private realm:Realm) {
    this.map=hud.querySelector<HTMLElement>('.mini canvas')!
    this.button.id='front'
    this.button.title=say('Watch in fullscreen','全屏观战')
    this.button.hidden=true
    this.panel.id='initiative-front'
    this.panel.hidden=true
    const dismiss=document.createElement('button')
    dismiss.title=say('Dismiss live report','关闭战报')
    dismiss.setAttribute('aria-label',dismiss.title)
    dismiss.textContent='×'
    dismiss.onclick=()=>{
      if(this.fields.current){
        this.fields.dismiss()
        this.button.hidden=this.panel.hidden=true
        return
      }
      this.dismissed=this.frame?.basin?.journey?.conquest?.rival?.siege?.occupation?.at
      this.reports.dismiss()
      this.realm.watch.pinned=undefined
      this.panel.hidden=true
    }
    const bar=document.createElement('nav'),watch=document.createElement('button'),command=this.command
    this.watchButton=watch
    watch.textContent=say('Watch','观战')
    command.textContent=say('Command','指挥')
    command.onclick=()=>{
      const report=this.fields.current
      if(report)return this.realm.commandAt(report.contact??report.destination)
      const w=this.follow()
      this.reports.dismiss()
      if(w)this.realm.commandWatch(w)
      else focus(this.id)
    }
    this.pin.onclick=()=>{
      if(this.fields.current)return this.fields.pin()
      if(this.realm.watch.pinned)dismiss.click()
      else this.realm.watch.pinned=this.follow()
    }
    bar.append(watch,this.pin,command)
    this.panel.append(bar,dismiss)
    this.button.append(this.caption,this.g.canvas,this.action,this.sighting)
    this.map.after(this.button,this.panel)
    watch.onclick=this.button.onclick=()=>{
      const report=this.fields.current
      if(report){
        if(this.fields.tracked?.key!==report.key)this.fields.track(report.key)
        this.onMap?.()
        return
      }
      const w=this.follow()
      if(w)this.realm.observe(w)
      else focus(this.id)
    }
    hud.querySelectorAll<HTMLButtonElement>('#companies button').forEach((el,i)=>{
      el.onpointerenter=()=>{this.hover=i+1}
      el.onpointerleave=()=>{this.hover=0}
    })
  }

  private watchButton:HTMLButtonElement
  update(f:Frame, open:boolean) {
    this.frame=f
    const team=f.basin!.teams[0], tick=f.tick
    const initiative=f.basin!.journey?.conquest?.rival?.initiative
    const index=team.squads.findIndex(q=>{
      if (!q?.banner || dist2(q.center,f.heroes[0])<470**2) return false
      if(initiative && q.captain!==undefined)return false
      const planted=q.banner.planted, struck=q.banner.strike?.at
      const secured=team.squadNews?.event==='secured' && team.squads[team.squadNews.id-1]===q
      return (planted!==undefined && tick-planted<175) || (struck!==undefined && tick-struck<120) ||
        (secured && tick-team.squadNews!.at<132)
    })
    // The same second camera used for a deployed banner can follow a
    // captain in combat, even when the player never opens Command.
    const v=f.basin!.journey?.pass?.vigil
    const live=v?.watch&&v.point&&dist2(v.point,f.heroes[0])>470**2&&
      (v.phase==='battle'||v.tactic==='intercept')&&roadCaptain(f,v.watch.group)?v.watch.group:0
    const raid=raidingCaptain(f)
    const o=f.basin!.journey?.conquest?.rival?.siege?.occupation
    const town=o&&f.basin!.frontier!.towns[o.town]
    // Give the player time to pin the defense before the first blow.
    const show=o&&town&&!o.recalled&&o.at!==this.dismissed&&!this.hover&&!open&&!this.fields.pinned&&
      !this.realm.watch.pinned&&dist2(town,f.heroes[0])>470**2&&
      (o.ended!==undefined?tick-o.ended<5*60:o.counter?.phase==='march'||o.counter?.phase==='battle')
    if(!show)this.defense=undefined
    else if(this.defense?.round===f.round&&this.defense.color===o.color)this.defense.update(f)
    else this.defense=WatchTarget.standard(f,o.color)
    const pin=this.realm.watch.pinned??this.defense
    const blocked=open||!!pin||(!this.fields.pinned&&(!!this.hover||!!live))
    const field=this.fields.update(f,blocked)
    this.scene=this.reports.update(f,raid,blocked||!!field)
    const report=this.scene,after=this.reports.aftermath
    const panel=!open&&!!(field||pin||after||report||(!this.hover&&live))
    this.id=open||field?0:pin?pin.group:after?0:this.hover||live||report?.captain.group||index+1
    this.panel.hidden=!panel
    if(panel!==(this.button.parentElement===this.panel)){
      if(panel)this.panel.prepend(this.button)
      else this.map.after(this.button)
    }
    if(panel){
      const text=this.realm.watch.pinned||field&&this.fields.pinned?say('Unpin','取消固定'):say('Pin','固定')
      const label=field?say('Map','地图'):say('Watch','观战')
      if(this.watchButton.textContent!==label){
        this.watchButton.textContent=label
        this.button.title=field?label:say('Watch in fullscreen','全屏观战')
      }
      if(this.pin.textContent!==text)this.pin.textContent=text
      const action=pin?.partner?say('Support','支援'):say('Command','指挥')
      if(this.command.textContent!==action)this.command.textContent=action
      this.panel.classList.toggle('pinned',!!pin||!!field&&this.fields.pinned)
    }
    // Preserve the bottom progress strip even on shorter displays.
    this.g.canvas.style.objectPosition=report?.siege?'center bottom':''
    const q=team.squads[this.id-1]
    if(!q) this.id=0
    this.button.hidden=!this.id&&!panel
    if(field){
      this.colors=undefined
      const title=say('LIVE · ','实况 · ')+field.title
      if(this.caption.textContent!==title)this.caption.textContent=title
      if(this.action.textContent!==field.detail)this.action.textContent=field.detail
      this.sighting.textContent=''
      this.button.style.setProperty('--front','#ffb086')
      return
    }
    if(panel&&(pin||after)){
      const color=pin?pin.color:after!.color
      const status=(this.defense?say('DEFENSE','守城'):pin?.partner?say('ALLY','队友'):pin?say('PINNED','已固定'):say('RESULT','战果'))+' · '+(pin?.name??after!.name)
      if(this.caption.textContent!==status||this.colors!==color){
        this.colors=color
        this.caption.textContent=status
        if(color!==undefined)this.caption.insertAdjacentHTML('afterbegin',companyBadge(color))
      }
      this.button.style.setProperty('--front',pin?.partner?playerColor(partnerSeat(f)).ink:pin?'#ffdf86':'#86f4d1')
      const action=pin?.action??after!.action,detail=pin?(pin.transfer||pin.detail):after!.detail
      if(this.action.textContent!==action)this.action.textContent=action
      if(this.sighting.textContent!==detail)this.sighting.textContent=detail
      return
    }
    if(!q) return
    const seat=squadSeat(f,this.id)
    const leader=raid?.group===this.id?raid:undefined
    const standby=waitingCaptain(f,this.id)
    const siege=siegeCaptain(f,this.id)
    const captain=report?.captain??siege??leader??standby??roadCaptain(f,this.id)
    this.button.style.setProperty('--front',report?.captain.warned?'#ff9479':siege?.phase==='capture'?'#89ffeb':captain?'#ffe08a':seat===undefined?inks[this.id]:playerColor(seat).ink)
    if(report){
      if(this.action.textContent!==report.action)this.action.textContent=report.action
      if(this.sighting.textContent!==report.sighting)this.sighting.textContent=report.sighting
    }else if(panel){
      this.action.textContent=say('Defend the pass','守卫山隘')
      this.sighting.textContent=''
    }
    const status=report?say('LIVE','实况')+' · '+report.captain.name+' · '+report.captain.left+'/'+report.captain.sent:
      siege?siege.name+' · '+siege.left+'/'+siege.sent+' · '+squadState(q.state):
      leader?leader.name+' · '+leader.left+'/'+leader.sent+' · '+raidAction(leader):
      standby?standby.name+say(' · Awaiting orders',' · 待命'):
      (captain?.name??company(this.id))+' · '+squadState(q.state)
    const colors=captain&&f.basin!.journey?.standard?.companies?.find(c=>
      c.captain?.slot===captain.slot || (c.primary&&'handoff' in captain&&typeof captain.handoff==='number'))?.color
    if(this.caption.textContent!==status||this.colors!==colors){
      this.colors=colors
      this.caption.textContent=status
      if(colors!==undefined){
        this.caption.insertAdjacentHTML('afterbegin',companyBadge(colors))
        const badge=this.caption.querySelector('img')!
        badge.alt=badge.title=companyName(colors)
        badge.width=badge.height=16
        badge.style.marginRight='4px'
      }
    }
  }

  draw(f:Frame, land:HTMLCanvasElement, figure:ReturnType<typeof basinAtlas>, fog:Shroud, reduced:boolean, clock:number) {
    if(this.button.hidden)return
    const pin=this.realm.watch.pinned??this.defense,after=this.reports.aftermath
    const v=f.basin!, q=v.teams[0].squads[this.id-1]
    const field=this.fields.current
    if(!q&&!pin&&!after&&!field)return
    const raid=raidingCaptain(f,this.id),siege=siegeCaptain(f,this.id)
    const captain=this.scene?.captain??siege??raid??waitingCaptain(f,this.id)??roadCaptain(f,this.id)
    const wagon=raid&&v.journey?.conquest?.rival?.convoys?.find(c=>c.id===raid.wagon&&onRoad(c)&&visibility(f,0,c)===2)
    const cart=wagon&&convoyPosition(wagon,f.tick)
    const fallen=captain&&'handoff' in captain&&typeof captain.handoff==='number'
    const g=this.g, lead=field?this.fields.center:pin?(pin.slot===undefined?pin.point:f.armies[0][pin.slot]):after?after.point:
      captain?fallen?captain.point:f.armies[0][captain.slot]:q?.banner?.planted!==undefined ? q : q?.center
    if(!lead)return
    // Frame the encounter around the allied captain. Only bring a rival
    // into the shot while a witness can still see them.
    const enemy=this.scene?.rivalSlot===undefined?undefined:f.armies[1][this.scene.rivalSlot]
    const rival=enemy?.hp && visibility(f,0,enemy)===2 ? enemy : undefined
    const objective=this.scene?.siege?.focus
    const target=pin||field?undefined:objective??rival??cart
    const encounter=this.scene?.lesson && rival && dist2(lead,rival)<380**2
    const z=field?.contact ? .66 : siege||after ? .55 : encounter ? .6 : raid || this.scene || pin ? .75 : 1, w=352/z,h=184/z
    const weight=encounter ? .5 : target ? Math.min(.5,(siege?138:88)/Math.max(1,Math.sqrt(dist2(lead,target)))) : 0
    const p=target?{x:lead.x+(target.x-lead.x)*weight,y:lead.y+(target.y-lead.y)*weight}:lead
    const left=w/2-p.x, top=(encounter||siege?106:91)/z-p.y*TILT
    const screen=(at:Vec)=>({x:Math.round(left+at.x),y:Math.round(top+at.y*TILT)})
    const inView=(at:Vec)=>Math.abs(at.x-p.x)<244/z && Math.abs(at.y-p.y)<213/z
    const pad=apron(false)
    g.save()
    g.scale(z,z)
    g.drawImage(land,(pad.x-left)/LAND_SCALE,(pad.y-top)/LAND_SCALE,
      w/LAND_SCALE,h/LAND_SCALE,0,0,w,h)
    const house=(at:Vec, kind:Parameters<typeof illustration>[0], s:number, era:number, seat:Side=0)=>{
      if(!inView(at))return
      const banner=s===0 ? kingdomBanner(v.journey,seat) : undefined
      const key=kind+'/'+s+'/'+era+(banner?.dye.base??'')+(banner?.shared?'shared':'')+flagKey(banner?.design)
      if(!this.houses.has(key))this.houses.set(key,illustration(kind,s,era,null,undefined,banner?.dye,banner?.shared,banner?.design))
      const a=screen(at)
      g.drawImage(this.houses.get(key)!,a.x-55,a.y-96,110,122)
    }
    for(const s of SIDES)if(hasCamp(v,s))house(CAMPS[s],'capital',s,v.teams[s].era)
    for(const town of v.frontier?.towns??[])if(inView(town)){
      const sight=visibility(f,0,town)
      if(!sight)continue
      const at=screen(town)
      if(sight<2 && town.owner===0 && v.journey?.realms){
        const art=townMemory(town)
        g.drawImage(art,at.x-art.width/2,at.y-art.height/2)
        continue
      }
      const other=otherTown(town,v.journey)
      const oath=sight===2&&!other?townOath(town,v.journey?.heart?.coronation?.kind,!!v.journey?.opening):undefined
      const banner=townBanner(town,v.journey)
      const art=frontierArt(town,f.tick,reduced||sight<2,oath,banner)
      g.save()
      g.translate(at.x,at.y)
      g.drawImage(art,-art.width/2,-art.height/2)
      frontierFlags(g,town,f.tick,reduced||sight<2,oath,banner)
      g.restore()
    }
    for(const [i,site] of v.sites.entries()) {
      if(v.frontier?.towns.some(t=>t.site===i))continue
      const rank=settlementRank(site)
      const owner=v.journey?.realms && site.owner===0 && visibility(f,0,site)!==2 ? -1 : site.owner
      house(site,rank===4?'citadel':site.name,owner,Math.min(3,rank),owner===0 ? siteSeat(v,i) : undefined)
    }
    if(siege){
      // Reuse the world's damaged spans and actual gaps. A regular
      // Westforge still has just its freestanding bastion.
      const buildings=v.buildings.filter(b=>!b.vacant && b.span!==undefined && visibility(f,0,b)===2)
      if(buildings.length){
        const walls=this.walls??=new Ramparts()
        walls.update({...v,buildings},0,left,top,1,w,h,f,reduced)
        for(const wall of walls.children as Sprite[])if(wall.visible){
          g.save()
          g.globalAlpha=wall.alpha
          g.drawImage(wall.texture.source.resource,wall.x-wall.width/2,wall.y-wall.height/2,wall.width,wall.height)
          g.restore()
        }
      }
    }
    for(const [i,post] of v.buildings.entries()){
      if(post.vacant || (siege && (post.span!==undefined || visibility(f,0,post)!==2)))continue
      house(post,buildingArt(post),post.owner,v.teams[post.owner].era,postSeat(v,i))
    }
    if(siege?.phase==='capture' && objective && visibility(f,0,objective)===2){
      const {x,y}=screen(objective)
      g.beginPath()
      g.ellipse(x,y,77,37,0,0,2*Math.PI)
      g.strokeStyle='#081930';g.lineWidth=9;g.stroke()
      g.strokeStyle='#89ffeb';g.lineWidth=4;g.stroke()
    }
    for(const [i,w] of wildPlaces(v).entries())if(inView(w) && visibility(f,0,w)) {
      if(v.frontier && (w.kind==='camp'||w.kind==='stockade'))continue
      const a=screen(w)
      g.drawImage(wildArt(w.kind,v.wilderness?.[i]?.owner!==-1),a.x-56,a.y-84,112,112)
    }
    const body=(u:Vec, tex:ReturnType<typeof figure>, dir:number)=>{
      const a=screen(u), r=tex.frame
      g.save()
      g.translate(a.x,a.y)
      if(Math.cos(dir)<0)g.scale(-1,1)
      g.drawImage(tex.source.resource,r.x,r.y,r.width,r.height,-r.width/2,-r.height*.75,r.width,r.height)
      g.restore()
    }
    const j=v.journey, flags=fieldStandards(f),banner=flags.own?.legion
    const roll=companyRoll(banner),peerRoll=companyRoll(flags.peer?.legion)
    if(cart&&inView(cart)){
      const at=screen(cart)
      g.save()
      g.translate(at.x,at.y)
      drawIronCart(g,cart,!reduced&&cart.state==='moving'&&f.tick>=cart.depart)
      g.restore()
    }
    const injuries=new EnemyRanks(1,{w,h,ox:0,oy:0},1)
    const specialists=[new Set<number>(),new Set<number>()]
    for(const k of j?.diaspora?.members??[]){
      if(k.soldier!==undefined&&k.side!==undefined)specialists[k.side].add(k.soldier)
      const guard=k.resident
      if(guard?.hp&&inView(guard)&&visibility(f,0,guard)===2){
        const hurt=wound(guard.hp,guard.max)
        if(hurt!==undefined)injuries.add(screen(guard),48,hurt,'#56e6c5')
      }
    }
    for(const s of SIDES) {
      const team=v.teams[s]
      for(const [i,u] of f.armies[s].entries()) if(u.hp && u.kind && inView(u)) {
        if(visibility(f,0,u)!==2)continue
        const specialist=specialists[s].has(i)
        injuries.unit(f,0,s,i,screen(u),specialist?48:undefined)
        if(specialist)continue
        const move = !reduced && u.moving
        const frame=gait(u.kind,i+s*13,clock,move,reduced)
        const pose=u.swing>0?(u.swing>.11?'cut':'follow'):move?(frame<4?'walk':'stride'):'idle'
        const dye=soldierDye(f,s,i)
        body(u,figure(u.kind,s,false,pose,false,false,team.era,team,undefined,frame,dye,undefined,0,isUndying(f,s,i)),u.dir)
        const peer=flags.peer&&dye===flags.peer.seat
        const regiment=s===0?(peer?peerRoll:roll)?.get(i):undefined
        const legion=peer?flags.peer?.legion:banner
        if(legion&&regiment)body(u,legionKit(legion,i,u.kind,pose,regiment,typeof dye==='number'?dye:undefined),u.dir)
      }
      const h=f.heroes[s]
      const captain=s===0 && f.partner
      if(h.hp && inView(h) && (!s || visibility(f,0,h)===2))body(h,figure(h.kind??h.weapon??team.plan.weapon,s,!h.back,'idle',false,s===0,team.era,team,
        captain&&!h.back?j?.hoard.worn:undefined,0,captain?localSeat(f):undefined,captain?h.look:undefined),h.dir)
    }
    if(f.partner?.hp && inView(f.partner)){
      const h=f.partner,team=v.teams[0]
      body(h,figure(h.kind??h.weapon??team.plan.weapon,0,!h.back,'idle',false,true,team.era,
        {...team,mastery:j?.partnerMastery??0},h.back?undefined:j?.partnerWorn,0,partnerSeat(f),h.look),h.dir)
    }
    for(const u of v.frontier?.folk??[])if(u.hp&&u.posted&&inView(u)&&visibility(f,0,u)===2){
      const seat=townSeat(v.frontier?.towns[u.home],j)
      body(u,figure('shield',0,false,u.moving?'walk':'idle',false,false,v.teams[0].era,v.teams[0],
        undefined,0,f.partner?seat:undefined),u.dir)
      const hurt=wound(u.hp,u.max)
      if(hurt!==undefined)injuries.add(screen(u),30,hurt,j?.realms?.mode==='war'&&seat===partnerSeat(f)?undefined:'#56e6c5')
    }
    for(const group of [v.creatures,j?.militia,j?.afterlife?.allies])for(const m of group??[]){
      if(!m.hp||!inView(m)||visibility(f,0,m)!==2)continue
      const city=m.cityGuard===undefined?undefined:v.frontier?.towns[m.cityGuard]?.city
      const mark=city?cityGuardTell(g,f,m,screen(m).x,screen(m).y):undefined
      const hurt=wound(m.hp,m.max)
      if(hurt!==undefined){
        const friendly=m.undead?.ally||m.militia?.friendly
        injuries.add(screen(m),m.undead?deadSilhouette[m.undead.role][1]:m.hybrid?48:29,hurt,friendly?'#56e6c5':mark)
      }
      if(m.hybrid)continue
      const heading=strideHeading(m)
      if(m.undead){
        const mark=m.undead,scale=deadScale(mark.role),art=deadFigure(mark.role,clock*.06,mark,m.id*7,reduced,undefined,!!f.partner)
        const a=screen(m),dir=mark.moving?heading??m.dir:m.dir
        g.save()
        g.translate(a.x,a.y)
        g.scale(Math.cos(dir)<0?-scale:scale,scale)
        g.drawImage(art,-art.width/2,-art.height*.75)
        g.restore()
        continue
      }
      const guard=m.militia,town=guard&&v.frontier?.towns[guard.town]
      const kind=guard&&town?localTroop(town,guard.slot):m.kind
      const moving=!reduced&&heading!==undefined,frame=gait(kind,m.id,clock,moving,reduced)
      const pose=m.citySwing!==undefined?'lift':m.hit?'recoil':moving?(frame<4?'walk':'stride'):'idle'
      const dye=guard && militiaDye(f,guard)
      body(m,figure(kind,guard&&!guard.friendly?1:0,false,pose,!guard,false,0,undefined,undefined,frame,dye,undefined,0,false,city?.kind),m.dir)
    }
    g.save()
    g.translate(left,top)
    if(j?.diaspora)workshopUnits(g,f,clock*.06,reduced,u=>inView(u)&&visibility(f,0,u)===2)
    if(j?.heart)wolfPaint(g,f,clock*.06,reduced)
    g.restore()
    const bearer=banner&&captain&&(fallen||banner.captain===captain.slot)&&('wait' in captain||'bend' in captain||raid)
    for(const flag of [flags.own,flags.peer])if(flag)
      legionFX(g,f,flag,screen,Math.min(1.4,1.15/z),clock*.06,reduced)
    enemyStandards(g,f,screen,Math.min(1.25,.78/z),clock*.06,reduced)
    injuries.draw(g,screen(f.heroes[0]))
    if(pin){
      const at=screen(lead)
      g.beginPath();g.ellipse(at.x,at.y,20,9,0,0,Math.PI*2)
      g.lineWidth=5;g.strokeStyle='#171529';g.stroke()
      g.lineWidth=2;g.strokeStyle='#ffe497';g.stroke()
    }else if(captain){
      const at=screen(lead)
      if(!bearer&&roll?.get(captain.slot)?.captain?.slot!==captain.slot)
        g.drawImage(vigilBadge(),at.x-10,Math.max(3,at.y-67))
      if(rival){
        const {x,y}=screen(rival)
        g.beginPath()
        g.moveTo(x-10,y-53);g.lineTo(x+10,y-53);g.lineTo(x,y-42);g.closePath()
        g.lineWidth=4;g.strokeStyle='#291932';g.stroke()
        g.fillStyle='#ff775f';g.fill()
      }
    }
    else if(q?.banner?.planted!==undefined)standard(g,{x:176+(q.site>=0?54:0),y:91},this.id,reduced?0:f.tick*16,true,squadSeat(f,this.id))
    drawStorm(g,f,0,left,top,1,reduced)
    fog.draw(g,f,0,left,top,1,z)
    g.restore()
    const fort=this.scene?.siege?.post
    const meter=fort ? fort.hp/fort.max :
      siege?.phase==='capture' && objective && visibility(f,0,objective)===2 ? siege.progress : cart?.progress
    if(meter){
      g.fillStyle='#081930'
      const y=siege?174:0
      g.fillRect(0,y,352,10)
      g.fillStyle=fort?'#ff9172':'#79ffdf'
      g.fillRect(0,y+(siege?2:0),Math.round(352*meter),7)
    }
  }
}
