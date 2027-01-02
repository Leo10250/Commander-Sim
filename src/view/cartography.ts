import { mapDeathPin, deathColor, deathLabel } from './deathMark'
import { markAlarm } from './fieldReports'
import { stormHit, stormMap } from './stormArt'
import { type BasinView, type Destination, type Site } from '../game/content'
import type { FlagDesign } from '../game/flagDesign'
import { kinColor } from './kinNames'
import { godColor } from './godNames'
import { visibility } from '../game/vision'
import { rivalSighting, siegeCaptain } from './initiativeFront'
import { settlementRank } from '../game/kingdom'
import { huntingFrom, wildPlaces } from '../game/wilderness'
import { wildAt, wildMarks, rankedName, riskColor } from './wildGuide'
import { watchfires } from '../game/beacons'
import { mapFog, chartFire, lit, fireMarks } from './mapFog'
import { type MissionPreview } from '../game/mission'
import { BANK, FROST, PIERS, fortification, hasCamp, producer } from '../game/map'
import { onRoad } from '../game/ironConvoy'
import { cityAlert, knownTown } from './citySigns'
import { raidSites } from '../game/captainRaid'
import type { RivalSource } from '../game/rivalEconomy'
import {
  CAMPS,
  FIELD,
  MID,
  SIDES,
  TILT,
  clamp,
  dist2,
  foe,
  type Frame,
  type Side,
  type Vec,
} from '../game/model'
import { edgeOf, solid } from '../game/rampart'
import { type RouteChoice } from '../game/routes'
import { t } from '../i18n'
import { fieldName } from './expedition'
import { councilTown, otherSiteColor, otherTown, townName, townOwner } from './frontierText'
import { targetCorners } from './targetMarks'
import { crownPin, squadSeat } from './standards'
import { flagKey, playerPennant } from './townFlags'
import { alliedZone, kingdomFlag, localSeat, partnerSeat, playerColor, postSeat, siteSeat, townSeat } from './playerColors'
import { armyColor, armyPips, cartPins, chartPartner, chartTownColor, cityAnchor, enemyMapColor, heroPin, mapText, otherPin } from './mapPlayers'
import { say, siteName } from './insight'
import { illustration } from './scenery'
import { LAND_SCALE, apron, terrain } from './terrain'
import { sectors } from './territory'
import { raidAmber, raidHit, raidMarks, raidRed } from './raidMap'
import { reinforcementMarks } from './reinforcementMap'
import { bearsSeal, raidAction, raidingCaptain, vigilCaption, vigilObjective, vigilPin } from './roadVigilArt'
import { rivalBadge, rivalCaption } from './rivalArt'
import { convoyPin, convoyRoute } from './convoyArt'
import { marshalPin, visibleMarshal } from './marshalArt'
import { cargo } from './convoyIntel'

const ink = '#091829',
  gold = '#ffdb72',
  cyan = '#75fff0'
const paint = (s: number, seat?: Side) =>
  seat !== undefined ? playerColor(seat).base : s === -1 ? '#f4e2b8' : s === 0 ? '#70caff' : enemyMapColor

// Both maps use the same public road record. These are potential ambush
// sites, never a pin on the rival captain's unobserved post.
export function rematchMarks(g:CanvasRenderingContext2D,f:Frame,project:(p:Vec)=>Vec){
  const sites:{point:Vec;label:string;color:string}[]=[]
  const rival=f.basin?.journey?.conquest?.rival
  if(!rival||rival.raid||f.outcome!==null)return sites
  for(const c of rival.convoys??[]){
    if(!c.known||!onRoad(c))continue
    const plan=raidSites(rival,c)
    if(!plan)continue
    const bend=project(plan.crossing?.point??c)
    for(const point of [plan.crossing?.point,plan.downstream?.point]){
      if(!point||sites.some(s=>dist2(s.point,point)<1))continue
      const old=point===plan.crossing?.point, color=old?gold:cyan
      const {x,y}=project(point)
      sites.push({point,color,label:old?say('Old bend','旧弯道'):say('Downstream','下游')})
      g.save()
      g.translate(x,y)
      g.setLineDash([])
      g.beginPath()
      if(old){
        g.moveTo(-5,-5);g.lineTo(5,5)
        g.moveTo(-5,5);g.lineTo(5,-5)
      }else{
        g.rotate(Math.atan2(y-bend.y,x-bend.x))
        for(const dx of [-6,1]){
          g.moveTo(dx,-5);g.lineTo(dx+5,0);g.lineTo(dx,5)
        }
      }
      g.lineWidth=7;g.strokeStyle=ink;g.stroke()
      g.lineWidth=3;g.strokeStyle=color;g.stroke()
      g.restore()
    }
  }
  return sites
}

// Mark the two assignments with distinct shapes. The plan uses surveyed
// town centers, never a hidden gate, defender or enemy marching order.
export function diversionMarks(g:CanvasRenderingContext2D,f:Frame,project:(p:Vec)=>Vec){
  const marks:{point:Vec;label:string;color:string}[]=[]
  const v=f.basin,plan=v?.journey?.conquest?.rival?.siege
  const captain=siegeCaptain(f)
  if(!plan || f.outcome!==null || (!captain && (!plan.trial || plan.last)))return marks
  const objective=captain?.town??plan.target
  const distraction=plan.diversion??captain?.diversion
  for(const id of [distraction,objective]){
    const town=id===undefined?undefined:v?.frontier?.towns[id]
    if(!town || !visibility(f,0,town) || marks.some(m=>m.point===town))continue
    const you=id===distraction, color=you?gold:cyan
    marks.push({point:town,label:(you?say('You','你'):plan.name)+' · '+townName(town),color})
    const {x,y}=project(town)
    g.save()
    g.translate(x,y)
    g.setLineDash([])
    g.beginPath()
    if(you)g.arc(0,0,14,0,Math.PI*2)
    else for(const dx of [-1,1])for(const dy of [-1,1]){
      g.moveTo(dx*6,dy*13);g.lineTo(dx*13,dy*13);g.lineTo(dx*13,dy*6)
    }
    g.lineWidth=5;g.strokeStyle=ink;g.stroke()
    g.lineWidth=2;g.strokeStyle=color;g.stroke()
    g.restore()
  }
  if(captain && visibility(f,0,captain.point)===2 &&
      marks.every(m=>dist2(project(m.point),project(captain.point))>38**2)){
    const {x,y}=project(captain.point)
    g.save()
    g.translate(x,y)
    g.fillStyle=ink;g.fillRect(-3,-17,6,20);g.fillRect(-3,-17,18,12)
    g.fillStyle=cyan;g.fillRect(-1,-15,2,16);g.fillRect(-1,-15,14,8)
    g.restore()
    marks.push({point:captain.point,label:captain.name+' · '+captain.left+'/'+captain.sent,color:cyan})
  }
  return marks
}

// A sentry can lock an otherwise quiet flag. Reserve hatching for a
// claim in progress, an enemy assault, or troops contesting the sentry.
const disputed = (p: Site) => p.progress > 0 || (p.contested && (!p.guarded || !!p.inside?.some(Boolean)))
export type MapPoint = Vec & { site: number; post: number; camp?: Side }

// Arrow navigation and pointer snapping use the same list. Always re-resolve
// the resulting point against the host's actual destination before dispatch.
export function mapPoints(f: Frame, me: Side): MapPoint[] {
  const v = f.basin!
  const flags = v.sites.map((p, site) => ({ x: p.x, y: p.y, site, post: -1 }))
  const camps = SIDES.filter(s => hasCamp(v, s)).map((camp) => ({ ...CAMPS[camp], site: -1, post: -1, camp }))
  const posts = v.buildings.flatMap((p, post) =>
    p.hp && !p.vacant && p.kind !== 'wall' ? [{ x: p.x, y: p.y, site: -1, post }] : [],
  )
  const priority = (p: MapPoint) => {
    const b = v.buildings[p.post]
    return (
      (b.owner === me ? 4 : 0) +
      (b.kind === 'yard' ? 0 : producer(b.kind) ? 1 : fortification(b.kind) ? 3 : 2)
    )
  }
  posts.sort((a, b) => priority(a) - priority(b) || a.post - b.post)
  const piers = PIERS.map(p => ({ ...p, site: -1, post: -1 }))
  const fires = f.basin?.frontier ? [] : watchfires().map(p => ({ ...p, site: -1, post: -1 }))
  const finds = wildPlaces(v).flatMap((p,i)=>v.wilderness?.[i] ? [{x:p.x,y:p.y,site:-1,post:-1}] : [])
  const claims=(v.frontier?.towns??[]).filter(t=>t.city&&!visibility(f,me,t)&&knownTown(f,t,me))
    .map(({x,y})=>({x,y,site:-1,post:-1}))
  const seals=v.event?.storm?v.event.points.map(({x,y})=>({x,y,site:-1,post:-1})):[]
  return [...seals,...claims,...[...flags, ...finds, ...fires, ...camps, ...posts, ...piers].filter(p => visibility(f, me, p) >= (p.post < 0 ? 1 : 2))]
}

export function nearestPoint(points: MapPoint[], point: Vec) {
  return points.reduce((best, p, i) => (dist2(p, point) < dist2(points[best], point) ? i : best), 0)
}

export const chartTown = (v: BasinView, site: number, wild: number) =>
  v.frontier?.towns.find(p => site >= 0 ? p.site === site : wild >= 0 && p.wild === wild)

export function targetLabel(v: BasinView, me: Side, q: Destination) {
  if (q.mission === 'return') return say('Your fighter', '你的角色')
  if (q.site >= 0) return fieldName(v, q.site)
  if (q.post >= 0) {
    const b = v.buildings[q.post]
    if (b) return (b.owner === me ? say('Our ', '我方') : say('Enemy ', '敌方')) + t(b.kind)
  }
  for (const s of SIDES)
    if (hasCamp(v, s) && dist2(CAMPS[s], q) < 1) return s === me ? say('Our camp', '我方主营') : say('Enemy camp', '敌方主营')
  for (const s of SIDES)
    if (dist2(PIERS[s], q) < 1) return s === 0 ? say('West pier', '西岸码头') : say('East pier', '东岸码头')
  return say('Hold ground', '驻守地点') + ' ' + Math.round(q.x) + ', ' + Math.round(q.y)
}

type Box = { x: number; y: number; w: number; h: number }
type Stamp = Parameters<typeof illustration>[0]

export class CampaignMap {
  private icons = new Map<string, HTMLCanvasElement>()
  private g: CanvasRenderingContext2D
  private labels: Box[] = []
  private w = 0
  private h = 0
  private key = 0
  constructor(
    private el: HTMLCanvasElement,
    private me: Side,
  ) {
    this.g = el.getContext('2d')!
  }
  locate(e: MouseEvent, f: Frame) {
    const r = this.el.getBoundingClientRect()
    const at = {
      x: clamp((e.clientX - r.x) / r.width, 0, 1) * FIELD.width,
      y: clamp((e.clientY - r.y) / r.height, 0, 1) * FIELD.height,
    }
    const storm=stormHit(f.basin!.event,at,r.width,r.height)
    if(storm)return storm
    const alarm = raidHit(f, this.me, at, r.width, r.height)
    if (alarm) return alarm
    for(const t of f.basin!.frontier?.towns??[]){
      if(!t.city||!knownTown(f,t,this.me))continue
      const a=cityAnchor(f,t,r.width,r.height)
      if(Math.hypot(e.clientX-r.x-a.x,e.clientY-r.y-a.y)<=15)return {x:t.x,y:t.y}
    }
    const points = mapPoints(f, this.me)
    const hit = points[nearestPoint(points, at)]
    // A discovered icon can straddle the edge of fog. Only snap to visible points.
    if(hit && Math.hypot((hit.x-at.x)*r.width/FIELD.width,(hit.y-at.y)*r.height/FIELD.height)<=13)
      return {x:hit.x,y:hit.y}
    return at
  }
  private icon(kind: Stamp, s: number, era: number, seat?: Side, shared = false, design?: FlagDesign) {
    const key = kind + '/' + s + '/' + era + '/' + seat + '/' + shared + flagKey(design)
    let icon = this.icons.get(key)
    if (!icon) {
      icon = illustration(kind, s, era, null, undefined, seat === undefined ? undefined : playerColor(seat), shared, design)
      this.icons.set(key, icon)
    }
    return icon
  }
  private xy(p: Vec) {
    return { x: Math.round((p.x * this.w) / FIELD.width), y: Math.round((p.y * this.h) / FIELD.height) }
  }
  private path(points: readonly Vec[]) {
    this.g.beginPath()
    for (const p of points) {
      const { x, y } = this.xy(p)
      this.g.lineTo(x, y)
    }
  }
  private line(points: readonly Vec[], color: string, selected = true) {
    if (points.length < 2) return
    const g = this.g
    g.save()
    this.path(points)
    g.strokeStyle = ink
    g.globalAlpha = selected ? 0.85 : 0.54
    g.lineWidth = selected ? 5 : 3
    g.stroke()
    g.globalAlpha = selected ? 1 : 0.84
    g.setLineDash(selected ? [9, 4] : [5, 5])
    g.strokeStyle = color
    g.lineWidth = selected ? 3 : 2
    g.stroke()
    g.restore()
  }
  private marker(p: Vec, c: string, n: number, diamond = false) {
    const g = this.g,
      { x, y } = this.xy(p)
    g.save()
    g.translate(x, y)
    if (diamond) g.rotate(Math.PI / 4)
    g.fillStyle = ink
    g.fillRect(-n - 1, -n - 1, 2 * n + 2, 2 * n + 2)
    g.fillStyle = c
    g.fillRect(-n, -n, 2 * n, 2 * n)
    g.restore()
  }
  private label(p: Vec, name: string, color: string, offset: number, priority?: 'target' | 'pin', anchor = this.xy(p), source?:RivalSource) {
    const g = this.g,
      { x, y } = anchor,
      badge = source ? 22 : 0,
      w = Math.ceil(g.measureText(name).width) + 10 + badge,
      h = source ? 24 : 20
    const left = clamp(Math.round(x - w / 2), 2, this.w - w - 2)
    // At a siege the captains and a death pin can stand on one square.
    // Give their captions extra rows before dropping less important names.
    const positions: number[][] = []
    for (let i = 0; i < (priority ? 8 : 4); i++) {
      if (priority && i === 2) positions.push([x + 17, y - h/2], [x - 17 - w, y - h/2])
      const gap = Math.abs(offset) + Math.floor(i / 2) * (h + 2)
      const above = (i % 2 === 0) === (offset < 0)
      positions.push([left, above ? y - gap - h : y + gap])
    }
    if (priority === 'target') positions.push([left, clamp(y + offset, 1, this.h - h - 1)])
    for (const [i, [x0, y0]] of positions.entries()) {
      if (x0 < 1 || x0 + w >= this.w || y0 < 1 || y0 + h >= this.h) continue
      if (
        !(priority === 'target' && i === positions.length - 1) &&
        this.labels.some(
          (r) => r.x < x0 + w + 2 && r.x + r.w > x0 - 2 && r.y < y0 + h + 2 && r.y + r.h > y0 - 2,
        )
      )
        continue
      this.labels.push({ x: x0, y: y0, w, h })
      g.fillStyle = '#0c1a29ef'
      g.fillRect(x0, y0, w, h)
      g.fillStyle = color
      g.fillRect(x0, y0, 3, h)
      g.fillStyle = mapText(color)
      g.fillText(name, x0 + Math.floor((w + badge) / 2) + 1, y0 + h / 2)
      if(source){
        g.save()
        g.translate(x0+14,y0+12)
        rivalBadge(g,source)
        g.restore()
      }
      return true
    }
    return false
  }
  private ground(f: Frame) {
    const v = f.basin!
    const g = this.g,
      pad = apron(false),
      k = LAND_SCALE
    g.drawImage(
      terrain(false),
      pad.x / k,
      pad.y / k,
      FIELD.width / k,
      (FIELD.height * TILT) / k,
      0,
      0,
      this.w,
      this.h,
    )
    g.fillStyle = '#182c3d32'
    g.fillRect(0, 0, this.w, this.h)
    for (const { site, outline } of sectors(v.sites)) {
      const a = v.sites[site]
      if (visibility(f,this.me,a) !== 2) continue
      const hot = disputed(a)
      const c = otherSiteColor(v,site) ?? paint(a.owner)
      this.path(outline)
      g.closePath()
      if (a.owner >= 0) {
        g.fillStyle = c + '48'
        g.fill()
      }
      if (hot) {
        g.save()
        g.clip()
        g.strokeStyle = '#ffed9480'
        g.lineWidth = 3
        g.beginPath()
        for (let i = -this.h; i < this.w; i += 12) {
          g.moveTo(i, 0)
          g.lineTo(i + this.h, this.h)
        }
        g.stroke()
        g.restore()
        // restore() does not restore the current path. Stroke only this
        // sector's boundary, never all the hatch lines outside its clip.
        this.path(outline)
        g.closePath()
      }
      g.lineWidth = hot ? 3 : 1.5
      g.strokeStyle = hot ? gold : a.owner < 0 ? '#183b4280' : c
      g.setLineDash(hot ? [5, 4] : a.owner < 0 ? [4, 5] : [])
      g.stroke()
      if (!hot && a.owner===0 && f.partner && !v.journey?.realms) {
        g.setLineDash([5,5])
        g.strokeStyle=playerColor(1).base
        g.stroke()
      }
    }
    g.setLineDash([])
    if (v.freeze) {
      const a = this.xy({ x: MID.x - BANK, y: FROST - 64 }),
        b = this.xy({ x: MID.x + BANK, y: FROST + 64 })
      g.fillStyle = '#def8ff'
      g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y)
      g.strokeStyle = '#5ebcdf'
      g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y)
    }
    const explored = mapFog(g, f, this.me, this.w, this.h)
    for (const [index,p] of v.buildings.entries()) {
      if (visibility(f,this.me,p) !== 2) continue
      const wall = edgeOf(p)
      if (!wall || !solid(p)) continue
      this.path([wall.a, wall.b])
      g.lineWidth = 5
      g.strokeStyle = ink
      g.stroke()
      g.lineWidth = wall.gate ? 4 : 3
      g.strokeStyle = paint(p.owner, postSeat(v,index))
      g.stroke()
    }
    return explored
  }
  // Match the deck and pilings in the key. A second diamond makes a
  // pier indistinguishable from a yard in a monochrome view.
  private pier(p: Vec) {
    const { x, y } = this.xy(p)
    const g = this.g
    for (const pad of [1, 0]) {
      g.fillStyle = pad ? ink : cyan
      g.fillRect(x - 8 - pad, y - 5 - pad, 16 + 2 * pad, 4 + 2 * pad)
      for (const dx of [-6, 3]) g.fillRect(x + dx - pad, y - 1 - pad, 3 + 2 * pad, 7 + 2 * pad)
    }
  }
  // Match the pennants flying over the towns. The marker below still
  // carries the captain's colour when a kingdom chooses its own arms.
  private flag({ x, y }: Vec, ours: boolean, color: string, seat?: Side, shared = false, design?: FlagDesign) {
    const g = this.g
    g.save()
    g.translate(x + 7, y - 10)
    if (seat !== undefined) {
      g.fillStyle = ink
      g.fillRect(-2,-15,3,20)
      playerPennant(g,1,-14,seat,17,11,0,shared,design)
      g.restore()
      return
    }
    g.beginPath()
    g.moveTo(0, 4)
    g.lineTo(0, -10)
    if (ours) {
      g.lineTo(12, -10)
      g.lineTo(8, -6)
      g.lineTo(12, -2)
    } else g.lineTo(12, -6)
    g.lineTo(0, -2)
    g.lineWidth = 2
    g.strokeStyle = ink
    g.stroke()
    g.fillStyle = color
    g.fill()
    g.restore()
  }
  private dangers(f: Frame) {
    const g = this.g, v = f.basin!
    for (const z of v.zones) {
      if (z.kind === 'arrow' || z.kind === 'shot' || z.kind === 'ward' || alliedZone(f,this.me,z)) continue
      if (visibility(f, this.me, { x:z.tx, y:z.ty }) !== 2) continue
      const a = this.xy({ x: z.tx, y: z.ty })
      g.beginPath()
      g.arc(a.x, a.y, Math.max(4, (z.radius * this.w) / FIELD.width), 0, Math.PI * 2)
      g.fillStyle = '#fb75495c'
      g.fill()
      g.strokeStyle = '#ffd785'
      g.lineWidth = 1
      g.stroke()
    }
    const dens=v.borderlands&&v.journey?.opening?wildPlaces(v):undefined
    for (const m of v.creatures) {
      if(m.cityGuard!==undefined){
        const city=v.frontier?.towns[m.cityGuard]
        if(m.hp&&city&&m.cityRaid!==undefined&&cityAlert(city,v.journey)==='war'&&visibility(f,this.me,m)===2)
          this.marker(m,'#ff775f',3,true)
        continue
      }
      if (!m.hp || m.divinity || m.hardware || m.citadel || m.kind === 'guard' && !m.undead && !m.hybrid || visibility(f,this.me,m) !== 2) continue
      if(f.partner && m.undead?.ally){
        this.marker(m,playerColor(m.undead.captain??0).base,3,true)
        continue
      }
      if(m.hybrid){
        this.marker(m,'#ff6353',4,true)
        continue
      }
      if(dens&&huntingFrom(m,dens)!==undefined){
        this.marker(m,m.kind==='drake'?'#ff9e71':'#ffdb78',m.kind==='drake'?5:3,true)
        continue
      }
      const a = this.xy(m)
      g.fillStyle = '#431944'
      g.fillRect(a.x - 2, a.y - 2, 5, 5)
      g.fillStyle = '#ff9aea'
      g.fillRect(a.x - 1, a.y - 1, 3, 3)
    }
    const schools=v.journey?.diaspora
    if(schools?.discovered){
      for(const q of schools.houses){
        const p=v.frontier?.towns[q.town]
        if(p&&q.known)this.marker({x:p.x,y:p.y-83},kinColor[q.unit],5,true)
      }
    }
    for(const s of v.journey?.forgotten?.shrines??[]){
      if(!s.seen||s.earned!==undefined)continue
      const pos=s.loot??v.creatures.find(m=>m.id===s.id)??s
      this.marker(pos,s.loot?'#fff0ac':godColor[s.kind],s.loot?10:7,true)
    }
    const harvest=v.journey?.harvest
    if(harvest?.discovered)for(const m of harvest.machines){
      if(!m.hp||(!m.ally||harvest.partnerForge)&&visibility(f,this.me,m)!==2)continue
      const big=m.role==='mother'||m.role==='forge'||m.role==='yard'
      if(!big&&m.role!=='harvester'&&m.role!=='cage'&&!m.ally)continue
      const allied=f.partner&&m.origin==='forge'?playerColor(harvest.partnerForge?partnerSeat(f):localSeat(f)).base:'#76dfff'
      this.marker(m,m.ally?allied:m.role==='cage'?'#fff2af':m.origin==='fleet'?'#ef83f4':'#ff9757',big?8:4,true)
    }
    const city=v.journey?.walking
    if(city?.discovered && city.hp && (city.ally && !city.partnerOwned || visibility(f,this.me,city)===2)){
      const {x,y}=this.xy(city)
      const allied=f.partner?playerColor(city.partnerOwned?partnerSeat(f):localSeat(f)).base:'#8cfff4'
      this.marker(city,city.ally?allied:'#ff7959',9,true)
      for(const x0 of [-4,2]){
        g.fillStyle=ink
        g.fillRect(x+x0-1,y+3,5,5)
        g.fillStyle=gold
        g.fillRect(x+x0,y+3,3,4)
      }
    }
    for(const t of v.journey?.afterlife?.bells??[])if(t.known){
      this.marker(t,t.state==='free'?'#ffe198':t.state==='bound'?'#76fff5':'#bd98ff',7,true)
      if(f.partner && t.captain!==undefined && visibility(f,this.me,t)===2)
        this.marker(t,playerColor(t.captain).base,4,true)
    }
    for (const p of v.event?.name==='storm'?[]:v.event?.points ?? []) {
      const { x, y } = this.xy(p)
      g.beginPath()
      g.arc(x, y, clamp(this.w * 0.033, 14, 45), 0, Math.PI * 2)
      g.strokeStyle = ink
      g.lineWidth = 4
      g.stroke()
      g.strokeStyle = v.event?.active ? '#ff8a72' : gold
      g.setLineDash([5, 4])
      g.lineWidth = 2
      g.stroke()
      g.setLineDash([])
      this.marker(p, gold, 6, true)
      g.fillStyle = ink
      g.fillText('!', x, y)
    }
  }
  draw(f: Frame, p: MissionPreview, r: RouteChoice, stale: boolean, alarm?:import('./fieldReports').FieldReport) {
    const w = this.el.clientWidth,
      h = this.el.clientHeight
    if (!w || !h) return
    const g = this.g,
      v = f.basin!,
      s = this.me,
      dpr = Math.min(2, window.devicePixelRatio || 1)
    if (this.w !== w || this.h !== h || this.key !== dpr) {
      this.w = w
      this.h = h
      this.key = dpr
      this.el.width = Math.ceil(w * dpr)
      this.el.height = Math.ceil(h * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.imageSmoothingEnabled = false
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '800 14px Barlow, "Microsoft YaHei", sans-serif'
      g.lineJoin = 'round'
    }
    this.labels = []
    const explored = this.ground(f)
    const mode = v.journey?.realms?.mode, shared = !!f.partner && !mode
    const flags = [kingdomFlag(v.journey,0), kingdomFlag(v.journey,1)]
    const pennants = !!f.partner || !!flags[0]
    const accent = playerColor(partnerSeat(f)).base
    const own = armyColor(f,s)
    const convoys = s || f.outcome !== null ? [] :
      v.journey?.conquest?.rival?.convoys?.filter(c => c.known && onRoad(c)) ?? []
    const project = (point: Vec) => this.xy(point)
    for (const c of convoys) convoyRoute(g, c, project, v.teams[0].sightedAt !== undefined)
    const k = clamp(Math.round(w / 27), 22, 48)
    for (const i of SIDES) {
      const a = this.xy(CAMPS[i])
      const seen = visibility(f,s,CAMPS[i])
      if (seen && hasCamp(v, i)) {
        g.save()
        if (seen === 1) g.globalAlpha = .62
        const seat = !i && pennants && seen === 2 ? 0 : undefined
        const design = seat === undefined ? undefined : flags[seat]
        g.drawImage(this.icon('capital', i, seen === 2 ? v.teams[i].era : 0, seat, shared, design),
          a.x - k * 0.7, a.y - k * 0.9, k * 1.4, k * 1.5)
        g.restore()
      }
      armyPips(g,f,s,i,w,h)
    }
    for (const [index,b] of v.buildings.entries()) {
      if (b.vacant || b.kind === 'wall' || b.kind === 'gate' || visibility(f,s,b) !== 2) continue
      const a = this.xy(b),
        n = clamp(k * 0.5, 13, 29)
      if (!b.hp) this.marker(b, '#a69989', 3)
      else {
        const seat = pennants ? postSeat(v,index) : undefined
        const design = seat === undefined ? undefined : flags[seat]
        g.drawImage(
          this.icon(b.progress < 1 ? 'scaffold' : b.kind, b.owner, v.teams[b.owner].era, seat, shared, design),
          a.x - n / 2,
          a.y - n * 0.74,
          n,
          n,
        )
        this.marker(b, paint(b.owner,seat), b.kind === 'yard' ? 5 : 3, b.kind === 'yard')
        if (b.down > 0) this.marker(b,'#ffdc6b',2)
      }
    }
    for (const [site,b] of v.sites.entries()) {
      const seen = visibility(f,s,b)
      if (!seen) continue
      const a = this.xy(b)
      if (seen === 1) {
        const banner = v.empire && b.owner === foe(s) && settlementRank(b) >= 2
        g.save()
        g.globalAlpha = banner ? .97 : .65
        g.drawImage(this.icon(b.name, banner ? b.owner : -1, banner ? 2 : 0), a.x - k / 2, a.y - k * .78, k, k * 1.1)
        g.restore()
        this.marker(b, banner ? paint(b.owner) : '#a1c1cf', 4, !banner)
        if (banner) this.flag(a, false, paint(b.owner))
        continue
      }
      const seat = pennants ? siteSeat(v,site) : undefined
      const design = seat === undefined ? undefined : flags[seat]
      g.drawImage(
        this.icon(
          b.name === 'wagon' && b.spent ? 'releasedWagon' : b.name,
          b.owner,
          b.owner === -1 ? 0 : v.teams[b.owner].era,
          seat,
          shared,
          design,
        ),
        a.x - k / 2,
        a.y - k * 0.78,
        k,
        k * 1.1,
      )
      const color = paint(b.owner,seat)
      const ours = b.owner === s && (!mode || seat === localSeat(f))
      this.marker(b, color, 4, b.owner < 0)
      if (b.owner >= 0) this.flag(a, ours, color, seat, shared && ours, design)
    }
    for (const l of v.loot) if (visibility(f,s,l) === 2) this.marker(l, '#ffc564', 3, true)
    fireMarks(g, f, s, w, h)
    wildMarks(g,f,s,w,h)
    const keep = v.frontier?.towns.find(t => t.royalCamp && visibility(f,s,t))
    if (keep) {
      const live = visibility(f,s,keep) === 2
      const seat = live && pennants ? townSeat(keep,v.journey) : undefined
      const design = seat === undefined ? undefined : flags[seat]
      const owner = live || !mode ? keep.owner : -1
      const { x, y } = this.xy(keep)
      g.save()
      if (!live) g.globalAlpha = .65
      g.drawImage(this.icon('capital', owner, Math.min(3,keep.rank), seat, shared, design),
        x - k * .6, y - k * .82, k * 1.2, k * 1.3)
      g.restore()
    }
    if (!s) cartPins(g,f,w,h,'chart')
    for (const town of v.frontier?.towns ?? []) {
      if (town.wild < 0 || town.owner < 0 || visibility(f,s,town) !== 2) continue
      const other = otherTown(town,v.journey)
      const seat=pennants ? townSeat(town,v.journey) : undefined
      const design = seat === undefined ? undefined : flags[seat]
      this.flag(this.xy(town), town.owner === s && !other, chartTownColor(f,town), seat, shared && town.owner === s, design)
    }
    this.dangers(f)
    const q = p.goal,
      boat = p.route === 'ferry',
      a = this.xy(q)
    const team = v.teams[s]
    for (const [j, d] of team.squads.entries())
      if (d) {
        const c = this.xy(d.center)
        const seat = squadSeat(f,j+1)
        if (d.scout) this.line([d.center, d], cyan, false)
        this.marker(d.center, seat!==undefined ? playerColor(seat).base : d.scout ? cyan : own, 9)
        g.fillStyle = seat===0 ? '#fff' : ink
        g.fillText(String(j + 1), c.x, c.y)
      }
    if (!stale && p.units.length) {
      const march = f.partner ? own : gold
      if (p.order.scout || !p.order.plan) this.line([p.origin, q], p.order.scout ? cyan : march)
      else this.line(r.walk.points, march, !boat)
      if (r.ferry && p.passage) {
        this.line(
          [...r.ferry.gather.points, PIERS[p.passage.pier], r.ferry.landing, ...r.ferry.onward.points],
          cyan,
          boat,
        )
      }
      this.marker(p.origin, boat ? cyan : march, 4)
    }
    for (const pier of PIERS) if (visibility(f,s,pier)) this.pier(pier)
    if(!s)reinforcementMarks(g,f,w,h)
    const bends=s?[]:rematchMarks(g,f,project)
    const assignments=s?[]:diversionMarks(g,f,project)
    for(const mark of assignments){
      const {x,y}=project(mark.point)
      this.labels.push({x:x-17,y:y-17,w:34,h:34})
    }
    for(const mark of bends){
      const {x,y}=project(mark.point)
      this.labels.push({x:x-10,y:y-9,w:20,h:18})
    }
    for (const c of convoys) {
      convoyPin(g, c, project)
      const { x, y } = project(c)
      this.labels.push({ x: x - 14, y: y - 12, w: 28, h: 24 })
    }
    const death = f.heroes[s].lastDeath
    const skull = mapDeathPin(g, f, s, dpr)
    if (skull) this.labels.push({ x: skull.x - 10, y: skull.y - 10, w: 20, h: 20 })
    const partner = chartPartner(f)
    const diamond = partner && otherPin(g, f, this.xy(partner), this.xy(f.heroes[s]), 11)
    if (diamond) this.labels.push({ x: diamond.x - 11, y: diamond.y - 11, w: 22, h: 22 })
    for (const i of [foe(s), s]) {
      const b = f.heroes[i]
      if (!b.hp || (i !== s && visibility(f,s,b) !== 2)) continue
      if (i === s && f.partner) {
        const {x,y} = this.xy(b)
        heroPin(g,x,y,own,9)
        this.labels.push({ x: x - 10, y: y - 10, w: 20, h: 20 })
        continue
      }
      this.marker(b, paint(i), 8, true)
      this.marker(b, i === s ? '#ffffb5' : ink, 4, true)
    }
    const marshal=!s&&visibleMarshal(f)
    const pin=marshal?project(marshal.rider):undefined
    const raid = raidMarks(g, f, s, w, h, false, pin)
    if(pin){
      marshalPin(g,pin)
      this.labels.push({x:pin.x-11,y:pin.y-11,w:22,h:24})
    }
    const margin = Math.ceil(Math.max(11, k * 0.44)) + 3
    const targetColor = stale ? '#ff907c' : boat || p.order.scout ? cyan : f.partner ? own : gold
    const stormTarget=v.event?.name==='storm'&&v.event.points.some(point=>dist2(point,q)<1)
    if(!stormTarget)targetCorners(g, a.x, a.y, margin, margin, targetColor)
    const wild = q.mission === 'return' ? -1 : wildAt(f,s,q)
    const atTown = chartTown(v, q.site, wild)
    const selected=atTown&&knownTown(f,atTown,s)?atTown:undefined
    if (p.order.scout && !selected?.city) {
      g.fillStyle = ink
      g.fillRect(a.x-8, a.y-9, 16, 18)
      g.fillStyle = cyan
      g.fillText('?', a.x, a.y + 1)
    }
    const fire = chartFire(f, s, q)
    const sources = s ? [] : v.journey?.conquest?.rival?.sources.filter(r=>r.known&&r.held) ?? []
    const places=wildPlaces(v)
    for(const t of v.frontier?.towns??[]){
      if(!t.city||!knownTown(f,t,s))continue
      const a=cityAnchor(f,t,w,h)
      this.labels.push({x:a.x-15,y:a.y-18,w:33,h:33})
    }
    for(const p of [...SIDES.filter(i=>hasCamp(v,i)).map(i=>CAMPS[i]),...places,...v.sites]){
      if(!visibility(f,s,p))continue
      const spot=this.xy(p)
      this.labels.push({x:spot.x-13,y:spot.y-13,w:26,h:26})
    }
    for(const q of team.squads) if(q){
      const spot=this.xy(q.center)
      this.labels.push({x:spot.x-10,y:spot.y-10,w:20,h:20})
    }
    // The lightning and progress caption are painted last. Leave them
    // room and avoid printing a second guard/coordinate tag underneath.
    if(v.event?.name==='storm')for(const point of v.event.points){
      const pos=this.xy(point)
      this.labels.push({x:pos.x-42,y:pos.y-(pos.y+42<h?20:42),w:84,h:62})
    }
    const label = selected ? townName(selected)+(selected.blackBell||selected.city&&selected.owner===-1?' · '+townOwner(selected,v.journey):'') :
      wild>=0 ? rankedName(places[wild].kind) : p.order.scout ? say('Scout here', '在此侦察') :
      fire >= 0 ? say('Watchfire', '烽火台') :
      !visibility(f,s,q) ? say('Uncharted', '未知区域') : targetLabel(v,s,q)
    const seat = councilTown(v)
    if (seat) {
      const pos = this.xy(seat)
      crownPin(g, pos)
      this.labels.push({x:pos.x-13,y:pos.y-(pos.y<30?12:29),w:26,h:41})
    }
    // A producer can be only one house away from a flag. Give the
    // selected position priority over the secondary location captions.
    this.labels.push({ x: a.x - margin, y: a.y - margin, w: 2 * margin, h: 2 * margin })
    const supplier=sources.find(r=>r.town===selected?.id)
    const assignment=assignments.find(m=>m.point===selected)
    if(assignment)this.label(q,assignment.label,assignment.color,Math.max(20,Math.ceil(k*.5)+2),'target',undefined,supplier)
    else if(supplier)this.label(q,label+' · '+rivalCaption(supplier,true),paint(1),Math.ceil(k*.5)+2,'target',undefined,supplier)
    else if(!stormTarget)this.label(q, label, selected ? chartTownColor(f,selected) : targetColor, margin + 2, 'target')
    if (keep && keep !== selected && keep !== seat) this.label(keep, townName(keep), chartTownColor(f,keep), 16, 'pin')
    if (death) this.label(death, deathLabel(), deathColor, -14, 'pin', skull)
    if (partner) this.label(partner, (partnerSeat(f)+1)+'P · '+(mode==='war'?say('Rival player','敌对玩家'):say('Partner', '队友')), accent, -14, 'pin', diamond)
    if (seat && selected!==seat) this.label(seat, townName(seat), chartTownColor(f,seat), 16)
    for(const town of v.frontier?.towns??[]){
      if(!town.city||town===selected||town===seat||!knownTown(f,town,s))continue
      const status=cityAlert(town,v.journey)
      const name=townName(town)+(status||town.orcs||town.blackBell?' · '+townOwner(town,v.journey):'')
      this.label(town,name,chartTownColor(f,town),20,'pin',cityAnchor(f,town,w,h))
    }
    for(const mark of assignments)if(mark!==assignment)
      this.label(mark.point,mark.label,mark.color,20)
    for(const {point,label,color} of bends)this.label(point,label,color,13)
    const leader=!s&&raidingCaptain(f)
    if(marshal&&!this.label(marshal.rider,marshal.caption,raidRed,16))
      this.label(marshal.rider,marshal.name,raidRed,16)
    if(leader){
      const pin=vigilPin(project(leader.point)),goal=project(leader.target)
      this.labels.push(pin,{x:goal.x-10,y:goal.y-10,w:20,h:20})
      const status=leader.name+' · '+leader.left+'/'+leader.sent
      if(!this.label(leader.point,status+' · '+raidAction(leader),gold,16))
        this.label(leader.point,status,gold,16)
    }
    if(!s)for(const r of v.journey?.conquest?.rival?.initiative?.active??[]){
      if(r.side){
        const sight=rivalSighting(f,r)
        if(sight)this.label(sight.point,sight.label,raidRed,16)
      }else{
        const squad=team.squads[r.group-1]
        if(squad?.captain===r.slot&&squad.ordered===r.ordered)
          this.label(r.point,r.name+' · '+r.left+'/'+r.sent,gold,16)
      }
    }
    for (const c of convoys) {
      const load = cargo(c)
      const eta = Math.ceil(c.eta)
      const status = c.state === 'contested' ? say('Under attack', '受袭') : say(eta + 's', eta + '秒')
      if (!this.label(c, load + ' · ' + status, raidRed, 17)) this.label(c, load, raidRed, 17)
    }
    if(leader&&(leader.phase==='march'||leader.phase==='ambush')&&dist2(project(leader.point),project(leader.target))>50**2){
      const point=leader.bend==='downstream'?say('Downstream','下游'):leader.bend==='crossing'?say('Old bend','旧弯道'):say('Ambush point','伏击点')
      this.label(leader.target,point,leader.bend==='downstream'?cyan:gold,14)
    }
    const ambush=!s&&vigilObjective(f)
    if(ambush){
      const pos=this.xy(ambush)
      this.labels.push({x:pos.x-19,y:pos.y-19,w:38,h:38})
      if(ambush.point&&bearsSeal(ambush))this.labels.push(vigilPin(this.xy(ambush.point)))
      this.label(ambush,vigilCaption(ambush),ambush.phase==='march'||ambush.phase==='offer'?gold:raidRed,23)
    }
    if (raid) {
      const dy = Math.max(24, Math.round(k * .7) + 2)
      this.label(raid.objective, raid.stage === 'battle' ? say('Under attack', '正遭突袭') :
        say('Raid target', '突袭目标'), raidRed, dy)
      if (raid.origin) this.label(raid.origin, say('Raid base', '突袭据点'), raidAmber, dy)
    }
    // Keep one caption per reported supplier. Try the name alone on a
    // crowded chart, then just the device. Never reveal nearby defenders.
    for(const source of sources){
      const town=v.frontier?.towns[source.town]
      if(!town||town===selected||assignments.some(m=>m.point===town))continue
      const name=townName(town)
      if(this.label(town,name+' · '+rivalCaption(source,true),paint(1),16,undefined,undefined,source))continue
      if(this.label(town,name,paint(1),16,undefined,undefined,source))continue
      const {x,y}=this.xy(town)
      g.save()
      g.translate(x,y)
      rivalBadge(g,source)
      g.restore()
    }
    for (const i of SIDES) {
      if (!hasCamp(v, i) || dist2(q, CAMPS[i]) < 1 || !visibility(f,s,CAMPS[i])) continue
      this.label(
        CAMPS[i],
        i === s ? say('Our camp', '我方主营') : say('Enemy camp', '敌方主营'),
        !i && f.partner ? playerColor(0).base : armyColor(f,i),
        Math.round(k * 0.62),
      )
    }
    for (const town of v.frontier?.towns ?? [])
      if (!town.city && town !== keep && town !== selected && town !== seat && visibility(f,s,town) && !sources.some(r=>r.town===town.id) && !assignments.some(m=>m.point===town))
        this.label(town, townName(town)+(town.blackBell?say(' · Black Bell',' · 丧钟'):''), chartTownColor(f,town), 16)
    for (const [i, b] of v.sites.entries()) {
      const seen = visibility(f,s,b)
      if (!seen || q.site === i || chartTown(v, i, -1) || (w < 700 && i > 5 && (seen === 1 || !disputed(b)))) continue
      this.label(
        b,
        w >= 830 ? fieldName(v, i) : b.name === 'wagon' ? siteName(v, i) : t(b.name),
        seen === 1 ? '#adc4d7' : disputed(b) ? gold : otherSiteColor(v,i) ?? paint(b.owner),
        Math.round(k * 0.36),
      )
    }
    for(const [i,point] of places.entries()){
      const state=v.wilderness?.[i]
      if(!state||state.owner>=0||i===wild||chartTown(v,-1,i)||!visibility(f,s,point))continue
      const safe=point.kind==='cache'||point.kind==='spring'
      this.label(point,rankedName(point.kind),safe?gold:riskColor(point.kind),15)
    }
    if (!f.basin?.frontier && w >= 640) for (const [i, beacon] of watchfires().entries())
      if (i !== fire && visibility(f,s,beacon))
        this.label(beacon, say('Watchfire', '烽火台'), lit(f,s,i) ? cyan : gold, 11)
    for (const [index,b] of v.buildings.entries())
      if (b.kind === 'yard' && b.hp && q.post !== index && visibility(f,s,b) === 2 && !visibility(f,s,CAMPS[b.owner]))
        this.label(b, t(b.kind), paint(b.owner,f.partner ? postSeat(v,index) : undefined), 12)
    if(v.event?.name==='storm')stormMap(g,v.event,w/FIELD.width,h/FIELD.height,p.goal)
    if(alarm)markAlarm(g,alarm,w/FIELD.width,h/FIELD.height)
    return explored
  }
}
