import { TYPES } from '../game/content'
import { TILT, clamp, type Frame, type Side, type Vec } from '../game/model'
import type { Brush } from './art'
import { soldierDye } from './companyArt'
import { partnerSeat, playerColor } from './playerColors'
import { fieldLabels, labelFits } from './fieldLabels'

const ink = '#251427', scarlet = '#ff4549'

// Compare against the live maximum before rounding the width. An upgraded
// unit, a guard with bonus life or a nearly healed ally can all be wounded.
export function wound(hp:number, max:number) {
  return hp>0 && hp<max ? hp/max : undefined
}

export function rankColor(f:Frame, me:Side, side:Side, slot:number) {
  if(side!==me)return
  const dye=soldierDye(f,side,slot)
  if(f.basin?.journey?.realms?.mode==='war'&&dye===partnerSeat(f))return
  return typeof dye==='number'?playerColor(dye).base:'#56e6c5'
}

// A red point belongs only to something the player can hit. Draw in
// screen pixels so a strip still has an outline at minimum camera zoom.
export function enemyHealth(g: Brush, x: number, y: number, width: number, fraction: number) {
  x = Math.round(x)
  y = Math.round(y)
  const left = x - Math.floor(width / 2), filled = clamp(Math.floor(width * fraction), 1, width)
  g.fillStyle = ink
  g.fillRect(left - 2, y - 2, width + 4, 8)
  g.fillRect(x - 4, y + 6, 8, 2)
  g.fillRect(x - 2, y + 8, 4, 2)
  g.fillStyle = scarlet
  g.fillRect(x - 2, y + 6, 4, 2)
  g.fillRect(left, y, filled, 4)
  g.fillStyle = '#ffaf91'
  g.fillRect(left, y, filled, 1)
}

type Mark = Vec & { fraction: number; cell: number; ally?:string }
type Camera = { w: number; h: number; ox: number; oy: number }

// Common ranks share a layer. Wounds take precedence, while healthy
// ranks need only enough red points to show where the enemy line is.
export class EnemyRanks {
  private wounded: Mark[] = []
  private healthy: Mark[] = []
  private cells = new Map<number, Mark[]>()
  constructor(private z: number, private view: Camera, private tilt=TILT, private original=false) {}

  unit(f:Frame,me:Side,side:Side,slot:number,at:Vec,lift?:number) {
    const u=f.armies[side][slot]
    if(!u?.hp||!u.kind)return
    const value=wound(u.hp,TYPES[u.kind].hp)
    const ally=rankColor(f,me,side,slot)
    if(value===undefined&&(ally||!f.soloGrowth))return
    const tall=TYPES[u.kind].air||['cavalry','horseBow','wolfRider','drakeKnight','giant','frostColossus'].includes(u.kind)
    const top=u.kind==='dragon'?70:u.kind==='fireDrake'||u.kind==='scout'?46:tall?38:f.chops[side]?.slot===slot?44:29
    this.add(at,lift??top,value??1,ally)
  }

  add(at: Vec, height: number, fraction: number, ally?:string) {
    if(fraction<=0||ally&&fraction>=1)return
    const { ox, oy, w, h } = this.view
    const x = Math.round(at.x * this.z), y = Math.round((at.y * this.tilt - height) * this.z) - 10
    if (x + ox < -10 || x + ox > w + 10 || y + oy < -10 || y + oy > h) return
    // Anchor cells to the world. Panning past a battle mustn't shrink
    // a lone guard's health strip on the other side of the road.
    const cell = Math.floor(x / 64) + Math.floor(y / 48) * 2048
    const mark = { x, y, fraction, cell, ally }
    const bucket = this.cells.get(cell)
    if (bucket) bucket.push(mark)
    else this.cells.set(cell, [mark])
    const group = fraction < 1 ? this.wounded : this.healthy
    group.push(mark)
  }

  private crowded({ x, y, cell }: Mark) {
    if (this.z < .52) return true
    // The original Titan view used only the mark's own grid cell.
    if (this.original) return this.cells.get(cell)!.length > 4
    // Count neighbours across cell edges so marching in step doesn't
    // switch an entire rank between bars and dots at grid boundaries.
    let count = 0
    for (let row=-1; row<=1; row++) for (let col=-1; col<=1; col++) {
      const bucket = this.cells.get(cell + row*2048 + col)
      if (!bucket) continue
      for (const p of bucket) {
        if (Math.abs(p.x-x)<64 && Math.abs(p.y-y)<48 && ++count>=5) return true
      }
    }
    return false
  }

  draw(g: Brush, hero?: Vec) {
    const width = clamp(Math.round(21 * this.z), 15, 30)
    const bars: Mark[] = []
    const points: Mark[] = []
    const reserved=fieldLabels(g)
    g.save()
    g.scale(1 / this.z, 1 / this.z)
    for (const group of [this.wounded, this.healthy]) {
      for (const mark of group) {
        const { x, y, fraction, ally } = mark
        if (!this.original && hero && Math.abs(x - hero.x*this.z) < 14*this.z + width/2 &&
            Math.abs(y + 4 - (hero.y*this.tilt - 16)*this.z) < 22*this.z + 5) continue
        const dense = this.crowded(mark)
        if(reserved){
          const cx=x+this.view.ox,cy=y+this.view.oy
          if(!labelFits(reserved,{left:cx-width/2,right:cx+width/2,top:cy-2,bottom:cy+8}))continue
        }
        const gap = dense ? 21 : 13
        if ((fraction < 1 || this.original&&!dense) && !bars.some(p => Math.abs(x - p.x) < width + 6 && Math.abs(y - p.y) < gap)) {
          bars.push(mark)
        } else {
          // No strip for a full rank. The small red point identifies
          // enemies in a packed melee, never an allied soldier.
          if(ally||!this.original&&!dense&&fraction>=1)continue
          if (!this.original && dense && fraction >= 1 && (bars.some(p => Math.abs(x-p.x)<width && Math.abs(y-p.y)<16) ||
              points.some(p => Math.abs(x-p.x)<25 && Math.abs(y-p.y)<18))) continue
          points.push(mark)
          g.fillStyle = ink
          g.fillRect(x - 3, y + 3, 6, 4)
          g.fillRect(x - 2, y + 7, 4, 2)
          g.fillStyle = scarlet
          g.fillRect(x - 2, y + 4, 4, 2)
          g.fillRect(x - 1, y + 6, 2, 2)
        }
      }
    }
    for (const { x, y, fraction, ally } of bars) {
      if(!ally){enemyHealth(g, x, y, width, fraction);continue}
      const left=x-Math.floor(width/2)
      g.fillStyle='#0d1a30'
      g.fillRect(left-1,y-1,width+2,6)
      g.fillStyle=ally
      g.fillRect(left,y,Math.max(1,Math.floor(width*fraction)),4)
    }
    g.restore()
  }
}
