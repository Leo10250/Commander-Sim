import { wildEffects } from './wildGuide'
import { warArt, type WarMotion } from './warArt'
import { ArtifactDelivery } from './ancient'
import { drawFires } from './watchfires'
import {
  AXE,
  CAMPS,
  CAMP_HP,
  MOVES,
  SIDES,
  SIEGE_RADIUS,
  SOLDIER_HP,
  TILT,
  clamp,
  foe,
  guardRadius,
  isWinding,
  type Effect,
  type Fighter,
  type Frame,
  type Pair,
  type Vec,
  type Side,
} from '../game/model'
import type { Feedback } from './feedback'
import { orderCue } from './orderCue'
import { formationFX } from './formationFX'
import { drawCue, escapeCue, strikeTiming } from './attackCue'
import { focusStrength, landingMark } from './battleGuide'
import { strikeLane } from './laneTell'
import { swingTell } from './swingTell'
import { wardBadge } from './wardTell'
import { healingBadge, healingHere, protectedHere, rallyBurst } from './supportArt'
import { oathBadge } from './oathBadge'
import { fieldDetails, hostileWarnings, markHeight } from './basinFX'
import { enemyHealth } from './enemyHealth'
import { ReleaseLayer } from './releaseArt'
import { bashFootprint, readyMarks } from './masteryArt'
import { maxHealth } from '../game/vitals'
import { targeting, weaponCue, type BodyLock } from './releaseAim'
import { say } from './insight'
import { playerAim } from './playerAim'
import { SKILLS } from '../game/skillRules'
import { BASH_STYLES, TYPES, type BashStyle, type Weapon } from '../game/content'
import { gather, weaponArc } from './weaponArc'
import { colors, lights, type Brush } from './art'
import { flag } from './terrain'

const ink = '#101b32',
  gold = '#ffe570'
const tau = Math.PI * 2
type Active = Effect & { start: number; weapon?: Weapon; crown?: boolean }
function caption(moment:NonNullable<Effect['moment']>) {
  switch (moment) {
    // Their names and the next action already appear in the road journal.
    case 'egg': case 'hatched': case 'grown': case 'blades': return ''
    case 'drum': return say('Stampede!','巨象冲锋！')
    case 'pledge': return say('Town pledged','城镇效忠')
    case 'company': return say('Joined your party','加入队伍')
    case 'defended': return say('Town defended','守城成功')
    case 'raid': return say('Orcs approaching','兽人逼近')
    case 'council': return say('Council assembled','议会集结')
    case 'crowned': return say('Crowned','加冕')
  }
}
const notices = ['parry', 'break', 'interrupt', 'perfect', 'tired', 'return', 'horn']
function line(g: Brush, pts: number[][], fill: string, edge?: string, width = 1) {
  g.beginPath()
  for (const [i, point] of pts.entries()) {
    if (!i) g.moveTo(point[0], point[1])
    else g.lineTo(point[0], point[1])
  }
  g.closePath()
  g.fillStyle = fill
  g.fill()
  if (edge) {
    g.strokeStyle = edge
    g.lineWidth = width
    g.stroke()
  }
}

export class Effects {
  private g: Brush
  private items: Active[] = []
  private fxTick = -1
  private releases = new ReleaseLayer()
  private artifacts = new ArtifactDelivery()
  private shakeUntil = 0
  private feedback:Feedback
  constructor(g: Brush,feedback:Feedback) {
    this.feedback=feedback
    this.g = g
  }
  clear() {
    this.items = []
    this.fxTick = -1
    this.releases.clear()
    this.shakeUntil = 0
  }

  add(f: Frame, self: Side, now: number) {
    // A repeated snapshot can carry the same Q or horn. Record even
    // the join tick, whose old releases we deliberately skip.
    const live = this.releases.accept(f, now)
    this.artifacts.accept(f,self,live)
    const duplicate = f.tick === this.fxTick
    this.fxTick = f.tick
    if (!live) {
      this.items.length = 0
      this.shakeUntil = 0
      return
    }
    if (duplicate) return
    if(f.contacts?.some(c=>c.force==='heavy'||c.force==='shield'))this.shakeUntil=now+90
    for (const e of f.fx) {
      if ((e.kind === 'hit' && e.side === self) || (e.kind === 'parry' && !e.moment) || (e.kind === 'heavy' && !f.soloGrowth))
        this.shakeUntil = now + 105
      const hero=f.heroes[e.side]
      this.items.push({ ...e, start: now, weapon: !hero.back ? hero.weapon : undefined, crown:!!f.basin?.teams[e.side].crown })
    }
  }
  shake(now: number) {
    return Math.max(0, this.shakeUntil - now) * 0.05 * Math.sin(now * 0.37)
  }

  private threat(h: Fighter, mine: boolean, z: number, reduced:boolean, style?: BashStyle) {
    const g = this.g
    g.save()
    g.translate(h.x, h.y * TILT)
    g.scale(1, TILT)
    g.rotate(h.dir)
    if (!mine && h.act !== 'block') {
      const timing = strikeTiming(h, style)
      if (timing) {
        const {spec,move,left,total} = timing
        const progress = 1 - left / total
        if (spec.lane) strikeLane(g,move==='rush'?'rush':'bolt',spec.reach,spec.lane,progress,left,reduced)
        else swingTell(g,spec,move,progress,left,reduced,h.back?undefined:h.weapon)
      }
      g.restore()
      return
    }
    if (h.act === 'bash' && !h.back && isWinding(h)) {
      bashFootprint(g, style ?? 'standard', mine, z, true)
    } else if (h.act === 'heavy' || h.act === 'rush' || h.act === 'windup' || h.act === 'light') {
      playerAim(g,h)
    } else if (h.act === 'block') {
      g.strokeStyle = h.time < 0.17 ? '#fff8ce' : '#91f3ff'
      g.lineWidth = h.time < 0.17 ? 4.5 : 2.8
      g.beginPath()
      g.arc(0, 0, 23, -1.2, 1.2)
      g.stroke()
    }
    g.restore()
  }

  private effect(e: Active, ms: number, reduced: boolean, scale: number, seat?: Side) {
    // Pickups and pledges have their own animations. Reserve the expanding
    // horn ring for a command the player actually sounded.
    if(e.moment && e.moment !== 'drum')return
    const g = this.g
    const c = colors[e.side],
      l = lights[e.side]
    if(e.weapon && (e.kind==='light'||e.kind==='heavy')){
      weaponArc(g,{...e,weapon:e.weapon},ms,reduced,seat===e.side)
      return
    }
    g.save()
    if (seat !== undefined && e.kind === 'bash') {
      // Keep the actual released style through a skipped frame or death.
      g.translate(e.x, e.y * TILT)
      g.scale(1, TILT)
      g.rotate(e.dir)
      if (!reduced && scale >= .7) g.globalAlpha = clamp((245 - ms) / 100, 0, 1)
      const style = BASH_STYLES[e.amount] ?? 'standard'
      bashFootprint(g, style, seat === e.side, scale, false)
      g.restore()
      return
    }
    if (e.kind === 'cleave') {
      const spin = e.amount === SKILLS.whirlwindReach
      const r = spin ? SKILLS.whirlwindReach : SKILLS.slashReach
      const progress = clamp(ms / (spin ? 410 : 310), 0, 1)
      const turn = reduced ? .5 : 1 - (1 - progress) ** 2
      const fade = clamp((1 - progress) * 1.7, 0, 1)
      const accent = seat !== e.side ? '#ff603c' : spin ? gold : '#74f9ff'
      g.translate(e.x, e.y * TILT)
      g.scale(1, TILT)
      g.rotate(e.dir + (turn - .5) * (spin ? tau : 2.5))
      // Only the radius is certain. Landing in empty space still swings the blade.
      g.beginPath()
      g.arc(0, 0, r, 0, tau)
      g.fillStyle = accent
      g.globalAlpha = .25 * (1 - progress)
      g.fill()
      g.lineWidth = 2 / scale
      g.strokeStyle = accent
      g.globalAlpha = fade * .76
      g.stroke()
      g.globalAlpha = fade
      const end = spin ? .94 : 1.76
      const dx = Math.cos(end) + .28, dy = Math.sin(end)
      const inner = Math.atan2(dy, dx)
      for (let i = 0; i < (spin ? 3 : 1); i++) {
        if (i) g.rotate(tau / 3)
        g.beginPath()
        g.arc(0, 0, r, -end, end)
        g.arc(r * -.28, 0, r * Math.hypot(dx, dy), inner, -inner, true)
        g.closePath()
        g.fillStyle = accent
        g.fill()
        g.beginPath()
        g.arc(0, 0, r - 2, -end, end)
        g.lineWidth = 4 / scale
        g.strokeStyle = '#fffdeb'
        g.stroke()
      }
      if (!reduced) {
        const n = spin ? 16 : 9
        for (let i = 0; i < n; i++) {
          g.rotate(tau / n)
          const x = r * (.29 + turn * (.7 + i % 3 * .09))
          line(g, [[x-18, 0],[x, -2],[x+8, 0],[x, 2]], i % 2 ? accent : '#fffceb')
        }
      }
      g.restore()
      return
    }
    g.translate(e.x, e.y * TILT - 7)
    const u = clamp(ms / 265, 0, 1)
    g.globalAlpha = 1 - u
    if (e.kind === 'light' || e.kind === 'heavy' || e.kind === 'bash' || e.kind === 'chop') {
      const move = e.kind === 'chop' ? AXE : MOVES[e.kind]
      const size = move.reach * (0.65 + 0.35 * Math.sqrt(u))
      g.scale(1, TILT)
      g.rotate(e.dir)
      if (e.amount === 1) g.scale(1, -1)
      const a = -move.arc * 0.5 + u * 0.74,
        b = move.arc * 0.5
      g.beginPath()
      g.arc(0, 0, size, a, b)
      g.arc(0, 0, size * (0.8 + u * 0.18), b, a, true)
      g.closePath()
      g.fillStyle = e.kind === 'heavy' ? '#ffde62' : l
      g.fill()
      g.beginPath()
      g.arc(0, 0, size + 1, a, b)
      g.strokeStyle = '#fffcea'
      g.lineWidth = 3
      g.stroke()
    } else if (e.kind === 'rush' || e.kind === 'dash') {
      g.scale(1, TILT)
      g.rotate(e.dir)
      const len = e.kind === 'rush' ? 224 : 128
      const level = e.kind === 'dash' ? clamp(e.amount, 0, 3) : 0
      const trail = level >= 3 ? gold : level >= 2 && e.side === seat ? '#75ffe4' : l
      for (let k = -2; k <= 2; k++) {
        const y = k * (e.kind === 'rush' ? 10 : 5 + level)
        const tip = len * (0.75 + 0.25 * u) - Math.abs(y)
        line(
          g,
          [
            [len * u * 0.66, y],
            [tip, y - 2],
            [tip + 7, y],
            [tip, y + 2],
          ],
          k % 2 ? '#fffad8' : trail,
        )
      }
      for (let i = 0; i < level; i++) {
        const x = 62 + u * 54 - i * 20
        line(g, [[x,-18],[x+14,0],[x,18],[x+7,0]], '#fffdeb', trail, 2)
      }
    } else if (e.kind === 'horn' && seat===e.side) {
      rallyBurst(g,clamp(ms/710,0,1),reduced)
    } else if (e.kind === 'horn' || e.kind === 'parry' || e.kind === 'return') {
      const progress = clamp(ms / (e.kind === 'horn' ? 710 : 360), 0, 1)
      g.globalAlpha = 1 - progress
      g.beginPath()
      g.scale(1, TILT)
      g.arc(0, 0, (e.kind === 'horn' ? 210 : 60) * Math.sqrt(progress), 0, tau)
      g.strokeStyle = gold
      g.lineWidth = 4
      g.stroke()
    }
    if (['guard', 'hit', 'fall', 'parry', 'siege', 'defeat', 'interrupt'].includes(e.kind)) {
      const n = e.kind === 'fall' ? 5 : 13
      const big = e.kind === 'defeat'
      g.globalAlpha = 1 - u
      for (let i = 0; i < n; i++) {
        const a = i * 2.4
        const d = (big ? 70 : reduced ? 8 : 32) * (0.52 + Math.abs(Math.sin(i)) * 0.5) * Math.sqrt(u)
        g.fillStyle = i % 3 === 0 ? c : e.kind === 'parry' || i % 2 === 0 ? gold : '#fffde4'
        g.fillRect(Math.floor(Math.cos(a) * d), Math.floor(Math.sin(a) * d - u * (1 - u) * 28), big ? 5 : 3, 3)
      }
    }
    g.restore()
  }

  private label(x: number, y: number, txt: string, color: string, size: number) {
    const g = this.g
    x = Math.round(x)
    y = Math.round(y)
    g.textAlign = 'center'
    g.font = '800 ' + size + 'px Barlow, "Microsoft YaHei", sans-serif'
    g.lineJoin = 'round'
    g.lineWidth = 3.6
    g.strokeStyle = ink
    g.strokeText(txt, x, y)
    g.fillStyle = color
    g.fillText(txt, x, y)
  }

  draw(
    now: number,
    f: Frame,
    me: Side,
    heroes: Pair<Fighter>,
    scale: number,
    ox: number,
    oy: number,
    dpr: number,
    w: number,
    h: number,
    reduced: boolean,
    text: (key: string) => string,
    locks: Pair<BodyLock>,
    sidebar: boolean,
    locate?:Vec,
    inset=false,
    masks?: readonly DOMRectReadOnly[],
    enemyFeet?: readonly Vec[],
    motions?: ReadonlyMap<number,WarMotion>,
    backdrop?:()=>void,
  ) {
    const g = this.g
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    backdrop?.()
    const trial=f.basin?.onslaught
    const guided=trial&&trial.mode!=='full'
    const focus=trial?.focus||trial?.mode==='simple'
    if(guided){
      // Formation art normally goes above the combat layer. A thorn wall
      // or a bow volley must never cover the hero or the dodge clock here.
      g.save()
      g.globalAlpha=focus?.42:.8
      formationFX(g,f,p=>({x:ox+p.x*scale,y:oy+p.y*scale*TILT}),scale,reduced)
      g.globalAlpha=focusStrength(f)
      g.fillStyle='#0b162c46'
      g.fillRect(0,0,w,h)
      g.restore()
    }
    g.save()
    g.translate(ox, oy)
    g.scale(scale, scale)
    if (f.basin) {
      if(!f.basin?.frontier)drawFires(g,f,me,scale,reduced)
      // Follow the rendered hero for crown, promotion and equipment notices.
      // Combat warnings below still need the exact simulation coordinates.
      const visual = { ...f, heroes }
      wildEffects(g,visual,me,scale,reduced,ox,oy,w,h)
      warArt(g,f,me,reduced)
      if (!inset) {
        this.feedback.draw(g,visual,me,scale,reduced)
        this.artifacts.draw(g,visual,me,reduced)
      }
    }
    if (f.size)
      for (const s of SIDES) {
        if(!s && f.basin?.journey?.founded===false)continue
        const camp = CAMPS[s]
        g.save()
        g.translate(camp.x, camp.y * TILT)
        g.strokeStyle = f.exposed[s] ? '#ffb23f' : lights[s]
        g.lineWidth = 2 / scale
        g.setLineDash([9, 8])
        g.beginPath()
        g.ellipse(0, 0, SIEGE_RADIUS, SIEGE_RADIUS * TILT, 0, 0, tau)
        g.stroke()
        g.scale(1.6, 1.6)
        const era=f.basin?.teams[s].era??0
        // Fly the banner from the wing once the central spire rises.
        const staff = era >= 2 ? (s ? -33 : 33) : 0
        flag(g, staff, -[52,63,55,66][era], s, reduced ? 0 : now / 1000, 20,era)
        g.restore()
      }
    if (f.size)
      for (const s of SIDES) {
        const leader = heroes[s],
          post = leader.post
        const reach = post || (f.growth && leader.order === 'follow') ? guardRadius(f.growth ? f.count[s] : f.size) : 114
        const elapsed = (f.tick - leader.orderTick) / 60
        if (post) {
          g.save()
          g.translate(post.x, post.y * TILT)
          const mine = s === me
          g.beginPath()
          g.ellipse(0, 0, reach, reach * TILT, 0, 0, tau)
          g.fillStyle = mine ? '#ffe5700e' : '#fd553008'
          g.fill()
          g.setLineDash([16, 9])
          g.strokeStyle = '#1e281d96'
          g.lineWidth = 5 / scale
          g.stroke()
          g.lineWidth = 2.6 / scale
          g.strokeStyle = mine ? '#fff097' : lights[s]
          g.stroke()
          g.setLineDash([])
          // The flag stays planted in world space until the next order.
          g.beginPath()
          g.ellipse(0, 0, 12, 6, 0, 0, tau)
          g.fillStyle = '#152238bd'
          g.fill()
          g.strokeStyle = mine ? gold : lights[s]
          g.lineWidth = 2
          g.stroke()
          g.scale(1.2, 1.2)
          flag(g, 0, 0, s, reduced ? 0 : now / 1000, 44)
          g.restore()
        }
        if (s === me && leader.orderTick && elapsed < 0.65 && !reduced) {
          const center = post ?? leader
          const radius = 24 + (reach - 24) * Math.sqrt(elapsed / 0.65)
          g.save()
          g.globalAlpha = 1 - elapsed / 0.65
          g.strokeStyle = '#fff190'
          g.lineWidth = 4 / scale
          g.beginPath()
          g.ellipse(center.x, center.y * TILT, radius, radius * TILT, 0, 0, tau)
          g.stroke()
          g.restore()
        }
      }
    if (f.basin) {
      fieldDetails(g, f, me, scale, now, reduced, locate, {ox,oy,w,h,sidebar,inset,heroes,masks,enemyFeet,motions})
      const actor = heroes[me]
      // Auto can retain an aim point at the victim's pre-push position.
      const spent = actor.guide && actor.slot === -1 && f.releases.some(
        e => e.technique && e.side === me && e.slot === actor.slot && e.serial === actor.life,
      )
      if (!spent) targeting(g, actor, f.basin.zones, scale)
    }
    if(f.basin&&!inset)orderCue(g,f,me,heroes[me],scale,reduced)
    const reaction=escapeCue(f,me)
    const landing=guided&&reaction?.ready&&!inset?trial.landing:undefined
    if(focus&&!reaction?.zone)hostileWarnings(g,f,me,scale,reduced)
    const axe = f.chops[foe(me)]
    const unit = axe && f.armies[foe(me)][axe.slot]
    if (axe && unit?.hp) {
      const t = clamp(axe.time / AXE.wind, 0, 1)
      g.save()
      g.translate(unit.x, unit.y * TILT)
      g.scale(1, TILT)
      g.rotate(axe.dir)
      swingTell(g,AXE,'axe',t,AXE.wind-axe.time,reduced)
      g.restore()
    }
    for (const side of SIDES) {
      const hero = heroes[side]
      if (hero.hp <= 0) continue
      const bash = f.basin && !hero.back && hero.act === 'bash'
        ? f.basin.teams[side].bashStyle ?? 'standard'
        : undefined
      // Ground targeting is shared. Do not shift a Q with local movement prediction.
      if(side===me && f.soloGrowth && !hero.back && (hero.act==='windup' || hero.act==='heavy'))
        gather(g,hero,!!f.basin?.teams[side].crown,reduced)
      else this.threat(bash ? f.heroes[side] : hero, me === side, scale, reduced, bash)
      const released = f.releases.some(e=>e.side===side && e.slot===hero.slot && e.variant!=='impact')
      if (side === me && !released && !locks[side] && !bash &&
          !['block','dash','stagger','heavy','windup','rush'].includes(hero.act))
        weaponCue(g,hero,scale)
    }
    this.items = this.items.filter((e) => now - e.start < 800)
    for (const e of this.items) {
      const ms = now - e.start
      if (ms < 275 || (e.kind === 'cleave' && ms < 410) || e.kind === 'horn' || e.kind === 'return' || e.kind === 'parry')
        this.effect(e, ms, reduced, scale, f.basin ? me : undefined)
    }
    if(f.basin&&(!focus||reaction?.zone))hostileWarnings(g,f,me,scale,reduced,reaction?.zone)
    for (const side of [foe(me), me]) {
      const hero = heroes[side]
      if (hero.hp <= 0) continue
      g.save()
      g.translate(hero.x, hero.y * TILT)
      // Leave the sprite readable even when it stands in two danger areas.
      g.globalCompositeOperation = 'destination-out'
      g.beginPath()
      const spotlight=guided&&side===me
      g.ellipse(0, -10, spotlight?17:10, spotlight?20:13, 0, 0, tau)
      g.fillStyle = spotlight?'#000':'#000c'
      g.fill()
      g.globalCompositeOperation = 'source-over'
      g.beginPath()
      g.ellipse(0, 1, 14, 5, 0, 0, tau)
      g.lineWidth = Math.max(2, 4 / scale)
      g.strokeStyle = '#13192eb3'
      g.stroke()
      g.lineWidth = Math.max(1, 2.2 / scale)
      g.strokeStyle = me === side ? (reaction&&!guided?'#ff795b':'#ffe958') : '#ff5945'
      g.stroke()
      g.restore()
    }
    this.releases.draw(g, me, scale, now, reduced)
    g.restore()
    for (const s of [foe(me), me]) {
      const hero = heroes[s]
      if (hero.hp <= 0) continue
      // The chevron would cover the passenger's face inside the beam.
      if (s === 0 && f.basin?.journey?.harvest?.flight !== undefined) continue
      // Keep the player's chevron and opposing health bar above the new
      // crest, including when the player takes control of a taller unit.
      const crest = f.basin?.teams[s].legend ? 45 * scale : 0
      const x = ox + hero.x * scale,
        y = oy + hero.y * TILT * scale - Math.max(markHeight(hero, scale), crest)
      if (f.basin && x > 0 && x < w && y > 0 && y < h)
        readyMarks(g, f.basin.teams[s], f.tick, hero, heroes[foe(s)], s === me, x, y)
      if(locks[s]?.state==='exposed')
        this.label(x,oy+hero.y*TILT*scale+31,say('Exposed','破绽'),'#ffc897',14)
      if (s === me) {
        if(!inset&&f.basin){
          const badgeY=Math.round(oy+hero.y*TILT*scale-21*scale)
          if(protectedHere(f,me))wardBadge(g,Math.round(x-13*scale-11),badgeY,f.tick,reduced)
          if(healingHere(f,me))healingBadge(g,x+13*scale+11,badgeY)
        }
        if(!inset)this.releases.badge(g,hero,{scale,ox,oy,width:w,height:h,sidebar},now)
        if(reaction&&!inset&&!guided)drawCue(g,reaction,x,oy+hero.y*TILT*scale+Math.min(119,48+scale*42,h*.28))
        const yy = y - (reduced ? 3 : 4 + 2 * Math.sin(now * 0.005))
        // The upward gold arrows take the place of the downward pointer.
        if(landing&&landing.x===f.heroes[me].x&&landing.y<f.heroes[me].y){
          if(s===0&&f.basin?.journey)oathBadge(g,f,x,yy,reduced)
          continue
        }
        line(
          g,
          [
            [x - 10, yy - 14],
            [x + 10, yy - 14],
            [x + 10, yy - 10],
            [x, yy],
            [x - 10, yy - 10],
          ],
          '#ffbf29',
          ink,
          2.5,
        )
        line(
          g,
          [
            [x - 9, yy - 13],
            [x + 9, yy - 13],
            [x + 9, yy - 10],
            [x, yy - 4],
            [x - 9, yy - 10],
          ],
          gold,
        )
        line(
          g,
          [
            [x - 9, yy - 13],
            [x + 9, yy - 13],
            [x + 9, yy - 11],
            [x - 9, yy - 11],
          ],
          '#fffceb',
        )
        if (s === 0 && !inset && f.basin?.journey) oathBadge(g, f, x, yy, reduced)
      } else {
        const life = hero.hp / (hero.kind ? TYPES[hero.kind].hp : hero.back ? SOLDIER_HP : maxHealth(hero))
        if (f.soloGrowth) enemyHealth(g, x, y - 10, 46, life)
        else {
          g.fillStyle = ink
          g.fillRect(x - 23, y - 11, 46, 7)
          g.fillStyle = colors[s]
          g.fillRect(x - 22, y - 10, 44 * life, 5)
        }
        if (x < 16 || x > w - 16 || y < 36 || y > h - 12) {
          const dx = x - w / 2,
            dy = y - h / 2
          const m = Math.min((w / 2 - 27) / Math.abs(dx), (h / 2 - 94) / Math.abs(dy))
          g.save()
          g.translate(w / 2 + m * dx, h / 2 + m * dy)
          g.rotate(Math.atan2(dy, dx))
          line(
            g,
            [
              [11, 0],
              [-6, -9],
              [-3, 0],
              [-6, 9],
            ],
            colors[foe(me)],
            ink,
            2,
          )
          g.restore()
        }
      }
    }
    if (f.size)
      for (const s of SIDES) {
        const x = ox + CAMPS[s].x * scale,
          y = oy + (CAMPS[s].y * TILT - [125,147,156,185][f.basin?.teams[s].era??0]) * scale
        g.fillStyle = ink
        g.fillRect(x - 43, y, 86, 9)
        g.fillStyle = colors[s]
        g.fillRect(x - 41, y + 2, (f.camps[s] / CAMP_HP) * 82, 5)
      }
    // A parry can be immediately followed by the horn. Keep the newest
    // message nearest its actor and move older captions above it in screen
    // pixels, including at minimum zoom. No extra animation in reduced mode.
    const captions: { x: number; y: number; width: number }[] = []
    for (let i = this.items.length - 1; i >= 0; i--) {
      const e = this.items[i]
      const damage = e.kind === 'hit'
      if(focus&&damage)continue
      if (!damage && !notices.includes(e.kind)) continue
      const age = clamp((now - e.start) / 800, 0, 1)
      const label = damage ? '−' + e.amount : e.moment ? caption(e.moment) : text(e.kind)
      if (!label) continue
      const x = ox + e.x * scale + (damage ? (Math.cos(e.dir) < 0 ? -30 : 30) : 0)
      const width = label.length * (/[^\x00-\x7F]/.test(label) && !damage ? 9 : 6) + 4
      let y = oy + e.y * TILT * scale - Math.max(48, 39 * scale) - (damage ? 0 : 15)
      if (!reduced) y -= Math.sqrt(age) * 50
      for (const c of captions)
        if (Math.abs(c.x - x) < c.width + width && Math.abs(c.y - y) < 23) y = c.y - 23
      captions.push({ x, y, width })
      g.globalAlpha = clamp(2.4 - 2.4 * age, 0, 1)
      this.label(x, y, label, damage ? e.side === me ? '#ffb9a5' : '#fffcea' : gold, damage ? 18 : 17)
    }
    g.globalAlpha = 1
    if(guided&&reaction&&!inset){
      const x=ox+heroes[me].x*scale,y=oy+heroes[me].y*TILT*scale
      const hero=f.heroes[me],end=landing
      let keys=''
      if(end){
        g.save()
        g.translate(Math.round(x),Math.round(y))
        keys=landingMark(g,hero,end,scale,f.tick,reduced)
        g.restore()
      }
      // Move the timer opposite a southward roll so it can't hide the boot.
      const sign=end&&end.y>hero.y?-1:1
      const cue=reaction.ready&&!end?
        {...reaction,ready:false,name:reaction.name+say(' · No clear roll',' · 暂无安全落点')}:reaction
      drawCue(g,cue,x,y+sign*Math.min(119,48+scale*42,h*.28),keys)
    }
  }
}
