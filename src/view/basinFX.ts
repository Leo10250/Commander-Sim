import { captureReadout } from './capture'
import { cityGuardTell } from './citySigns'
import { compactSiege, siegeDefenders, siegeGuide, type SiegeMark } from './siegeTargets'
import { siteProduction } from './siteYield'
import { worldTarget } from './targetMarks'
import { BANNER_RADIUS } from '../game/kingdom'
import { fieldLabels, priorityLabel } from './fieldLabels'
import type { WarMotion } from './warArt'
import { awaken, recovery, artifactCast } from './ancient'
import { rescuedBy } from '../game/expedition'
import { expeditionWork } from './recoveryArt'
import { settlementText } from './kingdom'
import { deck, practiceTower, siegeArt } from './siegeArt'
import { illustration } from './scenery'
import { dreadFX, quakeTell } from './dreadFX'
import { callerScale, giantScale } from './dreadArt'
import { GIANT_OPEN_TICKS } from '../game/giants'
import { householdDoor } from './homestead'
import { sectors } from './territory'
import { activity, resumeAt } from '../game/activity'
import { visibility } from '../game/vision'
import { wildMarks } from './wildGuide'
import { matriarch, STARFALL_RADIUS, WILD_ID } from '../game/wilderness'
import { mapFog, fireMarks } from './mapFog'
import { armyColor, cartPins, mapText, townPin } from './mapPlayers'
import { squadSeat } from './standards'
import { alliedZone, playerColor, postSeat, siteSeat } from './playerColors'
import { kingdomBanner } from './townFlags'
import { otherSiteColor } from './frontierText'
import { weatherMarks, watch } from './weather'
import { stormMap } from './stormArt'
import { discoverable } from '../game/discoveries'
import {leaving,landingPost} from '../game/ferry'
import { ERAS, TYPES, type BasinView, type Mob, type Owner, type Zone } from '../game/content'
import { EnemyRanks, enemyHealth } from './enemyHealth'
import { CAMPS, CAMP_HP, MID, SIDES, TILT, foe, homeSign, clamp, dist2, type Fighter, type Frame, type Side, type Vec } from '../game/model'
import { armedPost, canBuild, hasCamp, fortification, roadFind, producer, serviceAction, buildingRadius, shotRange, wallOffsets, PIERS, BANK, CROSSINGS, FROST, SITE_RADIUS, choices, keyVillage, techLevel, townRecruitment } from '../game/map'
import { detail, t, type Word } from '../i18n'
import { colors, lights, type Brush } from './art'
import { buildingAt, join, say, siteName, thresholdText } from './insight'
import { homeArrivals } from './growth'
import { danger as combatDanger } from './guidance'
import { edgeOf, layout, solid } from '../game/rampart'
import { previewCircuit } from './ramparts'
import { tactics } from '../tactics'
import { flag } from './terrain'
import { careSite } from './aid'
import { isSpecial, majorDetails } from './majorFX'
import { allyTell } from './allyTell'
import { burningGround, diveTell } from './diveTell'
import { blastTell } from './blastTell'
import { laneTell } from './laneTell'
import { trapTell } from './trapTell'
import { wardTell } from './wardTell'
import { simpleTell } from './simpleTell'
import { CARE } from '../game/care'
import { lob } from './releaseAim'
import { AURA_RADIUS, affected, breathFan } from '../game/skirmish'

function unclaimedRelic(v: BasinView, s: Side, p: BasinView['sites'][number]) {
  return !p.spent && (p.name === 'ruins' || p.name === 'shrine') && !v.teams[s].legend && !v.teams[s].relic
}

// Leads are public. The family changes a ruin's clue, never its reward.
export function lead(v: BasinView, s: Side, i: number) {
  const p = v.sites[i]
  if (p.rescue) return rescuedBy(v, s, p.rescue) ? say('Family home', '家人已安家') : say('Family rescued', '家人已获救')
  if (p.spent) return say('Already claimed', '已领取')
  if (unclaimedRelic(v, s, p)) return say('Claim to discover a relic', '占领后发现奇珍')
  if (p.name === 'ruins') {
    const k = v.teams[s].primary
    return k === 'industry' ? say('Brass gears · Device or art', '黄铜齿轮 · 装置或秘技')
      : k === 'savage' ? say('Carved tusk · Device or art', '雕牙 · 装置或秘技')
      : k === 'arcane' ? say('Runes · Device or art', '符文 · 装置或秘技')
      : say('F Device or V Lost art', 'F 装置或 V 秘技')
  }
  return detail(p.name)
}

const ink = '#11203a',
  gold = '#ffe176',
  violet = '#eda3ff',
  danger = '#ff3929'
const tau = Math.PI * 2
const paint = (o: Owner) => (o === -1 ? '#ffe8aa' : lights[o])
const team = (o: Owner) => (o === -1 ? '#fff2c3' : colors[o])
const translate = (g: Brush, p: Vec) => g.translate(p.x, p.y * TILT)
const lane = (z: Zone) => z.kind === 'charge' || z.kind === 'beam' || z.kind === 'bolt'

const roofVolley = (z: Zone) => z.kind === 'volley' && z.source === -1 && z.owner !== -1

function drakeBreath(g: Brush, z: Zone, age: number, quiet: boolean, own: boolean) {
  const mouth = z.x + (z.tx < z.x ? -20 : 20)
  const height = z.y - 22/TILT
  for (const [i,p] of breathFan(z).entries()) {
    for (let n=quiet?0:10;n>=0;n--) {
      const t = age - n*.021
      if (t<0 || (i && t<.25)) continue
      const fork = Math.max(0,(t-.25)/.75)**1.5
      const x = Math.round(mouth+(z.tx-mouth)*t+(p.x-z.tx)*fork)
      const y = Math.round(height+(z.ty-height)*t+(p.y-z.ty)*fork-(quiet?0:20*Math.sin(Math.PI*t)))
      const r = Math.max(1,(i?6:8)-Math.floor(n*.64))
      g.fillStyle = own ? (n>6?'#4fb9ffc0':'#1461c0') : n>6 ? '#db3054a8' : '#ec3b22'
      g.fillRect(x-r,y-r,r*2,r*2)
      g.fillStyle = own ? (n<3?'#fff4aa':'#7df1ff') : n<3 ? '#ffdd57' : '#ff8824'
      g.fillRect(x-r+1,y-r+1,r*2-2,r*2-2)
      if (!n) {
        g.fillStyle='#ffffd1'
        g.fillRect(x-r+2,y-2,2*r-4,4)
        g.fillRect(x-2,y-r+2,4,2*r-4)
      }
    }
  }
}

function threat(g: Brush, z: Zone, f: Frame, side: Side, scale: number, quiet: boolean, originVisible = true) {
  const own = alliedZone(f,side,z)
  const a = clamp(1 - z.left / z.total, 0, 1)
  g.save()
  g.scale(1, TILT)
  if (!own && z.kind === 'dive') {
    diveTell(g, z, scale, quiet)
    g.restore()
    return
  }
  if (!own && (z.kind==='fire'||z.kind==='trap'||lane(z))) {
    if(z.kind==='fire')burningGround(g,z,quiet,scale)
    else if(z.kind==='trap')trapTell(g,z,scale)
    else laneTell(g,z,scale,quiet)
    g.restore()
    return
  }
  if (z.kind === 'shot' || z.kind === 'arrow') {
    const dx = z.tx - z.x,
      dy = z.ty - z.y,
      d = Math.max(1, Math.hypot(dx, dy))
    const x = z.x + dx * a,
      y = z.y + dy * a - 13 - (z.kind === 'arrow' ? 35 * Math.sin(Math.PI * a) : 0)
    const k=z.trail
    if (k === 'stormRay') {
      g.beginPath()
      for (let i = 0; i <= 6; i++) {
        const f = Math.max(0, a - Math.min(a, 66 / d) * (1 - i / 6))
        const j = i > 0 && i < 6 ? (i % 2 ? 3 : -3) : 0
        g.lineTo(z.x + dx * f + j * dy / d, z.y + dy * f - 13 - j * dx / d)
      }
      g.lineWidth = 4.8
      g.strokeStyle = own?'#139bea':'#bd3044'
      g.stroke()
      g.lineWidth = 2
      g.strokeStyle = own?'#adfff6':'#ffb36a'
      g.stroke()
      g.fillStyle = '#efffff'
      g.fillRect(x - 3, y - 3, 6, 6)
      g.restore()
      return
    }
    const laser=k==='laser'||k==='interceptor'||k==='aegisDrone'||k==='scout'
    const arc=k==='mage'||k==='tempest'||k==='spellblade'
    const heal=k&&TYPES[k].attack==='heal'
    const trail=heal?(own?'#80ffbe':'#d6bdda'):own?
      (laser||arc?'#94e5ff':'#ffe490'):arc?'#ed90c9':k==='spitter'?'#baf45a':'#ff7740'
    const length=laser?49:k==='thrower'?28:heal?9:k==='gunner'?22:k==='spitter'?8:18
    g.strokeStyle = trail
    g.lineWidth = laser?3:k==='spitter'?5:2.5
    g.beginPath()
    g.moveTo(x - (dx / d) * length, y - (dy / d) * length)
    if(arc)g.lineTo(x - (dx / d)*9 + dy/d*4, y - (dy / d)*9 - dx/d*4)
    g.lineTo(x, y)
    if(!heal){
      g.save()
      g.lineWidth+=2
      g.strokeStyle=own?'#2144ac':'#75233a'
      g.stroke()
      g.restore()
    }
    g.stroke()
    if(heal){
      if(own){
        g.fillStyle='#0b6348'
        g.fillRect(x-7,y-3,14,6)
        g.fillRect(x-3,y-7,6,14)
        g.fillStyle='#baff69'
        g.fillRect(x-4,y-13,3,4)
        g.fillRect(x+3,y-11,3,3)
      }
      g.fillStyle=own?'#fcffda':'#c4ffea'
      g.fillRect(x-5,y-1.5,10,3)
      g.fillRect(x-1.5,y-5,3,10)
    }else{
      g.fillStyle = '#fff9c7'
      g.fillRect(x - 2, y - 2, 4, 4)
      if(k==='gunner'||k==='spitter'||k==='fireBow') {
        g.fillStyle=trail
        g.fillRect(x-(dx/d)*29-2,y-(dy/d)*29-3,4,4)
      }
    }
    g.restore()
    return
  }
  const ongoing = z.kind === 'fire' || z.kind === 'trap'
  // Enemy footprints are composited last, including over allied fire.
  if(own)allyTell(g,z,scale,quiet,!!f.partner)
  else blastTell(g,z,scale,quiet)
  if (!ongoing && !lane(z)) {
    if (z.kind==='spell' && z.source===-1 && z.radius===STARFALL_RADIUS) {
      const fall=quiet?0:1-a*a
      for(let i=quiet?0:6;i>=0;i--){
        const x=z.tx+fall*86+i*5,y=z.ty-fall*229-i*13,r=10-i
        g.fillStyle=own?(i>3?'#3570fd99':'#83d9ff'):i>3?'#985afa80':'#eb90ff'
        g.fillRect(x-r,y-r,r*2,r*2)
        if(i===0){
          g.fillStyle='#fff8d0'
          g.fillRect(x-3,y-15,6,30)
          g.fillRect(x-13,y-3,26,6)
          g.fillRect(x-6,y-6,12,12)
        }
      }
    }
    if (originVisible && z.kind === 'shell' && z.trail === 'sunwing') {
      for (let i = quiet ? 0 : 5; i >= 0; i--) {
        const f = Math.max(0, a - i * .034)
        const x = z.x + (z.tx - z.x) * f, y = z.y + (z.ty - z.y) * f - 28 * (1 - f) - 56 * Math.sin(f * Math.PI)
        const r = 7 - i
        g.fillStyle = own ? (i>2?'#2280ccd0':'#82f0ff') : i > 2 ? '#fa482acf' : '#ffae27'
        g.fillRect(x - r, y - r, r * 2, r * 2)
        if (!i) {
          g.fillStyle = '#fffacf'
          g.fillRect(x - 4, y - 4, 8, 8)
        }
      }
    }
    else if (originVisible && z.kind === 'shell') {
      if (z.trail === 'fireDrake') drakeBreath(g,z,a,quiet,own)
      else lob(g,z,scale,quiet,own)
    }
    if (z.kind === 'volley') {
      if (originVisible && (roofVolley(z)||own) && !quiet) {
        // A troop volley starts at the bow, a camp salvo at the roof.
        // All arrows land on the same simulation frame.
        const lift=roofVolley(z)?82:16
        for (let i = 0; i < (roofVolley(z)?7:5); i++) {
          const t = clamp((a - i * .027) / (1 - i * .027), 0, 1)
          const dx = z.tx - z.x + Math.cos(2.4 * i) * i * 7
          const dy = z.ty - z.y + Math.sin(2.4 * i) * i * 7 + lift
          const x = z.x + dx * t, y = z.y - lift + dy * t - 92 * Math.sin(Math.PI * t)
          const d = Math.atan2(dy - 92 * Math.PI * Math.cos(Math.PI * t), dx)
          g.save()
          g.translate(x, y)
          g.rotate(d)
          g.fillStyle = ink
          g.fillRect(-22, -2.5, 23, 5)
          g.fillStyle = own ? '#ffe490' : danger
          g.fillRect(-21, -1, 20, 2)
          if(own){
            g.fillStyle='#3789ed'
            g.fillRect(-23,-4,6,8)
            g.fillStyle='#8ceaff'
            g.fillRect(-22,-3,3,6)
          }
          g.fillStyle = '#fff8cf'
          g.fillRect(-3, -2, 5, 4)
          g.restore()
        }
      }
    }
  }
  g.restore()
  if (own && z.source===-1 && !z.trail) artifactCast(g,z,quiet)
}

type FieldBounds = { ox:number; oy:number; w:number; h:number; sidebar:boolean; inset?:boolean; heroes: readonly Fighter[]; masks?: readonly DOMRectReadOnly[]; enemyFeet?: readonly Vec[]; motions?: ReadonlyMap<number,WarMotion>; original?:boolean }

export function markHeight(hero: Fighter, scale: number) {
  const tall = hero.kind && (TYPES[hero.kind].major || hero.kind==='horseBow' || hero.kind==='drakeKnight')
  return Math.max(26, (tall ? 45 : 32) * scale)
}

function capturePanel(g:Brush, view:FieldBounds, at:Vec, z:number, dy:number, title:string,
    note:string, color:string, progress:number) {
  if(view.inset||!fieldLabels(g))return false
  const x=view.ox+at.x*z,y=view.oy+at.y*TILT*z
  const heading='800 15px Barlow,"Microsoft YaHei",sans-serif'
  const caption='700 13px Barlow,"Microsoft YaHei",sans-serif'
  g.save()
  g.font=heading
  const nameWidth=g.measureText(title).width
  g.font=caption
  const half=Math.ceil(Math.max(nameWidth,g.measureText(note).width)/2)+12
  g.restore()
  if(half*2+12>view.w||x<0||x>view.w||y<0||y>view.h)return false
  const cx=Math.round(clamp(x,half+6,view.w-half-6))
  const high=Math.round(y+dy*z-40)
  const height=progress?50:45
  for(const top of [high,high-52,high+52,Math.round(y+42)]){
    if(top<5||top+height>view.h-5)continue
    const box={left:cx-half,right:cx+half,top,bottom:top+height}
    if(priorityLabel(g,box,()=>{
      g.save()
      g.fillStyle='#0b1a30f5'
      g.fillRect(box.left,top,half*2,height)
      g.fillStyle=color
      g.fillRect(box.left,top,half*2,2)
      g.font=heading;g.textAlign='center';g.textBaseline='middle'
      g.fillText(title,cx,top+14)
      g.fillStyle='#fff5d2';g.font=caption
      g.fillText(note,cx,top+33)
      if(progress){
        g.fillStyle='#35445a';g.fillRect(box.left+3,top+44,half*2-6,4)
        g.fillStyle=color;g.fillRect(box.left+3,top+44,Math.max(1,(half*2-6)*progress),4)
      }
      g.restore()
    }))return true
  }
  return false
}

// Names sit in screen pixels even when zoomed. Cull whole words at the
// field and Works boundaries. Keep targeting and danger marks uncropped.
function fieldText(g: Brush, scale: number, view?:FieldBounds) {
  const left=view?.sidebar ? clamp(view.w*.30,345,446)+20 : 3
  const names: { x:number; top:number; bottom:number; half:number }[] = []
  // Reserve the visible bodies and their chevron/health strip before
  // laying out world labels. Use the interpolated positions being drawn.
  if (view && !view.inset) {
    if (view.masks) for (const rect of view.masks) {
      names.push({
        x: rect.left + rect.width / 2, half: rect.width / 2 + 2,
        top: rect.top - 7, bottom: rect.bottom + 18,
      })
    }
    for (const actor of view.heroes) {
      if (!actor.hp) continue
      const x = view.ox + actor.x * scale, y = view.oy + actor.y * TILT * scale
      const lift = markHeight(actor, scale)
      names.push({ x, top: y - lift - 25, bottom: y + 15 * scale + 16, half: Math.max(36, lift) })
    }
  }
  return (at: Vec, dy: number, what: string, color = gold, size = 14) => {
    if (view?.inset) return
    const x=view ? view.ox+at.x*scale : 0, base=view ? view.oy+at.y*TILT*scale : 0
    let space=Infinity
    if(view){
      const y=base+dy*scale
      space=Math.min(x-left,view.w-x-3)
      if(y<size+2||y>view.h-6||space<size*.25)return
    }
    g.save()
    translate(g, at)
    g.scale(1 / scale, 1 / scale)
    g.font = '800 ' + size + 'px Barlow,"Microsoft YaHei",sans-serif'
    if(space*2<what.length*size*1.2+4 && g.measureText(what).width+4>2*space){
      g.restore()
      return
    }
    g.textAlign = 'center'
    g.lineJoin = 'round'
    g.lineWidth = 3.5
    let yy = dy * scale
    if (view && what.length > 1) {
      // Already placed flag directions win over loot and work captions.
      // Move secondary labels by whole lines, or leave just the icon.
      const half=Math.min(what.length*size*.53+7,space)
      const initial = base + yy
      let line = initial
      for (let i = 0; i < 4; i++) {
        let edge = line
        for (const n of names)
          if (Math.abs(n.x-x)<n.half+half && edge>n.top && edge<n.bottom) edge = n.top
        if (edge === line) break
        if (i === 3 || edge < size + 2 || initial - edge > 85) { g.restore(); return }
        line = edge
      }
      yy = line - base
      names.push({x,top:line-19,bottom:line+19,half})
      fieldLabels(g)?.push({left:x-half,right:x+half,top:line-size-2,bottom:line+4})
    }
    // Align the baseline after projecting both the actor and camera.
    const xx = Math.round(x)-x
    if(view)yy = Math.round(base+yy)-base
    g.strokeStyle = ink
    g.fillStyle = color
    g.strokeText(what, xx, yy)
    g.fillText(what, xx, yy)
    g.restore()
  }
}

export function fieldDetails(g: Brush, f: Frame, me: Side, scale: number, now: number, quiet: boolean, locate?:Vec, view?:FieldBounds) {
  const v = f.basin
  if (!v) return
  const simple=v.onslaught?.mode==='simple',compact=simple||v.onslaught?.focus
  const original=view?.original??false
  const works=canBuild(v,me)
  const h = f.heroes[me]
  const opponent=f.heroes[foe(me)]
  const fighting=combatDanger(f,me)||(opponent.hp>0 && dist2(h,opponent)<240**2)
  const service=!locate&&!fighting&&careSite(f,me)
  const focus=locate??h
  const nearAsset=(p:Vec)=>SIDES.some(s=>{
    const u=f.armies[s][v.teams[s].major]
    return u?.hp&&Math.abs(p.x-u.x)*scale<95&&Math.abs(p.y-u.y)*scale<80
  })
  siegeArt(g,f,quiet,(p,margin)=>{
    if(!view)return true
    const x=view.ox+p.x*scale,y=view.oy+p.y*TILT*scale,extent=margin*scale
    return x>=-extent&&y>=-extent&&x<=view.w+extent&&y<=view.h+extent
  },now,me)
  const text=fieldText(g,scale,view && f.partner ? {...view, heroes:[...view.heroes, f.partner]} : view)
  // Even an allied ward only reduces damage. Put protection under every
  // hazard, regardless of the order in which the spells were cast.
  if(v.teams[me].ward>0&&h.hp>0){
    g.save()
    const center=view?.heroes[me]??h
    g.scale(1,TILT)
    wardTell(g,{tx:center.x,ty:center.y,radius:AURA_RADIUS},scale,true,quiet,f.tick,original)
    g.restore()
  }
  for (const z of v.zones) if (z.kind === 'ward') {
    g.save()
    const own=alliedZone(f,me,z)
    if(compact&&!own)g.globalAlpha*=.28
    g.scale(1, TILT)
    wardTell(g, z, scale, own, quiet, f.tick, original)
    g.restore()
    if (own && z.source === -1 && !z.trail) artifactCast(g,z,quiet)
  }
  const ranks = f.soloGrowth && view ? new EnemyRanks(scale, view, TILT, original) : undefined
  const specialists=[new Set<number>(),new Set<number>()]
  for(const k of v.journey?.diaspora?.members??[])if(k.soldier!==undefined&&k.side!==undefined)
    specialists[k.side].add(k.soldier)
  const receipt = f.growth && hasCamp(v,me) && !fighting && !f.exposed[me] && homeArrivals(f, me)
  if (receipt && !nearAsset(CAMPS[me])) {
    // Keep the labels on the rear side of the gate, away from the march.
    // Stack in screen pixels so both survive a shared beat at minimum zoom.
    const home = { x: CAMPS[me].x - homeSign(me) * 32, y: CAMPS[me].y }
    const dy = 18 + 14 / scale
    const gap = ((h.y - home.y) * TILT - dy) * scale
    if (!h.hp || Math.abs(home.x - h.x) * scale > 84 || gap < -24 || gap > 46 * scale + 52) {
      if (receipt.first) text(home, dy, receipt.first, '#a8ffcf')
      if (receipt.wave) text(home, dy + (receipt.first ? 17 / scale : 0), receipt.wave, '#a5dcff')
    }
  }
  const bar = (at: Vec, dy: number, amount: number, color: string, w = 52) => {
    g.fillStyle = ink
    g.fillRect(at.x - w / 2 - 2, at.y * TILT + dy - 2, w + 4, 7)
    g.fillStyle = color
    g.fillRect(at.x - w / 2, at.y * TILT + dy, w * clamp(amount, 0, 1), 3)
  }
  const ring = (p: Vec, r: number, col: string, progress = 1) => {
    g.beginPath()
    g.ellipse(p.x, p.y * TILT, r, r * TILT, 0, -Math.PI / 2, tau * progress - Math.PI / 2)
    g.strokeStyle = col
    g.stroke()
  }
  if (v.teams[me].household && !fighting) {
    const porch = householdDoor(me)
    if (dist2(focus, porch) < 230 ** 2 && !nearAsset(porch)) {
      const market = v.teams[me].household === 'market'
      const compact = scale < .9
      const riders = compact || market ? 0 :
        v.sites.reduce((n, p) => n + (p.rescue && rescuedBy(v, me, p.rescue) ? p.rescue.riders.length : 0), 0)
      const label = market ? (compact ? say('Market', '集市') : say('Village market', '村庄集市')) :
        join(say('Family home','新居'), riders > 0 && (riders + say(' trained riders',' 人转为骑兵')))
      const below = (h.y - porch.y) * TILT
      // The first production row's names sit 55 world units below the
      // doorstep. Stay halfway between them, or above the commander.
      const atDoor = below > 4 && below < 27 + 49/scale && Math.abs(h.x-porch.x)*scale < (compact ? 56 : 115)
      const y = atDoor ? -42 - 20/scale : Math.min(27, 29/scale)
      text(porch,y,label,'#ffe99d',13)
    }
  }
  if(v.event)weatherMarks(g,f,v.event,quiet,scale)
  if (v.freeze) {
    g.fillStyle = '#a7ecf7ca'
    g.fillRect(MID.x - BANK, FROST * TILT - 52, 2 * BANK, 104)
    for (let i = 0; i < 12; i++) {
      g.fillStyle = '#ecfcff'
      g.fillRect(MID.x + Math.sin(i * 4) * 39, FROST * TILT - 45 + 8 * i, 16, 2)
    }
    text({ x: MID.x, y: FROST }, -60, t('freeze'))
  }
  for (const [i, p] of v.sites.entries()) {
    const owned = p.owner !== -1
    const friendly=p.owner===me
    const nearby = dist2(p, h) < 268 ** 2
    const rare = unclaimedRelic(v, me, p)
    const ancient = p.name==='ruins' || p.name==='shrine'
    const lit = ancient && (!!p.progress || (p.raisedAt !== undefined && p.owner !== -1 && f.tick-p.raisedAt < 84))
    const recovering = (ancient || p.name==='den') && v.loot.some(l=>l.x===p.x && l.y===p.y)
    const seen=visibility(f,me,p)===2
    if(!seen && v.journey?.realms && p.owner===0)continue
    if (lit && seen) awaken(g,p,f.tick,quiet)
    const working=!ancient && seen && expeditionWork(g,p,f.tick,quiet)
    const banner=kingdomBanner(v.journey,siteSeat(v,i))
    const dye=banner?.dye
    const color = rare ? gold : dye?.ink ?? paint(p.owner)
    const era=p.owner===-1?0:v.teams[p.owner].era
    const town=p.name==='ashwick'||p.name==='bramble'||p.name==='outpost'
    if(v.frontier && town)continue
    const labelY = p.name === 'keep' ? (era>=2?-130:-108) : town ? -[62,68,90,106][era] : -62
    // Keep both capture labels together above the live fighter and arrow.
    let dy = lit ? -133 : working ? -114 : labelY
    // The marker is in CSS pixels above a zoomed body. Preserve both, even
    // when one of the two leaders is a mounted archer or a tall major.
    for (const actor of f.heroes) {
      if (!actor.hp || Math.abs(p.x-actor.x)*scale >= 158) continue
      const gap = ((p.y - actor.y) * TILT + dy) * scale
      const above = 45*scale + 29
      if (gap > -above && gap < 50) dy -= (gap + above) / scale
    }
    g.save()
    g.setLineDash([9, 8])
    g.lineWidth = 2 / scale
    const perimeter = dye?.base ?? color
    ring(p, SITE_RADIUS, nearby ? perimeter : perimeter + 'a8')
    if (rare && !lit) {
      g.save()
      translate(g, p)
      g.translate(32, -38 + (quiet ? 0 : Math.round(3 * Math.sin(now / 220))))
      g.scale(1 / scale, 1 / scale)
      g.rotate(Math.PI / 4)
      for (const [i, c] of [ink, gold, '#84227a', '#ff93ce', '#fffacd'].entries()) {
        const r = 10 - 2 * i
        g.fillStyle = c
        g.fillRect(-r, -r, r * 2, r * 2)
      }
      g.restore()
    }
    if (p.progress) {
      g.lineWidth = 4 / scale
      g.setLineDash([])
      const j=v.journey
      const claim=j?.localFlag?.site===i ? j.localFlag : j?.companyFlags?.find(q=>q.site===i)
      const raising=f.partner && p.raising===0 && claim?.claimant!==undefined ? playerColor(claim.claimant) : undefined
      ring(p, SITE_RADIUS, raising?.base ?? team(p.raising), p.progress)
      if (!ancient && !working) bar(p, dy + 10, p.progress, raising?.ink ?? paint(p.raising), 81)
    }
    if (owned) {
      translate(g, p)
      g.translate(32, -16)
      if (f.heroes.some(actor=>actor.hp&&Math.abs(p.x+32-actor.x)<38&&Math.abs((p.y-actor.y)*TILT-16)<47))
        g.globalAlpha=.34
      const height=!quiet && p.raisedAt ? 17+19*clamp((f.tick-p.raisedAt)/46,0,1) : 36
      flag(g, 0, 0, p.owner as Side, quiet ? 0 : now / 1000, height,v.teams[p.owner as Side].era,dye,
        banner?.shared,banner?.design)
    }
    g.restore()
    if (recovering && !p.progress && !p.contested) continue
    const capture=!me && seen && nearby?captureReadout(f,i):undefined
    const output=nearby && seen && !fighting && !nearAsset(p)?siteProduction(f,me,i):undefined
    const name=p.name==='wagon'?siteName(v,i):t(p.name)
    if(capture){
      const title=join(name,capture.title)
      if(!view || !capturePanel(g,view,p,scale,dy,title,capture.note,color,p.progress)){
        text(p,dy,title,color,15)
        text(p,dy-20/scale,capture.note,'#fff5d2',13)
      }
      if(output && !p.progress)text(p,dy-40/scale,output.rate,gold,13)
      continue
    }
    const title =
      (p.owner === me && v.teams[me].rally === i && !townRecruitment(v,me) ? '◆ ' : '') +
      name + (town && owned ? ' · ' + settlementText(p) : '') +
      (p.progress ? ' · ' + Math.ceil(p.progress * 100) + '%' : '')
    if(!nearAsset(p)&&(!fighting || dist2(h,p)>238**2)) text(p,dy,title,color,15)
    if(output && friendly) {
      text(p,dy-20/scale,output.status ? join(output.product, output.status) : output.rate,'#fff5d2',13)
      continue
    }
    if (!fighting && nearby && (!friendly || p.contested)) {
      const reason=p.guarded ? say('Defeat guards','清除守卫') : p.contested&&p.raising!==me ? t('contested') :
        p.raising===me ? say('Hold the ring','守住占领圈') : ''
      const benefit=output?.rate ?? lead(v,me,i)
      text(p, dy-20/scale, join(thresholdText(f,me,i),reason || benefit),'#fff5d2',13)
      if (reason && !p.progress && !nearAsset(p)) text(p,dy-38/scale,benefit,gold,13)
    } else if(nearby && friendly && !fighting && !nearAsset(p)) {
      const a = activity(p.evacuation, f.tick)
      const ready = resumeAt(p.evacuation)
      const label = a === 'productive' ? lead(v,me,i) :
        join(a === 'returning' ? say('Returning', '返回中') : say('Sheltering', '避险中'),
          ready !== undefined && Math.ceil((ready-f.tick)/60) + t('sec'),
          keyVillage(p) && say('Waves via home','增援改道'))
      text(p, dy-20/scale, label, '#fff5d2', 13)
    }
  }
  const siege=view&&!original&&v.journey?siegeGuide(f,me):undefined
  const defenses:SiegeMark[]=view&&!original&&!me?siegeDefenders(f):[]
  const realms=v.journey?.realms
  if(siege){
    const enemy=foe(me)
    defenses.push({at:siege.camp,dy:-[108,129,125,146][v.teams[enemy].era],hp:f.camps[enemy],max:CAMP_HP,
      name:view&&compactSiege(view.w,view.h)?siege.status:t('camp'),
      color:siege.exposed?'#ff5a54':'#53bff1',priority:true,shielded:!siege.exposed})
  }
  for (const [index,p] of v.buildings.entries()) {
    if (p.vacant) continue
    const other=me===0 && !!realms?.otherPosts.includes(index)
    if((other||p.owner!==me)&&visibility(f,me,p)!==2)continue
    const close=dist2(focus,p)<294**2
    if (!p.hp) {
      if (!works && p.owner===me) continue
      if(p.upgrade || (close&&p.kind!=='wall'&&!fighting)) {
        const waiting=Math.ceil(Math.max(p.down,p.clear??0))
        const state=p.upgrade? (p.worker>=0 ? '⚒ '+Math.floor((p.work??0)*100)+'%' : 'Ⅱ') :
          waiting ? waiting+t('sec') : p.progress<1?t('restart'):t('mend')
        if(!nearAsset(p)&&(!fighting || dist2(h,p)>238**2)) text(p,-27,join(t(p.kind),state),'#ffe2c4',14)
        if(p.upgrade)bar(p,-20,p.work??0,gold)
      }
      continue
    }
    const age=v.teams[p.owner].era
    const seat=f.partner ? postSeat(v,index) : undefined
    const dye=seat===undefined ? undefined : playerColor(seat)
    const skyline=techLevel(p.kind)?[76,92,108,123][age]:[71,84,103,119][age]
    const dy = armedPost(p) ? -deck(p,age)-39-13/scale :
      p.kind === 'castle' ? -103 : p.kind === 'wall' ? -50 :
      p.progress<1 || p.kind==='gate' ? -71 : -skyline
    const busy = p.progress < 1 || p.upgrade
    if (p.kind === 'barracks' && p.owner === me && !busy && !p.down && dist2(p,focus)<(BANNER_RADIUS+180)**2) {
      g.save()
      g.setLineDash([12/scale,6/scale])
      g.lineDashOffset = quiet ? 0 : -now/95
      g.lineWidth = 2/scale
      const color = v.teams[me].primary === 'savage' ? '#ff986a' : v.teams[me].primary === 'arcane' ? '#78faff' : '#84edc5'
      ring(p, BANNER_RADIUS, color+'cf')
      g.fillStyle = color+'0d'
      g.fill()
      g.restore()
    }
    if(!fighting && close && producer(p.kind) && p.progress===1){
      g.save()
      translate(g,p)
      g.scale(1/scale,1/scale)
      const y=dy*scale+16
      g.fillStyle=ink
      g.fillRect(-9,y,18,12)
      g.fillStyle=p.down>0?'#ffb096':'#9dffcd'
      if(p.down>0){
        g.fillRect(-5,y+2,3,8);g.fillRect(2,y+2,3,8)
      }else{
        g.fillRect(-5,y+5,10,3);g.fillRect(-1,y+2,3,8)
      }
      g.restore()
    }
    const label = p.down > 0 ? t('disable') + ' ' + Math.ceil(p.down) + t('sec') : t(p.upgrade ?? p.kind)
    const hostile=p.owner!==me || (other && realms?.mode==='war')
    const priority=!!siege?.targets.includes(p)
    const defense=view && !original && hostile && p.progress>=1 &&
      (fortification(p.kind)||p.kind==='tower'||p.kind==='yard')
    if (!priority && !nearAsset(p) && !fighting && (busy || (p.kind !== 'wall' && (p.site < 0 || close))))
      text(p, dy, label, dye?.ink ?? paint(p.owner), 14)
    if (service===p&&p.beds) {
      const hue=p.beds.closed?'#ffb58f':'#95ffd4'
      g.save()
      g.setLineDash([8/scale,6/scale])
      g.lineWidth=1.65/scale
      ring(p,CARE.range,hue)
      g.restore()
      // Anchor treatment to the actual facility. Capacity and rates live
      // in the comparison strip, clear of overlapping construction plots.
      g.save()
      translate(g,p)
      g.scale(1/scale,1/scale)
      g.fillStyle=ink;g.fillRect(-10,-27,20,20)
      g.fillStyle=hue;g.fillRect(-7,-19,14,4);g.fillRect(-2,-24,4,14)
      g.restore()
    }
    if(defense){
      defenses.push({at:p,dy:dy+7,hp:p.hp,max:p.max,color:dye?.base??'#ff5a54',wall:p.kind==='wall',
        name:priority?say('Outer ','外防 · ')+t(p.kind):undefined,priority})
    }else if (busy || p.hp < p.max || p.down > 0) {
      bar(p, dy + 7, busy ? p.work??p.progress : p.hp / p.max, busy ? gold : dye?.base ?? colors[p.owner])
    }
    if (busy && p.worker >= 0 && p.owner === me) {
      const u = f.armies[me][p.worker]
      if (u && u.hp && dist2(p, u) < 100 ** 2) text(u, -22, '⚒', gold)
    }
  }
  const find=roadFind(v,f.heroes[me])
  for (const p of v.loot) {
    if (visibility(f,me,p)!==2) continue
    const col = p.owner === -1 ? gold : paint(p.owner)
    if (view && (Math.abs(view.ox+p.x*scale-view.w/2)>view.w/2+96*scale ||
        Math.abs(view.oy+p.y*TILT*scale-view.h/2)>view.h/2+206*scale)) continue
    const dy=-recovery(g,p,f.tick,quiet)
    const eligible=!f.partner && discoverable(v,me,f.tick,p)
    const name=t(p.offer?.studying?p.offer.kind:p.kind)
    const label=p.personal ? join(name,say('Stay close','留在附近')) :
      find===p ? join('F · '+name,eligible && 'V · '+t(p.offer!.kind)) :
      eligible ? 'V · '+t(p.offer!.kind) : name
    text(p,dy,label,eligible?'#cfb1ff':col,13)
    if(p.owner===me&&p.worker>=0){
      const worker=f.armies[me][p.worker]
      if(worker?.hp){
        const approaching=dist2(p,worker)>56**2
        if(approaching){
          g.save();g.strokeStyle='#ffe9ad99';g.lineWidth=1.6/scale;g.setLineDash([4,7])
          g.beginPath();g.moveTo(worker.x,worker.y*TILT);g.lineTo(p.x,p.y*TILT);g.stroke();g.restore()
        }
        text(worker,approaching ? -33 : 21,'⚒',gold)
      }
    }
  }
  for (const s of SIDES) {
    const t1 = v.teams[s]
    const crossing=t1.squads[t1.sailing-1]
    if(crossing) {
      const landing=PIERS[foe(leaving(crossing))]
      const hue=s===me?gold:'#ff8667'
      g.save()
      g.setLineDash([9/scale,7/scale])
      g.lineWidth=2.3/scale
      ring(landing,72,hue)
      g.restore()
      const watch=t1.ferry>0?Math.ceil(t1.ferry)+t('sec'):say('Gathering','集结中')
      text(landing, 58,join(s===me?say('Landing','登陆点'):say('Incoming raid','敌军渡河'),watch),hue,14)
    }
    const bearer=view?.heroes[s]??f.heroes[s]
    for(let i=0;i<f.armies[s].length;i++){
      const unit=f.armies[s][i], at=i===bearer.slot?bearer:unit
      if(!at.hp)continue
      if (ranks && !v.ford && (!original||s!==me) && i!==bearer.slot && unit.kind && i!==t1.major &&
          !specialists[s].has(i) && visibility(f,me,unit)===2) {
        const type = TYPES[unit.kind]
        const foot=s===me?unit:view?.enemyFeet?.[i]
        if(!compact||(unit.hp<type.hp*.35&&dist2(unit,h)>145**2))
          ranks.unit(f,me,s,i,foot??unit)
      }
      if (unit.offline) text(at, 18, t('disable'), violet, 12)
      if(unit.covered && !compact) {
        g.beginPath()
        g.arc(at.x,at.y*TILT-10,15,.14,Math.PI-.14)
        g.strokeStyle='#74e9e7'
        g.lineWidth=2
        g.stroke()
      }
      if(unit.veteran&&unit.kind&&!TYPES[unit.kind].major&&!specialists[s].has(i)&&scale>=.65&&!compact) {
        const x=at.x-9, y=at.y*TILT-(TYPES[unit.kind].air?27:15)
        if(!original&&dist2(at,h)<58**2)continue
        for(let n=0;n<unit.veteran;n++) {
          g.fillStyle=ink
          g.fillRect(x-3,y-3-4*n,6,5)
          g.fillStyle=gold
          g.fillRect(x-2,y-2-4*n,1,2)
          g.fillRect(x+1,y-2-4*n,1,2)
          g.fillRect(x-1,y-1-4*n,2,2)
        }
      }
    }
    const pin=t1.pin
    const fallback=s===me ? gold : lights[s]
    const spots:([Vec|null,string,Side?])[]=[[pin,'4 · '+t1.pinned,s===0 && pin ? squadSeat(f,4) : undefined]]
    for(const [i,q] of t1.squads.entries())if(q){
      if(f.soloGrowth && q.banner) continue
      const seat=s===0 ? squadSeat(f,i+1) : undefined
      if(s===me)spots.push([q, (i+1)+' · '+q.left,seat])
      if(dist2(q.center,q)>145**2 || s!==me)text(q.center,-30,'⚑ '+(i+1),seat===undefined ? fallback : playerColor(seat).ink,13)
    }
    for (const [spot, label, seat] of spots) {
      if (!spot) continue
      const dye=seat===undefined ? undefined : playerColor(seat)
      g.save()
      translate(g, spot)
      g.lineWidth = 2 / scale
      g.strokeStyle = dye?.base ?? fallback
      g.beginPath()
      g.ellipse(0, 0, 22, 9, 0, 0, tau)
      g.stroke()
      flag(g, 0, 0, s, quiet ? 0 : now / 1000, 41,2,dye)
      g.restore()
      text(spot, v.sites.some((p) => dist2(spot, p) < 66 ** 2) ? 57 : -47, label, dye?.ink ?? fallback)
    }
  }
  const aim=tactics.preview
  if(aim){
    const a=aim.goal
    g.save()
    g.lineWidth=2.5/scale
    g.strokeStyle=gold
    g.setLineDash([7/scale,5/scale])
    g.beginPath()
    g.moveTo(aim.origin.x,aim.origin.y*TILT)
    g.lineTo(aim.corner.x,aim.corner.y*TILT)
    g.lineTo(a.x,a.y*TILT)
    g.stroke()
    if(a.site>=0)ring(a,SITE_RADIUS,gold)
    g.setLineDash([])
    worldTarget(g,a,scale,a.site>=0?54:27,f.tick,quiet)
    translate(g,a)
    g.scale(1/scale,1/scale)
    if(a.site>=0||a.post>=0)g.translate(50,10)
    g.fillStyle=ink;g.fillRect(-3,-62,6,63);g.fillRect(0,-62,34,27)
    g.fillStyle=gold;g.fillRect(-1,-60,2,60);g.fillRect(0,-60,32,23)
    g.font='900 16px Barlow,sans-serif';g.textAlign='center'
    g.fillStyle=ink;g.fillText(String(aim.id),16,-43)
    g.restore()
  }
  const local = v.teams[me]
  const plotLabels:{p:Vec; title:string;color:string;rank:number}[]=[]
  for (const p of choices(v, me)) {
    const distance = dist2(p, focus)
    if (
      distance > 365 ** 2 ||
      serviceAction(p.action) ||
      p.action === 'rally' ||
      p.action === 'cancelClaim'
    )
      continue
    const active = !locate && p.action === local.focus?.action && p.target === local.focus.target
    const route = techLevel(p.action as BuildingName) > 0
    const c = p.blocked ? '#aebbc3' : active ? gold : route ? '#e2c0ff' : '#fff4d5'
    g.save()
    translate(g, p)
    const covered = view?.heroes.some(actor => actor.hp && Math.abs(actor.x - p.x) < 38 &&
      (p.y - actor.y) * TILT > -45 && (p.y - actor.y) * TILT < 21)
    if (covered) g.globalAlpha = .28
    g.strokeStyle = ink
    g.lineWidth = 3 / scale
    g.fillStyle = active ? '#d59c32a3' : '#10213a6b'
    g.beginPath()
    g.moveTo(-23, 0)
    g.lineTo(0, -14)
    g.lineTo(23, 0)
    g.lineTo(0, 14)
    g.closePath()
    g.fill()
    g.stroke()
    g.strokeStyle = c
    g.lineWidth = 1.7 / scale
    g.stroke()
    g.restore()
    if (!fighting && (active || distance < 322 ** 2)) {
      if (!covered) text(p, 5, p.blocked ? '×' : active ? 'F' : route ? '◆' : '+', c, 15)
      if ((scale>.84 || active || (locate && distance<73**2)) && (distance>39**2 || locate))
        plotLabels.push({p,title:t(p.action),color:c,rank:active?-1:distance})
    }
  }
  // At normal zoom two long building names may be wider than the
  // distance between their pads. Give the focused one its first choice.
  if(plotLabels.length){
    g.save()
    g.font='800 14px Barlow,"Microsoft YaHei",sans-serif'
    const placed=plotLabels.map(({p})=>({x:p.x*scale,y:p.y*TILT*scale+5,half:Math.max(13,21*scale)}))
    plotLabels.sort((a,b)=>a.rank-b.rank)
    const gap=Math.max(21,14*scale+9)
    for(const {p,title,color} of plotLabels){
      const half=g.measureText(title).width/2+5,x=p.x*scale
      for(const offset of [5+gap,5-gap]){
        const y=p.y*TILT*scale+offset
        if(placed.some(r=>Math.abs(x-r.x)<half+r.half&&Math.abs(y-r.y)<19))continue
        text(p,offset/scale,title,color)
        placed.push({x,y,half})
        break
      }
    }
    g.restore()
  }
  if(locate)worldTarget(g,locate,scale,43,f.tick,quiet)
  if(works&&!locate&&local.focus) {
    const point=local.focus
    const k=buildingAt(v,point)
    const project=k && serviceAction(point.action)
    const highlight=project ? v.buildings[point.target] : undefined
    g.save()
    g.lineWidth=2.2/scale
    worldTarget(g,point,scale,k?buildingRadius(k)+4:26,f.tick,quiet)
    if(k && ['tower','bastion','fort','castle','barracks'].includes(k)) {
      g.setLineDash([10,6])
      ring(point,k === 'barracks' ? BANNER_RADIUS : shotRange(k),'#fff2aa')
      g.fillStyle='#ffea7314'
      g.fill()
      g.setLineDash([])
    }
    if(point.action==='gate'){
      const plan=layout(point.target,me)
      if(plan){g.save();g.scale(1,TILT);previewCircuit(g,plan,scale);g.restore()}
    }
    if (k==='fort' && !v.buildings.some(b=>!b.vacant&&b.kind==='wall'&&dist2(b,point)<84**2))
      for (const dy of wallOffsets) ring({x:point.x,y:point.y+dy},buildingRadius('wall'),gold)
    if (highlight && highlight.upgrade) ring(point,buildingRadius(highlight.kind),lights[me])
    g.restore()
  }
  const life = (p: Mob, dy: number, width: number, color: string) => {
    if (!ranks) return bar(p, dy, p.hp / p.max, color, width)
    g.save()
    g.scale(1 / scale, 1 / scale)
    enemyHealth(g, p.x * scale, (p.y * TILT + dy) * scale, width, p.hp / p.max)
    g.restore()
  }
  for (const p of v.creatures) {
    if (!p.hp || p.hybrid || p.divinity || p.hardware || p.citadel || p.undead || p.id===v.journey?.regalia.mob || p.id===v.journey?.dragon.mother) continue
    if (ranks && visibility(f, me, p) !== 2) continue
    if(p.cityGuard!==undefined){
      if(visibility(f,me,p)===2){
        const neutral=cityGuardTell(g,f,p)
        if(p.hp<p.max)ranks?.add(p,29,p.hp/p.max,neutral)
      }
      continue
    }
    if(p.id===v.frontier?.horde?.mountain){
      life(p,-158,118,'#ffbd49')
      if(!v.journey || v.journey.discoveries.includes('drum'))text(p,-158-8/scale,say('Old Mountain','古山巨象'),'#ffdf95',17)
      continue
    }
    if(p.id===v.frontier?.horde?.drum){
      const beat=quiet?0:(f.tick%54)/54
      const x=Math.round(p.x),y=Math.round(p.y*TILT-8)
      if(beat>0) {
        g.save();g.globalAlpha=(1-beat)*.78;g.strokeStyle='#ffcf55';g.lineWidth=2
        g.beginPath();g.ellipse(x,y,12+beat*54,8+beat*34,0,0,Math.PI*2);g.stroke()
        g.restore()
      }
      life(p,-35,44,'#ff7946')
      if(!v.journey || v.journey.discoveries.includes('drum'))text(p,-37-7/scale,say('War drummer','战鼓手'),'#ffc58b',14)
      continue
    }
    if (p.kind==='drake' && matriarch(p.id)) {
      life(p,-98,98,'#ffd674')
      text(p,-98-7/scale,say('Starfall Matriarch','陨星龙母'),'#ffdd83',16)
      continue
    }
    if(p.kind==='colossus'||p.kind==='caller'){
      const giant=p.kind==='colossus', open=giant && (p.openUntil??0)>f.tick
      const joint=giant && (p.jointUntil??0)>f.tick
      const tone=open?'#78fff1':joint?'#ffe68b':giant?'#ffad43':'#a7ff83'
      const y=-(giant?47*giantScale:44*callerScale)-5/scale
      const span=giant?99:58
      life(p,y,span,tone)
      const length = ranks ? span / scale : span
      if(giant){
        g.fillStyle=ink
        for(let i=1;i<5;i++)g.fillRect(p.x-length/2+i*length/5,p.y*TILT+y-1,1,5)
      }
      if(open)bar(p,y+(ranks?11/scale:7),(p.openUntil!-f.tick)/GIANT_OPEN_TICKS,'#faffea',length)
      if(giant || !v.creatures.some(q=>q.hp && q.kind==='caller' && q.id<p.id && dist2(q,p)<100**2))
        text(p,y-6/scale,joint ? (open?say('Exposed · +85%','破防 · 集火 +85%'):say('Joint attack +85%','双方集火 +85%')) :
          open?say('Exposed · Strike!','破防 · 反击！'):t(p.kind),tone,giant?16:14)
      continue
    }
    const elite=p.kind==='chief'||p.kind==='overlord'||p.kind==='drake'||p.kind==='saucer'
    const lift = p.kind==='drake' ? 59 : p.kind==='overlord' ? 48 : 35
    if (elite && !(p.kind==='drake' && p.id>=WILD_ID) && !v.creatures.some(m=>m.id<p.id&&p.kind===m.kind&&Math.abs(m.x-p.x)*scale<97&&Math.abs(m.y-p.y)*scale<28)) text(p, -lift - (ranks ? 12 / scale : 9), t(p.kind), violet)
    if (ranks) {
      if (elite) life(p, -lift - 5 / scale, 44, violet)
      else ranks.add(p, (p.kind === 'wolf' ? 19 : 23) + (view?.motions?.get(-2-p.id)?.lift??0), p.hp / p.max,
        p.militia?.friendly?'#56e6c5':undefined)
      continue
    }
    if (p.kind === 'zombie' && (p.hp === p.max || p.hit <= 0)) continue
    if (elite || p.hp < p.max)
      bar(p, elite ? -lift : -25, p.hp / p.max, violet, elite ? 52 : 21)
    else if(p.kind==='guard')text(p, -24, '◆', violet, 12)
  }
  if(ranks)for(const guard of v.journey?.militia??[]){
    if(guard.hp&&guard.hp<guard.max&&visibility(f,me,guard)===2)
      ranks.add(guard,29,guard.hp/guard.max,guard.militia?.friendly?'#56e6c5':undefined)
  }
  ranks?.draw(g, h.hp ? view?.heroes[me] ?? h : undefined)
  for (const id of new Set(v.creatures.filter(m => visibility(f,me,m) === 2).map((m) => m.mark))) {
    const target = v.buildings[id]
    if (target?.hp && target.owner === me) text(target, -92, '! ' + t('breached'), violet, 13)
  }
  dreadFX(g,f,me,scale,quiet,text)
  let trails=0
  const limit=(f.size>=250||fighting||(f.growth&&Math.max(...f.count)>=250))?6:16
  // Ordinary tracers alone share this budget. Avoid painting even friendly
  // warnings under a pile of later decorative shots.
  g.save()
  if(compact)g.globalAlpha=simple?.24:.4
  for (const z of v.zones) {
    if(z.kind!=='arrow'&&z.kind!=='shot')continue
    if(trails++>=limit)break
    threat(g,z,f,me,scale,quiet)
  }
  if(compact)g.globalAlpha=simple?.8:.58
  for(const z of v.zones) {
    if(!alliedZone(f,me,z)||z.kind==='ward'||z.kind==='arrow'||z.kind==='shot')continue
    if((v.onslaught||v.gauntlet?.pattern==='tower')&&z.kind==='towerShot')practiceGun(g,z,quiet,f.tick)
    if(simple)simpleTell(g,z,true,false,scale,quiet)
    else threat(g,z,f,me,scale,quiet)
  }
  g.restore()
  return {defenses,siege,nearby:!view?.inset&&!!siege&&dist2(h,siege.camp)<540**2}
}

const practicePosts:Partial<Record<Side,HTMLCanvasElement>>={}
function practiceGun(g:Brush,z:Zone,quiet:boolean,tick:number){
  const side=z.owner===0?0:1
  practiceTower(g,z,practicePosts[side]??=illustration('tower',side,2,'industry'),quiet,tick)
}
// Always after friendly previews, ornament, blood and weapon flashes.
export function hostileWarnings(g: Brush, f: Frame, me: Side, scale: number, quiet: boolean, first?:Zone) {
  const v=f.basin!
  const text=fieldText(g,scale)
  const simple=v.onslaught?.mode==='simple'
  if(simple||v.onslaught?.focus){
    // Paint from the outside in. Never remove a danger boundary, even
    // if it doesn't intersect the hero yet. The HUD and final pass use
    // the same zone object so a later cast can't hide the earlier hit.
    const far:Zone[]=[], near:Zone[]=[]
    for(const z of v.zones){
      if(z===first||alliedZone(f,me,z)||z.kind==='ward'||z.kind==='shot'||z.kind==='arrow')continue
      if(affected(z,f.heroes[me]))near.push(z)
      else far.push(z)
    }
    const draw=(z:Zone)=>{
      if(z.kind==='towerShot')practiceGun(g,z,quiet,f.tick)
      if(simple)simpleTell(g,z,false,z===first,scale,quiet)
      else if(z.owner===-1&&z.kind==='slam'&&z.radius>=130)quakeTell(g,z,scale,quiet)
      else threat(g,z,f,me,scale,quiet,visibility(f,me,z)===2)
    }
    for(const list of [far,near]){
      list.sort((a,b)=>b.left-a.left)
      for(const z of list){
        g.save()
        const live=z.kind==='fire'||z.kind==='trap'
        const close=affected(z,f.heroes[me],128)
        g.globalAlpha=simple?(list===near||live?.95:close?.8:.62):
          list===near?(live?.8:.64):close?.53:.37
        draw(z)
        g.restore()
      }
    }
    if(first)draw(first)
    return
  }
  for(const z of v.zones) {
    if(alliedZone(f,me,z)||z.kind==='ward'||z.kind==='arrow'||z.kind==='shot'||isSpecial(z))continue
    if((v.onslaught||v.gauntlet?.pattern==='tower')&&z.kind==='towerShot')
      practiceGun(g,z,quiet,f.tick)
    if(z.owner===-1 && z.kind==='slam' && z.radius>=130){
      quakeTell(g,z,scale,quiet)
      continue
    }
    if (roofVolley(z)) {
      // A short-sighted column can see where arrows will land before
      // it sees the camp itself. Keep the uncharted origin hidden.
      threat(g,z,f,me,scale,quiet,visibility(f,me,z)===2)
    } else {
      threat(g,z,f,me,scale,quiet,z.kind!=='shell'||visibility(f,me,z)===2)
    }
  }
  for(const z of v.zones)if(!alliedZone(f,me,z)&&isSpecial(z))threat(g,z,f,me,scale,quiet)
  majorDetails(g,f,me,scale,quiet,text)
}

type BuildingName = Parameters<typeof techLevel>[0]

export function miniDetails(g: Brush, f: Frame, x: number, y: number, me: Side) {
  const v = f.basin!
  const own = f.partner ? armyColor(f,me) : gold
  const dot = (p: Vec, color: string, r: number) => {
    const a = p.x * x,
      b = p.y * y
    g.fillStyle = ink
    g.fillRect(a - r - 1, b - r - 1, r * 2 + 2, r * 2 + 2)
    g.fillStyle = color
    g.fillRect(a - r, b - r, r * 2, r * 2)
  }
  g.fillStyle = '#3e92af'
  g.fillRect((MID.x - BANK) * x, 0, 2 * BANK * x, 184)
  for (const cy of v.freeze ? [...CROSSINGS, FROST] : CROSSINGS) {
    g.fillStyle = cy === FROST ? '#dcf6ff' : '#d4b36b'
    g.fillRect((MID.x - BANK) * x, cy * y - 4, 2 * BANK * x, 8)
  }
  g.save()
  for (const { site, outline } of sectors(v.sites)) {
    const p = v.sites[site]
    if (visibility(f, me, p) !== 2 || (p.owner === -1 && !p.progress)) continue
    const contested = p.contested || p.progress > 0
    const color = otherSiteColor(v,site) ?? team(p.owner)
    g.beginPath()
    for (const v of outline) g.lineTo(v.x * x, v.y * y)
    g.closePath()
    if (p.owner !== -1) {
      g.fillStyle = color + '36'
      g.fill()
    }
    g.lineWidth = contested ? 2 : 1.25
    g.setLineDash(contested ? [4, 3] : [])
    g.strokeStyle = contested ? gold : color + 'a6'
    g.stroke()
  }
  g.restore()
  mapFog(g, f, me, g.canvas.width, g.canvas.height, true)
  fireMarks(g, f, me, g.canvas.width, g.canvas.height, true)
  wildMarks(g,f,me,g.canvas.width,g.canvas.height,true)
  if (!me) cartPins(g,f,g.canvas.width,g.canvas.height,'mini')
  for (const [site,p] of v.sites.entries()) {
    const state = visibility(f, me, p)
    if (!state) continue
    if (state === 1) {
      dot(p, '#9db6c0', 4)
      dot(p, ink, 2)
    } else if (unclaimedRelic(v, me, p)) {
      g.save()
      g.translate(p.x * x, p.y * y)
      g.rotate(Math.PI / 4)
      const origin = { x: 0, y: 0 }
      dot(origin, gold, 6)
      dot(origin, '#ff70de', 3)
      g.restore()
    } else if (p.name === 'wagon' && !p.spent) {
      dot(p, gold, 8)
      dot(p, ink, 4)
    } else {
      const town = f.partner && v.frontier?.towns.find(t => t.site === site)
      if (town) townPin(g,f,town,Math.round(p.x*x),Math.round(p.y*y),5)
      else dot(p, otherSiteColor(v,site) ?? team(p.owner), p.name === 'outpost' ? 4 : 5.5)
    }
  }
  for (const [index,b] of v.buildings.entries()){
    if(!b.hp || b.vacant || visibility(f,me,b)!==2) continue
    const edge=edgeOf(b)
    const seat=f.partner ? postSeat(v,index) : undefined
    const color=seat===undefined ? paint(b.owner) : playerColor(seat).base
    if(!edge)dot(b,color,3)
    else if(solid(b)){
      g.beginPath();g.moveTo(edge.a.x*x,edge.a.y*y);g.lineTo(edge.b.x*x,edge.b.y*y)
      g.strokeStyle=seat===undefined ? team(b.owner) : color
      g.lineWidth=edge.gate?3:2;g.stroke()
    }
  }
  for (const m of v.creatures) if (visibility(f,me,m) === 2) {
    if (f.partner && m.undead?.ally) dot(m,playerColor(m.undead.captain??0).base,2.3)
    else if (m.kind !== 'guard') dot(m,violet,2.3)
  }
  for (const p of v.loot) if (visibility(f,me,p) === 2) dot(p, p.offer && p.owner===-1 ? violet: gold, 4)
  for (const id of new Set(v.creatures.map((m) => m.mark)))
    if (v.buildings[id]?.owner === me) dot(v.buildings[id], danger, 4)
  const s = v.teams[me]
  const route=(start:Vec,target:Vec,id:number,preview=false,corner?:Vec,scouting=false)=>{
    const seat = preview ? undefined : squadSeat(f,id)
    const accent = seat!==undefined ? playerColor(seat).base : scouting ? '#7cffe5' : own
    g.save()
    const x1=target.x*x,y1=target.y*y
    g.strokeStyle=preview&&!f.partner?'#fff9a8':accent
    g.lineWidth=preview?4:2.5
    g.setLineDash([6,5])
    g.beginPath();g.moveTo(start.x*x,start.y*y)
    if(corner)g.lineTo(corner.x*x,corner.y*y)
    g.lineTo(x1,y1);g.stroke()
    g.setLineDash([])
    g.fillStyle=ink;g.beginPath();g.arc(x1,y1,preview?17:14,0,tau);g.fill();g.stroke()
    g.fillStyle=mapText(accent);g.textAlign='center';g.font='bold 20px Barlow,sans-serif'
    g.fillText(String(id),x1,y1+7)
    g.restore()
  }
  for (const [i,q] of s.squads.entries())if(q)route(q.center,q,i+1,false,undefined,q.scout)
  const aim=tactics.preview
  if(aim)route(aim.origin,aim.goal,aim.id,true,aim.corner)
  for (const p of [s.pin])
    if (p) {
      const seat=squadSeat(f,4)
      g.beginPath()
      g.arc(p.x * x, p.y * y, 11, 0, tau)
      g.lineWidth = 2.6
      g.strokeStyle = seat===undefined ? own : playerColor(seat).base
      g.stroke()
    }
  if(v.event?.name==='storm')stormMap(g,v.event,x,y)
  else if (v.event) {
    watch(g,v,v.event,x,y)
    if (v.event.active) for (const point of v.event.points) {
      g.save()
      g.beginPath()
      g.arc(point.x * x, point.y * y, 10, 0, tau)
      g.strokeStyle = ink
      g.lineWidth = 6
      g.stroke()
      g.strokeStyle = '#ffae6b'
      g.lineWidth = 3
      g.stroke()
      g.restore()
    }
  }
}
// Draw after army pips so the landing direction stays legible in a crowd.
// Only the raiding side can see its intended target past the landing.
export function ferryMarks(g: Brush,f:Frame,x:number,y:number,me:Side){
  const v = f.basin!
  for(const s of SIDES){
    const t=v.teams[s],q=t.squads[t.sailing-1]
    if(!q || (s !== me && visibility(f,me,q.center) !== 2))continue
    const a=PIERS[leaving(q)],d=PIERS[foe(leaving(q))],dir=Math.sign(d.x-a.x)
    const target=landingPost(v,s,q)
    g.save()
    const seat=s===me ? squadSeat(f,t.sailing) : undefined
    const line=seat!==undefined ? playerColor(seat).base : s===me ? gold : '#ff8168'
    if(s===me&&target?.hp&&!target.vacant&&target.owner!==s){
      g.strokeStyle=line;g.lineWidth=2.5;g.setLineDash([5,5])
      g.beginPath();g.moveTo(d.x*x,d.y*y);g.lineTo(target.x*x,target.y*y);g.stroke()
      g.setLineDash([]);g.beginPath();g.arc(target.x*x,target.y*y,8,0,tau);g.stroke()
    }
    g.translate(d.x*x,d.y*y)
    g.scale(dir,1)
    g.lineCap='round';g.lineJoin='round'
    g.beginPath();g.moveTo(-Math.abs(a.x-d.x)*x+13,0);g.lineTo(0,0)
    g.moveTo(-12,-10);g.lineTo(0,0);g.lineTo(-12,10)
    g.strokeStyle=ink;g.lineWidth=10;g.stroke()
    g.strokeStyle=line;g.lineWidth=5;g.stroke()
    g.restore()
  }
}
export const numerals = ['I', 'II', 'III', 'IV']
export function progressText(v: BasinView, s: Side) {
  const era = v.teams[s].era
  return numerals[era] + ' · ' + t(ERAS[era])
}
export const worldNames: Word[] = ['firstLight', 'highSun', 'dusk', 'night']
