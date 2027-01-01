import type { FrontierTown, FrontierWagon } from '../game/frontier'
import { homeCart } from '../game/mountainRoad'
import { FIELD, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { soldierDye } from './companyArt'
import { cityPin } from './cityArt'
import { cityAlert } from './citySigns'
import { townColor } from './frontierText'
import { partnerPin } from './partnerArt'
import { localSeat, mountainSeat, partnerSeat, playerColor, townSeat, wagonSeat } from './playerColors'

type Brush = CanvasRenderingContext2D
const ink = '#091829'
export const enemyMapColor = '#ff735d'
export const armyColor = (f: Frame, side: Side) =>
  side ? enemyMapColor : f.partner ? playerColor(localSeat(f)).base : '#70caff'

// Keep the saturated seat colour on the marker, with a lighter tint for
// small text on the chart's dark label plates.
export function mapText(color: string) {
  return color === playerColor(0).base ? playerColor(0).ink :
    color === playerColor(1).base ? playerColor(1).ink : color
}

export function armyPips(g: Brush, f: Frame, me: Side, side: Side, w: number, h: number, mini = false) {
  const base = armyColor(f, side)
  const split = !!f.basin?.journey?.realms
  for (const [slot, u] of f.armies[side].entries()) {
    if (!u.hp) continue
    const seat = soldierDye(f, side, slot)
    const other = typeof seat === 'number' && seat !== localSeat(f)
    if (f.basin && (side !== me || (split && other)) && visibility(f, me, u) !== 2) continue
    const x = Math.round(u.x * w / FIELD.width), y = Math.round(u.y * h / FIELD.height)
    const size = mini ? 4 : u.group && side === me ? 3 : 2
    const offset = Math.floor(size / 2)
    if (!mini) {
      g.fillStyle = ink
      g.fillRect(x - offset - 1, y - offset - 1, size + 2, size + 2)
    }
    g.fillStyle = typeof seat === 'number' ? playerColor(seat).base : base
    g.fillRect(x - offset, y - offset, size, size)
  }
}

export function chartPartner(f: Frame) {
  const other = f.partner
  if (!other?.hp || (f.basin?.journey?.realms?.mode === 'war' && visibility(f, 0, other) !== 2)) return
  return other
}

// A white rim locates the viewer. The other captain keeps a diamond even
// at war, with a separate crossed mark for hostility.
export function heroPin(g: Brush, x: number, y: number, color: string, radius = 7) {
  g.save()
  g.beginPath()
  g.arc(Math.round(x), Math.round(y), radius, 0, Math.PI * 2)
  g.strokeStyle = ink
  g.lineWidth = 6
  g.stroke()
  g.fillStyle = color
  g.fill()
  g.strokeStyle = '#fff'
  g.lineWidth = 2
  g.stroke()
  g.restore()
}

function otherAnchor(f:Frame,at:Vec,hero:Vec,radius:number) {
  const space = radius * 2 + 4
  if (!f.heroes[0].hp || Math.hypot(at.x-hero.x,at.y-hero.y) >= space) return at
  const dir = f.heroes[0].x < FIELD.width / 2 ? 1 : -1
  return {x:hero.x + dir * space,y:at.y}
}

export function otherPin(g: Brush, f: Frame, at: Vec, hero: Vec, radius = 9) {
  const point=otherAnchor(f,at,hero,radius)
  const { x, y } = point
  if (point!==at) {
    // Both captains can stand at the same flag. Connect the displaced
    // diamond to the actual position without moving either hit target.
    g.save()
    g.beginPath()
    g.moveTo(at.x, at.y)
    g.lineTo(x, y)
    g.lineWidth = 4
    g.strokeStyle = ink
    g.stroke()
    g.lineWidth = 2
    g.strokeStyle = playerColor(partnerSeat(f)).base
    g.stroke()
    g.restore()
  }
  partnerPin(g, x, y, radius, partnerSeat(f))
  if (f.basin?.journey?.realms?.mode !== 'war') return { x, y }
  g.save()
  g.translate(Math.round(x + radius * .8), Math.round(y - radius * .8))
  g.beginPath()
  g.moveTo(-3, -3); g.lineTo(3, 3)
  g.moveTo(3, -3); g.lineTo(-3, 3)
  g.strokeStyle = ink
  g.lineWidth = 5
  g.stroke()
  g.strokeStyle = '#fff'
  g.lineWidth = 2
  g.stroke()
  g.restore()
  return { x, y }
}

// Keep the crest visible during a siege. The campaign chart uses this
// same anchor for drawing, label placement and pointer selection.
export function cityAnchor(f:Frame,town:FrontierTown,w:number,h:number){
  const project=(p:Vec)=>({x:p.x*w/FIELD.width,y:p.y*h/FIELD.height})
  const center=project(town),hero=project(f.heroes[0]),partner=chartPartner(f)
  const pins=f.heroes[0].hp?[hero]:[]
  if(partner)pins.push(otherAnchor(f,project(partner),hero,11))
  if(f.heroes[1].hp&&visibility(f,0,f.heroes[1])===2)pins.push(project(f.heroes[1]))
  const clear=({x,y}:Vec)=>pins.every(p=>Math.hypot(p.x-x,p.y-y)>=30)
  if(clear(center))return center
  for(const [dx,dy] of [[0,-34],[0,34],[-34,0],[34,0],[-26,-26],[26,-26],[-26,26],[26,26]]){
    const x=center.x+dx,y=center.y+dy
    if(x>=18&&x<w-19&&y>=19&&y<h-18&&clear({x,y}))return {x,y}
  }
  return center
}

export function chartTownColor(f: Frame, town: FrontierTown) {
  const j = f.basin?.journey
  // otherTowns describes current ownership, not what a scout last saw.
  if (j?.realms && town.owner === 0 && visibility(f, 0, town) !== 2) return '#9db6c0'
  const seat = f.partner ? townSeat(town, j) : undefined
  return seat === undefined ? townColor(town, j) : playerColor(seat).base
}

export function townPin(g: Brush, f: Frame, town: FrontierTown, x: number, y: number, r: number) {
  if(town.city){
    cityPin(g,x,y,r,town.city.kind,chartTownColor(f,town),cityAlert(town,f.basin?.journey))
    return
  }
  g.fillStyle = ink
  g.fillRect(x - r - 2, y - r - 2, 2 * r + 4, 2 * r + 4)
  g.fillStyle = chartTownColor(f, town)
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
  if (town.owner === 0 && f.partner && !f.basin?.journey?.realms) {
    g.fillStyle = playerColor(1).base
    g.fillRect(x, y - r, r, 2 * r)
  }
}

export function roadColor(f: Frame, a: FrontierTown, b: FrontierTown, neutral: string) {
  if (a.owner < 0 || a.owner !== b.owner) return neutral
  const ca = chartTownColor(f, a)
  return ca === chartTownColor(f, b) ? ca : neutral
}

export function strokeRoad(g: Brush, f: Frame, a: FrontierTown, b: FrontierTown, neutral: string, closed = false) {
  g.strokeStyle = closed ? '#ee5753' : roadColor(f,a,b,neutral)
  g.stroke()
  if (!closed && f.partner && !f.basin?.journey?.realms && a.owner===0 && b.owner===0) {
    g.save()
    g.strokeStyle = playerColor(1).base
    g.setLineDash([6,6])
    g.stroke()
    g.restore()
  }
}

// Keep the cargo colour inside the cart on the trade chart. No cart on
// the home map until it is actually on this side of the mountain pass.
export function cartPins(g: Brush, f: Frame, w: number, h: number,
  mode: 'mini' | 'chart' | 'realm' | 'trade', goods?: (v: FrontierWagon) => string | undefined) {
  const b = f.basin, world = b?.frontier
  if (!b || !world) return
  const cart = (p: Vec, seat?: Side, cargo?: string) => {
    if (seat === undefined && mode !== 'realm' && mode !== 'trade') return
    const x = Math.round(p.x * w / FIELD.width), y = Math.round(p.y * h / FIELD.height)
    const r = mode === 'mini' ? 3 : mode === 'trade' ? 6 : 4
    g.fillStyle = ink
    g.fillRect(x - r - 1, y - r, 2 * r + 2, 2 * r)
    g.fillRect(x - r, y + r, 2, 2)
    g.fillRect(x + r - 2, y + r, 2, 2)
    g.fillStyle = seat === undefined ? cargo ?? '#fff8bd' : playerColor(seat).base
    g.fillRect(x - r, y - r + 1, 2 * r, 2 * r - 2)
    if (seat !== undefined && cargo) {
      g.fillStyle = ink
      g.fillRect(x - 3, y - 3, 6, 6)
      g.fillStyle = cargo
      g.fillRect(x - 2, y - 2, 4, 4)
    }
  }
  for (const wagon of world.wagons) {
    if (mode === 'trade' && (!wagon.load || !wagon.cargo)) continue
    const live = visibility(f, 0, wagon) === 2
    if (live || (mode === 'trade' && wagon.blue && b.journey?.hoard.found.includes('glacier')))
      cart(wagon, live ? wagonSeat(f, wagon) : undefined, goods?.(wagon))
  }
  for (const wagon of b.journey?.wealth?.princes.merchants ?? []) {
    const live = visibility(f, 0, wagon) === 2
    if (live || (mode === 'trade' && wagon.contract !== undefined))
      cart(wagon, live ? wagonSeat(f, wagon) : undefined)
  }
  const road = b.journey?.pass?.road, p = road && homeCart(road)
  if (p && road && visibility(f, 0, p) === 2) cart(p, mountainSeat(f, road))
}
