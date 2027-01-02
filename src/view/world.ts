import { deathMark } from './deathMark'
import { paintFirstAge } from './firstAgeField'
import { starTownArt, paintStarTown } from './starTown'
import { districtFX, districtMap, districtProp, districtWidth, plazaY, starFigure, starSoldier } from './starDistrict'
import { paintStarTrail } from './starTrail'
import { Moonwell, streetCostume, streetQuality, streetFootman, streetFootScale, streetPersonHeight, streetUnits, streetView } from './moonwell'
import { watchBadge } from './starDefenseArt'
import { networkCamera } from './starNetworkCamera'
import { NetworkArt } from './starNetworkArt'
import { atlas, configureWorld, travelFactor } from '../game/atlas'
import { passMarker } from './passScreen'
import { homeCart } from '../game/mountainRoad'
import { tradeLabels } from './mountainTradeArt'
import { beginFieldLabels, finishFieldLabels } from './fieldLabels'
import { convoyLabels } from './convoyArt'
import { marshalKit, marshalLabel, visibleMarshal, visibleOfficer } from './marshalArt'
import { installKingsRoad } from '../game/kingsRoad'
import { raiseLandscape, resetLandscape, fell } from '../game/landscape'
import {setIceFord} from '../game/atlas'
import {chronicleArt} from './chronicleArt'
import {travelersArt} from './travelersArt'
import {relicArt,relicBearers} from './worldRelics'
import {heartPaint} from './heartArt'
import {WealthGround,wealthPaint} from './wealthArt'
import { crossingPaint } from './crossingFX'
import { drawRoadLandmarks } from './roadScenery'
import { onFootbridge } from '../game/crossing'
import { matriarch, raiderBow, wildPlaces, wildTier, WILD_ID } from '../game/wilderness'
import { soldierId, warMotions, type WarMotion } from './warArt'
import { skyMotions } from './dragonPose'
import { formationMotions } from './formationFX'
import { companyRoll, legionFX, legionKit, legionTown } from './legionArt'
import { fieldStandards } from './legionStandards'
import { enemyKit, enemyRoll, enemyStandards } from './enemyHeraldry'
import { drawMemorials } from './memorialArt'
import { deadFigure, deadScale } from './unlivingFigures'
import { diasporaPaint } from './diasporaArt'
import { forgottenPaint } from './forgottenArt'
import { hangarTexture, harvestPaint } from './harvestArt'
import { walkingPaint } from './walkingRealmArt'
import { refugePaint } from './refuge'
import { footprint, brokenSpan } from './giantTracks'
import { graveArt, necropolis, unlivingFX } from './unlivingArt'
import { localTroop } from '../game/stand'
import { visibility as sight } from '../game/vision'
import { FLIGHT_SPEED } from '../game/dragonRider'
import { visibility } from '../game/vision'
import { settlementRank } from '../game/kingdom'
import { wildArt, wildGround } from './wildArt'
import { Shroud } from './shroud'
import type { Command } from './command'
import { drawStorm } from './stormBanner'
import {library} from './library'
import { dusk, Weather } from './weather'
import { Application, Container, Sprite, Texture } from 'pixi.js'
import {
  CAMPS,
  MID,
  SIDES,
  TILT,
  bounds,
  carriesAxe,
  clamp,
  dist2,
  foe,
  isStrike,
  movementFactor,
  type Fighter,
  type Frame,
  type Input,
  type Pair,
  type Side,
  type Vec,
} from '../game/model'
import { canvas, colors, darks, guardEmblem, knightAtlas, type Pose } from './art'
import { focusStrength } from './battleGuide'
import { apron, LAND_SCALE, pavilion, terrain } from './terrain'
import { basinAtlas, figureScale, isUndying, mountedDragon } from './basinArt'
import { allyOpacity, deadSilhouette } from './crowdVisibility'
import type { BattlefieldView } from './titanDemo'
import { campaignScale, castPose, commanderPose, divingFigures, gait, troopPose, weaponPitch } from './fieldPose'
import { BUILDINGS, type Mob } from '../game/content'
import { hasCamp, choices, contain, wallOffsets } from '../game/map'
import { artFor, buildingArt } from './scenery'
import { Feedback } from './feedback'
import { LegendMoments } from './legendMoments'
import { HitArt, bodyMotion } from './hitArt'
import { Ramparts } from './ramparts'
import { Districts } from './evolution'
import { FrontierLife, lifeDraw } from './frontierLife'
import { streetDepth } from './streetDepth'
import { FrontierMotion, followAxis, soldierPosition, strideHeading } from './frontierMotion'
import { walkingCity } from './walkingCity'
import { frontierArt, frontierFlags, townBanner, townMemory } from './frontierArt'
import { flagKey, kingdomBanner } from './townFlags'
import { otherTown } from './frontierText'
import { townOath } from './oathArt'
import { theme } from './homestead'
import { Effects } from './effects'
import { armors } from '../game/treasures'
import { partnerMark } from './partnerArt'
import { localSeat, partnerSeat, playerColor, postSeat, siteSeat } from './playerColors'
import { militiaDye, soldierDye, type CompanyDye } from './companyArt'
import { GuestWalk, snapWalk } from './guestWalk'
import { WorldClock, advanceWalk, continuousView, flightSurge, projectOrigin } from './worldMotion'
import { controlledSpeed } from '../game/weapons'
import { boundPose, type BodyLock } from './releaseAim'

// Two reusable pennants keep a policy change from duplicating every pose
// on the figure atlas. The same battlement hangs over the barracks door.
function guardBadge(side: Side, player=false) {
  const g = canvas(13, 13)
  const dye = player ? playerColor(side) : undefined
  guardEmblem(g, dye?.base ?? colors[side], dye?.shade ?? darks[side])
  const badge = Texture.from(g.canvas)
  badge.source.scaleMode = 'nearest'
  return badge
}

export class World {
  private app = new Application()
  private floor = new Sprite()
  private weather=new Weather()
  private districts = new Districts()
  private residents = new FrontierLife()
  private motion = new FrontierMotion()
  private enemyFeet: Vec[] = []
  battlefieldView: BattlefieldView = 'fixed'
  private banners:{paper:ReturnType<typeof canvas>; town?:number; still?:boolean}[]=[]
  private bannerFrame?:Frame
  private ramparts=new Ramparts()
  private overlay = canvas(1, 1)
  private feedback = new Feedback()
  private legends = new LegendMoments()
  private hitArt = new HitArt()
  private effects = new Effects(this.overlay,this.feedback)
  private atlas!: ReturnType<typeof knightAtlas>
  private tents: Sprite[] = []
  private figures = basinAtlas()
  private badges = SIDES.map(s => guardBadge(s))
  private companyBadges = SIDES.map(s => guardBadge(s, true))
  private props = new Container()
  private landmarks = new Container()
  private passSites = [new Sprite(),new Sprite()]
  private trade = new WealthGround()
  private propsArt = new Map<string, Texture>()
  private sprites: Sprite[] = []
  private bodies = new Container()
  private moon?:Moonwell
  private shroud = new Shroud()
  private landSeed = -1
  private highway = false
  private lands = new Map<boolean, Texture>()
  private networkArt?:NetworkArt
  private previous?: Frame
  private locks: Pair<BodyLock> = [undefined,undefined]
  private current?: Frame
  private clock = new WorldClock()
  private last = 0
  private inspecting?:Vec
  private cam = { x: MID.x, y: MID.y }
  private predicted = { x: 0, y: 0 }
  readonly guestWalk = new GuestWalk()
  private side: Side = 0
  private scale = 1
  private zoom = 1
  private zoomTime = 0
  private targetZoom = 1
  private width = 0
  private height = 0
  private dpr = 1

  async mount(host: HTMLElement) {
    const canvasElement = document.createElement('canvas')
    const gl = canvasElement.getContext('webgl2', { alpha: false, antialias: false, stencil: true })
    await this.app.init({
      width: 1,
      height: 1,
      preference: gl ? 'webgl' : 'canvas',
      ...(gl ? { context: gl, canvas: canvasElement } : {}),
      resolution: 1,
      antialias: false,
      autoStart: false,
      background: '#365c40',
    })
    this.app.stop()
    const surface = this.app.canvas as HTMLCanvasElement
    host.replaceChildren(surface, this.overlay.canvas)
    this.atlas = knightAtlas()
    this.app.stage.addChild(this.floor,this.residents.roads,this.districts,this.weather)
    for (const side of SIDES) {
      const g = canvas(114, 92)
      g.translate(57, 63)
      pavilion(g, side)
      const t = Texture.from(g.canvas)
      t.source.scaleMode = 'nearest'
      const tent = new Sprite(t)
      tent.anchor.set(0.5, 63 / 92)
      this.app.stage.addChild(tent)
      this.tents.push(tent)
    }
    this.app.stage.addChild(this.landmarks,this.trade,this.ramparts,this.props,...this.passSites,this.residents,this.bodies)
    this.resize()
  }

  private resize(resolution=1) {
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1)
    this.overlay.canvas.width = Math.round(this.width * this.dpr)
    this.overlay.canvas.height = Math.round(this.height * this.dpr)
    this.app.renderer.resize(this.width, this.height,resolution)
  }

  prepare(duel: boolean) {
    if(duel)configureWorld(0)
    // The first accepted frame provides the host's world seed.
    if (!duel && this.landSeed !== atlas.key) {
      const old=this.lands.get(false)
      if(old){this.floor.texture=Texture.EMPTY;old.destroy(true);this.lands.delete(false)}
      this.landSeed=atlas.key
    }
    if (!this.lands.has(duel)) {
      const tex = Texture.from(terrain(duel))
      tex.source.scaleMode = 'nearest'
      this.lands.set(duel, tex)
    }
  }

  reset(side: Side, duel: boolean) {
    streetView.wide=false
    streetView.quality=2
    networkCamera.town=0
    delete networkCamera.trip
    if(this.moon)this.moon.floor.visible=false
    this.networkArt?.hide()
    if(this.bodies.sortableChildren){
      this.sprites.forEach((s,i)=>{s.zIndex=i})
      this.bodies.sortChildren()
      this.bodies.sortableChildren=false
    }
    if(duel){resetLandscape();this.prepare(true);this.floor.texture = this.lands.get(true)!}
    this.current = this.previous = undefined
    this.guestWalk.reset()
    this.last = this.zoomTime = 0
    this.effects.clear()
    this.legends.clear()
    this.hitArt.clear()
    this.districts.reset()
    this.inspecting=undefined
    this.side = side
    this.zoom = this.targetZoom = duel ? 1 : 0.95
  }

  locate(p?:Vec) {
    if(p===this.inspecting)return
    if(!p || !this.inspecting || dist2(p,this.inspecting)>1) {
      const to=p??this.predicted
      this.cam={x:to.x,y:to.y}
    }
    this.inspecting=p
  }

  highlight(p: Vec) {
    this.districts.locate(p)
  }

  centerHero() {
    const h=this.current?.heroes[this.side]
    if(h) this.cam={x:h.x,y:h.y}
  }

  zoomBy(amount: number) {
    this.targetZoom = clamp(this.targetZoom * Math.exp(amount), 0.58, 1.88)
  }

  // Only one map paints at a time. Advance the same camera setting on both.
  zoomAt(now:number) {
    const dt = clamp((now - this.zoomTime) / 1000, 0, .06)
    this.zoomTime = now
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 20))
    return this.zoom
  }

  point(x: number, y: number) {
    return {
      x: (x - Math.round(this.width / 2 - this.cam.x * this.scale)) / this.scale,
      y: (y - Math.round(this.height / 2 - this.cam.y * this.scale * TILT)) / this.scale / TILT,
    }
  }
  aim(x: number, y: number) {
    const px = x - this.width / 2 - (this.predicted.x - this.cam.x) * this.scale
    const py = y - this.height / 2 - (this.predicted.y - this.cam.y) * this.scale * TILT
    return Math.atan2(py / TILT, px)
  }

  accept(f: Frame) {
    setIceFord(f.basin?.journey?.wealth?.frost.ice?.y)
    const highway=f.basin?.journey?.road
    if(f.basin && (!this.current||this.landSeed!==atlas.key)){
      if(this.highway!==!!highway)this.landSeed=-1
      this.highway=!!highway
      resetLandscape()
      if(highway&&f.basin.frontier){
        wildPlaces()
        installKingsRoad(f.basin.frontier.towns,f.basin.frontier.roads,!!f.basin.journey?.opening)
        raiseLandscape(highway.clearings)
      }
      this.prepare(false)
      this.floor.texture=this.lands.get(false)!
    }
    const now = performance.now()
    const h = f.heroes[this.side]
    const prior = continuousView(f,this.current,this.side) ? this.current : undefined
    if (!prior) {
      this.last = 0
      this.guestWalk.reset()
      this.predicted = { x: h.x, y: h.y }
      this.cam = { ...this.predicted }
    }
    if(f.visiting)this.guestWalk.accept(f.ack,f.tick,now)
    if(highway)for(const o of highway.felled)fell(o.id)
    this.feedback.accept(f,this.current,this.side)
    const at = this.clock.accept(f,prior,now)
    this.motion.accept(f,prior,at)
    this.previous = prior
    this.current = f
    for (const s of SIDES) this.locks[s] = boundPose(f,s)
    this.effects.add(f, this.side, now)
    this.hitArt.add(f,now)
    return this.legends.add(f,now)
  }

  private follow(f: Frame, cmd: Input, dt: number, step: number, delay: number, sidebar:boolean, inset:boolean, now:number) {
    const h = f.heroes[this.side]
    const p = this.predicted
    const startX = p.x, startY = p.y
    const wing=!this.side && f.basin?.journey?.dragon
    const flying=wing && wing.mounted
    const aboard=!this.side && f.basin?.journey?.walking?.aboard
    const lifted=!this.side && f.basin?.journey?.harvest?.flight!==undefined
    const speed = lifted ? 0 : aboard ? 149 : flying ? FLIGHT_SPEED
      : controlledSpeed(h) * movementFactor(h) * (f.basin ? travelFactor(h) : 1)
    const length = Math.hypot(cmd.dx, cmd.dy)
    const mag = flying ? length || 1 : Math.max(1, length)
    const vx = cmd.dx / mag * speed, vy = cmd.dy / mag * speed
    const surge = flying ? flightSurge(f,this.previous?.heroes[0]) : undefined
    const snap = snapWalk(h,p,f.visiting,!!flying)
    if (!this.last || f.basin?.onslaught?.frozen || this.locks[this.side] || f.outcome !== null ||
        snap) {
      p.x = h.x
      p.y = h.y
    } else if (f.visiting) {
      this.guestWalk.step(p,h,speed,now,dt,vx,vy,!!flying,surge)
    } else {
      advanceWalk(p,h,step,delay,vx,vy,surge)
    }
    if(f.basin && !flying && !lifted && (aboard || !onFootbridge({...p,act:h.act,slot:h.slot} as Fighter,f.basin.journey?.road)))contain(p,f.basin,this.side)
    const duel = f.size === 0
    const box = bounds(duel)
    const margin = flying || aboard ? 1 : 0
    p.x = clamp(p.x, box.x + margin, box.right - margin)
    p.y = clamp(p.y, box.y + margin, box.bottom - margin)
    // The live overview exposes a clipped window on these same canvases.
    // Keep the controlled body in its centre, without touching saved zoom.
    if (inset) {
      this.scale = clamp(this.width / 1510, .65, 1)
      this.cam.x = p.x
      this.cam.y = p.y
      return
    }
    if(f.basin?.starAge?.street&&streetView.wide&&!sidebar){
      const town=f.basin.starAge
      if(town.network){
        const trip=town.network.trips.find(t=>t.id===networkCamera.trip)
        const district=town.network.towns.find(t=>t.id===networkCamera.town&&t.role!=='seat')
        const subject=trip??district
        if(subject){
          // Keep the outer parapet and the impact point in the overview.
          const circuit=!!town.forts&&!trip
          this.scale=Math.min(this.width/(trip?920:circuit?935:800),this.height/(trip?565:circuit?950:510))*Math.min(this.zoom,circuit?1.02:1.12)
          this.cam.x=subject.x
          this.cam.y=subject.y-(trip?18:circuit?54:33)
          return
        }
      }
      this.scale=town.works?Math.min(this.width/1590,this.height/(town.forts?1160:945))*Math.min(this.zoom,1.07):Math.min(this.width/1320,this.height/736)*this.zoom
      this.cam.x=town.x-(town.works?36:0)
      this.cam.y=town.y-(town.forts?34:town.works?4:20)
      return
    }
    // Equal maximum view area on wide and tall screens.
    const works=f.basin?.firstAge??f.basin?.starAge
    const windowScale = f.basin?.ford ? Math.min(this.width/1360,this.height/770)*this.zoom :
      works ? Math.min(campaignScale(this.width,this.height,this.zoom),this.width/695*this.zoom) :
      duel ? Math.max(this.width/814,this.height/535)*this.zoom : campaignScale(this.width,this.height,this.zoom)
    this.scale = Math.max(
      windowScale,
      this.width / (box.right - box.x + 240),
      this.height / ((box.bottom - box.y) * TILT + 220),
    )
    // Use the same world-to-screen transform for film, aim and clicks. A
    // camera pinned to the fence must still clear a side inspector and the
    // bottom hotbar. The tree line fills the extra space behind the panels.
    const apronSize=apron(duel)
    const horizontal=(px:number)=>this.width/2/this.scale-(duel?96:Math.min(apronSize.x-14,px/this.scale))
    const vertical=(px:number)=>(this.height/2/this.scale-(duel?112*TILT:Math.min(apronSize.y-14,px/this.scale)))/TILT
    const left=horizontal(sidebar ? clamp(this.width*.295,335,446)+76 : clamp(this.width*.22,238,325)+64)
    const right=horizontal(clamp(this.width*.194,210,310)+115)
    const top=vertical(Math.min(274,this.height*.36))
    const bottom=vertical(Math.min(287,this.height*.38))
    // Keep lines of battle and the player in view together on the approach.
    // Keep the two endpoints in view while leading the mammoth. Blend
    // back to the usual follow camera on the road beyond the worksite.
    const framing=works?clamp((420-Math.sqrt(dist2(p,works)))/200,0,f.basin?.starAge?.street ? .4 : .78):0
    const target=this.inspecting??(works&&framing?{
      x:p.x+(works.x-p.x)*framing,
      y:p.y+(works.y+(f.basin?.starAge?.street?-110:f.basin?.starAge?27:48)-p.y)*framing,
    }:f.basin?.ford?{
      x:p.x+clamp((MID.x-p.x)*.87,-this.width*.26/this.scale,this.width*.26/this.scale),
      y:p.y+clamp((MID.y-p.y)*.62,-this.height*.17/this.scale,this.height*.17/this.scale)
    }:p)
    const direct = flying ? .55 : .25
    const x = this.last ? followAxis(this.cam.x,target.x,target===p?p.x-startX:0,dt,direct) : target.x
    const y = this.last ? followAxis(this.cam.y,target.y,target===p?p.y-startY:0,dt,direct) : target.y
    this.cam.x = clamp(x, box.x + left, box.right - right)
    this.cam.y = clamp(y, box.y + top, box.bottom - bottom)
  }

  paint(now: number, cmd: Input, latency: number, reduced: boolean, text: (key: string) => string, visible=true, sidebar=false, inset=false, masks?: readonly DOMRectReadOnly[], command?:Command) {
    const f = this.current
    if (!f) return
    const resolution=f.basin?.starAge?.street?streetQuality(innerWidth,innerHeight).scale:1
    const filter=resolution>(devicePixelRatio||1)?'auto':''
    const surface=this.app.canvas as HTMLCanvasElement
    if(surface.style.imageRendering!==filter)surface.style.imageRendering=filter
    if (this.width !== innerWidth || this.height !== innerHeight || this.app.renderer.resolution!==resolution) this.resize(resolution)
    const prior = this.previous
    const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.06) : 0
    this.zoomAt(now)
    const {time:clock,offset,alpha,rate,remaining} = this.clock.read(now)
    const age = Math.max(0, offset)
    const delay = Math.max(0, Math.min(0.095, latency / 1000) + .005 + offset/1000)
    this.follow(f,cmd,dt,Math.min(dt*rate,remaining/1000),delay,sidebar,inset,now)
    this.last = now
    const free = command?.open ? command.view(dt) : command?.realm?.eye(f,dt)
    const panorama=f.basin?.starAge?.street&&streetView.wide&&!free&&!inset&&!sidebar
    const shake = reduced || free || panorama || f.basin?.onslaught?.frozen ? 0 : this.effects.shake(now) + this.legends.landing(f,now)
    const z = free?.z ?? this.scale
    const eye = free ?? this.cam
    const {ox,oy,residual} = projectOrigin(this.width/2 - eye.x*z + shake, this.height/2 - eye.y*TILT*z + shake*.42, z)
    const heroes = f.heroes.map((h, s) => {
      const before = prior?.heroes[s]
      const pos = s === this.side ? this.predicted : before?.life === h.life && before.slot === h.slot
        ? soldierPosition(h,before,alpha) : h
      const x = pos.x + residual.x, y = pos.y + residual.y
      const mounted = !s && f.basin?.journey?.dragon.mounted
      if (f.visiting && s===this.side && !mounted && h.act==='idle' && h.hp && !h.back && !this.locks[this.side]){
        const moving=!!(cmd.dx||cmd.dy)
        const dir=cmd.aim??(moving?Math.atan2(cmd.dy,cmd.dx):h.dir)
        return {...h,x,y,dir,moving}
      }
      const dir = s === this.side && !mounted && cmd.aim !== null && !isStrike(h.act) && h.act !== 'dash' ? cmd.aim : h.dir
      return { ...h, x, y, dir: this.locks[s as Side]?.dir ?? dir }
    }) as [Fighter, Fighter]
    const other = f.partner, before = prior?.partner
    const match = other && before && before.life===other.life && before.slot===other.slot
    const feet = other?.hp ? soldierPosition(other,match?before:undefined,alpha) : undefined
    const partner = other && feet ? {...other,x:feet.x+residual.x,y:feet.y+residual.y} : undefined
    const walking = this.motion.draw(f,clock,alpha,heroes[0],partner,residual)
    const drawn = reduced ? walking : divingFigures(walking)
    // Share the same projected bodies with the mounted dragon, guidance
    // and map. Keep simulation frames intact for input and combat tells.
    const visual = {...drawn, heroes, partner:partner??other}
    const motions = formationMotions(f,clock*.06,reduced,skyMotions(f,clock*.06,reduced,warMotions(f,clock*.06,reduced)))
    const trial=f.basin?.onslaught
    const guided=trial&&trial.mode!=='full'
    const shade=focusStrength(f)
    if (visible && f.basin && !inset) library.observe(f,this.side,{ox,oy,z,width:this.width,height:this.height})
    this.floor.tint=dusk(f.basin?.event)
    this.floor.scale.set(LAND_SCALE * z)
    const pad=apron(!f.size)
    this.floor.position.set(ox - Math.round(pad.x * z), oy - Math.round(pad.y * z))
    this.districts.update(f,this.side,ox,oy,z,this.width,this.height,reduced)
    this.trade.update(drawn,ox,oy,z,this.width,this.height,clock*.06,reduced)
    const pass=f.basin?.journey?.pass
    const wagon=pass?.road&&homeCart(pass.road,clock*.06-f.tick)
    this.weather.paint(f,ox,oy,z,this.width,this.height,reduced,this.side)
    this.ramparts.update(f.basin,this.side,ox,oy,z,this.width,this.height,f,reduced)
    let count=0
    const landmark=(image:HTMLCanvasElement|Texture,x:number,y:number,size:number,anchor:number,tint=0xffffff,alpha=1,rotation=0)=>{
      let sprite=this.landmarks.children[count++] as Sprite | undefined
      if(!sprite){
        sprite=new Sprite()
        this.landmarks.addChild(sprite)
      }
      sprite.anchor.set(.5,anchor)
      sprite.texture=image instanceof Texture?image:Texture.from(image)
      sprite.texture.source.scaleMode=image instanceof Texture?'linear':'nearest'
      sprite.visible=true
      sprite.position.set(Math.round(x),Math.round(y))
      sprite.scale.set(z*size)
      sprite.tint=tint
      sprite.alpha=alpha
      sprite.rotation=rotation
    }
    if(f.basin?.journey?.road)drawRoadLandmarks(f,this.predicted,ox,oy,z,this.width,this.height,clock*.06,reduced,landmark)
    for(const marker of this.passSites){
      marker.visible=false
      const forge=marker===this.passSites[1]
      const q=forge?pass?.forge:pass?.gate
      if(!q)continue
      const x=ox+q.x*z,y=oy+q.y*z*TILT
      if(x>-150&&x<this.width+150&&y>-80&&y<this.height+200&&visibility(f,this.side,q)){
        marker.texture=Texture.from(passMarker(forge,reduced?0:Math.floor(f.tick/6)%10/10,pass?.tradeOnly))
        marker.texture.source.scaleMode='nearest'
        marker.anchor.set(.5,174/200)
        marker.position.set(Math.round(x),Math.round(y))
        marker.scale.set(z)
        marker.visible=true
      }
    }
    const walker=f.basin?.journey?.walking
    if(walker){
      for(const p of walker.tracks){
        const x=ox+p.x*z,y=oy+p.y*TILT*z
        if(x<-60||x>this.width+60||y<-55||y>this.height+55||!visibility(f,this.side,p))continue
        landmark(footprint(p.dir),x,y,2.35,.5)
      }
      for(const gap of walker.breaches){
        const p={x:MID.x,y:gap.y}
        if(visibility(f,this.side,p)===2)
          landmark(brokenSpan(gap.until?Math.max(0,480-(gap.until-f.tick)*4):f.tick-gap.at,reduced),ox+p.x*z,oy+p.y*TILT*z,2,.5)
      }
    }
    const frontier=f.basin?.frontier
    const flags=fieldStandards(visual)
    const roll=companyRoll(flags.own?.legion),peerRoll=companyRoll(flags.peer?.legion)
    const enemy=this.side===0?enemyRoll(f):undefined
    const afterlife=drawn.basin?.journey?.afterlife
    let banner=0
    if(this.bannerFrame!==f){
      this.bannerFrame=f
      for(const slot of this.banners)slot.town=undefined
    }
    const star=f.basin?.starAge
    const capital=star&&!star.street&&districtMap(star)
    if(frontier)for(const town of frontier.towns){
      const sight=visibility(f,this.side,town)
      if(!sight)continue
      const x=ox+town.x*z,y=oy+town.y*TILT*z
      if(star?.street&&town.id===0)continue
      if(sight===2&&star?.network?.towns.some(t=>t.id===town.id&&t.role!=='seat'))continue
      if(capital&&town.id===0){
        const half=districtWidth*z/2
        if(x>=-half&&x<this.width+half&&y>=-half&&y<this.height+half)
          landmark(capital,x,y+plazaY*z,districtWidth/capital.width,.5)
        continue
      }
      if(x < -350*z || x>this.width+350*z || y < -290*z || y>this.height+290*z)continue
      const still=reduced||sight<2
      if(f.basin?.starAge && town.id===0){
        landmark(starTownArt(f,still),x,y,2,.5)
        continue
      }
      if(sight<2 && town.owner===0 && f.basin?.journey?.realms){
        landmark(townMemory(town),x,y,1,.5)
        continue
      }
      const other=otherTown(town,f.basin?.journey)
      const bannerColors=townBanner(town,f.basin?.journey)
      const oath=sight===2&&!other?townOath(town,f.basin?.journey?.heart?.coronation?.kind,!!f.basin?.journey?.opening):undefined
      const bell=afterlife?.bells.find(b=>b.town===town.id&&(b.known||visibility(f,this.side,town)===2))
      const tint=bell?.state==='black'?0x8995cb:bell?.state==='blight'?0xadd8bc:0xffffff
      landmark(frontierArt(town,f.tick,still,oath,bannerColors),x,y,1,.5,tint)
      // Flags animate on simulation ticks. Camera interpolation only moves
      // the texture, unless the pan puts a different town in this slot.
      const slot=this.banners[banner++]??={paper:canvas(480,484)}
      const g=slot.paper
      if(slot.town!==town.id || slot.still!==still){
        slot.town=town.id
        slot.still=still
        g.clearRect(0,0,480,484)
        g.save()
        g.translate(240,242)
        frontierFlags(g,town,f.tick,still,oath,bannerColors)
        if(town.owner===0 && !other)for(const flag of [flags.own,flags.peer]){
          if(!flag?.legion.towns.includes(town.id))continue
          g.save()
          if(flag.seat===1&&!f.basin?.journey?.realms)g.scale(-1,1)
          legionTown(g,flag.legion,town.rank,f.tick,still,flag.seat)
          g.restore()
        }
        g.restore()
        Texture.from(g.canvas).source.update()
      }
      landmark(g.canvas,x,y,1,.5)
    }
    if (f.basin?.wilderness) for(const [i,p] of wildPlaces(f.basin).entries()){
      if(frontier && (p.kind==='camp'||p.kind==='stockade'))continue
      const state=f.basin.wilderness[i]
      const x=ox+p.x*z, y=oy+p.y*TILT*z
      const tier=wildTier[p.kind], extent=z*(tier>=2?241:115)
      if(!state || x < -extent || x>this.width+extent || y < -extent || y>this.height+extent || !visibility(f,this.side,p))continue
      const spent=state.owner!==-1
      if(tier>=2)landmark(wildGround(p.kind,spent),x,y,tier===4?2.9:2.35,.5)
      const tint=!spent||p.kind==='spring' ? 0xffffff : p.kind==='cache' ? 0xc8bdbb : 0x958b91
      landmark(wildArt(p.kind,spent),x,y,tier===4?2.8:1.92,.75,tint)
    }
    if(afterlife){
      for(const b of afterlife.bells){
        const x=ox+b.x*z,y=oy+b.y*TILT*z
        if(x < -236*z || x>this.width+236*z || y < -232*z || y>this.height+232*z)continue
        const seen=visibility(f,this.side,b)
        if(!seen||(!b.known&&seen!==2))continue
        const blood=seen===2&&b.state==='black'&&!!afterlife.blood
        landmark(necropolis(b,f.tick,reduced||seen<2,blood),x,y,b.town<0&&b.wild!==undefined?1.4:2,.5)
      }
      for(const p of afterlife.graves){
        const x=ox+p.x*z,y=oy+p.y*TILT*z
        if(x < -27*z || x>this.width+27*z || y < -24*z || y>this.height+45*z || sight(f,this.side,p)!==2)continue
        landmark(graveArt(p,reduced?0:f.tick+p.id),x,y,1.55,.75)
      }
    }
    for(let i=count;i<this.landmarks.children.length;i++)this.landmarks.children[i].visible=false
    let props = 0
    const house = (
      at: Vec, name: Parameters<typeof artFor>[0], s: number, scale: number, preview = false, disabled = false,
      localEra?: number, seat?: Side,
    ) => {
      const float = name==='observatory'&&!preview&&!reduced? Math.sin(f.tick/31)*2:0
      const x = ox + at.x * z,
        y = oy + (at.y * TILT+float) * z
      if (x < -108 || y < -80 || x > this.width + 108 || y > this.height + 172) return
      const era = localEra ?? (f.basin && s>=0 ? f.basin.teams[s as Side].era : 0)
      const style = s >= 0 && f.basin ? theme(f.basin.teams[s as Side]) : null
      const legend = s >= 0 ? f.basin?.teams[s as Side].legend?.id : undefined
      const banner = s===0 ? kingdomBanner(f.basin?.journey, seat ?? (preview ? localSeat(f) : 0)) : undefined
      const shared = banner?.shared && (!preview || !!banner.design)
      const key = name + s + '/' + era + (style ?? '') + (legend ?? '') + (banner?.dye.base ?? '') +
        (shared ? 'shared' : '') + flagKey(banner?.design)
      let tex = this.propsArt.get(key)
      if (!tex) {
        tex = artFor(name, s, era, style, legend, banner?.dye, shared, banner?.design)
        this.propsArt.set(key, tex)
      }
      let sprite = this.props.children[props++] as Sprite | undefined
      if (!sprite) {
        sprite = new Sprite()
        sprite.anchor.set(0.5, 77 / 98)
        this.props.addChild(sprite)
      }
      sprite.visible = true
      sprite.texture = tex
      sprite.tint = disabled ? 0xad928b : 0xffffff
      sprite.position.set(Math.round(x), Math.round(y))
      sprite.scale.set(scale * z)
      sprite.alpha = preview ? 0.34 : dist2(this.predicted, at) < 67 ** 2 ? 0.66 : 1
    }
    if (f.basin) {
      for (const s of SIDES) if (hasCamp(f.basin,s) && (f.basin.teams[s].era || f.basin.teams[s].legend)) house(CAMPS[s],'capital',s,1.77)
      for (const [i,v] of f.basin.sites.entries()) {
        const name = v.name === 'wagon' && v.rescue ? 'releasedWagon' : v.name
        if(capital&&name==='keep'&&districtProp(0)){
          landmark(districtProp(0),ox+v.x*z,oy+(v.y*TILT+20)*z,1.05,.75)
          continue
        }
        if(frontier && (name==='ashwick'||name==='bramble'||name==='outpost'))continue
        const owner=f.basin.journey?.realms && v.owner===0 && visibility(f,this.side,v)!==2 ? -1 : v.owner
        const seat=f.partner && owner===0 ? siteSeat(f.basin,i) : undefined
        if (owner !== -1 && (name === 'ashwick' || name === 'bramble' || name === 'outpost')) {
          const rank = settlementRank(v)
          house(v, rank === 4 ? 'citadel' : name, owner, 1.29, false, false, Math.min(3, rank), seat)
        } else house(v, name, owner, name === 'keep' ? 1.62 : 1.29, false, false, undefined, seat)
      }
      // Draw the two short wings behind their armed structure. They share a
      // courtyard, so a wall does not get a podium over the tower's door.
      for (let layer = 0; layer < 2; layer++) {
        for (const [i,b] of f.basin.buildings.entries()) {
          if (b.vacant || b.span !== undefined || (b.kind === 'wall') !== (layer === 0)) continue
          const disabled = !b.hp || b.down > 0
          house(b, buildingArt(b), b.owner, b.kind === 'wall' ? 1.99 : 1.53, false, disabled, undefined,
            f.partner ? postSeat(f.basin,i) : undefined)
          if (disabled) house(b, 'closed', b.owner, 1.53)
          else if (b.scar && b.progress === 1 && b.hp === b.max) house(b, 'scar', b.owner, 1.53)
        }
      }
      const plot = f.basin.teams[this.side].focus
      for(const p of choices(f.basin,this.side)) {
        if (dist2(p,this.predicted)>392**2) continue
        const active=plot && p.target===plot.target && p.action===plot.action && dist2(p,plot)<1
        const k=p.action==='mend' ? f.basin.buildings[p.target]?.kind : BUILDINGS.find(k=>k===p.action)
        if (!k || (!active && ['mend','fort','castle'].includes(p.action))) continue
        if(active && (k==='gate'||(p.action==='mend'&&f.basin.buildings[p.target]?.span!==undefined)))continue
        house(p,k,this.side,active?1.53:.88,true)
        if (active && k==='fort' &&
            !f.basin.buildings.some(b=>!b.vacant&&b.kind==='wall'&&dist2(b,p)<84**2))
          for(const dy of wallOffsets) house({x:p.x,y:p.y+dy},'wall',this.side,1.99,true)
      }
    }
    for (let i = props; i < this.props.children.length; i++) this.props.children[i].visible = false
    let used = 0
    const nextSprite = () => {
      let sprite = this.sprites[used++]
      if (!sprite) {
        sprite = new Sprite()
        this.bodies.addChild(sprite)
        this.sprites.push(sprite)
      }
      sprite.visible = true
      sprite.anchor.set(0.5,0.75)
      sprite.rotation = 0
      return sprite
    }
    // Only bodies reveal the roof above them. Badges, spell effects, and
    // markers still sort in the same pool but cannot create a cutaway.
    const streetActors: Sprite[] | undefined = star?.street ? [] : undefined
    const guardDuty=star?.works?.defense?.guard
    const watches=star?.forts?.towns.map(t=>t.guard)??(guardDuty?[guardDuty]:[])
    const sentries:{body:Sprite;captain:boolean;group:number}[]|undefined=watches.some(g=>g.id)?[]:undefined
    const nextActor = streetActors ? () => {
      const sprite = nextSprite()
      streetActors.push(sprite)
      return sprite
    } : nextSprite
    this.residents.update(drawn,this.side,ox,oy,z,this.width,this.height,reduced,clock,wagon,
      streetActors && lifeDraw(nextActor),streetActors && lifeDraw(nextSprite))
    const ship=f.basin?.journey?.harvest
    if(ship?.mother.hp&&ship.fleet&&sight(f,this.side,ship.mother)===2){
      const pad=nextSprite()
      pad.texture=hangarTexture()
      pad.position.set(Math.round(ox+ship.mother.x*z),Math.round(oy+ship.mother.y*z*TILT))
      pad.scale.set(z)
      pad.alpha=1
      pad.tint=0xffffff
    }
    this.hitArt.begin(now)
    if(!reduced && f.basin)this.hitArt.fallen(now,ox,oy,z,c=>{
      const body=nextSprite()
      body.texture=this.figures((c.mob??c.troop)!,c.mob?0:1,false,'recoil',!!c.mob,false,
        c.mob?-1:f.basin!.teams[1].era,c.mob?undefined:f.basin!.teams[1])
      return body
    })
    const mode = f.basin?.journey?.realms?.mode
    const journey=f.basin?.journey, allyWorn=journey?.partnerWorn
    const blue=f.basin?.teams[0]
    const allyAttire=partner && blue && journey && allyWorn ? {
      ...blue, mastery:journey.partnerMastery??0,
      plan:{...blue.plan, armor:allyWorn.armor?armors[allyWorn.armor]:journey.hoard.original.armor},
    } : undefined
    const held=relicBearers(f,visual)
    const original = this.battlefieldView === 'original'
    const crowd = !original && !guided && !free && f.basin
      ? allyOpacity(heroes[this.side],mode==='war'?partnerSeat(f):undefined) : undefined
    const show = (
      at: Vec,
      s: Side,
      hero: boolean,
      state: Pose,
      dir: number,
      flash: boolean,
      faded = false,
      axe = false,
      local = false,
      gear?: Parameters<World['figures']>[0],
      wild = false,
      guard = false,
      hitId?:number,
      frame=0,
      motion?:WarMotion,
      dye:CompanyDye | undefined = local && f.partner ? at===partner ? partnerSeat(f) : localSeat(f) : undefined,
      undying=false,
    ) => {
      const x = ox + at.x * z,
        y = oy + at.y * z * TILT
      const queen = wild && gear==='drake' && 'id' in at && typeof at.id==='number' && matriarch(at.id)
      const size = queen ? 1.94 : figureScale(gear,!f.size)
      const footman=star?.street&&(wild||s===1)&&(hero||streetFootman(gear))
      const unitScale = z * (footman?streetFootScale:size)
      const extent = 36*unitScale
      if (x < -extent || y < -extent || x > this.width + extent || y > this.height + 54*unitScale) return
      const sprite = nextActor()
      const loan=held?.byBody.get(at)
      if(loan?.aim!==undefined){
        dir=loan.aim
        state=loan.released?(loan.weapon==='glacier'?'follow':'cut'):'lift'
      }
      const look = hero ? (at === partner ? partner?.look : heroes[s].look) : undefined
      const body = gear ?? (look !== undefined ? 'sword' : undefined)
      const royal=hero&&local&&capital&&star&&starFigure(star,heroes[s],dir,f.tick,reduced)
      const retainer=!hero&&!wild&&!s&&capital&&starSoldier(gear)
      const street=star?.street&&!s&&!wild?streetCostume(star,hero,gear,state,dir,f.tick,reduced,
        hero?!!heroes[s].moving:state==='walk'||state==='stride'||state==='sprint'):undefined
      sprite.texture = street?.texture||royal||retainer|| (body
        ? this.figures(body, s, hero, state, wild, local, wild ? -1 : f.basin?.teams[s].era ?? 0,
          wild || dye==='neutral' ? undefined : at===partner ? allyAttire : f.basin?.teams[s],
          hero && local ? at===partner ? allyWorn : journey?.hoard.worn : loan, frame, dye, look,
          hero||loan?weaponPitch(state,dir):0,undying,
          wild&&'cityGuard' in at&&typeof at.cityGuard==='number'?frontier?.towns[at.cityGuard]?.city?.kind:undefined)
        : this.atlas(s, hero, state, flash, axe, local))
      // A red hit tint turns yellow uniforms orange. A neutral flash keeps
      // both companies recognisable in melee.
      sprite.tint = flash && body ? typeof dye==='number'||dye==='shared' ? 0xc4c4c4 : 0xff9891 : queen ? 0xe593ff : 0xffffff
      sprite.position.set(Math.round(x), Math.round(y))
      sprite.scale.set((Math.cos(dir) < 0 ? -1 : 1) * unitScale, unitScale)
      if(street)sprite.scale.set(z*streetUnits*street.scale)
      const costume=royal||retainer
      if(costume){
        const scale=z*(royal?64:41)/costume.height
        sprite.scale.set(Math.cos(dir)<0?-scale:scale,scale)
        sprite.y-=(royal?13:9)*z
        if(!reduced){
          if(frame%2||state==='stride')sprite.y-=1.25*z
          if(state==='cut'||state==='bash'||state==='lift'){
            const lunge=(state==='lift'?-3:6)*z
            sprite.x+=lunge*Math.cos(dir)
            sprite.y+=lunge*Math.sin(dir)*TILT
          }
        }
      }
      sprite.alpha = faded ? (local ? 0.9 : 0.6) : 1
      if(guided&&!hero&&!local){
        const d=Math.hypot(at.x-f.heroes[this.side].x,at.y-f.heroes[this.side].y)
        sprite.alpha*=d<58?.44-.06*shade:d<128?.88-.23*shade:1-.10*shade
      } else if (crowd && !hero && !local && !wild && s===this.side) {
        const wing = gear==='dragon' || gear==='mountedDragon'
        const alpha = crowd(at,dye,(wing?25:11)*size,(wing?42:30)*size,motion?.lift)
        sprite.alpha = flash ? Math.max(.65,alpha) : alpha
      }
      if(hitId!==undefined)this.hitArt.recoil(hitId,sprite,z,now,reduced)
      if(motion){
        sprite.y-=(motion.lift??0)*z
        sprite.rotation+=motion.tilt??0
        sprite.alpha*=motion.fade??1
      }
      if(hero && !reduced && f.basin)bodyMotion(at === partner ? partner : heroes[s],sprite,z,Math.min(age/1000,.032))
      if (guard && !panorama) {
        const badge = nextSprite()
        badge.texture = typeof dye === 'number' ? this.companyBadges[dye] : this.badges[s]
        badge.tint = 0xffffff
        badge.alpha = sprite.alpha
        badge.position.set(Math.round(x - 12 * sprite.scale.x), Math.round(y - 13 * unitScale))
        badge.scale.set(unitScale)
      }
      return sprite
    }
    const majors:(()=>void)[]=[]
    this.enemyFeet.length = 0
    const guildSlots=new Set<number>()
    // Sample only the packed ranks on the plaza. Out on the paths and in
    // the fields each soldier should remain visible, even beside the ruler.
    const onParade:Vec[]=[heroes[this.side]]
    for(const k of f.basin?.journey?.diaspora?.members??[])
      if(k.soldier!==undefined && k.side!==undefined)guildSlots.add(soldierId(k.side,k.soldier))
    const captiveSlots=new Set<number>()
    for(const m of f.basin?.journey?.harvest?.machines??[])
      if(m.role==='cage' && m.prisoner?.slot!==undefined)captiveSlots.add(m.prisoner.slot)
    // Sort only drawing references by interpolated feet. Simulation slots
    // still identify targets, attack tells, attached equipment and hit effects.
    const ranks: ({ y:number; s:Side; i:number; badge:boolean } | { y:number; mob:Mob })[]=[]
    for (const s of SIDES) {
      // Sample guard emblems by roster order, independent of the camera
      // and depth order. A lone guard always keeps theirs.
      const guards: Vec[] = []
      const t = this.tents[s]
      t.visible = !!f.size && hasCamp(f.basin, s) && !f.basin?.teams[s].era && !f.basin?.teams[s].legend
      t.scale.set(z * 1.6)
      t.position.set(ox + CAMPS[s].x * z, oy + CAMPS[s].y * TILT * z)
      for (let i = 0; i < f.armies[s].length; i++) {
        const u = f.armies[s][i]
        if(!s&&captiveSlots.has(i))continue
        if (!u.hp) continue
        const p = drawn.armies[s][i]
        if (f.soloGrowth && s !== this.side) {
          const motion = motions?.get(soldierId(s,i))
          this.enemyFeet[i] = motion?.lift ? {x:p.x,y:p.y-motion.lift/TILT} : p
        }
        if(guildSlots.has(soldierId(s,i)))continue
        // Keep nearby offscreen guards in the badge selection as we pan.
        const x=ox+p.x*z,y=oy+p.y*z*TILT,pad=180*z
        if (x < -pad || y < -pad || x>this.width+pad || y>this.height+pad) continue
        if(panorama&&star&&s===this.side&&!u.swing&&!watches.some(g=>g.slots.includes(i))&&dist2(p,star)<165**2){
          if(onParade.some(other=>dist2(p,other)<44**2))continue
          onParade.push(p)
        }
        const badge=!!u.guard && (original || !guards.some(v=>dist2(v,p)<65**2))
        if(badge)guards.push(p)
        ranks.push({y:p.y,s,i,badge})
      }
    }
    const militia=drawn.basin?.journey?.militia
    const creatures=drawn.basin?.creatures??[]
    const actors=militia||afterlife?[...creatures,...(militia??[]),...(afterlife?.allies??[])]:creatures
    // Before the readability pass, armies painted in roster order and
    // town militia painted later, alongside the other local actors.
    if(!original){
      for(const m of actors){
        // Summons sort with their comrades instead of painting a second
        // army over every hostile monster and its attack animation.
        if(m.hp && (m.undead?.ally || (frontier && m.militia && (!m.militia.friendly || sight(f,0,m)===2))))
          ranks.push({y:m.y,mob:m})
      }
      ranks.sort((a,b)=>a.y-b.y)
    }
    const showDead=(m:Mob)=>{
      if(!m.undead)return
      const x=ox+m.x*z,y=oy+m.y*TILT*z
      if(x < -128*z || x>this.width+128*z || y < -65*z || y>this.height+161*z || sight(f,this.side,m)!==2)return
      const d=m.undead,k=d.role,big=k==='giant'||k==='dragon'
      const size=deadScale(k)*(star?.street&&k==='revenant'?streetPersonHeight/deadSilhouette[k][1]:1)
      const loan=held?.byBody.get(m)
      const direction=loan?.aim??(d.moving?strideHeading(m)??m.dir:m.dir)
      const pose:Pose=loan?.aim===undefined?'idle':loan.released?(loan.weapon==='glacier'?'follow':'cut'):'lift'
      const body=nextActor()
      const art=deadFigure(k,clock*.06,d,m.id*7,reduced,loan&&{
        id:loan.weapon,pose,pitch:weaponPitch(pose,direction),
      },!!f.partner)
      body.texture=Texture.from(art)
      body.texture.source.scaleMode='nearest'
      const lift=reduced?1:clamp((clock*.06-d.born+4)/19,.2,1)
      body.position.set(Math.round(x),Math.round(y+(1-lift)*12*z))
      body.scale.set((Math.cos(direction)<0?-1:1)*z*size,z*size)
      const opacity=d.ally&&crowd ? crowd(m,d.captain,...deadSilhouette[k]) :
        big&&Math.abs(m.x-this.predicted.x)<65&&this.predicted.y>m.y-125&&this.predicted.y<m.y+5?.64:1
      body.alpha=lift*(d.ally&&m.hit>.12?Math.max(.65,opacity):opacity)
      body.tint=m.hit>.12?f.partner&&d.ally?0xc4c4c4:0xff998e:0xffffff
      if(!d.ally)this.hitArt.recoil(-1-m.id,body,z,now,reduced)
    }
    const showMilitia=(m:Mob)=>{
      if(!m.militia || !frontier)return
      const {town,slot,friendly}=m.militia
      const role=localTroop(frontier.towns[town],slot)
      const moving=this.motion.walking(m.id,f.tick)??true
      const motion=motions?.get(-2-m.id)
      const frame=gait(role,m.id,clock,moving,reduced)
      const pose=motion?.pose ?? (m.hit>.09?'cut':!moving||reduced?'idle':frame<4?'walk':'stride')
      show(m,friendly?0:1,false,pose,m.dir,m.hit>.12,false,false,false,role,false,false,
        friendly?undefined:-1-m.id,frame,motion,
        militiaDye(f,m.militia))
    }
    for (const rank of ranks) {
      if ('mob' in rank) {
        if(rank.mob.undead)showDead(rank.mob)
        else showMilitia(rank.mob)
      } else {
        const {s,i}=rank
        const u=f.armies[s][i]
        const p=drawn.armies[s][i]
        const motion=motions?.get(soldierId(s,i))
        const casting = f.basin?.zones.find(q => q.owner === s && q.source === i && !(q.player && q.kind === 'shell'))
        const raised = i === f.chops[s]?.slot
        const figure = u.kind ?? (carriesAxe(i) ? 'axe' : 'warrior')
        const frame = gait(figure,i+s*13,clock,!!u.moving,reduced)
        const action = motion?.pose ?? (raised ? 'lift' : casting && castPose(casting))
        const state:Pose = action ?? troopPose(u.swing,!!u.moving&&!reduced,frame)
        const facing = !action&&!u.swing&&u.moving?strideHeading(p)??u.dir:u.dir
        const tech = f.basin?.teams[s]
        const mounted = mountedDragon(u.kind,i,tech)
        const faded = original && !action && dist2(p,this.predicted)<36**2
        const dye = soldierDye(f,s,i)
        const undying = isUndying(f,s,i)
        if(tech?.major===i){
          // Keep both majors above common ranks, below the two players.
          const pose=tech.majorState.mode==='exposed'?'recoil':state
          majors.push(()=>show(p,s,false,pose,facing,u.hurt>.07,
             faded,false,false,mounted?'mountedDragon':u.kind,false,u.guard,undefined,frame,undefined,dye,undying))
          continue
        }
        const body=show(
          p,
          s,
          false,
          state,
          facing,
          u.hurt > 0.07,
          faded,
          carriesAxe(i),
          false,
          mounted ? 'mountedDragon' : figure,
          false,
          rank.badge,
          s===1?i:undefined,
          frame,motion,dye,undying,
        )
        if(s===0&&body&&sentries&&u.hp>0&&u.group){
          const g=watches.find(g=>g.id===u.group&&g.slots.includes(i))
          if(g)sentries.push({body,captain:!!g.captain&&g.slots[0]===i,group:g.id})
        }
        const peer=flags.peer&&dye===flags.peer.seat
        const legion=(peer?flags.peer:flags.own)?.legion
        const roster=peer?peerRoll:roll
        const regiment=s===0?roster?.get(i):undefined
        const mark=s===1?enemy?.get(i):undefined
        let insignia:Texture|undefined
        if(s===0 && legion && body && (i===legion.captain || (roster?regiment:legion.members.includes(i)))){
          insignia=legionKit(legion,i,figure,state,regiment,typeof dye==='number'?dye:undefined)
        }else if(body&&mark)insignia=enemyKit(mark,figure,state)
        if(body&&insignia){
          const kit=nextSprite()
          kit.texture=insignia
          kit.tint=body.tint
          kit.alpha=body.alpha
          kit.rotation=body.rotation
          kit.scale.copyFrom(body.scale)
          const bend=state==='cut'||state==='bash'?2:state==='recoil'?-2:state==='sprint'?1:0
          const bob=state==='guard'||state==='recoil'?1:state==='lift'||(u.moving && frame%4===2)?-1:0
          kit.position.set(Math.round(body.x+bend*body.scale.x),Math.round(body.y+bob*body.scale.y))
        }
      }
    }
    if (drawn.basin) {
      const mountain=frontier?.horde?.mountain
      const beast=mountain===undefined?undefined:drawn.basin.creatures.find(m=>m.id===mountain && m.hp)
      if(beast){
        const body=nextSprite()
        const casting=drawn.basin.zones.some(q=>q.source===-beast.id-2 && q.left<.62)
        body.texture=walkingCity(f.tick,casting,reduced)
        body.position.set(Math.round(ox+beast.x*z),Math.round(oy+beast.y*TILT*z))
        body.scale.set((Math.cos(beast.dir)<0?-1:1)*z*2.27,z*2.27)
        body.alpha=Math.abs(beast.x-this.predicted.x)<82&&this.predicted.y<beast.y&&this.predicted.y>beast.y-170?.58:1
        body.tint=beast.hit>.11?0xff9980:0xffffff
      }
      for (const m of actors) {
        if (!m.hp || m.hybrid || m.divinity || m.hardware || m.citadel || m.id===mountain || m.id===drawn.basin.journey?.regalia.mob || m.id===drawn.basin.journey?.dragon.mother) continue
        if(m.militia && frontier){
          if(original && (!m.militia.friendly || sight(f,0,m)===2))showMilitia(m)
          continue
        }
        if(m.undead){
          if(original || !m.undead.ally)showDead(m)
          continue
        }
        const casting = drawn.basin.zones.find((q) => q.source === -m.id - 2)
        const giant=m.kind==='colossus'
        const moving = this.motion.walking(m.id,f.tick) ?? true
        const motion = motions?.get(-2-m.id)
        const drummer = m.id===frontier?.horde?.drum ||
          (drawn.basin.journey && m.kind==='invader' && m.id>=WILD_ID && m.id%5===4)
        const frame = drummer && !reduced ? motion?.beat ?? Math.floor((f.tick%54)*8/54) : gait(m.kind,m.id,clock,moving,reduced)
        const state:Pose = (m.citySwing!==undefined?'lift':undefined) ?? motion?.pose ?? (casting && castPose(casting)) ??
          (!giant && m.hit>.09 ? 'cut' : !giant && m.hit>0 ? 'follow'
            : !moving || reduced ? 'idle' : frame<4 ? 'walk' : 'stride')
        show(
          m,
          0,
          false,
          state,
          m.dir,
          m.hit > 0.12,
          giant ? Math.abs(m.x-this.predicted.x)<58 && this.predicted.y>=m.y-145 && this.predicted.y<m.y+12 : dist2(m,this.predicted)<36**2,
          false,
          false,
          drummer ? 'warDrummer' : m.kind==='raider' && raiderBow(m.id) ? 'raiderBow' : m.kind,
          true,
          false,
          -1-m.id,
          frame,motion,
        )
      }
    }
    for(const draw of majors)draw()
    const marshal=!this.side&&visibleMarshal(f,visual)
    if(marshal){
      const rider=marshal.rider, moving=rider.moving&&!reduced
      const frame=gait('cavalry',0,clock,moving,reduced)
      const body=show(rider,1,false,troopPose(0,moving,frame),rider.left?Math.PI:0,false,
        dist2(rider,this.predicted)<36**2,false,false,'cavalry',false,false,undefined,frame)
      if(body){
        const kit=nextSprite()
        kit.texture=marshalKit(frame)
        kit.tint=body.tint
        kit.alpha=body.alpha
        kit.scale.copyFrom(body.scale)
        const bob=moving?Math.round(-Math.sin(frame*Math.PI/2)):Number(frame>=5)
        kit.position.set(body.x,Math.round(body.y+bob*body.scale.y))
      }
    }
    if (partner?.hp && !journey?.walking?.partnerAboard && !journey?.dragon.partnerMounted) {
      show(partner, 0, !partner.back, commanderPose(partner, clock), partner.dir, partner.hurt > .09,
        partner.invuln > 0 && partner.act !== 'dash', carriesAxe(partner.slot), true,
        partner.kind ?? (partner.back ? carriesAxe(partner.slot) ? 'axe' : 'warrior' : partner.weapon))
    }
    for (const s of [foe(this.side), this.side]) {
      const h = heroes[s]
      const lock = this.locks[s]
      const state = lock ? lock.state === 'preparing' ? 'lift' : 'recoil' :
        h.act==='idle'&&h.order==='charge'&&h.orderTick&&f.tick-h.orderTick<27?'lift':commanderPose(h, clock)
      if (h.hp && !(s===0 && (f.basin?.journey?.dragon.mounted || f.basin?.journey?.walking?.aboard)))
        show(
          h,
          s,
          !h.back,
          state,
          h.dir,
          h.hurt > 0.09,
          h.invuln > 0 && h.act !== 'dash',
          carriesAxe(h.slot),
          s === this.side,
          h.kind ?? (h.back ? carriesAxe(h.slot) ? 'axe' : 'warrior' : h.weapon),
          false,false,undefined,
          h.back ? gait(h.kind ?? 'warrior',h.slot,clock,!!h.moving,reduced) : 0,
          motions?.get(-1000001-s),
        )
    }
    this.networkArt?.hide()
    if(star && streetActors){
      this.bodies.sortableChildren=true
      for(let i=0;i<used;i++)this.sprites[i].zIndex=streetDepth(this.sprites[i].y)+3000
      if(star.network){
        if(!this.networkArt){
          this.networkArt=new NetworkArt()
          this.app.stage.addChildAt(this.networkArt.rear,this.app.stage.getChildIndex(this.trade))
          this.app.stage.addChildAt(this.networkArt.floors,this.app.stage.getChildIndex(this.ramparts))
        }
        this.networkArt.draw(nextSprite,streetActors,f,this.side,ox,oy,z,this.width,this.height,reduced)
      }
      if(!this.moon){
        this.moon=new Moonwell()
        this.app.stage.addChildAt(this.moon.floor,this.app.stage.getChildIndex(this.residents))
      }
      const sieger=star.works?.sieger
      const giant=sieger===undefined?undefined:creatures.find(m=>m.id===sieger)
      this.moon.draw(nextSprite,star,streetActors,ox,oy,z,f.tick,reduced,this.width,this.height,giant?giant.hp/giant.max:0,creatures)
      // Pin badges only to rendered soldiers, never to their intended post.
      if(sentries)for(const {body,captain,group} of sentries){
        const leader=sentries.find(p=>p.group===group&&p.captain)?.body
        const pin=nextSprite()
        pin.texture=watchBadge(captain)
        pin.tint=0xffffff
        pin.alpha=1
        pin.anchor.set(.5,1)
        pin.scale.set(Math.max(.55,z*streetUnits*(captain?.65:.41)))
        // When two guards fire shoulder to shoulder, keep the small shield
        // clear of the captain's gold wings without moving either soldier.
        let x=body.x
        const room=14*z*streetUnits
        if(!captain&&leader&&Math.abs(body.y-leader.y)<room&&Math.abs(x-leader.x)<room){
          const side=x<leader.x?-1:1
          x+=side*Math.min(room*.55,room-Math.abs(x-leader.x))
        }
        pin.position.set(Math.round(x),Math.round(body.y-(streetPersonHeight+4)*z))
        pin.zIndex=this.height+3010
      }
    }else if(this.moon)this.moon.floor.visible=false
    for (let i = used; i < this.sprites.length; i++) this.sprites[i].visible = false
    this.figures.flush()
    this.app.render()
    if(panorama){
      // Leave the council and construction controls live, without floating
      // resource notices, unit nameplates or command marks over the town.
      const g=this.overlay
      g.save()
      g.resetTransform()
      g.clearRect(0,0,g.canvas.width,g.canvas.height)
      g.restore()
      this.shroud.draw(g,f,this.side,ox,oy,z,this.dpr)
      return
    }
    const focus=trial?.focus||trial?.mode==='simple'
    if(command && !inset){
      const labels=beginFieldLabels(this.overlay,masks,original)
      if(!original)for(const h of partner?[...heroes,partner]:heroes)if(h.hp){
        const x=ox+h.x*z,y=oy+h.y*TILT*z
        const half=Math.max(38,26*z)
        labels.push({left:x-half,right:x+half,top:y-54*z-22,bottom:y+20*z})
      }
    }
    const fieldArt=()=>{
      if(!command)return
      this.overlay.save()
      this.overlay.setTransform(this.dpr,0,0,this.dpr,0,0)
      if(focus)this.overlay.globalAlpha=.48
      drawStorm(this.overlay,f,this.side,ox,oy,z,reduced)
      if(!focus)this.hitArt.draw(this.overlay,now,ox,oy,z,reduced)
      if(drawn.basin?.journey?.walking){
        const g=this.overlay
        g.save()
        g.translate(ox,oy)
        g.scale(z,z)
        g.imageSmoothingEnabled=false
        if(drawn.basin.journey.road)crossingPaint(g,drawn,clock*.06,reduced)
        if(drawn.basin.journey.wealth)wealthPaint(g,drawn,clock*.06,reduced)
        refugePaint(g,drawn,reduced)
        walkingPaint(g,drawn,z,clock*.06,reduced)
        if(drawn.basin.journey.harvest)harvestPaint(g,drawn,z,clock*.06,reduced)
        if(drawn.basin.journey.forgotten)forgottenPaint(g,drawn,z,clock*.06,reduced)
        if(drawn.basin.journey.diaspora)diasporaPaint(g,visual,z,clock*.06,reduced,crowd)
        if(drawn.basin.journey.heart)heartPaint(g,drawn,clock*.06,reduced)
        if(drawn.basin.journey.history)chronicleArt(g,drawn,clock*.06,reduced)
        if(drawn.basin.journey.wanderers)travelersArt(g,drawn,clock*.06,reduced)
        if(drawn.basin.journey.relic)relicArt(g,drawn,clock*.06,reduced,held)
        if(drawn.basin.firstAge)paintFirstAge(g,drawn,z,reduced)
        if(drawn.basin.starAge){
          if(capital)districtFX(g,drawn,z,reduced)
          else if(!star?.street)paintStarTown(g,drawn,z,reduced)
          paintStarTrail(g,drawn,z,reduced)
        }
        g.restore()
      }
      if(afterlife)unlivingFX(this.overlay,drawn,this.side,heroes[0],ox,oy,z,clock*.06,reduced)
      if(!this.side&&flags.own?.legion.memorials?.length)
        drawMemorials(this.overlay,visual,ox,oy,z,reduced,!inset&&!free)
      if(enemy?.size)enemyStandards(this.overlay,f,p=>({x:ox+p.x*z,y:oy+p.y*TILT*z}),z,clock*.06,reduced,
        visual,slot=>motions?.get(soldierId(1,slot))?.lift)
      for(const flag of [flags.own,flags.peer]){
        if(!flag)continue
        // Keep the enemy's casting pose visible behind our own colours.
        const {bearer,legion}=flag
        this.overlay.save()
        if(afterlife&&bearer&&!legion.fallen&&drawn.basin!.creatures.some(m=>
          m.hp&&m.undead&&m.undead.role!=='ghoul'&&m.undead.role!=='revenant'&&
          Math.abs(m.x-bearer.x+34)<47&&Math.abs(m.y-bearer.y+15)<56))this.overlay.globalAlpha=.36
        legionFX(this.overlay,visual,flag,p=>({x:ox+p.x*z,y:oy+p.y*TILT*z}),z,clock*.06,reduced,
          slot=>motions?.get(slot)?.lift,!!command?.realm?.watch.subject)
        this.overlay.restore()
      }
      if(f.basin?.journey)this.legends.draw(this.overlay,visual,p=>({x:ox+p.x*z,y:oy+p.y*TILT*z}),z,now,reduced)
      if(!inset&&!free){
        if(original && pass?.forge)tradeLabels(this.overlay,visual,this.side,ox,oy,z,wagon)
        if(!original && marshal)marshalLabel(this.overlay,marshal,ox,oy,z)
        if(!this.side)convoyLabels(this.overlay,visual,ox,oy,z)
        if(original && marshal)marshalLabel(this.overlay,marshal,ox,oy,z)
        const officer=!this.side&&visibleOfficer(f,visual)
        if(officer)marshalLabel(this.overlay,officer,ox,oy,z)
        if(!original && pass?.forge)tradeLabels(this.overlay,visual,this.side,ox,oy,z,wagon)
      }
      this.overlay.restore()
    }
    this.effects.draw(now, drawn, this.side, heroes, z, ox, oy, this.dpr, this.width, this.height, reduced, text, this.locks, sidebar, this.inspecting, inset || !!free, masks, this.enemyFeet, motions,guided?fieldArt:undefined,original)
    if(!guided)fieldArt()
    this.shroud.draw(this.overlay,f,this.side,ox,oy,z,this.dpr)
    const localHero = heroes[this.side]
    if (!inset && (localHero.lastDeath || (partner && !free))) {
      this.overlay.save()
      this.overlay.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      const pointer = partner && !free ? partnerMark(this.overlay, partner, heroes[0], ox, oy, z,
        this.width, this.height, masks, journey?.walking?.partnerAboard, mode, partnerSeat(f), journey?.dragon.partnerMounted) : undefined
      if (localHero.lastDeath) deathMark(this.overlay, localHero, ox, oy, z, this.width, this.height, masks, !!free, pointer)
      this.overlay.restore()
    }
    if(command && !inset) {
      this.overlay.save()
      this.overlay.setTransform(this.dpr,0,0,this.dpr,0,0)
      command.draw(this.overlay,visual,ox,oy,z,now,reduced,clock*.06,original)
      command.realm?.draw(this.overlay,visual,ox,oy,z,this.floor.texture.source.resource,reduced)
      finishFieldLabels(this.overlay)
      command.paths?.map(visual,this.floor.texture.source.resource)
      this.overlay.restore()
      command.front?.draw(visual,this.floor.texture.source.resource,this.figures,this.shroud,reduced,clock)
    }
  }
}
