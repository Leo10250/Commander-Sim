import { CAMPS, FIELD, foe, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { invading } from '../game/rivalCampaign'

// A raid warns of a friendly objective. The source may be unknown. Even
// on explored ground the player must have seen an enemy flag there.
export function raidLocations(f: Frame, me: Side) {
  const v = f.basin, raid = v?.empire?.raid
  if (!v || !raid || f.outcome !== null) return
  const { stage, source, target } = raid
  if (stage !== 'muster' && stage !== 'march' && stage !== 'battle') return
  const site = v.sites[target]
  if (target !== -1 && site?.owner !== me) return
  const objective = target === -1 ? CAMPS[me] : site
  const base = v.sites[source]
  const origin = base?.owner === foe(me) && visibility(f, me, base) ? base : undefined
  return { stage, objective, origin, target, source, count: raid.count } as const
}

export const raidRed = '#ff9778'
export const raidAmber = '#ffcf73'
const ink = '#15182a'
const ringSize = (w: number) => Math.min(32, Math.max(20, w / 41))
const badgeOffset = (x: number, ring: number) => x > ring + 14 ? -ring : ring
// A campaign target may be a frontier settlement without a production
// site. Keep it separate from the workshop raid and its site indices.
function invasionTarget(f:Frame,me:Side){
  const a=f.basin?.journey?.conquest?.invasion
  if(!me&&a&&invading(a)&&f.outcome===null)return f.basin!.frontier!.towns[a.town]
}

// Clicking the badge on M should select the town, not empty ground beside it.
export function raidHit(f: Frame, me: Side, at: Vec, w: number, h: number) {
  const raid = raidLocations(f, me)
  for (const p of [invasionTarget(f,me),raid?.objective, raid?.origin]) if (p) {
    const dx = (at.x - p.x) * w / FIELD.width
    const dy = (at.y - p.y) * h / FIELD.height
    if (Math.hypot(dx - badgeOffset(p.x * w / FIELD.width, ringSize(w)), dy) <= 11) return {x:p.x, y:p.y}
  }
}

// Keep the center clear for the flag, current selection and squad numbers.
// The pennant and crossed blades distinguish source and target without color.
export function raidMarks(g: CanvasRenderingContext2D, f: Frame, me: Side, w: number, h: number, mini = false, commanderPin?: Vec) {
  const raid = raidLocations(f, me)
  const town=invasionTarget(f,me)
  if (!raid&&!town) return
  const ring = mini ? 16 : ringSize(w)
  function mark(p: Vec, origin: boolean) {
    const x = Math.round(p.x * w / FIELD.width), y = Math.round(p.y * h / FIELD.height)
    const color = origin ? raidAmber : raidRed
    g.save()
    g.translate(x, y)
    g.beginPath()
    g.arc(0, 0, ring, 0, 2 * Math.PI)
    if (origin) g.setLineDash([6, 4])
    g.strokeStyle = ink
    g.lineWidth = mini ? 7 : 5
    g.stroke()
    g.strokeStyle = color
    g.lineWidth = mini ? 4 : 2.5
    g.stroke()
    g.setLineDash([])
    g.translate(badgeOffset(x, ring), 0)
    g.beginPath()
    g.arc(0, 0, 10, 0, 2 * Math.PI)
    g.fillStyle = ink
    g.fill()
    g.lineWidth = 2
    g.stroke()
    g.fillStyle = color
    if (origin) {
      g.fillRect(-4, -6, 2, 13)
      g.fillRect(-2, -5, 6, 5)
      g.fillRect(4, -4, 2, 3)
    } else {
      for (const angle of [-Math.PI / 4, Math.PI / 4]) {
        g.save()
        g.rotate(angle)
        g.fillRect(-1, -8, 2, 12)
        g.fillRect(-4, 3, 8, 2)
        g.fillRect(-1, 5, 2, 3)
        g.restore()
      }
    }
    g.restore()
  }
  if (raid?.origin) mark(raid.origin, true)
  if (raid) mark(raid.objective, false)
  if (town) {
    const center=f.basin!.journey!.conquest!.invasion!.center
    if(center){
      const x=Math.round(center.x*w/FIELD.width),y=Math.round(center.y*h/FIELD.height)
      const tx=town.x*w/FIELD.width,ty=town.y*h/FIELD.height
      if(Math.hypot(tx-x,ty-y)>ring+19){
        g.save()
        g.beginPath()
        g.moveTo(x,y);g.lineTo(tx,ty)
        g.strokeStyle=ink;g.lineWidth=5;g.stroke()
        g.strokeStyle=raidRed;g.lineWidth=3;g.setLineDash([6,4]);g.stroke()
        // One column, one standard. Restore its scout marker if Vaska
        // falls out of sight or rides away from the column.
        if(!commanderPin||Math.hypot(commanderPin.x-x,commanderPin.y-y)>24){
          g.translate(x,y)
          g.fillStyle=ink;g.fillRect(-8,-11,17,21)
          g.fillStyle='#ff685f';g.fillRect(-6,-9,13,12)
          g.fillStyle='#ffe0ac';g.fillRect(-6,-9,2,17);g.fillRect(-1,-5,5,4)
        }
        g.restore()
      }
    }
    mark(town,false)
  }
  return raid
}
